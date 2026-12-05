import * as THREE from 'three';
import { matte, surface } from '../mats';
import { b, canvasTex, hex, m, mute, shade } from '../voxel';

/* ------------------------------------------------------------------ *
 * The kit every placeable piece is built from.
 *
 * A piece is a factory: given the colour its owner picked, it returns a
 * group built facing +Z with its origin on the floor at its centre, in
 * game units. Nothing in a factory knows where it will stand, which is
 * what lets each piece be built, and photographed, on its own.
 *
 * The pieces are ports of the furniture in the five authored rooms. They
 * are copies, not imports: those rooms are signed off, and nothing here
 * may change how any of them builds.
 * ------------------------------------------------------------------ */

export type Lamp = { x: number; y: number; z: number; color: number; intensity: number; distance: number };

export type PieceOut = {
  group: THREE.Group;
  /** Point lights the piece would like, in its own axes. Budgeted by the room. */
  lamps?: Lamp[];
  /** Shades that fade when the camera is close enough to be blinded. */
  shades?: THREE.Mesh[];
  /** Anything that animates itself. */
  tick?: (t: number) => void;
};

/** What a piece may know about the room it stands in. */
export type PieceEnv = {
  /** The sky through the room's windows, top to bottom. */
  sky: number[];
  /** Night: lanterns and windows read dark outside. */
  night: boolean;
};

export const DEFAULT_ENV: PieceEnv = { sky: [0xffb46b, 0xff9a8a, 0x6a5a8a], night: false };

/**
 * The owner's colour for the tinted part of a piece, and the room around
 * it. Fixed pieces ignore the colour.
 */
export type Make = (tint: number, env: PieceEnv) => PieceOut;

export { b, hex, m, mute, shade };

/** A new group, optionally scaled: metre-modelled rooms scale into game units. */
export function grp(k = 1): THREE.Group {
  const g = new THREE.Group();
  if (k !== 1) g.scale.setScalar(k);
  return g;
}

/** Wraps a group as a piece with nothing else. */
export const out = (group: THREE.Group, extra: Omit<PieceOut, 'group'> = {}): PieceOut => ({
  group,
  ...extra,
});

export function cyl(
  rt: number,
  rb: number,
  h: number,
  seg: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m(color));
  mesh.position.set(x, y, z);
  return mesh;
}

export function ball(
  r: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  detail = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), m(color));
  mesh.position.set(x, y, z);
  return mesh;
}

/** A glowing bulb: unlit, so it reads as a light source in any preset. */
export function bulb(r: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 10, 8),
    new THREE.MeshBasicMaterial({ color, toneMapped: false })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * A soft dark patch under a prop: its contact shadow on the surface below.
 * The game renders without shadow maps, so this is what stops a cup or a
 * chair leg floating. Translucent, so it darkens whatever it lies on.
 */
let contactMat: THREE.Material | null = null;
const contactGeo = new THREE.PlaneGeometry(1, 1);
export function contact(w: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  contactMat ??= new THREE.MeshBasicMaterial({
    color: 0x140c12,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const mesh = new THREE.Mesh(contactGeo, contactMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(w, d, 1);
  mesh.position.set(x, y + 0.004, z);
  return mesh;
}

/**
 * The darker partner of a colour, for legs, frames and undersides.
 * Proportional, so a walnut darkens to a deeper walnut, not to black.
 */
export function darker(c: number | string, k = 0.74): string {
  const col = new THREE.Color(c);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  col.setHSL(hsl.h, hsl.s, hsl.l * k);
  return `#${col.getHexString()}`;
}

/**
 * A textured box. The material stays white: every texture here is drawn in
 * its colour already, and three multiplies map by colour, so passing the
 * colour again would square it and dark surfaces would go black.
 */
export function tp(
  w: number,
  h: number,
  d: number,
  tex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  repeat: [number, number] = [1, 1]
): THREE.Mesh {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(repeat[0], repeat[1]);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surface({ map: t, color: 0xffffff }));
  mesh.position.set(x, y, z);
  return mesh;
}

/** A flat textured plane on the floor, for rugs and mats. */
export function flat(w: number, d: number, tex: THREE.Texture, y = 0.012): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    matte({
      map: tex,
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

/** A deterministic stream, so a piece looks the same every time it is built. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ textures ------------------------------ */

const cache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Planks with grain, in one wood colour. */
export function woodTex(color: number): THREE.Texture {
  return cached(`wood:${color}`, () =>
    canvasTex(32, (ctx, s) => {
      const base = hex(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      const r = rng(color);
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        ctx.fillStyle = shade(base, (r() - 0.5) * 0.06);
        ctx.fillRect(0, y, s, 8);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = shade(base, -0.05 - r() * 0.04);
          ctx.fillRect(Math.floor(r() * s), y + 2 + Math.floor(r() * 4), 4 + Math.floor(r() * 8), 1);
        }
        ctx.fillStyle = shade(base, -0.12);
        ctx.fillRect(0, y + 7, s, 1);
        ctx.fillRect(Math.floor(r() * s), y, 1, 7);
      }
    })
  );
}

/** A tight wool weave, for upholstery. */
export function woolTex(color: number): THREE.Texture {
  return cached(`wool:${color}`, () =>
    canvasTex(16, (ctx, s) => {
      const base = hex(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        for (let x = (y / 2) % 2; x < s; x += 2) {
          ctx.fillStyle = shade(base, -0.04);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = shade(base, 0.03);
      for (let x = 0; x < s; x += 4) ctx.fillRect(x, 0, 1, s);
    })
  );
}

/** Woven rattan or wicker. */
export function rattanTex(color: number): THREE.Texture {
  return cached(`rattan:${color}`, () =>
    canvasTex(16, (ctx, s) => {
      const base = hex(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        for (let x = 0; x < s; x += 4) {
          const odd = ((x + y) / 4) % 2 === 1;
          ctx.fillStyle = shade(base, odd ? 0.06 : -0.06);
          ctx.fillRect(x, y, odd ? 4 : 1, odd ? 1 : 4);
        }
      }
    })
  );
}

/** Book spines in muted colours, for any shelf. */
export function booksTex(): THREE.Texture {
  return cached('books', () =>
    canvasTex(64, (ctx, s) => {
      ctx.fillStyle = '#2a1f2d';
      ctx.fillRect(0, 0, s, s);
      const cols = ['#a65e49', '#3f6069', '#6d7f4a', '#c9a35a', '#7a4a5a', '#d8c79a', '#4a5a7a', '#8a5a3b'];
      const r = rng(7);
      let x = 0;
      while (x < s) {
        const w = 3 + Math.floor(r() * 4);
        const h = Math.floor(s * (0.72 + r() * 0.28));
        const c = cols[Math.floor(r() * cols.length)]!;
        ctx.fillStyle = c;
        ctx.fillRect(x, s - h, w - 1, h);
        ctx.fillStyle = shade(c, 0.12);
        ctx.fillRect(x, s - h + 4, w - 1, 2);
        x += w;
      }
    })
  );
}

/** Stone or plaster with soft mottling. */
export function stoneTex(color: number): THREE.Texture {
  return cached(`stone:${color}`, () =>
    canvasTex(32, (ctx, s) => {
      const base = hex(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      const r = rng(color + 11);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = shade(base, (r() - 0.5) * 0.08);
        ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 2, 2);
      }
    })
  );
}

/** A geometric wool rug: a border, a field and a diamond row. */
export function rugTex(color: number, edge: number): THREE.Texture {
  return cached(`rug:${color}:${edge}`, () => {
    const t = canvasTex(64, (ctx, s) => {
      const base = hex(color);
      const e = hex(edge);
      ctx.fillStyle = e;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = base;
      ctx.fillRect(4, 4, s - 8, s - 8);
      ctx.fillStyle = e;
      ctx.fillRect(8, 8, s - 16, 2);
      ctx.fillRect(8, s - 10, s - 16, 2);
      ctx.fillRect(8, 8, 2, s - 16);
      ctx.fillRect(s - 10, 8, 2, s - 16);
      for (let i = 0; i < 4; i++) {
        const cx = 16 + i * 11;
        for (let d = 0; d < 5; d++) {
          ctx.fillRect(cx - d, s / 2 - 5 + d, 1 + d * 2, 1);
          ctx.fillRect(cx - d, s / 2 + 5 - d, 1 + d * 2, 1);
        }
      }
      ctx.fillStyle = shade(base, -0.05);
      for (let y = 12; y < s - 12; y += 3) ctx.fillRect(12, y, s - 24, 1);
    });
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
}

/** Woven coir, for mats. */
export function coirTex(): THREE.Texture {
  return cached('coir', () =>
    canvasTex(16, (ctx, s) => {
      ctx.fillStyle = '#b58e63';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        ctx.fillStyle = y % 4 ? '#a07a52' : '#c49d70';
        ctx.fillRect(0, y, s, 1);
      }
    })
  );
}

/** A tiny landscape seen through a window, for picture frames and windows. */
export function viewTex(sky: number[], ground: number): THREE.Texture {
  return cached(`view:${sky.join(',')}:${ground}`, () =>
    canvasTex(32, (ctx, s) => {
      const top = sky[0] ?? 0xffe6a8;
      const mid = sky[1] ?? top;
      const low = sky[2] ?? mid;
      ctx.fillStyle = hex(low);
      ctx.fillRect(0, 0, s, s * 0.35);
      ctx.fillStyle = hex(mid);
      ctx.fillRect(0, s * 0.35, s, s * 0.3);
      ctx.fillStyle = hex(top);
      ctx.fillRect(0, s * 0.55, s, s * 0.12);
      ctx.fillStyle = hex(ground);
      for (let x = 0; x < s; x++) {
        const h = 6 + Math.round(Math.sin(x * 0.4) * 2 + Math.sin(x * 0.13) * 3);
        ctx.fillRect(x, s - h, 1, h);
      }
    })
  );
}

/* ------------------------------- shared bits -------------------------- */

/** Faceted low-poly leaves in a pot: the library's corner plant. */
export function leafyPlant(scale: number, pot = 0xb5684a, seed = 3): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  const r = rng(seed);
  g.add(cyl(0.34, 0.26, 0.46, 7, pot, 0, 0.23, 0));
  g.add(b(0.78, 0.1, 0.78, shade(hex(pot), -0.12), 0, 0.47, 0));
  const greens = [0x4f8a4a, 0x5f9a52, 0x3f7a42];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r();
    const rad = 0.18 + r() * 0.22;
    const leaf = ball(0.22 + r() * 0.14, greens[i % 3]!, Math.cos(a) * rad, 0.62 + r() * 0.55, Math.sin(a) * rad);
    leaf.rotation.set(r(), r(), r());
    g.add(leaf);
  }
  return g;
}

/** A stack of closed books, for any table. */
export function bookStack(n: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const cols = [0xa65e49, 0x3f6069, 0x6d7f4a, 0xc9a35a, 0x7a4a5a];
  let y = 0;
  for (let i = 0; i < n; i++) {
    const h = 0.05 + r() * 0.03;
    const bk = b(0.42 + r() * 0.1, h, 0.3 + r() * 0.06, cols[Math.floor(r() * cols.length)]!, (r() - 0.5) * 0.04, y + h / 2, 0);
    bk.rotation.y = (r() - 0.5) * 0.3;
    g.add(bk);
    g.add(b(0.4, h * 0.7, 0.01, 0xf7ecd2, 0, y + h / 2, 0.16));
    y += h;
  }
  return g;
}
