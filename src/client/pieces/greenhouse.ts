import * as THREE from 'three';
import { GH_K } from '../../shared/custom';
import { GREENHOUSE_PALETTE as P } from '../../shared/rooms';
import { surface } from '../mats';
import { scatter, type Piece } from '../voxel';
import {
  b,
  coirTex,
  contact,
  cyl,
  darker,
  grp,
  hex,
  m,
  mute,
  out,
  rattanTex,
  rng,
  shade,
  stoneTex,
  tp,
  woodTex,
  woolTex,
  type Make,
} from './kit';

/* ------------------------------------------------------------------ *
 * Fern & Bloom Greenhouse's furniture and planting, as placeable pieces.
 *
 * Ported from greenhouse.ts, whose factories already build one asset each
 * facing +Z in metres. Here they are rebuilt with the owner's colour on
 * the part the spec makes the main material -- the pale timber, the sage
 * frame, the cushion -- and scaled by the greenhouse's own factor.
 * ------------------------------------------------------------------ */

const SOIL = 0x59473b;
const FERN_TIP = 0x8bb778;
const DAISY_EYE = 0xd8ae53;
const PEBBLE = 0x88998b;

/** F02 Shared chair: curved sage frame (the owner's paint), woven seat. */
function sharedChair(frame: number): THREE.Group {
  const g = grp(GH_K);
  const SEAT = 0.45;
  const sage = woodTex(frame);
  g.add(tp(0.44, 0.045, 0.46, rattanTex(P.textile), 0, SEAT - 0.022, 0, [3, 3]));
  for (const sz of [-1, 1]) g.add(tp(0.46, 0.04, 0.04, sage, 0, SEAT - 0.05, sz * 0.23, [3, 1]));
  for (const sx of [-1, 1]) g.add(tp(0.04, 0.04, 0.46, sage, sx * 0.22, SEAT - 0.05, 0, [1, 3]));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = tp(0.038, SEAT - 0.06, 0.038, sage, sx * 0.2, (SEAT - 0.06) / 2 + 0.01, sz * 0.21, [1, 3]);
      leg.rotation.z = -sx * 0.045;
      leg.rotation.x = sz * 0.035;
      g.add(leg);
      g.add(b(0.044, 0.018, 0.044, P.metal, sx * 0.21, 0.009, sz * 0.215));
      g.add(contact(0.07, 0.07, sx * 0.21, 0, sz * 0.215));
    }
    const post = tp(0.04, 0.42, 0.04, sage, sx * 0.21, SEAT + 0.19, -0.24, [1, 3]);
    post.rotation.x = 0.1;
    g.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const slat = tp(0.42, 0.055, 0.022, sage, 0, SEAT + 0.1 + i * 0.13, -0.245 - i * 0.014, [3, 1]);
    slat.rotation.x = 0.1 + i * 0.02;
    g.add(slat);
  }
  return g;
}

/** P09: notebook, pen and, sometimes, a laptop. */
function studyKit(laptop: boolean): THREE.Group {
  const kit = grp(GH_K);
  kit.add(b(0.21, 0.016, 0.28, mute(hex(P.wood), 0.7, 0.06), 0, 0.008, 0));
  kit.add(b(0.195, 0.014, 0.265, P.paper, 0, 0.022, 0.004));
  kit.add(b(0.02, 0.006, 0.1, P.leaf, 0.06, 0.032, 0.17));
  for (let i = 0; i < 4; i++) kit.add(b(0.12, 0.002, 0.004, mute(hex(P.shadow), 0.3, 0.42), -0.01, 0.033, -0.06 + i * 0.04));
  const pen = b(0.012, 0.012, 0.14, P.metal, 0.13, 0.038, -0.02);
  pen.rotation.y = 0.3;
  kit.add(pen);
  kit.add(contact(0.26, 0.32, 0, 0, 0));
  if (laptop) {
    const l = new THREE.Group();
    l.add(b(0.34, 0.016, 0.24, mute(hex(P.panel), 0.5, -0.1), 0, 0.008, 0));
    l.add(b(0.3, 0.004, 0.19, shade(hex(P.panel), -0.2), 0, 0.018, -0.01));
    const lid = b(0.34, 0.22, 0.014, mute(hex(P.panel), 0.5, -0.1), 0, 0.12, -0.13);
    lid.rotation.x = -0.28;
    l.add(lid);
    const screen = b(0.3, 0.185, 0.004, mute(hex(P.cool), 0.5, -0.02), 0, 0.12, -0.12);
    screen.rotation.x = -0.28;
    l.add(screen);
    l.add(contact(0.38, 0.28, 0, 0, 0));
    l.position.set(-0.3, 0, -0.02);
    l.rotation.y = 0.18;
    kit.add(l);
  }
  return kit;
}

function plantStand(h: number, paint: number): THREE.Group {
  const g = grp(GH_K);
  const metal = mute(hex(paint), 0.8, 0.04);
  g.add(b(0.35, 0.025, 0.35, metal, 0, h - 0.012, 0));
  g.add(b(0.33, 0.012, 0.33, shade(metal, 0.09), 0, h + 0.003, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = b(0.022, h, 0.022, metal, Math.cos(a) * 0.1, h / 2, Math.sin(a) * 0.1);
    leg.rotation.z = -Math.cos(a) * 0.14;
    leg.rotation.x = Math.sin(a) * 0.14;
    g.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.009, 5, 14), m(metal));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = h * 0.32;
  g.add(ring);
  g.add(contact(0.3, 0.3, 0, 0, 0));
  // A potted fern on top, so the stand is never an empty stand.
  const pot = cyl(0.11, 0.085, 0.17, 10, mute(hex(P.wood2), 0.8, -0.02), 0, h + 0.09, 0);
  g.add(pot);
  const mid: Piece[] = [];
  const tip: Piece[] = [];
  fernPieces(0, h + 0.17, 0, 0.28, 7 + Math.round(h * 10), mid, tip);
  scatter(g, P.leaf, mid);
  scatter(g, FERN_TIP, tip);
  return g;
}

function fernPieces(x: number, y: number, z: number, height: number, seed: number, mid: Piece[], tip: Piece[]): void {
  const r = rng(seed);
  const fronds = 16 + Math.floor(r() * 7);
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + r() * 0.3;
    const len = height * (0.86 + r() * 0.42);
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 7;
      const reach = len * 0.6 * t;
      const lift = len * (2.3 * t - 1.9 * t * t);
      (t > 0.72 ? tip : mid).push({
        w: Math.max(0.014, height * 0.2 * (1 - t * 0.62)),
        h: Math.max(0.012, height * 0.07 * (1 - t * 0.45)),
        d: Math.max(0.014, height * 0.12 * (1 - t * 0.5)),
        x: x + Math.cos(a) * reach,
        y: y + lift,
        z: z + Math.sin(a) * reach,
        ry: -a,
        rz: 1.0 - t * 2.4,
      });
    }
  }
  mid.push({ w: height * 0.22, h: height * 0.12, d: height * 0.22, x, y: y + height * 0.05, z });
}

export const GREENHOUSE_PIECES: Record<string, Make> = {
  'gh-sharedtable': (wood) => {
    // F01: 3.3 x 1.0 x 0.75, pale timber, rounded corners, sage feet.
    const g = grp(GH_K);
    const H = 0.75;
    const timber = woodTex(wood);
    g.add(tp(3.3, 0.055, 1.0, timber, 0, H - 0.0275, 0, [5, 2]));
    g.add(b(3.34, 0.012, 1.04, shade(hex(wood), 0.08), 0, H - 0.004, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) g.add(b(0.1, 0.05, 0.1, shade(hex(wood), 0.03), sx * 1.6, H - 0.03, sz * 0.45));
    }
    g.add(b(3.18, 0.07, 0.88, darker(wood, 0.85), 0, H - 0.09, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = sx * 1.52;
        const lz = sz * 0.4;
        g.add(tp(0.075, H - 0.14, 0.075, timber, lx, (H - 0.14) / 2 + 0.02, lz, [1, 3]));
        g.add(b(0.085, 0.025, 0.085, P.metal, lx, 0.012, lz));
        g.add(b(0.07, 0.07, 0.03, P.metal, lx, H - 0.16, lz - sz * 0.04));
        g.add(contact(0.12, 0.12, lx, 0, lz));
      }
    }
    g.add(b(2.9, 0.05, 0.05, darker(wood, 0.88), 0, 0.2, 0));
    return out(g);
  },

  'gh-sharedchair': (paint) => out(sharedChair(paint)),

  'gh-windowdesk': (wood) => {
    // F03: 1.0 x 0.6 x 0.75, pale top, sage legs, notebook and lamp.
    const g = grp(GH_K);
    const H = 0.75;
    const timber = woodTex(wood);
    const sage = woodTex(P.wood);
    g.add(tp(1.0, 0.045, 0.6, timber, 0, H - 0.0225, 0, [2, 1]));
    g.add(b(1.02, 0.01, 0.62, shade(hex(wood), 0.08), 0, H - 0.003, 0));
    g.add(b(0.94, 0.06, 0.52, darker(wood, 0.85), 0, H - 0.075, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(tp(0.05, H - 0.11, 0.05, sage, sx * 0.44, (H - 0.11) / 2 + 0.01, sz * 0.24, [1, 3]));
        g.add(b(0.058, 0.02, 0.058, P.metal, sx * 0.44, 0.01, sz * 0.24));
        g.add(contact(0.09, 0.09, sx * 0.44, 0, sz * 0.24));
      }
    }
    g.add(tp(0.9, 0.16, 0.025, timber, 0, 0.5, -0.25, [4, 1]));
    g.add(tp(0.86, 0.025, 0.4, timber, 0, 0.3, 0.02, [2, 1]));
    // The lamp: a sage stem and a cream shade.
    g.add(b(0.1, 0.02, 0.1, P.metal, -0.36, H + 0.01, -0.18));
    g.add(b(0.022, 0.32, 0.022, P.metal, -0.36, H + 0.17, -0.18));
    const shadeMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.12, 12, 1, true),
      surface({ color: P.paper, side: THREE.DoubleSide, emissive: 0x3a2a10, emissiveIntensity: 0.4, transparent: true })
    );
    shadeMesh.position.set(-0.36, H + 0.36, -0.18);
    g.add(shadeMesh);
    const kit = studyKit(false);
    kit.scale.setScalar(1);
    kit.position.set(0.12, H, 0.04);
    g.add(kit);
    return out(g, {
      shades: [shadeMesh],
      lamps: [{ x: -0.36 * GH_K, y: (H + 0.3) * GH_K, z: -0.18 * GH_K, color: P.warm, intensity: 2.4, distance: 4 }],
    });
  },

  'gh-windowchair': (cloth) => {
    // F04: woven rattan, cushion in the owner's cloth.
    const g = grp(GH_K);
    const SEAT = 0.44;
    const rattan = rattanTex(P.textile);
    g.add(tp(0.46, 0.06, 0.48, rattan, 0, SEAT - 0.05, 0, [4, 4]));
    g.add(tp(0.4, 0.05, 0.42, woolTex(cloth), 0, SEAT - 0.005, 0.01, [2, 2]));
    const cane = mute(hex(P.textile), 0.72, -0.07);
    const back = tp(0.4, 0.34, 0.03, rattan, 0, SEAT + 0.21, -0.222, [4, 4]);
    back.rotation.x = 0.13;
    g.add(back);
    for (const sx of [-1, 1]) {
      const post = b(0.035, 0.42, 0.035, cane, sx * 0.225, SEAT + 0.19, -0.225);
      post.rotation.x = 0.13;
      g.add(post);
    }
    g.add(b(0.46, 0.035, 0.035, cane, 0, SEAT + 0.39, -0.275));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = b(0.036, SEAT - 0.08, 0.036, cane, sx * 0.19, (SEAT - 0.08) / 2 + 0.01, sz * 0.2);
        leg.rotation.z = -sx * 0.05;
        g.add(leg);
        g.add(b(0.042, 0.018, 0.042, P.metal, sx * 0.2, 0.009, sz * 0.2));
        g.add(contact(0.07, 0.07, sx * 0.2, 0, sz * 0.2));
      }
    }
    return out(g);
  },

  'gh-benchdesk': (wood) => {
    // F05: 1.5 x 0.65 x 0.75, slab ends, a footrail and a centre divider.
    const g = grp(GH_K);
    const H = 0.75;
    const timber = woodTex(wood);
    g.add(tp(1.5, 0.05, 0.65, timber, 0, H - 0.025, 0, [3, 1]));
    g.add(b(1.53, 0.01, 0.68, shade(hex(wood), 0.08), 0, H - 0.003, 0));
    g.add(b(1.42, 0.06, 0.56, darker(wood, 0.85), 0, H - 0.08, 0));
    for (const sx of [-1, 1]) {
      g.add(tp(0.05, H - 0.12, 0.6, timber, sx * 0.7, (H - 0.12) / 2 + 0.01, 0, [1, 4]));
      g.add(b(0.07, 0.022, 0.64, P.metal, sx * 0.7, 0.011, 0));
      g.add(contact(0.1, 0.68, sx * 0.7, 0, 0));
    }
    g.add(b(1.3, 0.035, 0.035, P.metal, 0, 0.22, 0.18));
    g.add(tp(0.035, 0.22, 0.56, timber, 0, H + 0.11, 0.02, [1, 1]));
    return out(g);
  },

  'gh-bench': (cloth) => {
    // F06: 1.4 x 0.48, two cushions in the owner's cloth on a cream frame.
    const g = grp(GH_K);
    const SEAT = 0.45;
    const cream = woolTex(P.paper);
    g.add(tp(1.4, 0.07, 0.48, cream, 0, SEAT - 0.06, 0, [6, 2]));
    for (const sx of [-1, 1]) {
      g.add(tp(0.64, 0.055, 0.44, woolTex(cloth), sx * 0.36, SEAT + 0.005, 0, [2, 2]));
      g.add(b(0.6, 0.012, 0.4, darker(cloth, 0.86), sx * 0.36, SEAT - 0.025, 0));
    }
    for (let i = 0; i < 3; i++) {
      const slat = tp(1.4, 0.09, 0.025, cream, 0, SEAT + 0.08 + i * 0.14, -0.22 - i * 0.015, [6, 1]);
      slat.rotation.x = 0.11;
      g.add(slat);
    }
    const rail = b(1.44, 0.045, 0.035, P.metal, 0, SEAT + 0.385, -0.265);
    rail.rotation.x = 0.11;
    g.add(rail);
    for (const sx of [-1, 1]) {
      const post = b(0.045, 0.46, 0.045, P.metal, sx * 0.67, SEAT + 0.2, -0.225);
      post.rotation.x = 0.11;
      g.add(post);
      g.add(b(0.06, 0.022, 0.5, P.metal, sx * 0.63, 0.011, 0));
      g.add(b(0.045, SEAT - 0.1, 0.045, P.metal, sx * 0.63, (SEAT - 0.1) / 2 + 0.015, -0.18));
      g.add(b(0.045, SEAT - 0.1, 0.045, P.metal, sx * 0.63, (SEAT - 0.1) / 2 + 0.015, 0.18));
      g.add(contact(0.1, 0.54, sx * 0.63, 0, 0));
    }
    return out(g);
  },

  'gh-nookchair': (cloth) => {
    // F07: a wicker tub chair, cushion in the owner's cloth, coral pillow.
    const g = grp(GH_K);
    const SEAT = 0.42;
    const BASE = 0.1;
    const wicker = rattanTex(P.textile2);
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * 0.2 + (i / 12) * Math.PI * 1.6;
      // Turned a quarter so the open side of the tub faces +Z, where the
      // sitter looks; in the greenhouse the room turns the whole chair.
      const a2 = a + Math.PI / 2;
      const stave = tp(0.085, 0.52, 0.055, wicker, Math.cos(a2) * 0.33, BASE + 0.26, Math.sin(a2) * 0.33, [2, 4]);
      stave.rotation.y = -a2 + Math.PI / 2;
      stave.rotation.x = -0.05;
      g.add(stave);
    }
    const skirt = cyl(0.34, 0.31, SEAT - BASE, 14, mute(hex(P.textile2), 0.9, -0.04), 0, BASE + (SEAT - BASE) / 2, 0);
    g.add(skirt);
    g.add(tp(0.58, 0.05, 0.58, wicker, 0, SEAT - 0.04, 0, [3, 3]));
    g.add(tp(0.54, 0.075, 0.54, woolTex(cloth), 0, SEAT + 0.02, 0.015, [2, 2]));
    const pillow = b(0.3, 0.17, 0.085, P.accent, 0, SEAT + 0.14, -0.23);
    pillow.rotation.x = -0.2;
    g.add(pillow);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) g.add(b(0.055, BASE, 0.055, P.metal, sx * 0.21, BASE / 2, sz * 0.21));
    }
    g.add(contact(0.72, 0.72, 0, 0, 0));
    return out(g);
  },

  'gh-sidetable': (paint) => {
    // F08: a round cream top on a slim stem.
    const g = grp(GH_K);
    const H = 0.5;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.04, 20),
      surface({ color: P.paper, roughness: 0.3, metalness: 0.02 })
    );
    top.position.y = H;
    g.add(top);
    g.add(cyl(0.035, 0.045, H - 0.06, 10, paint, 0, (H - 0.06) / 2 + 0.03, 0));
    g.add(cyl(0.17, 0.19, 0.03, 14, paint, 0, 0.015, 0));
    g.add(contact(0.4, 0.4, 0, 0, 0));
    return out(g);
  },

  'gh-potting': (wood) => {
    // F09: 1.8 x 0.65 x 0.9, galvanised tray, drawers, slatted shelf, rail.
    const g = grp(GH_K);
    const H = 0.9;
    const timber = woodTex(wood);
    const galv = mute(hex(P.metal), 0.3, 0.38);
    g.add(tp(1.8, 0.055, 0.65, timber, 0, H - 0.028, 0, [4, 1]));
    g.add(b(0.8, 0.04, 0.5, mute(hex(P.metal), 0.35, 0.3), -0.44, H - 0.012, 0));
    for (const sx of [-1, 1]) g.add(b(0.03, 0.055, 0.52, galv, -0.44 + sx * 0.41, H + 0.012, 0));
    for (const sz of [-1, 1]) g.add(b(0.84, 0.055, 0.03, galv, -0.44, H + 0.012, sz * 0.26));
    g.add(tp(0.56, 0.6, 0.6, timber, 0.5, H - 0.36, 0.01, [2, 2]));
    for (let i = 0; i < 3; i++) {
      g.add(tp(0.5, 0.17, 0.02, timber, 0.5, H - 0.17 - i * 0.2, 0.32, [2, 1]));
      g.add(b(0.16, 0.025, 0.035, P.metal, 0.5, H - 0.17 - i * 0.2, 0.335));
    }
    for (let i = 0; i < 4; i++) g.add(tp(0.82, 0.02, 0.1, timber, -0.44, 0.26, -0.21 + i * 0.14, [2, 1]));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(tp(0.06, H - 0.06, 0.06, timber, sx * 0.85, (H - 0.06) / 2, sz * 0.27, [1, 4]));
        g.add(contact(0.1, 0.1, sx * 0.85, 0, sz * 0.27));
      }
      g.add(tp(0.05, 0.56, 0.05, timber, sx * 0.85, H + 0.26, -0.3, [1, 3]));
    }
    g.add(tp(1.76, 0.05, 0.04, timber, 0, H + 0.52, -0.3, [6, 1]));
    for (let i = 0; i < 5; i++) g.add(b(0.022, 0.022, 0.08, P.metal, -0.7 + i * 0.35, H + 0.47, -0.26));
    return out(g);
  },

  'gh-teacounter': (paint) => {
    // F10: 2.0 x 0.65 x 0.92, a sage cabinet (the owner's paint), pale stone top.
    const g = grp(GH_K);
    const H = 0.92;
    const sage = woodTex(paint);
    g.add(tp(2.04, 0.06, 0.69, stoneTex(P.floor), 0, H - 0.03, 0, [2, 1]));
    g.add(b(2.06, 0.012, 0.71, shade(hex(P.floor), 0.06), 0, H + 0.004, 0));
    g.add(tp(2.0, H - 0.12, 0.65, sage, 0, (H - 0.12) / 2 + 0.06, 0, [8, 3]));
    for (let i = 0; i < 4; i++) {
      const dx = -0.75 + i * 0.5;
      g.add(tp(0.46, 0.56, 0.02, sage, dx, H - 0.38, 0.335, [2, 2]));
      g.add(b(0.48, 0.02, 0.025, P.metal, dx, H - 0.09, 0.338));
      g.add(b(0.03, 0.12, 0.03, P.metal, dx + 0.18, H - 0.3, 0.352));
    }
    g.add(b(1.9, 0.06, 0.6, darker(paint, 0.8), 0, 0.03, -0.02));
    g.add(contact(2.1, 0.72, 0, 0, 0));
    return out(g);
  },

  'gh-standlow': (paint) => out(plantStand(0.45, paint)),
  'gh-standtall': (paint) => out(plantStand(0.85, paint)),

  'gh-mat': () => {
    // F12: 1.6 x 0.85 woven coir over a drainage grate.
    const g = grp(GH_K);
    g.add(b(1.68, 0.03, 0.93, P.metal, 0, 0.015, 0));
    g.add(tp(1.6, 0.035, 0.85, coirTex(), 0, 0.05, 0, [9, 5]));
    return out(g);
  },

  'gh-fern': () => {
    // P01: a fern cluster straight in the floor bed, no pot.
    const g = grp(GH_K);
    const mid: Piece[] = [];
    const tip: Piece[] = [];
    fernPieces(0, 0, 0, 0.55, 11, mid, tip);
    fernPieces(0.22, 0, 0.1, 0.4, 12, mid, tip);
    scatter(g, P.leaf, mid);
    scatter(g, FERN_TIP, tip);
    g.add(b(0.5, 0.03, 0.4, SOIL, 0.1, 0.015, 0.05));
    return out(g);
  },

  'gh-monstera': () => {
    // P02: split leaves on long stems over a terracotta pot.
    const g = grp(GH_K);
    const r = rng(41);
    const dark = hex(P.leaf);
    const vein = hex(P.textile);
    g.add(cyl(0.17, 0.13, 0.26, 10, mute(hex(P.wood2), 0.75, -0.05), 0, 0.13, 0));
    g.add(b(0.38, 0.03, 0.38, mute(hex(P.wood2), 0.6, 0.04), 0, 0.255, 0));
    g.add(b(0.3, 0.04, 0.3, SOIL, 0, 0.24, 0));
    g.add(contact(0.4, 0.4, 0, 0, 0));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + r() * 0.5;
      const h = 0.42 + r() * 0.5;
      const lean = 0.18 + r() * 0.2;
      const lx = Math.cos(a) * lean;
      const lz = Math.sin(a) * lean;
      const stem = b(0.022, h, 0.022, mute(vein, 0.9, -0.08), lx / 2, 0.24 + h / 2, lz / 2);
      stem.rotation.z = -Math.cos(a) * 0.3;
      stem.rotation.x = Math.sin(a) * 0.3;
      g.add(stem);
      const leaf = new THREE.Group();
      const span = 0.3 + r() * 0.12;
      for (let k = -1; k <= 1; k++) leaf.add(b(span * 0.3, 0.016, span * (1 - Math.abs(k) * 0.26), dark, k * span * 0.33, 0, 0));
      leaf.add(b(span * 0.06, 0.02, span * 1.02, vein, 0, 0.004, 0));
      leaf.position.set(lx, 0.24 + h, lz);
      leaf.rotation.y = -a;
      leaf.rotation.z = 0.3 - r() * 0.5;
      g.add(leaf);
    }
    return out(g);
  },

  'gh-vine': () => {
    // P03: a hanging pot on three wires, trailing vine. Built down from
    // the ceiling, the room's anchor for a hanging piece.
    const g = grp(GH_K);
    const r = rng(17);
    const y = -1.0;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      g.add(b(0.012, 1.0, 0.012, P.metal, Math.cos(a) * 0.1, y + 0.5, Math.sin(a) * 0.1));
    }
    g.add(cyl(0.15, 0.12, 0.17, 10, mute(hex(P.wood2), 0.7, -0.02), 0, y - 0.08, 0));
    g.add(b(0.28, 0.025, 0.28, SOIL, 0, y - 0.005, 0));
    const stems: Piece[] = [];
    const tips: Piece[] = [];
    for (let s = 0; s < 7; s++) {
      const a = (s / 7) * Math.PI * 2 + r() * 0.4;
      const len = 0.3 + r() * 0.3;
      let sx = Math.cos(a) * 0.1;
      let sz = Math.sin(a) * 0.1;
      for (let i = 0; i < 7; i++) {
        const t = (i + 1) / 7;
        sx += Math.cos(a) * 0.016 * (1 - t);
        sz += Math.sin(a) * 0.016 * (1 - t);
        (t > 0.72 ? tips : stems).push({
          w: 0.045 - t * 0.016,
          h: len / 7,
          d: 0.04 - t * 0.014,
          x: sx,
          y: y - 0.14 - (len / 7) * (i + 0.5),
          z: sz,
          ry: -a,
          rz: 0.1 * Math.sin(i * 1.7),
        });
      }
    }
    scatter(g, P.leaf, stems);
    scatter(g, FERN_TIP, tips);
    return out(g);
  },

  'gh-flowerpot': () => {
    // P04: cosmos in a terracotta pot.
    const g = grp(GH_K);
    const r = rng(23);
    g.add(cyl(0.11, 0.085, 0.17, 10, mute(hex(P.wood2), 0.8, -0.02), 0, 0.085, 0));
    g.add(b(0.24, 0.022, 0.24, mute(hex(P.wood2), 0.65, 0.05), 0, 0.165, 0));
    g.add(b(0.18, 0.03, 0.18, SOIL, 0, 0.158, 0));
    g.add(contact(0.24, 0.24, 0, 0, 0));
    const foliage: Piece[] = [];
    const blooms: Piece[] = [];
    const eyes: Piece[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.5;
      const h = 0.26 + r() * 0.12;
      const lean = 0.04 + r() * 0.05;
      const hx = Math.cos(a) * lean;
      const hz = Math.sin(a) * lean;
      for (let k = 0; k < 3; k++) {
        foliage.push({ w: 0.012, h: h / 3, d: 0.012, x: hx * ((k + 1) / 3), y: 0.17 + (h / 3) * (k + 0.5), z: hz * ((k + 1) / 3) });
        foliage.push({ w: 0.05, h: 0.008, d: 0.02, x: Math.cos(a) * (lean + 0.03), y: 0.19 + (h / 3) * k, z: Math.sin(a) * (lean + 0.03), ry: -a + k });
      }
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + a;
        blooms.push({ w: 0.05, h: 0.009, d: 0.022, x: hx + Math.cos(pa) * 0.026, y: 0.17 + h, z: hz + Math.sin(pa) * 0.026, ry: -pa });
      }
      eyes.push({ w: 0.022, h: 0.012, d: 0.022, x: hx, y: 0.175 + h, z: hz });
    }
    scatter(g, mute(hex(P.leaf), 0.9, 0.03), foliage);
    scatter(g, P.accent, blooms);
    scatter(g, i0(DAISY_EYE), eyes);
    return out(g);
  },

  'gh-succulent': () => {
    // P05: a rosette in a little pot.
    const g = grp(GH_K);
    const r = rng(29);
    g.add(cyl(0.055, 0.045, 0.07, 8, mute(hex(P.wood2), 0.85, -0.04), 0, 0.035, 0));
    g.add(b(0.125, 0.012, 0.125, mute(hex(P.wood2), 0.7, 0.04), 0, 0.072, 0));
    g.add(contact(0.13, 0.13, 0, 0, 0));
    const rosette: Piece[] = [];
    for (let ring = 0; ring < 3; ring++) {
      const n = 7 - ring * 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.6 + r() * 0.2;
        const rad = 0.038 - ring * 0.011;
        rosette.push({ w: 0.03 - ring * 0.006, h: 0.012, d: 0.05 - ring * 0.012, x: Math.cos(a) * rad, y: 0.08 + ring * 0.016, z: Math.sin(a) * rad, ry: -a, rz: 0.5 - ring * 0.16 });
      }
    }
    scatter(g, mute(hex(P.textile), 1.0, 0.0), rosette);
    return out(g);
  },

  'gh-bed': (wood) => {
    // ARCH-04: a 1.6 x 0.6 cedar planting bed with ferns in it.
    const g = grp(GH_K);
    const W = 1.6;
    const D = 0.6;
    const H = 0.45;
    g.add(tp(W, H, D, woodTex(new THREE.Color(darker(wood, 0.9)).getHex()), 0, H / 2, 0, [W, 1]));
    g.add(b(W + 0.06, 0.05, D + 0.06, shade(hex(P.floor), 0.03), 0, H + 0.02, 0));
    g.add(b(W - 0.16, 0.1, D - 0.16, SOIL, 0, H - 0.02, 0));
    const mid: Piece[] = [];
    const tip: Piece[] = [];
    fernPieces(-0.45, H, 0, 0.36, 31, mid, tip);
    fernPieces(0.05, H, 0.02, 0.42, 32, mid, tip);
    fernPieces(0.5, H, -0.02, 0.34, 33, mid, tip);
    scatter(g, P.leaf, mid);
    scatter(g, FERN_TIP, tip);
    g.add(contact(W + 0.1, D + 0.1, 0, 0, 0));
    return out(g);
  },

  'gh-fountain': () => {
    // ARCH-06: a limestone basin, pebbles, a bowl on a stem, and water
    // falling from its nozzle on a loop.
    const g = grp(GH_K);
    const R = 1.05;
    const H = 0.52;
    const lime = stoneTex(P.floor);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.97, H - 0.06, 28, 1, true), surface({ map: lime, color: 0xffffff }));
    basin.position.y = (H - 0.06) / 2;
    g.add(basin);
    const copingMat = surface({ color: shade(hex(P.floor), 0.05), roughness: 0.82 });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.04, 0.1, 28, 1, true), copingMat);
    rim.position.y = H - 0.03;
    g.add(rim);
    const coping = new THREE.Mesh(new THREE.RingGeometry(R - 0.13, R + 0.05, 28), copingMat);
    coping.rotation.x = -Math.PI / 2;
    coping.position.y = H + 0.02;
    g.add(coping);
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(R - 0.13, R - 0.17, H - 0.1, 24, 1, true),
      surface({ color: mute(hex(P.shadow), 0.3, 0.46), side: THREE.BackSide })
    );
    inner.position.y = (H - 0.1) / 2;
    g.add(inner);
    const floorDisc = new THREE.Mesh(new THREE.CircleGeometry(R - 0.15, 24), m(mute(hex(P.shadow), 0.3, 0.3)));
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.06;
    g.add(floorDisc);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(R - 0.125, 24),
      new THREE.MeshBasicMaterial({ color: mute(hex(P.cool), 0.7, -0.12), transparent: true, opacity: 0.72, depthWrite: false })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = H - 0.035;
    g.add(water);
    const pebbles: Piece[] = [];
    const pr = rng(0x5eed1);
    for (let i = 0; i < 60; i++) {
      const a = pr() * Math.PI * 2;
      const rr = Math.sqrt(pr()) * (R - 0.22);
      pebbles.push({ w: 0.04 + pr() * 0.05, h: 0.03, d: 0.04 + pr() * 0.05, x: Math.cos(a) * rr, y: H - 0.13, z: Math.sin(a) * rr, ry: pr() * 3 });
    }
    scatter(g, mute(hex(PEBBLE), 0.8, 0.1), pebbles);
    g.add(cyl(0.1, 0.14, 0.34, 12, P.floor, 0, H - 0.07, 0));
    g.add(cyl(0.21, 0.1, 0.09, 14, P.floor, 0, H + 0.14, 0));
    g.add(b(0.05, 0.14, 0.05, P.metal, 0, H + 0.25, 0));
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 8), m(P.metal));
    nozzle.position.y = H + 0.34;
    g.add(nozzle);
    const dropGeo = new THREE.SphereGeometry(0.022, 6, 4);
    const dropMat = new THREE.MeshBasicMaterial({ color: P.cool, transparent: true, opacity: 0.75 });
    const drops: { mesh: THREE.Mesh; t: number; a: number; speed: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      // At the nozzle until the first tick moves it, not under the floor.
      mesh.position.y = H + 0.38;
      g.add(mesh);
      drops.push({ mesh, t: i / 12, a: (i / 12) * Math.PI * 2, speed: 0.55 + (i % 3) * 0.04 });
    }
    const NOZ = H + 0.38;
    let last = -1;
    return out(g, {
      tick: (t) => {
        const dt = last < 0 ? 0 : Math.min(0.1, t - last);
        last = t;
        for (const d of drops) {
          d.t = (d.t + dt * d.speed) % 1;
          const p = d.t;
          const rr = 0.52 * p;
          d.mesh.position.set(Math.cos(d.a) * rr, NOZ + 0.25 * p - 0.73 * p * p, Math.sin(d.a) * rr);
        }
      },
    });
  },

  'gh-label': () => {
    // P06: a plant label on a stake.
    const g = grp(GH_K);
    g.add(b(0.008, 0.1, 0.008, mute(hex(P.paper), 0.4, -0.2), 0, 0.05, 0));
    g.add(b(0.07, 0.045, 0.005, P.paper, 0, 0.115, 0));
    g.add(b(0.02, 0.018, 0.007, P.leaf, 0, 0.115, 0));
    g.add(contact(0.04, 0.04, 0, 0, 0));
    return out(g);
  },

  'gh-can': () => {
    // A galvanised watering can.
    const g = grp(GH_K);
    const metal = mute(hex(P.metal), 0.3, 0.34);
    g.add(cyl(0.075, 0.085, 0.17, 10, metal, 0, 0.085, 0));
    g.add(b(0.17, 0.016, 0.17, shade(metal, 0.08), 0, 0.172, 0));
    const spout = b(0.028, 0.22, 0.028, metal, 0.13, 0.11, 0);
    spout.rotation.z = -0.52;
    g.add(spout);
    g.add(b(0.055, 0.03, 0.055, shade(metal, -0.08), 0.2, 0.19, 0));
    g.add(b(0.016, 0.1, 0.016, metal, -0.06, 0.2, 0));
    g.add(b(0.016, 0.1, 0.016, metal, 0.04, 0.21, 0));
    g.add(b(0.12, 0.016, 0.016, metal, -0.01, 0.25, 0));
    g.add(contact(0.2, 0.2, 0, 0, 0));
    return out(g);
  },

  'gh-tools': () => {
    // A jar of seed packets, a trowel, gloves and a seed tray.
    const g = grp(GH_K);
    const metal = mute(hex(P.metal), 0.35, 0.3);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.038, 0.1, 9),
      surface({ color: P.cool, transparent: true, opacity: 0.45, roughness: 0.25 })
    );
    glass.position.set(0, 0.05, -0.05);
    g.add(glass);
    g.add(b(0.03, 0.055, 0.03, P.metal, 0, 0.12, -0.05));
    const blade = b(0.055, 0.012, 0.11, metal, 0.2, 0.012, -0.09);
    blade.rotation.y = 0.5;
    g.add(blade);
    const handle = b(0.032, 0.03, 0.1, P.wood2, 0.27, 0.016, 0.02);
    handle.rotation.y = 0.5;
    g.add(handle);
    g.add(b(0.1, 0.03, 0.15, P.textile2, -0.26, 0.016, -0.05));
    g.add(b(0.09, 0.028, 0.13, shade(hex(P.textile2), -0.05), -0.28, 0.042, -0.03));
    g.add(b(0.3, 0.045, 0.2, shade(hex(P.shadow), 0.12), -0.02, 0.022, 0.15));
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 2; k++) {
        const cx = -0.13 + i * 0.073;
        const cz = 0.1 + k * 0.095;
        g.add(b(0.06, 0.03, 0.08, SOIL, cx, 0.038, cz));
        if ((i + k) % 2 === 0) g.add(b(0.02, 0.035, 0.02, FERN_TIP, cx, 0.06, cz));
      }
    }
    g.add(contact(0.7, 0.4, 0, 0, 0.03));
    return out(g);
  },

  'gh-kit': () => out(studyKit(true)),

  'gh-tea': () => {
    // A tray with a teapot, a carafe, cups and a stack of saucers.
    const g = grp(GH_K);
    g.add(contact(0.54, 0.32, 0, 0, 0));
    g.add(b(0.5, 0.014, 0.28, P.paper, 0, 0.01, 0));
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), m(P.paper));
    pot.scale.set(1, 0.82, 1);
    pot.position.set(-0.14, 0.08, 0);
    g.add(pot);
    g.add(b(0.026, 0.026, 0.026, P.textile, -0.14, 0.154, 0));
    const spout = b(0.022, 0.08, 0.022, P.paper, -0.21, 0.1, 0);
    spout.rotation.z = 0.7;
    g.add(spout);
    const carafe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.048, 0.17, 10),
      surface({ color: P.cool, transparent: true, opacity: 0.32, roughness: 0.2 })
    );
    carafe.position.set(0.07, 0.1, 0);
    g.add(carafe);
    g.add(cyl(0.04, 0.045, 0.1, 10, 0xdadda8, 0.07, 0.07, 0));
    for (let i = 0; i < 3; i++) g.add(b(0.1, 0.008, 0.08, shade(hex(P.paper), -0.02 * i), 0.18, 0.025 + i * 0.008, 0));
    // Two cups on saucers in front of the tray.
    for (const [cx, liquid] of [[-0.12, 0x9a6b3a], [0.12, 0xb9b06a]] as const) {
      g.add(b(0.092, 0.008, 0.092, P.paper, cx, 0.008, 0.22));
      g.add(cyl(0.035, 0.028, 0.065, 10, P.paper, cx, 0.045, 0.22));
      g.add(cyl(0.03, 0.03, 0.004, 10, liquid, cx, 0.075, 0.22));
      g.add(contact(0.1, 0.1, cx, 0, 0.22));
    }
    return out(g);
  },
};

/** A colour passed straight through; keeps the daisy-eye token named. */
function i0(c: number): number {
  return c;
}
