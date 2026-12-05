/* ------------------------------------------------------------------ *
 * Sound.
 *
 * Everything here is synthesised at runtime. Nothing is downloaded and
 * no audio files ship with the app: a real lofi playlist would mean
 * licensing somebody's music, and streaming one would mean calling out
 * to a domain Devvit will not allow. So the backing track is generated
 * — a slow chord loop, a soft kit and vinyl crackle — and the effects
 * are built from oscillators and filtered noise.
 * ------------------------------------------------------------------ */

import type { LayoutId } from '../shared/rooms';

type Ctor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;

let sfxOn = true;
let musicOn = true;

const STORE = 'studytgt.audio.v1';

function loadPrefs(): void {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return;
    const p = JSON.parse(raw) as { sfx?: boolean; music?: boolean };
    if (typeof p.sfx === 'boolean') sfxOn = p.sfx;
    if (typeof p.music === 'boolean') musicOn = p.music;
  } catch {
    // Blocked storage just means the defaults apply.
  }
}
loadPrefs();

function savePrefs(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify({ sfx: sfxOn, music: musicOn }));
  } catch {
    /* ignore */
  }
}

/**
 * Browsers will not start audio without a gesture, so this is called from the
 * first click or keypress rather than at load.
 */
export function initAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  const Ctor: Ctor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
  if (!Ctor) return;
  try {
    ctx = new Ctor();
  } catch {
    return;
  }
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxOn ? 1 : 0;
  sfxBus.connect(master);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(master);

  startMusicEngine();
  if (musicOn) fadeMusic(0.34);
  // The room may have been set before the first gesture unlocked audio.
  if (ambience) setAmbience(ambience);
}

export function audioReady(): boolean {
  return ctx !== null;
}

/* ----------------------------- plumbing ------------------------------ */

function now(): number {
  return ctx ? ctx.currentTime : 0;
}

/** A short burst of noise, which is the backbone of most of these effects. */
function noiseBuffer(seconds: number): AudioBuffer {
  const c = ctx!;
  const len = Math.max(1, Math.floor(c.sampleRate * seconds));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function env(gain: GainNode, at: number, peak: number, attack: number, decay: number): void {
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

function tone(
  freq: number,
  at: number,
  dur: number,
  peak: number,
  type: OscillatorType = 'sine',
  bend = 0
): void {
  const c = ctx!;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (bend) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), at + dur);
  env(g, at, peak, 0.008, dur);
  osc.connect(g).connect(sfxBus!);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

function noise(
  at: number,
  dur: number,
  peak: number,
  filter: BiquadFilterType,
  freq: number,
  q = 1,
  sweepTo = 0
): void {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(Math.max(0.05, dur + 0.05));
  const bq = c.createBiquadFilter();
  bq.type = filter;
  bq.frequency.setValueAtTime(freq, at);
  if (sweepTo) bq.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), at + dur);
  bq.Q.value = q;
  const g = c.createGain();
  env(g, at, peak, 0.006, dur);
  src.connect(bq).connect(g).connect(sfxBus!);
  src.start(at);
  src.stop(at + dur + 0.05);
}

/* ------------------------------ effects ------------------------------ */

let stepFlip = false;

export const Sfx = {
  /** A soft pad on floorboards. Alternates feet so it does not machine-gun. */
  step(): void {
    if (!ctx || !sfxOn) return;
    stepFlip = !stepFlip;
    const t = now();
    const f = stepFlip ? 86 : 74;
    // A thud and the scuff over it. Both were quiet enough to vanish under
    // the music, which made the room feel like it was on the other side of
    // a window.
    tone(f + Math.random() * 8, t, 0.09, 0.14, 'sine', 0.55);
    noise(t, 0.06, 0.045, 'lowpass', 1300 + Math.random() * 500, 0.8);
  },

  /** Cloth and a creak of wood. */
  sit(): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    noise(t, 0.26, 0.05, 'bandpass', 900, 0.7, 420);
    tone(150, t + 0.05, 0.22, 0.045, 'sine', 0.7);
  },

  stand(): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    noise(t, 0.2, 0.045, 'bandpass', 520, 0.7, 1000);
  },

  /** A page turning: a short rasp that brightens as it flicks over. */
  page(): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    noise(t, 0.16, 0.08, 'bandpass', 1600, 1.4, 4200);
    noise(t + 0.1, 0.1, 0.045, 'highpass', 2600, 0.8);
  },

  /**
   * The coffee machine: a gurgle, a run of steam, and the knock of the
   * portafilter when it is done.
   */
  brew(level = 1): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    for (let i = 0; i < 7; i++) {
      // The gurgle is a handful of short low blips at irregular gaps.
      const at = t + i * (0.12 + Math.random() * 0.1);
      tone(150 + Math.random() * 90, at, 0.07, 0.035 * level, 'sine', 0.7);
    }
    noise(t + 0.3, 1.3, 0.03 * level, 'bandpass', 3200, 0.5, 2100);
    tone(220, t + 1.8, 0.1, 0.045 * level, 'triangle', 0.6);
    noise(t + 1.8, 0.1, 0.035 * level, 'lowpass', 700, 1.1);
  },

  click(): void {
    if (!ctx || !sfxOn) return;
    tone(880, now(), 0.045, 0.05, 'triangle', 1.2);
  },

  /** The little blip under a speech bubble. */
  talk(pitch = 1): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    tone(420 * pitch, t, 0.07, 0.05, 'triangle');
    tone(560 * pitch, t + 0.07, 0.08, 0.04, 'triangle');
  },

  /** Steam and a cup set down on the counter. */
  pour(): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    noise(t, 0.7, 0.03, 'bandpass', 2800, 0.6, 1800);
    tone(300, t + 0.74, 0.1, 0.04, 'sine', 0.8);
  },

  bell(): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    tone(1320, t, 0.5, 0.06, 'sine');
    tone(1980, t, 0.35, 0.03, 'sine');
  },

  /**
   * A murmur of other people talking somewhere behind you. Two filtered
   * noise swells at speech frequencies, which the ear reads as a room with
   * other people in it without ever resolving into words.
   */
  chatter(level = 1): void {
    if (!ctx || !sfxOn) return;
    const t = now();
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const at = t + i * (0.18 + Math.random() * 0.3);
      const f = 420 + Math.random() * 460;
      noise(at, 0.3 + Math.random() * 0.4, 0.034 * level, 'bandpass', f, 3.5);
      // A second formant an octave or so up: without it the swell is a hiss
      // rather than a voice.
      noise(at + 0.03, 0.22, 0.014 * level, 'bandpass', f * 2.4, 5);
    }
    // Somebody laughs now and then.
    if (Math.random() < 0.22) {
      for (let i = 0; i < 3; i++) {
        tone(300 - i * 20, t + 0.5 + i * 0.12, 0.09, 0.02 * level, 'triangle', 0.8);
      }
    }
  },
};

export function setSfxOn(on: boolean): void {
  sfxOn = on;
  if (sfxBus && ctx) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
  savePrefs();
}
export function isSfxOn(): boolean {
  return sfxOn;
}

/* ----------------------------- ambience ------------------------------- *
 * The room heard rather than seen.
 *
 * Indoors that is the murmur the library already had. Outside it is the
 * design bible's table: wind and distant birds everywhere, ripples and the
 * odd duck at the pond, a cup and a pour at the cafe, pages and typing under
 * the pergola, crickets after dark. Each one is a scheduled one-shot, not a
 * file, and each is mixed by how far away you are standing — about two units
 * at full, inaudible past ten, which is the falloff the bible asks for.
 *
 * It all runs through the effects bus, so the Sound toggle silences it.
 * ---------------------------------------------------------------------- */

export type AmbienceSpec = { room: LayoutId; night: boolean; rain?: boolean };

const ZONES: Record<string, [number, number]> = {
  // The park's four, at the coordinates the room is built on.
  pergola: [-9, -7],
  pond: [9, -7],
  cafe: [-9, 7],
  lounge: [-6.8, 6.2],
};

let ambience: AmbienceSpec | null = null;
let ambienceTimer = 0;
let wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let listenerX = 0;
let listenerZ = 0;

/** Where the player is, for the distance mix. Called from the frame loop. */
export function setListener(x: number, z: number): void {
  listenerX = x;
  listenerZ = z;
}

/** How loud a thing at (x,z) is from here. */
function near(zone: keyof typeof ZONES | null): number {
  if (!zone) return 1;
  const [zx, zz] = ZONES[zone]!;
  const d = Math.hypot(listenerX - zx, listenerZ - zz);
  if (d <= 2) return 1;
  if (d >= 10) return 0;
  return (10 - d) / 8;
}

/** A continuous bed: wind through the trees, or room tone indoors. */
function startWind(level: number, cutoff = 420): void {
  if (!ctx || !sfxBus) return;
  stopWind();
  const c = ctx;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const bq = c.createBiquadFilter();
  bq.type = 'lowpass';
  bq.frequency.value = cutoff;
  bq.Q.value = 0.6;
  const gain = c.createGain();
  gain.gain.value = level;
  // A slow swell, so it breathes instead of hissing.
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.055;
  lfoGain.gain.value = level * 0.45;
  lfo.connect(lfoGain).connect(gain.gain);
  lfo.start();
  src.connect(bq).connect(gain).connect(sfxBus);
  src.start();
  wind = { src, gain };
}

/**
 * The fountain: the conservatory's second continuous bed.
 *
 * Page 01 of the greenhouse spec says the fountain always circulates —
 * in both atmospheres, and page 13 keeps the water audible even after
 * the music is muted. It cannot be the same generator as `wind`,
 * because in spring rain the room is two beds at once: rain on glass
 * at -22 dBFS above it, and this underneath at -30.
 *
 * Water is a narrow resonant band, not a hiss: a bandpass around
 * 700 Hz with a second, higher one dribbling over it, both gently
 * modulated so the spout never sounds like a stuck tap.
 */
let water: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

function startFountain(level: number): void {
  if (!ctx || !sfxBus) return;
  stopFountain();
  const c = ctx;
  const gain = c.createGain();
  gain.gain.value = level;

  const src = c.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const body = c.createBiquadFilter();
  body.type = 'bandpass';
  body.frequency.value = 680;
  body.Q.value = 1.1;
  const splash = c.createBiquadFilter();
  splash.type = 'bandpass';
  splash.frequency.value = 2300;
  splash.Q.value = 0.9;
  const splashGain = c.createGain();
  splashGain.gain.value = 0.45;

  src.connect(body).connect(gain);
  src.connect(splash).connect(splashGain).connect(gain);

  // Two slow modulators at unrelated rates, so the loop never lines up
  // with itself over the thirty minutes page 16 asks it to survive.
  for (const [rate, depth] of [
    [0.13, 0.22],
    [0.31, 0.12],
  ] as const) {
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    lfo.frequency.value = rate;
    lfoGain.gain.value = level * depth;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
  }

  gain.connect(sfxBus);
  src.start();
  water = { src, gain };
}

function stopFountain(): void {
  if (!water) return;
  try {
    water.src.stop();
  } catch {
    /* already stopped */
  }
  water = null;
}

function stopWind(): void {
  if (!wind) return;
  try {
    wind.src.stop();
  } catch {
    /* already stopped */
  }
  wind = null;
}

/**
 * The hearth: the lodge's own continuous bed.
 *
 * Page 13 of its spec puts the fireplace at -23 dBFS, the loudest thing
 * in the lodge by six decibels, with winter wind at -29 under it. It
 * cannot be the same generator as `wind`, which is one lowpassed hiss:
 * a fire is two things at once, a low roar you feel in the chest and a
 * fine sizzle above it, and the ear only believes it when both are
 * there. So it is its own bed and the two run together, the same way the
 * carriage's roll runs under its rain.
 */
let hearth: { low: AudioBufferSourceNode; hiss: AudioBufferSourceNode } | null = null;

function startHearth(level: number): void {
  if (!ctx || !sfxBus) return;
  stopHearth();
  const c = ctx;

  const gain = c.createGain();
  gain.gain.value = level;
  gain.connect(sfxBus);

  // The roar: noise under a low lowpass with a resonant peak where a
  // fire in a stone box actually sits.
  const low = c.createBufferSource();
  low.buffer = noiseBuffer(4);
  low.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 320;
  lp.Q.value = 1.1;
  const peak = c.createBiquadFilter();
  peak.type = 'peaking';
  peak.frequency.value = 165;
  peak.gain.value = 6;
  peak.Q.value = 1.0;
  low.connect(lp).connect(peak).connect(gain);

  // The sizzle: quiet, far higher, and what stops the bed reading as a
  // distant motorway.
  const hiss = c.createBufferSource();
  hiss.buffer = noiseBuffer(4);
  hiss.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2800;
  bp.Q.value = 0.55;
  const hissGain = c.createGain();
  hissGain.gain.value = 0.2;
  hiss.connect(bp).connect(hissGain).connect(gain);

  // A fire breathes: slower and deeper than the wind's swell, so the two
  // beds never pulse together and give the room a tremolo.
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.09;
  lfoGain.gain.value = level * 0.3;
  lfo.connect(lfoGain).connect(gain.gain);
  lfo.start();

  low.start();
  hiss.start();
  hearth = { low, hiss };
}

function stopHearth(): void {
  if (!hearth) return;
  for (const node of [hearth.low, hearth.hiss]) {
    try {
      node.stop();
    } catch {
      /* already stopped */
    }
  }
  hearth = null;
}

/**
 * The rail roll: the carriage's own continuous bed, under everything else.
 *
 * Page 13 of the train's spec puts it at -24 dBFS, the loudest thing in the
 * mix by a wide margin, with rain at -29 and room tone at -40. It cannot be
 * the same generator as `wind` — that one is a single lowpassed hiss, and a
 * train is two things at once: a low roll you feel, and a layer of
 * railhead grit above it. So it is its own bed, and the two run together.
 */
let roll: { src: AudioBufferSourceNode; grit: AudioBufferSourceNode; gain: GainNode } | null = null;

function startRoll(level: number): void {
  if (!ctx || !sfxBus) return;
  stopRoll();
  const c = ctx;

  const gain = c.createGain();
  gain.gain.value = level;
  gain.connect(sfxBus);

  // The roll itself: noise under a low lowpass, with a resonant peak around
  // the frequency a bogie actually drums at.
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 150;
  lp.Q.value = 1.4;
  const peak = c.createBiquadFilter();
  peak.type = 'peaking';
  peak.frequency.value = 62;
  peak.gain.value = 7;
  peak.Q.value = 1.1;
  src.connect(lp).connect(peak).connect(gain);

  // Grit on the railhead: quiet, and far higher, so the bed has a top to it.
  const grit = c.createBufferSource();
  grit.buffer = noiseBuffer(4);
  grit.loop = true;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2200;
  bp.Q.value = 0.7;
  const gritGain = c.createGain();
  gritGain.gain.value = 0.16;
  grit.connect(bp).connect(gritGain).connect(gain);

  // A long slow sway across the whole bed: the train leaning through curves.
  const lfo = c.createOscillator();
  const lfoGain = c.createGain();
  lfo.frequency.value = 0.055;
  lfoGain.gain.value = level * 0.22;
  lfo.connect(lfoGain).connect(gain.gain);
  lfo.start();

  src.start();
  grit.start();
  roll = { src, grit, gain };
}

function stopRoll(): void {
  if (!roll) return;
  for (const node of [roll.src, roll.grit]) {
    try {
      node.stop();
    } catch {
      /* already stopped */
    }
  }
  roll = null;
}

const Amb = {
  /** Two or three notes that never resolve: a bird somewhere off the path. */
  bird(level: number): void {
    const t = now();
    const base = 1800 + Math.random() * 900;
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      tone(base * (1 + i * 0.12), t + i * 0.09, 0.07, 0.03 * level, 'sine', 1.3);
    }
  },
  cricket(level: number): void {
    const t = now();
    for (let i = 0; i < 3; i++) {
      noise(t + i * 0.085, 0.035, 0.02 * level, 'bandpass', 4600, 14);
    }
  },
  ripple(level: number): void {
    const t = now();
    noise(t, 0.5 + Math.random() * 0.4, 0.018 * level, 'lowpass', 900, 1.2, 380);
  },
  duck(level: number): void {
    const t = now();
    tone(420, t, 0.12, 0.05 * level, 'sawtooth', 0.72);
    tone(380, t + 0.17, 0.1, 0.04 * level, 'sawtooth', 0.75);
  },
  clink(level: number): void {
    const t = now();
    tone(2400 + Math.random() * 400, t, 0.1, 0.03 * level, 'sine', 0.9);
    tone(3300, t + 0.02, 0.06, 0.015 * level, 'sine', 0.95);
  },
  pour(level: number): void {
    const t = now();
    noise(t, 0.9, 0.02 * level, 'bandpass', 1600, 2.2, 2600);
  },
  page(level: number): void {
    const t = now();
    noise(t, 0.22, 0.03 * level, 'highpass', 1800, 0.8, 4200);
  },
  keys(level: number): void {
    const t = now();
    const n = 3 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) {
      noise(t + i * (0.07 + Math.random() * 0.06), 0.02, 0.016 * level, 'bandpass', 2600, 6);
    }
  },
  /** The oven: a heavy door, and the breath of hot air behind it. */
  oven(level: number): void {
    const t = now();
    tone(90, t, 0.18, 0.05 * level, 'sine', 0.6);
    noise(t + 0.05, 1.1, 0.016 * level, 'lowpass', 520, 1.1, 260);
  },
  /**
   * A frond moving on an indoor draft.
   *
   * Page 13 of the greenhouse spec puts leaves at -39 dBFS, below
   * everything but the gutter — so this is barely there on purpose. Two
   * short bandpassed brushes rather than one, because a single burst of
   * noise is a sigh and a leaf is always two surfaces touching.
   */
  leaf(level: number): void {
    const t = now();
    noise(t, 0.3 + Math.random() * 0.25, 0.012 * level, 'bandpass', 2200, 1.4, 3400);
    noise(t + 0.16, 0.22, 0.008 * level, 'bandpass', 3000, 2.0);
  },
  /** One drip off a window frame, for the rainy hour. */
  drip(level: number): void {
    const t = now();
    tone(900 + Math.random() * 500, t, 0.07, 0.02 * level, 'sine', 0.5);
  },
  /** A tray of something going onto a steel rack. */
  tray(level: number): void {
    const t = now();
    noise(t, 0.09, 0.022 * level, 'bandpass', 1900, 3.5);
    tone(1200 + Math.random() * 300, t + 0.03, 0.14, 0.018 * level, 'triangle', 0.8);
  },

  /**
   * The train, going over a rail joint.
   *
   * Always a pair, close together and the second one quieter: that is two
   * bogies crossing the same joint a carriage-length apart, and it is the
   * detail that makes a rumble read as a train rather than as traffic.
   */
  railClick(level: number): void {
    const t = now();
    for (const [at, amt] of [
      [0, 1],
      [0.17, 0.72],
    ] as const) {
      noise(t + at, 0.035, 0.03 * level * amt, 'bandpass', 320, 2.4);
      tone(120, t + at, 0.05, 0.022 * level * amt, 'sine', 0.55);
    }
  },

  /**
   * A pop in the fire: the randomized 6-14 s event page 11 asks for.
   *
   * A low knock and a scatter of sparks above it, because a log giving
   * way is both — the thump is the wood, the crackle is the sap. A
   * single filtered click reads as a mouse button.
   */
  firePop(level: number): void {
    const t = now();
    tone(104 + Math.random() * 40, t, 0.1, 0.05 * level, 'sine', 0.55);
    noise(t, 0.07, 0.022 * level, 'lowpass', 600, 1.2, 240);
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      noise(t + 0.02 + i * (0.02 + Math.random() * 0.05), 0.018, 0.016 * level, 'bandpass', 2600 + Math.random() * 2400, 7);
    }
  },

  /** A log settling on the grate: muted, wooden, never a crash. */
  logShift(level: number): void {
    const t = now();
    tone(150, t, 0.1, 0.03 * level, 'triangle', 0.6);
    noise(t + 0.01, 0.12, 0.018 * level, 'lowpass', 900, 1.4, 420);
    tone(118, t + 0.09, 0.12, 0.018 * level, 'triangle', 0.7);
  },

  /**
   * Winter wind finding the eaves.
   *
   * Page 13 asks for muffled wind and is explicit that a blizzard must
   * not bring "sudden loud gusts", so this swells and falls over two
   * seconds and never peaks above the bed it sits on.
   */
  gust(level: number): void {
    const t = now();
    noise(t, 2.2, 0.016 * level, 'bandpass', 480, 0.8, 190);
    noise(t + 0.3, 1.5, 0.008 * level, 'highpass', 1400, 0.6, 2600);
  },

  /** Suspension working under the floor: slow, low, and barely there. */
  creak(level: number): void {
    const t = now();
    tone(70 + Math.random() * 40, t, 0.7 + Math.random() * 0.5, 0.016 * level, 'triangle', 0.7);
    noise(t, 0.6, 0.008 * level, 'lowpass', 300, 1.1, 180);
  },
};
/**
 * One second of train.
 *
 * The carriage is a single space with no zones to walk between, so unlike
 * the park nothing here is mixed by distance. What varies
 * instead is time: joints come round every couple of seconds, suspension
 * works every half minute, and somebody turns a page when they turn a page.
 */
function trainTick(due: (meanSeconds: number) => boolean): void {
  // Rail joints, at roughly the rate a slow train takes them.
  if (due(2.6)) Amb.railClick(0.85 + Math.random() * 0.3);
  // Page 13's suspension stem, at -39: present, never in front.
  if (due(26)) Amb.creak(0.9);
  // Eleven other people studying, at -35.
  if (due(22)) Amb.page(0.7);
  if (due(34)) Amb.keys(0.6);
  // Rain finding its way off the window frames.
  if (ambience?.rain && due(13)) Amb.drip(0.5);
  // The trolley's cups, once in a while, from vestibule B.
  if (due(70)) Amb.clink(0.4);
}

/**
 * One second of conservatory, rolled against page 13's mix.
 *
 * The order here is the order of that table: rain on the glass is the
 * loudest thing in the room at -22 dBFS and is a continuous bed rather
 * than an event; what is left to schedule is the gutter at -38, the
 * leaves at -39, and the paper and keyboards of fifteen other people
 * studying at -35. In clear mode page 13 swaps the rain for birds at
 * -35 and a soft breeze at -40, and the water stays exactly where it
 * was — the fountain never stops.
 */
function greenhouseTick(due: (meanSeconds: number) => boolean): void {
  const wet = !!ambience?.rain;
  if (wet) {
    // Gutter: water finding the downpipe, under everything.
    if (due(7)) Amb.drip(0.45 + Math.random() * 0.2);
  } else {
    // Clear morning: birds in the garden beyond the glass.
    if (due(13)) Amb.bird(0.6 + Math.random() * 0.3);
  }
  // A03: the basin, close enough to hear individual water.
  if (due(17)) Amb.ripple(0.75);
  // A04: fronds on the draft, at page 11's 25-50 second intervals.
  if (due(34)) Amb.leaf(0.8 + Math.random() * 0.3);
  // Fifteen other people studying, at -35.
  if (due(21)) Amb.page(0.62);
  if (due(29)) Amb.keys(0.55);
  // The tea station, once in a while.
  if (due(64)) Amb.clink(0.4);
  if (due(96)) Amb.pour(0.38);
}

/**
 * One second of lodge, rolled against page 13's mix.
 *
 * The fireplace is the loudest thing in the room and the only one that
 * never stops, so the bed carries it and this adds the events: a pop
 * every 6-14 s as page 11 asks, a log settling now and then, the
 * occasional gust in the eaves, and the quiet evidence of nineteen other
 * people reading.
 */
function lodgeTick(due: (meanSeconds: number) => boolean): void {
  // A02's pops, at the spec's own rate.
  if (due(9)) Amb.firePop(0.9 + Math.random() * 0.2);
  // Smaller crackles between them, under the bed rather than on it.
  if (due(3.2)) Amb.firePop(0.34);
  // A08: a log shifting on the grate. Rare, because the keeper only
  // visits the hearth every five to eight minutes.
  if (due(150)) Amb.logShift(0.7);
  // Winter wind outside, at -29: present, never in front.
  if (due(34)) Amb.gust(0.9);
  // Timber settling in the cold, which is the room tone at -39.
  if (due(48)) Amb.creak(0.8);
  // Nineteen other people studying, at -37.
  if (due(26)) Amb.page(0.65);
  if (due(38)) Amb.keys(0.55);
  // The cocoa station, at -34: a mug set down, a pour, the kettle.
  if (due(64)) Amb.clink(0.5);
  if (due(96)) Amb.pour(0.55);
}

/** One second of park, rolled against the bible's timings. */
function ambienceTick(): void {
  if (!ctx || !sfxOn || !ambience) return;
  // Probability that an event with this mean gap happens in this second.
  const due = (meanSeconds: number): boolean => Math.random() < 1 / meanSeconds;

  if (ambience.room === 'train') {
    trainTick(due);
    return;
  }
  if (ambience.room === 'lodge') {
    lodgeTick(due);
    return;
  }
  if (ambience.room === 'greenhouse') {
    greenhouseTick(due);
    return;
  }
  if (ambience.room !== 'park') return;

  if (ambience.night) {
    if (due(9)) Amb.cricket(0.8 + Math.random() * 0.2);
  } else if (due(14)) {
    Amb.bird(0.7 + Math.random() * 0.3);
  }

  const pond = near('pond');
  if (pond > 0.01) {
    if (due(40 / pond)) Amb.ripple(pond);
    if (due(60 / pond)) Amb.duck(pond);
  }
  const cafe = near('cafe');
  if (cafe > 0.01) {
    if (due(55 / cafe)) Amb.clink(cafe);
    if (due(70 / cafe)) Amb.pour(cafe);
    if (due(80 / cafe)) Sfx.brew(cafe);
    if (due(40 / cafe)) Sfx.chatter(cafe * 0.8);
  }
  const pergola = near('pergola');
  if (pergola > 0.01) {
    if (due(28 / pergola)) Amb.page(pergola);
    if (due(34 / pergola)) Amb.keys(pergola);
  }
  const meadow = near('meadow');
  if (meadow > 0.01 && due(30 / meadow)) {
    if (ambience.night) Amb.cricket(meadow);
    else Amb.bird(meadow);
  }
}

/** Switches the whole bed when the room changes. Safe before any audio exists. */
export function setAmbience(next: AmbienceSpec | null): void {
  ambience = next;
  if (!ctx) return;
  if (ambienceTimer) window.clearInterval(ambienceTimer);
  ambienceTimer = 0;
  stopWind();
  stopRoll();
  stopFountain();
  stopHearth();
  // Each room gets its own score as well as its own bed. Doing it here is
  // what guarantees the two never disagree: there is one place the room
  // changes, and both halves of the change happen in it.
  setScore(next ? next.room : 'library');
  if (!next) return;
  if (next.room === 'train') {
    // The spec's mix, in order of loudness: rail roll at -24, rain at -29,
    // then everything else underneath. The roll never stops, because the
    // train never stops — page 01 is explicit that there is no station in a
    // focus session.
    startRoll(0.055);
    if (next.rain) startWind(0.042, 1800);
    else startWind(0.01, 900);
    ambienceTimer = window.setInterval(ambienceTick, 1000);
  } else if (next.room === 'park') {
    startWind(next.night ? 0.016 : 0.022);
    ambienceTimer = window.setInterval(ambienceTick, 1000);
  } else if (next.room === 'greenhouse') {
    /**
     * Page 13's mix, in order of loudness: glass rain at -22 dBFS, then
     * the fountain at -30, then everything else underneath. The water
     * runs in both atmospheres because page 01 says the fountain always
     * circulates; only the rain comes and goes.
     *
     * The rain bed is brighter than the train's. Rain on a glass roof
     * over your head is a patter you hear the top of; rain on a
     * carriage window beside you is muffled by the body of the train.
     */
    startFountain(0.03);
    if (next.rain) startWind(0.05, 2600);
    else startWind(0.012, 700);
    ambienceTimer = window.setInterval(ambienceTick, 1000);
  } else if (next.room === 'lodge') {
    // Page 13's mix, in order of loudness: fireplace -23, winter wind
    // -29, room tone -39. The fire never goes out — page 01 says so in
    // as many words — so the hearth bed runs from entry to exit, and the
    // wind is heavily lowpassed because it is outside a timber wall.
    startHearth(0.062);
    startWind(0.026, 300);
    ambienceTimer = window.setInterval(ambienceTick, 1000);
  }
}

/* ------------------------------- music -------------------------------- */

/**
 * A generated lofi loop: four bars at 72bpm, a lowpassed chord pad with a
 * little detune, a round bass note per bar, a soft kit, and vinyl crackle
 * underneath. It is scheduled a bar ahead on a timer rather than being one
 * long buffer, so it never drifts and costs almost nothing.
 */
/**
 * A room's score.
 *
 * The engine below is one engine — a Rhodes comping a chord loop over a
 * brushed kit — and every room runs through it. What changes per room is
 * this: the tempo, the harmony, how much of the kit plays, and what sits
 * underneath. That is enough for four rooms that are recognisably not each
 * other without four hand-written loops, and it keeps the whole soundtrack
 * a few hundred bytes of numbers rather than megabytes of audio nobody
 * licensed.
 */
type Score = {
  bpm: number;
  /** Rootless close voicings; the bass carries the root. */
  chords: number[][];
  /** One root per bar, in the same order. */
  bass: number[];
  /** The scale the drifting notes come from. */
  melody: number[];
  /** Vinyl hiss under the loop. Zero where the room has a bed of its own. */
  crackle: number;
  /** How much of the kit plays: 0 silences it, 1 is the full pattern. */
  kit: number;
  /** Chance per bar that a phrase drifts over the top. */
  phrase: number;
};

/**
 * The library, and the game's original loop: eight bars in F, round the
 * back of a ii-V-I. Dm9, G13, Cmaj9, A7#5 into Dm9, Gm9, C13, Fmaj9. The
 * voicings are rootless and close — thirds, sevenths and the colour note —
 * because that is what makes a chord sound like a piano player rather than
 * an organ, and leaving the root out stops the low end turning to mud.
 */
const LIBRARY_SCORE: Score = {
  bpm: 72,
  chords: [
    [349.23, 440.0, 523.25, 659.25], // Dm9    F A C E
    [329.63, 392.0, 493.88, 587.33], // G13    E G B D
    [329.63, 440.0, 493.88, 587.33], // Cmaj9  E A B D
    [329.63, 415.3, 523.25, 622.25], // A7#5   E G# C D#
    [349.23, 440.0, 523.25, 659.25], // Dm9
    [349.23, 466.16, 523.25, 622.25], // Gm9   F Bb C Eb
    [329.63, 466.16, 523.25, 587.33], // C13   E Bb C D
    [349.23, 440.0, 523.25, 587.33], // Fmaj9  F A C D
  ],
  bass: [73.42, 49.0, 65.41, 55.0, 73.42, 49.0, 65.41, 43.65],
  melody: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46],
  crackle: 0.1,
  kit: 1,
  phrase: 0.45,
};

/**
 * The park: outdoors, major, and a good deal brighter.
 *
 * Four bars in G rather than eight in F, so it comes round sooner and
 * feels like somewhere you are passing through. No vinyl at all — crackle
 * is an indoor sound, and under open sky it reads as rain that never
 * arrives — and the kit is pulled back to let the birds through.
 */
const PARK_SCORE: Score = {
  bpm: 68,
  chords: [
    [391.99, 493.88, 587.33, 739.99], // Gmaj9  G B D F#
    [329.63, 493.88, 587.33, 659.25], // Em11   E B D E
    [349.23, 440.0, 523.25, 659.25], // Cmaj7/9 F A C E
    [369.99, 440.0, 554.37, 659.25], // D6/9   F# A C# E
  ],
  bass: [49.0, 41.2, 65.41, 73.42],
  melody: [392.0, 440.0, 493.88, 587.33, 659.25, 783.99],
  crackle: 0,
  kit: 0.55,
  phrase: 0.55,
};

/**
 * The train: the slowest of the four, and the sparsest.
 *
 * Six bars rather than eight, in D minor, so the loop does not line up
 * with anything and never quite settles — which is what a long journey
 * sounds like. No vinyl, because the rail roll already fills that band at
 * -24 dBFS and two hisses on top of each other is just hiss. The kit is
 * almost gone: the rail joints are the rhythm section here, and a brushed
 * backbeat fighting them made the carriage sound like a cafe on wheels.
 */
const TRAIN_SCORE: Score = {
  bpm: 63,
  chords: [
    [349.23, 440.0, 523.25, 587.33], // Dm9     F A C D
    [349.23, 466.16, 523.25, 622.25], // Gm11   F Bb C Eb
    [329.63, 440.0, 493.88, 587.33], // Am7/11  E A B D
    [311.13, 466.16, 523.25, 698.46], // Bbmaj9 Eb Bb C F
    [329.63, 415.3, 493.88, 587.33], // A7sus   E G# B D
    [349.23, 440.0, 523.25, 659.25], // Dm6/9   F A C E
  ],
  bass: [73.42, 49.0, 55.0, 58.27, 55.0, 73.42],
  melody: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33],
  crackle: 0,
  kit: 0.25,
  phrase: 0.3,
};

/**
 * The greenhouse: the warmest and the most open of the five.
 *
 * Six bars in A rather than four or eight, so it does not line up with
 * the rain and never quite closes — which is what a long wet afternoon
 * under glass sounds like. The voicings are maj9, add13 and sus, stacked
 * in fourths and seconds: open, humid chords with no leading tone
 * pushing anywhere, because nothing in this room is in a hurry.
 *
 * No vinyl at all. Page 13 puts glass rain at -22 dBFS, the loudest stem
 * in the conservatory by eight decibels, and crackle underneath that is
 * just two hisses in the same band. The kit is well back for the same
 * reason: the rain on the roof is already the rhythm section, and a
 * brushed backbeat over it made the room sound like a cafe in a storm.
 */
const GREENHOUSE_SCORE: Score = {
  bpm: 66,
  chords: [
    [329.63, 415.3, 493.88, 554.37], // Amaj9    E G# B C#
    [329.63, 440.0, 493.88, 554.37], // F#m11    E A B C#
    [369.99, 440.0, 554.37, 659.25], // Dmaj9    F# A C# E
    [293.66, 369.99, 440.0, 493.88], // Bm7      D F# A B
    [440.0, 493.88, 587.33, 659.25], // E7sus4   A B D E
    [329.63, 415.3, 493.88, 587.33], // Amaj7/13 E G# B D
  ],
  bass: [55.0, 46.25, 73.42, 61.74, 41.2, 55.0],
  melody: [440.0, 493.88, 554.37, 659.25, 739.99, 880.0],
  crackle: 0,
  kit: 0.4,
  phrase: 0.5,
};

/**
 * The lodge: the warmest of the set, and the one that sits still.
 *
 * Five bars rather than four or eight, in G minor through B flat, so the
 * loop never lines up with the bar you are counting and the room stops
 * sounding like a loop. Slowest tempo in the game at 60, because
 * everything else about this place is slow.
 *
 * It keeps a little vinyl, which the park and the train both refuse:
 * crackle is an indoor sound, and under a timber roof with a fire going
 * it reads as the fire rather than as rain. The kit is pulled back to
 * brushes and the odd rim — the hearth is the rhythm section here, and a
 * backbeat over it turned the lodge into a bar.
 */
const LODGE_SCORE: Score = {
  bpm: 60,
  chords: [
    [349.23, 466.16, 523.25, 587.33], // Gm9      F Bb C D
    [311.13, 349.23, 466.16, 523.25], // Cm11     Eb F Bb C
    [311.13, 392.0, 466.16, 587.33], // Ebmaj9    Eb G Bb D
    [311.13, 349.23, 440.0, 523.25], // F7sus     Eb F A C
    [349.23, 440.0, 523.25, 587.33], // Bbmaj9    F A C D
  ],
  bass: [49.0, 65.41, 77.78, 87.31, 58.27],
  melody: [349.23, 392.0, 466.16, 523.25, 587.33, 698.46],
  crackle: 0.08,
  kit: 0.4,
  phrase: 0.34,
};

/**
 * The observatory: the quietest and the coolest of the six.
 *
 * Seven bars in D Dorian, which is the mode that has a major sixth over a
 * minor third -- open and blue at once, and never resolving, because
 * seven bars will not line up with anything else in the room. Page 15
 * caps the whole mix low and forbids sonar, whale calls and anything
 * that could read as an alarm, so the voicings are all quartal: stacked
 * fourths with no third anywhere near the bottom, which is what keeps a
 * chord from sounding like it is announcing something.
 *
 * No crackle: vinyl is an indoor, dusty, warm sound, and this is a sealed
 * room with filtered air. The kit is the lowest in the game -- the ocean
 * bus and the ventilation hum are already a rhythm, and a backbeat over
 * them made the gallery sound like an aquarium gift shop.
 */
const OBSERVATORY_SCORE: Score = {
  bpm: 58,
  chords: [
    [293.66, 392.0, 440.0, 587.33], // Dsus4/9   D G A D
    [261.63, 349.23, 440.0, 493.88], // Cmaj9/11  C F A B
    [293.66, 440.0, 493.88, 659.25], // Dm11      D A B E
    [349.23, 440.0, 523.25, 587.33], // Fmaj7/13  F A C D
    [246.94, 329.63, 440.0, 493.88], // Bm7b5/11  B E A B
    [261.63, 392.0, 440.0, 523.25], // C6/9      C G A C
    [293.66, 392.0, 493.88, 587.33], // Dm11/add9 D G B D
  ],
  bass: [73.42, 65.41, 49.0, 87.31, 61.74, 65.41, 73.42],
  melody: [293.66, 349.23, 392.0, 440.0, 493.88, 587.33],
  crackle: 0,
  kit: 0.22,
  phrase: 0.26,
};

/**
 * The flower shop: page 15's "optional soft piano or acoustic
 * instrumental... no vocals", under continuous rain.
 *
 * F major with a flattened turn, six bars, at 62 bpm. It is written
 * deliberately plain — the rain on the awning is the loudest thing in
 * this room at -24 dB and the music sits nine decibels under it, so a
 * busy melody here would fight the weather rather than sit beside it.
 * No crackle: there is no fire in a florist, only glass and water.
 */
const PETAL_SCORE: Score = {
  bpm: 62,
  chords: [
    [349.23, 440.0, 523.25, 659.25], // Fmaj9     F A C E
    [392.0, 466.16, 587.33, 698.46], // Gm7       G Bb D F
    [311.13, 392.0, 466.16, 587.33], // Ebmaj7/9  Eb G Bb D
    [349.23, 440.0, 523.25, 587.33], // F6/9      F A C D
    [261.63, 329.63, 392.0, 466.16], // Cm7       C Eb G Bb
    [349.23, 415.3, 523.25, 622.25], // Fm9       F Ab C Eb
  ],
  bass: [43.65, 49.0, 38.89, 43.65, 32.7, 43.65],
  melody: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46],
  crackle: 0,
  kit: 0.38,
  phrase: 0.46,
};


/**
 * The parlour: page 15's "optional retro-inspired instrumental, no
 * vocals", which for a 1950s soda fountain is the doo-wop turnaround --
 * I vi IV V, eight bars, in C. Rootless close voicings like the
 * library's, a little quicker, and more vinyl hiss than anywhere else
 * in the game, because the sound this room is imitating arrived on a
 * record. Page 15 caps MUSIC at -30 dB, so it sits under the freezer
 * hum rather than over it.
 *
 * Provisional, and deliberately so: the room is signed off before its
 * audio pass, and the five buses page 15 specifies (ROOM, STREET,
 * RAIN_EXT, SCOOP, MIXER) are that pass's work.
 */
const PARLOUR_SCORE: Score = {
  bpm: 84,
  chords: [
    [329.63, 392.0, 493.88, 587.33], // Cmaj9  E G B D
    [329.63, 392.0, 493.88, 523.25], // Am9    E G B C
    [329.63, 349.23, 440.0, 523.25], // Fmaj7  E F A C
    [329.63, 392.0, 493.88, 587.33], // G13    E G B D
    [329.63, 392.0, 493.88, 587.33], // Cmaj9
    [329.63, 392.0, 493.88, 523.25], // Am9
    [329.63, 349.23, 440.0, 523.25], // Fmaj7
    [329.63, 392.0, 466.16, 587.33], // G7sus  E G Bb D
  ],
  bass: [65.41, 55.0, 43.65, 49.0, 65.41, 55.0, 43.65, 49.0],
  melody: [523.25, 587.33, 659.25, 783.99, 880.0],
  crackle: 0.16,
  kit: 0.68,
  phrase: 0.34,
};

/**
 * The Paper Corner: the brightest of the set, and the one with a street
 * outside it.
 *
 * Page 15 asks for an "optional gentle instrumental, no vocals", and
 * page 01 for Japanese-inspired paper goods on an overcast morning. So
 * this is the only score in the game built on a pentatonic scale --
 * D, E, F sharp, A, B, with no fourth and no seventh, which is what
 * stops it resolving anywhere and keeps it from sounding like a tune
 * you are meant to follow.
 *
 * Six bars, so the phrase is longer than anyone counts, at 66: slower
 * than the park, a shade quicker than the lodge, because a shop has
 * people moving through it and a fireside does not.
 *
 * Almost no crackle, unlike the lodge. Vinyl hiss reads as a fire under
 * a timber roof; in a room with a glass wall onto a street it reads as
 * a fault, and this room already has a bed of its own -- page 15's
 * STREET bus, window-filtered, running the whole time.
 */
const PAPER_SCORE: Score = {
  bpm: 66,
  chords: [
    [293.66, 369.99, 440.0, 659.25], // Dadd9     D F# A E
    [293.66, 369.99, 493.88, 659.25], // Bm11     D F# B E
    [329.63, 392.0, 493.88, 587.33], // Gmaj9     E G B D
    [293.66, 329.63, 440.0, 659.25], // Asus4     D E A E
    [369.99, 440.0, 493.88, 659.25], // F#m7      F# A B E
    [293.66, 392.0, 440.0, 587.33], // Gadd9      D G A D
  ],
  bass: [73.42, 61.74, 49.0, 55.0, 46.25, 49.0],
  melody: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
  crackle: 0.02,
  kit: 0.3,
  phrase: 0.3,
};

const SCORES: Record<LayoutId, Score> = {
  library: LIBRARY_SCORE,
  park: PARK_SCORE,
  train: TRAIN_SCORE,
  greenhouse: GREENHOUSE_SCORE,
  lodge: LODGE_SCORE,
  paper: PAPER_SCORE,
  parlour: PARLOUR_SCORE,
  observatory: OBSERVATORY_SCORE,
  petal: PETAL_SCORE,
  // Page 15 specifies the teahouse's six buses (POND, BREEZE, RAIN_EXT,
  // CHIME, TEA_FOLEY, ROOM). Its own score is part of the gameplay pass;
  // until then the pavilion borrows the conservatory's, which is the
  // nearest thing already in the room — quiet, warm and unhurried.
  teahouse: GREENHOUSE_SCORE,
  // A placeholder bed until page 15's buses are built in the logic pass.
  vinyl: GREENHOUSE_SCORE,
  // The Willow Library's own score comes with its audio pass (page 13);
  // until the room is signed off it plays the original library's.
  willow: LIBRARY_SCORE,
  // A furnished room is an indoor study room: the library's score suits it.
  custom: LIBRARY_SCORE,
};

let score: Score = LIBRARY_SCORE;
let BEAT = 60 / score.bpm;
let BAR = BEAT * 4;

let musicTimer = 0;
let nextBar = 0;
let barIndex = 0;
let crackle: AudioBufferSourceNode | null = null;

function fadeMusic(to: number): void {
  if (!musicBus || !ctx) return;
  musicBus.gain.setTargetAtTime(to, ctx.currentTime, 0.8);
}

function scheduleBar(at: number, index: number): void {
  const c = ctx!;
  const bar = index % score.chords.length;
  const chord = score.chords[bar]!;
  const root = score.bass[bar]!;
  const swing = BEAT * 0.12;

  /**
   * One Rhodes note: a sine with its octave above it, a touch of detune, and
   * a bell-ish knock at the front. It is not a real electric piano, but the
   * fast attack and the long soft tail are what the ear is listening for.
   */
  const rhodes = (f: number, t0: number, peak: number, dur: number): void => {
    for (const [mult, amt, det] of [
      [1, 1, -3],
      [1, 0.8, 4],
      [2, 0.22, 0],
      [3.01, 0.07, 0],
    ] as const) {
      const osc = c.createOscillator();
      const g = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2600, t0);
      lp.frequency.exponentialRampToValueAtTime(900, t0 + dur);
      osc.type = 'sine';
      osc.frequency.value = f * mult;
      osc.detune.value = det;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak * amt, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(lp).connect(g).connect(musicBus!);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }
  };

  // Comping: the chord lands just after the beat rather than on it, once
  // near the top of the bar and once on the and of three. Straight on the
  // beat it sounds like a backing track; late it sounds played.
  rhodes(chord[0]!, at + swing, 0.05, BEAT * 2.4);
  for (let i = 1; i < chord.length; i++) {
    rhodes(chord[i]!, at + swing + i * 0.012, 0.042, BEAT * 2.2);
  }
  const andOf3 = at + BEAT * 2.5 + swing;
  for (let i = 0; i < chord.length; i++) {
    rhodes(chord[i]! * (i === 0 ? 0.5 : 1), andOf3 + i * 0.01, 0.028, BEAT * 1.4);
  }

  // A pad underneath, quiet, just to glue the bars together.
  for (const f of [chord[0]!, chord[2]!]) {
    const osc = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    osc.type = 'triangle';
    osc.frequency.value = f / 2;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.02, at + 0.7);
    g.gain.linearRampToValueAtTime(0.0001, at + BAR);
    osc.connect(lp).connect(g).connect(musicBus!);
    osc.start(at);
    osc.stop(at + BAR + 0.1);
  }

  // Upright bass: root on one, fifth on three, and a passing note lifting
  // into the next bar. Short and round, with the thump of a plucked string.
  const nextRoot = score.bass[(bar + 1) % score.bass.length]!;
  const walk: [number, number, number][] = [
    [0, root, 0.13],
    [BEAT * 2, root * 1.5, 0.09],
    [BEAT * 3.5, (root + nextRoot) / 2, 0.07],
  ];
  for (const [off, f, peak] of walk) {
    const osc = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * 1.02, at + off);
    osc.frequency.exponentialRampToValueAtTime(f, at + off + 0.08);
    const t0 = at + off;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + BEAT * 1.3);
    osc.connect(lp).connect(g).connect(musicBus!);
    osc.start(t0);
    osc.stop(t0 + BEAT * 1.6);
  }

  const hit = (t0: number, kind: 'kick' | 'brush' | 'hat' | 'rim'): void => {
    if (kind === 'kick') {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, t0);
      osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.13);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.13, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(g).connect(musicBus!);
      osc.start(t0);
      osc.stop(t0 + 0.32);
      return;
    }
    if (kind === 'rim') {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(820, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.03, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
      osc.connect(g).connect(musicBus!);
      osc.start(t0);
      osc.stop(t0 + 0.1);
      return;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(0.4);
    const bq = c.createBiquadFilter();
    const g = c.createGain();
    if (kind === 'brush') {
      // Brushes, not a snare: a wide, soft swell with no crack at the front.
      bq.type = 'bandpass';
      bq.frequency.value = 1500;
      bq.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.038, t0 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    } else {
      bq.type = 'highpass';
      bq.frequency.value = 7200;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.014, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    }
    src.connect(bq).connect(g).connect(musicBus!);
    src.start(t0);
    src.stop(t0 + 0.45);
  };

  /**
   * The kit, thinned to whatever the room asked for.
   *
   * It comes away from the top down: the offbeat hats go first, then the
   * brushes, and the downbeat kick is the last thing left — a loop with no
   * downbeat stops being a loop and becomes a drone. At the train's 0.25
   * that leaves a kick and two hats a bar, which is all there is room for
   * under the rail joints.
   */
  const k = score.kit;
  if (k > 0) hit(at, 'kick');
  if (k >= 0.5) hit(at + BEAT * 1, 'brush');
  if (k >= 0.8) hit(at + BEAT * 2.75, 'kick');
  if (k >= 0.5) hit(at + BEAT * 3, 'brush');
  if (k >= 0.9 && bar % 4 === 3) hit(at + BEAT * 3.5 + swing, 'rim');
  const hats = k >= 0.8 ? 8 : k >= 0.5 ? 4 : k > 0 ? 2 : 0;
  for (let i = 0; i < hats; i++) {
    // Swung offbeats: the eighth notes land late, which is the whole feel.
    const step = 8 / hats;
    hit(at + i * step * (BEAT / 2) + (i % 2 === 1 ? swing : 0), 'hat');
  }

  // Every few bars a couple of notes drift over the top, off the beat and
  // out of the pentatonic, and then nothing for a while. A melody that
  // repeated every loop would be the thing you noticed instead of the work.
  if (Math.random() < score.phrase) {
    const n = 1 + Math.floor(Math.random() * 3);
    let k = Math.floor(Math.random() * score.melody.length);
    for (let i = 0; i < n; i++) {
      k = Math.max(0, Math.min(score.melody.length - 1, k + (Math.random() < 0.5 ? -1 : 1)));
      rhodes(score.melody[k]! * 2, at + BEAT * (1 + i * 0.75) + swing, 0.022, BEAT * 1.1);
    }
  }
}

function startCrackle(): void {
  if (!ctx || score.crackle <= 0) return;
  const c = ctx;
  const len = Math.floor(c.sampleRate * 4);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    // Mostly quiet hiss, with the occasional pop of dust in the groove.
    data[i] = (Math.random() * 2 - 1) * 0.08;
    if (Math.random() < 0.00018) data[i] = (Math.random() * 2 - 1) * 0.9;
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1400;
  const g = c.createGain();
  g.gain.value = score.crackle;
  src.connect(hp).connect(g).connect(musicBus!);
  src.start();
  crackle = src;
}

/**
 * Hands the engine a different room's score.
 *
 * The loop is restarted from the top of a fresh bar rather than carried
 * across, because the tempo has changed underneath it: keeping the
 * playhead would land the new progression's first chord part way through
 * a bar of the old one's, which is audible and sounds like a mistake.
 */
function setScore(room: LayoutId): void {
  const next = SCORES[room] ?? LIBRARY_SCORE;
  if (next === score) return;
  score = next;
  BEAT = 60 / score.bpm;
  BAR = BEAT * 4;
  if (!ctx) return;
  nextBar = ctx.currentTime + 0.25;
  barIndex = 0;
  stopCrackle();
  startCrackle();
}

function stopCrackle(): void {
  try {
    crackle?.stop();
  } catch {
    /* already stopped */
  }
  crackle = null;
}

function startMusicEngine(): void {
  if (!ctx || musicTimer) return;
  nextBar = ctx.currentTime + 0.2;
  barIndex = 0;
  startCrackle();
  musicTimer = window.setInterval(() => {
    if (!ctx) return;
    // Keep roughly two bars queued ahead of the playhead.
    while (nextBar < ctx.currentTime + BAR * 2) {
      scheduleBar(nextBar, barIndex++);
      nextBar += BAR;
    }
  }, 250);
}

export function setMusicOn(on: boolean): void {
  musicOn = on;
  fadeMusic(on ? 0.34 : 0);
  savePrefs();
}
export function isMusicOn(): boolean {
  return musicOn;
}

/** Pulls the music down while a focus round is running, then back up. */
export function duckMusic(ducked: boolean): void {
  if (!musicOn) return;
  fadeMusic(ducked ? 0.18 : 0.34);
}

export function stopAudio(): void {
  if (musicTimer) window.clearInterval(musicTimer);
  musicTimer = 0;
  if (ambienceTimer) window.clearInterval(ambienceTimer);
  ambienceTimer = 0;
  stopWind();
  stopRoll();
  stopHearth();
  crackle?.stop();
  crackle = null;
}
