import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import type { Avatar } from '../shared/types';
import { disposeRoom, setTextureAnisotropy, type RoomBuild, type SeatProp } from './scene';
import { buildWorld } from './world';
import { animateAvatar, buildAvatar, disposeAvatar, type AvatarRig } from './avatar3d';

/* ------------------------------------------------------------------ *
 * The feed card's background.
 *
 * This is the real room, built by the same buildRoom() the game uses,
 * with the same study buddies in it — not a drawing of it. The camera
 * drifts slowly across the floor so the card is a live shot of the
 * place you are about to walk into.
 *
 * It renders smoothly rather than at the game's pixel size: at the
 * size of a feed card the chunky grain turned everything to mush.
 * ------------------------------------------------------------------ */

export type SplashScene = { setTheme: (t: Theme) => void; stop: () => void };

/** The regulars on the card. Seat ids come from the shared seat layout. */
const LIBRARY_CAST: { seat: string; look: Avatar }[] = [
  {
    seat: 'tableN2',
    look: { species: 'cat', body: '#e8a87c', accent: '#fff1d0', hat: 'hat_beanie', face: 'face_glasses', neck: 'neck_scarf' },
  },
  {
    seat: 'tableS1',
    look: { species: 'panda', body: '#f0ece4', accent: '#2f2a30', hat: '', face: '', neck: 'neck_phones' },
  },
  {
    seat: 'desk2',
    look: { species: 'dog', body: '#8f6b4a', accent: '#f3dca6', hat: '', face: '', neck: 'neck_collar' },
  },
  {
    seat: 'bench1',
    look: { species: 'bunny', body: '#d8d0c4', accent: '#ffc2d4', hat: 'hat_bow', face: '', neck: '' },
  },
];


/** The same four, out in the park. */
const PARK_CAST: { seat: string; look: Avatar }[] = [
  {
    seat: 'A04',
    look: { species: 'cat', body: '#e8a87c', accent: '#fff1d0', hat: 'hat_beanie', face: 'face_glasses', neck: 'neck_scarf' },
  },
  {
    seat: 'E03',
    look: { species: 'panda', body: '#f0ece4', accent: '#2f2a30', hat: '', face: '', neck: 'neck_phones' },
  },
  {
    seat: 'B02',
    look: { species: 'dog', body: '#8f6b4a', accent: '#f3dca6', hat: '', face: '', neck: 'neck_collar' },
  },
  {
    seat: 'D01',
    look: { species: 'bunny', body: '#d8d0c4', accent: '#ffc2d4', hat: 'hat_bow', face: '', neck: '' },
  },
];

/**
 * Where the camera drifts, and where the one person on a break walks, in
 * each room: a slow arc across the rug indoors, and a lap of the oak outside.
 */
const SHOTS = {
  library: {
    target: new THREE.Vector3(1.2, 1.0, -2.2),
    eye: { x: 1.2, z: 5.6, swingX: 4.6, swingZ: 1.0, y: 2.4 },
    lap: { x: -5.6, z: 5.2, rx: 2.4, rz: 1.4 },
  },
  park: {
    target: new THREE.Vector3(0, 1.6, -1.6),
    eye: { x: 0.5, z: 9.6, swingX: 7.4, swingZ: 1.8, y: 3.2 },
    lap: { x: 0, z: 0, rx: 5.2, rz: 5.2 },
  },
  train: {
    // Straight down the aisle from vestibule A, which is the one view that
    // says "carriage" rather than "corridor": six bays and twelve windows
    // converging, with the coast moving behind them. The camera swings
    // along the length rather than across, because 3.2 m of width has
    // nowhere to swing to.
    //
    // In the carriage's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(3.0, 1.65, 0),
    eye: { x: -11.4, z: 0.15, swingX: 3.9, swingZ: 0.37, y: 2.4 },
    lap: { x: -3.0, z: 0, rx: 7.5, rz: 0.3 },
  },
  greenhouse: {
    // Looking north up the room from just inside the south-west door:
    // the fountain dead centre, the fern wall behind it, the glass roof
    // closing overhead. That one view carries the whole conservatory,
    // which a view along either wall does not.
    //
    // In the greenhouse's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(0, 1.5, -2.4),
    eye: { x: -5.2, z: 10.5, swingX: 4.2, swingZ: 1.4, y: 3.0 },
    lap: { x: -4.0, z: 5.6, rx: 3.0, rz: 2.0 },
  },
  teahouse: {
    // From the south-west, which is the three-quarter view page 01 frames
    // the whole room from: the low tables in the middle, the pond-view
    // desks and the open verandah behind them, the tea counter off to
    // the left. A view along either wall would be a screen and a roof.
    //
    // In the teahouse's scaled metres, the same ones its seats are in.
    // Re-framed for the 10 x 8 m deck: the half-extents are 6 and 4.8
    // world metres, so the eye sits just off the south-west corner.
    target: new THREE.Vector3(1.6, 1.3, -1.6),
    eye: { x: -4.2, z: 7.4, swingX: 2.8, swingZ: 1.2, y: 2.8 },
    lap: { x: -2.0, z: 3.4, rx: 2.4, rz: 1.3 },
  },
  vinyl: {
    // Page 01's fixed three-quarter view from the south-west: the bins and
    // the till ahead, the turntable wall behind, the rain on the east
    // glass to the right. Inside the shell, in the shop's scaled metres
    // (half-extents 6.6 x 5.1).
    target: new THREE.Vector3(1.2, 1.2, -2.6),
    eye: { x: -4.4, z: 4.0, swingX: 1.4, swingZ: 0.6, y: 2.9 },
    lap: { x: 0.2, z: 2.6, rx: 2.2, rz: 0.6 },
  },
  lodge: {
    // From the south-east, looking across the long table at the hearth:
    // the fire, the beams, the window desks and the snow behind them in
    // one frame. A view down the length of the room would be the quiet
    // desks and a wall, which is not what the card is selling.
    //
    // In the lodge's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(-4.6, 1.5, -4.0),
    eye: { x: 4.4, z: 8.4, swingX: 3.6, swingZ: 1.6, y: 3.4 },
    lap: { x: -2.2, z: 3.0, rx: 3.4, rz: 1.8 },
  },
  willow: {
    // Page 01's fixed view: a 3/4 cutaway from the south-west with the
    // north and east walls in frame -- the stacks, the long table, the
    // rain at the arched windows and the hearth at once.
    //
    // In the library's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(1.6, 1.4, -2.2),
    eye: { x: -6.4, z: 8.6, swingX: 2.6, swingZ: 1.2, y: 4.2 },
    lap: { x: -0.4, z: 3.3, rx: 3.0, rz: 1.4 },
  },
  observatory: {
    // From the south-east corner, looking north-west across the shared
    // table at the panoramic desks and both main panels, with the reef
    // behind them. A view down either wall is composite panelling and a
    // row of desks, which is not what the card is selling.
    //
    // In the observatory's true metres, the same ones its seats are in.
    target: new THREE.Vector3(2.4, 1.3, -4.0),
    eye: { x: -1.6, z: 6.2, swingX: 2.8, swingZ: 1.2, y: 2.4 },
    lap: { x: -0.9, z: 1.4, rx: 2.6, rz: 1.6 },
  },
  petal: {
    // From the south-west, the fixed three-quarter page 01 specifies:
    // the entry buckets in the foreground, the shared table across the
    // middle, and the stem racks and the rain-streaked north windows
    // closing the back of the shop. A view along the quiet desks would
    // be four desks and a wall, which is not what the card is selling.
    //
    // In the shop's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(0, 1.5, -2.2),
    eye: { x: -6.0, z: 11.0, swingX: 3.8, swingZ: 1.5, y: 3.2 },
    lap: { x: -5.0, z: 5.4, rx: 3.0, rz: 2.0 },
  },
  parlour: {
    // From the south-east, looking across the shared table at the
    // gelato case: the case, the menu boards, the booths beyond and the
    // street glazing down the right of frame, all in one shot. A view
    // along the windows would be four desks and a wall.
    //
    // In the parlour's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(-4.2, 1.3, -4.3),
    eye: { x: 3.4, z: 4.0, swingX: 2.2, swingZ: 0.8, y: 2.6 },
    lap: { x: -0.4, z: 2.4, rx: 2.0, rz: 1.0 },
  },
  paper: {
    // From the south-west, looking across the craft table at the paper
    // wall and the east glass: the racks, the public table, the
    // checkout and the daylight coming in over the letter desks, all in
    // one frame. A view down the length would be the quiet desks and a
    // shopfront, which is the one wall of this room with nothing on it.
    //
    // In the shop's scaled metres, the same ones its seats are in.
    target: new THREE.Vector3(0.2, 1.4, -3.0),
    eye: { x: -3.4, z: 6.6, swingX: 3.0, swingZ: 1.2, y: 2.9 },
    lap: { x: -0.5, z: 2.2, rx: 2.6, rz: 1.2 },
  },
  // A custom room is at most 21 x 16, centred: look in from the south.
  custom: {
    target: new THREE.Vector3(0, 1.0, -1.0),
    eye: { x: 0.8, z: 5.2, swingX: 3.0, swingZ: 0.8, y: 2.8 },
    lap: { x: -1.5, z: 3.0, rx: 2.0, rz: 1.2 },
  },
} as const;

const WANDERER: Avatar = {
  species: 'cat',
  body: '#c9833f',
  accent: '#fff1d0',
  hat: '',
  face: '',
  neck: 'neck_tie',
};

function castFor(theme: Theme): { seat: string; look: Avatar }[] {
  if (theme.layout === 'park') return PARK_CAST;
  // The train's cast is specified on page 10 but not built yet, so the
  // splash card shows the carriage itself. An empty cast is a quiet room.
  if (theme.layout === 'train') return [];
  // The greenhouse's cast is specified on page 10 but not built yet, so
  // the splash card shows the conservatory itself. An empty cast is a
  // quiet room, not a crash.
  if (theme.layout === 'greenhouse') return [];
  // Nor the lodge's, for the same reason: the room is signed off first.
  if (theme.layout === 'lodge') return [];
  // A custom room's seats are wherever its owner put them.
  if (theme.layout === 'custom') return [];
  // Nor the parlour's: page 11 specifies six, and the room is signed
  // off before they are built.
  if (theme.layout === 'parlour') return [];
  // Nor the observatory's: page 11 names six, and they come with the
  // gameplay pass once the gallery itself has been signed off.
  if (theme.layout === 'observatory') return [];
  // Nor the flower shop's. Page 11 names its six, and they are built
  // with the rest of its logic once the modelling is approved.
  if (theme.layout === 'petal') return [];
  // Nor the teahouse's, for the same reason: the room is signed off
  // first and page 11's six animals come with the gameplay pass.
  if (theme.layout === 'teahouse') return [];
  // Nor the record shop's: modelled first, cast with the logic pass.
  if (theme.layout === 'vinyl') return [];
  // Nor the Willow Library's: the room is signed off before its cast.
  if (theme.layout === 'willow') return [];
  return LIBRARY_CAST;
}

export function startSplashScene(canvas: HTMLCanvasElement, theme: Theme): SplashScene {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    // No WebGL in this browser: the card still has its title and its button.
    return { setTheme: () => undefined, stop: () => undefined };
  }
  // Smooth, but not at retina cost — this thing sits in a scrolling feed.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Off, as in the game: see the note in game.ts.
  renderer.shadowMap.enabled = false;
  setTextureAnisotropy(renderer.capabilities.getMaxAnisotropy());

  let current = theme;
  let cast = castFor(current);
  let shot = SHOTS[current.layout];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(current.fog);
  scene.fog = new THREE.Fog(current.fog, 34, 86);

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 110);

  const ambient = new THREE.AmbientLight(0xffffff, 0.3);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(0xffe4bd, 0x3b2f40, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9a8, 2.1);
  sun.castShadow = false;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -19;
  sun.shadow.camera.right = 19;
  sun.shadow.camera.top = 16;
  sun.shadow.camera.bottom = -16;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 48;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  sun.target.position.set(-1, 0, 2);
  const fill = new THREE.DirectionalLight(0xbcd0ff, 0.5);
  scene.add(fill);

  /** The card is lit by the same time-of-day preset the room is. */
  function applyLight(t: Theme): void {
    const L = t.light;
    const el = (L.sunElev * Math.PI) / 180;
    const az = (L.sunBearing * Math.PI) / 180;
    sun.position.set(
      Math.sin(az) * Math.cos(el) * 20,
      Math.max(4, Math.sin(el) * 20),
      Math.cos(az) * Math.cos(el) * 20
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
    // The card is shown small and dark, so it carries a little more exposure
    // than the game does.
    renderer.toneMappingExposure = L.exposure * 1.22;
  }
  applyLight(current);

  let room: RoomBuild = buildWorld(current);
  scene.add(room.group);
  hideGameplayBits();

  const seatOf = (id: string): SeatProp | undefined => room.seats.find((s) => s.id === id);

  /** The pink "sit here" squares are instructions, not scenery. */
  function hideGameplayBits(): void {
    for (const s of room.seats) s.marker.visible = false;
  }

  const sitters: { rig: AvatarRig; seat: string }[] = [];
  for (let i = 0; i < 4; i++) {
    const rig = buildAvatar((cast[i] ?? LIBRARY_CAST[0]!).look);
    scene.add(rig.group);
    rig.pose = 1;
    sitters.push({ rig, seat: (cast[i] ?? LIBRARY_CAST[0]!).seat });
  }
  const walker = buildAvatar(WANDERER);
  scene.add(walker.group);

  function placeSitters(): void {
    for (const s of sitters) {
      const seat = seatOf(s.seat);
      if (!seat) {
        s.rig.group.visible = false;
        continue;
      }
      s.rig.group.visible = true;
      s.rig.group.position.set(seat.x, seat.seatY, seat.z);
      s.rig.group.rotation.y = seat.ry;
    }
  }
  placeSitters();

  function setTheme(next: Theme): void {
    if (next.id === current.id) return;
    const sameRoom = next.layout === current.layout;
    current = next;
    cast = castFor(current);
    shot = SHOTS[current.layout];
    scene.remove(room.group);
    disposeRoom(room);
    room = buildWorld(current);
    scene.add(room.group);
    hideGameplayBits();
    scene.background = new THREE.Color(current.fog);
    scene.fog = new THREE.Fog(current.fog, 34, 86);
    applyLight(current);
    if (!sameRoom) {
      // A different room means a different cast, and a different way of
      // drawing them — the park's animals are flat and outlined — so the
      // rigs are rebuilt rather than moved.
      sitters.forEach((s, i) => {
        const spec = cast[i] ?? cast[0]!;
        disposeAvatar(s.rig);
        s.rig = buildAvatar(spec.look);
        s.rig.pose = 1;
        scene.add(s.rig.group);
        s.seat = spec.seat;
      });
    }
    placeSitters();
  }

  /* --------------------------- sizing --------------------------- */

  let fitW = 0;
  let fitH = 0;
  function fit(): void {
    const host = canvas.parentElement ?? canvas;
    const w = Math.max(1, Math.round(host.clientWidth));
    const h = Math.max(1, Math.round(host.clientHeight));
    if (w === fitW && h === fitH) return;
    fitW = w;
    fitH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /* ---------------------------- loop ---------------------------- */

  let raf = 0;
  let stopped = false;
  let lastDraw = 0;
  let lastT = performance.now();
  let visible = true;

  // Don't burn a GPU on a card that has scrolled off the screen.
  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible = e.isIntersecting;
      },
      { threshold: 0 }
    );
    observer.observe(canvas);
  }

  function draw(now: number): void {
    const t = now / 1000;
    const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000));
    lastT = now;

    fit();

    // A slow sway across the room, looking back at what makes it this room:
    // the shelves and windows indoors, the oak and the pergola outside.
    const a = t * 0.075;
    camera.position.set(
      shot.eye.x + Math.sin(a) * shot.eye.swingX,
      shot.eye.y + Math.sin(a * 0.8) * 0.35,
      shot.eye.z + Math.cos(a) * shot.eye.swingZ
    );
    camera.lookAt(shot.target);

    for (const s of sitters) {
      animateAvatar(s.rig, t, { seated: true, studying: true, walking: false, dt });
    }

    // One of them is on a break, doing a slow lap.
    const w = t * 0.26;
    const wx = shot.lap.x + Math.cos(w) * shot.lap.rx;
    const wz = shot.lap.z + Math.sin(w) * shot.lap.rz;
    walker.group.position.set(wx, 0, wz);
    walker.group.rotation.y = Math.atan2(-Math.sin(w), Math.cos(w)) + Math.PI / 2;
    animateAvatar(walker, t, { seated: false, studying: false, walking: true, dt });

    room.tick?.(t, dt);

    // Dust, the other bit of the room that animates on its own.
    const pos = room.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      let y = pos.getY(k) + dt * 0.12;
      if (y > 5.8) y = 0.5;
      pos.setY(k, y);
    }
    pos.needsUpdate = true;

    renderer.render(scene, camera);
  }

  function frame(now: number): void {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    // Capped at about 30fps: this is background scenery, not a game loop.
    if (now - lastDraw < 32) return;
    lastDraw = now;
    if (document.hidden || !visible) {
      lastT = now;
      return;
    }
    draw(now);
  }

  fit();
  draw(performance.now());
  raf = requestAnimationFrame(frame);

  return {
    setTheme,
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      renderer.dispose();
    },
  };
}
