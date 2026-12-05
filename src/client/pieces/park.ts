import * as THREE from 'three';
import { PARK_PALETTE as P } from '../../shared/rooms';
import { matte, surface } from '../mats';
import { canvasTex, scatter, unitBox, type Piece } from '../voxel';
import {
  b,
  ball,
  contact,
  cyl,
  darker,
  grp,
  hex,
  m,
  out,
  rng,
  shade,
  type Make,
  type PieceEnv,
  type PieceOut,
} from './kit';

/* ------------------------------------------------------------------ *
 * Willow & Lantern Park's furniture, as placeable pieces.
 *
 * Copied from park.ts at the park's own scale (game units, k = 1), in
 * the park's palette. Every random scatter in the park becomes a seeded
 * one here, so a piece looks the same each time it is built.
 *
 * The park is open sky and a custom room has a ceiling at 4.6 with beams
 * hanging to 4.32. The trees, the oak and the pergola are each scaled
 * down as a whole so their tops clear the beams; their proportions are
 * the park's. Everything else is at the park's own size.
 *
 * The park draws a thin outline round its shapes (its storybook look).
 * A custom room has no outline pass, so none of these carry one.
 * ------------------------------------------------------------------ */

/** The ceiling beams' underside, less a hand's clearance. */
const HEADROOM = 4.2;

const wood2Of = (wood: number): string => darker(wood, 0.62);

/** A lantern glass and its caps, as in park.ts `lantern()`. Returns the glass. */
function lanternAt(g: THREE.Group, x: number, y: number, z: number, env: PieceEnv, cap: number | string = P.deepWood): THREE.Mesh {
  const glass = new THREE.Mesh(
    unitBox,
    surface({
      color: P.lantern,
      emissive: 0xffb347,
      // Glass by day, a lit lamp after dark: the park's lanternPower curve.
      emissiveIntensity: env.night ? 1.1 : 0.45,
      transparent: true,
    })
  );
  glass.scale.set(0.3, 0.42, 0.3);
  glass.position.set(x, y, z);
  g.add(glass);
  g.add(b(0.38, 0.08, 0.38, cap, x, y + 0.25, z));
  g.add(b(0.38, 0.06, 0.38, cap, x, y - 0.23, z));
  return glass;
}

const lanternLight = (x: number, y: number, z: number, intensity: number, distance: number) => ({
  x,
  y,
  z,
  color: 0xffc474,
  intensity,
  distance,
});

/** The park's chair, facing +Z: the library's, in park timber. */
function chairInto(g: THREE.Group, wood: number | string, wood2: number | string): void {
  g.add(b(0.68, 0.12, 0.68, wood, 0, 0.6, 0));
  g.add(b(0.68, 0.8, 0.12, wood, 0, 1.0, -0.28));
  g.add(b(0.56, 0.1, 0.08, wood2, 0, 0.82, -0.26));
  for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]] as const) {
    g.add(b(0.09, 0.6, 0.09, wood2, lx, 0.3, lz));
  }
  g.add(contact(0.78, 0.78, 0, 0, 0));
}

/** A tree: trunk and five faceted crowns, as park.ts `tree()`, seeded. */
function treeInto(
  g: THREE.Group,
  seed: number,
  opts: { trunk: number; height: number; crown: number; colors: (number | string)[]; droop?: boolean; strand?: number }
): void {
  const r = rng(seed);
  const { trunk, height: h, crown, colors } = opts;
  g.add(b(trunk, h, trunk, P.deepWood, 0, h / 2, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const rad = i === 0 ? 0 : crown * 0.26;
    const size = crown * (i === 0 ? 0.56 : 0.4);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), m(colors[i % colors.length]!));
    leaf.position.set(Math.cos(a) * rad, h + (i === 0 ? 0.3 : 0), Math.sin(a) * rad);
    leaf.rotation.set(r(), r(), r());
    g.add(leaf);
  }
  if (opts.droop) {
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      const rad = crown * 0.3 + r() * crown * 0.2;
      const len = 1.0 + r() * 1.4;
      g.add(b(0.1, len, 0.1, opts.strand ?? 0x6d9050, Math.cos(a) * rad, h - len / 2 + 0.2, Math.sin(a) * rad));
    }
  }
  g.add(contact(trunk + 0.5, trunk + 0.5, 0, 0, 0));
}

/** Scales a tree group so its top sits under the beams. */
function fitUnder(g: THREE.Group): THREE.Group {
  const box = new THREE.Box3().setFromObject(g);
  if (box.max.y > HEADROOM) g.scale.setScalar(HEADROOM / box.max.y);
  return g;
}

/** The park's flowers: a stem and a bloom each, in four petal colours. */
function flowersInto(g: THREE.Group, seed: number, n: number, spread: number, x = 0, z = 0): void {
  const r = rng(seed);
  const petals = [P.rose, 0xf7d9e4, 0xffd98a, P.wisteria];
  for (let i = 0; i < n; i++) {
    const fx = x + (r() - 0.5) * spread * 2;
    const fz = z + (r() - 0.5) * spread * 2;
    g.add(b(0.07, 0.26, 0.07, 0x5f8a46, fx, 0.13, fz));
    g.add(b(0.18, 0.1, 0.18, petals[i % petals.length]!, fx, 0.3, fz));
  }
}

/* ------------------------------ textures ------------------------------ */

let water: THREE.Texture | null = null;
/** park.ts `waterTexture()`: two tiled ripple layers, nothing reflective. */
function waterTex(): THREE.Texture {
  water ??= canvasTex(96, (ctx, s) => {
    const base = hex(P.water);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (const [amt, step, len] of [
      [0.07, 8, 14],
      [-0.06, 13, 22],
    ] as const) {
      ctx.fillStyle = shade(base, amt);
      for (let y = 0; y < s; y += step) {
        for (let x = (y % (step * 2)) * 0.5; x < s; x += len * 1.8) ctx.fillRect(x, y, len, 2);
      }
    }
  });
  return water;
}

/* ------------------------------- pieces ------------------------------- */

export const PARK_PIECES: Record<string, Make> = {
  'park-chair': (wood) => {
    const g = grp();
    chairInto(g, wood, wood2Of(wood));
    return out(g);
  },

  'park-bench': (wood) => {
    // One of the four segments round the oak, with the tray on its arm.
    const g = grp();
    const wood2 = wood2Of(wood);
    g.add(b(1.5, 0.14, 0.92, wood, 0, 0.55, 0));
    g.add(b(1.5, 0.5, 0.14, wood, 0, 0.84, -0.39));
    g.add(b(0.16, 0.55, 0.8, wood2, -0.62, 0.28, 0));
    g.add(b(0.16, 0.55, 0.8, wood2, 0.62, 0.28, 0));
    g.add(b(0.5, 0.06, 0.5, wood, 0.62, 0.75, 0));
    g.add(b(0.08, 0.2, 0.08, wood2, 0.62, 0.65, 0));
    g.add(contact(1.6, 0.98, 0, 0, 0));
    return out(g);
  },

  'park-picnictable': (wood) => {
    // The pergola's communal table: 1.2 across, 3.0 long.
    const g = grp();
    const wood2 = wood2Of(wood);
    g.add(b(1.2, 0.16, 3.0, wood, 0, 0.98, 0));
    g.add(b(1.1, 0.1, 2.9, wood2, 0, 0.88, 0));
    for (const lz of [-1.3, 1.3]) {
      for (const lx of [-0.45, 0.45]) g.add(b(0.14, 0.9, 0.14, wood2, lx, 0.45, lz));
    }
    g.add(contact(1.3, 3.1, 0, 0, 0));
    return out(g);
  },

  'park-desk': (wood, env) => {
    // A pond-deck desk, its little lamp post on the back corner.
    const g = grp();
    const wood2 = wood2Of(wood);
    g.add(b(1.3, 0.14, 0.78, wood, 0, 0.98, 0));
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.28, 0.28]) g.add(b(0.1, 0.9, 0.1, wood2, lx, 0.45, lz));
    }
    g.add(b(0.08, 0.42, 0.08, wood2, 0.5, 1.26, -0.2));
    const glass = lanternAt(g, 0.5, 1.6, -0.2, env, wood2);
    g.add(contact(1.4, 0.88, 0, 0, 0));
    return out(g, { shades: [glass], lamps: [lanternLight(0.5, 1.6, -0.2, 11, 6.5)] });
  },

  'park-cafetable': (wood) => {
    // The acorn cafe's round table.
    const g = grp();
    const wood2 = wood2Of(wood);
    g.add(cyl(0.82, 0.82, 0.14, 10, wood, 0, 0.95, 0));
    g.add(b(0.22, 0.9, 0.22, wood2, 0, 0.47, 0));
    g.add(cyl(0.46, 0.46, 0.1, 8, wood2, 0, 0.08, 0));
    g.add(contact(1.0, 1.0, 0, 0, 0));
    return out(g);
  },

  'park-blanket': (cloth) => {
    // The meadow blanket, two cushions and their trays on it.
    const g = grp();
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.0),
      matte({ color: cloth, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    );
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.y = 0.04;
    g.add(sheet);
    for (let i = 0; i < 4; i++) g.add(b(2.8, 0.01, 0.12, P.linen, 0, 0.055, -0.75 + i * 0.5));
    for (let i = 0; i < 5; i++) g.add(b(0.12, 0.01, 2.0, P.linen, -1.1 + i * 0.55, 0.055, 0));
    for (const sx of [-0.66, 0.66]) {
      g.add(b(0.76, 0.18, 0.76, P.linen, sx, 0.13, 0));
      g.add(b(0.68, 0.06, 0.68, shade(hex(P.linen), -0.1), sx, 0.23, 0));
      // The tray in front of the cushion, at the meadow's 0.78 offset.
      g.add(b(0.82, 0.08, 0.5, P.oak, sx, 0.32, 0.78 - 0.02));
      for (const lx of [sx - 0.3, sx + 0.3]) g.add(b(0.07, 0.28, 0.07, P.deepWood, lx, 0.16, 0.76));
    }
    return out(g);
  },

  'park-lantern': (_t, env) => {
    // A lantern hung off a post's arm, the way they hang from the pergola
    // beams and the oak's branches: same lantern, same 0.9 drop.
    const g = grp();
    g.add(b(0.16, 2.9, 0.16, P.deepWood, 0, 1.45, 0));
    g.add(b(0.34, 0.12, 0.34, P.deepWood, 0, 0.06, 0));
    g.add(b(0.9, 0.12, 0.12, P.deepWood, 0.4, 2.84, 0));
    g.add(b(0.05, 0.9, 0.05, P.deepWood, 0.72, 2.35, 0));
    const glass = lanternAt(g, 0.72, 1.68, 0, env);
    g.add(contact(0.44, 0.44, 0, 0, 0));
    return out(g, { shades: [glass], lamps: [lanternLight(0.72, 1.68, 0, 15, 9)] });
  },

  'park-lamppost': (post, env) => {
    // A path lamp: 1.9 post, cap, lantern sitting on it.
    const g = grp();
    g.add(b(0.14, 1.9, 0.14, post, 0, 0.95, 0));
    g.add(b(0.34, 0.08, 0.34, post, 0, 1.94, 0));
    const glass = lanternAt(g, 0, 2.2, 0, env, post);
    g.add(contact(0.4, 0.4, 0, 0, 0));
    return out(g, { shades: [glass], lamps: [lanternLight(0, 2.2, 0, 13, 8)] });
  },

  'park-tree': (leaf) => {
    // A perimeter tree. The leaf colour is the owner's, its highlight and
    // shadow drawn from it the way the park's own three greens relate.
    const g = grp();
    const hi = new THREE.Color(leaf).lerp(new THREE.Color(P.leaf), 0.6).getHex();
    treeInto(g, 31, { trunk: 0.58, height: 4.2, crown: 3.5, colors: [leaf, hi, darker(leaf, 0.86)] });
    return out(fitUnder(g));
  },

  'park-cherry': () => {
    const g = grp();
    treeInto(g, 47, { trunk: 0.44, height: 3.4, crown: 2.6, colors: [P.rose, 0xf3c6d4, P.rose] });
    return out(fitUnder(g));
  },

  'park-willow': () => {
    const g = grp();
    treeInto(g, 53, {
      trunk: 0.6,
      height: 4.6,
      crown: 4.0,
      droop: true,
      colors: [0x6d9050, 0x8aa863, 0x5c7f44],
    });
    return out(fitUnder(g));
  },

  'park-oak': () => {
    // The landmark: trunk, roots, six crowns. Built at the park's size and
    // scaled down whole by fitUnder, which takes it to about half.
    const g = grp();
    const h = 5.2;
    g.add(b(1.3, h, 1.3, P.deepWood, 0, h / 2, 0));
    for (const [rx, rz] of [[0.75, 0.2], [-0.75, -0.2], [0.2, -0.75], [-0.2, 0.75]] as const) {
      g.add(b(0.5, 0.3, 0.5, P.deepWood, rx, 0.14, rz));
    }
    const crowns: [number, number, number, number][] = [
      [0, 5.9, 0, 2.5], [1.7, 5.3, 0.9, 1.7], [-1.6, 5.4, 1.1, 1.7],
      [0.9, 5.5, -1.8, 1.7], [-1.1, 5.2, -1.6, 1.6], [0, 6.6, 0.2, 1.7],
    ];
    const leafColors = [0x5f8a46, P.leaf, 0x4e7a3c];
    crowns.forEach(([cx, cy, cz, r], i) => {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m(leafColors[i % 3]!));
      leaf.position.set(cx, cy, cz);
      leaf.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      g.add(leaf);
    });
    g.add(contact(2.2, 2.2, 0, 0, 0));
    return out(fitUnder(g));
  },

  'park-flowers': () => {
    const g = grp();
    flowersInto(g, 61, 7, 1.2);
    return out(g);
  },

  'park-pot': () => {
    // park.ts `pottedPlant()` at scale 1.
    const g = grp();
    const r = rng(71);
    g.add(cyl(0.3, 0.24, 0.42, 7, 0xb5684a, 0, 0.21, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r();
      const leaf = ball(0.2 + r() * 0.12, [0x4f8a4a, 0x5f9a52, P.leaf][i % 3]!, Math.cos(a) * 0.18, 0.55 + r() * 0.4, Math.sin(a) * 0.18);
      leaf.rotation.set(r(), r(), r());
      g.add(leaf);
    }
    g.add(contact(0.62, 0.62, 0, 0, 0));
    return out(g);
  },

  'park-planter': (wood) => {
    // The cafe's planter box, flowers in it.
    const g = grp();
    g.add(b(1.8, 0.5, 0.8, wood2Of(wood), 0, 0.25, 0));
    g.add(b(1.66, 0.04, 0.66, 0x5a4636, 0, 0.5, 0));
    const blooms = grp();
    flowersInto(blooms, 83, 5, 0.6);
    blooms.position.y = 0.48;
    blooms.scale.set(1, 1, 0.55);
    g.add(blooms);
    g.add(contact(1.9, 0.9, 0, 0, 0));
    return out(g);
  },

  'park-cattails': () => {
    // A clump off the pond bank: stems, a shorter blade, a head on some.
    const g = grp();
    const r = rng(97);
    for (let i = 0; i < 9; i++) {
      const rx = (r() - 0.5) * 1.1;
      const rz = (r() - 0.5) * 0.7;
      const h = 0.9 + r() * 0.6;
      g.add(b(0.08, h, 0.08, 0x6f8a4a, rx, h / 2, rz));
      if (i % 2 === 0) g.add(b(0.14, 0.3, 0.14, 0x8a6a3a, rx, h + 0.1, rz));
      g.add(b(0.06, h * 0.7, 0.06, 0x7f9a56, rx + 0.16, h * 0.35, rz + 0.1));
    }
    g.add(contact(1.3, 0.9, 0, 0, 0));
    return out(g);
  },

  'park-pond': () => {
    // The lily pond as the park builds it, kerb all the way round since no
    // deck closes its south edge here: 8.3 x 4.4 bed, water raised in it.
    const g = grp();
    const r = rng(101);
    const rimX = 4.3;
    const rimZ = 2.25;
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const w = 0.5 + ((i * 7) % 5) * 0.07;
      const h = 0.3 + ((i * 3) % 4) * 0.06;
      g.add(b(w, h, w, [0x8a8a7a, 0x9a9a86, 0x76766a][i % 3]!, Math.cos(a) * rimX, h / 2, Math.sin(a) * rimZ));
    }
    for (const [ox, oz] of [[-4.0, -1.4], [-2.2, -2.3], [1.6, -2.4], [3.8, -1.0]] as const) {
      const sz = 0.7 + r() * 0.3;
      g.add(b(sz, sz * 0.8, sz * 0.9, 0x82826f, ox, sz * 0.4, oz));
    }
    // The park sinks the bed into its lawn; a room floor is solid, so the
    // bed sits on it, its top just under the water.
    g.add(b(8.3, 0.18, 4.4, 0x3d4f4b, 0, 0.09, 0));
    const t = waterTex().clone();
    t.needsUpdate = true;
    t.repeat.set(4, 2);
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 4.3),
      surface({
        map: t,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.08,
        transparent: true,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.y = 0.2;
    g.add(sheet);
    const pads: [number, number][] = [
      [-2.9, -0.5], [-1.4, 0.9], [-0.2, -1.1], [0.6, 0.4],
      [1.8, -0.8], [2.6, 0.7], [3.2, -0.3], [-2.2, 1.3],
    ];
    pads.forEach(([ox, oz], i) => {
      g.add(cyl(0.29, 0.29, 0.04, 7, 0x6f9a5a, ox, 0.23, oz));
      if (i % 3 === 0) g.add(b(0.18, 0.12, 0.18, P.rose, ox, 0.31, oz));
    });
    g.add(contact(8.9, 4.9, 0, 0, 0));
    return out(g);
  },

  'park-boulder': () => {
    // One of the kerb's big boulders, a pebble beside it, moss on top.
    const g = grp();
    g.add(b(0.95, 0.76, 0.86, 0x82826f, 0, 0.38, 0));
    g.add(b(0.7, 0.5, 0.62, 0x8a8a7a, 0.12, 0.92, -0.06));
    g.add(b(0.62, 0.08, 0.56, 0x6f9a5a, 0.1, 1.2, -0.04));
    g.add(b(0.3, 0.16, 0.26, 0xa89c8e, 0.72, 0.08, 0.3));
    g.add(contact(1.3, 1.1, 0.1, 0, 0.06));
    return out(g);
  },

  'park-toadstools': () => {
    // The fence-line scatter: three toadstools and three pebbles.
    const g = grp();
    const r = rng(113);
    const caps: Piece[] = [];
    const stems: Piece[] = [];
    const pebbles: Piece[] = [];
    for (let k = 0; k < 6; k++) {
      const x = (r() - 0.5) * 1.4;
      const z = (r() - 0.5) * 1.1;
      if (k % 2) pebbles.push({ w: 0.3, h: 0.16, d: 0.26, x, y: 0.07, z, ry: r() * Math.PI });
      else {
        stems.push({ w: 0.1, h: 0.2, d: 0.1, x, y: 0.1, z });
        caps.push({ w: 0.3, h: 0.14, d: 0.3, x, y: 0.26, z, ry: r() * 0.8 });
      }
    }
    scatter(g, P.linen, stems);
    scatter(g, 0xd4746e, caps);
    scatter(g, 0xa89c8e, pebbles);
    return out(g);
  },

  'park-fence': (wood) => {
    // One 2-unit run of the perimeter fence: two posts, two rails.
    const g = grp();
    for (const x of [-1, 1]) g.add(b(0.16, 1.15, 0.16, wood2Of(wood), x, 0.58, 0));
    for (const y of [0.45, 0.92]) g.add(b(2.0, 0.1, 0.08, wood, 0, y, 0));
    g.add(contact(2.2, 0.3, 0, 0, 0));
    return out(g);
  },

  'park-gate': (wood) => {
    // The south gate: taller posts 4 apart, the beam, the linen marker.
    const g = grp();
    const wood2 = wood2Of(wood);
    for (const gx of [-2, 2]) {
      g.add(b(0.24, 1.6, 0.24, wood2, gx, 0.8, 0));
      g.add(contact(0.4, 0.4, gx, 0, 0));
    }
    g.add(b(4.6, 0.26, 0.3, wood, 0, 1.75, 0));
    g.add(b(0.9, 0.5, 0.06, P.linen, 0, 1.4, 0.1));
    // Bunting under the beam, as strung over the park's own gate.
    const cord: Piece[] = [];
    const flagsA: Piece[] = [];
    const flagsB: Piece[] = [];
    buntingRun(cord, flagsA, flagsB, -1.9, 1.9, 0, 1.58, 0.16, 8);
    scatter(g, P.deepWood, cord);
    scatter(g, P.rose, flagsA);
    scatter(g, P.wisteria, flagsB);
    return out(g);
  },

  'park-pergola': (wood) => pergola(wood),

  'park-shelf': (wood) => {
    // The pergola's bookshelf: 3.6 x 2.2 x 0.5, three shelves of books.
    // The park builds it as one solid block with the books inside it, so
    // only the top row ever shows. Here the case is open-fronted: back,
    // sides, top and plinth, same outer size, so the books can be seen.
    const g = grp();
    const wood2 = wood2Of(wood);
    g.add(b(3.6, 2.2, 0.08, wood2, 0, 1.1, -0.21));
    for (const sx of [-1.74, 1.74]) g.add(b(0.12, 2.2, 0.5, wood2, sx, 1.1, 0));
    g.add(b(3.6, 0.12, 0.5, wood2, 0, 2.14, 0));
    g.add(b(3.6, 0.3, 0.5, wood2, 0, 0.15, 0));
    for (let i = 0; i < 3; i++) {
      // Boards 0.56 apart from 0.36, so the tallest top-row book clears
      // the top panel; each book stands on its board.
      const sy = 0.36 + i * 0.56;
      g.add(b(3.4, 0.08, 0.44, wood, 0, sy, 0.04));
      for (let k = 0; k < 11; k++) {
        const col = [0xc45a6a, 0x6a7fc4, 0xd9a24a, 0x6f9a5a, 0xb07fc4][k % 5]!;
        const h = 0.4 + (k % 3) * 0.06;
        g.add(b(0.2, h, 0.3, col, -1.6 + k * 0.3, sy + 0.04 + h / 2, 0.08));
      }
    }
    g.add(contact(3.7, 0.6, 0, 0, 0));
    return out(g);
  },

  'park-notice': (wood) => {
    // The pergola noticeboard, stood on two legs instead of the shelf.
    const g = grp();
    const wood2 = wood2Of(wood);
    for (const lx of [-0.9, 0.9]) g.add(b(0.12, 2.3, 0.12, wood2, lx, 1.15, -0.02));
    g.add(b(2.0, 1.4, 0.16, wood, 0, 1.6, 0));
    g.add(b(1.8, 1.2, 0.08, 0x8a6a4a, 0, 1.6, 0.08));
    for (let i = 0; i < 6; i++) {
      g.add(b(0.34, 0.34, 0.03, [0xf7ecd2, P.rose, 0xd9e8c4][i % 3]!, -0.7 + (i % 3) * 0.7, 1.95 - Math.floor(i / 3) * 0.6, 0.14));
    }
    g.add(contact(2.1, 0.3, 0, 0, 0));
    return out(g);
  },

  'park-sign': (wood) => {
    // The welcome marker off the gate beam, on its own post.
    const g = grp();
    g.add(b(0.14, 1.5, 0.14, wood2Of(wood), 0, 0.75, 0));
    g.add(b(1.1, 0.7, 0.12, wood, 0, 1.4, 0.06));
    g.add(b(0.9, 0.5, 0.06, P.linen, 0, 1.4, 0.13));
    for (let i = 0; i < 3; i++) g.add(b(0.6 - i * 0.12, 0.05, 0.02, P.deepWood, 0, 1.52 - i * 0.12, 0.165));
    g.add(contact(0.4, 0.4, 0, 0, 0));
    return out(g);
  },

  'park-kiosk': (stripe, env) => kiosk(stripe, env),

  'park-basket': () => {
    // The meadow's basket and lid, a thermos beside it.
    const g = grp();
    g.add(b(0.6, 0.42, 0.44, 0xc9a05a, 0, 0.21, 0));
    g.add(b(0.64, 0.08, 0.48, 0xb98a4a, 0, 0.45, 0));
    g.add(b(0.06, 0.2, 0.06, 0x8a6a3a, -0.2, 0.58, 0));
    g.add(b(0.06, 0.2, 0.06, 0x8a6a3a, 0.2, 0.58, 0));
    g.add(b(0.46, 0.06, 0.06, 0x8a6a3a, 0, 0.68, 0));
    g.add(b(0.24, 0.6, 0.24, 0x7f6fa8, 0.5, 0.3, -0.05));
    g.add(contact(0.72, 0.5, 0, 0, 0));
    g.add(contact(0.28, 0.28, 0.5, 0, -0.05));
    return out(g);
  },

  'park-bunting': () => {
    // One run of bunting along a wall, hooks 4 apart, a shallow sag.
    const g = grp();
    for (const x of [-2, 2]) g.add(b(0.08, 0.08, 0.14, P.deepWood, x, 2.95, 0.07));
    const cord: Piece[] = [];
    const flagsA: Piece[] = [];
    const flagsB: Piece[] = [];
    buntingRun(cord, flagsA, flagsB, -2, 2, 0.12, 2.95, 0.3, 12);
    scatter(g, P.deepWood, cord);
    scatter(g, P.rose, flagsA);
    scatter(g, P.wisteria, flagsB);
    return out(g);
  },
};

/** park.ts `bunting()`, along x at depth z: a cord in segments and flags on it. */
function buntingRun(
  cord: Piece[],
  flagsA: Piece[],
  flagsB: Piece[],
  x1: number,
  x2: number,
  z: number,
  y: number,
  sag: number,
  n: number
): void {
  const dip = (u: number): number => y - sag * 4 * u * (1 - u);
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const mid = (t0 + t1) / 2;
    const ax = x1 + (x2 - x1) * t0;
    const bx = x1 + (x2 - x1) * t1;
    const len = Math.hypot(bx - ax, dip(t1) - dip(t0));
    cord.push({
      w: 0.05,
      h: 0.05,
      d: len,
      x: (ax + bx) / 2,
      y: (dip(t0) + dip(t1)) / 2,
      z,
      ry: Math.PI / 2,
      rz: Math.asin((dip(t0) - dip(t1)) / Math.max(0.001, len)),
    });
    (i % 2 ? flagsA : flagsB).push({
      w: 0.26,
      h: 0.26,
      d: 0.05,
      x: x1 + (x2 - x1) * mid,
      y: dip(mid) - 0.17,
      z,
      ry: 0,
      rz: Math.PI / 4,
    });
  }
}

/** The wisteria pergola: 8.4 x 6.4 between posts, strands off seven beams. */
function pergola(wood: number): PieceOut {
  const g = grp();
  const wood2 = wood2Of(wood);
  const r = rng(131);
  const px = [-4.2, 4.2];
  const pz = [-3.2, 3.2];
  for (const x of px) {
    for (const z of pz) {
      g.add(b(0.22, 4.2, 0.22, wood2, x, 2.1, z));
      g.add(contact(0.42, 0.42, x, 0, z));
    }
  }
  for (const x of px) g.add(b(0.2, 0.28, 6.8, wood, x, 4.25, 0));
  for (let i = 0; i <= 6; i++) {
    const z = pz[0]! + (i / 6) * 6.4;
    g.add(b(8.6, 0.2, 0.18, wood, 0, 4.4, z));
    for (let k = 0; k < 5; k++) {
      const sx = -3.6 + k * 1.8 + (i % 2) * 0.4;
      const len = 0.5 + r() * 0.5;
      g.add(b(0.16, len, 0.16, P.wisteria, sx, 4.3 - len / 2, z));
      g.add(b(0.2, 0.18, 0.2, shade(hex(P.wisteria), -0.08), sx, 4.3 - len - 0.08, z));
    }
  }
  // Open-air at 4.5; the room's beams hang to 4.32. Scaled whole, as the trees.
  return out(fitUnder(g));
}

/**
 * The acorn cafe kiosk, hollow as the park has it: back wall, sides,
 * shelves, roof, the counter out front and the striped canopy. The owner's
 * colour is the canopy's stripe; the other stripe stays linen.
 *
 * In the park the back wall stands at kioskZ - 0.5 and the canopy reaches
 * kioskZ + 3.4; this centres that depth on the origin, counter to +Z.
 */
function kiosk(stripe: number, env: PieceEnv): PieceOut {
  const g = grp();
  const wood = P.oak;
  const wood2 = P.deepWood;
  const k = -1.45; // kioskZ, moved so the footprint centres on 0
  g.add(b(8, 2.4, 0.3, wood2, 0, 1.2, k - 0.5));
  for (const sx of [-3.85, 3.85]) g.add(b(0.3, 2.4, 2.4, wood2, sx, 1.2, k + 0.7));
  for (let i = 0; i < 2; i++) {
    g.add(b(7.2, 0.1, 0.34, wood, 0, 1.3 + i * 0.55, k - 0.3));
    for (let j = 0; j < 12; j++) {
      g.add(b(0.22, 0.3, 0.22, [P.linen, 0xd9a24a, P.rose, 0x8a6a4a][j % 4]!, -3.3 + j * 0.6, 1.5 + i * 0.55, k - 0.3));
    }
  }
  g.add(b(8.4, 0.28, 2.9, wood, 0, 2.52, k + 0.6));
  g.add(b(8.6, 0.16, 0.3, wood2, 0, 2.72, k + 2.0));

  const cz = k + 1.9;
  g.add(b(7.4, 1.15, 0.6, wood, 0, 0.58, cz));
  g.add(b(7.6, 0.12, 0.8, shade(hex(wood), 0.12), 0, 1.2, cz));
  // Slats on the customer face (the park puts them on the back, out of sight).
  for (let i = 0; i < 9; i++) g.add(b(0.1, 1.0, 0.08, wood2, -3.6 + i * 0.9, 0.5, cz + 0.31));
  // The barista's duckboard, under half a unit as in the park.
  g.add(b(3.2, 0.46, 1.2, wood2, 0, 0.23, k + 1.2));

  for (let i = 0; i < 10; i++) {
    const w = 0.86;
    const c = i % 2 ? stripe : P.linen;
    g.add(b(w, 0.12, 2.0, c, -3.87 + i * w, 2.78, cz + 0.5));
    g.add(b(w * 0.9, 0.26, 0.12, c, -3.87 + i * w, 2.66, cz + 1.46));
  }
  // The park's canopy posts stop at 1.2 and stand on nothing; here they
  // run down to the floor.
  for (const sx of [-3.9, 3.9]) {
    g.add(b(0.14, 1.5, 0.14, wood2, sx, 1.95, cz + 1.4));
    g.add(b(0.14, 1.26, 0.14, wood2, sx, 0.63, cz + 1.4));
  }

  // Machine, cups, pastries and the menu board.
  g.add(b(0.7, 0.6, 0.5, 0xb2b7bd, -2.4, 1.56, cz - 0.05));
  g.add(b(0.24, 0.18, 0.12, 0x8a8f95, -2.4, 1.38, cz + 0.22));
  g.add(b(0.5, 0.1, 0.4, 0x8a8f95, -2.4, 1.3, cz - 0.3));
  for (let i = 0; i < 6; i++) g.add(b(0.16, 0.18, 0.16, P.linen, -1.2 + i * 0.3, 1.35, cz - 0.1));
  g.add(b(1.0, 0.1, 0.5, 0xd9a24a, 1.4, 1.31, cz - 0.05));
  for (let i = 0; i < 4; i++) g.add(b(0.2, 0.14, 0.2, 0xe0b878, 1.0 + i * 0.26, 1.42, cz - 0.05));
  g.add(b(1.4, 0.9, 0.06, 0x3f3a33, 3.0, 1.9, cz - 0.3));
  for (let i = 0; i < 4; i++) g.add(b(1.0, 0.06, 0.03, P.linen, 3.0, 2.2 - i * 0.18, cz - 0.34));

  // The two lanterns under the canopy.
  const shades = [lanternAt(g, -3.4, 2.3, k + 2.2, env), lanternAt(g, 3.4, 2.3, k + 2.2, env)];
  g.add(contact(8.6, 3.2, 0, 0, k + 0.9));
  return out(g, { shades, lamps: [lanternLight(-3.4, 2.3, k + 2.2, 16, 9)] });
}
