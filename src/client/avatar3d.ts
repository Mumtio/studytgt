import * as THREE from 'three';
import type { Avatar, Species } from '../shared/types';
import { matte, shadingMode } from './mats';
import { inkMaterial } from './voxel';

/* ------------------------------------------------------------------ *
 * The study buddies.
 *
 * Four-legged, not upright. The proportions, the seated pose and the
 * gait are carried over from the original Whisker Library build: the
 * body sits at 0.74 standing and 0.24 seated, chest tipped up, front
 * paws reaching onto the desk and back legs folded so the haunches
 * rest on the seat instead of the shins passing through the chair.
 * ------------------------------------------------------------------ */

/** Materials are shared across every avatar so a full room stays cheap. */
const matCache = new Map<string, THREE.Material>();
function mat(color: THREE.ColorRepresentation): THREE.Material {
  // Keyed by shading model too: a cache that ignored it would hand the park
  // the library's shaded fur.
  const key = `${shadingMode()}:${String(color)}`;
  let m = matCache.get(key);
  if (!m) {
    // Fur and felt: rough, so the key light picks out the blocky silhouette
    // rather than flattening it.
    m = matte({ color });
    matCache.set(key, m);
  }
  return m;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

/**
 * The dark line around an animal, in the rooms that are drawn rather than
 * rendered.
 *
 * Same inverted-hull trick the park's scenery uses, but per part rather than
 * merged: these move. Only the parts that make the silhouette get one — the
 * torso, the head, the legs — because an outline around a nose stripe is
 * just a smudge, and every one of these is another draw call in a room that
 * can hold two dozen animals.
 */
const INK = 0x3b3036;
/** In avatar units: the root is scaled to 0.74, so this lands near 0.015. */
const INK_WIDTH = 0.02;
let inkMat: THREE.Material | null = null;
function ink(): THREE.Material {
  if (!inkMat) inkMat = inkMaterial(INK);
  return inkMat;
}

type PartOpts = { cast?: boolean; rx?: number; ry?: number; rz?: number };

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: THREE.ColorRepresentation,
  x = 0,
  y = 0,
  z = 0,
  opts: PartOpts = {}
): THREE.Mesh {
  const m = new THREE.Mesh(boxGeo, mat(color));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = opts.cast !== false;
  m.receiveShadow = true;
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  parent.add(m);
  // cast === false marks the flat markings — stripes, nose, belly patch —
  // which sit on the surface of a part that is outlined already.
  if (shadingMode() === 'toon' && opts.cast !== false && Math.max(w, h, d) >= 0.45) {
    const edge = new THREE.Mesh(boxGeo, ink());
    edge.scale.set(w + INK_WIDTH * 2, h + INK_WIDTH * 2, d + INK_WIDTH * 2);
    edge.position.copy(m.position);
    edge.rotation.copy(m.rotation);
    edge.renderOrder = -1;
    parent.add(edge);
  }
  return m;
}

/** Four-sided cones: pointy ears that still read as pixel art. */
function spike(
  parent: THREE.Object3D,
  r: number,
  h: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  opts: PartOpts = {}
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), mat(color));
  m.position.set(x, y, z);
  m.rotation.y = Math.PI / 4;
  if (opts.rz) m.rotation.z = opts.rz;
  m.castShadow = opts.cast !== false;
  parent.add(m);
  return m;
}

const EYE = '#241a26';
const NOSE = '#d9718b';
const PANDA_DARK = '#2f2630';

function shade(color: string, amt: number): string {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
}

export type Legs = {
  fl: THREE.Group;
  fr: THREE.Group;
  bl: THREE.Group;
  br: THREE.Group;
};

export type AvatarRig = {
  /** Origin is the floor when standing, and the seat surface when seated. */
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: Legs;
  eyes: THREE.Mesh[];
  /** The open book, shown only while they are actually focusing. */
  book: THREE.Group;
  /** 0 = standing, 1 = fully seated. */
  pose: number;
  /** 0 = paws loose, 1 = both front paws up holding the book. */
  grip?: number;
  /** Gait phase, advanced only while walking. */
  phase: number;
  /** Per-character offset so a room full of them is not in lockstep. */
  wobble: number;
};

/* ------------------------------- parts -------------------------------- */

function earsFor(head: THREE.Group, species: Species, fur: string, mark: string): void {
  for (const s of [-1, 1]) {
    if (species === 'cat') {
      spike(head, 0.24, 0.42, fur, s * 0.3, 0.52, -0.02, { rz: -s * 0.18 });
      spike(head, 0.12, 0.26, mark, s * 0.3, 0.46, 0.06, { rz: -s * 0.18, cast: false });
    } else if (species === 'dog') {
      // Floppy: hinged at the top of the skull, hanging down the side.
      const ear = new THREE.Group();
      ear.position.set(s * 0.42, 0.26, 0.02);
      ear.rotation.z = s * 0.3;
      head.add(ear);
      box(ear, 0.13, 0.44, 0.26, shade(fur, -0.1), 0, -0.2, 0);
      box(ear, 0.05, 0.3, 0.18, mark, s * 0.06, -0.24, 0.02, { cast: false });
    } else if (species === 'panda') {
      box(head, 0.26, 0.24, 0.16, PANDA_DARK, s * 0.32, 0.42, -0.02);
    } else {
      // Bunny: tall, with a soft inner line.
      const ear = new THREE.Group();
      ear.position.set(s * 0.24, 0.34, -0.02);
      ear.rotation.z = -s * 0.12;
      head.add(ear);
      box(ear, 0.16, 0.6, 0.12, fur, 0, 0.3, 0);
      box(ear, 0.08, 0.44, 0.04, mark, 0, 0.28, 0.06, { cast: false });
    }
  }
}

function tailFor(tail: THREE.Group, species: Species, fur: string, mark: string): void {
  if (species === 'cat') {
    box(tail, 0.17, 0.17, 0.5, fur, 0, 0.05, -0.2);
    box(tail, 0.17, 0.5, 0.17, fur, 0, 0.3, -0.45);
    box(tail, 0.18, 0.14, 0.18, mark, 0, 0.52, -0.45, { cast: false });
  } else if (species === 'dog') {
    box(tail, 0.16, 0.16, 0.34, fur, 0, 0.08, -0.14);
    box(tail, 0.15, 0.3, 0.15, fur, 0, 0.26, -0.28, { rx: -0.3 });
  } else if (species === 'bunny') {
    box(tail, 0.26, 0.26, 0.22, mark, 0, 0.06, -0.12);
  } else {
    box(tail, 0.2, 0.18, 0.24, PANDA_DARK, 0, 0.04, -0.12);
  }
}

function hatFor(id: string, accent: string): THREE.Object3D | null {
  const g = new THREE.Group();
  // The skull box is 0.68 tall, so its crown is at y = 0.34.
  g.position.set(0, 0.34, 0.02);
  switch (id) {
    case 'hat_beanie':
      box(g, 0.78, 0.26, 0.66, '#c0485e', 0, 0.1, 0);
      box(g, 0.82, 0.1, 0.7, '#f0dca8', 0, -0.02, 0);
      box(g, 0.14, 0.14, 0.14, '#f0dca8', 0, 0.28, 0);
      return g;
    case 'hat_grad':
      box(g, 0.62, 0.16, 0.56, '#2b2436', 0, 0.09, 0);
      box(g, 0.92, 0.06, 0.92, '#2b2436', 0, 0.2, 0);
      box(g, 0.06, 0.22, 0.06, '#ffcc4d', 0.32, 0.1, 0.3);
      return g;
    case 'hat_bow':
      box(g, 0.2, 0.18, 0.12, '#ff5fa2', -0.16, 0.08, 0.1);
      box(g, 0.2, 0.18, 0.12, '#ff5fa2', 0.16, 0.08, 0.1);
      box(g, 0.1, 0.1, 0.13, '#e0417f', 0, 0.08, 0.11);
      return g;
    case 'hat_crown':
      box(g, 0.7, 0.16, 0.62, '#ffcc4d', 0, 0.08, 0);
      for (const x of [-0.24, 0, 0.24]) box(g, 0.14, 0.16, 0.14, '#ffcc4d', x, 0.21, 0);
      return g;
    case 'hat_cones': {
      const c = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.5, 6),
        mat(accent === '#fff1d0' ? '#6fd3e0' : accent)
      );
      c.position.set(0, 0.26, 0);
      c.castShadow = true;
      g.add(c);
      box(g, 0.12, 0.12, 0.12, '#ff5fa2', 0, 0.54, 0);
      return g;
    }
    default:
      return null;
  }
}

function faceFor(id: string): THREE.Object3D | null {
  const g = new THREE.Group();
  // The front of the skull is at z = 0.35.
  g.position.set(0, 0.05, 0.35);
  switch (id) {
    case 'face_glasses':
      for (const s of [-1, 1]) {
        box(g, 0.26, 0.24, 0.03, '#2b2436', s * 0.22, 0, 0.02, { cast: false });
        box(g, 0.2, 0.18, 0.02, '#bfe6ef', s * 0.22, 0, 0.04, { cast: false });
      }
      box(g, 0.2, 0.04, 0.02, '#2b2436', 0, 0, 0.02, { cast: false });
      return g;
    case 'face_shades':
      box(g, 0.68, 0.2, 0.05, '#1d1a24', 0, 0.01, 0.02, { cast: false });
      box(g, 0.68, 0.05, 0.03, '#4a4458', 0, 0.09, 0.04, { cast: false });
      return g;
    case 'face_monocle':
      box(g, 0.26, 0.26, 0.04, '#ffcc4d', 0.22, 0, 0.02, { cast: false });
      box(g, 0.2, 0.2, 0.02, '#d8f0f5', 0.22, 0, 0.04, { cast: false });
      box(g, 0.03, 0.2, 0.03, '#ffcc4d', 0.32, -0.18, 0.02, { cast: false });
      return g;
    default:
      return null;
  }
}

/** Headphones go on the skull; everything else goes round the neck. */
function neckFor(id: string): { node: THREE.Object3D; onHead: boolean } | null {
  const g = new THREE.Group();
  switch (id) {
    case 'neck_scarf':
      g.position.set(0, 0.46, 0.38);
      box(g, 0.78, 0.17, 0.52, '#d4604f', 0, 0, 0);
      box(g, 0.18, 0.34, 0.1, '#d4604f', 0.16, -0.2, 0.2);
      return { node: g, onHead: false };
    case 'neck_collar':
      g.position.set(0, 0.46, 0.38);
      box(g, 0.76, 0.1, 0.5, '#ffcc4d', 0, 0, 0);
      box(g, 0.11, 0.11, 0.08, '#f0a93a', 0, -0.08, 0.24);
      return { node: g, onHead: false };
    case 'neck_tie':
      g.position.set(0, 0.46, 0.38);
      box(g, 0.74, 0.09, 0.48, '#3a3350', 0, 0, 0);
      box(g, 0.12, 0.12, 0.06, '#7a5fd0', 0, -0.06, 0.25);
      box(g, 0.15, 0.3, 0.05, '#7a5fd0', 0, -0.24, 0.24);
      return { node: g, onHead: false };
    case 'neck_phones':
      g.position.set(0, 0.1, 0);
      for (const s of [-1, 1]) box(g, 0.1, 0.26, 0.24, '#2b2436', s * 0.46, 0.02, 0);
      box(g, 0.9, 0.09, 0.14, '#2b2436', 0, 0.34, 0);
      return { node: g, onHead: true };
    default:
      return null;
  }
}

/* ------------------------------- build -------------------------------- */

/**
 * Builds a study buddy facing +Z. Yaw convention: facing is (sin ry, 0, cos ry).
 *
 * The root group's origin is ground level, and the body hangs off it, so the
 * whole animal can be dropped onto a seat height without the legs ending up
 * inside the furniture.
 */
export function buildAvatar(a: Avatar): AvatarRig {
  const group = new THREE.Group();
  // The proportions come from a room whose chairs were a third wider than
  // this one's, so the whole animal is taken down to match the furniture
  // here. Scaling the root keeps every offset below in its original units.
  group.scale.setScalar(0.74);
  const fur = a.body;
  const mark = a.accent;
  const saddle = a.species === 'panda' ? PANDA_DARK : shade(fur, -0.16);
  const limb = a.species === 'panda' ? PANDA_DARK : fur;

  const body = new THREE.Group();
  body.position.y = 0.74;
  group.add(body);

  // torso, saddle across the back, pale belly
  box(body, 0.62, 0.55, 0.85, fur, 0, 0.1, 0.02);
  box(body, 0.66, 0.4, 0.5, saddle, 0, 0.1, 0.12);
  box(body, 0.3, 0.1, 0.52, mark, 0, -0.1, 0.12, { cast: false });
  if (a.species === 'cat' || a.species === 'dog') {
    box(body, 0.4, 0.05, 0.4, mark, 0.1, 0.38, -0.2, { cast: false });
  }

  /* ---- head ---- */
  const head = new THREE.Group();
  head.position.set(0, 0.55, 0.52);
  body.add(head);
  box(head, 0.86, 0.68, 0.7, fur, 0, 0, 0);
  box(head, 0.96, 0.22, 0.5, fur, 0, -0.18, 0.04);
  box(head, 0.34, 0.2, 0.08, mark, 0, -0.14, 0.34, { cast: false });

  if (a.species === 'panda') {
    for (const s of [-1, 1]) {
      box(head, 0.26, 0.28, 0.06, PANDA_DARK, s * 0.22, 0.04, 0.345, { cast: false });
    }
  } else {
    box(head, 0.44, 0.42, 0.74, saddle, 0.2, 0.12, -0.01, { cast: false });
  }

  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const eye = box(head, 0.11, 0.17, 0.04, EYE, s * 0.22, 0.04, 0.37, { cast: false });
    eyes.push(eye);
    box(head, 0.06, 0.06, 0.045, '#ffffff', s * 0.235, 0.09, 0.38, { cast: false });
    box(head, 0.14, 0.08, 0.04, mark, s * 0.34, -0.12, 0.37, { cast: false });
  }
  box(head, 0.1, 0.07, 0.05, NOSE, 0, -0.07, 0.37, { cast: false });
  if (a.species === 'cat') {
    for (const s of [-1, 1]) {
      box(head, 0.3, 0.012, 0.012, '#f7e6c0', s * 0.44, -0.08, 0.3, { cast: false });
    }
  }
  earsFor(head, a.species, fur, mark);

  const hat = hatFor(a.hat, mark);
  if (hat) head.add(hat);
  const face = faceFor(a.face);
  if (face) head.add(face);
  const neck = neckFor(a.neck);
  if (neck) (neck.onHead ? head : body).add(neck.node);

  /* ---- tail ---- */
  const tail = new THREE.Group();
  tail.position.set(0, 0.1, -0.42);
  body.add(tail);
  tailFor(tail, a.species, fur, mark);

  /* ---- legs ---- */
  const legs = {} as Legs;
  const spec: [keyof Legs, number, number][] = [
    ['fl', -0.2, 0.3],
    ['fr', 0.2, 0.3],
    ['bl', -0.2, -0.28],
    ['br', 0.2, -0.28],
  ];
  for (const [name, x, z] of spec) {
    const leg = new THREE.Group();
    leg.position.set(x, -0.12, z);
    body.add(leg);
    box(leg, 0.2, 0.6, 0.2, limb, 0, -0.28, 0);
    box(leg, 0.22, 0.14, 0.26, mark, 0, -0.55, 0.03);
    legs[name] = leg;
  }

  /* ---- the book ---- */
  // Held in the paws, not resting on the furniture: half the seats in the
  // park are benches and cushions with no desk in front of them, and a book
  // floating over a cushion is worse than no book.
  //
  // It hangs off the body, and the seated pose tips the body back 41° and
  // swings the front paws forward to about (0, -0.29, 0.52) in these axes.
  // So that is where the book goes, and `animateAvatar` cancels the body's
  // tip out of its rotation — inheriting that tip was what stood the book
  // on its edge, a pale slab in front of the chest that read as a bug.
  const book = new THREE.Group();
  book.position.set(0, -0.2, 0.5);
  body.add(book);
  // Covers in a colour of their own rather than the fur's accent, which on
  // a white rabbit made a white book invisible against a white chest.
  const COVER = '#b4515f';
  box(book, 0.58, 0.06, 0.44, COVER, 0, 0, 0, { cast: false });
  box(book, 0.07, 0.1, 0.46, '#8e3f4c', 0, 0.03, 0, { cast: false });
  for (const s2 of [-1, 1]) {
    // The two halves, fanned into a shallow V so it reads as open.
    box(book, 0.26, 0.05, 0.4, '#fdf4e0', s2 * 0.16, 0.055, 0, {
      cast: false,
      rz: s2 * 0.16,
    });
    // A couple of lines of print on each page.
    for (const dz of [-0.1, 0, 0.1]) {
      box(book, 0.17, 0.012, 0.025, '#b9a98c', s2 * 0.16, 0.085, dz, {
        cast: false,
        rz: s2 * 0.16,
      });
    }
  }
  // A ribbon marker hanging off the back edge.
  box(book, 0.05, 0.02, 0.16, '#ff8fb0', 0.12, 0.02, -0.28, { cast: false });
  book.visible = false;

  return {
    group,
    body,
    head,
    tail,
    legs,
    eyes,
    book,
    pose: 0,
    phase: Math.random() * 6.28,
    wobble: Math.random() * 6.28,
  };
}

/* ----------------------------- animation ------------------------------ */

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export type AvatarMotion = {
  seated: boolean;
  studying: boolean;
  walking: boolean;
  /** Seconds since the last frame. Drives the gait and the sit blend. */
  dt?: number;
};

/**
 * Diagonal trot: front-left swings with back-right, front-right with
 * back-left. All four legs move, which is what makes it read as an animal
 * walking rather than a box sliding across the floor.
 */
export function animateAvatar(rig: AvatarRig, t: number, opts: AvatarMotion): void {
  const dt = Math.max(0, Math.min(0.05, opts.dt ?? 1 / 60));

  rig.pose = lerp(rig.pose, opts.seated ? 1 : 0, 1 - Math.exp(-9 * dt));
  const p = rig.pose;

  rig.phase += dt * (opts.walking ? 11 : 0);
  const swing = opts.walking ? Math.sin(rig.phase) * 0.7 : 0;
  const bob = opts.walking ? Math.abs(Math.sin(rig.phase)) * 0.07 : 0;
  const breathe = Math.sin(t * 1.5 + rig.wobble) * 0.012;

  rig.body.position.y = lerp(0.74 + bob + breathe, 0.24, p);
  rig.body.rotation.x = lerp(0, -0.72, p);

  // Holding it, not sitting behind it: the front paws come up and splay out
  // to the book's side edges, which is the difference between an animal
  // reading and an animal with a book floating in front of it. Eased, so
  // starting the clock does not snap their arms into place.
  rig.grip = lerp(rig.grip ?? 0, opts.studying ? 1 : 0, 1 - Math.exp(-5 * dt));
  const grip = rig.grip;
  rig.legs.fl.rotation.x = lerp(swing, -0.9 - grip * 0.16, p);
  rig.legs.fr.rotation.x = lerp(-swing, -0.9 - grip * 0.16, p);
  rig.legs.fl.rotation.z = lerp(0, -0.22 * grip, p);
  rig.legs.fr.rotation.z = lerp(0, 0.22 * grip, p);
  rig.legs.bl.rotation.x = lerp(-swing, -0.84, p);
  rig.legs.br.rotation.x = lerp(swing, -0.84, p);

  // The book appears as they settle and goes away when they stand up, so it
  // is never seen floating in front of a walking animal. Its tilt is worked
  // out against the body's, so it ends up lying at a comfortable angle to
  // the face however far the chest is tipped back.
  rig.book.visible = opts.studying && p > 0.6;
  rig.book.rotation.x = -rig.body.rotation.x - 0.42;
  rig.book.position.y = -0.2 + Math.sin(t * 1.1 + rig.wobble) * 0.008;

  // Nose down into the book while focusing, head level otherwise.
  const study = opts.studying ? 0.22 : 0;
  rig.head.rotation.x = lerp(0, 0.6 + study, p) + Math.sin(t * 0.9 + rig.wobble) * 0.05;
  rig.head.rotation.z = opts.walking ? Math.sin(rig.phase * 0.5) * 0.04 : 0;

  rig.tail.rotation.y =
    Math.sin(t * (opts.walking ? 6 : 1.8) + rig.phase) * (opts.walking ? 0.25 : 0.4);
  rig.tail.rotation.x = lerp(-0.1, 0.5, p);

  // Sleepy eyes while focusing, wide awake otherwise.
  for (const e of rig.eyes) e.scale.y = opts.studying ? 0.05 : 0.17;
}

/**
 * Takes an avatar out of the scene and frees what it owns. Materials and the
 * unit box are shared across every animal in the room, so only the shapes
 * built per animal — the cone ears, the outline boxes — are this rig's to
 * dispose.
 */
export function disposeAvatar(rig: AvatarRig): void {
  rig.group.removeFromParent();
  rig.group.traverse((obj) => {
    const geo = (obj as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (geo && geo !== boxGeo) geo.dispose();
  });
}
