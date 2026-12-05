import * as THREE from 'three';
import { LODGE_K, WALL_H } from '../../shared/custom';
import { LODGE_PALETTE as P } from '../../shared/rooms';
import { surface } from '../mats';
import { scatter, type Piece } from '../voxel';
import {
  b,
  booksTex,
  bulb,
  contact,
  cyl,
  darker,
  flat,
  grp,
  hex,
  mute,
  out,
  rugTex,
  shade,
  stoneTex,
  tp,
  viewTex,
  woodTex,
  woolTex,
  type Make,
} from './kit';

/* ------------------------------------------------------------------ *
 * Snowfall Lodge's furniture, as placeable pieces.
 *
 * Ported from lodge.ts, in the metres that file is modelled in, inside a
 * group scaled by the lodge's own factor so every piece arrives at the
 * size it is in the lodge. Upholstery takes the owner's cloth colour;
 * timber takes their wood. Everything else keeps the lodge palette.
 * ------------------------------------------------------------------ */

const warm = (): THREE.Color => {
  const c = new THREE.Color(P.warm);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s, Math.max(0.72, hsl.l));
};

/** The slab top every lodge desk and table shares: top, lip and shadow line. */
function slabTop(g: THREE.Group, w: number, d: number, h: number, wood: number): void {
  g.add(tp(w, 0.05, d, woodTex(wood), 0, h - 0.025, 0, [Math.max(1, w / 1.4), Math.max(1, d / 1.4)]));
  g.add(b(w + 0.02, 0.012, d + 0.02, shade(hex(wood), 0.07), 0, h - 0.004, 0));
  g.add(b(w - 0.01, 0.022, d - 0.01, darker(wood, 0.8), 0, h - 0.06, 0));
}

/** F02 / F04 / F09: the chair family, seat in the owner's wool. */
function chair(wool: number, opts: { depth: number; height: number; cushion?: number }): THREE.Group {
  const g = grp(LODGE_K);
  const W = 0.48;
  const D = opts.depth;
  const SEAT = 0.45;
  const legT = 0.05;
  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const lx = sx * (W / 2 - legT / 2 - 0.01);
      const lz = sz * (D / 2 - legT / 2 - 0.01);
      g.add(b(legT, SEAT - 0.06, legT, P.wood, lx, (SEAT - 0.06) / 2, lz));
      g.add(contact(legT + 0.04, legT + 0.04, lx, 0, lz));
    }
    g.add(b(0.035, 0.05, D - 0.12, P.wood, sx * (W / 2 - 0.03), SEAT - 0.12, 0));
    g.add(b(0.03, 0.03, D - 0.14, P.wood, sx * (W / 2 - 0.04), 0.14, 0));
  }
  g.add(b(W - 0.06, 0.05, 0.04, P.wood, 0, SEAT - 0.12, D / 2 - 0.04));
  g.add(b(W - 0.06, 0.05, 0.04, P.wood, 0, SEAT - 0.12, -D / 2 + 0.04));
  g.add(b(W, 0.04, D, P.wood2, 0, SEAT - 0.08, 0));
  g.add(tp(W - 0.02, 0.09, D - 0.02, woolTex(wool), 0, SEAT - 0.015, 0));
  if (opts.cushion !== undefined) {
    g.add(tp(W - 0.08, 0.06, D - 0.1, woolTex(opts.cushion), 0, SEAT + 0.055, 0));
    g.add(b(W - 0.1, 0.012, D - 0.12, darker(opts.cushion, 0.82), 0, SEAT + 0.085, 0));
  }
  const backH = opts.height - SEAT;
  for (const sx of [-1, 1] as const) {
    const upright = b(0.055, backH + 0.1, 0.055, P.wood, sx * (W / 2 - 0.04), SEAT + backH / 2 - 0.02, -D / 2 + 0.04);
    upright.rotation.x = 0.07;
    g.add(upright);
  }
  for (let i = 0; i < 3; i++) {
    const sy = SEAT + 0.12 + i * (backH / 3.2);
    const slat = b(W - 0.1, 0.07, 0.035, P.wood2, 0, sy, -D / 2 + 0.04 + (sy - SEAT) * 0.07);
    slat.rotation.x = 0.07;
    g.add(slat);
  }
  return g;
}

/** P12: notebook (open or shut), pen, coaster and, sometimes, a laptop. */
function studyKit(g: THREE.Group, x: number, y: number, z: number, cover: number, o: { open?: boolean; laptop?: boolean } = {}): void {
  if (o.open) {
    for (const lx of [-1, 1] as const) {
      const leaf = b(0.13, 0.012, 0.19, P.paper, x + lx * 0.07, y + 0.012, z);
      leaf.rotation.z = -lx * 0.05;
      g.add(leaf);
    }
    g.add(b(0.014, 0.018, 0.19, cover, x, y + 0.016, z));
    const rules: Piece[] = [];
    for (let r = 0; r < 4; r++) rules.push({ w: 0.1, h: 0.002, d: 0.004, x: x + 0.07, y: y + 0.019, z: z - 0.055 + r * 0.033 });
    scatter(g, P.shadow, rules);
  } else {
    g.add(b(0.16, 0.028, 0.21, cover, x, y + 0.014, z));
    g.add(b(0.145, 0.016, 0.195, P.paper, x, y + 0.018, z));
    g.add(b(0.016, 0.032, 0.215, P.accent, x + 0.055, y + 0.016, z));
  }
  g.add(contact(0.3, 0.24, x, y, z));
  const pen = b(0.012, 0.012, 0.13, P.shadow, x + 0.115, y + 0.008, z + 0.02);
  pen.rotation.y = 0.26;
  g.add(pen);
  g.add(b(0.11, 0.008, 0.11, P.textile2, x - 0.17, y + 0.004, z - 0.02));
  if (o.laptop) {
    g.add(b(0.3, 0.015, 0.22, P.metal, x, y + 0.008, z));
    const lid = b(0.3, 0.2, 0.014, P.metal, x, y + 0.11, z - 0.11);
    lid.rotation.x = -0.22;
    g.add(lid);
    const screen = b(0.27, 0.17, 0.006, mute(hex(P.cool), 0.5, -0.1), x, y + 0.112, z - 0.1);
    screen.rotation.x = -0.22;
    g.add(screen);
  }
}

function mug(g: THREE.Group, x: number, y: number, z: number, enamel: boolean): void {
  const body = enamel ? P.accent : P.paper;
  const rim = enamel ? P.paper : P.textile;
  g.add(cyl(0.042, 0.036, 0.095, 12, body, x, y + 0.048, z));
  g.add(cyl(0.0435, 0.0435, 0.014, 12, rim, x, y + 0.09, z));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.008, 6, 12, Math.PI * 1.25), surface({ color: body }));
  handle.rotation.y = Math.PI / 2;
  handle.rotation.z = -0.4;
  handle.position.set(x + 0.05, y + 0.05, z);
  g.add(handle);
  g.add(contact(0.1, 0.1, x, y, z));
}

/** A desk lamp: base, stem, open hood and a lit bulb. */
function deskLamp(g: THREE.Group, x: number, y: number, z: number, shades: THREE.Mesh[]): void {
  g.add(b(0.1, 0.02, 0.1, P.metal, x, y + 0.01, z));
  g.add(b(0.03, 0.26, 0.03, P.metal, x, y + 0.14, z));
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.1, 10, 1, true), surface({ color: P.metal, side: THREE.DoubleSide }));
  hood.rotation.x = Math.PI;
  hood.position.set(x, y + 0.25, z);
  g.add(hood);
  g.add(bulb(0.035, warm().getHex(), x, y + 0.21, z));
  shades.push(hood);
}

export const LODGE_PIECES: Record<string, Make> = {
  'lodge-longtable': (wood) => {
    // F01: 3.3 x 1.05 x .75, trestle ends and a stretcher, clear knees.
    const g = grp(LODGE_K);
    slabTop(g, 3.3, 1.05, 0.75, wood);
    for (const sx of [-1, 1] as const) {
      const ex = sx * 1.45;
      g.add(b(0.1, 0.66, 0.78, P.wood, ex, 0.33, 0));
      g.add(b(0.16, 0.07, 0.94, P.wood, ex, 0.035, 0));
      g.add(contact(0.22, 1.0, ex, 0, 0));
      g.add(b(0.22, 0.07, 0.86, P.wood, ex, 0.65, 0));
      g.add(b(0.13, 0.26, 0.05, P.metal, ex, 0.5, 0.42));
      g.add(b(0.13, 0.26, 0.05, P.metal, ex, 0.5, -0.42));
    }
    g.add(b(2.64, 0.1, 0.12, P.wood, 0, 0.3, 0));
    for (const sx of [-1, 1] as const) g.add(b(0.07, 0.17, 0.17, P.wood2, sx * 1.35, 0.3, 0));
    return out(g);
  },

  'lodge-chair': (wool) => out(chair(wool, { depth: 0.52, height: 0.9 })),

  'lodge-padchair': (wool) => out(chair(P.textile, { depth: 0.52, height: 0.85, cushion: wool })),

  'lodge-windowdesk': (wood) => {
    // F03: 1.0 x .6 x .75, one leg and a wall bracket in the room; free-
    // standing here, so it has four legs, and its lamp and kit on top.
    const g = grp(LODGE_K);
    const shades: THREE.Mesh[] = [];
    slabTop(g, 1.0, 0.6, 0.75, wood);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.06, 0.7, 0.06, P.wood, sx * 0.44, 0.35, sz * 0.24));
        g.add(contact(0.1, 0.1, sx * 0.44, 0, sz * 0.24));
      }
    }
    g.add(b(0.9, 0.04, 0.06, P.wood, 0, 0.6, -0.26));
    g.add(b(0.34, 0.09, 0.44, darker(wood, 0.9), 0.28, 0.665, -0.02));
    g.add(b(0.16, 0.022, 0.022, P.metal, 0.28, 0.665, 0.21));
    studyKit(g, -0.06, 0.75, 0.04, P.textile, {});
    deskLamp(g, 0.36, 0.75, -0.18, shades);
    return out(g, {
      shades,
      lamps: [{ x: 0.36 * LODGE_K, y: 0.98 * LODGE_K, z: -0.18 * LODGE_K, color: warm().getHex(), intensity: 2.2, distance: 4 }],
    });
  },

  'lodge-carrel': (wool) => {
    // F09: a quiet desk with a felted three-sided divider in the owner's wool.
    const g = grp(LODGE_K);
    const shades: THREE.Mesh[] = [];
    slabTop(g, 1.0, 0.6, 0.75, P.wood2);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.07, 0.7, 0.07, P.wood, sx * 0.42, 0.35, sz * 0.22));
        g.add(contact(0.11, 0.11, sx * 0.42, 0, sz * 0.22));
      }
      g.add(b(0.06, 0.05, 0.5, P.wood, sx * 0.42, 0.2, 0));
    }
    g.add(b(0.9, 0.05, 0.06, P.wood, 0, 0.2, -0.2));
    g.add(tp(1.0, 0.34, 0.05, woolTex(wool), 0, 0.92, -0.26, [2, 1]));
    g.add(b(1.02, 0.03, 0.07, P.wood2, 0, 1.1, -0.26));
    for (const sx of [-1, 1] as const) {
      g.add(tp(0.05, 0.28, 0.34, woolTex(wool), sx * 0.47, 0.89, -0.1));
      g.add(b(0.07, 0.03, 0.36, P.wood2, sx * 0.47, 1.04, -0.1));
    }
    studyKit(g, 0.04, 0.75, 0.02, P.accent, { laptop: true });
    deskLamp(g, -0.36, 0.75, -0.16, shades);
    return out(g, {
      shades,
      lamps: [{ x: -0.36 * LODGE_K, y: 0.98 * LODGE_K, z: -0.16 * LODGE_K, color: warm().getHex(), intensity: 2.2, distance: 4 }],
    });
  },

  'lodge-sofa': (wool) => {
    // F05: 1.9 x .85 x .85, deep wool with a cream throw over one arm.
    const g = grp(LODGE_K);
    const t = woolTex(wool);
    g.add(b(1.9, 0.26, 0.85, P.wood, 0, 0.13, 0));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.12, 0.1, 0.1, P.wood, sx * 0.84, 0.05, sz * 0.34));
      }
      g.add(b(0.16, 0.36, 0.8, P.wood, sx * 0.87, 0.42, 0));
      g.add(tp(0.2, 0.14, 0.82, t, sx * 0.87, 0.64, 0, [1, 2]));
      g.add(tp(0.84, 0.17, 0.74, t, sx * 0.43, 0.34, 0.02, [2, 2]));
      g.add(b(0.8, 0.014, 0.7, darker(wool, 0.85), sx * 0.43, 0.43, 0.02));
    }
    const back = tp(1.78, 0.52, 0.16, t, 0, 0.66, -0.33, [3, 1]);
    back.rotation.x = -0.1;
    g.add(back);
    // The cream throw over the right arm.
    g.add(tp(0.24, 0.05, 0.6, woolTex(P.paper), 0.87, 0.73, 0.02, [1, 2]));
    g.add(tp(0.06, 0.26, 0.5, woolTex(P.paper), 0.99, 0.58, 0.02, [1, 1]));
    g.add(contact(1.96, 0.9, 0, 0, 0));
    return out(g);
  },

  'lodge-armchair': (wool) => {
    // F06: rolled arms and a rolled crown, cranberry by default.
    const g = grp(LODGE_K);
    const t = woolTex(wool);
    g.add(b(0.82, 0.22, 0.82, P.wood, 0, 0.11, 0));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) g.add(b(0.08, 0.1, 0.08, P.wood, sx * 0.33, 0.04, sz * 0.33));
      g.add(tp(0.15, 0.3, 0.76, t, sx * 0.33, 0.38, 0, [1, 2]));
      const roll = cyl(0.085, 0.085, 0.76, 10, wool, sx * 0.33, 0.53, 0);
      roll.rotation.x = Math.PI / 2;
      g.add(roll);
    }
    g.add(tp(0.62, 0.18, 0.7, t, 0, 0.35, 0.02));
    g.add(b(0.58, 0.014, 0.66, darker(wool, 0.82), 0, 0.44, 0.02));
    const back = tp(0.78, 0.5, 0.17, t, 0, 0.68, -0.31);
    back.rotation.x = -0.12;
    g.add(back);
    const crown = cyl(0.09, 0.09, 0.78, 10, wool, 0, 0.92, -0.28);
    crown.rotation.z = Math.PI / 2;
    g.add(crown);
    g.add(contact(0.9, 0.9, 0, 0, 0));
    return out(g);
  },

  'lodge-loungetable': (wood) => {
    // F07: 1.1 x .65 x .48, thick top, soft corners, a slatted shelf under.
    const g = grp(LODGE_K);
    g.add(tp(1.1, 0.09, 0.65, woodTex(wood), 0, 0.435, 0, [2, 1]));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.1, 0.1, 0.1, shade(hex(wood), 0.04), sx * 0.5, 0.435, sz * 0.275));
        g.add(b(0.07, 0.4, 0.07, darker(wood), sx * 0.46, 0.195, sz * 0.24));
        g.add(contact(0.11, 0.11, sx * 0.46, 0, sz * 0.24));
      }
      g.add(b(0.05, 0.05, 0.42, darker(wood), sx * 0.46, 0.14, 0));
    }
    const shelf: Piece[] = [];
    for (let i = 0; i < 5; i++) shelf.push({ w: 0.92, h: 0.025, d: 0.07, x: 0, y: 0.22, z: -0.22 + i * 0.11 });
    scatter(g, P.wood2, shelf);
    return out(g);
  },

  'lodge-counter': (wood) => {
    // F10: 2.1 x .7 x .92, honed stone top on timber cupboards, served
    // from the back; its kettle and mugs are the separate kettle piece.
    const g = grp(LODGE_K);
    g.add(tp(2.1, 0.74, 0.68, woodTex(wood), 0, 0.4, 0, [3, 1]));
    g.add(b(2.14, 0.08, 0.04, P.shadow, 0, 0.035, 0.33));
    g.add(tp(2.18, 0.08, 0.74, stoneTex(P.panel), 0, 0.88, 0, [4, 2]));
    g.add(b(2.2, 0.02, 0.76, shade(hex(P.panel), 0.06), 0, 0.925, 0));
    g.add(tp(2.18, 0.16, 0.06, stoneTex(P.panel), 0, 1.0, -0.35, [4, 1]));
    for (let i = 0; i < 3; i++) {
      const dx = -0.68 + i * 0.68;
      g.add(b(0.62, 0.62, 0.03, shade(hex(wood), 0.05), dx, 0.42, 0.355));
      g.add(b(0.54, 0.54, 0.02, darker(wood, 0.92), dx, 0.42, 0.368));
      g.add(b(0.16, 0.03, 0.04, P.metal, dx, 0.42, 0.385));
    }
    g.add(contact(2.2, 0.76, 0, 0, 0));
    return out(g);
  },

  'lodge-rug': (wool) => {
    // F12: 2.5 x 1.8, a geometric wool rug with a cream fringe at each end.
    const g = grp(LODGE_K);
    g.add(flat(2.5, 1.8, rugTex(wool, P.paper), 0.008));
    const fringe: Piece[] = [];
    for (let i = 0; i < 26; i++) {
      const fx = -1.2 + i * 0.096;
      fringe.push({ w: 0.04, h: 0.012, d: 0.09, x: fx, y: 0.008, z: -0.94 });
      fringe.push({ w: 0.04, h: 0.012, d: 0.09, x: fx, y: 0.008, z: 0.94 });
    }
    scatter(g, P.paper, fringe);
    return out(g);
  },

  'lodge-fireplace': () => {
    // ARCH-02 / A02: the slate chimney breast, mantel, grate, logs, a fire
    // that flickers at twelve frames a second, and its guard. Freestanding
    // here: it stands with its back to whichever wall it is put against.
    const g = grp(LODGE_K);
    const slate = stoneTex(P.panel);
    const W = 2.4;
    const D = 0.55;
    // The lodge's breast runs 3.0 m to its own ceiling. Here it runs to
    // this room's ceiling instead, so it never stops short in mid-air.
    const H = WALL_H / LODGE_K;
    const half = W / 2;
    const BZ = -D / 2;
    const pierW = half - 1.34 / 2;
    for (const sx of [-1, 1] as const) {
      g.add(tp(pierW, 0.26 + 0.95, D, slate, sx * (1.34 / 2 + pierW / 2), (0.26 + 0.95) / 2, 0, [1, 2]));
    }
    g.add(tp(1.34, 0.26, D, slate, 0, 0.13, 0));
    g.add(tp(W, H - 1.21, D, slate, 0, (1.21 + H) / 2, 0, [2, 2]));
    // Hearth apron, mantel and its iron lip, and the corbels.
    g.add(tp(W + 0.4, 0.06, D * 2, slate, 0, 0.03, D * 0.6, [2, 1]));
    g.add(b(1.64, 0.17, D + 0.04, P.wood, 0, 1.295, 0));
    g.add(b(1.68, 0.03, D + 0.06, P.metal, 0, 1.38, 0));
    g.add(b(W + 0.16, 0.14, D + 0.22, P.wood, 0, 1.52, 0.06));
    for (const sx of [-1, 1] as const) g.add(b(0.12, 0.26, 0.2, P.wood, sx * (half - 0.14), 1.32, D / 2 + 0.02));
    // The firebox.
    g.add(b(1.34, 0.95, 0.05, P.shadow, 0, 0.26 + 0.475, BZ + 0.03));
    for (const sx of [-1, 1] as const) g.add(b(0.05, 0.95, D, P.shadow, sx * 0.67, 0.26 + 0.475, 0));
    g.add(b(1.34, 0.04, D, P.shadow, 0, 1.19, 0));
    const grate: Piece[] = [];
    for (let i = 0; i < 7; i++) grate.push({ w: 0.04, h: 0.04, d: 0.42, x: -0.36 + i * 0.12, y: 0.34, z: 0 });
    scatter(g, P.shadow, grate);
    for (let i = 0; i < 3; i++) {
      const lx = -0.22 + i * 0.22;
      const ly = 0.43 + (i === 1 ? 0.12 : 0);
      const log = cyl(0.075, 0.075, 0.6, 8, P.wood, lx, ly, i === 1 ? -0.04 : 0.04);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i - 1) * 0.18;
      g.add(log);
    }
    const flameMat = new THREE.MeshBasicMaterial({ color: warm() });
    const tipMat = new THREE.MeshBasicMaterial({ color: P.paper, transparent: true, opacity: 0.85 });
    const flames: { core: THREE.Mesh; tip: THREE.Mesh }[] = [];
    for (let i = 0; i < 7; i++) {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.11), flameMat);
      core.position.set(-0.3 + i * 0.1, 0.52, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), tipMat);
      tip.position.set(core.position.x, 0.68, 0);
      g.add(core, tip);
      flames.push({ core, tip });
    }
    // The guard: a fine mesh of uprights and rails on two iron feet.
    const GZ = D / 2 + 0.12;
    const mesh: Piece[] = [];
    for (let i = 0; i <= 14; i++) mesh.push({ w: 0.016, h: 0.74, d: 0.016, x: -0.6 + i * (1.2 / 14), y: 0.64, z: GZ });
    for (let i = 0; i <= 7; i++) mesh.push({ w: 1.22, h: 0.014, d: 0.014, x: 0, y: 0.29 + i * (0.72 / 7), z: GZ });
    scatter(g, P.shadow, mesh);
    g.add(b(1.3, 0.05, 0.05, P.metal, 0, 1.03, GZ));
    for (const sx of [-1, 1] as const) {
      g.add(b(0.05, 0.78, 0.05, P.metal, sx * 0.63, 0.65, GZ));
      g.add(b(0.05, 0.04, 0.2, P.metal, sx * 0.63, 0.28, GZ + 0.06));
    }
    let last = 0;
    return out(g, {
      lamps: [{ x: 0, y: 0.76 * LODGE_K, z: 0.45 * LODGE_K, color: warm().getHex(), intensity: 3.4, distance: 8 }],
      tick: (t) => {
        if (t - last < 1 / 12) return;
        last = t;
        for (const f of flames) {
          const s = 0.85 + Math.random() * 0.25;
          f.core.scale.set(0.8 + Math.random() * 0.5, s, 0.8 + Math.random() * 0.4);
          f.core.position.y = 0.5 + s * 0.05;
          f.tip.scale.set(0.7 + Math.random() * 0.6, 0.7 + Math.random() * 0.7, 0.8);
          f.tip.position.y = f.core.position.y + 0.14 * s;
        }
      },
    });
  },

  'lodge-logs': () => {
    // P01: twelve split logs in an iron basket.
    const g = grp(LODGE_K);
    const ribs: Piece[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ribs.push({ w: 0.03, h: 0.44, d: 0.03, x: Math.cos(a) * 0.3, y: 0.22, z: Math.sin(a) * 0.3 });
    }
    scatter(g, P.shadow, ribs);
    for (const ry of [0.42, 0.3]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.016, 6, 18), surface({ color: P.shadow }));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = ry;
      g.add(hoop);
    }
    g.add(b(0.62, 0.025, 0.62, P.metal, 0, 0.012, 0));
    g.add(contact(0.7, 0.7, 0, 0, 0));
    const stack: [number, number, number, number][] = [
      [-0.16, 0.12, -0.1, 0.1], [0.02, 0.12, -0.12, -0.2], [0.17, 0.13, -0.02, 0.35],
      [-0.12, 0.12, 0.12, -0.1], [0.08, 0.13, 0.15, 0.22], [-0.02, 0.26, -0.02, 0.5],
      [0.14, 0.27, 0.12, -0.4], [-0.15, 0.27, 0.08, 0.15], [0.0, 0.4, 0.05, -0.15],
      [0.16, 0.4, -0.1, 0.6], [-0.14, 0.41, -0.06, -0.5], [0.02, 0.52, 0.06, 0.2],
    ];
    for (const [ox, oy, oz, rot] of stack) {
      const log = cyl(0.058, 0.058, 0.42, 7, P.wood, ox, oy, oz);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      g.add(log);
      for (const sx of [-1, 1] as const) {
        const end = cyl(0.056, 0.056, 0.018, 7, P.wood2, ox + sx * 0.21 * Math.cos(rot), oy, oz - sx * 0.21 * Math.sin(rot));
        end.rotation.z = Math.PI / 2;
        end.rotation.y = rot;
        g.add(end);
      }
    }
    return out(g);
  },

  'lodge-cushion': (wool) => {
    // A knitted floor cushion, laid flat on the rug.
    const g = grp(LODGE_K);
    g.add(tp(0.46, 0.13, 0.46, woolTex(wool), 0, 0.065, 0));
    g.add(b(0.42, 0.012, 0.42, darker(wool, 0.85), 0, 0.132, 0));
    g.add(b(0.08, 0.02, 0.08, darker(wool, 0.75), 0, 0.14, 0));
    g.add(contact(0.5, 0.5, 0, 0, 0));
    return out(g);
  },

  'lodge-alcove': (wool) => {
    // ARCH-07 / F08: an alcove seat between two timber cheeks under a
    // header, button-backed, with a lap desk and a book shelf over it.
    const g = grp(LODGE_K);
    const t = woolTex(wool);
    const HEAD = 2.2;
    for (const sx of [-1, 1] as const) {
      g.add(tp(0.16, HEAD, 0.9, woodTex(P.wood2), sx * 0.5, HEAD / 2, -0.05, [1, 3]));
    }
    g.add(b(1.16, 0.2, 0.9, P.wood, 0, HEAD + 0.1, -0.05));
    g.add(tp(0.84, 1.5, 0.1, t, 0, 0.95, -0.45, [2, 3]));
    const buttons: Piece[] = [];
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) buttons.push({ w: 0.05, h: 0.05, d: 0.03, x: -0.25 + k * 0.25, y: 0.6 + i * 0.4, z: -0.39 });
    }
    scatter(g, darker(wool, 0.82), buttons);
    g.add(b(0.62, 0.34, 0.6, P.wood, 0, 0.17, -0.1));
    g.add(b(0.7, 0.05, 0.66, P.wood2, 0, 0.365, -0.1));
    g.add(tp(0.66, 0.12, 0.62, t, 0, 0.45, -0.1));
    // The shelf over the seat, with books on it.
    g.add(b(0.8, 0.04, 0.3, P.wood2, 0, 1.56, -0.32));
    const books = tp(0.5, 0.22, 0.2, booksTex(), -0.1, 1.69, -0.32);
    g.add(books);
    g.add(contact(1.2, 1.0, 0, 0, -0.05));
    return out(g);
  },

  'lodge-bookcase': (wood) => {
    // The low two-shelf bookcase from the lodge's walls, 1.8 long.
    const g = grp(LODGE_K);
    const len = 1.8;
    const t = woodTex(wood);
    g.add(tp(len, 0.05, 0.34, t, 0, 0.82, 0, [2, 1]));
    g.add(tp(len, 0.05, 0.34, t, 0, 0.44, 0, [2, 1]));
    g.add(b(len + 0.04, 0.05, 0.36, wood, 0, 0.02, 0));
    for (const sx of [-1, 1] as const) g.add(b(0.05, 0.84, 0.34, wood, sx * (len / 2 + 0.02), 0.42, 0));
    g.add(b(len, 0.84, 0.03, darker(wood), 0, 0.42, -0.16));
    for (const sy of [0.63, 0.25]) g.add(tp(len - 0.1, 0.3, 0.22, booksTex(), 0, sy, 0.02, [3, 1]));
    g.add(contact(len + 0.1, 0.4, 0, 0, 0));
    return out(g);
  },

  'lodge-lantern': () => {
    // A tin lantern with a lit candle behind its glass.
    const g = grp(LODGE_K);
    g.add(b(0.17, 0.03, 0.17, P.metal, 0, 0.015, 0));
    g.add(contact(0.2, 0.2, 0, 0, 0));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) g.add(b(0.016, 0.24, 0.016, P.metal, sx * 0.065, 0.15, sz * 0.065));
    }
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.22, 0.12),
      new THREE.MeshBasicMaterial({ color: warm(), transparent: true, opacity: 0.72, depthWrite: false })
    );
    glass.position.y = 0.15;
    g.add(glass);
    g.add(b(0.05, 0.1, 0.05, P.warm, 0, 0.1, 0));
    g.add(b(0.2, 0.035, 0.2, P.metal, 0, 0.28, 0));
    g.add(b(0.14, 0.03, 0.14, P.metal, 0, 0.31, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), surface({ color: P.metal }));
    ring.position.y = 0.35;
    g.add(ring);
    return out(g, {
      shades: [glass],
      lamps: [{ x: 0, y: 0.16 * LODGE_K, z: 0, color: warm().getHex(), intensity: 0.9, distance: 3.4 }],
    });
  },

  'lodge-kit': () => {
    const g = grp(LODGE_K);
    studyKit(g, 0, 0, 0, P.textile, { open: true });
    return out(g);
  },

  'lodge-books': () => {
    // An open book on a short stack of three.
    const g = grp(LODGE_K);
    for (let i = 0; i < 3; i++) {
      g.add(b(0.19 - i * 0.012, 0.032, 0.25 - i * 0.012, [P.textile, P.accent, P.wood][i]!, 0, 0.016 + i * 0.033, 0));
    }
    g.add(contact(0.24, 0.3, 0, 0, 0));
    studyKit(g, 0, 0.1, 0, P.paper, { open: true });
    return out(g);
  },

  'lodge-mug': () => {
    const g = grp(LODGE_K);
    mug(g, 0, 0, 0, false);
    mug(g, 0.13, 0, 0.04, true);
    return out(g);
  },

  'lodge-kettle': () => {
    // The cocoa station: a cream kettle, a row of mugs, a stack, a tin
    // and a jar.
    const g = grp(LODGE_K);
    g.add(cyl(0.1, 0.115, 0.17, 14, P.paper, -0.42, 0.085, 0));
    g.add(contact(0.24, 0.24, -0.42, 0, 0));
    g.add(cyl(0.058, 0.1, 0.05, 14, P.paper, -0.42, 0.195, 0));
    g.add(b(0.075, 0.03, 0.075, P.shadow, -0.42, 0.232, 0));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.013, 6, 14, Math.PI), surface({ color: P.shadow }));
    handle.rotation.y = Math.PI / 2;
    handle.position.set(-0.42, 0.235, 0);
    g.add(handle);
    const spout = b(0.05, 0.05, 0.16, P.paper, -0.42, 0.13, 0.14);
    spout.rotation.x = -0.5;
    g.add(spout);
    for (let i = 0; i < 3; i++) mug(g, -0.12 + i * 0.13, 0, -0.06, i === 2);
    g.add(cyl(0.055, 0.055, 0.15, 12, P.accent, 0.36, 0.075, 0.04));
    g.add(b(0.115, 0.018, 0.115, P.metal, 0.36, 0.158, 0.04));
    g.add(contact(0.12, 0.12, 0.36, 0, 0.04));
    g.add(cyl(0.048, 0.048, 0.13, 12, P.wood2, 0.5, 0.065, -0.08));
    g.add(b(0.1, 0.016, 0.1, P.wood, 0.5, 0.138, -0.08));
    g.add(contact(0.1, 0.1, 0.5, 0, -0.08));
    return out(g);
  },

  'lodge-print': () => {
    // A framed mountain print, hung on a wall.
    const g = grp(LODGE_K);
    const w = 0.86;
    const h = 0.62;
    const y = 1.95;
    g.add(b(w + 0.09, h + 0.09, 0.05, P.wood, 0, y, 0.025));
    const art = tp(w, h, 0.02, viewTex([0xd4e8f9, 0xb7c8d8, 0x8aa8c4], 0xe5ded1), 0, y, 0.055);
    g.add(art);
    g.add(b(w, 0.012, 0.03, shade(hex(P.wood), 0.08), 0, y + h / 2, 0.06));
    return out(g);
  },

  'lodge-snowflake': () => {
    // The carved timber snowflake that hangs over the lodge's mantel.
    const g = grp(LODGE_K);
    const y = 2.1;
    const arms: Piece[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      arms.push({ w: 0.56, h: 0.07, d: 0.045, x: 0, y, z: 0.03, rz: a });
      for (const s2 of [-1, 1] as const) {
        arms.push({ w: 0.17, h: 0.05, d: 0.04, x: Math.cos(a) * 0.18 * s2, y: y + Math.sin(a) * 0.18 * s2, z: 0.03, rz: a + s2 * 0.9 });
      }
    }
    scatter(g, P.wood2, arms);
    const hub = cyl(0.09, 0.09, 0.05, 12, P.wood, 0, y, 0.045);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
    return out(g);
  },
};
