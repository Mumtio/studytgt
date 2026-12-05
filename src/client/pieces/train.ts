import * as THREE from 'three';
import { TRAIN_K, WALL_H } from '../../shared/custom';
import { TRAIN_PALETTE as P } from '../../shared/rooms';
import { surface } from '../mats';
import { canvasTex, scatter, type Piece } from '../voxel';
import { b, contact, cyl, darker, grp, hex, m, out, rng, shade, tp, type Make } from './kit';

/* ------------------------------------------------------------------ *
 * The Slow Train's furniture, as placeable pieces.
 *
 * Copied from train.ts in metres, off the same spec numbers (the asset
 * ids are kept in the comments), and scaled into game units by TRAIN_K
 * the way the carriage itself is. Colours are the train's locked tokens.
 *
 * In the carriage the bay table hangs off a bracket in the wall under the
 * window. A placed piece may stand anywhere, so the table here stands on
 * a brass pedestal instead; that is the one structural change.
 * ------------------------------------------------------------------ */

const K = TRAIN_K;

/* ------------------------------ textures ------------------------------ */

const cache = new Map<string, THREE.Texture>();
const cached = (key: string, make: () => THREE.Texture): THREE.Texture => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};

/** F01 cherry veneer: a handful of long soft grain lines, a 1px top highlight. */
function veneerTex(color: number): THREE.Texture {
  return cached(`veneer:${color}`, () =>
    canvasTex(64, (ctx, s) => {
      const base = hex(color);
      const r = rng(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = shade(base, r() > 0.55 ? 0.05 : -0.055);
        ctx.fillRect(0, r() * s, s, 1);
      }
      ctx.fillStyle = shade(base, 0.1);
      ctx.fillRect(0, 0, s, 1);
    })
  );
}

/** F02 mohair: woven, a subtle seam, no sheen. */
function mohairTex(color: number): THREE.Texture {
  return cached(`mohair:${color}`, () =>
    canvasTex(64, (ctx, s) => {
      const base = hex(color);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        for (let x = 0; x < s; x += 2) {
          ctx.fillStyle = shade(base, (x + y) % 4 === 0 ? 0.045 : -0.035);
          ctx.fillRect(x, y, 2, 2);
        }
      }
    })
  );
}

/** F07 rack mesh: a flat open weave. */
function meshTex(): THREE.Texture {
  return cached('rackmesh', () =>
    canvasTex(32, (ctx, s) => {
      const base = hex(P.metal);
      ctx.fillStyle = shade(base, -0.4);
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = base;
      for (let i = 0; i < s; i += 8) {
        ctx.fillRect(i, 0, 2, s);
        ctx.fillRect(0, i, s, 2);
      }
    })
  );
}

/** A light's colour, lifted so the lamp is not dim: train.ts `tint()`. */
function lampColor(color: number): THREE.Color {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s, Math.max(0.7, hsl.l));
}

/* ------------------------------- builders ----------------------------- */

/**
 * F02: one carriage seat, facing +Z, its back towards -Z. In the carriage
 * the seat faces along the train; here "along" is this piece's Z.
 * `aisle` puts the one armrest on that side (-1 left, 1 right, 0 none).
 */
function seatInto(g: THREE.Group, cloth: number, x: number, z: number, aisle: -1 | 0 | 1): void {
  const tex = mohairTex(cloth);
  g.add(b(0.46, 0.1, 0.5, P.shadow, x, 0.05, z));
  g.add(b(0.4, 0.33, 0.44, P.metal, x, 0.26, z));
  g.add(tp(0.52, 0.14, 0.58, tex, x, 0.4, z, [2, 2]));
  // Raked back: the carriage's 0.07, leaning away from the sitter.
  const back = tp(0.52, 0.52, 0.1, tex, x, 0.73, z - 0.24, [2, 1]);
  back.rotation.x = -0.07;
  g.add(back);
  g.add(b(0.5, 0.012, 0.105, P.shadow, x, 0.73, z - 0.245));
  // Cream headrest, the one light thing at eye level in the bay.
  g.add(b(0.46, 0.17, 0.11, P.textile2, x, 1.07, z - 0.235));
  if (aisle) g.add(b(0.07, 0.06, 0.46, P.wood2, x + aisle * 0.28, 0.6, z));
  // P01 seat tag: a cream label in a brass rim on the back's top edge.
  g.add(b(0.17, 0.075, 0.012, P.metal, x, 1.2, z - 0.3));
  g.add(b(0.15, 0.055, 0.014, P.paper, x, 1.2, z - 0.307));
  g.add(contact(0.56, 0.6, x, 0, z));
}

/** F01: the bay table, 0.75 across x 0.55 along, top at 0.74, on a pedestal. */
function tableInto(g: THREE.Group, wood: number): void {
  const top = 0.74;
  g.add(tp(0.75, 0.04, 0.55, veneerTex(wood), 0, top, 0));
  // The rounded edge the spec asks for, as a lip a shade darker.
  g.add(b(0.78, 0.025, 0.58, darker(wood, 0.85), 0, top - 0.03, 0));
  // Pedestal in place of the wall bracket (see the header).
  g.add(b(0.07, top - 0.05, 0.07, P.metal, 0, (top - 0.05) / 2, 0));
  g.add(b(0.4, 0.03, 0.3, P.metal, 0, 0.015, 0));
  // P09: two recessed cup-holder rings, one per study anchor.
  for (const sz of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.008, 6, 14), m(P.metal));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.26, top + 0.022, sz * 0.17);
    g.add(ring);
  }
  // F03 footrest: a brass tube under the table with a grip strip on it.
  g.add(b(0.045, 0.045, 0.5, P.metal, 0, 0.16, 0));
  g.add(b(0.05, 0.012, 0.5, P.shadow, 0, 0.185, 0));
  for (const sz of [-1, 1]) g.add(b(0.04, 0.16, 0.04, P.metal, 0, 0.08, sz * 0.24));
  g.add(contact(0.46, 0.4, 0, 0, 0));
}

/** P02: one case with its two leather straps. */
function caseInto(g: THREE.Group, color: number, w: number, x: number, y: number, z: number): void {
  g.add(b(w, 0.24, 0.3, color, x, y, z));
  scatter(g, P.wood, [
    { w: 0.03, h: 0.25, d: 0.31, x: x - w * 0.22, y, z },
    { w: 0.03, h: 0.25, d: 0.31, x: x + w * 0.22, y, z },
  ]);
  g.add(b(0.12, 0.03, 0.03, P.wood, x, y + 0.135, z));
}

/* ------------------------------- pieces ------------------------------- */

export const TRAIN_PIECES: Record<string, Make> = {
  'train-bay': (cloth) => {
    const g = grp(K);
    tableInto(g, P.wood2);
    // Facing seats 0.665 either side, armrests to the aisle (-X).
    seatInto(g, cloth, 0, -0.665, -1);
    const far = grp();
    far.rotation.y = Math.PI;
    seatInto(far, cloth, 0, -0.665, 1);
    g.add(far);
    return out(g);
  },

  'train-seat': (cloth) => {
    // Two seats side by side, an armrest at each outer end.
    const g = grp(K);
    seatInto(g, cloth, -0.27, 0, -1);
    seatInto(g, cloth, 0.27, 0, 1);
    return out(g);
  },

  'train-table': (wood) => {
    const g = grp(K);
    tableInto(g, wood);
    return out(g);
  },

  'train-lamp': () => {
    // F08 reading lamp: wall plate, swivel arm, brass head, warm bulb.
    // Origin at the wall surface; the carriage hangs it at 1.46 m.
    const g = grp(K);
    g.add(b(0.09, 0.09, 0.05, P.metal, 0, 1.46, 0.025));
    g.add(b(0.045, 0.045, 0.25, P.metal, 0, 1.46, 0.14));
    const head = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.11, 10, 1, true),
      surface({ color: P.metal, side: THREE.DoubleSide })
    );
    head.rotation.x = -0.5;
    head.position.set(0, 1.42, 0.25);
    g.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: lampColor(P.warm) }));
    bulb.position.set(0, 1.37, 0.25);
    g.add(bulb);
    return out(g, {
      shades: [head],
      lamps: [{ x: 0, y: 1.33 * K, z: 0.36 * K, color: lampColor(P.warm).getHex(), intensity: 3, distance: 4 }],
    });
  },

  'train-rack': () => {
    // F07 / ARCH-07: one window's length of rack, a case on it. Wall piece,
    // at the carriage's 1.97 m.
    const g = grp(K);
    g.add(tp(1.5, 0.025, 0.32, meshTex(), 0, 1.97, 0.18, [6, 2]));
    for (const sx of [-0.72, 0.72]) g.add(b(0.04, 0.2, 0.3, P.metal, sx, 2.07, 0.17));
    g.add(b(1.5, 0.05, 0.025, P.metal, 0, 2.0, 0.33));
    caseInto(g, P.accent, 0.42, -0.25, 2.11, 0.18);
    // The strap that holds it down, and its buckle.
    g.add(b(0.46, 0.025, 0.025, P.metal, -0.25, 2.235, 0.06));
    g.add(b(0.07, 0.04, 0.03, P.metal, -0.25, 2.0, 0.03));
    return out(g);
  },

  'train-luggage': (main) => {
    // P02: three cases stacked on the floor, the owner's colour at the bottom.
    const g = grp(K);
    caseInto(g, main, 0.5, 0, 0.12, 0);
    caseInto(g, P.textile2, 0.42, 0.03, 0.36, 0.01);
    caseInto(g, P.textile, 0.36, -0.02, 0.6, -0.01);
    g.add(contact(0.56, 0.36, 0, 0, 0));
    return out(g);
  },

  'train-map': () => {
    // P05: the route map, framed, line in teal with three stops.
    const g = grp(K);
    g.add(b(0.86, 0.62, 0.05, P.wood, 0, 1.42, 0.025));
    g.add(b(0.78, 0.54, 0.03, P.paper, 0, 1.42, 0.05));
    scatter(g, P.textile, [{ w: 0.6, h: 0.02, d: 0.012, x: 0, y: 1.42, z: 0.07 }]);
    for (let i = 0; i < 3; i++) g.add(b(0.05, 0.05, 0.014, P.accent, -0.26 + i * 0.26, 1.42, 0.075));
    return out(g);
  },

  'train-clock': () => {
    // P12: one small analog face, at the carriage's 1.78 m.
    const g = grp(K);
    const rim = cyl(0.11, 0.11, 0.035, 14, P.metal, 0, 1.78, 0.018);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    const face = cyl(0.092, 0.092, 0.04, 14, P.paper, 0, 1.78, 0.03);
    face.rotation.x = Math.PI / 2;
    g.add(face);
    scatter(g, P.shadow, [
      { w: 0.008, h: 0.055, d: 0.012, x: 0, y: 1.8, z: 0.052 },
      { w: 0.038, h: 0.008, d: 0.012, x: 0.02, y: 1.78, z: 0.052 },
    ]);
    return out(g);
  },

  'train-bin': () => {
    // F10: the waste bin, its brass rim.
    const g = grp(K);
    g.add(b(0.22, 0.3, 0.22, P.shadow, 0, 0.15, 0));
    g.add(b(0.24, 0.03, 0.24, P.metal, 0, 0.31, 0));
    g.add(contact(0.28, 0.28, 0, 0, 0));
    return out(g);
  },

  'train-pole': () => {
    // P08: a grab pole floor to ceiling, and the handhold icon on it. The
    // carriage's pole is 2.2 m to its 2.6 m roof; a custom room is taller,
    // so the pole runs the room's full height rather than stopping in air.
    const g = grp(K);
    const h = WALL_H / K;
    g.add(b(0.06, h, 0.06, P.metal, 0, h / 2, 0));
    g.add(b(0.14, 0.03, 0.14, P.metal, 0, 0.015, 0));
    g.add(b(0.14, 0.03, 0.14, P.metal, 0, h - 0.015, 0));
    g.add(b(0.03, 0.16, 0.16, P.accent, 0.05, 1.62, 0));
    g.add(contact(0.18, 0.18, 0, 0, 0));
    return out(g);
  },

  'train-cabinet': (wood) => {
    // ARCH-08 / F05 service cabinet: 1.0 x 0.48 x 1.0, the flasks on top.
    const g = grp(K);
    g.add(tp(1.0, 1.0, 0.48, veneerTex(wood), 0, 0.5, 0, [2, 2]));
    g.add(b(1.04, 0.04, 0.52, P.wood2, 0, 1.02, 0));
    g.add(b(1.04, 0.045, 0.02, P.metal, 0, 1.06, 0.25));
    for (let i = 0; i < 2; i++) {
      const dy = 0.72 - i * 0.3;
      g.add(b(0.44, 0.26, 0.02, shade(hex(wood), 0.07), -0.26, dy, 0.25));
      g.add(b(0.18, 0.03, 0.03, P.metal, -0.26, dy, 0.27));
      g.add(b(0.03, 0.03, 0.03, P.metal, -0.12, dy, 0.27));
    }
    g.add(b(0.4, 0.5, 0.04, P.shadow, 0.26, 0.6, 0.24));
    // P07 thermos: three brushed flasks with cream caps.
    for (let i = 0; i < 3; i++) {
      const fx = 0.08 + i * 0.14;
      g.add(cyl(0.045, 0.045, 0.26, 10, P.metal, fx, 1.17, 0));
      g.add(cyl(0.047, 0.047, 0.05, 10, P.paper, fx, 1.325, 0));
    }
    g.add(contact(1.08, 0.56, 0, 0, 0));
    return out(g);
  },

  'train-trolley': () => {
    // F09: 0.55 x 0.38 x 0.9, two veneer trays, brass frame, handle.
    const g = grp(K);
    const tex = veneerTex(P.wood2);
    g.add(tp(0.55, 0.06, 0.38, tex, 0, 0.88, 0));
    g.add(b(0.57, 0.035, 0.4, P.metal, 0, 0.92, 0));
    g.add(tp(0.5, 0.05, 0.34, tex, 0, 0.5, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(b(0.04, 0.84, 0.04, P.metal, sx * 0.24, 0.44, sz * 0.16));
        const wheel = cyl(0.035, 0.035, 0.03, 8, P.shadow, sx * 0.24, 0.035, sz * 0.16);
        wheel.rotation.x = Math.PI / 2;
        g.add(wheel);
      }
    }
    g.add(b(0.04, 0.12, 0.42, P.metal, -0.26, 1.0, 0));
    // A pot and two cups on the top tray, as it goes down the carriage.
    g.add(cyl(0.06, 0.07, 0.14, 10, P.paper, 0.1, 0.98, 0));
    for (const cz of [-0.1, 0.1]) g.add(cyl(0.035, 0.03, 0.08, 10, P.paper, -0.1, 0.95, cz));
    g.add(contact(0.62, 0.44, 0, 0, 0));
    return out(g);
  },

  'train-perch': (cloth) => {
    // F06 staff perch: 0.4 x 0.4 seat at 0.7, two legs.
    const g = grp(K);
    g.add(tp(0.4, 0.06, 0.4, mohairTex(cloth), 0, 0.67, 0));
    for (const sx of [-0.16, 0.16]) g.add(b(0.06, 0.64, 0.06, P.metal, sx, 0.34, 0));
    g.add(b(0.4, 0.03, 0.1, P.metal, 0, 0.015, 0));
    g.add(contact(0.46, 0.2, 0, 0, 0));
    return out(g);
  },

  'train-kit': () => {
    // P03 study kit and P04 ticket: open notebook on its mat, pencil,
    // closed book, the ticket with its teal stripe.
    const g = grp(K);
    g.add(b(0.3, 0.008, 0.21, P.shadow, 0, 0.004, 0));
    for (const lx of [-1, 1]) {
      const leaf = b(0.14, 0.012, 0.2, P.paper, lx * 0.075, 0.014, 0);
      leaf.rotation.z = -lx * 0.05;
      g.add(leaf);
    }
    g.add(b(0.012, 0.016, 0.2, P.wood, 0, 0.02, 0));
    const rules: Piece[] = [];
    for (let r = 0; r < 4; r++) rules.push({ w: 0.1, h: 0.002, d: 0.004, x: 0.075, y: 0.021, z: -0.06 + r * 0.035 });
    scatter(g, P.shadow, rules);
    const pencil = b(0.015, 0.012, 0.15, P.accent, 0.2, 0.01, 0.02);
    pencil.rotation.y = 0.2;
    g.add(pencil);
    g.add(b(0.13, 0.035, 0.19, P.panel, -0.02, 0.018, -0.24));
    g.add(b(0.115, 0.016, 0.175, P.paper, -0.02, 0.028, -0.24));
    const ticket = b(0.105, 0.004, 0.058, P.paper, 0.2, 0.004, -0.16);
    ticket.rotation.y = 0.28;
    g.add(ticket);
    const stripe = b(0.105, 0.005, 0.014, P.textile, 0.2, 0.006, -0.145);
    stripe.rotation.y = 0.28;
    g.add(stripe);
    g.add(contact(0.34, 0.5, 0.02, 0, -0.08));
    return out(g);
  },

  'train-snack': () => {
    // Page 09: one drink and one snack. Milk tea in its cup, steam off it,
    // and a croissant on the cream dish with its dark edge.
    const g = grp(K);
    const [liquid, cupC] = [0xb68b64, 0xfff2d7];
    g.add(cyl(0.038, 0.032, 0.11, 10, cupC, -0.1, 0.055, 0));
    g.add(cyl(0.041, 0.041, 0.016, 10, P.paper, -0.1, 0.118, 0));
    g.add(b(0.014, 0.008, 0.014, liquid, -0.084, 0.125, 0));
    const steam: Piece[] = [];
    for (let i = 0; i < 3; i++) steam.push({ w: 0.012, h: 0.03, d: 0.012, x: -0.084, y: 0.16 + i * 0.045, z: 0 });
    scatter(g, P.paper, steam);
    g.add(b(0.17, 0.012, 0.13, P.paper, 0.1, 0.006, 0));
    g.add(b(0.18, 0.006, 0.14, P.shadow, 0.1, 0.001, 0));
    scatter(g, 0xc88d48, [
      { w: 0.1, h: 0.045, d: 0.05, x: 0.1, y: 0.035, z: 0 },
      { w: 0.04, h: 0.035, d: 0.04, x: 0.045, y: 0.03, z: 0.015, ry: 0.5 },
      { w: 0.04, h: 0.035, d: 0.04, x: 0.155, y: 0.03, z: 0.015, ry: -0.5 },
    ]);
    g.add(contact(0.1, 0.1, -0.1, 0, 0));
    return out(g);
  },
};
