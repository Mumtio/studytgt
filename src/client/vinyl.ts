/**
 * Vinyl & Velvet Record Shop — a neighbourhood record shop at rainy blue
 * hour, with a listening lounge and study desks.
 *
 * Built from `Vinyl_and_Velvet_Record_Shop_Design_Specification.pdf`:
 * page 03's zones, page 04's envelope, pages 05-06's furniture, pages
 * 07-08's props, pages 12-13's continuous motion and page 14's light.
 * Every colour is a page 02 token (VINYL_PALETTE in shared/rooms.ts).
 *
 * Drawn in the spec's metres from the middle of the shop: x east, z south,
 * y up, floor at y = 0. Page 03 measures from the north-west corner of a
 * 16 x 12 m plan; this shop compresses that plan to 11 x 8.5 m (see
 * VINYL_HALF_X) and keeps page 03's zone order. The whole room is scaled
 * by VINYL_SCALE at the bottom of buildVinyl.
 *
 * Performance: every static, opaque mesh is baked into one mesh per
 * material (and per wall, for the shell), so the shop draws in a few dozen
 * calls however many parts a chair has. Rain and droplets move in the
 * vertex shader; the CPU writes one uniform a frame for them.
 *
 * Camera: the walls carry no collider and every furniture collider stops
 * below the lens's lowest height, so the orbit arm can never be folded up
 * against a wall. The camera goes outside freely and the wall it looks
 * through fades — with everything fixed to that wall (shelves, desks,
 * booths, posters, the street outside the glass) fading with it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { VINYL_PALETTE, VINYL_SCALE, VINYL_SEATS, LAYOUTS, type Theme } from '../shared/rooms';
import { matte, surface } from './mats';
import { b, canvasTex, colliderAt, hex, m, makeDust, mute, placeSeats, shade, type RoomBuild } from './voxel';

const P = VINYL_PALETTE;
const LAYOUT = LAYOUTS.vinyl;
const hx = (n: number): string => hex(n);

/* ---------------------------- the envelope ---------------------------- */

/** Half the shop's inner faces, in the spec's metres (11 x 8.5 m). */
const HX = 5.5;
const HZ = 4.25;
/** Page 04 A07: a 3.5 m cream plaster ceiling. */
const CEIL = 3.5;
/** Page 04 A02: the burgundy dado's height. */
const DADO = 1.05;
/** Wall thickness. */
const TW = 0.14;
/** Page 04 A01: three 1.45 x 2.5 m panes, lower sill at 0.85 m. */
const PANE_W = 1.45;
const PANE_H = 2.5;
const SILL = 0.85;
const MULL = 0.06;
/** North edge of the glazing on the east wall, and its south edge. */
const GLASS_Z0 = -4.15;
const GLASS_Z1 = GLASS_Z0 + PANE_W * 3 + MULL * 4;
/** Page 04 A05: the SW front door, 0.95 x 2.15 m. */
const DOOR_X = -4.4;
const DOOR_W = 0.95;
const DOOR_H = 2.15;

/* ------------------------------ helpers ------------------------------- */

/** Seeded, so a reconnect never reshuffles the set dressing (page 07). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Fin = THREE.ColorRepresentation | THREE.Material;

const clothCache = new Map<string, THREE.Material>();
/** Cloth, felt and velvet: no sheen at all. */
function cloth(c: THREE.ColorRepresentation): THREE.Material {
  let v = clothCache.get(String(c));
  if (!v) {
    v = matte({ color: c });
    clothCache.set(String(c), v);
  }
  return v;
}
let brassMat: THREE.Material | null = null;
/** Page 05: brushed brass, never mirror chrome. */
function brass(): THREE.Material {
  if (!brassMat) brassMat = surface({ color: P.metal, metalness: 0.3, roughness: 0.48 });
  return brassMat;
}
const finish = (f: Fin): THREE.Material => (f instanceof THREE.Material ? f : m(f));

const texMats = new Map<THREE.Texture, THREE.Material>();
/**
 * A texture's material. White, always: three multiplies map by colour,
 * and the token already lives in the canvas.
 */
function tm(t: THREE.Texture, rough = 0.86): THREE.Material {
  let v = texMats.get(t);
  if (!v) {
    v = surface({ map: t, color: 0xffffff, roughness: rough });
    texMats.set(t, v);
  }
  return v;
}

const box = (w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z: number): THREE.Mesh =>
  b(w, h, d, c, x, y, z);

function mesh(geo: THREE.BufferGeometry, f: Fin, x = 0, y = 0, z = 0): THREE.Mesh {
  const me = new THREE.Mesh(geo, finish(f));
  me.position.set(x, y, z);
  return me;
}

/**
 * A box whose UVs are projected from its own position, `tile` metres to a
 * repeat. Every surface wearing one texture then shares one material and
 * one scale, so a wall and a drawer front have the same grain size and
 * the whole lot bakes into a single draw call.
 */
function pbox(w: number, h: number, d: number, t: THREE.Texture, x: number, y: number, z: number, tile = 1): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  projectUV(geo, tile);
  return new THREE.Mesh(geo, tm(t));
}

function projectUV(geo: THREE.BufferGeometry, tile: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    if (ny >= nx && ny >= nz) uv.setXY(i, px / tile, -pz / tile);
    else if (nx >= nz) uv.setXY(i, pz / tile, py / tile);
    else uv.setXY(i, px / tile, py / tile);
  }
  uv.needsUpdate = true;
}

/** Every face of a box mapped onto one rectangle of an atlas. */
function abox(w: number, h: number, d: number, t: THREE.Texture, r: [number, number, number, number], x: number, y: number, z: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
  }
  return mesh(geo, tm(t), x, y, z);
}

const rbCache = new Map<string, THREE.BufferGeometry>();
/** A rounded box: tabletops, cushions, cabinets — page 01's soft edges. */
function rbox(w: number, h: number, d: number, r: number, f: Fin, x: number, y: number, z: number): THREE.Mesh {
  const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${rr.toFixed(3)}`;
  let g = rbCache.get(k);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, rr);
    rbCache.set(k, g);
  }
  return mesh(g, f, x, y, z);
}

function cyl(rt: number, rb: number, h: number, seg: number, f: Fin, x: number, y: number, z: number): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), f, x, y, z);
}

/** A rounded rectangle in plan, extruded up: page 06's coffee table top. */
function roundSlab(w: number, d: number, h: number, r: number, f: Fin): THREE.Mesh {
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const y0 = -d / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + w - r, y0);
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  s.lineTo(x0 + w, y0 + d - r);
  s.quadraticCurveTo(x0 + w, y0 + d, x0 + w - r, y0 + d);
  s.lineTo(x0 + r, y0 + d);
  s.quadraticCurveTo(x0, y0 + d, x0, y0 + d - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const bev = Math.min(0.012, h / 3);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 6 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bev, 0);
  return mesh(g, f);
}

/* ------------------------------ textures ------------------------------ */

/** Page 05: fine lengthwise grain, satin seal, subtle end grain. */
function grainTex(token: number, seed: number): THREE.Texture {
  const r = rng(seed);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(token);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = shade(hx(token), (r() - 0.5) * 0.12);
      ctx.fillRect(0, r() * s, s, 0.6 + r() * 1.6);
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = shade(hx(token), -0.1);
      ctx.fillRect(r() * s, r() * s, 2 + r() * 3, 1);
    }
  });
}

/**
 * Page 04 A03: 18 cm walnut strips running east-west, satin. Eight boards
 * to a 1.44 m tile, each its own tone, a dark seam between and a butt
 * joint somewhere along each.
 */
function floorTex(): THREE.Texture {
  const r = rng(31);
  return canvasTex(128, (ctx, s) => {
    const bh = s / 8;
    for (let i = 0; i < 8; i++) {
      const y = i * bh;
      ctx.fillStyle = shade(hx(P.floor), (r() - 0.5) * 0.05);
      ctx.fillRect(0, y, s, bh);
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = shade(hx(P.floor), (r() - 0.5) * 0.07);
        ctx.fillRect(0, y + r() * bh, s, 1);
      }
      ctx.fillStyle = shade(hx(P.floor), -0.08);
      ctx.fillRect(0, y, s, 1);
      const j = Math.floor(r() * s);
      ctx.fillRect(j, y, 1, bh);
      // The satin seal: a faint lighter line on each board's upper edge.
      ctx.fillStyle = mute(hx(P.wood2), 0.5, -0.12);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, y + 1, s, 1);
      ctx.globalAlpha = 1;
    }
  });
}

/** Page 04 A02: cream matte lime plaster, with a tooth for light to fall across. */
function plasterTex(): THREE.Texture {
  const r = rng(7);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.wall);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = shade(hx(P.wall), (r() - 0.5) * 0.06);
      ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1);
    }
  });
}

/** The dado: burgundy tongue-and-groove boards, a groove every 12 cm. */
function dadoTex(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.panel);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = shade(hx(P.panel), -0.07);
      ctx.fillRect(i * 8, 0, 1, s);
      ctx.fillStyle = shade(hx(P.panel), 0.03);
      ctx.fillRect(i * 8 + 1, 0, 1, s);
    }
  });
}

/** Woven felt for the acoustic wall's backing and the booth baffles. */
function feltTex(token: number, seed: number): THREE.Texture {
  const r = rng(seed);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = hx(token);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = shade(hx(token), (r() - 0.5) * 0.07);
      ctx.fillRect(r() * s, r() * s, 1, 1);
    }
  });
}

/** Page 06 F12: a geometric lounge rug in the two rug tokens. */
function rugTex(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.panel);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hx(P.paper);
    ctx.fillRect(3, 3, s - 6, 2);
    ctx.fillRect(3, s - 5, s - 6, 2);
    ctx.fillRect(3, 3, 2, s - 6);
    ctx.fillRect(s - 5, 3, 2, s - 6);
    ctx.fillStyle = shade(hx(P.panel), -0.08);
    ctx.fillRect(7, 7, s - 14, s - 14);
    // A lattice of small diamonds.
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const cx = 14 + i * 12;
        const cy = 14 + j * 12;
        ctx.fillStyle = (i + j) % 2 ? hx(P.paper) : mute(hx(P.paper), 0.6, -0.18);
        for (let k = 0; k < 4; k++) ctx.fillRect(cx - k, cy - 3 + k, 1 + k * 2, 1);
        for (let k = 0; k < 3; k++) ctx.fillRect(cx - 2 + k, cy + 1 + k, 5 - k * 2, 1);
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 06 F12: the absorbent entry mat, ribbed, with a cream border. */
function matTex(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    ctx.fillStyle = hx(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = shade(hx(P.panel), -0.1);
    ctx.fillRect(2, 2, s - 4, s - 4);
    for (let i = 3; i < s - 3; i += 2) {
      ctx.fillStyle = shade(hx(P.panel), -0.16);
      ctx.fillRect(3, i, s - 6, 1);
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 05 F07: burgundy velvet pile — fine noise, no sheen, no pink. */
function velvetTex(): THREE.Texture {
  const r = rng(77);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = hx(P.textile2);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = shade(hx(P.textile2), (r() - 0.55) * 0.08);
      ctx.fillRect(r() * s, r() * s, 1, 1);
    }
  });
}

/** The colours an original abstract cover is allowed to be. */
const COVER = (): string[] => [
  hx(P.panel), hx(P.textile), hx(P.accent), hx(P.paper), hx(P.shadow), hx(P.sky),
  hx(P.wood2), hx(P.leaf), mute(hx(P.accent), 0.6, -0.12), mute(hx(P.sky), 0.7, 0.14),
];

/**
 * Page 07 P02: sixteen original abstract covers, matte card, no logos —
 * circles, bands, arcs and grids in the room's own tokens. A 4 x 4 atlas,
 * so every sleeve in the shop is one material.
 */
function sleeveAtlas(): THREE.Texture {
  const r = rng(1999);
  const cols = COVER();
  const pick = (): string => cols[Math.floor(r() * cols.length)]!;
  const t = canvasTex(256, (ctx) => {
    for (let n = 0; n < 16; n++) {
      const ox = (n % 4) * 64;
      const oy = Math.floor(n / 4) * 64;
      const bg = pick();
      let fg = pick();
      if (fg === bg) fg = hx(P.paper);
      const fg2 = pick();
      ctx.fillStyle = bg;
      ctx.fillRect(ox, oy, 64, 64);
      ctx.fillStyle = fg;
      const kind = n % 8;
      if (kind === 0) {
        ctx.beginPath();
        ctx.arc(ox + 32, oy + 28, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fg2;
        ctx.fillRect(ox + 8, oy + 48, 48, 4);
      } else if (kind === 1) {
        for (let i = 0; i < 5; i++) ctx.fillRect(ox, oy + 8 + i * 11, 64, 5);
      } else if (kind === 2) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = fg;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(ox + 64, oy + 64, 14 + i * 10, Math.PI, Math.PI * 1.5);
          ctx.stroke();
        }
      } else if (kind === 3) {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
          ctx.fillStyle = (i + j) % 2 ? fg : fg2;
          ctx.fillRect(ox + 8 + i * 12, oy + 8 + j * 12, 9, 9);
        }
      } else if (kind === 4) {
        ctx.beginPath();
        ctx.moveTo(ox + 8, oy + 56);
        ctx.lineTo(ox + 32, oy + 10);
        ctx.lineTo(ox + 56, oy + 56);
        ctx.fill();
      } else if (kind === 5) {
        ctx.fillRect(ox + 32, oy, 32, 64);
        ctx.fillStyle = fg2;
        ctx.beginPath();
        ctx.arc(ox + 32, oy + 32, 12, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 6) {
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(ox + 6 + i * 9, oy + 40 - i * 5, 6, 18 + i * 5);
        }
      } else {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.arc(ox + 14 + i * 18, oy + 14 + j * 18, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // The sleeve's own edge, a shade darker, so stacked covers separate.
      ctx.fillStyle = 'rgba(32,28,36,0.35)';
      ctx.fillRect(ox, oy, 64, 1);
      ctx.fillRect(ox, oy, 1, 64);
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
const cell = (n: number): [number, number, number, number] => {
  const i = n % 4;
  const j = Math.floor(n / 4) % 4;
  // Canvas row 0 is the top, UV row 0 is the bottom.
  return [i / 4 + 0.004, 1 - (j + 1) / 4 + 0.004, (i + 1) / 4 - 0.004, 1 - j / 4 - 0.004];
};

/**
 * Page 07 P02's 120 grouped spine strips: a 2 m run of spines, thin and
 * thick, in the cover colours, with the dark gaps between card edges.
 */
function spineTex(): THREE.Texture {
  const r = rng(404);
  const cols = COVER();
  const t = canvasTex(256, (ctx, s) => {
    let x = 0;
    while (x < s) {
      const w = 1 + Math.floor(r() * 3);
      // Lifted a step: inside a shelf the spines only get bounce light,
      // and at the tokens' own values a full shelf read as a dark slab.
      ctx.fillStyle = shade(cols[Math.floor(r() * cols.length)]!, 0.08);
      ctx.fillRect(x, 0, w, s);
      ctx.fillStyle = 'rgba(32,28,36,0.28)';
      ctx.fillRect(x + w, 0, 1, s);
      // A small cream title block on some spines.
      if (r() > 0.6) {
        ctx.fillStyle = hx(P.paper);
        ctx.globalAlpha = 0.5;
        ctx.fillRect(x, s * (0.2 + r() * 0.4), w, 6);
        ctx.globalAlpha = 1;
      }
      x += w + 1;
    }
  });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Sleeve edges seen from above in a bin: card, card, card. */
function edgeTex(): THREE.Texture {
  const r = rng(808);
  const cols = COVER();
  return canvasTex(32, (ctx, s) => {
    for (let y = 0; y < s; y++) {
      ctx.fillStyle = r() > 0.4 ? mute(cols[Math.floor(r() * cols.length)]!, 0.8, -0.04) : hx(P.paper);
      ctx.fillRect(0, y, s, 1);
    }
  });
}

/** Page 08 P07: five original geometric jazz/soul posters. */
function posterTex(n: number): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    const bg = [hx(P.wood), mute(hx(P.paper), 0.6, -0.06), hx(P.textile), hx(P.wood), hx(P.panel)][n]!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hx(P.accent);
    if (n === 0) {
      ctx.beginPath();
      ctx.arc(32, 24, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hx(P.paper);
      for (let i = 0; i < 4; i++) ctx.fillRect(10, 42 + i * 5, 44 - i * 8, 2);
    } else if (n === 1) {
      ctx.fillStyle = hx(P.panel);
      ctx.beginPath();
      ctx.moveTo(10, 56); ctx.lineTo(40, 8); ctx.lineTo(54, 56);
      ctx.fill();
      ctx.fillStyle = hx(P.wood);
      ctx.fillRect(10, 52, 44, 4);
    } else if (n === 2) {
      ctx.strokeStyle = hx(P.accent);
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(32, 32, 6 + i * 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (n === 3) {
      // A horn: bell and lead pipe, as blocks.
      ctx.beginPath();
      ctx.moveTo(14, 40); ctx.lineTo(44, 22); ctx.lineTo(50, 46);
      ctx.fill();
      ctx.fillRect(8, 38, 10, 3);
      ctx.fillStyle = hx(P.paper);
      ctx.fillRect(8, 52, 48, 3);
    } else {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
        ctx.fillStyle = (i * 3 + j) % 4 === 0 ? hx(P.paper) : hx(P.accent);
        ctx.beginPath();
        ctx.arc(14 + i * 12, 10 + j * 11, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 04 A04: enamel sign, original cream lettering, a small record icon. */
function signTex(): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 56;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = hx(P.panel);
  ctx.fillRect(0, 0, 256, 56);
  ctx.strokeStyle = hx(P.paper);
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 248, 48);
  ctx.fillStyle = hx(P.paper);
  ctx.beginPath();
  ctx.arc(30, 28, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hx(P.panel);
  ctx.beginPath();
  ctx.arc(30, 28, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hx(P.paper);
  ctx.font = 'bold 25px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('VINYL & VELVET', 54, 30);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Page 08 P10: the wall clock's cream dial. */
function dialTex(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hx(P.shadow);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const len = i % 3 === 0 ? 6 : 3;
      for (let k = 0; k < len; k++) {
        const rr = 27 - k;
        ctx.fillRect(32 + Math.sin(a) * rr - 1, 32 - Math.cos(a) * rr - 1, 2, 2);
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 07 P03: a dark disc with fine concentric grooves. */
function grooveTex(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.shadow);
    ctx.fillRect(0, 0, s, s);
    for (let rr = 12; rr < 31; rr += 1.5) {
      ctx.strokeStyle = rr % 4.5 < 1.5 ? shade(hx(P.shadow), 0.07) : shade(hx(P.shadow), 0.03);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(32, 32, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The ochre label, with a darker ring and a highlight wedge that
    // shows the disc turning.
    ctx.fillStyle = hx(P.accent);
    ctx.beginPath();
    ctx.arc(32, 32, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(hx(P.accent), -0.15);
    ctx.fillRect(26, 31, 12, 2);
    ctx.fillStyle = 'rgba(179,200,226,0.16)';
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.arc(32, 32, 30, -0.5, -0.25);
    ctx.fill();
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 01: wet brick pavement under blue hour, amber reflections in it. */
function brickTex(): THREE.Texture {
  const r = rng(55);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.shadow);
    ctx.fillRect(0, 0, s, s);
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? 8 : 0;
      for (let col = -1; col < 4; col++) {
        ctx.fillStyle = mute(hx(P.panel), 0.45, -0.17 + (r() - 0.5) * 0.05);
        ctx.fillRect(col * 16 + off + 1, row * 8 + 1, 14, 6);
      }
    }
    // Wet sheen: the sky caught in the puddles.
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = 'rgba(82,106,133,0.32)';
      ctx.fillRect(r() * s, r() * s, 3 + r() * 6, 1);
    }
  });
}

/**
 * Page 01: the dark shopfront opposite, with amber window signs, under a
 * blue-hour sky. One canvas for the whole far side of the street.
 */
function streetTex(): THREE.Texture {
  const r = rng(91);
  const t = canvasTex(128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s * 0.45);
    g.addColorStop(0, '#3e4f66');
    g.addColorStop(1, hx(P.sky));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // The terrace opposite: two storeys of dark brick and render.
    ctx.fillStyle = shade(hx(P.shadow), 0.05);
    ctx.fillRect(0, 34, s, s - 34);
    ctx.fillStyle = mute(hx(P.wood), 0.8, 0.02);
    ctx.fillRect(0, 34, s, 3);
    // Upstairs windows, a few lit, most dark.
    for (let i = 0; i < 10; i++) {
      const lit = r() > 0.65;
      ctx.fillStyle = lit ? 'rgba(255,210,160,0.32)' : 'rgba(82,106,133,0.4)';
      ctx.fillRect(6 + i * 12, 44, 6, 9);
    }
    // Ground-floor shopfronts, glowing amber behind their signs.
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 31;
      ctx.fillStyle = mute(hx(P.wood), 0.6, -0.02);
      ctx.fillRect(x, 66, 28, 30);
      ctx.fillStyle = 'rgba(255,210,160,0.34)';
      ctx.fillRect(x + 2, 76, 18, 18);
      ctx.fillStyle = hx(P.shadow);
      ctx.fillRect(x + 22, 74, 5, 22);
      ctx.fillStyle = 'rgba(207,155,85,0.85)';
      ctx.fillRect(x + 3, 68, 22, 4);
    }
    // Their reflections in the wet pavement, smeared downwards.
    for (let i = 0; i < 4; i++) {
      const x = 6 + i * 31;
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = `rgba(255,210,160,${(0.22 - k * 0.035).toFixed(3)})`;
        ctx.fillRect(x + (k % 2), 98 + k * 4, 14, 3);
      }
    }
    ctx.fillStyle = hx(P.shadow);
    ctx.fillRect(0, 96, s, 2);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A soft round contact shadow, the shape every prop casts on its surface. */
function blobTex(): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = 32;
  cv.height = 32;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A rain droplet trail on the glass: a bright head and a fading tail. */
function dropTex(): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 32;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 32);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------- weather in the shader ---------------------- */

/**
 * Falling streaks, moved entirely in the vertex shader.
 *
 * Each streak is a quad carrying its own seed (x, z, phase, speed); the
 * shader wraps its height through the span with `mod`, so a streak leaving
 * the bottom re-enters at the top without the CPU touching it. That is
 * page 12's "recycle outside bounds" at the cost of one uniform a frame,
 * and it cannot stutter on a long focus session.
 */
function streakMesh(
  count: number,
  r: () => number,
  seed: (i: number) => [number, number, number, number],
  quad: { w: number; h: number },
  span: { y0: number; h: number; slant: number },
  mat: THREE.MeshBasicMaterial,
  uTime: { value: number },
  key: string
): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const seeds: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = seed(i);
    const base = i * 4;
    // A quad in the y-z plane, facing the room through the east glass.
    pos.push(0, 0, -quad.w / 2, 0, 0, quad.w / 2, 0, quad.h, quad.w / 2, 0, quad.h, -quad.w / 2);
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    for (let k = 0; k < 4; k++) seeds.push(...s);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  void r;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4));
  geo.setIndex(idx);
  const uSpan = { value: new THREE.Vector3(span.y0, span.h, span.slant) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms['uTime'] = uTime;
    sh.uniforms['uSpan'] = uSpan;
    sh.vertexShader =
      'attribute vec4 aSeed;\nuniform float uTime;\nuniform vec3 uSpan;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `float vvY = uSpan.x + mod(aSeed.z - uTime * aSeed.w, uSpan.y);
         vec3 transformed = vec3(aSeed.x + position.x, vvY + position.y, aSeed.y + position.z + (vvY - uSpan.x) * uSpan.z);`
      );
  };
  mat.customProgramCacheKey = () => key;
  const me = new THREE.Mesh(geo, mat);
  me.frustumCulled = false;
  return me;
}

/* ------------------------------ furniture ----------------------------- */

type Kit = {
  grain: THREE.Texture;
  walnut: THREE.Texture;
  velvet: THREE.Texture;
  felt: THREE.Texture;
  atlas: THREE.Texture;
  spines: THREE.Texture;
  edges: THREE.Texture;
  r: () => number;
};

/** A tapered square leg, the shape the whole shop's furniture stands on. */
function leg(h: number, top: number, bottom: number, f: Fin, x: number, z: number): THREE.Mesh {
  const g = new THREE.CylinderGeometry(top * 0.707, bottom * 0.707, h, 4);
  g.rotateY(Math.PI / 4);
  return mesh(g, f, x, h / 2, z);
}

/**
 * Page 05 F01: a 1.15 x 0.65 x 0.95 m browsing bin — four angled sleeve
 * compartments, low enough to see faces over, brass top rail. Holds ten of
 * page 07's sleeve fronts and three of its lettered dividers.
 *
 * The compartments run across the width and the sleeves lean back in
 * them; front is +z.
 */
function recordBin(k: Kit, artBase: number, letters: number[]): THREE.Group {
  const g = new THREE.Group();
  const W = 1.15, D = 0.65, H = 0.95, FRONT = 0.7;
  // Plinth, recessed so the bin has a toe kick.
  g.add(box(W - 0.08, 0.08, D - 0.08, P.wood, 0, 0.04, 0));
  // Sides: sloped from the 0.95 back to the 0.7 front, as stacked slabs.
  const prof = new THREE.Shape();
  prof.moveTo(-D / 2, 0.08);
  prof.lineTo(D / 2, 0.08);
  prof.lineTo(D / 2, FRONT);
  prof.lineTo(-D / 2, H);
  prof.lineTo(-D / 2, 0.08);
  for (const sx of [-1, 1]) {
    const sg = new THREE.ExtrudeGeometry(prof, { depth: 0.025, bevelEnabled: false });
    sg.rotateY(-Math.PI / 2);
    sg.translate(sx * (W / 2 - 0.0125) + 0.0125, 0, 0);
    g.add(mesh(sg, tm(k.grain)));
  }
  g.add(pbox(W, H - 0.08, 0.025, k.grain, 0, 0.08 + (H - 0.08) / 2, -D / 2 + 0.0125, 0.6));
  g.add(pbox(W, FRONT - 0.08, 0.025, k.grain, 0, 0.08 + (FRONT - 0.08) / 2, D / 2 - 0.0125, 0.6));
  // The angled floor the sleeves stand on.
  g.add(box(W - 0.05, 0.02, D - 0.05, shade(hx(P.wood2), -0.12), 0, 0.5, 0));
  // Brass: the front top rail and four corner caps.
  g.add(mesh(new THREE.BoxGeometry(W + 0.01, 0.018, 0.03), brass(), 0, FRONT + 0.009, D / 2 - 0.012));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), brass(), sx * (W / 2 - 0.012), sz > 0 ? FRONT : H - 0.01, sz * (D / 2 - 0.012)));
  }
  // Three dividers make four compartments.
  const inner = W - 0.05;
  const cw = inner / 4;
  for (let i = 1; i < 4; i++) g.add(box(0.012, 0.3, D - 0.06, P.wood2, -inner / 2 + i * cw, 0.66, 0));
  const tilt = -0.22;
  let art = artBase;
  for (let c = 0; c < 4; c++) {
    const cx = -inner / 2 + cw * (c + 0.5);
    const stack = new THREE.Group();
    stack.position.set(cx, 0.51, 0.02);
    stack.rotation.x = tilt;
    // The run of sleeves behind the front one, seen as card edges.
    stack.add(abox(cw - 0.022, 0.29, D - 0.17, k.edges, [0, 0, 1, 1], 0, 0.145, -0.05));
    // The front sleeve: full cover facing the browser.
    const front = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.024, 0.29), tm(k.atlas, 0.95));
    remapPlane(front.geometry, cell(art++));
    front.position.set(0, 0.145, (D - 0.17) / 2 - 0.05 + 0.003);
    stack.add(front);
    // And one or two lifted behind it, their upper art showing (page 07:
    // ten sleeve fronts a bin, four in front and six lifted).
    const lifted = c < 2 ? 2 : 1;
    for (let l = 0; l < lifted; l++) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.026, 0.29, 0.004), tm(k.atlas, 0.95));
      remapBoxFront(sl.geometry, cell(art++));
      sl.position.set(0, 0.145 + 0.05 + l * 0.035, (D - 0.17) / 2 - 0.09 - l * 0.08);
      stack.add(sl);
    }
    g.add(stack);
  }
  // Page 07 P06: the lettered divider tabs, top edge 3 cm above the sleeves.
  for (const [i, letter] of letters.entries()) {
    const cx = -inner / 2 + cw * (i + 0.5) + cw * 0.18;
    const tab = new THREE.Group();
    tab.position.set(cx, 0.51, 0.02);
    tab.rotation.x = tilt;
    tab.add(box(cw * 0.5, 0.32, 0.003, P.paper, 0, 0.16, 0.02));
    // The mark on the tab: a dark letter block.
    tab.add(box(0.02 + (letter % 3) * 0.008, 0.016, 0.001, P.shadow, 0, 0.302, 0.022));
    g.add(tab);
  }
  return g;
}

/** Map a PlaneGeometry's 0-1 UVs onto one atlas cell. */
function remapPlane(geo: THREE.BufferGeometry, r: [number, number, number, number]): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
}
/** A thin box: cover on its front face, plain card everywhere else. */
function remapBoxFront(geo: THREE.BufferGeometry, r: [number, number, number, number]): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry faces are +x, -x, +y, -y, +z, -z, four vertices each.
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (face === 4) uv.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]));
    else uv.setXY(i, r[0] + 0.01, r[3] - 0.01);
  }
}

/**
 * Page 06 F11: a 1.4 x 0.35 x 2.1 m album shelf — five shelves of
 * vertical LPs in grouped runs, one face-out sleeve on some rows, and a
 * cream label on each shelf edge. Front is +z.
 */
function albumShelf(k: Kit, artBase: number): THREE.Group {
  const g = new THREE.Group();
  const W = 1.4, D = 0.35, H = 2.1;
  for (const sx of [-1, 1]) g.add(pbox(0.035, H, D, k.walnut, sx * (W / 2 - 0.0175), H / 2, 0, 0.6));
  g.add(pbox(W, 0.04, D + 0.02, k.walnut, 0, H - 0.02, 0.01, 0.6));
  g.add(box(W - 0.07, 0.08, D - 0.04, shade(hx(P.wood), -0.06), 0, 0.04, 0.0));
  // The back in parchment, so the runs read against it rather than vanish.
  g.add(box(W - 0.06, H - 0.1, 0.015, shade(hx(P.wall), -0.12), 0, H / 2, -D / 2 + 0.008));
  const r = k.r;
  for (let s = 0; s < 5; s++) {
    const y = 0.08 + s * 0.4;
    g.add(pbox(W - 0.07, 0.025, D - 0.02, k.walnut, 0, y + 0.0125, 0.0, 0.6));
    // Page 06: the shelf's paper tone is its labels.
    g.add(box(0.12, 0.02, 0.002, P.paper, -W / 2 + 0.2 + r() * 0.8, y + 0.012, D / 2 - 0.01));
    // Grouped spine runs, filling about 85% of the shelf.
    let x = -W / 2 + 0.05;
    const end = W / 2 - 0.05;
    const faceOut = s % 2 === 1;
    while (x < end - 0.08) {
      const run = Math.min(end - x, 0.18 + r() * 0.34);
      if (faceOut && x > 0.1 && x < 0.3) {
        // A face-out sleeve, standing on the shelf against the run.
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.315, 0.315, 0.006), tm(k.atlas, 0.95));
        remapBoxFront(sl.geometry, cell(artBase + s));
        sl.position.set(x + 0.16, y + 0.025 + 0.158, D / 2 - 0.06);
        sl.rotation.x = -0.12;
        g.add(sl);
        x += 0.34;
        continue;
      }
      const u0 = r() * 0.7;
      g.add(abox(run, 0.305 + r() * 0.012, D - 0.06, k.spines, [u0, 0, u0 + run / 2, 1], x + run / 2, y + 0.025 + 0.155, 0.0));
      x += run + 0.02 + r() * 0.05;
      // The last record of some runs leans into the gap.
      if (r() > 0.7 && x < end - 0.1) {
        const lean = abox(0.012, 0.31, D - 0.06, k.spines, [u0, 0, u0 + 0.02, 1], x - 0.01, y + 0.025 + 0.15, 0.0);
        lean.rotation.z = -0.22;
        g.add(lean);
        x += 0.05;
      }
    }
  }
  return g;
}

/**
 * Page 05 F05: a 0.47 x 0.5 x 0.85 m bentwood desk chair — turned legs,
 * a steam-bent hoop back, the leg ring under the seat, and a teal fabric
 * pad with a seam and a pale edge. Front is +z; the sitter faces +z.
 */
function deskChair(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 0.47, D = 0.5, SEAT = 0.44;
  const frame = P.wood;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, SEAT, 8), finish(frame));
    l.position.set(sx * (W / 2 - 0.05), SEAT / 2, sz * (D / 2 - 0.05));
    l.rotation.z = sx * -0.04;
    l.rotation.x = sz * 0.04;
    g.add(l);
  }
  // Seat ring and the leg ring, the bentwood signature.
  g.add(mesh(new THREE.TorusGeometry(0.205, 0.016, 6, 22), frame, 0, SEAT - 0.012, 0).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.TorusGeometry(0.19, 0.008, 5, 22), frame, 0, 0.17, 0).rotateX(Math.PI / 2));
  g.add(cyl(0.2, 0.2, 0.025, 20, frame, 0, SEAT - 0.012, 0));
  // Page 05: teal fabric pad, a seam and a 1-2 px edge highlight.
  g.add(cyl(0.19, 0.195, 0.04, 20, cloth(P.textile), 0, SEAT + 0.02, 0.0));
  g.add(cyl(0.17, 0.17, 0.006, 20, cloth(shade(hx(P.textile), 0.05)), 0, SEAT + 0.041, 0.0));
  g.add(mesh(new THREE.TorusGeometry(0.192, 0.004, 4, 22), cloth(shade(hx(P.textile), -0.06)), 0, SEAT + 0.02, 0).rotateX(Math.PI / 2));
  // Back legs rise into the hoop.
  for (const sx of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.42, 8), finish(frame));
    st.position.set(sx * 0.17, SEAT + 0.2, -D / 2 + 0.05);
    st.rotation.x = -0.1;
    g.add(st);
  }
  const hoop = mesh(new THREE.TorusGeometry(0.17, 0.014, 6, 18, Math.PI), frame, 0, SEAT + 0.4, -D / 2 + 0.02);
  hoop.rotation.x = -0.1;
  g.add(hoop);
  // Inner bent splat.
  const splat = mesh(new THREE.TorusGeometry(0.11, 0.01, 5, 14, Math.PI), frame, 0, SEAT + 0.3, -D / 2 + 0.03);
  splat.rotation.x = -0.1;
  g.add(splat);
  g.add(box(0.36, 0.02, 0.02, frame, 0, SEAT + 0.2, -D / 2 + 0.035));
  void k;
  return g;
}

/**
 * Page 05 F04: a 0.95 x 0.60 x 0.75 m window desk — rounded top, apron,
 * a drawer with a brass pull, black cable grommet. Page 08's brass lamp is
 * placed on it separately. Front (sitter side) is +z.
 */
function windowDesk(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 0.95, D = 0.6, H = 0.75;
  g.add(rbox(W, 0.035, D, 0.012, tm(k.grain), 0, H - 0.0175, 0));
  g.add(pbox(W - 0.08, 0.08, D - 0.08, k.grain, 0, H - 0.075, -0.0, 0.6));
  g.add(box(0.36, 0.06, 0.01, shade(hx(P.wood2), -0.08), 0.18, H - 0.075, D / 2 - 0.035));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.012, 0.012), brass(), 0.18, H - 0.075, D / 2 - 0.026));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(leg(H - 0.035, 0.045, 0.03, tm(k.grain), sx * (W / 2 - 0.05), sz * (D / 2 - 0.05)));
    g.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 8), brass(), sx * (W / 2 - 0.05), 0.01, sz * (D / 2 - 0.05)));
  }
  // The grommet, back left.
  g.add(cyl(0.03, 0.03, 0.006, 14, P.shadow, -W / 2 + 0.12, H + 0.002, -D / 2 + 0.1));
  g.add(cyl(0.02, 0.02, 0.007, 12, shade(hx(P.shadow), -0.02), -W / 2 + 0.12, H + 0.003, -D / 2 + 0.1));
  return g;
}

/**
 * Page 08 P10: a brass task lamp — weighted base, two-section arm, a
 * conical shade with a cream inner and a warm bulb. Placed on desks.
 */
function taskLamp(): { group: THREE.Group; bulb: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(cyl(0.07, 0.078, 0.022, 18, brass(), 0, 0.011, 0));
  g.add(cyl(0.012, 0.012, 0.01, 8, P.shadow, 0.03, 0.026, 0.03));
  const a1 = cyl(0.008, 0.008, 0.3, 8, brass(), 0, 0.17, 0);
  a1.rotation.z = 0.18;
  g.add(a1);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), brass()).translateX(-0.027).translateY(0.315));
  const a2 = cyl(0.007, 0.007, 0.24, 8, brass(), 0.07, 0.36, 0);
  a2.rotation.z = -1.05;
  g.add(a2);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.085, 0.13, 16, 1, true), brass());
  sh.position.set(0.18, 0.35, 0);
  sh.rotation.z = 0.5;
  g.add(sh);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.08, 0.12, 16, 1, true), matte({ color: P.paper, side: THREE.BackSide }));
  inner.position.copy(sh.position);
  inner.rotation.copy(sh.rotation);
  g.add(inner);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 10, 8),
    new THREE.MeshBasicMaterial({ color: P.warm })
  );
  bulb.position.set(0.2, 0.32, 0);
  g.add(bulb);
  return { group: g, bulb };
}

/**
 * Page 05 F06: a 3.2 x 1.12 x 0.75 m walnut shared table for six — a
 * thick rounded top, six tapered legs, stretchers, and the centred cable
 * channel with brass edges and three power modules.
 */
function sharedTable(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 3.2, D = 1.12, H = 0.75;
  g.add(rbox(W, 0.045, D, 0.016, tm(k.walnut), 0, H - 0.0225, 0));
  g.add(pbox(W - 0.14, 0.09, D - 0.14, k.walnut, 0, H - 0.09, 0, 0.6));
  for (const lx of [-W / 2 + 0.09, 0, W / 2 - 0.09]) for (const sz of [-1, 1]) {
    g.add(leg(H - 0.045, 0.065, 0.045, tm(k.walnut), lx, sz * (D / 2 - 0.09)));
  }
  g.add(box(W - 0.2, 0.035, 0.035, P.wood, 0, 0.16, 0));
  for (const lx of [-W / 2 + 0.09, 0, W / 2 - 0.09]) g.add(box(0.035, 0.035, D - 0.2, P.wood, lx, 0.16, 0));
  // The cable channel: a dark slot down the middle, edged in brass.
  g.add(box(W - 0.5, 0.004, 0.07, P.shadow, 0, H + 0.001, 0));
  for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(W - 0.5, 0.006, 0.01), brass(), 0, H + 0.002, sz * 0.04));
  for (const mx of [-1.05, 0, 1.05]) {
    g.add(box(0.16, 0.012, 0.06, mute(hx(P.shadow), 1, 0.08), mx, H + 0.006, 0));
    for (const px of [-0.04, 0.04]) g.add(box(0.025, 0.004, 0.025, P.paper, mx + px, H + 0.013, 0));
  }
  return g;
}

/**
 * Page 06 F07: a 0.8 x 0.83 x 0.9 m velvet armchair — burgundy pile,
 * rolled arms, a loose seat cushion with piping, a tufted back and short
 * walnut legs. Front is +z.
 */
function armchair(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 0.8, D = 0.83, H = 0.9;
  const vel = tm(k.velvet, 0.98);
  const pipe = cloth(shade(hx(P.textile2), -0.07));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(leg(0.14, 0.045, 0.03, P.wood, sx * (W / 2 - 0.07), sz * (D / 2 - 0.07)));
  }
  g.add(rbox(W, 0.22, D, 0.05, vel, 0, 0.14 + 0.11, 0));
  // Loose seat cushion and its piping.
  g.add(rbox(W - 0.24, 0.11, D - 0.2, 0.045, vel, 0, 0.36 + 0.055, 0.06));
  for (const sz of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, W - 0.26, 6), pipe, 0, 0.415, 0.06 + sz * (D - 0.22) / 2).rotateZ(Math.PI / 2));
  // Back, slightly raked, with two tufting buttons.
  const back = rbox(W - 0.06, H - 0.32, 0.18, 0.06, vel, 0, 0.32 + (H - 0.32) / 2, -D / 2 + 0.1);
  back.rotation.x = -0.12;
  g.add(back);
  for (const bx of [-0.15, 0.15]) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), pipe).translateX(bx).translateY(0.7).translateZ(-D / 2 + 0.215));
  // Rolled arms: a block and a bolster along its top.
  for (const sx of [-1, 1]) {
    const ax = sx * (W / 2 - 0.07);
    g.add(rbox(0.14, 0.26, D - 0.06, 0.04, vel, ax, 0.36 + 0.13, 0.0));
    g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, D - 0.08, 12), vel, ax + sx * 0.005, 0.62, 0.0).rotateX(Math.PI / 2));
    g.add(mesh(new THREE.TorusGeometry(0.075, 0.006, 4, 14), pipe, ax + sx * 0.005, 0.62, (D - 0.08) / 2));
  }
  return g;
}

/**
 * Page 06 F08: a headphone booth — 0.95 x 0.72 m desk, a padded 0.5 m
 * stool, 0.45 m padded side baffles, a felt back, and page 07's P05
 * headphones on a hook with a coiled cable to the booth jack. Front
 * (sitter side) is +z.
 */
function headphoneBooth(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 0.95, D = 0.72, H = 0.75;
  g.add(rbox(W, 0.035, D, 0.012, tm(k.grain), 0, H - 0.0175, 0));
  g.add(pbox(W - 0.06, 0.06, D - 0.06, k.grain, 0, H - 0.065, 0, 0.6));
  // Side panels down to the floor, and the padded baffles above the desk.
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.03);
    g.add(pbox(0.05, H, D + 0.04, k.grain, x, H / 2, 0, 0.6));
    g.add(rbox(0.07, 0.45, D + 0.04, 0.025, cloth(P.textile), x, H + 0.225, 0));
    // A stitched seam down each baffle.
    g.add(box(0.072, 0.4, 0.006, shade(hx(P.textile), -0.07), x, H + 0.225, 0.0));
    g.add(box(0.06, 0.02, D + 0.05, P.wood2, x, H + 0.46, 0));
  }
  // Felt back panel on the wall side.
  g.add(pbox(W + 0.1, 0.62, 0.03, k.felt, 0, H + 0.31, -D / 2 - 0.0, 0.5));
  // The jack plate and the hook on the left baffle.
  g.add(box(0.07, 0.02, 0.04, P.shadow, -W / 2 + 0.1, H + 0.01, -D / 2 + 0.08));
  g.add(mesh(new THREE.BoxGeometry(0.01, 0.06, 0.012), brass(), -W / 2 + 0.01, H + 0.33, -0.05));
  // Headphones hanging on the hook: burgundy band, dark cups.
  const hp = new THREE.Group();
  hp.position.set(-W / 2 + 0.03, H + 0.25, -0.05);
  hp.rotation.y = Math.PI / 2;
  hp.add(mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16, Math.PI), cloth(P.textile2)));
  for (const sx of [-1, 1]) {
    hp.add(cyl(0.035, 0.035, 0.03, 14, P.shadow, sx * 0.075, -0.01, 0).rotateZ(Math.PI / 2));
    hp.add(cyl(0.03, 0.03, 0.012, 12, mute(hx(P.shadow), 1, 0.06), sx * 0.058, -0.01, 0).rotateZ(Math.PI / 2));
  }
  g.add(hp);
  // The coiled cable down to the jack.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = t * Math.PI * 18;
    pts.push(new THREE.Vector3(
      -W / 2 + 0.06 + Math.cos(a) * 0.012 + t * 0.04,
      H + 0.2 - t * 0.19,
      -0.05 + Math.sin(a) * 0.012 - t * 0.17
    ));
  }
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0035, 4), P.shadow));
  // The padded stool: walnut legs, teal cushion, piping.
  const st = new THREE.Group();
  st.position.set(0, 0, D / 2 + 0.25);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const l = cyl(0.014, 0.011, 0.42, 8, P.wood2, Math.cos(a) * 0.15, 0.21, Math.sin(a) * 0.15);
    l.rotation.set(Math.sin(a) * 0.06, 0, -Math.cos(a) * 0.06);
    st.add(l);
  }
  st.add(mesh(new THREE.TorusGeometry(0.15, 0.008, 5, 18), P.wood2, 0, 0.16, 0).rotateX(Math.PI / 2));
  st.add(cyl(0.2, 0.19, 0.02, 20, P.wood2, 0, 0.42, 0));
  st.add(cyl(0.2, 0.2, 0.05, 20, cloth(P.textile), 0, 0.455, 0));
  st.add(mesh(new THREE.TorusGeometry(0.2, 0.005, 4, 22), cloth(shade(hx(P.textile), -0.07)), 0, 0.455, 0).rotateX(Math.PI / 2));
  g.add(st);
  return g;
}

/**
 * Page 06 F09: a 1.15 x 0.52 x 0.75 m quiet desk — individual writing
 * surface, panel ends, a shallow drawer with a brass pull and brass
 * sabots. Front (sitter side) is +z.
 */
function quietDesk(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 1.15, D = 0.52, H = 0.75;
  g.add(rbox(W, 0.032, D, 0.012, tm(k.grain), 0, H - 0.016, 0));
  for (const sx of [-1, 1]) {
    g.add(pbox(0.04, H - 0.032, D - 0.04, k.grain, sx * (W / 2 - 0.04), (H - 0.032) / 2, 0, 0.6));
    g.add(mesh(new THREE.BoxGeometry(0.046, 0.025, D - 0.03), brass(), sx * (W / 2 - 0.04), 0.0125, 0));
  }
  g.add(pbox(W - 0.12, 0.07, D - 0.06, k.grain, 0, H - 0.067, 0, 0.6));
  g.add(box(0.5, 0.05, 0.01, shade(hx(P.wood2), -0.08), 0, H - 0.067, D / 2 - 0.025));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.012, 0.012), brass(), 0, H - 0.067, D / 2 - 0.016));
  // A modesty panel at the back so the wall does not show between legs.
  g.add(pbox(W - 0.12, 0.34, 0.02, k.grain, 0, H - 0.27, -D / 2 + 0.04, 0.6));
  return g;
}

/**
 * Page 05 F02: a 2.3 x 0.65 x 0.96 m walnut cash counter — fluted front,
 * brass foot rail and top edge, POS on the left, wrapped-purchase shelf
 * on the right. Front (customer side) is +z.
 */
function cashCounter(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 2.3, D = 0.65, H = 0.96;
  g.add(box(W - 0.1, 0.08, D - 0.12, shade(hx(P.wood), -0.05), 0, 0.04, -0.02));
  g.add(pbox(W - 0.04, H - 0.12, D - 0.06, k.walnut, 0, 0.08 + (H - 0.12) / 2, 0, 0.6));
  // Fluting: vertical battens on the customer face.
  for (let i = 0; i < 38; i++) {
    const x = -W / 2 + 0.06 + i * ((W - 0.12) / 37);
    g.add(cyl(0.011, 0.011, H - 0.2, 6, P.wood, x, 0.1 + (H - 0.2) / 2, D / 2 - 0.02));
  }
  g.add(rbox(W + 0.04, 0.045, D + 0.04, 0.012, tm(k.walnut), 0, H - 0.0225, 0));
  g.add(mesh(new THREE.BoxGeometry(W + 0.05, 0.012, 0.012), brass(), 0, H - 0.04, D / 2 + 0.022));
  // Foot rail on brass brackets.
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, W - 0.1, 10), brass(), 0, 0.17, D / 2 + 0.09).rotateZ(Math.PI / 2));
  for (const x of [-0.9, 0, 0.9]) g.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.1), brass(), x, 0.17, D / 2 + 0.04));
  // The POS, left from the customer: base, tilted screen, card reader.
  g.add(rbox(0.26, 0.05, 0.22, 0.01, P.shadow, -0.75, H + 0.025, -0.05));
  const scr = rbox(0.28, 0.2, 0.025, 0.008, P.shadow, -0.75, H + 0.17, -0.1);
  scr.rotation.x = -0.32;
  g.add(scr);
  const glow = box(0.24, 0.16, 0.002, mute(hx(P.sky), 0.6, 0.06), -0.75, H + 0.172, -0.085);
  glow.rotation.x = -0.32;
  g.add(glow);
  g.add(rbox(0.07, 0.025, 0.12, 0.006, P.shadow, -0.45, H + 0.0125, 0.1));
  // The wrapped-purchase shelf, right: a two-tier walnut riser with
  // paper-wrapped parcels tied in string.
  g.add(pbox(0.5, 0.025, 0.3, k.walnut, 0.75, H + 0.16, -0.12, 0.6));
  for (const sx of [-1, 1]) g.add(pbox(0.025, 0.16, 0.3, k.walnut, 0.75 + sx * 0.24, H + 0.08, -0.12, 0.6));
  const parcels: [number, number, number, number, number][] = [
    [0.64, H + 0.02, -0.12, 0.33, 0.04], [0.82, H + 0.02, -0.12, 0.33, 0.035],
    [0.7, H + 0.2, -0.12, 0.33, 0.03], [0.86, H + 0.192, -0.1, 0.2, 0.06],
  ];
  for (const [x, y, z, w, h] of parcels) {
    g.add(rbox(w * 0.5, h, w * 0.85, 0.006, P.paper, x, y + h / 2, z));
    g.add(box(w * 0.5 + 0.002, h + 0.002, 0.006, P.wood2, x, y + h / 2, z));
  }
  return g;
}

/**
 * Page 05 F03: a 1.5 x 0.48 x 0.83 m turntable credenza — isolation feet,
 * a back cable channel, two sliding doors and an open record bay. Front
 * is +z (staff side).
 */
function credenza(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 1.5, D = 0.48, H = 0.83;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(cyl(0.035, 0.022, 0.06, 12, P.shadow, sx * (W / 2 - 0.08), 0.03, sz * (D / 2 - 0.07)));
  }
  g.add(rbox(W, H - 0.06, D, 0.012, tm(k.grain), 0, 0.06 + (H - 0.06) / 2, 0));
  // Open record bay on the left with records in it, doors on the right.
  g.add(box(0.5, H - 0.2, 0.02, shade(hx(P.wood2), -0.2), -0.45, 0.13 + (H - 0.2) / 2, D / 2 - 0.08));
  g.add(abox(0.44, 0.31, 0.3, k.spines, [0.1, 0, 0.32, 1], -0.45, 0.13 + 0.16, 0.05));
  for (const dx of [0.14, 0.52]) {
    g.add(pbox(0.36, H - 0.18, 0.015, k.grain, dx, 0.12 + (H - 0.18) / 2, D / 2 + 0.005, 0.6));
    g.add(mesh(new THREE.BoxGeometry(0.01, 0.12, 0.012), brass(), dx + (dx < 0.3 ? 0.15 : -0.15), 0.12 + (H - 0.18) / 2, D / 2 + 0.014));
  }
  // The back cable channel, and cables dropping into it.
  g.add(box(W - 0.1, 0.05, 0.05, P.shadow, 0, H - 0.08, -D / 2 - 0.02));
  for (const cx of [-0.2, 0.05, 0.3]) g.add(cyl(0.005, 0.005, 0.18, 5, P.shadow, cx, H - 0.02, -D / 2 - 0.005));
  return g;
}

/**
 * Page 04 A06: 2.8 x 2.2 m felt-backed vertical walnut slats behind the
 * turntable. No foam pyramids. Built facing +z.
 */
function acousticWall(k: Kit): THREE.Group {
  const g = new THREE.Group();
  const W = 2.8, H = 2.2;
  g.add(pbox(W, H, 0.02, k.felt, 0, H / 2, 0, 0.5));
  const n = 40;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 0.035 + (i * (W - 0.07)) / (n - 1);
    g.add(pbox(0.032, H, 0.028, k.walnut, x, H / 2, 0.024, 0.6));
  }
  g.add(pbox(W + 0.06, 0.04, 0.06, k.walnut, 0, H + 0.02, 0.02, 0.6));
  g.add(pbox(W + 0.06, 0.04, 0.06, k.walnut, 0, -0.02, 0.02, 0.6));
  return g;
}

/**
 * Page 07 P04: a 22 x 28 x 38 cm wood speaker with a charcoal woven
 * grille. The grille is returned so page 12's AN05 can move it.
 */
function speaker(k: Kit): { group: THREE.Group; grille: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(rbox(0.22, 0.38, 0.28, 0.012, tm(k.grain), 0, 0.19, 0));
  const grille = rbox(0.19, 0.34, 0.012, 0.006, cloth(shade(hx(P.shadow), 0.04)), 0, 0.19, 0.137);
  g.add(grille);
  for (const sx of [-1, 1]) g.add(cyl(0.008, 0.008, 0.012, 6, P.shadow, sx * 0.08, 0.006, 0.1));
  return { group: g, grille };
}

/**
 * Page 07 P01 and P03: a 42 x 33 cm walnut plinth, 30 cm black platter,
 * the playing record with its ochre label, a silver tonearm and a clear
 * hinged dust cover. Returns the moving parts for AN03 and AN04.
 */
function turntable(k: Kit): {
  group: THREE.Group; platter: THREE.Group; arm: THREE.Group; cover: THREE.Mesh; dot: THREE.Mesh;
} {
  const g = new THREE.Group();
  g.add(rbox(0.42, 0.07, 0.33, 0.01, tm(k.grain), 0, 0.035, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.018, 0.018, 0.015, 10, P.shadow, sx * 0.18, -0.006, sz * 0.13));
  g.add(box(0.4, 0.004, 0.31, P.shadow, 0, 0.072, 0));
  const platter = new THREE.Group();
  platter.position.set(-0.04, 0.074, 0);
  platter.add(cyl(0.15, 0.15, 0.018, 36, P.shadow, 0, 0.009, 0));
  // Page 07 P03: a 30 cm disc, fine grooves, ochre label.
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.149, 40), surface({ map: grooveTex(), color: 0xffffff, roughness: 0.55 }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.0195;
  platter.add(disc);
  g.add(platter);
  // The spindle stays still while the disc turns round it.
  g.add(cyl(0.004, 0.004, 0.03, 6, mute(hx(P.cool), 0.25, 0.05), -0.04, 0.1, 0));
  // Silver tonearm on its pivot, back right.
  const silver = surface({ color: mute(hx(P.cool), 0.25, 0.05), metalness: 0.4, roughness: 0.4 });
  g.add(cyl(0.02, 0.022, 0.03, 12, silver, 0.15, 0.087, -0.09));
  const arm = new THREE.Group();
  arm.position.set(0.15, 0.1, -0.09);
  const tube = cyl(0.0045, 0.0045, 0.24, 6, silver, 0, 0, 0.12);
  tube.rotation.x = Math.PI / 2;
  arm.add(tube);
  arm.add(box(0.018, 0.012, 0.03, P.shadow, 0, -0.006, 0.245));
  arm.add(cyl(0.012, 0.012, 0.03, 10, silver, 0, 0, -0.03).rotateX(Math.PI / 2));
  arm.rotation.y = 0.42;
  g.add(arm);
  // Page 14: a tiny steady amber dot, no pulsing.
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: P.accent }));
  dot.position.set(0.17, 0.045, 0.166);
  g.add(dot);
  // Clear hinged dust cover, propped open at the back.
  const cover = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.08, 0.33),
    new THREE.MeshStandardMaterial({ color: P.cool, transparent: true, opacity: 0.16, roughness: 0.15, depthWrite: false })
  );
  cover.geometry.translate(0, 0.04, 0.165);
  cover.position.set(0, 0.075, -0.165);
  cover.rotation.x = -1.15;
  g.add(cover);
  return { group: g, platter, arm, cover, dot };
}

/**
 * Page 08 P11: a rubber plant in a matte ceramic pot — glossy leathery
 * leaves on a few stems, in the leaf token, the pot in deep teal.
 */
function rubberPlant(r: () => number, height: number): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.LatheGeometry(
    [new THREE.Vector2(0.11, 0), new THREE.Vector2(0.15, 0.02), new THREE.Vector2(0.17, 0.3), new THREE.Vector2(0.18, 0.32), new THREE.Vector2(0.16, 0.33)],
    18
  );
  g.add(mesh(pot, matte({ color: P.textile })));
  g.add(cyl(0.155, 0.155, 0.02, 16, P.wood, 0, 0.31, 0));
  const leafMat = surface({ color: P.leaf, roughness: 0.55 });
  const leafDark = surface({ color: shade(hx(P.leaf), -0.08), roughness: 0.55 });
  const leafGeo = new THREE.SphereGeometry(1, 8, 5);
  leafGeo.scale(0.05, 0.008, 0.11);
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2 + r();
    const top = height * (0.75 + r() * 0.25);
    const sx = Math.cos(a) * 0.04;
    const sz = Math.sin(a) * 0.04;
    const stem = cyl(0.008, 0.011, top - 0.3, 6, P.wood2, sx, 0.3 + (top - 0.3) / 2, sz);
    g.add(stem);
    const leaves = 6 + Math.floor(r() * 3);
    for (let l = 0; l < leaves; l++) {
      const y = 0.45 + (l / leaves) * (top - 0.45);
      const la = a + l * 2.4;
      const lf = new THREE.Mesh(leafGeo, l % 2 ? leafMat : leafDark);
      lf.position.set(sx + Math.cos(la) * 0.09, y, sz + Math.sin(la) * 0.09);
      lf.rotation.set(0.5 * Math.sin(la), -la + Math.PI / 2, -0.55);
      g.add(lf);
    }
  }
  return g;
}

/** A stack of things a seat studies with: page 08 P08 and P12. */
function deskKit(r: () => number): THREE.Group {
  const g = new THREE.Group();
  // A shallow teal tray.
  g.add(rbox(0.34, 0.014, 0.25, 0.005, P.textile, 0, 0.007, 0));
  for (const sz of [-1, 1]) g.add(box(0.34, 0.012, 0.008, shade(hx(P.textile), -0.05), 0, 0.016, sz * 0.121));
  // Open notebook: two cream pages either side of a spine.
  const nb = new THREE.Group();
  nb.position.set(0, 0.016, 0);
  nb.rotation.y = (r() - 0.5) * 0.25;
  for (const sx of [-1, 1]) {
    const p = box(0.135, 0.008, 0.19, P.paper, sx * 0.07, 0.006, 0);
    p.rotation.z = sx * -0.04;
    nb.add(p);
    // Faint ruled lines.
    for (let i = 0; i < 5; i++) nb.add(box(0.1, 0.001, 0.003, mute(hx(P.sky), 0.4, 0.25), sx * 0.072, 0.011 + 0.003, -0.06 + i * 0.03));
  }
  nb.add(box(0.008, 0.006, 0.19, P.textile2, 0, 0.004, 0));
  g.add(nb);
  // A pencil, mustard with a dark tip.
  const pc = cyl(0.004, 0.004, 0.16, 6, P.accent, 0.12, 0.022, 0.03);
  pc.rotation.set(Math.PI / 2, 0, 0.3);
  g.add(pc);
  return g;
}

/* ------------------------------- build ------------------------------- */

export function buildVinyl(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  const glaze: THREE.Mesh[] = [];
  /** Objects whose meshes belong to one wall's fade group, by side. */
  const shellOf = new Map<THREE.Object3D, string>();
  /** Things that move or fade on their own, never baked. */
  const keep = new Set<THREE.Object3D>();
  const r = rng(0x5eed);
  const lamp = theme.light.lantern;

  /** Walking collider: short on purpose, see the file header. */
  const solid = (cx: number, cz: number, w: number, d: number): void =>
    colliderAt(colliders, cx, 0.2, cz, w, 0.4, d);
  const place = (o: THREE.Object3D, x: number, z: number, ry = 0, y = 0, side?: string): THREE.Object3D => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    group.add(o);
    if (side) shellOf.set(o, side);
    return o;
  };
  const wall = (o: THREE.Object3D, side: string): THREE.Object3D => {
    group.add(o);
    shellOf.set(o, side);
    return o;
  };
  /** A glass or exterior member that fades with the named wall. */
  const glass = (me: THREE.Mesh, side: string): THREE.Mesh => {
    me.userData['glazeSide'] = side;
    glaze.push(me);
    if (!me.parent) group.add(me);
    return me;
  };
  /** Page 14's lamp colour, lifted so a point light is not merely dim. */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.74, hsl.l));
  };

  /* -------------------------- contact shadows ------------------------- */

  /**
   * Page 14: shadow tint #201C24 at 18-32% for floor contacts. The game
   * renders without a shadow map, so every contact is authored: one soft
   * blob per footprint, all merged into one mesh per wall group so a
   * faded wall takes its furniture's shadows with it.
   */
  const blob = blobTex();
  const shadowGeo = new Map<string, THREE.BufferGeometry[]>();
  const shadowAt = (x: number, z: number, w: number, d: number, side = 'room', y = 0.004, ry = 0): void => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.rotateY(ry);
    g.translate(x, y, z);
    const list = shadowGeo.get(side) ?? [];
    list.push(g);
    shadowGeo.set(side, list);
  };

  /* ---------------------------- textures ------------------------------ */

  const k: Kit = {
    grain: grainTex(P.wood2, 3),
    walnut: grainTex(P.wood, 4),
    velvet: velvetTex(),
    felt: feltTex(P.textile, 11),
    atlas: sleeveAtlas(),
    spines: spineTex(),
    edges: edgeTex(),
    r,
  };
  const plaster = plasterTex();
  const dado = dadoTex();
  const floorT = floorTex();

  /* ---------------------- A03 floor and A07 ceiling -------------------- */

  group.add(pbox(HX * 2 + TW * 2, 0.1, HZ * 2 + TW * 2, floorT, 0, -0.05, 0, 1.44));
  // Faint heel wear on the boards inside the door (page 04 A03).
  {
    const wear = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.4),
      new THREE.MeshBasicMaterial({ map: blob, color: P.wood2, transparent: true, opacity: 0.16, depthWrite: false })
    );
    wear.rotation.x = -Math.PI / 2;
    wear.position.set(DOOR_X + 0.2, 0.002, HZ - 0.9);
    group.add(wear);
  }
  // Ceiling slab and the exposed dark beams, running east-west so the
  // counter pendants hang from one (page 04 A07: anchored to beams).
  wall(pbox(HX * 2 + TW * 2, 0.12, HZ * 2 + TW * 2, plaster, 0, CEIL + 0.06, 0, 1.2), 'up');
  const BEAM_Z = [-2.7, -0.9, 0.9, 2.7];
  for (const bz of BEAM_Z) wall(pbox(HX * 2, 0.22, 0.16, k.walnut, 0, CEIL - 0.11, bz, 0.6), 'up');
  // Cornice where the walls meet the ceiling.
  for (const sz of [-1, 1]) wall(box(HX * 2, 0.06, 0.06, P.wood, 0, CEIL - 0.03, sz * (HZ - 0.03)), 'up');
  for (const sx of [-1, 1]) wall(box(0.06, 0.06, HZ * 2, P.wood, sx * (HX - 0.03), CEIL - 0.03, 0), 'up');

  /* --------------------------- A02 the walls --------------------------- */

  /**
   * One wall run: cream plaster to the ceiling, the burgundy dado to
   * 1.05 m, a narrow walnut cap rail and skirting. `lo`/`hi` give the
   * vertical extent, so the pieces round an opening reuse it.
   */
  const run = (side: string, axis: 'x' | 'z', at: number, from: number, to: number, lo = 0, hi = CEIL, dadoTop = DADO): void => {
    const len = to - from;
    if (len < 0.01) return;
    const mid = (from + to) / 2;
    const inward = at < 0 ? 1 : -1;
    const wx = axis === 'x' ? mid : at - inward * (TW / 2);
    const wz = axis === 'x' ? at - inward * (TW / 2) : mid;
    const [w, d] = axis === 'x' ? [len, TW] : [TW, len];
    wall(pbox(w, hi - lo, d, plaster, wx, (lo + hi) / 2, wz, 1.2), side);
    if (lo < dadoTop) {
      const top = Math.min(hi, dadoTop);
      const f = 0.018;
      const dx = axis === 'x' ? mid : at + inward * (f / 2);
      const dz = axis === 'x' ? at + inward * (f / 2) : mid;
      wall(pbox(axis === 'x' ? len : f, top - lo, axis === 'x' ? f : len, dado, dx, (lo + top) / 2, dz, 0.96), side);
      if (top === dadoTop) {
        const cx = axis === 'x' ? mid : at + inward * 0.02;
        const cz = axis === 'x' ? at + inward * 0.02 : mid;
        wall(box(axis === 'x' ? len : 0.04, 0.035, axis === 'x' ? 0.04 : len, P.wood, cx, dadoTop, cz), side);
      }
      if (lo === 0) {
        const sx = axis === 'x' ? mid : at + inward * 0.025;
        const sz = axis === 'x' ? at + inward * 0.025 : mid;
        wall(box(axis === 'x' ? len : 0.03, 0.1, axis === 'x' ? 0.03 : len, P.wood, sx, 0.05, sz), side);
      }
    }
  };
  const ext = TW; // runs overlap the corners so they close
  // North: plaster end to end.
  run('n', 'x', -HZ, -HX - ext, HX + ext);
  // West: plaster end to end.
  run('w', 'z', -HX, -HZ, HZ);
  // South: the door opening at the south-west.
  run('s', 'x', HZ, -HX - ext, DOOR_X - DOOR_W / 2 - 0.06);
  run('s', 'x', HZ, DOOR_X - DOOR_W / 2 - 0.06, DOOR_X + DOOR_W / 2 + 0.06, DOOR_H + 0.06, CEIL);
  run('s', 'x', HZ, DOOR_X + DOOR_W / 2 + 0.06, HX + ext);
  // East: below the sill, above the head, the jamb, and solid past the glass.
  run('e', 'z', HX, -HZ, GLASS_Z0, 0, CEIL);
  run('e', 'z', HX, GLASS_Z0, GLASS_Z1, 0, SILL, SILL);
  run('e', 'z', HX, GLASS_Z0, GLASS_Z1, SILL + PANE_H, CEIL);
  run('e', 'z', HX, GLASS_Z1, HZ, 0, CEIL);

  /* ------------------------ A01 the front glazing ---------------------- */

  /**
   * Three 1.45 x 2.5 m panes in blackened steel, lower sill at 0.85 m,
   * along the east wall where the window desks are (page 05 F04 "east
   * glass side"; page 14's window fill comes from the east).
   */
  const steel = P.shadow;
  for (let i = 0; i <= 3; i++) {
    const z = GLASS_Z0 + MULL / 2 + i * (PANE_W + MULL);
    wall(box(0.09, PANE_H, MULL, steel, HX + TW / 2, SILL + PANE_H / 2, z), 'e');
  }
  wall(box(0.09, MULL, GLASS_Z1 - GLASS_Z0, steel, HX + TW / 2, SILL + PANE_H - MULL / 2, (GLASS_Z0 + GLASS_Z1) / 2), 'e');
  wall(box(0.09, MULL, GLASS_Z1 - GLASS_Z0, steel, HX + TW / 2, SILL + MULL / 2, (GLASS_Z0 + GLASS_Z1) / 2), 'e');
  // A transom bar a third of the way down each pane.
  wall(box(0.05, 0.035, GLASS_Z1 - GLASS_Z0, steel, HX + TW / 2, SILL + PANE_H - 0.62, (GLASS_Z0 + GLASS_Z1) / 2), 'e');
  // The interior sill board, walnut.
  wall(pbox(0.22, 0.04, GLASS_Z1 - GLASS_Z0 + 0.06, k.walnut, HX - 0.09, SILL + 0.02, (GLASS_Z0 + GLASS_Z1) / 2, 0.6), 'e');
  for (let i = 0; i < 3; i++) {
    const zc = GLASS_Z0 + MULL + PANE_W / 2 + i * (PANE_W + MULL);
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(PANE_W, PANE_H - MULL * 2),
      new THREE.MeshStandardMaterial({ color: P.sky, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
    );
    pane.rotation.y = -Math.PI / 2;
    pane.position.set(HX + TW / 2, SILL + PANE_H / 2, zc);
    glass(pane, 'e');
  }

  /* ------------------------- A05 the front door ------------------------ */

  {
    // Walnut casing round the opening.
    for (const sx of [-1, 1]) wall(box(0.07, DOOR_H + 0.07, 0.04, P.wood2, DOOR_X + sx * (DOOR_W / 2 + 0.035), (DOOR_H + 0.07) / 2, HZ - 0.02), 's');
    wall(box(DOOR_W + 0.14, 0.07, 0.04, P.wood2, DOOR_X, DOOR_H + 0.035, HZ - 0.02), 's');
    // The leaf, hinged on its west edge so AN10 can swing it 65 degrees.
    const leaf = new THREE.Group();
    leaf.position.set(DOOR_X - DOOR_W / 2, 0, HZ - TW / 2);
    const lw = DOOR_W - 0.01;
    leaf.add(pbox(lw, 0.95, 0.045, k.walnut, lw / 2, 0.475, 0, 0.6));
    leaf.add(pbox(lw, 0.12, 0.045, k.walnut, lw / 2, DOOR_H - 0.06, 0, 0.6));
    for (const sx of [0, 1]) leaf.add(pbox(0.11, DOOR_H - 1.07, 0.045, k.walnut, sx ? lw - 0.055 : 0.055, 0.95 + (DOOR_H - 1.07) / 2, 0, 0.6));
    leaf.add(box(lw - 0.2, 0.5, 0.012, shade(hx(P.wood), -0.04), lw / 2, 0.45, -0.026));
    // Brass pull and kick plate.
    leaf.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), brass(), lw - 0.1, 1.05, -0.05));
    for (const dy of [-0.15, 0.15]) leaf.add(mesh(new THREE.BoxGeometry(0.015, 0.015, 0.04), brass(), lw - 0.1, 1.05 + dy, -0.033));
    leaf.add(mesh(new THREE.BoxGeometry(lw - 0.06, 0.16, 0.004), brass(), lw / 2, 0.1, -0.025));
    group.add(leaf);
    shellOf.set(leaf, 's');
    keep.add(leaf);
    const dg = new THREE.Mesh(
      new THREE.PlaneGeometry(lw - 0.22, DOOR_H - 1.07),
      new THREE.MeshStandardMaterial({ color: P.sky, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })
    );
    dg.position.set(lw / 2, 0.95 + (DOOR_H - 1.07) / 2, 0);
    leaf.add(dg);
    glass(dg, 's');
    // The overhead bell on its spring bracket (AN10 rocks it).
    const bell = new THREE.Group();
    bell.position.set(DOOR_X + 0.3, DOOR_H - 0.02, HZ - 0.16);
    bell.add(mesh(new THREE.BoxGeometry(0.012, 0.012, 0.14), brass(), 0, 0.06, 0.07));
    bell.add(mesh(new THREE.ConeGeometry(0.04, 0.06, 14, 1, true), brass(), 0, 0.0, 0));
    bell.add(new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), brass()).translateY(-0.03));
    group.add(bell);
    shellOf.set(bell, 's');
    keep.add(bell);
    // Page 06 F12: the absorbent entry mat.
    const mat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.6), tm(matTex(), 0.98));
    mat.position.set(DOOR_X, 0.006, HZ - 0.45);
    group.add(mat);
  }

  /* --------------- A08 rear service door, A06, A04 on the north --------- */

  {
    const sx = 1.95;
    // Frame and panel door: secondary timber, brass handle, staff only.
    for (const s of [-1, 1]) wall(box(0.06, 2.16, 0.04, P.wood, sx + s * 0.455, 1.08, -HZ + 0.02), 'n');
    wall(box(0.97, 0.06, 0.04, P.wood, sx, 2.13, -HZ + 0.02), 'n');
    wall(pbox(0.85, 2.1, 0.04, k.grain, sx, 1.05, -HZ + 0.025, 0.6), 'n');
    for (const py of [0.55, 1.5]) wall(box(0.62, 0.62, 0.012, shade(hx(P.wood2), -0.06), sx, py, -HZ + 0.05), 'n');
    const h = new THREE.Group();
    h.add(mesh(new THREE.BoxGeometry(0.04, 0.16, 0.012), brass(), 0, 0, 0));
    h.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 8), brass(), -0.045, 0.03, 0.035).rotateZ(Math.PI / 2));
    place(h, sx + 0.33, -HZ + 0.055, 0, 1.0, 'n');
    // Acoustic wall behind the turntable.
    place(acousticWall(k), 0, -HZ + 0.03, 0, 0.92, 'n');
    // The enamel sign, mounted on the slats.
    wall(box(1.8, 0.38, 0.025, P.panel, 0, 2.72, -HZ + 0.1), 'n');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.79, 0.37), surface({ map: signTex(), color: 0xffffff, roughness: 0.4 }));
    sign.position.set(0, 2.72, -HZ + 0.1135);
    wall(sign, 'n');
    for (const s of [-1, 1]) wall(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), brass(), s * 0.82, 2.72, -HZ + 0.075).rotateX(Math.PI / 2), 'n');
  }

  /* ------------------ 02 Till: F02 counter, F03, P01, P04, P09 --------- */

  const CZ = -2.7;
  place(cashCounter(k), 0, CZ);
  solid(0, CZ, 2.34, 0.7);
  shadowAt(0, CZ, 2.6, 0.95);
  const credZ = -HZ + 0.03 + 0.24;
  place(credenza(k), 0, credZ, 0, 0, 'n');
  solid(0, credZ, 1.5, 0.48);
  shadowAt(0, credZ, 1.7, 0.7, 'n');
  const tt = turntable(k);
  place(tt.group, 0, credZ + 0.02, 0, 0.83, 'n');
  keep.add(tt.platter);
  keep.add(tt.arm);
  keep.add(tt.dot);
  glass(tt.cover, 'n');
  shadowAt(0, credZ + 0.02, 0.5, 0.42, 'n', 0.834);
  const grilles: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const sp = speaker(k);
    place(sp.group, sx * 0.6, credZ - 0.01, 0, 0.83, 'n');
    keep.add(sp.grille);
    grilles.push(sp.grille);
    shadowAt(sx * 0.6, credZ - 0.01, 0.3, 0.36, 'n', 0.834);
  }
  // Page 08 P09: carbon brush, three paper inner sleeves, a cloth.
  {
    const kit = new THREE.Group();
    kit.add(rbox(0.11, 0.025, 0.04, 0.008, P.shadow, 0, 0.0125, 0));
    kit.add(box(0.1, 0.012, 0.012, mute(hx(P.shadow), 1, 0.1), 0, 0.03, 0.0));
    for (let i = 0; i < 3; i++) {
      const s = box(0.2, 0.003, 0.2, P.paper, 0.02 + i * 0.006, 0.002 + i * 0.003, 0.12 + i * 0.008);
      s.rotation.y = 0.1 * i - 0.1;
      kit.add(s);
    }
    kit.add(rbox(0.12, 0.012, 0.09, 0.005, mute(hx(P.paper), 0.5, -0.1), 0.0, 0.006, -0.08));
    place(kit, 0.33, credZ + 0.05, -0.2, 0.83, 'n');
  }

  /* ------------------ 01 Records: F11 shelves, F01 bins, P07 ------------ */

  const SHELF_X = [-4.62, -3.17];
  for (const [i, x] of SHELF_X.entries()) {
    place(albumShelf(k, 1 + i * 5), x, -HZ + 0.03 + 0.175, 0, 0, 'n');
    solid(x, -HZ + 0.2, 1.4, 0.38);
    shadowAt(x, -HZ + 0.2, 1.6, 0.55, 'n');
  }
  // Page 08 P07: five posters above the shelves, 30 x 42 cm in walnut.
  for (let i = 0; i < 5; i++) {
    const x = -5.0 + i * 0.6;
    const pg = new THREE.Group();
    pg.add(box(0.34, 0.46, 0.025, P.wood, 0, 0, 0));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.42), tm(posterTex(i), 0.95));
    face.position.z = 0.0135;
    pg.add(face);
    place(pg, x, -HZ + 0.02, 0, 2.5 + (i % 2) * 0.06, 'n');
  }
  // Page 05 F01: four bins in two pairs, back to back, in front of the
  // shelves. The north pair faces the shelves, the south pair the aisle.
  const BIN_X = [-4.1, -2.95];
  const letters = [[0, 1, 2], [3, 4, 5], [1, 3, 5], [0, 2, 4]];
  let art = 0;
  for (const [row, z] of [[0, -2.75], [1, -2.1]] as [number, number][]) {
    for (const [i, x] of BIN_X.entries()) {
      place(recordBin(k, art, letters[row * 2 + i]!), x, z, row === 0 ? Math.PI : 0);
      art += 10;
    }
  }
  solid(-3.525, -2.425, 2.32, 1.32);
  shadowAt(-3.525, -2.425, 2.6, 1.6);

  /* --------------------- 03 Window desks: F04, F05, P10 ----------------- */

  const DESK_X = HX - 0.05 - 0.3;
  const WIN_Z = [-3.5, -2.45, -1.4, -0.35];
  const winLamps: THREE.Mesh[] = [];
  for (const z of WIN_Z) {
    place(windowDesk(k), DESK_X, z, -Math.PI / 2, 0, 'e');
    solid(DESK_X, z, 0.6, 0.95);
    shadowAt(DESK_X, z, 0.8, 1.15, 'e');
    const tl = taskLamp();
    place(tl.group, DESK_X - 0.06, z - 0.32, Math.PI + 0.35, 0.75, 'e');
    keep.add(tl.bulb);
    winLamps.push(tl.bulb);
    shadowAt(DESK_X - 0.06, z - 0.32, 0.2, 0.2, 'e', 0.754);
  }

  /* ------------------------ 06 Headphone booths: F08 -------------------- */

  const BOOTH_X = HX - 0.05 - 0.36;
  for (const z of [1.15, 2.35]) {
    place(headphoneBooth(k), BOOTH_X, z, -Math.PI / 2, 0, 'e');
    solid(BOOTH_X, z, 0.76, 1.09);
    shadowAt(BOOTH_X, z, 0.95, 1.3, 'e');
    shadowAt(BOOTH_X - 0.61, z, 0.5, 0.5, 'e');
  }

  /* ------------------------- 05 Shared study: F06 ----------------------- */

  const TX = 0.2;
  const TZ = 0.35;
  place(sharedTable(k), TX, TZ);
  solid(TX, TZ, 3.2, 1.12);
  shadowAt(TX, TZ, 3.5, 1.45);

  /* ----------------------- 04 Listening lounge: F07, F10, F12 ----------- */

  {
    // The rug, 2.0 x 1.6 m, long side north-south under both chairs.
    const rug = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.012, 2.0), tm(rugTex(), 0.98));
    rug.position.set(-4.05, 0.006, 0.35);
    group.add(rug);
    // The low coffee table, rounded rectangle, between the seats.
    const ct = new THREE.Group();
    const top = roundSlab(0.52, 0.85, 0.035, 0.09, tm(k.grain));
    top.position.y = 0.405;
    ct.add(top);
    const shelf = roundSlab(0.44, 0.76, 0.02, 0.07, tm(k.grain));
    shelf.position.y = 0.12;
    ct.add(shelf);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ct.add(leg(0.405, 0.035, 0.025, P.wood, sx * 0.19, sz * 0.34));
    place(ct, -3.85, TZ);
    solid(-3.85, TZ, 0.52, 0.85);
    shadowAt(-3.85, TZ, 0.7, 1.0, 'room', 0.014);
    // Page 08 P11's dried eucalyptus in a vase — on the lounge table, away
    // from the vinyl.
    const vase = new THREE.Group();
    vase.add(mesh(new THREE.LatheGeometry([new THREE.Vector2(0.03, 0), new THREE.Vector2(0.05, 0.05), new THREE.Vector2(0.03, 0.16), new THREE.Vector2(0.035, 0.18)], 14), matte({ color: P.paper })));
    const euc = surface({ color: mute(hx(P.leaf), 0.6, 0.1), roughness: 0.9 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const st = cyl(0.003, 0.003, 0.3, 4, P.wood2, Math.cos(a) * 0.02, 0.3, Math.sin(a) * 0.02);
      st.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      vase.add(st);
      for (let l = 0; l < 4; l++) {
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 4), euc);
        lf.scale.set(1, 0.3, 1);
        lf.position.set(Math.cos(a) * (0.04 + l * 0.02), 0.26 + l * 0.05, Math.sin(a) * (0.04 + l * 0.02));
        vase.add(lf);
      }
    }
    place(vase, -3.67, TZ, 0, 0.44);
    shadowAt(-3.67, TZ, 0.13, 0.13, 'room', 0.444);
  }

  /* -------------------------- 08 Quiet desks: F09 ----------------------- */

  const QZ = HZ - 0.05 - 0.26;
  const QX = [-1.875, -0.625, 0.625, 1.875];
  const quietLamps: THREE.Mesh[] = [];
  for (const x of QX) {
    place(quietDesk(k), x, QZ, Math.PI, 0, 's');
    solid(x, QZ, 1.15, 0.52);
    shadowAt(x, QZ, 1.35, 0.7, 's');
    const tl = taskLamp();
    place(tl.group, x + 0.42, QZ + 0.13, Math.PI / 2 + 0.4, 0.75, 's');
    keep.add(tl.bulb);
    quietLamps.push(tl.bulb);
    shadowAt(x + 0.42, QZ + 0.13, 0.2, 0.2, 's', 0.754);
  }

  /* ------------------------------ F05 chairs --------------------------- */

  /**
   * Fourteen F05 chairs: four at the window, six at the shared table and
   * four at the quiet desks. Page 05 forbids a separate duplicate, so each
   * stands at its own seat anchor and goes with the furniture it serves.
   */
  for (const s of VINYL_SEATS) {
    const x = s.x / VINYL_SCALE;
    const z = s.z / VINYL_SCALE;
    const side = s.id.startsWith('window') ? 'e' : s.id.startsWith('quiet') ? 's' : undefined;
    if (s.id.startsWith('window') || s.id.startsWith('shared') || s.id.startsWith('quiet')) {
      // Each chair sits a touch back from the anchor, so the sitter's
      // weight lands on the pad and their knees under the top.
      place(deskChair(k), x - Math.sin(s.ry) * 0.04, z - Math.cos(s.ry) * 0.04, s.ry, 0, side);
      shadowAt(x, z, 0.62, 0.62, side ?? 'room', 0.004, s.ry);
    }
    if (s.id.startsWith('lounge')) {
      place(armchair(k), x - Math.sin(s.ry) * 0.06, z - Math.cos(s.ry) * 0.06, s.ry);
      shadowAt(x, z, 0.95, 1.0, 'room', 0.016, s.ry);
    }
  }

  /* ------------------- P08 desk kits and P12 coasters ------------------ */

  /**
   * One kit and one cork coaster per seat, deterministic, placed in front
   * of the sitter on the surface they use: page 07 keeps 60% of each desk
   * clear, so the kit is a tray and the rest of the top stays empty.
   */
  const reach: Record<string, number> = { window: 0.43, shared: 0.39, quiet: 0.37, booth: 0.46 };
  const cork = feltTex(P.wood2, 19);
  for (const s of VINYL_SEATS) {
    const x = s.x / VINYL_SCALE;
    const z = s.z / VINYL_SCALE;
    const kind = s.id.replace(/\d+$/, '');
    let kx: number, kz: number, ky: number;
    let ry = s.ry;
    if (kind === 'lounge') {
      // Turned lengthwise on the narrow table, one at each end.
      kx = -3.92;
      kz = s.id === 'lounge1' ? TZ - 0.23 : TZ + 0.23;
      ky = 0.44;
      ry = -Math.PI / 2;
    } else {
      const d = reach[kind] ?? 0.4;
      kx = x + Math.sin(s.ry) * d;
      kz = z + Math.cos(s.ry) * d;
      ky = 0.75;
    }
    const side = kind === 'window' || kind === 'booth' ? 'e' : kind === 'quiet' ? 's' : undefined;
    const kit = deskKit(r);
    place(kit, kx, kz, ry + Math.PI, ky, side);
    shadowAt(kx, kz, 0.42, 0.32, side ?? 'room', ky + 0.003, ry);
    // The coaster to the sitter's right, where the drink anchor is.
    const rx = kx - Math.cos(ry) * 0.27;
    const rz = kz + Math.sin(ry) * 0.27;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.006, 16), tm(cork, 0.98));
    place(c, kind === 'lounge' ? -3.67 : rx, kind === 'lounge' ? kz : rz, 0, ky + 0.003, side);
  }

  /* ----------------------- 07 Entry display and P12 -------------------- */

  {
    // A wall rail of face-out sleeves by the door: new arrivals, the way
    // a record shop greets you. Three rows of four on walnut ledges.
    const rack = new THREE.Group();
    for (let row = 0; row < 3; row++) {
      const y = 1.15 + row * 0.42;
      rack.add(pbox(1.5, 0.025, 0.08, k.walnut, 0, y, 0.04, 0.6));
      rack.add(mesh(new THREE.BoxGeometry(1.5, 0.012, 0.01), brass(), 0, y + 0.04, 0.078));
      for (let i = 0; i < 4; i++) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.315, 0.315, 0.005), tm(k.atlas, 0.95));
        remapBoxFront(sl.geometry, cell(row * 4 + i + 3));
        sl.position.set(-0.54 + i * 0.36, y + 0.17, 0.03);
        sl.rotation.x = -0.08;
        rack.add(sl);
      }
    }
    place(rack, -HX + 0.02, 3.05, Math.PI / 2, 0, 'w');
    // Page 08 P12: four tote bags on hooks on the south wall.
    const totes = new THREE.Group();
    totes.add(pbox(1.05, 0.06, 0.025, k.walnut, 0, 1.62, 0.0125, 0.6));
    for (let i = 0; i < 4; i++) {
      const x = -0.39 + i * 0.26;
      totes.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), brass(), x, 1.6, 0.05).rotateX(Math.PI / 2));
      const bag = rbox(0.24, 0.3, 0.035, 0.01, i % 2 ? P.paper : mute(hx(P.paper), 0.7, -0.07), x, 1.27, 0.06);
      bag.rotation.x = 0.05;
      totes.add(bag);
      totes.add(mesh(new THREE.TorusGeometry(0.07, 0.006, 4, 10, Math.PI), P.wood2, x, 1.43, 0.07));
      // A small original print on alternate bags: a record ring.
      if (i % 2 === 0) totes.add(mesh(new THREE.TorusGeometry(0.045, 0.01, 4, 16), P.panel, x, 1.25, 0.08));
    }
    place(totes, -3.1, HZ - 0.02, Math.PI, 0, 's');
    // Two umbrella slots by the door.
    const stand = new THREE.Group();
    stand.add(rbox(0.36, 0.5, 0.2, 0.02, tm(k.walnut), 0, 0.25, 0));
    for (const sx of [-1, 1]) stand.add(cyl(0.06, 0.06, 0.01, 12, P.shadow, sx * 0.09, 0.505, 0));
    const ub = cyl(0.03, 0.045, 0.62, 8, P.textile, -0.09, 0.62, 0);
    ub.rotation.z = 0.08;
    stand.add(ub);
    stand.add(mesh(new THREE.TorusGeometry(0.035, 0.008, 4, 8, Math.PI), P.wood, -0.06, 0.95, 0));
    place(stand, -HX + 0.32, HZ - 0.2, 0, 0, 's');
    solid(-HX + 0.32, HZ - 0.2, 0.4, 0.24);
    shadowAt(-HX + 0.32, HZ - 0.2, 0.5, 0.35, 's');
  }

  const addLight = (level: number, x: number, y: number, z: number, dist: number): void => {
    const l = new THREE.PointLight(tint(P.warm), lamp * level, dist, 1.6);
    l.position.set(x, y, z);
    group.add(l);
    lights.push(l);
  };
  /* -------------------- the walls: a record shop's hang ---------------- */

  /**
   * Every wall carries the shop's stock and its taste, the way the
   * reference shops do: framed sleeves, records mounted bare, records
   * half out of their sleeves, and posters, hung salon-style in bands
   * clear of the furniture. Seeded, so the hang never reshuffles.
   * Everything goes into its wall's fade group and bakes per material.
   */
  const discMat = surface({ map: grooveTex(), color: 0xffffff, roughness: 0.55 });
  const posterTexs = [0, 1, 2, 3, 4].map((i) => posterTex(i));
  const posterMats = posterTexs.map((t) => tm(t, 0.95));
  const wallAt = (side: string, u: number): { x: number; z: number; ry: number } => {
    if (side === 'n') return { x: u, z: -HZ + 0.015, ry: 0 };
    if (side === 's') return { x: u, z: HZ - 0.015, ry: Math.PI };
    if (side === 'w') return { x: -HX + 0.015, z: u, ry: Math.PI / 2 };
    return { x: HX - 0.015, z: u, ry: -Math.PI / 2 };
  };
  const hangItem = (kind: number, n: number): { g: THREE.Group; w: number; h: number } => {
    const g = new THREE.Group();
    if (kind === 0) {
      // A framed sleeve.
      g.add(box(0.37, 0.37, 0.022, n % 3 ? P.wood : P.wood2, 0, 0, 0.011));
      g.add(box(0.33, 0.33, 0.004, P.paper, 0, 0, 0.022));
      g.add(abox(0.3, 0.3, 0.004, k.atlas, cell(n), 0, 0, 0.026));
      return { g, w: 0.37, h: 0.37 };
    }
    if (kind === 1) {
      // A bare record on a brass pin.
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), discMat);
      d.position.z = 0.012;
      d.rotation.z = n * 0.7;
      g.add(d);
      g.add(cyl(0.006, 0.006, 0.02, 6, brass(), 0, 0, 0.012).rotateX(Math.PI / 2));
      return { g, w: 0.3, h: 0.3 };
    }
    if (kind === 2) {
      // A record half out of its sleeve.
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.148, 32), discMat);
      d.position.set(0.12, 0, 0.008);
      g.add(d);
      g.add(abox(0.315, 0.315, 0.006, k.atlas, cell(n + 5), -0.02, 0, 0.014));
      return { g, w: 0.43, h: 0.32 };
    }
    // A poster in a thin walnut frame, one of page 08's five designs.
    const big = n % 3 === 0;
    const pw = big ? 0.5 : 0.34;
    const ph = big ? 0.7 : 0.46;
    g.add(box(pw, ph, 0.022, P.wood, 0, 0, 0.011));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.04, ph - 0.04), posterMats[n % 5]!);
    face.position.z = 0.0235;
    g.add(face);
    return { g, w: pw, h: ph };
  };
  type Band = { side: string; u0: number; u1: number; y0: number; y1: number; avoid?: [number, number, number, number][] };
  const hang = (bands: Band[]): void => {
    let n = 0;
    for (const bd of bands) {
      let y = bd.y1;
      while (y > bd.y0 + 0.3) {
        let u = bd.u0;
        let rowH = 0;
        while (u < bd.u1) {
          const kind = [0, 0, 1, 2, 3, 0, 1, 3][Math.floor(r() * 8)]!;
          const it = hangItem(kind, n++);
          if (u + it.w > bd.u1) break;
          const cu = u + it.w / 2;
          const cy = y - it.h / 2 - r() * 0.05;
          const clash = (bd.avoid ?? []).some(([a0, a1, b0, b1]) => cu + it.w / 2 > a0 && cu - it.w / 2 < a1 && cy + it.h / 2 > b0 && cy - it.h / 2 < b1);
          if (cy - it.h / 2 >= bd.y0 && !clash) {
            const at = wallAt(bd.side, cu);
            place(it.g, at.x, at.z, at.ry, cy, bd.side);
            rowH = Math.max(rowH, it.h);
          }
          u += it.w + 0.07 + r() * 0.06;
        }
        y -= Math.max(rowH, 0.38) + 0.08;
      }
    }
  };
  // u runs along each wall in its own world axis: x for n/s, z for e/w.
  hang([
    // North, above the album shelves, over page 08's five posters.
    { side: 'n', u0: -5.35, u1: -2.5, y0: 2.86, y1: 3.32 },
    // North, between the shelves and the acoustic wall.
    { side: 'n', u0: -2.4, u1: -1.48, y0: 1.2, y1: 3.25 },
    // North, past the service door, round the clock.
    { side: 'n', u0: 2.48, u1: 5.35, y0: 1.32, y1: 3.25, avoid: [[3.12, 3.68, 2.32, 2.88]] },
    // West, behind the bins, over the lounge and above the entry rail.
    { side: 'w', u0: -4.1, u1: -1.2, y0: 1.25, y1: 3.25 },
    { side: 'w', u0: -1.0, u1: 1.9, y0: 1.55, y1: 3.25 },
    { side: 'w', u0: 2.2, u1: 4.1, y0: 2.58, y1: 3.25 },
    // South, above the quiet desks and the totes, and to the east.
    { side: 's', u0: -3.65, u1: -2.55, y0: 1.82, y1: 3.25 },
    { side: 's', u0: -2.4, u1: 2.4, y0: 1.5, y1: 3.25 },
    { side: 's', u0: 2.7, u1: 5.3, y0: 1.32, y1: 3.25 },
    // East, the solid wall over the booths.
    { side: 'e', u0: 0.6, u1: 4.15, y0: 1.5, y1: 3.25 },
  ]);

  /**
   * More warm light, as asked after the first look: brass wall sconces
   * with cream drum shades round the room. Their glow is emissive; only
   * two of them carry a point light (the record wall and the south-east
   * corner, the two pools the first pass left dark).
   */
  const sconce = (side: string, u: number, y: number): void => {
    const g = new THREE.Group();
    g.add(cyl(0.05, 0.05, 0.015, 14, brass(), 0, 0, 0.008).rotateX(Math.PI / 2));
    g.add(mesh(new THREE.BoxGeometry(0.012, 0.012, 0.12), brass(), 0, 0.02, 0.07));
    const sh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.085, 0.13, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: P.paper, emissive: P.warm, emissiveIntensity: 0.7, roughness: 0.9, side: THREE.DoubleSide })
    );
    sh.position.set(0, 0.06, 0.13);
    g.add(sh);
    const at = wallAt(side, u);
    place(g, at.x, at.z, at.ry, y, side);
  };
  sconce('w', -1.1, 1.75);
  sconce('w', 2.05, 2.0);
  sconce('n', -2.0, 2.15);
  sconce('n', 4.6, 2.05);
  sconce('s', -0.0, 1.95);
  sconce('s', 3.9, 1.95);
  sconce('e', 1.75, 1.85);
  addLight(0.45 * 3.4, -4.6, 2.3, -2.6, 4.6);
  addLight(0.45 * 3.4, 3.6, 2.2, 3.3, 4.4);

  /**
   * Three pendants over the shared table, on a walnut batten fixed across
   * two beams, sharing one light. The table had no light of its own and
   * read as a dark slab in the middle of the room.
   */
  wall(pbox(0.12, 0.08, 1.96, k.walnut, TX, CEIL - 0.26, 0.0), 'up');
  for (const px of [-1.0, 0.2, 1.4]) {
    group.add(cyl(0.004, 0.004, 1.1, 4, P.shadow, TX + px, CEIL - 0.3 - 0.55, TZ));
    const sh = new THREE.Mesh(
      new THREE.LatheGeometry([new THREE.Vector2(0.025, 0.16), new THREE.Vector2(0.07, 0.12), new THREE.Vector2(0.13, 0.015), new THREE.Vector2(0.135, 0)], 18),
      new THREE.MeshStandardMaterial({ color: P.metal, emissive: P.warm, emissiveIntensity: 0.25, roughness: 0.5, metalness: 0.3, transparent: true, side: THREE.DoubleSide })
    );
    sh.position.set(TX + px, CEIL - 0.3 - 1.25, TZ);
    group.add(sh);
    lampShades.push(sh);
  }
  addLight(0.52 * 3.4, TX + 0.2, 1.95, TZ, 4.8);

  /**
   * A brass spot on the till beam, aimed down at the turntable, so the
   * room's centrepiece — the record turning — reads from across the shop.
   * A SpotLight, cone kept tight to the credenza top.
   */
  {
    const sx = 0.0;
    const sy = CEIL - 0.22;
    const sz = BEAM_Z[0]!;
    const can = new THREE.Group();
    can.add(box(0.06, 0.04, 0.06, P.shadow, 0, -0.02, 0));
    const body = cyl(0.045, 0.055, 0.16, 14, brass(), 0, -0.12, -0.04);
    body.rotation.x = -0.75;
    can.add(body);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), new THREE.MeshBasicMaterial({ color: P.warm }));
    lens.position.set(0, -0.18, -0.1);
    lens.rotation.x = Math.PI / 2 + 0.75;
    can.add(lens);
    place(can, sx, BEAM_Z[0]!, 0, sy - 0.0);
    can.position.z = sz;
    const spot = new THREE.SpotLight(tint(P.warm), lamp * 5.0, 3.6, 0.42, 0.55, 1.6);
    spot.position.set(sx, sy - 0.2, sz - 0.1);
    spot.target.position.set(0, 0.85, credZ + 0.02);
    group.add(spot);
    group.add(spot.target);
    lights.push(spot);
  }

  /* --------------------------- P11 plants ------------------------------ */

  for (const [x, z, h, side] of [[5.05, 3.75, 1.3, 'e'], [3.4, -3.85, 1.15, 'n'], [-5.08, 2.15, 1.05, 'w']] as [number, number, number, string][]) {
    place(rubberPlant(r, h), x, z, r() * 6, 0, side);
    solid(x, z, 0.36, 0.36);
    shadowAt(x, z, 0.5, 0.5, side);
  }

  /* --------------------------- P10 wall clock -------------------------- */

  const clock = new THREE.Group();
  clock.position.set(3.4, 2.6, -HZ + 0.02);
  clock.add(cyl(0.2, 0.2, 0.04, 28, P.wood, 0, 0, 0.02).rotateX(Math.PI / 2));
  {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.175, 28), tm(dialTex(), 0.95));
    face.position.z = 0.041;
    clock.add(face);
    clock.add(mesh(new THREE.TorusGeometry(0.18, 0.008, 4, 28), brass(), 0, 0, 0.042));
  }
  const hand = (len: number, w: number, c: number, z: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.z = z;
    g.add(box(w, len, 0.004, c, 0, len / 2 - 0.02, 0));
    clock.add(g);
    keep.add(g);
    return g;
  };
  const hourHand = hand(0.1, 0.014, P.shadow, 0.046);
  const minHand = hand(0.15, 0.009, P.shadow, 0.05);
  const secHand = hand(0.16, 0.003, P.panel, 0.054);
  group.add(clock);
  shellOf.set(clock, 'n');

  /* ------------------------------ lighting ----------------------------- */

  /**
   * Page 14, four point lights for eight lamps, two pendants and the
   * floor lamp. Point lights are the expensive ones (project rules), so
   * each run of identical lamps shares one: the four window lamps, the
   * four quiet lamps, the two counter pendants, and the lounge lamp.
   * Every fixture page 14 lists is modelled; only the light is pooled.
   */
  // Task lamps, 0.65.
  addLight(0.65 * 3.6, DESK_X - 0.3, 1.4, -1.9, 5.2);
  addLight(0.65 * 3.6, 0, 1.4, QZ - 0.4, 5.2);
  // Counter pendants, 0.52: two frosted shades on the beam over the till.
  for (const px of [-0.6, 0.6]) {
    const cord = cyl(0.004, 0.004, 1.02, 4, P.shadow, px, CEIL - 0.22 - 0.51, BEAM_Z[0]!);
    group.add(cord);
    group.add(cyl(0.035, 0.035, 0.03, 10, brass(), px, CEIL - 0.22 - 1.02, BEAM_Z[0]!));
    const sh = new THREE.Mesh(
      new THREE.LatheGeometry([new THREE.Vector2(0.03, 0.2), new THREE.Vector2(0.09, 0.15), new THREE.Vector2(0.16, 0.02), new THREE.Vector2(0.165, 0)], 20),
      new THREE.MeshStandardMaterial({ color: P.paper, emissive: P.warm, emissiveIntensity: 0.55, roughness: 0.9, transparent: true, side: THREE.DoubleSide })
    );
    sh.position.set(px, CEIL - 0.22 - 1.24, BEAM_Z[0]!);
    group.add(sh);
    lampShades.push(sh);
  }
  addLight(0.52 * 3.8, 0, 1.9, CZ + 0.85, 5.6);
  // Lounge floor lamp, 0.45: drum shade below eye line, between the chairs.
  {
    const fl = new THREE.Group();
    fl.add(cyl(0.15, 0.16, 0.03, 18, brass(), 0, 0.015, 0));
    fl.add(cyl(0.012, 0.012, 1.1, 8, brass(), 0, 0.56, 0));
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.2, 0.26, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: P.paper, emissive: P.warm, emissiveIntensity: 0.45, roughness: 0.95, transparent: true, side: THREE.DoubleSide })
    );
    drum.position.y = 1.1;
    fl.add(drum);
    lampShades.push(drum);
    keep.add(drum);
    place(fl, -HX + 0.3, TZ, 0, 0, 'w');
    solid(-HX + 0.3, TZ, 0.3, 0.3);
    shadowAt(-HX + 0.3, TZ, 0.4, 0.4, 'w');
  }
  addLight(0.45 * 3.6, -HX + 0.5, 1.05, TZ, 4.4);

  /* ------------------------------ exterior ----------------------------- */

  /**
   * Page 01: wet brick pavement, the dark shopfront opposite with amber
   * window signs reflected in it, three umbrella silhouettes passing at
   * long intervals. Everything out here is transparent-capable and tied
   * to the east wall, so a camera out in the street looks straight in.
   */
  const outMat = (map: THREE.Texture | null, color: THREE.ColorRepresentation, basic = false): THREE.Material =>
    basic
      ? new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 1 })
      : new THREE.MeshStandardMaterial({ map, color, transparent: true, opacity: 1, roughness: 0.35 });
  {
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 24), outMat(brickTex(), 0xffffff));
    const uv = pave.geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.2, uv.getY(i) * 24);
    pave.rotation.x = -Math.PI / 2;
    pave.position.set(HX + 2.2, -0.12, 0);
    glass(pave, 'e');
    // Kerb and the dark road beyond it.
    glass(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 24), outMat(null, mute(hx(P.wood), 0.5, 0.06))), 'e').position.set(HX + 4.3, -0.13, 0);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(5, 24), outMat(null, P.shadow));
    road.rotation.x = -Math.PI / 2;
    road.position.set(HX + 6.9, -0.25, 0);
    glass(road, 'e');
    const opp = new THREE.Mesh(new THREE.PlaneGeometry(26, 9), outMat(streetTex(), 0xffffff, true));
    opp.rotation.y = -Math.PI / 2;
    opp.position.set(HX + 9.6, 4.2, 0);
    glass(opp, 'e');
    // The shop's own façade below the glass, seen from the street.
    glass(new THREE.Mesh(new THREE.BoxGeometry(0.04, SILL + 0.12, GLASS_Z1 - GLASS_Z0), outMat(null, P.panel)), 'e').position.set(HX + TW + 0.02, (SILL - 0.12) / 2, (GLASS_Z0 + GLASS_Z1) / 2);
  }

  // AN06: three umbrellas, each crossing every 45-90 s at a walking pace.
  type Walker = { g: THREE.Group; start: number; dir: number; x: number };
  const walkers: Walker[] = [];
  const umbrellaCols = [P.panel, P.textile, P.wood];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const canopy = outMat(null, mute(hx(umbrellaCols[i]!), 0.7, -0.1));
    const body = outMat(null, P.shadow);
    const parts = [
      new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.28, 10, 1, true), canopy),
      new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 4), body),
      new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.75, 3, 8), body),
      new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), body),
    ];
    parts[0]!.position.y = 2.0;
    parts[1]!.position.y = 1.5;
    parts[2]!.position.y = 0.6;
    parts[3]!.position.y = 1.32;
    for (const p of parts) {
      (p.material as THREE.Material).side = THREE.DoubleSide;
      g.add(p);
      glass(p, 'e');
    }
    g.visible = false;
    group.add(g);
    keep.add(g);
    walkers.push({ g, start: 8 + i * 27 + r() * 20, dir: i % 2 ? -1 : 1, x: HX + 1.4 + r() * 2.2 });
  }

  /* --------------------- AN01 rain and AN02 droplets ------------------- */

  const uTime = { value: 0 };
  {
    // 180 streaks (page 12), slanting 12 degrees, 5-7 m/s.
    const rainMat = new THREE.MeshBasicMaterial({ color: P.cool, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    const rain = streakMesh(
      180, r,
      () => [HX + 0.35 + r() * 5.5, -8 + r() * 13, r() * 6, 5 + r() * 2],
      { w: 0.012, h: 0.34 },
      { y0: -0.2, h: 6.0, slant: Math.tan((12 * Math.PI) / 180) },
      rainMat, uTime, 'vv-rain'
    );
    glass(rain, 'e');
    // 12 trails per pane on the outer face, 0.12-0.3 m/s, respawning at the top.
    const dropMat = new THREE.MeshBasicMaterial({ map: dropTex(), color: P.cool, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    const drops = streakMesh(
      36, r,
      (i) => {
        const pane = Math.floor(i / 12);
        const z0 = GLASS_Z0 + MULL + pane * (PANE_W + MULL);
        return [HX + TW / 2 + 0.035, z0 + 0.05 + r() * (PANE_W - 0.1), r() * 2.3, 0.12 + r() * 0.18];
      },
      { w: 0.012, h: 0.11 },
      { y0: SILL + MULL, h: PANE_H - MULL * 2 - 0.12, slant: 0 },
      dropMat, uTime, 'vv-drops'
    );
    glass(drops, 'e');
  }

  /* ------------------------------- the air ----------------------------- */

  const motes = makeDust(20, { x: HX * 1.6, y: 2.4, z: HZ * 1.6 }, P.warm, 0.03, 0.14);
  group.add(motes);
  keep.add(motes);

  /* --------------------------- shadows, merged ------------------------- */

  const shadowMat = new THREE.MeshBasicMaterial({ map: blob, color: P.shadow, transparent: true, opacity: 0.3, depthWrite: false });
  for (const [side, list] of shadowGeo.entries()) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const me = new THREE.Mesh(merged, side === 'room' ? shadowMat : shadowMat.clone());
    me.renderOrder = 1;
    group.add(me);
    if (side !== 'room') glass(me, side);
  }

  /* ---------------------- into the game's units ------------------------ */

  const root = new THREE.Group();
  group.scale.setScalar(VINYL_SCALE);
  root.add(group);
  for (const c of colliders) {
    c.min.multiplyScalar(VINYL_SCALE);
    c.max.multiplyScalar(VINYL_SCALE);
  }
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= VINYL_SCALE;
    pl.intensity *= Math.pow(VINYL_SCALE, pl.decay);
  }

  /* ------------------------------- bake -------------------------------- */

  const shell = bake(root, group, keep, shellOf, new Set<THREE.Object3D>([...lampShades]));

  /* ------------------------------ seats -------------------------------- */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  /* ------------------------------ the loop ----------------------------- */

  const SPIN = (Math.PI * 2) / 1.8; // AN03: 33 1/3 rpm
  let walkClock = 0;
  const tick = (t: number, dt: number): void => {
    uTime.value = t;
    // AN03: the disc and its label turn, the spindle does not.
    tt.platter.rotation.y -= dt * SPIN;
    // AN04: a very slow inward drift over 20 minutes, then a 2 s lift
    // back to the lead-in; it never swings during playback.
    const cyc = t % 1200;
    const drift = cyc < 2 ? 1 - cyc / 2 : (cyc - 2) / 1198;
    tt.arm.rotation.y = 0.42 + drift * 0.32;
    tt.arm.rotation.x = cyc < 2 ? -Math.sin((cyc / 2) * Math.PI) * 0.06 : 0;
    // AN05: grilles breathe 2-4 Hz, a fraction of a millimetre.
    for (const [i, gr] of grilles.entries()) gr.position.z = 0.137 + Math.sin(t * (2.6 + i * 0.7) * Math.PI * 2) * 0.0012;
    // AN09: minute hand follows the local clock; the second hand steps.
    const now = new Date();
    const sec = now.getSeconds();
    const min = now.getMinutes() + sec / 60;
    secHand.rotation.z = -(sec / 60) * Math.PI * 2;
    minHand.rotation.z = -(min / 60) * Math.PI * 2;
    hourHand.rotation.z = -(((now.getHours() % 12) + min / 60) / 12) * Math.PI * 2;
    // AN06: umbrellas, one crossing at a time per walker, 0.9 m/s.
    walkClock += Math.min(dt, 0.1);
    for (const w of walkers) {
      const e = walkClock - w.start;
      const across = 22;
      if (e < 0) continue;
      const p = e * 0.9;
      if (p > across) {
        w.g.visible = false;
        w.start = walkClock + 45 + r() * 45;
        w.dir = -w.dir;
        continue;
      }
      w.g.visible = true;
      const z = w.dir > 0 ? -11 + p : 11 - p;
      w.g.position.set(w.x, -0.12 + Math.abs(Math.sin(e * 5.4)) * 0.025, z);
      w.g.rotation.y = w.dir > 0 ? 0 : Math.PI;
    }
  };

  return {
    group: root,
    colliders,
    seats,
    lampShades,
    lights,
    dust: motes,
    shell,
    glaze,
    // Above every wall member and below the beams (lowest at 3.28 m).
    ceilingY: 3.2 * VINYL_SCALE,
    tick,
  };
}

/* -------------------------------- bake -------------------------------- */

/**
 * Merges every static, opaque mesh into one mesh per material — and, for
 * the shell, one per wall and material — so the room draws in a few dozen
 * calls. Moving parts, glass, lamp shades and anything transparent are
 * left as they are. Returns the shell list for game.ts's wall fade:
 * merged wall meshes plus the moving members that belong to a wall.
 */
function bake(
  root: THREE.Group,
  group: THREE.Group,
  keep: Set<THREE.Object3D>,
  shellOf: Map<THREE.Object3D, string>,
  never: Set<THREE.Object3D>
): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; side: string | null; geos: THREE.BufferGeometry[] }>();
  const doomed: THREE.Mesh[] = [];
  const shell: THREE.Mesh[] = [];
  group.traverse((obj) => {
    const me = obj as THREE.Mesh;
    if (!me.isMesh) return;
    let side: string | null = null;
    let kept = never.has(me);
    for (let o: THREE.Object3D | null = me; o && o !== root; o = o.parent) {
      if (keep.has(o)) kept = true;
      if (side === null && shellOf.has(o)) side = shellOf.get(o)!;
    }
    const multi = Array.isArray(me.material);
    const mat = multi ? null : (me.material as THREE.Material);
    const transparent = multi
      ? (me.material as THREE.Material[]).some((m2) => m2.transparent)
      : mat!.transparent;
    if (transparent) return;
    if (kept || multi || (me as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) {
      if (side) shell.push(me);
      return;
    }
    const g = me.geometry.clone();
    g.applyMatrix4(me.matrixWorld);
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    for (const name of Object.keys(flat.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') flat.deleteAttribute(name);
    }
    if (!flat.getAttribute('uv')) {
      flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(flat.getAttribute('position').count * 2), 2));
    }
    flat.clearGroups();
    const key = `${side ?? 'room'}|${mat!.uuid}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat: mat!, side, geos: [] };
      buckets.set(key, bucket);
    }
    bucket.geos.push(flat);
    doomed.push(me);
  });
  for (const me of doomed) me.parent?.remove(me);
  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const out = new THREE.Mesh(merged, bucket.mat);
    root.add(out);
    if (bucket.side) shell.push(out);
  }
  return shell;
}
