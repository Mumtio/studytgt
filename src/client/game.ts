import * as THREE from 'three';
import type { Avatar, Bubble, LeaderRow, Mode, PresenceEntry, Profile, ShopItem } from '../shared/types';
import { THEMES, THEME_BY_ID, customTheme } from '../shared/rooms';
import { PIECE_BY_ID, sanitizeDesign, type CustomDesign } from '../shared/custom';
import { navigateTo } from '@devvit/web/client';
import { makeBuildMode } from './buildmode';
import type { Layout } from '../shared/rooms';
import type { Theme } from '../shared/rooms';
import { disposeRoom, setTextureAnisotropy, type RoomBuild, type SeatProp } from './scene';
import { buildWorld, customDesign, layoutFor, setCustomDesign } from './world';
import { animateAvatar, buildAvatar, type AvatarRig } from './avatar3d';
import { Pomodoro, chime, loadSettings } from './pomodoro';
import { setupTimerWindow } from './timerwin';
import { cameraOffset, moveVector } from './move';
import {
  Sfx,
  duckMusic,
  initAudio,
  isMusicOn,
  isSfxOn,
  setAmbience,
  setListener,
  setMusicOn,
  setSfxOn,
} from './audio';
import { buildResidents, seatedLineFor, type Resident } from './residents';
import { buildTrays } from './tray';
import { EMPTY_TRAY, formatTray, parseTray, type MenuKind, type Tray } from '../shared/menu';
import { buildMinimap } from './minimap';
import { buildStudio } from './studio';
import { matte } from './mats';
import { Api, NetError, joinBreakChannel, joinRoomChannel, type RoomMessage } from './net';
import { makeCreator, renderBoard, renderSeats, renderShop, renderTray } from './ui';
import { themeIdOf, usernameOf } from './ctx';
import './style.css';

/* ------------------------------- dom ---------------------------------- */

const $ = <T extends HTMLElement>(id: string): T => {
  const n = document.getElementById(id);
  if (!n) throw new Error(`missing #${id}`);
  return n as T;
};

const canvas = $<HTMLCanvasElement>('c');
const elPhase = $('phase');
const elClock = $('clock');
const elMini = $('tmini');
const elFill = $('fill');
const elStatus = $('status');
const elStats = $('stats');
const elPrompt = $('prompt');
/**
 * Whether this is a touch device, which decides how every prompt is worded.
 *
 * A phone has no E and no F, so "Press E to sit" is an instruction you
 * cannot follow. Both prompts are tappable already — this only changes what
 * they say.
 */
const touchOnly = ((): boolean => {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
})();
const elTalk = $('talkprompt');
const elToast = $('toast');
const elFade = $('fade');
const elLockHint = $('lockhint');
const elBubbles = $('bubbles');
const elCoins = $('coins');
const elStreak = $('streak');
const elLoading = $('loading');
const elLoadSub = $('loadSub');
const elChatbar = $<HTMLDivElement>('chatbar');
const elChatInput = $<HTMLInputElement>('chatInput');

let toastTimer = 0;
function toast(text: string): void {
  elToast.textContent = text;
  elToast.classList.add('on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elToast.classList.remove('on'), 2600);
}

/* ------------------------------ the camera ----------------------------- */

/**
 * The photo button at the bottom of the screen.
 *
 * The capture itself cannot happen here: a WebGL canvas is allowed to throw
 * its back buffer away as soon as the frame is composited, so reading it
 * outside the frame that drew it gives you a blank picture. So pressing the
 * button only leaves a note, and the frame loop takes the shot and hands it
 * over.
 */
let pendingShot: ((data: string) => void) | null = null;

const studio = buildStudio({
  canvas: $<HTMLCanvasElement>('shotCanvas'),
  root: $('studio'),
  frameRow: $('shotFrames'),
  stickerRow: $('shotStickers'),
  caption: $<HTMLInputElement>('shotCap'),
  size: $<HTMLInputElement>('shotSize'),
  toast,
  onShare: async (jpeg, caption) => {
    try {
      const res = await Api.photo(jpeg, caption);
      return res.ok ? { ok: true, ...(res.url ? { url: res.url } : {}) } : { ok: false, ...(res.reason ? { reason: res.reason } : {}) };
    } catch (error) {
      const reason = error instanceof NetError ? error.message : 'That did not post';
      return { ok: false, reason };
    }
  },
});

$('bShot').addEventListener('click', () => {
  if (studio.isOpen()) return;
  pendingShot = (data) => studio.open(data);
});

/* ------------------------------ theme --------------------------------- */

let theme: Theme = THEME_BY_ID[themeIdOf()] ?? THEMES[0]!;
/** The room this theme is set in: its seats, its walls and its spawn. */
let layout: Layout = layoutFor(theme);

/* ---------------------------- renderer -------------------------------- */

const renderer = (() => {
  try {
    // No antialiasing on purpose: the room is rendered small and blown up
    // with nearest-neighbour, and smoothed edges fight that look.
    return new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }
})();

if (!renderer) {
  elLoading.innerHTML =
    '<div class="big">This device cannot open the 3D room</div>' +
    '<div class="sub">Your browser blocked WebGL. Try the Reddit app, or a different browser, and the library will load.</div>';
  throw new Error('no webgl');
}

renderer.setClearColor(theme.fog);
// Filmic tone mapping plus a slightly hot exposure is what gives the room
// deep shadows and warm highlights instead of one flat mid-grey everywhere.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = theme.light.exposure;
renderer.outputColorSpace = THREE.SRGBColorSpace;
/**
 * Shadow mapping is off.
 *
 * It was a 2048px map stretched over a 32-unit park, which works out at
 * about sixty pixels to the unit — fine for the shape of a table, far too
 * coarse for a blocky animal lit at a shallow angle. What it actually drew
 * was acne: a spiky stipple crawling over the fur and the tree trunks that
 * looked like damage rather than shade. Raising the bias trades that for
 * shadows detached from their objects, and a bigger map costs more than the
 * whole rest of the frame on a phone.
 *
 * So there are none. The rooms are lit by a key, a hemisphere and a fill,
 * and the flat banded shading carries the form on its own. Everything still
 * sets castShadow and receiveShadow, which costs nothing while this is off
 * and means turning it back on is this one line.
 */
renderer.shadowMap.enabled = false;
setTextureAnisotropy(renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color(theme.fog);
scene.fog = new THREE.Fog(theme.fog, 34, 86);

const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 110);

/**
 * How many screen pixels make up one rendered pixel. The room is drawn at a
 * fraction of the window and scaled back up with nearest-neighbour, which is
 * where the chunky pixel-art look comes from; 'S' is the finest grain and 'L'
 * the chunkiest. Everything is still lit and shadowed at full quality, it is
 * just resolved coarsely.
 */
// One render scale, the sharp one.
//
// There used to be three, and the two coarser ones were the problem rather
// than a setting: at two or three screen pixels per rendered pixel the
// park's detail landed on half a pixel each and mushed together. Everything
// is still drawn as pixel art, it is just resolved at the size of the
// screen. If a phone cannot keep up, the lever to pull is shadows, not this.
const PIXEL_SIZE = 1;

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer!.setPixelRatio(1 / PIXEL_SIZE);
  renderer!.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/* ------------------------------ lights -------------------------------- */

// Contrast comes from the gap between these. A flat 0.95 ambient, which is
// what this used to be, washes every surface to the same value and no amount
// of texture detail survives it.
const ambient = new THREE.AmbientLight(0xffffff, 0.3);
scene.add(ambient);
const hemi = new THREE.HemisphereLight(0xffe4bd, 0x3b2f40, 0.55);
scene.add(hemi);

// The key light: sun through the library's windows, or over the park.
const sun = new THREE.DirectionalLight(0xffd9a8, 2.1);
sun.castShadow = false;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -22;
sun.shadow.camera.right = 22;
sun.shadow.camera.top = 20;
sun.shadow.camera.bottom = -20;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0012;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);
sun.target.position.set(-1, 0, 2);

// Cool bounce from the opposite corner, otherwise the side of the room with
// no lamps near it reads as a black mass. It casts nothing: a second shadow
// set from a fill light looks wrong and costs twice as much.
const fill = new THREE.DirectionalLight(0xbcd0ff, 0.5);
scene.add(fill);

/**
 * Puts one time of day on the scene.
 *
 * Contrast comes from the gap between these. A flat 0.95 ambient, which is
 * what this used to be, washes every surface to the same value and no amount
 * of texture detail survives it — so each preset keeps key and ambient apart.
 */
function applyLight(t: Theme): void {
  const L = t.light;
  const el = (L.sunElev * Math.PI) / 180;
  const az = (L.sunBearing * Math.PI) / 180;
  const r = 20;
  sun.position.set(
    Math.sin(az) * Math.cos(el) * r,
    Math.max(4, Math.sin(el) * r),
    Math.cos(az) * Math.cos(el) * r
  );
  sun.color.set(L.sunColor);
  sun.intensity = L.key;
  ambient.intensity = L.ambient;
  hemi.color.set(L.hemiSky);
  hemi.groundColor.set(L.hemiGround);
  hemi.intensity = L.hemi;
  fill.color.set(L.fillColor);
  fill.intensity = L.fill;
  fill.position.set(-sun.position.x * 0.6, 8, -sun.position.z * 0.6);
  renderer!.toneMappingExposure = L.exposure;
}
applyLight(theme);

/* ------------------------------- room --------------------------------- */

let room: RoomBuild = buildWorld(theme);
scene.add(room.group);
setAmbience({
  room: layout.id,
  night: theme.light.time === 'night',
  rain: theme.outside === 'rain',
});

const seatById = new Map<string, SeatProp>();
for (const s of room.seats) seatById.set(s.id, s);

/**
 * A plan of the room in the corner, drawn from the colliders the player is
 * actually walking into. Five zones of a park look alike from two metres
 * off the grass, which is the one thing a prettier park does not fix.
 */
const minimap = buildMinimap($<HTMLCanvasElement>('map'));
minimap.setRoom(room, layout, layout.places);

function rebuildRoom(next: Theme, keepPlayer = false): void {
  theme = next;
  layout = layoutFor(theme);
  scene.remove(room.group);
  disposeRoom(room);
  room = buildWorld(theme);
  scene.add(room.group);
  seatById.clear();
  for (const s of room.seats) seatById.set(s.id, s);
  minimap.setRoom(room, layout, layout.places);
  buildShellPanels();
  scene.background = new THREE.Color(theme.fog);
  scene.fog = new THREE.Fog(theme.fog, 34, 86);
  renderer!.setClearColor(theme.fog);
  applyLight(theme);
  setAmbience({
    room: layout.id,
    night: theme.light.time === 'night',
    rain: theme.outside === 'rain',
  });
  residents.setRoom(layout.id);
  residents.setSolid(resolveCollision);
  trays.setLayout(layout.id);
  shown.clear();
  myTray = { ...EMPTY_TRAY };
  // A custom room rebuilt around you (its owner moved a sofa) leaves you
  // where you stand, unless your seat went with it.
  if (keepPlayer) {
    if (mySeat && !seatById.has(mySeat)) {
      mySeat = null;
      glide = null;
    }
    resolveCollision(player);
    return;
  }
  // The two rooms are different shapes, so a spot that was fine in one can be
  // inside a pond in the other. Start again at the door.
  player.set(layout.spawn.x, 0, layout.spawn.z);
  playerYaw = layout.spawn.yaw;
  resolveCollision(player);
}

/* ---------------------------- custom rooms ---------------------------- */

/** Whether this player owns the custom room they are in. */
let canBuild = false;

/** Rebuilds a custom room from a design, keeping everyone where they are. */
function applyDesign(design: CustomDesign): void {
  setCustomDesign(design);
  rebuildRoom(customTheme(design), true);
}

const HUD_IDS = ['timer', 'topright', 'chatbar', 'bShot', 'map', 'prompt', 'talkprompt', 'bubbles'];
const hudWas = new Map<string, string>();
const build = makeBuildMode({
  canvas,
  camera,
  room: () => room,
  design: () => customDesign(),
  apply: (d) => {
    setCustomDesign(d);
    rebuildRoom(customTheme(d), true);
  },
  save: async (d) => {
    const res = await Api.customSave(d);
    if (res.ok && res.design) applyDesign(res.design);
    return res;
  },
  enter: () => {
    if (mySeat) void standUp();
    keys.clear();
    for (const id of HUD_IDS) {
      const el = document.getElementById(id);
      if (!el) continue;
      hudWas.set(id, el.style.display);
      el.style.display = 'none';
    }
    for (const id of ['seats', 'shop', 'board', 'help', 'tray']) $(id).style.display = 'none';
    $('menu').classList.remove('on');
  },
  leave: () => {
    for (const [id, v] of hudWas) {
      const el = document.getElementById(id);
      if (el) el.style.display = v;
    }
    hudWas.clear();
  },
  toast: (msg) => toast(msg),
});


/* ---------------------------- the regulars ---------------------------- */

// Staff and locals: not players, not server presence, part of the room.
const residents = buildResidents(scene, layout.id);
// `resolveCollision` is a hoisted declaration, so this is the same
// resolver the player gets, handed over before the first frame.
residents.setSolid(resolveCollision);

/* ------------------------------- page 09 ------------------------------ */

/**
 * What is on the tables. Presence carries it, so an order placed by
 * anybody in the room appears in front of their seat for everybody.
 *
 * `shown` is the last tray string drawn at each seat. Without it every
 * heartbeat would tear down and rebuild a mug that had not changed.
 */
const trays = buildTrays(scene);
trays.setLayout(layout.id);
const shown = new Map<string, string>();
let myTray: Tray = { ...EMPTY_TRAY };

function showTray(seatId: string, raw: string): void {
  if (shown.get(seatId) === raw) return;
  shown.set(seatId, raw);
  trays.set(seatId, parseTray(raw));
}

function clearTray(seatId: string): void {
  if (!shown.has(seatId)) return;
  shown.delete(seatId);
  trays.set(seatId, { ...EMPTY_TRAY });
}

/** Every seat's tray, from a full presence list. Seats nobody holds clear. */
function syncTrays(list: PresenceEntry[]): void {
  const held = new Set<string>();
  for (const entry of list) {
    if (!entry.seatId) continue;
    held.add(entry.seatId);
    showTray(entry.seatId, entry.tray ?? '');
  }
  if (mySeat) {
    held.add(mySeat);
    showTray(mySeat, formatTray(myTray));
  }
  for (const seatId of [...shown.keys()]) {
    if (!held.has(seatId)) clearTray(seatId);
  }
}

/* ------------------------------ player -------------------------------- */

let profile: Profile = {
  username: usernameOf(),
  avatar: { species: 'cat', body: '#e8a87c', accent: '#fff1d0', hat: '', face: '', neck: '' },
  coins: 0,
  owned: [],
  totalFocusMin: 0,
  streak: 0,
  dayMinutes: 0,
  onboarded: false,
};
let shop: ShopItem[] = [];
let leaders: LeaderRow[] = [];
let seats: Record<string, string> = {};

let myRig: AvatarRig = buildAvatar(profile.avatar);
scene.add(myRig.group);
// Spawned facing the shelves, with enough room behind for the orbit camera to
// stay inside the walls.
const player = new THREE.Vector3(layout.spawn.x, 0, layout.spawn.z);
// camYaw is always playerYaw + PI: the camera sits behind and looks the way
// the character faces.
let playerYaw = layout.spawn.yaw;
let mySeat: string | null = null;
let walking = false;
let moveTarget: THREE.Vector3 | null = null;

function rebuildMyAvatar(a: Avatar): void {
  const pose = myRig.pose;
  myRig.group.removeFromParent();
  myRig = buildAvatar(a);
  myRig.pose = pose;
  scene.add(myRig.group);
  buildPaws(a);
}

/**
 * Your own front paws for the first-person view. They live in world space and
 * are placed on the actual table surface in front of your seat, so they rest
 * on the desk instead of hanging in the air. Only drawn in first person, where
 * the rest of your body is hidden.
 */
let paws: THREE.Group | null = null;
function buildPaws(a: Avatar): void {
  paws?.removeFromParent();
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const limb = matte({ color: a.species === 'panda' ? '#2f2630' : a.body });
  const pad = matte({ color: a.accent });
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(geo, limb);
    arm.scale.set(0.095, 0.085, 0.34);
    arm.position.set(0.27 * s, 0.004, -0.2);
    const paw = new THREE.Mesh(geo, pad);
    paw.scale.set(0.115, 0.075, 0.15);
    paw.position.set(0.27 * s, -0.003, 0.01);
    g.add(arm, paw);
  }
  g.visible = false;
  scene.add(g);
  paws = g;
}

/** How far in front of each kind of seat the table surface is. */
const SURFACE: Record<string, { reach: number; y: number }> = {
  desk: { reach: 1.26, y: 1.135 },
  chair: { reach: 1.3, y: 1.165 },
  stool: { reach: 0.88, y: 1.115 },
  // A train bay. The table is between two facing seats rather than in
  // front of one, so the reach is short: any further and your paws would
  // be in the lap of whoever is sitting opposite.
  booth: { reach: 0.72, y: 1.11 },
};

/* --------------------------- remote players --------------------------- */

type Remote = {
  rig: AvatarRig;
  entry: PresenceEntry;
  tag: HTMLDivElement;
  tagName: HTMLSpanElement;
  tagState: HTMLSpanElement;
  bubble: HTMLDivElement | null;
  bubbleUntil: number;
  home: THREE.Vector3;
  wander: number;
};
const remotes = new Map<string, Remote>();

/** Break players are not position-synced, so they gather on the lounge rug. */
function loungeSpot(username: string, index: number): THREE.Vector3 {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (h * 31 + username.charCodeAt(i)) % 997;
  const a = ((h % 100) / 100) * Math.PI * 2 + index * 0.7;
  const r = 1.9 + ((h % 7) / 7) * 1.2;
  return new THREE.Vector3(-6.5 + Math.cos(a) * r, 0, 7 + Math.sin(a) * r);
}

/** Names come from the server, so they are set as text, never as markup. */
function makeTag(entry: PresenceEntry): {
  tag: HTMLDivElement;
  name: HTMLSpanElement;
  state: HTMLSpanElement;
} {
  const tag = document.createElement('div');
  tag.className = entry.npc ? 'nametag npc' : 'nametag';
  const name = document.createElement('span');
  const state = document.createElement('span');
  state.className = 'st';
  tag.append(name, state);
  elBubbles.append(tag);
  return { tag, name, state };
}

function upsertRemote(entry: PresenceEntry, index: number): void {
  if (entry.username === profile.username) return;
  let r = remotes.get(entry.username);
  if (!r) {
    const rig = buildAvatar(entry.avatar);
    scene.add(rig.group);
    const tagParts = makeTag(entry);
    r = {
      rig,
      entry,
      tag: tagParts.tag,
      tagName: tagParts.name,
      tagState: tagParts.state,
      bubble: null,
      bubbleUntil: 0,
      home: loungeSpot(entry.username, index),
      wander: Math.random() * 6.28,
    };
    remotes.set(entry.username, r);
  } else {
    const changedLook = JSON.stringify(r.entry.avatar) !== JSON.stringify(entry.avatar);
    r.entry = entry;
    if (changedLook) {
      r.rig.group.removeFromParent();
      const rig = buildAvatar(entry.avatar);
      scene.add(rig.group);
      r.rig = rig;
    }
  }
}

function dropRemote(username: string): void {
  const r = remotes.get(username);
  if (!r) return;
  r.rig.group.removeFromParent();
  r.tag.remove();
  r.bubble?.remove();
  remotes.delete(username);
}

function syncPresence(list: PresenceEntry[]): void {
  const seen = new Set<string>();
  list.forEach((entry, i) => {
    seen.add(entry.username);
    upsertRemote(entry, i);
  });
  for (const name of [...remotes.keys()]) {
    if (!seen.has(name)) dropRemote(name);
  }
  syncTrays(list);
}

/* ------------------------------ pomodoro ------------------------------ */

const pomo = new Pomodoro(loadSettings(), {
  onPhaseEnd: (ended, next) => {
    chime(next === 'focus');
    if (ended === 'focus') {
      toast(next === 'long' ? 'Long break. Go stretch.' : 'Break time. Say hi to the room.');
    } else {
      toast('Back to it. Focus round starting.');
    }
    if (next !== 'focus') enterBreak();
    else leaveBreak();
    void beat();
  },
});

function currentMode(): Mode {
  if (pomo.isBreak) return 'break';
  if (mySeat && pomo.running) return 'studying';
  return 'idle';
}

/* -------------------------------- chat -------------------------------- */

let lastBubbleTs = 0;
// The chat bar is always there now: Enter puts the cursor in it, focus round
// or not. It used to appear only on a break, which in a quiet room meant
// never.
const chatOpen = true;
elChatbar.style.display = 'flex';
// The bar is centred but goes full width on a narrow screen, where it would
// otherwise land on top of the map.
$('map').classList.add('up');

function enterBreak(): void {
  void pullChat();
}
function leaveBreak(): void {
  elChatInput.blur();
}

async function pullChat(): Promise<void> {
  try {
    const res = await Api.chatRecent(lastBubbleTs);
    if (!res.ok) return;
    for (const b of res.bubbles) showBubble(b);
  } catch {
    // Not worth a toast: the bubbles will come through on the next nudge.
  }
}

function showBubble(b: Bubble): void {
  lastBubbleTs = Math.max(lastBubbleTs, b.ts);
  const target = b.username === profile.username ? null : remotes.get(b.username);
  if (b.username === profile.username) {
    spawnSelfBubble(b);
    return;
  }
  if (!target) return;
  target.bubble?.remove();
  const node = document.createElement('div');
  node.className = 'bubble';
  const who = document.createElement('b');
  who.textContent = b.username;
  const text = document.createElement('span');
  text.textContent = b.text;
  node.append(who, text);
  elBubbles.append(node);
  target.bubble = node;
  target.bubbleUntil = performance.now() + 7000;
}

/**
 * Bubbles over the residents. They use the same projected-DOM trick as the
 * player bubbles, but they are driven locally: nothing about talking to the
 * staff touches the server.
 */
const npcBubbles = new Map<string, { node: HTMLDivElement; until: number; at: THREE.Object3D }>();

function sayLocally(key: string, who: string, text: string, at: THREE.Object3D): void {
  npcBubbles.get(key)?.node.remove();
  const node = document.createElement('div');
  node.className = 'bubble npc';
  const name = document.createElement('b');
  name.textContent = who;
  const body = document.createElement('span');
  body.textContent = text;
  node.append(name, body);
  elBubbles.append(node);
  npcBubbles.set(key, { node, until: performance.now() + 6500, at });
  Sfx.talk(0.9 + Math.random() * 0.3);
}

let selfBubble: HTMLDivElement | null = null;
let selfBubbleUntil = 0;
function spawnSelfBubble(b: Bubble): void {
  selfBubble?.remove();
  const node = document.createElement('div');
  node.className = 'bubble';
  const who = document.createElement('b');
  who.textContent = 'you';
  const text = document.createElement('span');
  text.textContent = b.text;
  node.append(who, text);
  elBubbles.append(node);
  selfBubble = node;
  selfBubbleUntil = performance.now() + 7000;
}

async function sendChat(text: string): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  try {
    const res = await Api.chatSend(clean);
    if (!res.ok) {
      toast(res.reason ?? 'Could not send that.');
      return;
    }
    for (const b of res.bubbles) showBubble(b);
  } catch (err) {
    toast(err instanceof NetError ? err.message : 'Could not send that.');
  }
}

$('chatSend').addEventListener('click', () => {
  void sendChat(elChatInput.value);
  elChatInput.value = '';
});
elChatInput.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') {
    void sendChat(elChatInput.value);
    elChatInput.value = '';
  }
});
for (const btn of document.querySelectorAll<HTMLButtonElement>('#emotes button')) {
  btn.addEventListener('click', () => void sendChat(btn.dataset['emote'] ?? '👋'));
}

/* ------------------------------- input -------------------------------- */

const keys = new Set<string>();
let firstPerson = false;
let camYaw = 0;
let camPitch = -0.2;
const camAnchor = new THREE.Vector3();
const camProbe = new THREE.Vector3();
const worldProbe = new THREE.Vector3();

/**
 * Is there geometry, or the edge of the world, at this camera position?
 *
 * `from` is the player. Anything the player is standing or sitting
 * inside is skipped, because it cannot be between the lens and them: a
 * seated player is in their own chair, and once chairs had colliders
 * that read as "blocked at step one" every frame. The arm collapsed to
 * its hard minimum and stayed there, so the view was the inside of the
 * avatar and the zoom did nothing.
 */
function cameraBlocked(p: THREE.Vector3, from?: THREE.Vector3): boolean {
  if (Math.abs(p.x) > layout.camBounds.x || Math.abs(p.z) > layout.camBounds.z) return true;
  // A margin, so the lens stops before the leaves rather than inside them.
  const pad = 0.18;
  // Indoors the walls are not obstacles for the camera. Standing anywhere
  // near one, the arm used to fold up against it and leave you looking at
  // the back of your own head; now the camera goes outside and the wall in
  // the way is faded out instead. Outdoors the boundary still holds, because
  // there is nothing out there to look at.
  const openShell = (room.shell?.length ?? 0) > 0;
  for (const box of room.colliders) {
    if (openShell && (box.max.x - box.min.x > 12 || box.max.z - box.min.z > 12)) continue;
    // Lamp posts, fence posts, saplings: narrower than the camera's own
    // margin. Walking past a line of them used to pull the camera in and
    // let it back out once a second, which looks like the game zooming by
    // itself. A post crossing the view for a moment is the lesser evil.
    if (box.max.x - box.min.x < 0.62 && box.max.z - box.min.z < 0.62) continue;
    // The thing the player is in is not in the way of the player.
    if (
      from &&
      from.x > box.min.x - pad && from.x < box.max.x + pad &&
      from.z > box.min.z - pad && from.z < box.max.z + pad
    ) {
      continue;
    }
    if (
      p.x > box.min.x - pad && p.x < box.max.x + pad &&
      p.y > box.min.y - pad && p.y < box.max.y + pad &&
      p.z > box.min.z - pad && p.z < box.max.z + pad
    ) {
      return true;
    }
  }
  return false;
}

/* -------------------- seeing in through the walls --------------------- */

/**
 * The room's shell, grouped into five panels: four walls and the roof.
 *
 * Each panel fades out while it is between the lens and the player, so a
 * camera outside the room looks straight into it, and one lifted over the
 * player's head looks down through the ceiling. Whole panels, not single
 * meshes: fading a wall and leaving its skirting, its window and the
 * picture hung on it floating in the air is worse than not fading it.
 */
type ShellPanel = {
  /** Which face of the room this is: n, s, e, w or up. */
  side: string;
  box: THREE.Box3;
  parts: THREE.Mesh[];
  mats: (THREE.Material & { opacity: number })[];
  /** Glazing in this panel, each with the opacity it was authored at. */
  glaze: { mat: THREE.Material & { opacity: number }; base: number }[];
  fade: number;
};
let shellPanels: ShellPanel[] = [];

function buildShellPanels(): void {
  shellPanels = [];
  const pieces = room.shell;
  if (!pieces || !pieces.length) return;
  room.group.updateMatrixWorld(true);
  const bySide = new Map<string, THREE.Mesh[]>();
  const ceiling = room.ceilingY ?? 2.2;
  for (const obj of pieces) {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) continue;
    const box = new THREE.Box3().setFromObject(mesh);
    // The slab under the floor is shell, and is never in anybody's way.
    if (box.max.y < 0.4) continue;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const side =
      box.min.y > ceiling
        ? 'up'
        : Math.abs(cx) / layout.bounds.x > Math.abs(cz) / layout.bounds.z
          ? cx > 0
            ? 'e'
            : 'w'
          : cz > 0
            ? 's'
            : 'n';
    const list = bySide.get(side);
    if (list) list.push(mesh);
    else bySide.set(side, [mesh]);
  }
  for (const [side, parts] of bySide.entries()) {
    const box = new THREE.Box3();
    const mats: (THREE.Material & { opacity: number })[] = [];
    for (const mesh of parts) {
      box.union(new THREE.Box3().setFromObject(mesh));
      // Its own copy of the material: these are shared by colour, and one
      // wall going transparent must not take a table with it.
      const mat = (mesh.material as THREE.Material).clone() as THREE.Material & {
        opacity: number;
      };
      mesh.material = mat;
      mats.push(mat);
    }
    shellPanels.push({ side, box, parts, mats, glaze: [], fade: 1 });
  }
  assignGlaze();
}

/**
 * Hands each pane to the wall it is set into.
 *
 * A glazed wall is two things: an opaque frame in `shell`, and tint, rain
 * and condensation in `glaze`. Only the frame can be driven by opacity
 * directly, so the glazing is matched to a panel here, by which panel's
 * box encloses it, and then faded alongside it in fadeShell.
 *
 * Containment is the whole test, and it is enough because the panel boxes
 * are thin slabs at the edges of the room. Anything outside all of them --
 * the backdrop, the weather in the air beyond the glass, the water in the
 * fountain -- matches nothing and is left alone, which is what should
 * happen to all three.
 */
function assignGlaze(): void {
  const panes = room.glaze;
  if (!panes || !panes.length || !shellPanels.length) return;
  const at = new THREE.Vector3();
  for (const mesh of panes) {
    if (!mesh.isMesh) continue;
    /*
     * A pane may name its own wall.
     *
     * The garden, the hedge and the tree line stand outside the glass,
     * so no panel box encloses them -- but they are squarely between a
     * camera that has gone outside and the room it is looking into, and
     * left solid they hide everything the faded wall just revealed.
     * They say which wall they belong to instead of being found by
     * containment, and then fade with it.
     */
    const named = mesh.userData['glazeSide'];
    if (typeof named === 'string') {
      const panel = shellPanels.find((pp) => pp.side === named);
      if (panel) {
        const m = mesh.material as THREE.Material & { opacity: number };
        panel.glaze.push({ mat: m, base: m.opacity });
      }
      continue;
    }
    at.setFromMatrixPosition(mesh.matrixWorld);
    let best: ShellPanel | null = null;
    let bestVol = Infinity;
    for (const panel of shellPanels) {
      // A pane sits a few centimetres proud of its own frame, so the box
      // is given that much slack before it is asked the question.
      if (!panel.box.containsPoint(at) && panel.box.distanceToPoint(at) > 0.35) continue;
      const s = panel.box.getSize(new THREE.Vector3());
      const vol = s.x * s.y * s.z;
      // Walls meet at the corners. The smaller box is the better claim.
      if (vol < bestVol) {
        bestVol = vol;
        best = panel;
      }
    }
    if (!best) continue;
    const mat = mesh.material as THREE.Material & { opacity: number };
    best.glaze.push({ mat, base: mat.opacity });
  }
}

/**
 * Is the lens on the far side of this wall, looking in?
 *
 * The segment test alone was not enough. A panel's box is the union of
 * everything on that wall -- the boards, the cream band above them, the
 * skirting, and the window reveals and head beams that stand proud of
 * the plaster -- so it reaches a good way into the room. Stand with your
 * back to the north wall and the camera, six metres behind you and still
 * indoors, is inside that box: the segment "hits" it and the wall you
 * are facing vanished while you looked straight at it.
 *
 * A wall should only disappear when it is between the lens and the
 * player, which means the lens has to be past it. The room's own
 * walkable bounds are where "past it" starts: the player can never be
 * outside them, the walls stand just beyond them, so a camera beyond
 * them on this wall's side is behind this wall and nowhere else.
 */
function outsideOf(panel: ShellPanel, cam: THREE.Vector3): boolean {
  switch (panel.side) {
    case 'n':
      return cam.z < -layout.bounds.z;
    case 's':
      return cam.z > layout.bounds.z;
    case 'w':
      return cam.x < -layout.bounds.x;
    case 'e':
      return cam.x > layout.bounds.x;
    // The roof, which is only ever in the way from above it.
    default:
      return cam.y > (room.ceilingY ?? 2.2);
  }
}
/** Does the line from the camera to the player pass through this box? */
function segmentHitsBox(a: THREE.Vector3, b: THREE.Vector3, box: THREE.Box3): boolean {
  let tmin = 0;
  let tmax = 1;
  for (const axis of ['x', 'y', 'z'] as const) {
    const d = b[axis] - a[axis];
    const lo = box.min[axis];
    const hi = box.max[axis];
    if (Math.abs(d) < 1e-6) {
      if (a[axis] < lo || a[axis] > hi) return false;
      continue;
    }
    const t1 = (lo - a[axis]) / d;
    const t2 = (hi - a[axis]) / d;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmin > tmax) return false;
  }
  return true;
}

/**
 * Fades whatever is in the way, and brings it back once it is not.
 *
 * Out fast and in slow, for the same reason the camera arm opens slowly: a
 * wall that flickers back on for one frame as you turn is worse than a wall
 * that takes a moment to come back.
 */
/**
 * Is the camera out beyond this wall?
 *
 * A wall the lens has gone behind is in the way of the view even when it
 * is not between the lens and the player: from outside a corner the two
 * near walls frame half the screen while the line to the player passes
 * clear of both. So a wall also fades whenever the camera is on its far
 * side, which is what lets a room be looked into as a cutaway. Rooms that
 * keep the camera inside (camInside) never reach this.
 */
function cameraBeyond(side: string, box: THREE.Box3, p: THREE.Vector3): boolean {
  const b = layout.bounds;
  const m = 0.45;
  if (side === 'n') return p.z < -b.z - m;
  if (side === 's') return p.z > b.z + m;
  if (side === 'w') return p.x < -b.x - m;
  if (side === 'e') return p.x > b.x + m;
  if (side === 'up') return p.y > box.min.y;
  return false;
}

function fadeShell(dt: number, from: THREE.Vector3, to: THREE.Vector3, off: boolean): void {
  for (const panel of shellPanels) {
    // The roof also goes whenever the lens is above its underside: a camera
    // looking down from outside a wall otherwise sees the top of the
    // ceiling slab in front of the room, because its centre ray leaves
    // through the wall and never touches the roof.
    const above = panel.side === 'up' && from.y > panel.box.min.y;
    const want =
      !off &&
      (above ||
        (outsideOf(panel, from) && segmentHitsBox(from, to, panel.box)) ||
        cameraBeyond(panel.side, panel.box, from))
        ? 0
        : 1;
    const rate = want < panel.fade ? 10 : 2.8;
    panel.fade += (want - panel.fade) * Math.min(1, dt * rate);
    if (Math.abs(panel.fade - want) < 0.01) panel.fade = want;
    const solid = panel.fade > 0.995;
    for (const mat of panel.mats) {
      // Three.js compiles `transparent` into the shader program, so flipping
      // it needs a recompile — but only on the frame it actually flips.
      if (mat.transparent === solid) {
        mat.transparent = !solid;
        mat.needsUpdate = true;
      }
      mat.opacity = panel.fade;
      mat.depthWrite = solid;
    }
    for (const mesh of panel.parts) mesh.visible = panel.fade > 0.02;
    // Glass keeps the opacity it was drawn at and is scaled by the fade,
    // so a 20% pane goes 0.2 -> 0 rather than flashing to solid first.
    // `visible` is deliberately left alone here: the greenhouse's rain
    // sheets are glazing *and* weather, and the weather owns that flag.
    for (const g of panel.glaze) g.mat.opacity = g.base * panel.fade;
  }
}

buildShellPanels();

/**
 * How much of the camera's arm is clear: 1 is the full distance, less means
 * something is in the way that far along. Moving the camera along its own
 * arm keeps the player in the middle of the screen; sliding it sideways
 * does not.
 */
function clearArmFraction(anchor: THREE.Vector3, wanted: THREE.Vector3): number {
  const STEPS = 16;
  // In a room the camera may not leave, the box is a hard stop and the
  // shortest the arm may get is a distance — enough to be out of the
  // avatar, and no more. A fraction of the orbit will not do there: 45%
  // of six metres is still outside a carriage four and a half across,
  // which is how the camera ended up out in the rain. Everywhere else
  // both of those stay as they were, because the park's gate spawn
  // stands on its own boundary and a hard stop would jam the lens into
  // the back of the player's head.
  const inside = layout.camInside === true;
  const len = anchor.distanceTo(wanted);
  // How short the arm may get. A distance keeps the lens out of the
  // player's head while letting it come all the way in past furniture;
  // the 45% fallback is a fraction of an arm the room knows nothing
  // about, and in a crowded room it strands the camera inside a table.
  const minArm = inside ? 0.9 : layout.camMinArm;
  const floor =
    minArm !== undefined ? (len > 1e-4 ? Math.min(1, minArm / len) : 1) : 0.45;
  /*
   * A room with an open shell clamps the arm against its camera box too.
   *
   * `cameraBlocked` already fails any probe outside the box, so the box
   * was always enforced -- but as a stepped search, which stops the arm
   * at whichever of sixteen samples first left the box and then lets the
   * floor push it back. Clipping the arm against the box directly is the
   * same containment as a smooth geometric limit, so the lens slides out
   * to the boundary and stays there instead of stepping in and out of it
   * as the player turns.
   */
  const freeArm = layout.camFreeArm === true;
  const limit = inside || freeArm ? boundsFraction(anchor, wanted) : 1;
  /*
   * Furniture does not shorten the arm in a free-arm room, for exactly
   * the reasons the `camInside` branch below gives: the walls already
   * fade, the box already clamps, and the only thing the furniture test
   * adds is a distance that changes while the player stands still and
   * rotates. The difference here is that the lens is still allowed out
   * through the walls, which is what makes the shop something you can
   * look into rather than only out of.
   */
  /*
   * Indoors, furniture does not shorten the arm.
   *
   * It used to. Sweeping the camera round a room full of chairs, tables
   * and partitions meant the arm was blocked for part of every turn and
   * clear for the rest, so the distance changed while the player was
   * only rotating. That reads as the game zooming by itself, and beside
   * the hearth armchairs it read as the lens diving into the avatar's
   * back.
   *
   * A room with `camInside` already has a hard box the lens may not
   * leave, and `fadeShell` already fades whatever wall is between the
   * lens and the player. Between them there is nothing left for the
   * furniture test to protect against: the worst it can do is put a
   * sofa in the foreground for a moment, which is what a camera in a
   * real room does. The distance is now the player's to set, with the
   * wheel, and the room's to clamp, which is a smooth geometric limit
   * rather than a step that flips frame to frame.
   */
  if (inside || freeArm) return limit;
  /*
   * The floor may not push the lens back into something solid.
   *
   * It exists so the camera never ends up inside the avatar, and in a
   * carriage four metres across nothing else is ever within its 0.9 m. A
   * sixteen-metre room is full of furniture: stand beside the lodge's sofa
   * or in the mouth of its reading alcove and the nearest blocker is well
   * inside 0.9, so the floor overrode the arm and planted the camera in
   * the upholstery -- a screenful of timber with the player's back in it.
   *
   * So the floor is capped by the last clear step, and a second, much
   * harder minimum keeps the lens out of the avatar itself. Where nothing
   * is within 0.9 this is exactly the old behaviour.
   */
  const skin = len > 1e-4 ? Math.min(1, 0.85 / len) : 1;
  for (let k = 1; k <= STEPS; k++) {
    camProbe.lerpVectors(anchor, wanted, k / STEPS);
    /*
     * Test the obstacle at the height the lens will actually be, not at
     * the height this step happens to be passing through.
     *
     * The arm starts at the player's chest and rises, so its first steps
     * are at knee and waist height -- inside the collider of any chair the
     * player is standing beside. That read as "blocked at step one" and
     * collapsed the arm onto the avatar, so rotating the camera next to
     * furniture zoomed hard into the player's back. The lens ends up well
     * above a chair; only something tall enough to reach it -- a wall, the
     * chimney, an alcove partition -- should shorten the arm.
     */
    camProbe.y = wanted.y;
    if (cameraBlocked(camProbe, anchor)) {
      const clear = (k - 1) / STEPS;
      return Math.min(limit, Math.max(skin, Math.min(floor, clear)));
    }
  }
  return Math.min(limit, 1);
}

/**
 * How much of the arm stays inside the room's camera box.
 *
 * For a `camInside` or `camFreeArm` room. The box used to be enforced by
 * `cameraBlocked` alone, which stops the arm at the last clear step but
 * never below its floor — so a short enough room pushed the lens through
 * its own wall anyway. Clipping the arm against the box is the same
 * containment taken along the arm itself: the camera comes in towards the
 * player rather than sliding along an invisible pane, which is what
 * swings the view while you stand still.
 *
 * The anchor is the player, who is always inside the box, so the ray
 * leaves through exactly one face per axis and the nearest exit wins.
 */
function boundsFraction(anchor: THREE.Vector3, wanted: THREE.Vector3): number {
  const b = layout.camBounds;
  let f = 1;
  const axis = (a: number, w: number, lo: number, hi: number): void => {
    const d = w - a;
    if (Math.abs(d) < 1e-6) return;
    const t = d > 0 ? (hi - a) / d : (lo - a) / d;
    if (t < f) f = Math.max(0, t);
  };
  axis(anchor.x, wanted.x, -b.x, b.x);
  axis(anchor.y, wanted.y, b.minY, b.maxY);
  axis(anchor.z, wanted.z, -b.z, b.z);
  return f;
}

/**
 * The fraction of the arm actually in use, which lags the measurement above.
 *
 * It closes the instant something gets in the way — a camera inside a tree
 * is useless — and opens again slowly, over about a second and a half. Both
 * directions at once is what made the view pump in and out while walking:
 * the park is full of small obstacles, and the arm was snapping back to full
 * length the moment each one passed.
 */
let camArm = 1;
let camDist = 6.0;
let pointerLocked = false;

function typing(): boolean {
  const node = document.activeElement;
  return node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;
}

window.addEventListener('keydown', (e) => {
  if (typing()) return;
  // The studio is a full-screen sheet: W and A in front of it are somebody
  // reaching for the caption box, not somebody walking into a wall.
  if (studio.isOpen()) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  initAudio();
  if (k === 'v') toggleView();
  if (k === 'e') void toggleSeat();
  if (k === 't') tryToggleTimer();
  if (k === 'f') talkToNearest();
  if (k === 'm') toggleMenu();
  if (k === 'n') setMap(!minimap.visible());
  if (k === 'enter' && chatOpen) elChatInput.focus();
  if (k === 'escape') {
    for (const id of ['seats', 'shop', 'board', 'help']) $(id).style.display = 'none';
    $('menu').classList.remove('on');
  }
  if (['w', 'a', 's', 'd', ' '].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

let dragging = false;
let lastX = 0;
let lastY = 0;
let dragMoved = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  dragMoved = 0;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (pointerLocked) {
    camYaw -= e.movementX * 0.0022;
    camPitch = Math.max(-1.1, Math.min(0.8, camPitch - e.movementY * 0.0022));
    return;
  }
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  camYaw -= dx * 0.005;
  camPitch = Math.max(-1.1, Math.min(0.8, camPitch - dy * 0.004));
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (dragMoved < 6) handleClick(e);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camDist = Math.max(2.0, Math.min(12, camDist + Math.sign(e.deltaY) * 0.6));
}, { passive: false });

document.addEventListener('pointerdown', () => initAudio(), { once: false });
canvas.addEventListener('click', () => {
  if (!firstPerson) return;
  if (!pointerLocked && canvas.requestPointerLock) void canvas.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  elLockHint.style.display = firstPerson && !pointerLocked ? 'block' : 'none';
});

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function handleClick(e: PointerEvent): void {
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);

  const markers = room.seats.map((s) => s.marker);
  const hit = raycaster.intersectObjects(markers, false)[0];
  if (hit) {
    const seat = room.seats.find((s) => s.marker === hit.object);
    if (seat) {
      void requestSeat(seat.id);
      return;
    }
  }
  if (firstPerson) return;
  const point = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(floorPlane, point)) {
    // Clicking the ground while seated means getting up and going there.
    // Standing up was `E` and the prompt and nothing else, which on a phone
    // left no way out of a chair at all.
    if (mySeat) {
      const to = point.clone();
      void standUp().then(() => {
        moveTarget = to;
      });
      return;
    }
    moveTarget = point.clone();
  }
}

function toggleView(): void {
  firstPerson = !firstPerson;
  canvas.classList.toggle('fp', firstPerson);
  $('bView').textContent = firstPerson ? 'View: 1st' : 'View: 3rd';
  elLockHint.style.display = firstPerson && !pointerLocked ? 'block' : 'none';
  if (!firstPerson && document.pointerLockElement) document.exitPointerLock();
  // Start looking the way the body faces; from here the view is the
  // player's to turn, and the body follows it rather than the reverse.
  if (firstPerson) {
    camYaw = playerYaw + Math.PI;
    camPitch = 0;
  }
}

/* ------------------------------- talking ------------------------------ */

/** Whoever you could strike up a conversation with from where you stand. */
type TalkTarget =
  | { kind: 'resident'; who: Resident }
  | { kind: 'seated'; name: string; at: THREE.Object3D };

function nearestTalkable(): TalkTarget | null {
  if (firstPerson && mySeat) return null;
  const px = mySeat ? seatById.get(mySeat)?.x ?? player.x : player.x;
  const pz = mySeat ? seatById.get(mySeat)?.z ?? player.z : player.z;

  const res = residents.nearest(px, pz, 2.9);
  let bestD = res
    ? Math.hypot(res.rig.group.position.x - px, res.rig.group.position.z - pz)
    : Infinity;
  let best: TalkTarget | null = res ? { kind: 'resident', who: res } : null;

  // The study buddies the server seats in the room can be leaned over too.
  for (const r of remotes.values()) {
    if (!r.entry.npc) continue;
    const d = Math.hypot(r.rig.group.position.x - px, r.rig.group.position.z - pz);
    if (d < Math.min(2.9, bestD)) {
      bestD = d;
      best = { kind: 'seated', name: r.entry.username, at: r.rig.group };
    }
  }
  return best;
}

function talkToNearest(): void {
  const target = nearestTalkable();
  if (!target) return;
  initAudio();
  if (target.kind === 'resident') {
    sayLocally(target.who.id, target.who.name, residents.nextLine(target.who), target.who.rig.group);
  } else {
    sayLocally(target.name, target.name, seatedLineFor(target.name), target.at);
  }
}

elTalk.addEventListener('click', talkToNearest);
elPrompt.addEventListener('click', () => void toggleSeat());

if (touchOnly) {
  // The welcome panel is written for a keyboard. On a phone there is none.
  $('howText').innerHTML =
    '<b>1.</b> Tap the ground to walk there, and tap a pink seat marker to sit down. ' +
    '<b>Seats</b> in the menu jumps you straight to a free one.<br /><br />' +
    '<b>2.</b> Press <b>Start</b> to run your pomodoro. Every focused minute pays one coin. ' +
    'Standing up pauses it.<br /><br />' +
    '<b>3.</b> Tap the chat box at the bottom to say something to everyone in the room.<br /><br />' +
    '<b>4.</b> Spend coins in the <b>Shop</b> on hats, glasses and scarves.<br /><br />' +
    '<b>5.</b> Tap <b>&#128247; Photo</b> to take a picture of the room, add a frame, ' +
    'stickers and a caption, and post it to the subreddit.';
}

/* ------------------------------- seats -------------------------------- */

function nearestFreeSeat(): SeatProp | null {
  let best: SeatProp | null = null;
  let bestD = 1.6;
  for (const s of room.seats) {
    const holder = seats[s.id];
    if (holder && holder !== profile.username) continue;
    // Measured to the pink square you stand on, not to the chair, because the
    // chair itself is behind a table you cannot walk into.
    const d = Math.hypot(s.standX - player.x, s.standZ - player.z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/**
 * A short eased glide between standing and sitting. Without it you teleport,
 * which reads as a glitch, and the legs snap into the seated pose mid-step.
 */
type Glide = {
  t: number;
  dur: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  fromYaw: number;
  toYaw: number;
};
let glide: Glide | null = null;

/** Shortest way round the circle, so turning never takes the long way. */
function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function glideTo(toX: number, toZ: number, toYaw: number, dur = 0.42): void {
  glide = {
    t: 0,
    dur,
    fromX: player.x,
    fromZ: player.z,
    toX,
    toZ,
    fromYaw: playerYaw,
    toYaw,
  };
}

async function requestSeat(seatId: string): Promise<void> {
  const seat = seatById.get(seatId);
  if (!seat) return;
  elFade.classList.add('on');
  try {
    const res = await Api.sit(seatId);
    seats = res.seats;
    if (!res.ok) {
      toast(res.reason ?? 'That seat is taken.');
    } else {
      mySeat = seatId;
      myTray = { ...EMPTY_TRAY };
      showTray(seatId, '');
      Sfx.sit();
      glideTo(seat.x, seat.z, seat.ry);
      camYaw = seat.ry + Math.PI;
      moveTarget = null;
      toast(`Seated: ${layout.seatById[seatId]?.label ?? seatId}`);
    }
    refreshSeatPanel();
  } catch (err) {
    toast(err instanceof NetError ? err.message : 'Could not take that seat.');
  } finally {
    window.setTimeout(() => elFade.classList.remove('on'), 180);
  }
  updateHud();
  void beat();
}

async function standUp(): Promise<void> {
  if (!mySeat) return;
  const seat = seatById.get(mySeat);
  clearTray(mySeat);
  myTray = { ...EMPTY_TRAY };
  mySeat = null;
  Sfx.stand();
  if (seat) {
    // Back onto the pink square, facing away from the desk. The old code
    // stepped a fixed 1.1 along +Z regardless of which way the chair faced,
    // which dropped you inside the table and left you unable to move.
    player.set(seat.standX, 0, seat.standZ);
    glide = null;
    playerYaw = seat.ry + Math.PI;
    camYaw = seat.ry;
  }
  if (!pomo.isBreak && pomo.running) {
    pomo.pause();
    toast('Timer paused. Sit back down to keep earning.');
  }
  try {
    const res = await Api.stand();
    seats = res.seats;
    refreshSeatPanel();
  } catch {
    // Presence expires on its own if this fails.
  }
  updateHud();
  void beat();
}

async function toggleSeat(): Promise<void> {
  if (mySeat) {
    await standUp();
    return;
  }
  const seat = nearestFreeSeat();
  if (seat) await requestSeat(seat.id);
  else toast('Walk onto a pink square first, then press E.');
}

function refreshSeatPanel(): void {
  renderSeats(layout.seats, seats, profile.username, (seatId) => void requestSeat(seatId));
}

/* ------------------------------ movement ------------------------------ */

const PLAYER_R = 0.42;

/**
 * Pushes the player out of anything they have ended up overlapping.
 *
 * This replaces a test that simply refused a move when the destination was
 * inside something. That version could not recover: once you were inside a
 * collider — which standing up from a seat reliably did — every direction was
 * refused and you were stuck there for good. Resolving instead of refusing
 * cannot trap anyone, and it slides along walls for free.
 */
function resolveCollision(pos: THREE.Vector3): void {
  for (const box of room.colliders) {
    if (box.max.y < 0.35) continue;
    const cx = Math.max(box.min.x, Math.min(box.max.x, pos.x));
    const cz = Math.max(box.min.z, Math.min(box.max.z, pos.z));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= PLAYER_R * PLAYER_R) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      pos.x = cx + (dx / d) * PLAYER_R;
      pos.z = cz + (dz / d) * PLAYER_R;
    } else {
      // Dead centre inside the box: leave by whichever face is nearest.
      const left = pos.x - box.min.x;
      const right = box.max.x - pos.x;
      const near = pos.z - box.min.z;
      const far = box.max.z - pos.z;
      const m = Math.min(left, right, near, far);
      if (m === left) pos.x = box.min.x - PLAYER_R;
      else if (m === right) pos.x = box.max.x + PLAYER_R;
      else if (m === near) pos.z = box.min.z - PLAYER_R;
      else pos.z = box.max.z + PLAYER_R;
    }
  }
  pos.x = Math.max(-layout.bounds.x, Math.min(layout.bounds.x, pos.x));
  pos.z = Math.max(-layout.bounds.z, Math.min(layout.bounds.z, pos.z));
}

function movePlayer(dt: number): void {
  if (glide) {
    glide.t += dt;
    const k = Math.min(1, glide.t / glide.dur);
    const e = k * k * (3 - 2 * k);
    player.x = glide.fromX + (glide.toX - glide.fromX) * e;
    player.z = glide.fromZ + (glide.toZ - glide.fromZ) * e;
    playerYaw = glide.fromYaw + angleDelta(glide.fromYaw, glide.toYaw) * e;
    walking = k < 1;
    if (k >= 1) glide = null;
    return;
  }
  if (mySeat) {
    walking = false;
    return;
  }
  const run = keys.has('shift') ? 1.9 : 1;
  // At eye height the floor goes past much closer than it does behind the
  // body, so the same pace reads as a sprint. First person walks slower.
  const pace = firstPerson ? 0.6 : 1;
  const speed = 3.8 * run * pace * dt;

  let ix = 0;
  let iz = 0;
  if (keys.has('w') || keys.has('arrowup')) iz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iz += 1;
  if (keys.has('a')) ix -= 1;
  if (keys.has('d')) ix += 1;

  if (ix !== 0 || iz !== 0) moveTarget = null;

  if (ix === 0 && iz === 0 && moveTarget) {
    const dx = moveTarget.x - player.x;
    const dz = moveTarget.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) {
      moveTarget = null;
    } else {
      ix = dx / d;
      iz = dz / d;
      // Walking to a tapped point steers in world space, not camera space.
      const fromX = player.x;
      const fromZ = player.z;
      player.x += ix * speed;
      player.z += iz * speed;
      resolveCollision(player);
      turnTowards(Math.atan2(ix, iz), dt);
      walking = madeProgress(fromX, fromZ, speed);
      // A tapped point behind furniture is not worth pressing into forever.
      if (!walking) moveTarget = null;
      return;
    }
  }

  if (ix === 0 && iz === 0) {
    walking = false;
    return;
  }

  const dir = moveVector(ix, iz, camYaw);
  const fromX = player.x;
  const fromZ = player.z;
  player.x += dir.x * speed;
  player.z += dir.z * speed;
  resolveCollision(player);
  turnTowards(Math.atan2(dir.x, dir.z), dt);
  walking = madeProgress(fromX, fromZ, speed);
}

/**
 * Whether the body actually travelled this frame. Pressing straight into a
 * wall or a desk pushes the body in and the resolver pushes it straight
 * back out, so it goes nowhere and the legs should stand still. Sliding
 * along a wall at an angle still moves, and still walks.
 */
function madeProgress(fromX: number, fromZ: number, step: number): boolean {
  return Math.hypot(player.x - fromX, player.z - fromZ) > step * 0.2;
}

/** Eases the body round to face the way it is going, rather than snapping. */
function turnTowards(target: number, dt: number): void {
  playerYaw += angleDelta(playerYaw, target) * (1 - Math.exp(-14 * dt));
}

/* -------------------------------- hud --------------------------------- */

function updateHud(): void {
  const clockText = pomo.clockText();
  elPhase.textContent = pomo.label();
  elClock.textContent = clockText;
  elMini.textContent = clockText;
  elClock.classList.toggle('break', pomo.isBreak);
  elFill.classList.toggle('break', pomo.isBreak);
  elFill.style.width = `${(pomo.progress() * 100).toFixed(1)}%`;

  if (!mySeat && !pomo.isBreak) {
    elStatus.textContent = pomo.running ? 'Standing — timer paused' : 'Find a seat to begin';
  } else if (pomo.isBreak) {
    elStatus.textContent = 'On a break — the lounge chat is open';
  } else if (pomo.running) {
    elStatus.textContent = 'Focusing · 1 coin per minute';
  } else {
    elStatus.textContent = 'Seated. Press Start when ready';
  }

  $('bStart').textContent = pomo.running ? 'Pause' : 'Start';
  elStats.textContent = `${pomo.roundsDone} rounds done · ${pomo.minutesFocused} min this visit`;
  elCoins.textContent = `${profile.coins} coins`;
  elStreak.textContent = `${profile.streak} day streak`;
}

function tryToggleTimer(): void {
  if (!pomo.isBreak && !mySeat) {
    toast('Take a seat first, then start your timer.');
    return;
  }
  pomo.toggle();
  updateHud();
  void beat();
}

$('bStart').addEventListener('click', tryToggleTimer);
$('bSkip').addEventListener('click', () => {
  pomo.skip();
  updateHud();
});
$('bReset').addEventListener('click', () => {
  pomo.reset();
  leaveBreak();
  updateHud();
  void beat();
});

function toggleMenu(): void {
  const node = $('menu');
  const open = node.classList.toggle('on');
  if (open) for (const id of ['seats', 'shop', 'board', 'help']) $(id).style.display = 'none';
  Sfx.click();
}
$('bMenu').addEventListener('click', () => {
  initAudio();
  toggleMenu();
});

$('bMusic').addEventListener('click', () => {
  initAudio();
  setMusicOn(!isMusicOn());
  $('bMusic').textContent = `Music: ${isMusicOn() ? 'on' : 'off'}`;
});
$('bMusic').textContent = `Music: ${isMusicOn() ? 'on' : 'off'}`;

$('bSfx').addEventListener('click', () => {
  initAudio();
  setSfxOn(!isSfxOn());
  $('bSfx').textContent = `Sound: ${isSfxOn() ? 'on' : 'off'}`;
  Sfx.click();
});
$('bSfx').textContent = `Sound: ${isSfxOn() ? 'on' : 'off'}`;

$('bView').addEventListener('click', toggleView);

function setMap(on: boolean): void {
  minimap.setVisible(on);
  $('bMap').textContent = `Map: ${on ? 'on' : 'off'}`;
  try {
    localStorage.setItem('studytgt.map', on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
$('bMap').addEventListener('click', () => setMap(!minimap.visible()));
setMap(((): boolean => {
  try {
    return localStorage.getItem('studytgt.map') === '1';
  } catch {
    return false;
  }
})());

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-close]')) {
  btn.addEventListener('click', () => {
    const target = btn.dataset['close'];
    if (target) $(target).style.display = 'none';
  });
}

function toggleDrawer(id: string): void {
  const node = $(id);
  const open = node.style.display === 'block';
  for (const other of ['seats', 'shop', 'board', 'help', 'tray']) $(other).style.display = 'none';
  node.style.display = open ? 'none' : 'block';
}
$('bSeats').addEventListener('click', () => {
  refreshSeatPanel();
  toggleDrawer('seats');
});
$('bShop').addEventListener('click', () => {
  refreshShopPanel();
  toggleDrawer('shop');
});
$('bBoard').addEventListener('click', () => {
  renderBoard(leaders, profile.username);
  toggleDrawer('board');
});
$('bHelp').addEventListener('click', () => toggleDrawer('help'));
$('bBuild').addEventListener('click', () => {
  if (canBuild && layout.id === 'custom') build.open();
});
$('bMyRoom').addEventListener('click', () => {
  const btn = $<HTMLButtonElement>('bMyRoom');
  btn.disabled = true;
  void Api.customCreate()
    .then((res) => {
      if (res.ok && res.url) {
        toast(res.reused ? 'Opening your study room.' : 'Made your study room. Press Build to furnish it.');
        navigateTo(res.url);
      } else {
        toast(res.reason ?? 'Could not make your room.');
      }
    })
    .catch(() => toast('Could not make your room.'))
    .finally(() => {
      btn.disabled = false;
    });
});

$('bTray').addEventListener('click', () => {
  refreshTrayPanel();
  toggleDrawer('tray');
});

/* ------------------------------- page 09 ------------------------------ */

/**
 * The Cocoa drawer. Only the lodge has anywhere to put a serving, so in
 * every other room the hint says so rather than handing out a mug that
 * would hang in the air.
 */
function refreshTrayPanel(): void {
  const servable = Boolean(mySeat && layout.seatById[mySeat]?.rest);
  renderTray(myTray, servable, (kind, id) => void order(kind, id));
  const hint = $('tray').querySelector('.hint');
  if (hint) {
    hint.textContent = mySeat
      ? servable
        ? 'Free, and it never runs out. One drink and one snack.'
        : 'There is nowhere to set a cup down at this seat.'
      : 'Take a seat first. One drink and one snack, and both are free.';
  }
}

async function order(kind: MenuKind, id: string): Promise<void> {
  if (!mySeat) return;
  const next: Tray = { ...myTray, [kind]: id };
  // Drawn at once, so the mug lands with the click rather than with the
  // round trip. The server's answer is authoritative and replaces it.
  myTray = next;
  showTray(mySeat, formatTray(myTray));
  refreshTrayPanel();
  try {
    const res = await Api.tray(formatTray(next));
    if (!res.ok) {
      toast(res.reason ?? 'Could not order that.');
      return;
    }
    myTray = parseTray(res.tray);
    if (mySeat) showTray(mySeat, res.tray);
    refreshTrayPanel();
  } catch (err) {
    toast(err instanceof NetError ? err.message : 'Could not order that.');
  }
}

/* ------------------------------- shop --------------------------------- */

function refreshShopPanel(): void {
  renderShop(
    shop,
    profile,
    (itemId) => void buyItem(itemId),
    (slot, itemId) => {
      profile = { ...profile, avatar: { ...profile.avatar, [slot]: itemId } };
      rebuildMyAvatar(profile.avatar);
      refreshShopPanel();
      // Wearing something is a save too, so a failure here has to be said out
      // loud rather than swallowed: otherwise the hat comes back off on the
      // next visit and nobody knows why.
      void Api.avatar(profile.avatar).catch((err: unknown) => {
        toast(err instanceof NetError ? err.message : 'Could not save what you are wearing.');
      });
    }
  );
}

async function buyItem(itemId: string): Promise<void> {
  try {
    const res = await Api.buy(itemId);
    if (!res.ok) {
      toast(res.reason ?? 'Could not buy that.');
    } else {
      toast('Bought. Put it on from the shop list.');
    }
    profile = { ...profile, coins: res.coins, owned: res.owned };
    refreshShopPanel();
    updateHud();
  } catch (err) {
    toast(err instanceof NetError ? err.message : 'Could not buy that.');
  }
}

/* ----------------------------- creator -------------------------------- */

const creator = makeCreator({
  getShop: () => shop,
  onPreview: (a) => rebuildMyAvatar(a),
  onSave: (a) => {
    profile = { ...profile, avatar: a, onboarded: true };
    rebuildMyAvatar(a);
    void (async () => {
      try {
        await Api.avatar(a);
        toast('Looking good.');
      } catch (err) {
        // Say what actually went wrong instead of a blanket failure, and keep
        // the look on screen so nothing they just picked is lost.
        const why =
          err instanceof NetError
            ? err.status === 401
              ? 'Sign in to Reddit to keep your character.'
              : err.message
            : 'The room did not answer. Your look is still on screen — press Save again.';
        toast(why);
      }
    })();
  },
});
$('bMe').addEventListener('click', () => creator.open(profile, false));

/* --------------------------- timer settings --------------------------- */

$('bSet').addEventListener('click', () => {
  $<HTMLInputElement>('sF').value = String(pomo.settings.focusMin);
  $<HTMLInputElement>('sS').value = String(pomo.settings.shortMin);
  $<HTMLInputElement>('sL').value = String(pomo.settings.longMin);
  $<HTMLInputElement>('sE').value = String(pomo.settings.roundsBeforeLong);
  $('setModal').classList.add('on');
});
$('sCancel').addEventListener('click', () => $('setModal').classList.remove('on'));
$('sOk').addEventListener('click', () => {
  const num = (id: string, lo: number, hi: number, dflt: number): number => {
    const v = Math.round(Number($<HTMLInputElement>(id).value));
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
  };
  pomo.applySettings({
    focusMin: num('sF', 1, 120, 25),
    shortMin: num('sS', 1, 60, 5),
    longMin: num('sL', 1, 90, 15),
    roundsBeforeLong: num('sE', 2, 10, 4),
  });
  $('setModal').classList.remove('on');
  updateHud();
});
$('howOk').addEventListener('click', () => $('howModal').classList.remove('on'));

setupTimerWindow(pomo, updateHud);

/* ------------------------------ networking ---------------------------- */

let beating = false;
async function beat(): Promise<void> {
  if (beating) return;
  beating = true;
  try {
    const res = await Api.beat(currentMode(), pomo.running && !pomo.isBreak);
    seats = res.seats;
    leaders = res.leaders;
    syncPresence(res.presence);
    if (res.credited > 0) {
      profile = { ...profile, coins: res.coins, dayMinutes: res.dayMinutes };
      updateHud();
    } else if (res.capped) {
      profile = { ...profile, coins: res.coins };
    }
    if (res.capped && pomo.running && !pomo.isBreak) {
      toast('Daily coin cap reached. Keep studying, just no more coins today.');
    }
    if ($('seats').style.display === 'block') refreshSeatPanel();
    if ($('board').style.display === 'block') renderBoard(leaders, profile.username);
  } catch (err) {
    if (err instanceof NetError && err.status === 401) {
      toast('Sign in to Reddit to join the room.');
    }
  } finally {
    beating = false;
  }
}

async function boot(): Promise<void> {
  elLoadSub.textContent = 'Asking who else is here';
  try {
    const init = await Api.init();
    profile = init.profile;
    shop = init.shop;
    seats = init.seats;
    leaders = init.leaders;
    lastBubbleTs = init.serverTime - 60_000;

    const t = THEME_BY_ID[init.room.themeId];
    if (init.custom) {
      // A custom room: build it from its saved design, whatever was shown
      // while /api/init was on its way.
      canBuild = init.custom.canEdit;
      setCustomDesign(sanitizeDesign(init.custom.design));
      rebuildRoom(customTheme(customDesign()));
    } else if (t && t.id !== theme.id) rebuildRoom(t);
    $('bBuild').style.display = canBuild ? '' : 'none';
    // The room's name and today's focus total used to sit in a card in the
    // top-left corner. It covered the view and said nothing you needed twice.

    rebuildMyAvatar(profile.avatar);
    syncPresence(init.presence);
    refreshSeatPanel();

    joinRoomChannel(init.channels.room, onRoomMessage);
    joinBreakChannel(init.channels.brk, () => void pullChat());

    elLoading.style.display = 'none';
    if (!profile.onboarded) {
      creator.open(profile, true);
    } else {
      $('howModal').classList.add('on');
    }
    updateHud();
    void beat();
  } catch (err) {
    const msg = err instanceof NetError ? err.message : 'Something went wrong.';
    if (msg === 'login-required') {
      elLoading.innerHTML =
        '<div class="big">Sign in to join the study room</div>' +
        '<div class="sub">The room keeps your coins, your character and your streak, so it needs a Reddit account. Sign in and reopen this post.</div>';
    } else {
      elLoading.innerHTML =
        `<div class="big">Could not open the room</div><div class="sub">${msg}</div>`;
    }
  }
}

function onRoomMessage(msg: RoomMessage): void {
  // The room's running focus total is still broadcast and still counted on
  // the server; there is just nothing on screen showing it any more.
  if (msg.type === 'focus') return;
  if (msg.type === 'design') {
    // Its owner saved. The owner already has it; everyone else fetches it.
    if (canBuild || layout.id !== 'custom') return;
    void Api.customGet().then((r) => {
      if (r.custom) applyDesign(sanitizeDesign(r.custom.design));
    });
    return;
  }
  if (msg.type === 'presence') {
    const entry = msg.entry;
    if (entry.username === profile.username) return;
    if (entry.gone) {
      dropRemote(entry.username);
      return;
    }
    upsertRemote(entry, remotes.size);
    if (entry.seatId) {
      seats[entry.seatId] = entry.username;
      showTray(entry.seatId, entry.tray ?? '');
    } else {
      for (const [sid, who] of Object.entries(seats)) {
        if (who === entry.username) {
          delete seats[sid];
          clearTray(sid);
        }
      }
    }
    if ($('seats').style.display === 'block') refreshSeatPanel();
  }
}

window.addEventListener('pagehide', () => {
  try {
    void fetch('/api/leave', { method: 'POST', keepalive: true });
  } catch {
    /* best effort */
  }
});

/* ------------------------------- sound -------------------------------- */

/**
 * The room's own noises. Footsteps follow the gait rather than a fixed timer,
 * and the rest fire on randomised intervals so nothing lands on a beat you
 * can predict, which is what makes a loop sound like a loop.
 */
let stepClock = 0;
let pageAt = 10;
let chatterAt = 6;
let pourAt = 20;
let ducked = false;

function roomSound(dt: number, studying: boolean): void {
  if (walking && !mySeat) {
    stepClock -= dt;
    if (stepClock <= 0) {
      Sfx.step();
      stepClock = keys.has('shift') ? 0.26 : 0.38;
    }
  } else {
    stepClock = 0;
  }

  pageAt -= dt;
  if (pageAt <= 0) {
    // Somebody always turns a page sooner when the room is working.
    if (studying || Math.random() < 0.5) Sfx.page();
    pageAt = 6 + Math.random() * 11;
  }

  chatterAt -= dt;
  if (chatterAt <= 0) {
    Sfx.chatter();
    chatterAt = 9 + Math.random() * 14;
  }

  pourAt -= dt;
  if (pourAt <= 0) {
    // One or the other: a cup being poured, or the machine making it.
    if (Math.random() < 0.5) Sfx.pour();
    else Sfx.brew();
    pourAt = 18 + Math.random() * 22;
  }

  // Pull the music back while somebody is actually trying to concentrate.
  if (studying !== ducked) {
    ducked = studying;
    duckMusic(studying);
  }
}

/* ------------------------------- loop --------------------------------- */

const camTarget = new THREE.Vector3();
const camWanted = new THREE.Vector3();
let last = performance.now();

function placeAvatar(
  rig: AvatarRig,
  entry: PresenceEntry,
  index: number,
  t: number,
  dt: number
): void {
  const seat = entry.seatId ? seatById.get(entry.seatId) : undefined;
  const studying = entry.mode === 'studying' && Boolean(seat);
  if (seat) {
    // The rig's origin is the ground it stands on, so for a seated animal
    // that is the seat surface itself. The folded legs stay above it.
    rig.group.position.set(seat.x, seat.seatY, seat.z);
    rig.group.rotation.y = seat.ry;
    animateAvatar(rig, t, { seated: true, studying, walking: false, dt });
  } else {
    const r = remotes.get(entry.username);
    const home = r?.home ?? loungeSpot(entry.username, index);
    const sway = Math.sin(t * 0.5 + (r?.wander ?? 0)) * 0.45;
    rig.group.position.set(home.x + sway, 0, home.z + Math.cos(t * 0.4 + (r?.wander ?? 0)) * 0.3);
    /*
     * Somebody standing about is still standing somewhere.
     *
     * `loungeSpot` picks a spot from a hash of the name, and the drift
     * added here moves it 0.45 x 0.3 on top of that, neither of which
     * knows what is in the room. In a sixteen-metre lodge full of
     * furniture that put people inside the cocoa station and the
     * sideboard. The player has been pushed out of colliders since the
     * first build; everyone else is now too.
     */
    resolveCollision(rig.group.position);
    rig.group.position.y = 0;
    rig.group.rotation.y = Math.atan2(-sway, 1) + Math.PI;
    animateAvatar(rig, t, {
      seated: false,
      studying: false,
      walking: Math.abs(sway) > 0.2,
      dt,
    });
  }
}

const tagPos = new THREE.Vector3();
function projectTag(node: HTMLElement, world: THREE.Vector3, yOffset: number): boolean {
  tagPos.copy(world);
  tagPos.y += yOffset;
  tagPos.project(camera);
  if (tagPos.z > 1 || tagPos.z < -1) {
    node.style.display = 'none';
    return false;
  }
  const x = (tagPos.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-tagPos.y * 0.5 + 0.5) * window.innerHeight;
  if (x < -120 || x > window.innerWidth + 120 || y < -60 || y > window.innerHeight + 60) {
    node.style.display = 'none';
    return false;
  }
  node.style.display = 'block';
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  return true;
}

function frame(now: number): void {
  // A frame delta of zero or less (clock skew, the first frame, a backgrounded
  // tab) would make the camera smoothing factor negative and send the camera
  // flying off, so the delta is clamped at both ends.
  const dtMs = Math.max(0, Math.min(80, now - last));
  last = now;
  const dt = dtMs / 1000;
  const t = now / 1000;

  // timer
  const wasBreak = pomo.isBreak;
  if (pomo.running) {
    if (!pomo.isBreak && !mySeat) {
      pomo.pause();
      toast('Timer paused. Sit back down to keep earning.');
    } else {
      pomo.tick(dtMs);
    }
  }
  if (pomo.isBreak !== wasBreak) {
    if (pomo.isBreak) enterBreak();
    else leaveBreak();
  }

  if (!build.isOpen()) movePlayer(dt);
  residents.update(t, dt);
  trays.update(dt);
  roomSound(dt, Boolean(mySeat) && pomo.running && !pomo.isBreak);

  // my avatar
  const seat = mySeat ? seatById.get(mySeat) : undefined;
  // While gliding into a seat the body is still travelling, so it keeps its
  // walking pose and ground height until it arrives.
  const settled = Boolean(seat) && !glide;
  if (seat && settled) {
    myRig.group.position.set(seat.x, seat.seatY, seat.z);
    myRig.group.rotation.y = seat.ry;
    animateAvatar(myRig, t, {
      seated: true,
      studying: !pomo.isBreak && pomo.running,
      walking: false,
      dt,
    });
  } else {
    myRig.group.position.set(player.x, 0, player.z);
    myRig.group.rotation.y = playerYaw;
    animateAvatar(myRig, t, { seated: false, studying: false, walking, dt });
  }
  myRig.group.visible = !firstPerson;

  // Paws show in first person at seats that have something to lean on.
  const seatKind = settled && mySeat ? layout.seatById[mySeat]?.kind : undefined;
  const surface = seatKind ? SURFACE[seatKind] : undefined;
  if (paws) {
    paws.visible = firstPerson && settled && Boolean(seat) && Boolean(surface);
    if (paws.visible && seat && surface) {
      const busy = !pomo.isBreak && pomo.running ? Math.sin(t * 5) * 0.015 : 0;
      paws.position.set(
        seat.x + Math.sin(seat.ry) * surface.reach,
        surface.y + busy,
        seat.z + Math.cos(seat.ry) * surface.reach
      );
      paws.rotation.y = seat.ry;
    }
  }

  // other players
  let i = 0;
  for (const r of remotes.values()) {
    placeAvatar(r.rig, r.entry, i++, t, dt);
  }

  // camera
  // The characters are knee high, so both the eye line and the orbit target
  // sit much lower than they would for a person.
  const eyeY = settled && seat ? seat.seatY + 0.76 : 1.0;
  const headY = settled && seat ? seat.seatY + 0.66 : 0.78;
  const anchorX = settled && seat ? seat.x : player.x;
  const anchorZ = settled && seat ? seat.z : player.z;
  if (shotView) {
    // The screenshot tool's framed view of one piece.
    camera.position.copy(shotView.pos);
    camera.lookAt(shotView.look);
    fadeShell(dt, camera.position, shotView.look, false);
  } else if (build.isOpen()) {
    // Build mode flies its own camera over the room.
    const look = build.updateCamera(dt);
    fadeShell(dt, camera.position, look, false);
  } else if (firstPerson) {
    // Standing, the view turns only when the player turns it. It used to
    // follow the body when the pointer was not locked, and the body turns
    // to face where it walks, so a strafe turned the body, which turned
    // the view, which turned the strafe: the room spun past at speed.
    // Seated, it still settles on the seat's own facing.
    if (settled && seat && !pointerLocked && !dragging) camYaw = seat.ry + Math.PI;
    // Nudged forward out of its own skull so the muzzle never clips the lens.
    camera.position.set(
      anchorX - Math.sin(camYaw) * 0.18,
      eyeY,
      anchorZ - Math.cos(camYaw) * 0.18
    );
    camTarget.set(
      anchorX - Math.sin(camYaw) * 4,
      eyeY + Math.tan(camPitch) * 4,
      anchorZ - Math.cos(camYaw) * 4
    );
    camera.lookAt(camTarget);
    fadeShell(dt, camera.position, camTarget, true);
  } else {
    const h = Math.max(0.6, camDist * 0.3 - camPitch * 4);
    const off = cameraOffset(camYaw);
    camWanted.set(anchorX + off.x * camDist, headY + h, anchorZ + off.z * camDist);
    camWanted.y = Math.max(layout.camBounds.minY, Math.min(layout.camBounds.maxY, camWanted.y));
    // Pull the camera in until nothing is between it and the player.
    //
    // It used to be clamped to the room instead. Indoors that is the same
    // thing, because the walls are the clamp. Outdoors there are no walls:
    // the clamp let the arm slide sideways along an invisible box at the
    // fence, which swings the view while you are standing still, and it did
    // nothing at all about the oak, the pergola or the kiosk, which the
    // camera went straight through.
    camAnchor.set(anchorX, headY + 0.3, anchorZ);
    const want = clearArmFraction(camAnchor, camWanted);
    // Eased both ways. A hard snap inwards is the other half of what
    // reads as the camera zooming on its own.
    camArm =
      want < camArm
        ? Math.max(want, camArm - dt * 1.6)
        : Math.min(want, camArm + dt * 0.7);
    if (camArm < 1) camWanted.lerpVectors(camAnchor, camWanted, camArm);
    const ease = Math.min(1, Math.max(0, 1 - Math.pow(0.0015, dt)));
    if (!Number.isFinite(camera.position.x)) camera.position.copy(camWanted);
    camera.position.lerp(camWanted, ease);
    camTarget.set(anchorX, headY, anchorZ);
    camera.lookAt(camTarget);
    fadeShell(dt, camera.position, camTarget, false);
  }

  minimap.draw(player.x, player.z, playerYaw);

  // arrow keys turn the camera too
  if (keys.has('arrowleft')) camYaw += 1.6 * dt;
  if (keys.has('arrowright')) camYaw -= 1.6 * dt;

  // lamp shades fade when the camera is close so they never block the view
  for (const shadeMesh of room.lampShades) {
    // Its world place, not its own: a shade hanging inside a group that
    // has been moved or scaled — the train's carriage is both — keeps a
    // local position that has nothing to do with where the camera is.
    const d = camera.position.distanceTo(shadeMesh.getWorldPosition(worldProbe));
    const mat = shadeMesh.material as THREE.MeshStandardMaterial;
    mat.opacity = Math.max(0, Math.min(1, (d - 2.2) / 2.6));
    mat.visible = mat.opacity > 0.02;
  }

  // seat markers pulse; taken seats go grey
  const pulse = 0.62 + Math.sin(t * 2.4) * 0.22;
  for (let i = 0; i < room.seats.length; i++) {
    const s = room.seats[i]!;
    const holder = seats[s.id];
    const mat = s.marker.material as THREE.MeshBasicMaterial;
    if (holder && holder !== profile.username) {
      // Taken: out of the way entirely rather than a grey square under
      // somebody's feet.
      s.marker.visible = false;
      continue;
    }
    s.marker.visible = true;
    if (holder === profile.username) {
      mat.color.set(0x8fe8b4);
      mat.opacity = pulse;
    } else {
      mat.color.set(0xff5fa2);
      mat.opacity = pulse;
    }
    // The beacon over the seat, turning and bobbing so it catches the eye
    // from standing height, where the pad itself is nearly edge-on.
    const beacon = s.marker.children[0];
    if (beacon) {
      beacon.rotation.z = t * 1.4 + i;
      beacon.position.z = 0.62 + Math.sin(t * 2 + i) * 0.06;
    }
  }

  // Whatever the room animates for itself: the train's moving coast.
  room.tick?.(t, dt);

  // dust drift
  const pos = room.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
  // Dust rises to the library's ceiling. Outdoors there is no ceiling, so
  // petals and fireflies turn over lower down, where they can still be seen.
  const ceiling = layout.id === 'park' ? 3.4 : 5.8;
  for (let k = 0; k < pos.count; k++) {
    let y = pos.getY(k) + dt * 0.12;
    if (y > ceiling) y = 0.4;
    pos.setY(k, y);
    pos.setX(k, pos.getX(k) + Math.sin(t * 0.3 + k) * dt * 0.05);
  }
  pos.needsUpdate = true;

  // prompt for the seat under your feet
  if (!mySeat) {
    const near = nearestFreeSeat();
    if (near) {
      elPrompt.style.display = 'block';
      const label = layout.seatById[near.id]?.label ?? 'Sit here';
      elPrompt.innerHTML = touchOnly
        ? `<kbd>Tap</kbd>${label}`
        : `<kbd>E</kbd>${label}`;
    } else {
      elPrompt.style.display = 'none';
    }
  } else {
    elPrompt.style.display = 'block';
    elPrompt.innerHTML = touchOnly ? '<kbd>Tap</kbd>Stand up' : '<kbd>E</kbd>Stand up';
  }

  // Whoever is close enough to talk to.
  const chat = nearestTalkable();
  if (chat) {
    const who = chat.kind === 'resident' ? chat.who.name : chat.name;
    elTalk.style.display = 'block';
    elTalk.replaceChildren();
    const key = document.createElement('kbd');
    key.textContent = touchOnly ? 'Tap' : 'F';
    const label = document.createElement('span');
    // Names can come from the server, so they are set as text, never markup.
    label.textContent = `Talk to ${who}`;
    elTalk.append(key, label);
  } else {
    elTalk.style.display = 'none';
  }

  // nametags and bubbles
  for (const r of remotes.values()) {
    const head = r.rig.group.position;
    r.tagName.textContent = r.entry.username;
    r.tagState.textContent = r.entry.mode === 'studying' ? ' · focusing' : '';
    // A seated animal's origin is already up at the seat, so the label needs
    // less clearance above it than a standing one does.
    const lift = r.entry.seatId ? 1.15 : 1.6;
    projectTag(r.tag, head, lift);
    if (r.bubble) {
      if (now > r.bubbleUntil) {
        r.bubble.remove();
        r.bubble = null;
      } else {
        projectTag(r.bubble, head, lift + 0.45);
      }
    }
  }
  for (const [key, b] of [...npcBubbles]) {
    if (now > b.until) {
      b.node.remove();
      npcBubbles.delete(key);
      continue;
    }
    projectTag(b.node, b.at.position, 1.95);
  }

  if (selfBubble) {
    if (now > selfBubbleUntil) {
      selfBubble.remove();
      selfBubble = null;
    } else {
      projectTag(selfBubble, myRig.group.position, mySeat ? 1.6 : 2.05);
    }
  }

  setListener(player.x, player.z);
  updateHud();
  renderer!.render(scene, camera);
  takeShot();
  requestAnimationFrame(frame);
}

/**
 * The shot, taken in the same task as the render that drew it.
 *
 * The seat markers come off first. They are instructions — a pink square
 * saying "sit here" — and a photo of the room with them in reads as a
 * screenshot of a game rather than a picture of a place. One extra render
 * with them hidden costs a frame nobody sees.
 */
function takeShot(): void {
  if (!pendingShot) return;
  const done = pendingShot;
  pendingShot = null;
  const hidden = room.seats.filter((s) => s.marker.visible);
  for (const s of hidden) s.marker.visible = false;
  renderer!.render(scene, camera);
  let data = '';
  try {
    data = canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    toast('This browser would not let the photo be taken');
  }
  for (const s of hidden) s.marker.visible = true;
  if (data) done(data);
}

/* --------------------------- shot harness ----------------------------- */

/**
 * A camera the screenshot tool can aim, and a way to clear the UI off it.
 *
 * Behind `?shot=1`, so it does not exist in a real post: page 15 of the
 * train's spec asks for optional features to stay behind flags, and this
 * one would otherwise hand any player a free-camera.
 *
 * It is here because checking a room against its design spec means looking
 * at the room, and the gameplay camera is not a camera for looking at
 * rooms — it follows a player at a fixed orbit and cannot be pointed down
 * a carriage or into a bay. `tools/shoot.mjs` drives this to take the same
 * framed views every run, which is what makes two runs comparable.
 */
/** A fixed camera the shot tool can set; null in every real post. */
let shotView: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

if (new URLSearchParams(location.search).has('shot')) {
  type Pose = {
    x?: number;
    z?: number;
    yaw?: number;
    camYaw?: number;
    camPitch?: number;
    dist?: number;
    first?: boolean;
  };
  (window as unknown as Record<string, unknown>)['__shot'] = {
    pose(p: Pose): void {
      if (p.x !== undefined) player.x = p.x;
      if (p.z !== undefined) player.z = p.z;
      if (p.yaw !== undefined) playerYaw = p.yaw;
      if (p.camYaw !== undefined) camYaw = p.camYaw;
      if (p.camPitch !== undefined) camPitch = p.camPitch;
      if (p.dist !== undefined) camDist = p.dist;
      if (p.first !== undefined) firstPerson = p.first;
      resolveCollision(player);
    },
    /**
  * The free-seat pads and their beacons: gameplay, not architecture.
     *
     * Taken out of the scene rather than hidden. Seat availability is
     * re-synced while the shot tool waits for the room to settle, and that
     * sync turns `visible` back on — detaching is the only version of this
     * that survives to the shutter.
     */
    markers(on: boolean): void {
      for (const s of room.seats) {
        if (on) room.group.add(s.marker);
        else s.marker.removeFromParent();
      }
    },
    /** Builds a custom room from any design and drops the framed view. */
    design(d: unknown): void {
      shotView = null;
      applyDesign(sanitizeDesign(d));
    },
    /**
     * One piece alone in a small plain room, framed from its front right,
     * for checking each catalog piece on its own. Returns its bounding box
     * so the tool can report the piece's size.
     */
    piece(id: string, opts: { tone?: number; time?: string } = {}): { size: number[]; ok: boolean } {
      const d = sanitizeDesign({
        v: 1, name: id, size: 's', wallStyle: 'plaster', wall: 4, trim: 4, floorStyle: 'boards', floor: 0,
        time: opts.time ?? 'afternoon', outside: 'morning',
        items: [{ i: 'a', p: id, x: 0, z: PIECE_BY_ID[id]?.mount === 'wall' ? -5 : 0, y: 0, r: 0, c: opts.tone ?? -1 }],
      });
      if (opts.tone === undefined) {
        const it = d.items[0];
        if (it) it.c = PIECE_BY_ID[id]?.tone ?? 0;
      }
      applyDesign(d);
      player.set(-5, 0, 4.2);
      const holder = room.group.children.find((o) => o.userData['item'] === 'a');
      if (!holder) return { size: [0, 0, 0], ok: false };
      const box = new THREE.Box3().setFromObject(holder);
      const c = box.getCenter(new THREE.Vector3());
      const s = box.getSize(new THREE.Vector3());
      const r = Math.max(s.x, s.y, s.z, 0.25);
      const dir = new THREE.Vector3(0.55, 0.42, 0.72).normalize();
      if (PIECE_BY_ID[id]?.mount === 'ceiling') dir.set(0.5, -0.12, 0.86).normalize();
      shotView = { pos: c.clone().addScaledVector(dir, r * 1.7 + 0.6), look: c };
      return { size: [s.x, s.y, s.z].map((v) => Math.round(v * 100) / 100), ok: true };
    },
    clearView(): void {
      shotView = null;
    },
    /** A fixed camera from one point at another, for close-up checks. */
    view(from: number[], to: number[]): void {
      shotView = {
        pos: new THREE.Vector3(from[0], from[1], from[2]),
        look: new THREE.Vector3(to[0], to[1], to[2]),
      };
    },
    /**
     * The room as the resolver sees it, from above: every solid box, the
     * walkable bounds, the seats and where each resident is standing now.
     * For checking that a resident's anchor is open floor.
     */
    floor(): {
      boxes: number[][];
      bounds: number[];
      seats: [string, number, number][];
      cast: [string, number, number][];
      remotes: string[];
    } {
      return {
        boxes: room.colliders
          .filter((b) => b.max.y >= 0.35)
          .map((b) => [b.min.x, b.min.z, b.max.x, b.max.z]),
        bounds: [layout.bounds.x, layout.bounds.z],
        seats: room.seats.map((s) => [s.id, s.x, s.z]),
        cast: residents.all.map((r) => [r.id, r.rig.group.position.x, r.rig.group.position.z]),
        remotes: [...remotes.keys()],
      };
    },
    hideUi(): void {
      const ids =
        '#timer,#topright,#chatbar,#bShot,#map,#prompt,#talkprompt,#toast,#lockhint,#loading,#bubbles';
      for (const el of document.querySelectorAll(ids)) {
        (el as HTMLElement).style.display = 'none';
      }
      for (const el of document.querySelectorAll('.modal.on,.drawer.on')) {
        el.classList.remove('on');
      }
    },
  };
}

/* ------------------------------- start -------------------------------- */

resize();
// The spawn point is hand-picked, but the furniture moves with the theme, so
// push out of anything it happens to land in rather than trusting it.
resolveCollision(player);
void boot();
window.setInterval(() => void beat(), 20_000);
requestAnimationFrame(frame);

