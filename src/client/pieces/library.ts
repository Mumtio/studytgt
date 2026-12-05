import * as THREE from 'three';
import { matte, surface } from '../mats';
import {
  b,
  ball,
  booksTex,
  bookStack,
  bulb,
  contact,
  cyl,
  darker,
  flat,
  grp,
  hex,
  leafyPlant,
  mute,
  out,
  rugTex,
  shade,
  tp,
  viewTex,
  woodTex,
  type Make,
} from './kit';

/* ------------------------------------------------------------------ *
 * The Old Library's furniture, as placeable pieces.
 *
 * Ported from scene.ts at the library's own scale (it is the game's base
 * unit, so nothing here is scaled). Each is turned to face +Z: a seat's
 * sitter looks along +Z, a desk's sitter stands on its +Z side.
 * ------------------------------------------------------------------ */

const PAPER = 0xf7ecd2;
const MUG = 0xd0634f;
const POT = 0xb5684a;

/** The second, darker wood every library piece pairs with its main one. */
const dark = (c: number): string => darker(c, 0.72);

function chairGroup(wood: number): THREE.Group {
  const g = grp();
  const w = hex(wood);
  const w2 = dark(wood);
  g.add(b(0.72, 0.12, 0.72, w, 0, 0.6, 0));
  g.add(b(0.72, 0.85, 0.12, w, 0, 1.05, -0.3));
  g.add(b(0.6, 0.1, 0.08, w2, 0, 0.85, -0.28));
  for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]] as const) {
    g.add(b(0.1, 0.6, 0.1, w2, lx, 0.3, lz));
    g.add(contact(0.14, 0.14, lx, 0, lz));
  }
  return g;
}

export const LIBRARY_PIECES: Record<string, Make> = {
  'lib-desk': (wood) => {
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    g.add(b(2.0, 0.18, 1.5, w, 0, 1.0, 0));
    g.add(b(1.4, 0.5, 0.12, w2, 0, 0.72, -0.62));
    for (const lx of [-0.85, 0.85]) {
      for (const lz of [-0.6, 0.6]) {
        g.add(b(0.14, 1.0, 0.14, w2, lx, 0.5, lz));
        g.add(contact(0.2, 0.2, lx, 0, lz));
      }
    }
    // The lamp, with a real light, at the back corner.
    g.add(b(0.34, 0.08, 0.34, w2, -0.6, 1.13, -0.4));
    g.add(b(0.08, 0.5, 0.08, w2, -0.6, 1.4, -0.4));
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.3, 0.3, 6),
      surface({ color: 0xffd98a, emissive: 0x5a3c10, emissiveIntensity: 0.45, transparent: true })
    );
    lampShade.position.set(-0.6, 1.68, -0.4);
    lampShade.rotation.x = Math.PI;
    g.add(lampShade);
    // Paper and a mug.
    g.add(b(0.8, 0.02, 0.6, PAPER, 0.1, 1.1, 0.25));
    g.add(b(0.18, 0.22, 0.18, MUG, 0.7, 1.2, 0.1));
    g.add(contact(0.22, 0.22, 0.7, 1.09, 0.1));
    return out(g, {
      shades: [lampShade],
      lamps: [{ x: -0.6, y: 1.5, z: -0.4, color: 0xffd9a0, intensity: 14, distance: 8 }],
    });
  },

  'lib-chair': (wood) => out(chairGroup(wood)),

  'lib-bookcase': (wood) => {
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    const books = surface({ map: booksTex(), roughness: 0.86 });
    const h = 3.9;
    g.add(b(2.3, h, 0.7, w2, 0, h / 2, 0));
    g.add(b(2.4, 0.16, 0.8, w, 0, h, 0.02));
    g.add(b(2.4, 0.12, 0.76, w, 0, 0.06, 0.02));
    for (let sy = 0.75; sy < h - 0.2; sy += 0.78) {
      g.add(b(2.2, 0.1, 0.66, w, 0, sy, 0.04));
      const row = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), books);
      row.scale.set(2.0, 0.56, 0.42);
      row.position.set(0, sy + 0.34, 0.16);
      g.add(row);
    }
    return out(g);
  },

  'lib-shelf': (wood) => {
    // The freestanding double shelf, books on both faces, turned so its
    // long side runs along X.
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    const books = surface({ map: booksTex(), roughness: 0.86 });
    g.add(b(2.6, 3.4, 0.7, w2, 0, 1.7, 0));
    g.add(b(2.7, 0.12, 0.8, w, 0, 3.42, 0));
    for (const sy of [1.2, 2.3]) {
      for (const sz of [-1, 1]) {
        const row = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), books);
        row.scale.set(2.3, 0.6, 0.06);
        row.position.set(0, sy, sz * 0.36);
        g.add(row);
        g.add(b(2.4, 0.08, 0.1, w, 0, sy - 0.34, sz * 0.37));
      }
    }
    g.add(contact(2.7, 0.8, 0, 0, 0));
    return out(g);
  },

  'lib-longtable': (wood) => {
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    g.add(tp(5.0, 0.24, 1.8, woodTex(wood), 0, 1.0, 0, [3, 1]));
    g.add(b(4.6, 0.14, 1.5, w2, 0, 0.86, 0));
    for (const lx of [-2.1, 2.1]) {
      for (const lz of [-0.6, 0.6]) {
        g.add(b(0.22, 1.0, 0.22, w2, lx, 0.5, lz));
        g.add(contact(0.28, 0.28, lx, 0, lz));
      }
    }
    // Things left on the table.
    for (let i = 0; i < 7; i++) {
      const bx = -1.8 + i * 0.6;
      g.add(b(0.55, 0.03, 0.75, PAPER, bx, 1.14, (i % 2 ? 1 : -1) * 0.45));
    }
    const st = bookStack(2, 5);
    st.position.set(-1.1, 1.12, -0.3);
    g.add(st);
    void w;
    return out(g);
  },

  'lib-roundtable': (wood) => {
    const g = grp();
    const w2 = dark(wood);
    g.add(cyl(1.0, 1.0, 0.18, 10, wood, 0, 0.98, 0));
    g.add(b(0.24, 1.0, 0.24, w2, 0, 0.5, 0));
    g.add(cyl(0.6, 0.6, 0.1, 8, w2, 0, 0.06, 0));
    g.add(contact(1.2, 1.2, 0, 0, 0));
    for (const [jx, jc] of [[-0.4, 0xffe07a], [0.4, 0x9fe3c0]] as const) {
      g.add(cyl(0.16, 0.16, 0.3, 8, jc, jx, 1.22, -0.1));
      g.add(b(0.1, 0.06, 0.1, w2, jx, 1.4, -0.1));
      g.add(contact(0.3, 0.3, jx, 1.07, -0.1));
    }
    return out(g);
  },

  'lib-stool': (wood) => {
    const g = grp();
    g.add(cyl(0.34, 0.34, 0.14, 8, wood, 0, 0.58, 0));
    for (const a of [0, 2.1, 4.2]) {
      g.add(b(0.1, 0.56, 0.1, dark(wood), Math.cos(a) * 0.22, 0.28, Math.sin(a) * 0.22));
    }
    g.add(contact(0.6, 0.6, 0, 0, 0));
    return out(g);
  },

  'lib-armchair': (cloth) => {
    const g = grp();
    // The library's armchair, in a muted take on the chosen cloth.
    const c = hex(cloth);
    const seat = shade(c, -0.08);
    g.add(b(1.3, 0.5, 1.3, c, 0, 0.3, 0));
    g.add(b(1.3, 1.1, 0.26, c, 0, 0.95, -0.55));
    g.add(b(0.26, 0.5, 1.3, c, -0.55, 0.75, 0));
    g.add(b(0.26, 0.5, 1.3, c, 0.55, 0.75, 0));
    g.add(b(1.2, 0.2, 1.2, seat, 0, 0.6, 0.02));
    for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      g.add(b(0.14, 0.14, 0.14, 0x5a3a28, lx, 0.06, lz));
    }
    g.add(contact(1.36, 1.36, 0, 0, 0));
    return out(g);
  },

  'lib-cushion': (cloth) => {
    const g = grp();
    g.add(cyl(0.58, 0.52, 0.2, 7, cloth, 0, 0.1, 0));
    g.add(cyl(0.5, 0.5, 0.02, 7, shade(hex(cloth), 0.05), 0, 0.205, 0));
    return out(g);
  },

  'lib-lowtable': (wood) => {
    const g = grp();
    const w2 = dark(wood);
    g.add(b(1.5, 0.14, 1.1, wood, 0, 0.4, 0));
    for (const [lx, lz] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]] as const) {
      g.add(b(0.1, 0.34, 0.1, w2, lx, 0.2, lz));
      g.add(contact(0.14, 0.14, lx, 0, lz));
    }
    g.add(b(0.22, 0.26, 0.22, MUG, -0.2, 0.6, 0));
    g.add(contact(0.26, 0.26, -0.2, 0.47, 0));
    const bk = b(0.5, 0.1, 0.62, 0x3f6069, 0.3, 0.52, 0.1);
    g.add(bk);
    return out(g);
  },

  'lib-plant': () => {
    const g = grp();
    g.add(leafyPlant(1.0, POT, 3));
    g.add(contact(0.7, 0.7, 0, 0, 0));
    return out(g);
  },

  'lib-pendant': (paint) => {
    // Built from the ceiling down: the room hangs its origin at the ceiling.
    const g = grp();
    g.add(b(0.06, 1.8, 0.06, 0x5a3a28, 0, -0.9, 0));
    const shadeMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 0.62, 8, 1, true),
      matte({ color: mute(hex(paint), 0.6, -0.25), side: THREE.DoubleSide, transparent: true })
    );
    shadeMesh.position.set(0, -2.05, 0);
    shadeMesh.rotation.x = Math.PI;
    g.add(shadeMesh);
    g.add(bulb(0.16, 0xfff3c4, 0, -2.25, 0));
    return out(g, {
      shades: [shadeMesh],
      lamps: [{ x: 0, y: -2.4, z: 0, color: 0xffe2a8, intensity: 26, distance: 12 }],
    });
  },

  'lib-counter': (wood) => {
    // The coffee counter, served from behind (-Z), customers in front.
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    g.add(b(5.0, 0.24, 1.2, w, 0, 1.06, 0));
    g.add(b(4.7, 0.95, 1.0, w2, 0, 0.52, -0.05));
    g.add(b(5.0, 0.1, 1.26, shade(w, 0.1), 0, 1.2, 0));
    // The machine, cups, a jar of beans and a cake stand.
    g.add(b(1.3, 0.72, 0.8, 0xb9bec6, 1.8, 1.54, -0.2));
    g.add(b(1.1, 0.14, 0.7, 0x8e949c, 1.8, 1.95, -0.2));
    g.add(b(0.14, 0.3, 0.14, 0x6f757d, 1.8, 1.1, 0.18));
    g.add(b(0.5, 0.06, 0.4, 0x6f757d, 1.8, 1.27, 0.18));
    g.add(b(0.24, 0.26, 0.24, 0xf0ece4, 1.8, 1.38, 0.18));
    g.add(contact(1.34, 0.84, 1.8, 1.25, -0.2));
    g.add(b(0.34, 0.4, 0.34, 0x7a4a2a, -2.0, 1.45, -0.05));
    g.add(contact(0.38, 0.38, -2.0, 1.25, -0.05));
    g.add(b(0.6, 0.06, 0.6, 0xf0ece4, -1.1, 1.28, 0.1));
    g.add(b(0.44, 0.22, 0.44, 0xd98f6a, -1.1, 1.42, 0.1));
    g.add(contact(0.64, 0.64, -1.1, 1.25, 0.1));
    g.add(contact(5.0, 1.2, 0, 0, 0));
    return out(g);
  },

  'lib-cupshelf': (wood) => {
    // The back shelf behind the coffee counter, against a wall.
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    // Origin at the wall's face, so the case starts there and comes out.
    g.add(b(5.0, 2.1, 0.34, w2, 0, 1.05, 0.17));
    for (const sy of [0.78, 1.5]) g.add(b(4.8, 0.1, 0.42, w, 0, sy, 0.23));
    for (let i = 0; i < 9; i++) {
      const cx = -2.2 + i * 0.55;
      g.add(b(0.22, 0.24, 0.22, i % 2 ? 0xf0ece4 : 0xd59aa3, cx, 0.95, 0.29));
      if (i % 3 === 0) g.add(b(0.3, 0.34, 0.26, POT, cx, 1.72, 0.29));
    }
    return out(g);
  },

  'lib-crafttable': (wood) => {
    const g = grp();
    const w2 = dark(wood);
    g.add(b(2.1, 0.2, 1.7, wood, 0, 1.0, 0));
    g.add(b(1.9, 0.12, 1.5, w2, 0, 0.88, 0));
    for (const [lx, lz] of [[-0.85, -0.65], [0.85, -0.65], [-0.85, 0.65], [0.85, 0.65]] as const) {
      g.add(b(0.16, 0.9, 0.16, w2, lx, 0.45, lz));
      g.add(contact(0.2, 0.2, lx, 0, lz));
    }
    // Spools, fabric and a half-finished something.
    const spools = [0xd0634f, 0x4f8a4a, 0xffcc4d, 0x6fa8d0];
    for (let i = 0; i < 4; i++) {
      g.add(cyl(0.1, 0.1, 0.22, 8, spools[i]!, -0.5 + i * 0.34, 1.21, 0.55));
    }
    g.add(b(0.7, 0.06, 0.5, 0xd59aa3, -0.4, 1.13, -0.3));
    g.add(b(0.5, 0.08, 0.4, 0xbfe6ef, 0.4, 1.14, -0.4));
    g.add(b(0.26, 0.04, 0.1, 0xcfd8dc, 0.8, 1.12, 0.1));
    return out(g);
  },

  'lib-sofa': (cloth) => {
    // Upholstery muted, the way the library's sofa is: the cloth as a
    // highlight would read as neon over three square metres.
    const g = grp();
    const sofa = mute(hex(cloth), 0.62, -0.03);
    const seat = mute(hex(cloth), 0.62, 0.03);
    g.add(b(3.6, 0.5, 1.3, sofa, 0, 0.3, 0));
    g.add(b(3.4, 0.12, 1.12, seat, 0, 0.63, 0.05));
    g.add(b(3.6, 1.1, 0.3, sofa, 0, 0.95, -0.55));
    for (const ax of [-1.65, 1.65]) g.add(b(0.34, 0.52, 1.3, sofa, ax, 0.74, 0));
    for (const cx of [-0.8, 0.8]) g.add(b(0.7, 0.2, 0.26, mute('#86a62f', 0.5, -0.04), cx, 0.95, -0.42));
    g.add(contact(3.7, 1.36, 0, 0, 0));
    return out(g);
  },

  'lib-reception': (wood) => {
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    g.add(b(3.4, 0.26, 1.2, w, 0, 1.12, 0));
    g.add(b(3.4, 1.1, 0.24, w2, 0, 0.55, 0.54));
    g.add(b(3.0, 0.9, 0.9, w2, 0, 0.45, -0.1));
    g.add(b(3.5, 0.08, 1.26, shade(w, 0.12), 0, 1.27, 0));
    // A bell, a ledger, a lamp and a little sign.
    g.add(b(0.18, 0.12, 0.18, 0xffcc4d, 1.1, 1.37, 0.1));
    g.add(b(0.6, 0.08, 0.44, PAPER, -0.3, 1.35, 0.1));
    g.add(b(0.1, 0.4, 0.1, w2, -1.2, 1.51, -0.1));
    g.add(b(0.36, 0.16, 0.36, 0xffd98a, -1.2, 1.78, -0.1));
    g.add(b(0.9, 0.5, 0.06, 0xf0dca8, 0, 0.8, 0.68));
    g.add(contact(3.5, 1.3, 0, 0, 0));
    return out(g);
  },

  'lib-picture': (wood) => {
    // Hung on a wall: origin at the wall surface, picture centre 3 up.
    const g = grp();
    g.add(b(1.5, 1.1, 0.12, wood, 0, 3.0, 0.06));
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.85),
      matte({ map: viewTex([0xffd2a8, 0xd8c79a, 0x8fa3b0], 0x6d7f4a), color: 0xffffff })
    );
    art.position.set(0, 3.0, 0.125);
    g.add(art);
    return out(g);
  },

  'lib-windowbench': (wood) => {
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    g.add(b(4.0, 0.5, 1.4, w, 0, 0.3, 0));
    g.add(b(4.0, 0.18, 1.3, mute('#86a62f', 0.5, -0.04), 0, 0.6, 0.02));
    g.add(b(4.0, 0.9, 0.2, w2, 0, 0.95, -0.6));
    for (const bx of [-0.8, 0.8]) g.add(b(0.8, 0.26, 0.8, 0xd59aa3, bx, 0.78, -0.25));
    g.add(contact(4.1, 1.5, 0, 0, 0));
    return out(g);
  },

  'lib-rug': (cloth) => {
    const g = grp();
    const rug = flat(5, 3.6, rugTex(cloth, 0x2a1f2d));
    g.add(rug);
    return out(g);
  },

  'lib-window': (wood, env) => {
    // A window on a wall, frame and sill; the view is the room's outside.
    const g = grp();
    const w = hex(wood);
    const w2 = dark(wood);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.2),
      new THREE.MeshBasicMaterial({ map: viewTex(env.sky, env.night ? 0x1a2030 : 0x4a5a3a), toneMapped: false })
    );
    glass.position.set(0, 2.6, 0.02);
    g.add(glass);
    g.add(b(2.5, 0.2, 0.18, w, 0, 3.8, 0.09));
    g.add(b(2.5, 0.2, 0.18, w, 0, 1.4, 0.09));
    g.add(b(0.2, 2.6, 0.18, w, -1.15, 2.6, 0.09));
    g.add(b(0.2, 2.6, 0.18, w, 1.15, 2.6, 0.09));
    g.add(b(2.3, 0.1, 0.14, w2, 0, 2.6, 0.07));
    g.add(b(0.1, 2.4, 0.14, w2, 0, 2.6, 0.07));
    g.add(b(2.7, 0.14, 0.4, w, 0, 1.25, 0.2));
    return out(g);
  },
};

void ball;
