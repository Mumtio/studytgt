export type Phase = 'focus' | 'short' | 'long';

export type PomodoroSettings = {
  focusMin: number;
  shortMin: number;
  longMin: number;
  roundsBeforeLong: number;
};

export const DEFAULT_SETTINGS: PomodoroSettings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  roundsBeforeLong: 4,
};

const STORE_KEY = 'studytgt.settings.v1';

export function loadSettings(): PomodoroSettings {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    const p = (parsed ?? {}) as Partial<PomodoroSettings>;
    const clamp = (v: unknown, lo: number, hi: number, dflt: number): number => {
      const n = Number(v);
      if (!Number.isFinite(n)) return dflt;
      return Math.min(hi, Math.max(lo, Math.round(n)));
    };
    return {
      focusMin: clamp(p.focusMin, 1, 120, DEFAULT_SETTINGS.focusMin),
      shortMin: clamp(p.shortMin, 1, 60, DEFAULT_SETTINGS.shortMin),
      longMin: clamp(p.longMin, 1, 90, DEFAULT_SETTINGS.longMin),
      roundsBeforeLong: clamp(p.roundsBeforeLong, 2, 10, DEFAULT_SETTINGS.roundsBeforeLong),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: PomodoroSettings): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    // Private browsing and blocked storage are fine; settings just reset.
  }
}

export type PomodoroEvents = {
  onPhaseEnd: (ended: Phase, next: Phase) => void;
};

/**
 * Plain timer state machine. It knows nothing about seats or coins; the game
 * decides when it may run and the server decides what the time is worth.
 */
export class Pomodoro {
  settings: PomodoroSettings;
  phase: Phase = 'focus';
  running = false;
  remainingMs: number;
  round = 1;
  roundsDone = 0;
  minutesFocused = 0;

  private focusAccumMs = 0;
  private events: PomodoroEvents;
  /**
   * When the phase on the clock runs out, as wall-clock time.
   *
   * The timer used to be advanced by the render loop's frame delta, and a
   * browser does not run the render loop of a tab you are not looking at.
   * Come back after five minutes and the clock had not moved; the loop's
   * delta is also clamped, so a long gap could not be caught up afterwards
   * either, and the display disagreed with both the wall clock and the
   * server. Now the clock is a deadline and the frame only reads it.
   */
  private endAt = 0;

  constructor(settings: PomodoroSettings, events: PomodoroEvents) {
    this.settings = settings;
    this.events = events;
    this.remainingMs = settings.focusMin * 60_000;
  }

  get isBreak(): boolean {
    return this.phase !== 'focus';
  }

  phaseLengthMs(phase: Phase = this.phase): number {
    const s = this.settings;
    if (phase === 'focus') return s.focusMin * 60_000;
    if (phase === 'short') return s.shortMin * 60_000;
    return s.longMin * 60_000;
  }

  applySettings(s: PomodoroSettings): void {
    this.settings = s;
    if (!this.running) this.remainingMs = this.phaseLengthMs();
    saveSettings(s);
  }

  /** Minutes the phase on the clock right now is set to. */
  currentPhaseMinutes(): number {
    const s = this.settings;
    if (this.phase === 'focus') return s.focusMin;
    if (this.phase === 'short') return s.shortMin;
    return s.longMin;
  }

  /**
   * Retype the length of the phase showing on the clock. Used by the editable
   * clock face, which is faster than opening settings for 'actually make this
   * one 45 minutes'. The new length sticks for future rounds of that phase
   * and restarts the current one, which is what people expect from typing a
   * number into a timer.
   */
  setPhaseMinutes(min: number): void {
    if (!Number.isFinite(min)) return;
    const s = { ...this.settings };
    const n = Math.round(min);
    if (this.phase === 'focus') s.focusMin = Math.min(120, Math.max(1, n));
    else if (this.phase === 'short') s.shortMin = Math.min(60, Math.max(1, n));
    else s.longMin = Math.min(90, Math.max(1, n));
    this.settings = s;
    saveSettings(s);
    this.remainingMs = this.phaseLengthMs();
    // A running clock keeps its deadline in wall-clock time, so retyping the
    // length has to move the deadline too, not just the number on the face.
    if (this.running) this.endAt = Date.now() + this.remainingMs;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.endAt = Date.now() + this.remainingMs;
  }
  pause(): void {
    if (!this.running) return;
    this.remainingMs = Math.max(0, this.endAt - Date.now());
    this.running = false;
  }
  toggle(): void {
    if (this.running) this.pause();
    else this.start();
  }

  /** End the phase on the clock now and move to the next one. */
  skip(): void {
    this.running = true;
    this.endAt = Date.now();
    this.remainingMs = 0;
    this.tick();
  }

  reset(): void {
    this.running = false;
    this.phase = 'focus';
    this.round = 1;
    this.remainingMs = this.phaseLengthMs('focus');
    this.endAt = 0;
    this.focusAccumMs = 0;
  }

  /**
   * Reads the clock. Returns true when a phase boundary was crossed.
   *
   * The frame delta is ignored: what matters is the deadline and the time
   * now, so however long the tab was asleep the clock comes back where it
   * should be. A gap long enough to cross several phases is walked through
   * one at a time, up to a limit — somebody returning after two hours gets
   * the room ready for a fresh round rather than six chimes.
   */
  tick(_dtMs?: number): boolean {
    if (!this.running) return false;
    const now = Date.now();
    const before = this.remainingMs;
    this.remainingMs = this.endAt - now;
    if (this.phase === 'focus') {
      // Only the time that actually elapsed, so a paused or asleep tab
      // cannot inflate the minutes shown at the bottom of the timer.
      this.focusAccumMs += Math.max(0, before - this.remainingMs);
      while (this.focusAccumMs >= 60_000) {
        this.focusAccumMs -= 60_000;
        this.minutesFocused += 1;
      }
    }
    if (this.remainingMs > 0) return false;

    let ended = this.phase;
    let crossed = 0;
    while (this.remainingMs <= 0 && crossed < 8) {
      crossed += 1;
      ended = this.phase;
      let next: Phase;
      if (ended === 'focus') {
        this.roundsDone += 1;
        next = this.roundsDone % this.settings.roundsBeforeLong === 0 ? 'long' : 'short';
      } else {
        next = 'focus';
        this.round += 1;
      }
      this.phase = next;
      this.endAt += this.phaseLengthMs(next);
      this.remainingMs = this.endAt - now;
    }
    if (this.remainingMs <= 0) {
      // Away far longer than the clock can account for: start the next phase
      // from the top instead of pretending to have run all that time.
      this.remainingMs = this.phaseLengthMs();
      this.endAt = now + this.remainingMs;
      this.running = false;
    }
    this.events.onPhaseEnd(ended, this.phase);
    return true;
  }

  label(): string {
    if (this.phase === 'focus') return `Focus · round ${this.round}`;
    if (this.phase === 'short') return 'Short break';
    return 'Long break';
  }

  clockText(): string {
    const ms = Math.max(0, this.remainingMs);
    const total = Math.ceil(ms / 1000);
    const mm = Math.floor(total / 60);
    const ss = total % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  progress(): number {
    const len = this.phaseLengthMs();
    if (len <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - this.remainingMs / len));
  }
}

/** A short, soft two-note chime. No audio files to ship. */
export function chime(up: boolean): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    const notes = up ? [523.25, 783.99] : [392.0, 261.63];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.55);
    });
    setTimeout(() => void ctx.close(), 1400);
  } catch {
    // Audio is a nicety, never a requirement.
  }
}
