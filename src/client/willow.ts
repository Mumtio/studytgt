import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from '../shared/rooms';
import {
  LAYOUTS,
  WILLOW_IX as IX,
  WILLOW_IZ as IZ,
  WILLOW_PALETTE as P,
  WILLOW_SCALE as WS,
} from '../shared/rooms';
import { matte, surface } from './mats';
import { applyShadows, canvasTex, hex, m, makeDust, placeSeats, mute, shade, type RoomBuild } from './voxel';

/* ------------------------------------------------------------------ *
 * The Willow Library.
 *
 * Dark academia on a rainy afternoon, built from its environment spec:
 * rain sliding down three tall arched windows, green banker lamps over
 * open books, walnut and burgundy and emerald, and a small fire.
 *
 * Every asset pages 04-08 inventory is here at the count and dimensions
 * given, and each keeps its spec ID in a comment so a piece on screen can
 * be traced to its line. The footprint is the one departure -- 13 x 10 m
 * rather than 16 x 12 -- and its reasoning is beside WILLOW_SCALE in
 * shared/rooms.ts.
 *
 * Drawn in the spec's metres, x east and z south (north is -z), then set
 * down WILLOW_SCALE larger at the end, as the lodge is.
 *
 * Performance is the build's other contract (page 15: 60 fps desktop, 30
 * on a phone). Nothing here is one mesh per box. Every piece goes through
 * the Kit below, which merges geometry by material and by which wall it
 * belongs to, so the whole room is about a hundred draw calls. Weather,
 * droplets and puddle ripples move in vertex and fragment shaders off one
 * time uniform, so they cost the CPU nothing per frame and cannot stutter
 * or grow over the 30-minute endurance check.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.willow;

/* ---------------------------- dimensions ---------------------------- */

/** Page 03: ceiling 4.2 m. */
const H = 4.2;
/** Wall thickness: enough for the window reveals to read as deep. */
const WT = 0.2;
/** ARCH-02: walnut raised panels to 1.05 m. */
const WAINS = 1.05;
/** How far the wainscot stands proud of the plaster. */
const WAINS_D = 0.03;

/**
 * ARCH-01: three 1.8 x 2.8 m arched windows in the east wall.
 *
 * The sill is at the wainscot line, so the panelling runs unbroken under
 * the glass and the 0.75 m window desks tuck beneath a deep sill. The
 * head is then at 3.85, under the 4.2 ceiling with a 0.35 m band of
 * plaster above.
 */
const WIN_W = 1.8;
const WIN_H = 2.8;
const WIN_R = WIN_W / 2;
const SILL = WAINS;
const SPRING = SILL + WIN_H - WIN_R;
/** Two over the window desks, one south of the hearth. */
const WIN_Z = [-3.65, -1.45, 3.65] as const;

/** ARCH-05: the hearth on the east wall, in the lounge zone. */
const HEARTH_Z = 1.35;
const BREAST_W = 1.7;
const BREAST_D = 0.35;
const BREAST_X = IX - BREAST_D;
const FIRE_W = 0.8;
const FIRE_H = 0.75;
const FIRE_BASE = 0.1;

/** ARCH-06: the pair of 0.85 m doors in the south-west corner. */
const DOOR_X = -4.9;
const DOOR_W = 1.7;
const DOOR_H = 2.3;

/** F01: the long study table. */
const TABLE_Z = -0.6;
const TABLE_W = 3.6;
const TABLE_D = 1.15;
const TABLE_H = 0.75;

/** F03: four window desks along the east wall, back to the wainscot. */
const DESK_Z = [-4.2, -3.1, -2.0, -0.9] as const;
const DESK_X = IX - WAINS_D - 0.005 - 0.3;

/** F08: five 1 m bays along the north wall, from the west corner. */
const STACK_X0 = -6.4;
const STACK_D = 0.38;
const STACK_H = 2.8;

/** F10 and P04: the librarian's desk and the card catalogue behind it. */
const LIB_X = 0.9;
const LIB_Z = -3.3;

/** F04: four carrels against the south wall. */
const CARREL_X = [-1.5, -0.5, 0.5, 1.5] as const;
const CARREL_D = 0.65;
const CARREL_Z = IZ - WAINS_D - 0.005 - CARREL_D / 2;

/** ARCH-07: the ceiling beams. Below this a shell piece is a wall. */
const BEAM_H = 0.2;
const CEILING_LINE = H - BEAM_H - 0.04;

/* ------------------------------ helpers ----------------------------- */

/** Seeded, so a returning player sees the same room (page 07). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const C = {
  wall: hex(P.wall),
  panel: hex(P.panel),
  floor: hex(P.floor),
  wood: hex(P.wood),
  wood2: hex(P.wood2),
  metal: hex(P.metal),
  textile: hex(P.textile),
  textile2: hex(P.textile2),
  accent: hex(P.accent),
  leaf: hex(P.leaf),
  paper: hex(P.paper),
  shadow: hex(P.shadow),
  sky: hex(P.sky),
  warm: hex(P.warm),
  cool: hex(P.cool),
} as const;

/**
 * Scales a box's UVs to metres, face by face.
 *
 * BoxGeometry maps every face 0..1 whatever its size, so a texture on a
 * 3.6 m table top and on a 5 cm drawer front would be stretched by
 * different amounts. With every UV in metres, one texture repeat means
 * one tile of real size everywhere -- page 15's "consistent texel density".
 */
function metreUV(g: THREE.BoxGeometry, w: number, h: number, d: number): void {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // px, nx, py, ny, pz, nz: four vertices each.
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f]!;
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * su, uv.getY(k) * sv);
    }
  }
}

function compose(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );
}

/** Which wall a piece belongs to; 'room' is everything free-standing. */
type Side = 'room' | 'n' | 's' | 'e' | 'w' | 'up';
type MatLike = THREE.Material | number | string;

/**
 * The room's modelling kit: everything is added here and merged at the
 * end into one mesh per (wall, material).
 *
 * The wall a piece belongs to matters because the camera fades a whole
 * wall when it is looking through it, and the player asked that the
 * bookcases, windows, hearth and carrels on that wall go with it. game.ts
 * sorts shell meshes into walls by where their bounding box sits, so a
 * merged mesh must never straddle two walls -- hence the key.
 *
 * Pieces are placed in a local frame (`at`), so a chair is written once
 * in its own axes, facing +z, and set down anywhere at any yaw.
 */
class Kit {
  private buckets = new Map<string, { mat: THREE.Material; side: Side; geos: THREE.BufferGeometry[] }>();
  private matIds = new Map<THREE.Material, number>();
  private frame = new THREE.Matrix4();
  private stack: { frame: THREE.Matrix4; side: Side }[] = [];
  side: Side = 'room';
  readonly colliders: THREE.Box3[] = [];
  /** Materials that are see-through and fade with their wall as glaze. */
  readonly glazeMats = new Set<THREE.Material>();

  at(x: number, y: number, z: number, ry: number, fn: () => void, side?: Side): void {
    this.stack.push({ frame: this.frame.clone(), side: this.side });
    this.frame = this.frame.clone().multiply(compose(x, y, z, 0, ry, 0));
    if (side) this.side = side;
    fn();
    const s = this.stack.pop()!;
    this.frame = s.frame;
    this.side = s.side;
  }

  onSide(side: Side, fn: () => void): void {
    const was = this.side;
    this.side = side;
    fn();
    this.side = was;
  }

  /** The current frame, for a piece that has to be its own mesh. */
  place(obj: THREE.Object3D, x: number, y: number, z: number, ry = 0): void {
    const mtx = this.frame.clone().multiply(compose(x, y, z, 0, ry, 0));
    mtx.decompose(obj.position, obj.quaternion, obj.scale);
  }

  private mat(c: MatLike): THREE.Material {
    return typeof c === 'number' || typeof c === 'string' ? m(c) : c;
  }

  geo(g: THREE.BufferGeometry, c: MatLike, local?: THREE.Matrix4): void {
    let flat = g;
    if (g.index) {
      flat = g.toNonIndexed();
      g.dispose();
    }
    flat.clearGroups();
    for (const name of Object.keys(flat.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') flat.deleteAttribute(name);
    }
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    if (!flat.getAttribute('uv')) {
      const n = flat.getAttribute('position').count;
      flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (local) flat.applyMatrix4(local);
    flat.applyMatrix4(this.frame);
    const mat = this.mat(c);
    let id = this.matIds.get(mat);
    if (id === undefined) {
      id = this.matIds.size;
      this.matIds.set(mat, id);
    }
    const key = `${this.side}:${id}`;
    const b = this.buckets.get(key);
    if (b) b.geos.push(flat);
    else this.buckets.set(key, { mat, side: this.side, geos: [flat] });
  }

  box(w: number, h: number, d: number, c: MatLike, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    metreUV(g, w, h, d);
    this.geo(g, c, compose(x, y, z, rx, ry, rz));
  }

  /** A box given by its floor-centre rather than its middle. */
  stand(w: number, h: number, d: number, c: MatLike, x: number, y: number, z: number, ry = 0): void {
    this.box(w, h, d, c, x, y + h / 2, z, 0, ry, 0);
  }

  cyl(rt: number, rb: number, h: number, seg: number, c: MatLike, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.geo(new THREE.CylinderGeometry(rt, rb, h, seg), c, compose(x, y, z, rx, ry, rz));
  }

  sphere(r: number, c: MatLike, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void {
    const g = new THREE.SphereGeometry(r, 10, 7);
    g.scale(sx, sy, sz);
    this.geo(g, c, compose(x, y, z));
  }

  /** A flat quad lying on a surface, uv 0..1 -- decals, rugs, pools. */
  decal(w: number, d: number, c: MatLike, x: number, y: number, z: number, ry = 0): void {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    this.geo(g, c, compose(x, y, z, 0, ry, 0));
  }

  /**
   * A collider from a box in the current local frame.
   *
   * Turned furniture gets the world box around its turned footprint,
   * which is a little generous at 45 degrees and exact square-on.
   */
  solid(x: number, y: number, z: number, w: number, h: number, d: number): void {
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          v.set(x + (sx * w) / 2, y + (sy * h) / 2, z + (sz * d) / 2).applyMatrix4(this.frame);
          box.expandByPoint(v);
        }
      }
    }
    this.colliders.push(box);
  }

  flush(group: THREE.Group, shell: THREE.Object3D[], glaze: THREE.Mesh[], flat: THREE.Object3D[]): void {
    for (const [key, b] of this.buckets) {
      const merged = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.name = `willow:${key}`;
      group.add(mesh);
      if (this.glazeMats.has(b.mat)) {
        flat.push(mesh);
        if (b.side !== 'room') {
          mesh.userData['glazeSide'] = b.side;
          glaze.push(mesh);
        }
      } else if (b.side !== 'room') {
        shell.push(mesh);
      }
    }
    this.buckets.clear();
  }
}

/* ----------------------------- textures ----------------------------- */

function tiled(t: THREE.Texture, metres: number): THREE.Texture {
  t.repeat.set(1 / metres, 1 / metres);
  return t;
}

function smooth(t: THREE.Texture): THREE.Texture {
  t.magFilter = THREE.LinearFilter;
  return t;
}

/**
 * ARCH-03: herringbone parquet, 18 x 55 cm boards.
 *
 * Drawn square-on as a 1 x 3 herringbone (0.18 x 0.54 m boards, 6 x 6
 * board-widths to the repeat) and turned 45 degrees by the texture's own
 * rotation, which is how the pattern reads as a run of chevrons down the
 * room. Every board gets its own small shift in lightness and a few grain
 * lines; the joints are narrow and dark.
 */
function parquetTexture(): THREE.Texture {
  const R = rng(31);
  const t = canvasTex(384, (ctx, s) => {
    const u = s / 6;
    ctx.fillStyle = C.floor;
    ctx.fillRect(0, 0, s, s);
    const board = (x: number, y: number, w: number, h: number, horiz: boolean): void => {
      const col = shade(C.floor, (R() - 0.5) * 0.05);
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          const px = x * u + ox;
          const py = y * u + oy;
          ctx.fillStyle = col;
          ctx.fillRect(px, py, w * u, h * u);
          ctx.fillStyle = 'rgba(32,29,32,0.22)';
          for (let g = 0; g < 4; g++) {
            if (horiz) ctx.fillRect(px + R() * w * u * 0.3, py + 4 + R() * (h * u - 8), w * u * (0.4 + R() * 0.5), 1);
            else ctx.fillRect(px + 4 + R() * (w * u - 8), py + R() * h * u * 0.3, 1, h * u * (0.4 + R() * 0.5));
          }
          ctx.fillStyle = 'rgba(32,29,32,0.6)';
          ctx.fillRect(px, py, w * u, 1);
          ctx.fillRect(px, py, 1, h * u);
        }
      }
    };
    // Lattice a = (1,1), b = (3,-3): one horizontal and one vertical board
    // per lattice cell, which tiles the plane with no gaps or overlaps.
    for (let i = -8; i <= 8; i++) {
      for (let j = -4; j <= 4; j++) {
        const ox = i + 3 * j;
        const oy = i - 3 * j;
        if (ox < -5 || ox > 7 || oy < -5 || oy > 8) continue;
        board(ox, oy, 3, 1, true);
        board(ox + 3, oy - 2, 1, 3, false);
      }
    }
  });
  t.repeat.set(1 / 1.08, 1 / 1.08);
  t.rotation = Math.PI / 4;
  return t;
}

/** ARCH-02: cream plaster above the wainscot, faintly mottled. */
function plasterTexture(): THREE.Texture {
  const R = rng(7);
  return tiled(
    canvasTex(256, (ctx, s) => {
      ctx.fillStyle = C.wall;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        const x = R() * s;
        const y = R() * s;
        const r = 14 + R() * 40;
        const dark = R() < 0.55;
        for (const ox of [-s, 0, s]) {
          for (const oy of [-s, 0, s]) {
            const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
            g.addColorStop(0, dark ? 'rgba(32,29,32,0.014)' : 'rgba(244,232,207,0.02)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
          }
        }
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = R() < 0.5 ? 'rgba(32,29,32,0.025)' : 'rgba(244,232,207,0.03)';
        ctx.fillRect(Math.floor(R() * s), Math.floor(R() * s), 1, 1);
      }
    }),
    2
  );
}

/**
 * Long grain in one wood token, along u.
 *
 * Page 05 asks for "visible long grain" on the walnut and "restrained
 * grain" on the secondary timber; `amount` is that difference.
 */
function grainTexture(base: string, seed: number, amount: number): THREE.Texture {
  const R = rng(seed);
  return tiled(
    canvasTex(256, (ctx, s) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) {
        const y = R() * s;
        const light = R() < 0.4;
        ctx.fillStyle = light ? `rgba(244,232,207,${0.035 * amount})` : `rgba(32,29,32,${0.16 * amount})`;
        const h = 1 + Math.floor(R() * 2);
        let x = 0;
        while (x < s) {
          const len = 20 + R() * 90;
          ctx.fillRect(x, y + Math.sin(x * 0.03 + i) * 2, len, h);
          x += len + R() * 12;
        }
      }
      for (let k = 0; k < 2; k++) {
        const x = R() * s;
        const y = R() * s;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
        g.addColorStop(0, `rgba(32,29,32,${0.35 * amount})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 8, y - 8, 16, 16);
      }
    }),
    1
  );
}

/** F11: a muted Persian rug in burgundy and cream, uv 0..1 over the rug. */
function rugTexture(): THREE.Texture {
  const R = rng(13);
  const t = canvasTex(256, (ctx, s) => {
    ctx.fillStyle = C.panel;
    ctx.fillRect(0, 0, s, s);
    const band = (inset: number, w: number, col: string): void => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.strokeRect(inset, inset, s - inset * 2, s - inset * 2);
    };
    band(6, 6, C.wall);
    band(14, 4, C.shadow);
    band(28, 14, C.wood);
    band(42, 2, C.wall);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const x = s / 2 + Math.cos(a) * (s / 2 - 30);
      const y = s / 2 + Math.sin(a) * (s / 2 - 30);
      if (x > 20 && x < s - 20 && y > 20 && y < s - 20) continue;
    }
    // The border's repeating flowers.
    ctx.fillStyle = C.textile2;
    for (let x = 34; x < s - 30; x += 16) {
      for (const y of [30, s - 30]) {
        ctx.fillRect(x, y - 2, 4, 4);
        ctx.fillRect(y - 2, x, 4, 4);
      }
    }
    // The field: a lozenge medallion and a scatter of small motifs.
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = C.wood;
    ctx.fillRect(-52, -52, 104, 104);
    ctx.fillStyle = C.accent;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(-40, -40, 80, 80);
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.wall;
    ctx.fillRect(-14, -14, 28, 28);
    ctx.fillStyle = C.shadow;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
    for (let i = 0; i < 40; i++) {
      const x = 60 + R() * (s - 120);
      const y = 60 + R() * (s - 120);
      if (Math.abs(x - s / 2) + Math.abs(y - s / 2) < 80) continue;
      ctx.fillStyle = R() < 0.5 ? 'rgba(244,232,207,0.55)' : 'rgba(32,29,32,0.5)';
      ctx.fillRect(x, y, 4, 4);
    }
    // Wear: the pile flattened, a few lighter pixels.
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = 'rgba(244,232,207,0.06)';
      ctx.fillRect(Math.floor(R() * s), Math.floor(R() * s), 1, 1);
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** ARCH-08 cork lining and the notice board: tile 0.5 m. */
function corkTexture(): THREE.Texture {
  const R = rng(5);
  return tiled(
    canvasTex(128, (ctx, s) => {
      ctx.fillStyle = C.textile2;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1300; i++) {
        ctx.fillStyle = R() < 0.6 ? 'rgba(32,29,32,0.16)' : 'rgba(244,232,207,0.12)';
        ctx.fillRect(Math.floor(R() * s), Math.floor(R() * s), 1 + Math.floor(R() * 2), 1);
      }
    }),
    0.5
  );
}

/** The courtyard's wet brick, wall and paving alike: tile 1 m. */
function brickTexture(paving: boolean): THREE.Texture {
  const R = rng(paving ? 61 : 67);
  return tiled(
    canvasTex(256, (ctx, s) => {
      ctx.fillStyle = C.shadow;
      ctx.fillRect(0, 0, s, s);
      const rows = paving ? 10 : 12;
      const bh = s / rows;
      const bw = paving ? s / 5 : s / 4;
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? bw / 2 : 0;
        for (let c = -1; c < s / bw + 1; c++) {
          // Paving is wet stone, not brick red: the burgundy reads saturated
          // in a band right across the floor plane, so it is muted down.
          const base = paving
            ? R() < 0.6 ? mute(C.floor, 0.4, -0.04) : mute(C.wood2, 0.35, -0.08)
            : R() < 0.7 ? C.panel : C.floor;
          ctx.fillStyle = shade(base, (R() - 0.6) * 0.035);
          ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 3, bh - 3);
          // Wet: a cool sheen on the upper edge of some.
          if (R() < 0.35) {
            ctx.fillStyle = 'rgba(180,207,227,0.10)';
            ctx.fillRect(c * bw + off + 3, r * bh + 2, bw - 6, 2);
          }
        }
      }
    }),
    paving ? 1.2 : 1
  );
}

/** Ivy over the courtyard wall: alpha-cut leaves, densest at the top. */
function ivyTexture(): THREE.Texture {
  const R = rng(17);
  const t = canvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const x = R() * s;
      const y = Math.pow(R(), 1.5) * s;
      ctx.fillStyle = shade(C.leaf, (R() - 0.6) * 0.08);
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + R() * 4, 3 + R() * 3, R() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trailing strands hanging below the mass.
    for (let i = 0; i < 26; i++) {
      let x = R() * s;
      let y = s * 0.45;
      const len = s * (0.2 + R() * 0.4);
      for (let k = 0; k < len; k += 4) {
        x += (R() - 0.5) * 3;
        y += 4;
        ctx.fillStyle = shade(C.leaf, (R() - 0.5) * 0.1);
        ctx.fillRect(x, y, 4, 3);
      }
    }
  });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Page 03: "blurred tree silhouettes" beyond the courtyard. */
function treeTexture(seed: number): THREE.Texture {
  const R = rng(seed);
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.filter = 'blur(3px)';
    ctx.fillStyle = C.leaf;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(s / 2 - 3, s * 0.55, 6, s * 0.45);
    for (let i = 0; i < 22; i++) {
      const a = R() * Math.PI * 2;
      const r = R() * s * 0.28;
      ctx.beginPath();
      ctx.arc(s / 2 + Math.cos(a) * r, s * 0.38 + Math.sin(a) * r * 0.9, 10 + R() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return smooth(t);
}

/** The overcast sky behind everything: the exterior token, greying down. */
function skyTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, shade(C.sky, -0.06));
    g.addColorStop(0.6, C.sky);
    g.addColorStop(1, shade(C.sky, 0.12));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return smooth(t);
}

/** A soft round falloff, for contact shadows and lamp pools. */
function blobTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return smooth(t);
}

/** A falloff across one axis: the soft darkening where floor meets wall. */
function edgeTexture(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return smooth(t);
}

/**
 * A03: 8 flame frames, 4 x 2 in one atlas.
 *
 * Warm core to accent edge to nothing. Drawn once; the frame is chosen
 * by moving the texture offset at 10 fps, which is all the fire costs.
 */
function flameTexture(): THREE.Texture {
  const R = rng(23);
  const t = canvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const fw = s / 4;
    const fh = s / 2;
    for (let f = 0; f < 8; f++) {
      const ox = (f % 4) * fw;
      const oy = Math.floor(f / 4) * fh;
      for (let k = 0; k < 4; k++) {
        const cx = ox + fw * (0.25 + R() * 0.5);
        const base = oy + fh * 0.96;
        const top = oy + fh * (0.12 + R() * 0.35);
        const w = fw * (0.14 + R() * 0.16);
        const g = ctx.createLinearGradient(0, base, 0, top);
        g.addColorStop(0, 'rgba(255,212,154,0.95)');
        g.addColorStop(0.45, 'rgba(255,212,154,0.75)');
        g.addColorStop(0.8, 'rgba(184,71,74,0.55)');
        g.addColorStop(1, 'rgba(184,71,74,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - w, base);
        ctx.quadraticCurveTo(cx - w * 1.1, (base + top) / 2, cx + (R() - 0.5) * w, top);
        ctx.quadraticCurveTo(cx + w * 1.1, (base + top) / 2, cx + w, base);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(0.25, 0.5);
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return smooth(t);
}

/**
 * P08: four botanical engravings in one 2 x 2 atlas.
 *
 * Original line drawings -- a fern, a willow sprig, a flowering stem and
 * a seed head -- in the shadow token on paper. No text, no plate marks
 * copied from anything.
 */
function engravingTexture(): THREE.Texture {
  const R = rng(41);
  return canvasTex(256, (ctx, s) => {
    const q = s / 2;
    for (let i = 0; i < 4; i++) {
      const ox = (i % 2) * q;
      const oy = Math.floor(i / 2) * q;
      ctx.fillStyle = C.paper;
      ctx.fillRect(ox, oy, q, q);
      ctx.strokeStyle = 'rgba(32,29,32,0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 8, oy + 8, q - 16, q - 16);
      ctx.strokeStyle = 'rgba(32,29,32,0.85)';
      ctx.fillStyle = 'rgba(70,98,74,0.55)';
      const cx = ox + q / 2;
      const by = oy + q - 18;
      ctx.beginPath();
      ctx.moveTo(cx, by);
      ctx.quadraticCurveTo(cx + (R() - 0.5) * 20, oy + q / 2, cx + (R() - 0.5) * 10, oy + 22);
      ctx.stroke();
      const n = 7 + Math.floor(R() * 4);
      for (let k = 1; k < n; k++) {
        const y = by - ((by - oy - 26) * k) / n;
        const len = (i === 0 ? 30 : 18) * (1 - k / (n + 2)) + 6;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(cx + dir * len * 0.55, y - 3, len * 0.55, i === 1 ? 2 : 4, dir * -0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      if (i === 2 || i === 3) {
        ctx.beginPath();
        ctx.arc(cx, oy + 26, i === 2 ? 9 : 12, 0, Math.PI * 2);
        ctx.fillStyle = i === 2 ? 'rgba(184,71,74,0.45)' : 'rgba(167,138,82,0.45)';
        ctx.fill();
        ctx.stroke();
      }
    }
  });
}

/**
 * P01: the six readable covers, 3 x 2 in one atlas.
 *
 * Invented titles, set in the room's own colours. Page 08 forbids real
 * book covers, so none of these is one.
 */
const COVER_TITLES = [
  ['A FIELD GUIDE', 'TO RAIN'],
  ['BOTANY OF', 'WET PLACES'],
  ['WILLOW', '& ASH'],
  ['NOTES ON', 'QUIET'],
  ['THE LAMP-LIT', 'YEAR'],
  ['OLD MAPS OF', 'THE MOOR'],
] as const;
const COVER_COLS = [C.textile, C.panel, C.wood2, C.textile, C.panel, C.wood] as const;

function coverTexture(): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    const cw = s / 3;
    const ch = s / 2;
    for (let i = 0; i < 6; i++) {
      const ox = (i % 3) * cw;
      const oy = Math.floor(i / 3) * ch;
      ctx.fillStyle = COVER_COLS[i]!;
      ctx.fillRect(ox, oy, cw, ch);
      ctx.strokeStyle = C.metal;
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + 6, oy + 6, cw - 12, ch - 12);
      ctx.fillStyle = C.paper;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      const [a, b] = COVER_TITLES[i]!;
      ctx.fillText(a, ox + cw / 2, oy + ch * 0.4);
      ctx.fillText(b, ox + cw / 2, oy + ch * 0.4 + 12);
      ctx.fillStyle = C.metal;
      ctx.fillRect(ox + cw / 2 - 8, oy + ch * 0.68, 16, 2);
    }
  });
}

/** F04's "four unique numbers": brass plates 1-4 in one strip. */
function numberTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    const w = s / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = C.metal;
      ctx.fillRect(i * w, 0, w, s);
      ctx.fillStyle = C.shadow;
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), i * w + w / 2, s / 2);
    }
  });
}

/** P06: the mantel clock's face. */
function clockTexture(): THREE.Texture {
  return smooth(
    canvasTex(64, (ctx, s) => {
      ctx.fillStyle = C.paper;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = C.shadow;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = s * 0.4;
        const len = i % 3 === 0 ? 5 : 3;
        ctx.save();
        ctx.translate(s / 2 + Math.sin(a) * r, s / 2 - Math.cos(a) * r);
        ctx.rotate(a);
        ctx.fillRect(-1, 0, 2, len);
        ctx.restore();
      }
    })
  );
}

/** P03: muted blue sea, parchment continents. */
function globeTexture(): THREE.Texture {
  const R = rng(29);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = C.sky;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = C.paper;
    for (let k = 0; k < 6; k++) {
      const cx = R() * s;
      const cy = s * 0.2 + R() * s * 0.6;
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(cx + (R() - 0.5) * 30, cy + (R() - 0.5) * 22, 3 + R() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(32,29,32,0.25)';
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * s) / 6);
      ctx.lineTo(s, (i * s) / 6);
      ctx.stroke();
    }
  });
}

/** Pinned notices on the board: ruled lines of handwriting. */
function noteTexture(): THREE.Texture {
  const R = rng(37);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(32,29,32,0.55)';
    for (let y = 10; y < s - 6; y += 7) {
      ctx.fillRect(6, y, 20 + R() * 32, 2);
    }
  });
}

/* ----------------------------- shaders ------------------------------ */

const GLSL_HASH = `
float wlHash(float n) { return fract(sin(n) * 43758.5453123); }
float wlHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
`;

/**
 * A01: rain, as merged streak quads that fall in the vertex shader.
 *
 * Each streak carries (phase, top, span, speed) and its height is
 * top - mod(phase + t * speed, span), so the field loops seamlessly with
 * a fixed vertex count -- it cannot leak, restart or grow, and moving it
 * costs nothing on the CPU.
 *
 * On page 11's speed: "12-24 px/s at 1080p" taken literally takes a drop
 * 45-90 s to cross a window, which reads as beads hanging in the air, not
 * rain. Read as pixels per frame at 60 fps it is 720-1440 px/s, which is
 * rain at that viewing distance. The per-frame reading is the one built,
 * and this is why.
 */
function rainMesh(
  time: { value: number },
  count: number,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  top: number,
  floor: number,
  width: number,
  len: number,
  speed: [number, number],
  slant: number,
  color: number,
  opacity: number,
  seed: number
): THREE.Mesh {
  const R = rng(seed);
  const pos = new Float32Array(count * 18);
  const drop = new Float32Array(count * 24);
  for (let i = 0; i < count; i++) {
    const x = x0 + R() * (x1 - x0);
    const z = z0 + R() * (z1 - z0);
    const w = width * (0.7 + R() * 0.6);
    const l = len * (0.7 + R() * 0.6);
    const corners = [
      [x, 0, z - w / 2],
      [x, 0, z + w / 2],
      [x, l, z + w / 2 + l * slant],
      [x, 0, z - w / 2],
      [x, l, z + w / 2 + l * slant],
      [x, l, z - w / 2 + l * slant],
    ];
    const phase = R() * (top - floor);
    const sp = speed[0] + R() * (speed[1] - speed[0]);
    for (let k = 0; k < 6; k++) {
      pos.set(corners[k]!, i * 18 + k * 3);
      drop.set([phase, top, top - floor, sp], i * 24 + k * 4);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aDrop', new THREE.BufferAttribute(drop, 4));
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aDrop;\nuniform float uTime;`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        float wlFall = mod(aDrop.x + uTime * aDrop.w, aDrop.z);
        transformed.y += aDrop.y - wlFall;
        transformed.z -= wlFall * ${slant.toFixed(3)};`
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  // The vertices move in the shader, so the CPU's bounds are meaningless.
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * ARCH-01's glass, with A02's droplets running down it.
 *
 * Droplets are found procedurally from the fragment's world position:
 * columns a few centimetres wide, each with its own speed, and in every
 * column a sequence of cells that may hold a bead with a thin trail above
 * it. Roughly ten to a pane, sliding 3-9 cm/s, each living the few
 * seconds it takes to cross its cell.
 */
function glassMaterial(time: { value: number }): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: P.sky,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.uniforms['uDrop'] = { value: new THREE.Color(P.cool) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWlWorld;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvWlWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWlWorld;\nuniform float uTime;\nuniform vec3 uDrop;\n${GLSL_HASH}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vec2(vWlWorld.z, vWlWorld.y) / ${WS.toFixed(2)};
          float colW = 0.07;
          float col = floor(p.x / colW);
          float h = wlHash(col * 1.37);
          float speed = 0.03 + h * 0.06;
          float seg = 0.42;
          float yy = p.y + uTime * speed + h * 37.0;
          float cell = floor(yy / seg);
          float f = fract(yy / seg);
          float h2 = wlHash2(vec2(col, cell));
          float present = step(0.5, h2);
          vec2 d = vec2((fract(p.x / colW) - 0.5 - (h2 - 0.5) * 0.5) * colW, (f - 0.22) * seg);
          float r = 0.005 + h2 * 0.005;
          float bead = present * (1.0 - smoothstep(r * 0.5, r, length(d * vec2(1.0, 0.85))));
          float trail = present * step(0.0, d.y) * step(d.y, 0.16) * (1.0 - smoothstep(0.0008, 0.0018, abs(d.x))) * (1.0 - d.y / 0.16) * 0.45;
          float wet = max(bead, trail);
          diffuseColor.rgb = mix(diffuseColor.rgb, uDrop, wet * 0.75);
          // Scaled by the pane's own opacity, so the beads fade with the
          // wall instead of hanging in the air once the glass has gone.
          diffuseColor.a = min(1.0, diffuseColor.a + wet * 1.75 * opacity);
        }`
      );
  };
  return mat;
}

/**
 * The puddles beneath the windows, with rain ringing in them.
 *
 * Cells across the water, each with a ring that spreads and fades on its
 * own clock. The puddle itself is the sky token, which is what standing
 * water mostly shows.
 */
function puddleMaterial(time: { value: number }): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: P.sky,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.uniforms['uRing'] = { value: new THREE.Color(P.cool) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWlWorld;\nvarying vec2 vWlUv;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvWlWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWlUv = uv;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWlWorld;\nvarying vec2 vWlUv;\nuniform float uTime;\nuniform vec3 uRing;\n${GLSL_HASH}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vWlWorld.xz / ${WS.toFixed(2)};
          float cs = 0.32;
          vec2 id = floor(p / cs);
          vec2 q = fract(p / cs) - 0.5;
          float h = wlHash2(id);
          float t = fract(uTime * (0.55 + h * 0.4) + h * 9.0);
          vec2 c = vec2(wlHash2(id + 3.1), wlHash2(id + 7.7)) - 0.5;
          float dist = length(q - c * 0.5) * cs;
          float ring = (1.0 - smoothstep(0.0, 0.006, abs(dist - t * 0.12))) * (1.0 - t);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRing, ring * 0.7);
          vec2 e = vWlUv - 0.5;
          diffuseColor.a *= 1.0 - smoothstep(0.32, 0.5, length(e));
        }`
      );
  };
  return mat;
}

/* ------------------------------ builder ----------------------------- */

export function buildWillow(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const kit = new Kit();
  const lights: THREE.Light[] = [];
  const shell: THREE.Object3D[] = [];
  const glaze: THREE.Mesh[] = [];
  /** Flat and see-through things that never cast. */
  const flat: THREE.Object3D[] = [];
  const time = { value: 0 };
  const lamp = theme.light.lantern;
  const R = rng(1871);

  /* -------------------------- materials ---------------------------- */

  // A texture already drawn in its token goes on a white material; three
  // multiplies map by colour, and passing the token again squares it.
  const tex = (t: THREE.Texture, opts: THREE.MeshStandardMaterialParameters = {}): THREE.Material =>
    matte({ map: t, color: 0xffffff, ...opts });
  const parquet = tex(parquetTexture());
  const plaster = tex(plasterTexture());
  const walnut = surface({ map: grainTexture(C.wood, 3, 1), color: 0xffffff, roughness: 0.62 });
  const timber = surface({ map: grainTexture(C.wood2, 11, 0.6), color: 0xffffff, roughness: 0.55 });
  const rugMat = tex(rugTexture());
  const cork = tex(corkTexture());
  const engravings = tex(engravingTexture());
  const covers = tex(coverTexture());
  const numbers = surface({ map: numberTexture(), color: 0xffffff, roughness: 0.4, metalness: 0.5 });
  const notes = tex(noteTexture());
  // Brass: brushed, a narrow highlight, never chrome (page 06, F12).
  const brass = surface({ color: P.metal, roughness: 0.42, metalness: 0.55 });
  // Leather: a little sheen without gloss (F02: "no glossy sheen").
  const leather = surface({ color: P.textile, roughness: 0.7 });
  const tufted = surface({ color: P.textile2, roughness: 0.72 });
  const wool = matte({ color: P.textile });
  const burgundy = matte({ color: P.panel });

  const blobTex = blobTexture();
  const edgeTex = edgeTexture();
  /** Contact shadows: one material per wall, so a wall's fade is its own. */
  const blobMats = new Map<Side, THREE.MeshBasicMaterial>();
  const blobMat = (side: Side): THREE.MeshBasicMaterial => {
    let mat = blobMats.get(side);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: blobTex,
        color: P.shadow,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      blobMats.set(side, mat);
      kit.glazeMats.add(mat);
    }
    return mat;
  };
  /** Page 05: "a darker contact shadow under legs". */
  const blob = (x: number, y: number, z: number, w: number, d: number, ry = 0): void =>
    kit.decal(w, d, blobMat(kit.side), x, y + 0.01, z, ry);

  /**
   * Page 13: localized light masks, not an overall overlay. One material
   * per wall, like the contact shadows: game.ts fades glaze by writing its
   * material's opacity, so a shared one would dim every pool in the room
   * whenever any wall faded.
   */
  const poolMats = new Map<Side, THREE.MeshBasicMaterial>();
  const poolMat = (side: Side): THREE.MeshBasicMaterial => {
    let mat = poolMats.get(side);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: blobTex,
        color: P.warm,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      poolMats.set(side, mat);
      kit.glazeMats.add(mat);
    }
    return mat;
  };
  const windowLightMat = new THREE.MeshBasicMaterial({
    map: blobTex,
    color: P.cool,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  kit.glazeMats.add(windowLightMat);

  /* ======================= 1. THE SHELL ============================ */

  /* --------------------- ARCH-03 parquet floor -------------------- */
  {
    const g = new THREE.PlaneGeometry(IX * 2, IZ * 2);
    g.rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * IX * 2, uv.getY(i) * IZ * 2);
    const floor = new THREE.Mesh(g, parquet);
    group.add(floor);
    flat.push(floor);
    // "Subtle wear in main walkway": the route from the door north past
    // the notice board and east along the table, a breath lighter.
    const wear = new THREE.MeshBasicMaterial({
      map: blobTex,
      color: P.paper,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
    });
    kit.glazeMats.add(wear);
    kit.decal(1.6, 4.5, wear, -4.3, 0.003, 2.4);
    kit.decal(7.5, 1.7, wear, -0.5, 0.003, 2.3);
    kit.decal(1.6, 5, wear, 3.2, 0.003, -1.5);
  }

  /* -------------------- walls, by elevation ----------------------- */

  /**
   * A wall as one extruded slab with its openings cut out.
   *
   * `u` runs along the wall in the shape's own axes and `v` is up; each
   * wall's basis turns that into the room with the inner face where the
   * plan puts it and the winding kept right-handed, so no slab renders
   * inside out. The cut-outs give every opening a true reveal the depth
   * of the wall.
   */
  const slab = (side: 'n' | 's' | 'e' | 'w', shape: THREE.Shape): void => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: WT, bevelEnabled: false, curveSegments: 18 });
    const basis = new THREE.Matrix4();
    if (side === 'n') basis.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)).setPosition(0, 0, -IZ - WT);
    if (side === 's') basis.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)).setPosition(0, 0, IZ);
    if (side === 'w') basis.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(-IX, 0, 0);
    if (side === 'e') basis.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)).setPosition(IX, 0, 0);
    kit.onSide(side, () => kit.geo(g, plaster, basis));
  };
  const rect = (u0: number, u1: number, v0: number, v1: number): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(u0, v0);
    s.lineTo(u1, v0);
    s.lineTo(u1, v1);
    s.lineTo(u0, v1);
    s.closePath();
    return s;
  };

  // North: plain.
  slab('n', rect(-IX - WT, IX + WT, 0, H));
  // West: plain.
  slab('w', rect(-IZ, IZ, 0, H));
  // South: notched for the door rather than holed, because the opening
  // meets the floor and a hole may not touch its outline.
  {
    const s = new THREE.Shape();
    s.moveTo(-IX - WT, 0);
    s.lineTo(DOOR_X - DOOR_W / 2, 0);
    s.lineTo(DOOR_X - DOOR_W / 2, DOOR_H);
    s.lineTo(DOOR_X + DOOR_W / 2, DOOR_H);
    s.lineTo(DOOR_X + DOOR_W / 2, 0);
    s.lineTo(IX + WT, 0);
    s.lineTo(IX + WT, H);
    s.lineTo(-IX - WT, H);
    s.closePath();
    slab('s', s);
  }
  // East: three arched openings. In this wall's shape u = -z.
  {
    const s = rect(-IZ, IZ, 0, H);
    for (const wz of WIN_Z) {
      const uc = -wz;
      const hole = new THREE.Path();
      hole.moveTo(uc - WIN_R, SILL);
      hole.lineTo(uc + WIN_R, SILL);
      hole.lineTo(uc + WIN_R, SPRING);
      hole.absarc(uc, SPRING, WIN_R, 0, Math.PI, false);
      hole.lineTo(uc - WIN_R, SILL);
      s.holes.push(hole);
    }
    slab('e', s);
  }
  // The walls are walls to the player. Each is longer than twelve world
  // units, which game.ts reads as structure the camera may pass through.
  kit.solid(0, H / 2, -IZ - WT / 2, IX * 2 + WT * 2, H, WT);
  kit.solid(0, H / 2, IZ + WT / 2, IX * 2 + WT * 2, H, WT);
  kit.solid(-IX - WT / 2, H / 2, 0, WT, H, IZ * 2 + WT * 2);
  kit.solid(IX + WT / 2, H / 2, 0, WT, H, IZ * 2 + WT * 2);

  /* --------------------- ARCH-02 walnut wainscot ------------------- */

  /**
   * One run of raised-panel wainscot along a wall.
   *
   * A walnut ground proud of the plaster, raised fields in grained walnut
   * between 8 cm stiles, the 5 cm trim cap in the shadow token page 04
   * gives, and a skirting at the floor.
   */
  const wainscot = (side: 'n' | 's' | 'e' | 'w', from: number, to: number): void => {
    const len = to - from;
    if (len < 0.1) return;
    const c = (from + to) / 2;
    // Local frame: x along the run, +z into the room, origin at the face.
    const frames = {
      n: { x: c, z: -IZ, ry: 0 },
      s: { x: c, z: IZ, ry: Math.PI },
      w: { x: -IX, z: c, ry: Math.PI / 2 },
      e: { x: IX, z: c, ry: -Math.PI / 2 },
    } as const;
    const f = frames[side];
    // East/south frames run against the axis; mirror the centre so the run
    // covers [from, to] in world terms whichever way it faces.
    kit.at(f.x, 0, f.z, f.ry, () => {
      kit.box(len, WAINS, WAINS_D, P.wood, 0, WAINS / 2, WAINS_D / 2);
      const n = Math.max(1, Math.round(len / 0.62));
      const pw = len / n;
      for (let i = 0; i < n; i++) {
        const px = -len / 2 + pw * (i + 0.5);
        kit.box(pw - 0.12, 0.62, 0.014, walnut, px, 0.52, WAINS_D + 0.007);
        // The fielded edge: a hairline of shadow under each panel's lip.
        kit.box(pw - 0.12, 0.012, 0.016, P.shadow, px, 0.205, WAINS_D + 0.004);
      }
      kit.box(len, 0.05, WAINS_D + 0.025, P.shadow, 0, WAINS - 0.025, (WAINS_D + 0.025) / 2);
      kit.box(len, 0.12, WAINS_D + 0.018, P.wood, 0, 0.06, (WAINS_D + 0.018) / 2);
    }, side);
  };
  // North: east of the stacks only; the bookcases stand against the rest.
  wainscot('n', STACK_X0 + 5 + 0.02, IX);
  wainscot('w', -IZ, IZ);
  // South: either side of the door, behind the carrels too.
  wainscot('s', -IX, DOOR_X - DOOR_W / 2 - 0.1);
  wainscot('s', DOOR_X + DOOR_W / 2 + 0.1, IX);
  // East: broken by the chimney breast.
  wainscot('e', -IZ, HEARTH_Z - BREAST_W / 2);
  wainscot('e', HEARTH_Z + BREAST_W / 2, IZ);

  /* ------------------ the soft dark where floor meets wall ---------- */
  {
    const edgeMats = new Map<Side, THREE.MeshBasicMaterial>();
    const edge = (side: 'n' | 's' | 'e' | 'w', w: number, x: number, z: number, ry: number): void => {
      let mat = edgeMats.get(side);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({
          map: edgeTex,
          color: P.shadow,
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        });
        edgeMats.set(side, mat);
        kit.glazeMats.add(mat);
      }
      kit.onSide(side, () => kit.decal(w, 0.55, mat!, x, 0.003, z, ry));
    };
    edge('n', IX * 2, 0, -IZ + 0.275, 0);
    edge('s', IX * 2, 0, IZ - 0.275, Math.PI);
    edge('w', IZ * 2, -IX + 0.275, 0, Math.PI / 2);
    edge('e', IZ * 2, IX - 0.275, 0, -Math.PI / 2);
  }

  /* -------------------- ARCH-07 ceiling and beams ------------------- */
  kit.onSide('up', () => {
    kit.box(IX * 2 + WT * 2, 0.1, IZ * 2 + WT * 2, plaster, 0, H + 0.05, 0);
    // Cream panels divided by dark beams: five running north-south, two
    // across, coffering the ceiling into eighteen panels.
    for (const bx of [-4.33, -2.17, 0, 2.17, 4.33]) kit.box(0.16, BEAM_H, IZ * 2, P.wood, bx, H - BEAM_H / 2, 0);
    for (const bz of [-1.67, 1.67]) kit.box(IX * 2, BEAM_H * 0.8, 0.14, P.wood, 0, H - BEAM_H * 0.4, bz);
    // The cornice where wall meets ceiling, all the way round.
    kit.box(IX * 2, 0.1, 0.1, P.wood, 0, H - 0.05, -IZ + 0.05);
    kit.box(IX * 2, 0.1, 0.1, P.wood, 0, H - 0.05, IZ - 0.05);
    kit.box(0.1, 0.1, IZ * 2, P.wood, -IX + 0.05, H - 0.05, 0);
    kit.box(0.1, 0.1, IZ * 2, P.wood, IX - 0.05, H - 0.05, 0);
  });

  /* ------------------------ ARCH-01 windows ------------------------- */

  const glass = glassMaterial(time);
  kit.glazeMats.add(glass);
  for (const wz of WIN_Z) {
    kit.at(IX, 0, wz, -Math.PI / 2, () => {
      // Local: x runs along the wall (north to south is -x here, which does
      // not matter for a symmetrical window), +z is into the room, the
      // wall's inner face is z = 0 and the glass sits mid-wall.
      const gz = -WT * 0.55;
      const rectH = SPRING - SILL;
      {
        const g = new THREE.PlaneGeometry(WIN_W, rectH);
        kit.geo(g, glass, compose(0, SILL + rectH / 2, gz));
        const arch = new THREE.Shape();
        arch.moveTo(-WIN_R, 0);
        arch.absarc(0, 0, WIN_R, Math.PI, 0, true);
        arch.lineTo(-WIN_R, 0);
        kit.geo(new THREE.ShapeGeometry(arch, 18), glass, compose(0, SPRING, gz));
      }
      // Brass frame: page 04 gives the windows a #A78A52 base.
      const fd = 0.06;
      kit.box(0.05, rectH, fd, brass, -WIN_R + 0.025, SILL + rectH / 2, gz);
      kit.box(0.05, rectH, fd, brass, WIN_R - 0.025, SILL + rectH / 2, gz);
      kit.box(WIN_W, 0.05, fd, brass, 0, SILL + 0.025, gz);
      {
        const ring = new THREE.Shape();
        ring.absarc(0, 0, WIN_R, 0, Math.PI, false);
        ring.lineTo(-WIN_R + 0.05, 0);
        ring.absarc(0, 0, WIN_R - 0.05, Math.PI, 0, true);
        ring.lineTo(WIN_R, 0);
        const g = new THREE.ExtrudeGeometry(ring, { depth: fd, bevelEnabled: false, curveSegments: 20 });
        kit.geo(g, brass, compose(0, SPRING, gz - fd / 2));
      }
      // Six panes: a mullion to the crown, and transoms at mid-height and
      // at the spring line.
      kit.box(0.035, WIN_H - 0.02, 0.04, brass, 0, SILL + (WIN_H - 0.02) / 2, gz);
      kit.box(WIN_W - 0.06, 0.035, 0.04, brass, 0, SILL + rectH / 2, gz);
      kit.box(WIN_W - 0.06, 0.035, 0.04, brass, 0, SPRING, gz);
      // Brass latches where the casements meet.
      for (const ly of [SILL + rectH / 2 + 0.1, SPRING - 0.12]) {
        kit.box(0.028, 0.07, 0.03, brass, 0.03, ly, gz + 0.035);
        kit.box(0.05, 0.012, 0.012, brass, 0.045, ly + 0.02, gz + 0.05);
      }
      // The deep walnut sill, inside, holding books only (page 04).
      kit.box(WIN_W + 0.16, 0.045, 0.34, walnut, 0, SILL + 0.0225, -WT * 0.5 + 0.17);
      kit.box(WIN_W + 0.16, 0.02, 0.02, P.shadow, 0, SILL - 0.01, 0.16);
      // A few books lying and leaning along it.
      let bx = -WIN_W / 2 + 0.12 + R() * 0.2;
      const cols = [P.textile, P.panel, P.paper, P.wood2, P.accent];
      for (let i = 0; i < 5; i++) {
        const t = 0.03 + R() * 0.03;
        const hgt = 0.18 + R() * 0.08;
        kit.box(t, hgt, 0.16, cols[i % cols.length]!, bx, SILL + 0.045 + hgt / 2, 0.02, 0, 0, i === 4 ? 0.25 : 0);
        bx += t + 0.005;
      }
      blob(bx - 0.08, SILL + 0.045, 0.02, 0.3, 0.2);
    }, 'e');
    // Cool window light on the floor in front of each window.
    kit.onSide('e', () => kit.decal(2.6, 2.4, windowLightMat, IX - 1.6, 0.004, wz));
  }

  /* ----------------------- ARCH-06 entry doors ---------------------- */
  {
    const doorGlass = new THREE.MeshBasicMaterial({
      color: P.shadow,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    kit.glazeMats.add(doorGlass);
    kit.at(DOOR_X, 0, IZ, Math.PI, () => {
      // Local +z into the room. Doors sit in the opening a little back.
      const dz = -0.06;
      for (const sx of [-1, 1]) {
        const cx = (sx * DOOR_W) / 4;
        const dw = DOOR_W / 2 - 0.005;
        // Stiles, rails and a raised lower panel in walnut.
        kit.box(0.09, DOOR_H, 0.05, walnut, cx - dw / 2 + 0.045, DOOR_H / 2, dz);
        kit.box(0.09, DOOR_H, 0.05, walnut, cx + dw / 2 - 0.045, DOOR_H / 2, dz);
        kit.box(dw, 0.14, 0.05, walnut, cx, 0.07, dz);
        kit.box(dw, 0.1, 0.05, walnut, cx, 1.05, dz);
        kit.box(dw, 0.1, 0.05, walnut, cx, DOOR_H - 0.05, dz);
        kit.box(dw - 0.18, 0.86, 0.035, walnut, cx, 0.57, dz + 0.005);
        kit.box(dw - 0.26, 0.7, 0.012, P.wood, cx, 0.57, dz + 0.026);
        // Glazed upper half: two panes split by a glazing bar.
        kit.box(dw - 0.18, DOOR_H - 1.1 - 0.1, 0.01, doorGlass, cx, (1.1 + DOOR_H - 0.1) / 2, dz);
        kit.box(0.025, DOOR_H - 1.2, 0.03, P.wood, cx, (1.1 + DOOR_H - 0.1) / 2, dz + 0.01);
        // Brass pulls, either side of the meeting stiles.
        kit.box(0.02, 0.3, 0.02, brass, cx - sx * (dw / 2 - 0.11), 1.0, dz + 0.06);
        kit.box(0.02, 0.02, 0.04, brass, cx - sx * (dw / 2 - 0.11), 1.13, dz + 0.04);
        kit.box(0.02, 0.02, 0.04, brass, cx - sx * (dw / 2 - 0.11), 0.87, dz + 0.04);
      }
      // Architrave round the opening.
      kit.box(0.1, DOOR_H + 0.1, 0.04, P.wood, -DOOR_W / 2 - 0.05, (DOOR_H + 0.1) / 2, 0.02);
      kit.box(0.1, DOOR_H + 0.1, 0.04, P.wood, DOOR_W / 2 + 0.05, (DOOR_H + 0.1) / 2, 0.02);
      kit.box(DOOR_W + 0.2, 0.12, 0.05, P.wood, 0, DOOR_H + 0.06, 0.025);
      // The felt draught stopper along the foot of the doors.
      // In the coat bag's felt: a low mesh on its own is never faded by
      // game.ts, so it shares a bucket that stands above 0.4.
      kit.cyl(0.04, 0.04, DOOR_W - 0.04, 10, P.textile2, 0, 0.04, 0.05, 0, 0, Math.PI / 2);
      blob(0, 0, 0.05, DOOR_W, 0.18);
    }, 's');
  }

  /* ======================= 2. FURNITURE ============================ */

  /* -------------------------- shared bits --------------------------- */

  // Paper-bound volumes in the paper token read as bright white blocks in
  // the stacks; a muted, darker vellum keeps them cream under the lamps.
  const VELLUM = new THREE.Color(mute(C.paper, 0.7, -0.3)).getHex();
  const BOOK_COLS = [P.textile, P.textile, P.textile, P.accent, P.panel, P.panel, P.panel, VELLUM, P.wood2, P.wood2, P.floor, P.textile2] as const;
  const bookCol = (): number => BOOK_COLS[Math.floor(R() * BOOK_COLS.length)]!;
  let looseBooks = 0;

  /** A paper card facing +z, uv 0..1: notices and pinned notes. */
  const card = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rz = 0): void =>
    kit.geo(new THREE.PlaneGeometry(w, h), mat, compose(x, y, z, 0, 0, rz));

  /** A stack of books lying flat, bottom at y. */
  const stack = (n: number, x: number, y: number, z: number, ry = 0): number => {
    let top = y;
    for (let i = 0; i < n; i++) {
      const t = 0.025 + R() * 0.025;
      const w = 0.15 + R() * 0.06;
      const d = 0.21 + R() * 0.07;
      const ty = top;
      kit.at(x + (R() - 0.5) * 0.02, ty, z + (R() - 0.5) * 0.02, ry + (R() - 0.5) * 0.25, () => {
        kit.box(w, t, d, bookCol(), 0, t / 2, 0);
        // The page block, showing at the fore-edge.
        kit.box(w - 0.012, t - 0.008, 0.004, P.paper, 0, t / 2, d / 2 + 0.001);
      });
      top += t;
      looseBooks++;
    }
    blob(x, y, z, 0.32, 0.36, ry);
    return top;
  };

  /** A book stood face-out showing one of the six readable covers. */
  const coverBook = (i: number, x: number, y: number, z: number, ry: number, lean = 0.12): void => {
    const w = 0.16;
    const h = 0.23;
    kit.at(x, y, z, ry, () => {
      kit.box(w, h, 0.03, COVER_COLS[i]!, 0, h / 2, 0, -lean, 0, 0);
      const g = new THREE.PlaneGeometry(w - 0.006, h - 0.006);
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      const cu = (i % 3) / 3;
      const cv = 0.5 - Math.floor(i / 3) * 0.5;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, cu + uv.getX(k) / 3, cv + uv.getY(k) * 0.5);
      // Turned the same as the board, then pushed out to its face.
      const mtx = compose(0, h / 2, 0, -lean, 0, 0).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0155));
      kit.geo(g, covers, mtx);
      blob(0, 0, -0.03, 0.22, 0.12);
    });
    looseBooks++;
  };

  /**
   * P05: one study kit -- open book, fountain pen, pencil, folded paper
   * and a stack of no more than three books.
   *
   * In the surface's local axes, origin on the surface and +z towards the
   * sitter. It keeps to a 0.62 x 0.4 m patch, so well over half of every
   * desk stays usable, and nothing sits where the notebook and timer go.
   */
  const studyKit = (x: number, y: number, z: number, ry: number, books: number, bookmark = false, compact = false): void => {
    kit.at(x, y, z, ry, () => {
      // The open book: two pages rising a few degrees from the spine.
      kit.box(0.31, 0.012, 0.22, bookCol(), 0, 0.006, 0);
      kit.box(0.148, 0.01, 0.205, P.paper, -0.077, 0.017, 0, 0, 0, 0.06);
      kit.box(0.148, 0.01, 0.205, P.paper, 0.077, 0.017, 0, 0, 0, -0.06);
      kit.box(0.11, 0.0015, 0.004, P.shadow, -0.08, 0.0235, -0.04, 0, 0, 0.06);
      kit.box(0.09, 0.0015, 0.004, P.shadow, -0.085, 0.0235, 0.0, 0, 0, 0.06);
      kit.box(0.1, 0.0015, 0.004, P.shadow, 0.08, 0.0235, -0.02, 0, 0, -0.06);
      if (bookmark) kit.box(0.012, 0.002, 0.07, brass, 0, 0.023, -0.12);
      blob(0, 0, 0, 0.4, 0.3);
      if (compact) {
        // On a 0.45 m side table there is room for the book and the pen
        // laid across it, and nothing else.
        kit.cyl(0.0065, 0.0065, 0.12, 8, P.shadow, 0.04, 0.03, 0.02, 0, 0.6, Math.PI / 2);
        return;
      }
      // The fountain pen, uncapped, and its cap beside it.
      kit.cyl(0.0065, 0.0065, 0.12, 8, P.shadow, 0.22, 0.007, 0.04, 0, 0.5, Math.PI / 2);
      kit.cyl(0.004, 0.0015, 0.018, 6, brass, 0.272, 0.007, 0.07, 0, 0.5, Math.PI / 2);
      kit.cyl(0.0075, 0.0075, 0.05, 8, P.shadow, 0.24, 0.008, -0.05, 0, 0.3, Math.PI / 2);
      kit.box(0.002, 0.003, 0.03, brass, 0.24, 0.016, -0.05, 0, 0.3, 0);
      // The pencil.
      kit.box(0.007, 0.007, 0.17, P.textile2, -0.2, 0.0035, 0.1, 0, 1.2, 0);
      // Folded paper.
      kit.box(0.1, 0.004, 0.14, P.paper, -0.23, 0.002, -0.04, 0, -0.2, 0);
      kit.box(0.1, 0.002, 0.002, P.shadow, -0.23, 0.0045, -0.04, 0, -0.2, 0);
      blob(-0.2, 0, 0, 0.22, 0.28);
      if (books > 0) stack(books, -0.42, 0, -0.05, 0.1);
    });
  };

  /**
   * P02: a banker's lamp. Brass base and stem, a green glass shade as a
   * half-cylinder, a warm bulb under it. In local axes with the shade
   * facing +z, so `ry` points it at its reader.
   */
  const shadeGlass = surface({
    color: P.textile,
    emissive: P.textile,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const bulb = new THREE.MeshBasicMaterial({ color: P.warm });
  const bankerLamp = (x: number, y: number, z: number, ry: number): void => {
    kit.at(x, y, z, ry, () => {
      kit.cyl(0.075, 0.08, 0.025, 16, brass, 0, 0.0125, 0, 0, 0, 0);
      kit.cyl(0.05, 0.065, 0.02, 16, brass, 0, 0.035, 0, 0, 0, 0);
      kit.cyl(0.009, 0.009, 0.3, 8, brass, 0, 0.19, -0.02);
      kit.box(0.02, 0.02, 0.07, brass, 0, 0.34, 0.01);
      // The shade: a half-tube, axis across the reader, tipped towards them.
      const g = new THREE.CylinderGeometry(0.068, 0.068, 0.27, 16, 1, true, -Math.PI / 2, Math.PI);
      g.rotateZ(Math.PI / 2);
      g.rotateX(-Math.PI / 2);
      kit.geo(g, shadeGlass, compose(0, 0.355, 0.04, 0.35, 0, 0));
      kit.box(0.27, 0.006, 0.006, brass, 0, 0.36, 0.045);
      kit.sphere(0.022, bulb, -0.06, 0.33, 0.05);
      kit.sphere(0.022, bulb, 0.06, 0.33, 0.05);
      // The pull chain.
      kit.box(0.003, 0.06, 0.003, brass, 0.1, 0.3, 0.06);
      kit.sphere(0.006, brass, 0.1, 0.27, 0.06);
      blob(0, 0, 0, 0.24, 0.22);
      // A04: a steady pool on the desk in front of it.
      kit.decal(0.95, 0.75, poolMat(kit.side), 0, 0.003, 0.28);
    });
  };

  /**
   * F02: the study chair, and with a burgundy seat, F04's carrel chair.
   *
   * 0.48 x 0.50 x 0.88 m. Walnut frame, a curved back of a top rail, a
   * mid rail and three splats on a 0.32 m arc, an upholstered seat with
   * piping and a row of brass nail heads. Origin is the sitter, facing +z.
   */
  const chair = (x: number, z: number, ry: number, seat: THREE.Material): void => {
    kit.at(x, 0, z, ry, () => {
      const legs: [number, number][] = [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]];
      for (const [lx, lz] of legs) {
        kit.box(0.035, 0.42, 0.035, P.wood, lx, 0.21, lz);
        blob(lx, 0, lz, 0.1, 0.1);
      }
      // Back posts, raked a few degrees.
      for (const lx of [-0.2, 0.2]) kit.box(0.035, 0.48, 0.035, P.wood, lx, 0.64, -0.225, -0.1, 0, 0);
      // Stretchers.
      kit.box(0.4, 0.02, 0.02, P.wood, 0, 0.14, 0.2);
      kit.box(0.4, 0.02, 0.02, P.wood, 0, 0.14, -0.2);
      kit.box(0.02, 0.02, 0.4, P.wood, -0.2, 0.18, 0);
      kit.box(0.02, 0.02, 0.4, P.wood, 0.2, 0.18, 0);
      kit.box(0.46, 0.045, 0.46, P.wood, 0, 0.4, 0);
      // Seat: cushion, piping, nail heads.
      kit.box(0.44, 0.05, 0.44, seat, 0, 0.445, 0.005);
      kit.box(0.448, 0.008, 0.448, P.shadow, 0, 0.424, 0.005);
      for (let i = 0; i < 9; i++) kit.box(0.009, 0.009, 0.005, brass, -0.2 + i * 0.05, 0.4, 0.232);
      // The curved back.
      const arc = (y: number, h: number, t: number): void => {
        for (let i = 0; i < 5; i++) {
          const th = -0.6 + i * 0.3;
          kit.box(0.1, h, t, P.wood, Math.sin(th) * 0.32, y, 0.1 - Math.cos(th) * 0.32 - 0.03, 0, -th, 0);
        }
      };
      arc(0.83, 0.09, 0.024);
      arc(0.6, 0.04, 0.02);
      for (const sx of [-0.09, 0, 0.09]) {
        const th = Math.asin(sx / 0.32);
        kit.box(0.04, 0.2, 0.014, P.wood, sx, 0.715, 0.1 - Math.cos(th) * 0.32 - 0.03, 0, -th, 0);
      }
      kit.solid(0, 0.45, -0.01, 0.48, 0.9, 0.5);
    });
  };

  /* ------------------------ F01 the long table ---------------------- */
  kit.at(0, 0, TABLE_Z, 0, () => {
    const top = new THREE.Shape();
    const hw = TABLE_W / 2;
    const hd = TABLE_D / 2;
    const r = 0.06;
    top.moveTo(-hw + r, -hd);
    top.lineTo(hw - r, -hd);
    top.quadraticCurveTo(hw, -hd, hw, -hd + r);
    top.lineTo(hw, hd - r);
    top.quadraticCurveTo(hw, hd, hw - r, hd);
    top.lineTo(-hw + r, hd);
    top.quadraticCurveTo(-hw, hd, -hw, hd - r);
    top.lineTo(-hw, -hd + r);
    top.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    const g = new THREE.ExtrudeGeometry(top, { depth: 0.05, bevelEnabled: false, curveSegments: 4 });
    g.rotateX(-Math.PI / 2);
    kit.geo(g, walnut, compose(0, TABLE_H - 0.05, 0));
    // Slightly darker end grain at each end.
    for (const sx of [-1, 1]) kit.box(0.012, 0.05, TABLE_D - 0.12, P.shadow, sx * (hw - 0.004), TABLE_H - 0.025, 0);
    // Aprons, high enough for knees.
    kit.box(TABLE_W - 0.3, 0.1, 0.03, P.wood, 0, TABLE_H - 0.1, hd - 0.1);
    kit.box(TABLE_W - 0.3, 0.1, 0.03, P.wood, 0, TABLE_H - 0.1, -hd + 0.1);
    kit.box(0.03, 0.1, TABLE_D - 0.2, P.wood, hw - 0.15, TABLE_H - 0.1, 0);
    kit.box(0.03, 0.1, TABLE_D - 0.2, P.wood, -hw + 0.15, TABLE_H - 0.1, 0);
    // Turned legs: a square block, a swelled column, a foot.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = sx * (hw - 0.15);
        const lz = sz * (hd - 0.1);
        kit.box(0.08, 0.14, 0.08, P.wood, lx, TABLE_H - 0.12, lz);
        kit.cyl(0.032, 0.04, 0.38, 10, P.wood, lx, 0.36, lz);
        kit.cyl(0.045, 0.045, 0.06, 10, P.wood, lx, 0.14, lz);
        kit.cyl(0.03, 0.036, 0.11, 10, P.wood, lx, 0.055, lz);
        blob(lx, 0, lz, 0.18, 0.18);
      }
    }
    // A low stretcher the length of the table.
    kit.box(TABLE_W - 0.3, 0.05, 0.05, P.wood, 0, 0.14, 0);
    kit.box(0.05, 0.05, TABLE_D - 0.2, P.wood, hw - 0.15, 0.14, 0);
    kit.box(0.05, 0.05, TABLE_D - 0.2, P.wood, -hw + 0.15, 0.14, 0);
    blob(0, 0, 0, TABLE_W + 0.3, TABLE_D + 0.3);
    kit.solid(0, TABLE_H / 2, 0, TABLE_W, TABLE_H, TABLE_D);

    // Six banker lamps down the spine, each turned to its own reader and
    // set off to the reader's side, so no shade covers a notebook.
    for (const sx of [-1.2, 0, 1.2]) {
      bankerLamp(sx - 0.32, TABLE_H, -0.1, Math.PI);
      bankerLamp(sx + 0.32, TABLE_H, 0.1, 0);
    }
    // Six study kits, one at each place.
    let k = 0;
    for (const sx of [-1.2, 0, 1.2]) {
      studyKit(sx - 0.05, TABLE_H, -hd + 0.3, Math.PI, k % 3, k === 1);
      studyKit(sx + 0.05, TABLE_H, hd - 0.3, 0, (k + 1) % 3, k === 2);
      k++;
    }
  });
  // Its six chairs.
  for (const sx of [-1.2, 0, 1.2]) {
    chair(sx, TABLE_Z - TABLE_D / 2 - 0.225, 0, leather);
    chair(sx, TABLE_Z + TABLE_D / 2 + 0.225, Math.PI, leather);
  }

  /* ------------------------- F03 window desks ----------------------- */
  DESK_Z.forEach((dz, i) => {
    kit.at(DESK_X, 0, dz, -Math.PI / 2, () => {
      // Local +z faces the sitter (west); the back is against the wainscot.
      kit.box(1.05, 0.03, 0.6, timber, 0, 0.735, 0);
      // The 1-2 px edge highlight, along the front.
      kit.box(1.05, 0.006, 0.006, shade(C.wood2, 0.06), 0, 0.748, 0.297);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          kit.box(0.045, 0.72, 0.045, P.wood2, sx * 0.48, 0.36, sz * 0.255);
          blob(sx * 0.48, 0, sz * 0.255, 0.12, 0.12);
        }
      }
      kit.box(0.96, 0.08, 0.02, P.wood2, 0, 0.68, -0.26);
      kit.box(0.02, 0.08, 0.5, P.wood2, -0.47, 0.68, 0);
      kit.box(0.02, 0.08, 0.5, P.wood2, 0.47, 0.68, 0);
      // One drawer, one brass handle.
      kit.box(0.96, 0.08, 0.02, P.wood2, 0, 0.68, 0.27);
      kit.box(0.42, 0.064, 0.008, timber, 0, 0.68, 0.283);
      kit.box(0.1, 0.012, 0.018, brass, 0, 0.68, 0.293);
      // One cable hole, at the back.
      kit.cyl(0.025, 0.025, 0.004, 14, P.shadow, 0.36, 0.751, -0.2);
      kit.cyl(0.029, 0.029, 0.003, 14, brass, 0.36, 0.7505, -0.2);
      blob(0, 0, 0, 1.15, 0.7);
      // P10: a brass-rimmed coaster on each.
      kit.cyl(0.045, 0.045, 0.005, 16, P.wood, 0.35, 0.7525, 0.08);
      kit.cyl(0.047, 0.047, 0.003, 16, brass, 0.35, 0.7515, 0.08);
      studyKit(0.02, 0.75, 0.04, 0, i % 2 ? 2 : 1, i === 0);
    }, 'e');
    chair(5.63, dz, Math.PI / 2, leather);
  });

  /* -------------------- F08 bookcases, F09 ladder ------------------- */
  kit.onSide('n', () => {
    const backZ = -IZ;
    const shelfYs = [0.1, 0.54, 0.98, 1.42, 1.86, 2.3];
    for (let bay = 0; bay < 5; bay++) {
      const bx = STACK_X0 + 0.5 + bay;
      kit.at(bx, 0, backZ + STACK_D / 2, 0, () => {
        // Carcass: sides, back in the shadow token, plinth and top.
        kit.box(0.025, STACK_H - 0.06, STACK_D, walnut, -0.4875, (STACK_H - 0.06) / 2, 0);
        kit.box(0.025, STACK_H - 0.06, STACK_D, walnut, 0.4875, (STACK_H - 0.06) / 2, 0);
        kit.box(0.95, STACK_H - 0.1, 0.015, P.shadow, 0, (STACK_H - 0.1) / 2, -STACK_D / 2 + 0.01);
        kit.box(0.95, 0.1, STACK_D - 0.04, P.wood, 0, 0.05, 0.0);
        kit.box(1.0, 0.03, STACK_D, P.wood, 0, STACK_H - 0.075, 0);
        for (const sy of shelfYs) {
          kit.box(0.95, 0.025, STACK_D - 0.03, P.wood, 0, sy + 0.0125, 0.0);
          // Label slots on the shelf edge: a brass holder, a paper card.
          for (const lx of [-0.25, 0.25]) {
            kit.box(0.07, 0.024, 0.004, brass, lx, sy + 0.0125, STACK_D / 2 - 0.013);
            kit.box(0.056, 0.014, 0.003, P.paper, lx, sy + 0.0125, STACK_D / 2 - 0.0105);
          }
        }
        // Books: mixed groups along every shelf, seeded.
        for (let s = 0; s < shelfYs.length; s++) {
          const base = shelfYs[s]! + 0.025;
          const room = (shelfYs[s + 1] ?? STACK_H - 0.09) - base - 0.02;
          let x = -0.46;
          while (x < 0.44) {
            const roll = R();
            if (roll < 0.06) {
              // A gap, and maybe a lying stack in it.
              const gap = 0.08 + R() * 0.1;
              if (R() < 0.6 && gap > 0.12) {
                let ty = base;
                for (let k = 0; k < 2 + Math.floor(R() * 2); k++) {
                  const t = 0.03 + R() * 0.02;
                  kit.box(gap - 0.01, t, 0.2, bookCol(), x + gap / 2, ty + t / 2, 0.05);
                  ty += t;
                }
              }
              x += gap;
              continue;
            }
            const t = 0.02 + R() * 0.03;
            const hgt = Math.min(room, 0.18 + R() * 0.12);
            const d = 0.16 + R() * 0.08;
            const col = bookCol();
            const lean = roll > 0.97 ? 0.18 : 0;
            kit.box(t, hgt, d, col, x + t / 2 + (lean ? 0.04 : 0), base + hgt / 2, STACK_D / 2 - 0.02 - d / 2, 0, 0, -lean);
            if (R() < 0.35) {
              kit.box(t + 0.001, 0.008, 0.003, brass, x + t / 2, base + hgt * 0.78, STACK_D / 2 - 0.02 + 0.001);
              if (R() < 0.5) kit.box(t + 0.001, 0.006, 0.003, brass, x + t / 2, base + hgt * 0.22, STACK_D / 2 - 0.02 + 0.001);
            }
            x += t + 0.002 + (lean ? 0.06 : 0);
          }
        }
      });
    }
    // Crown moulding across the run, and the ladder rail below it.
    const runX = STACK_X0 + 2.5;
    kit.box(5.08, 0.06, STACK_D + 0.06, P.wood, runX, STACK_H - 0.03, backZ + (STACK_D + 0.06) / 2);
    kit.box(5.12, 0.03, STACK_D + 0.09, P.wood, runX, STACK_H + 0.015, backZ + (STACK_D + 0.09) / 2);
    kit.box(5.04, 0.02, 0.02, P.shadow, runX, STACK_H - 0.065, backZ + STACK_D + 0.025);
    kit.cyl(0.013, 0.013, 5.0, 10, brass, runX, 2.6, backZ + STACK_D + 0.07, 0, 0, Math.PI / 2);
    for (let i = 0; i <= 5; i++) kit.box(0.025, 0.025, 0.08, brass, STACK_X0 + i, 2.6, backZ + STACK_D + 0.035);
    blob(runX, 0, backZ + STACK_D / 2 + 0.05, 5.3, 0.6);
    // Two readable covers stood face-out on the shelves.
    coverBook(0, STACK_X0 + 1.72, 0.98 + 0.025, backZ + STACK_D - 0.08, 0, 0.1);
    coverBook(5, STACK_X0 + 3.3, 1.42 + 0.025, backZ + STACK_D - 0.08, 0, 0.1);

    /*
     * F09: the ladder, hooked on the rail and parked at the left end of the
     * stacks, static in the MVP. 2.65 m of rail leaning to the rail at
     * 2.6 m puts its feet 0.5 m out, against the shelves, out of the aisle.
     */
    const lean = Math.asin(0.5 / 2.65);
    kit.at(STACK_X0 + 0.85, 0, backZ + STACK_D + 0.07, 0, () => {
      const pivot = new THREE.Matrix4().makeTranslation(0, 2.6, 0).multiply(new THREE.Matrix4().makeRotationX(lean));
      const part = (w: number, h: number, d: number, c: MatLike, x: number, y: number, z: number): void => {
        const g = new THREE.BoxGeometry(w, h, d);
        metreUV(g, w, h, d);
        kit.geo(g, c, pivot.clone().multiply(compose(x, y, z)));
      };
      for (const sx of [-0.2, 0.2]) part(0.04, 2.65, 0.06, timber, sx, -2.65 / 2 + 0.03, 0.06);
      for (let i = 1; i <= 8; i++) part(0.4, 0.03, 0.05, timber, 0, -2.65 + i * 0.29, 0.06);
      // The hooks over the rail.
      for (const sx of [-0.2, 0.2]) {
        part(0.03, 0.06, 0.015, brass, sx, 0.02, 0.0);
        part(0.03, 0.015, 0.05, brass, sx, 0.05, -0.02);
      }
      blob(0, 0, 0.55, 0.6, 0.25);
    });
    kit.solid(STACK_X0 + 0.85, 0.5, backZ + STACK_D + 0.45, 0.45, 1.0, 0.3);
  });

  /* ------------------ F10 librarian desk, P04 catalogue ------------- */
  kit.at(LIB_X, 0, LIB_Z, 0, () => {
    // Local +z faces the room (south); the librarian sits on the north side.
    kit.box(1.76, 0.04, 0.74, walnut, 0, 0.76, 0);
    kit.box(1.76, 0.006, 0.006, shade(C.wood, 0.05), 0, 0.782, 0.37);
    // The front modesty panel, panelled to match the wainscot.
    kit.box(1.7, 0.72, 0.03, P.wood, 0, 0.38, 0.33);
    kit.box(0.7, 0.5, 0.012, walnut, -0.42, 0.4, 0.35);
    kit.box(0.7, 0.5, 0.012, walnut, 0.42, 0.4, 0.35);
    kit.box(1.7, 0.05, 0.04, P.shadow, 0, 0.025, 0.33);
    // Sides.
    kit.box(0.03, 0.74, 0.7, P.wood, -0.835, 0.37, 0);
    kit.box(0.03, 0.74, 0.7, P.wood, 0.835, 0.37, 0);
    // The return slot: a brass-framed mouth on the front, labelled.
    kit.box(0.3, 0.045, 0.01, P.shadow, 0.42, 0.62, 0.358);
    kit.box(0.34, 0.012, 0.012, brass, 0.42, 0.648, 0.36);
    kit.box(0.34, 0.012, 0.012, brass, 0.42, 0.592, 0.36);
    kit.box(0.16, 0.035, 0.005, P.paper, 0.42, 0.55, 0.358);
    // The drawer stack, on the librarian's side.
    kit.box(0.42, 0.72, 0.6, P.wood, 0.55, 0.36, -0.02);
    for (let i = 0; i < 3; i++) {
      const dy = 0.13 + i * 0.22;
      kit.box(0.38, 0.19, 0.012, walnut, 0.55, dy, -0.326);
      kit.box(0.08, 0.012, 0.018, brass, 0.55, dy + 0.04, -0.337);
    }
    blob(0, 0, 0, 2.0, 0.95);
    kit.solid(0, 0.4, 0, 1.76, 0.8, 0.74);

    // On the desk: the globe (its own mesh, below), a brass stamp and its
    // pad, returned books, spectacles, rolled maps.
    kit.box(0.1, 0.012, 0.07, P.shadow, 0.05, 0.786, 0.05);
    kit.cyl(0.022, 0.026, 0.03, 10, P.wood, 0.2, 0.795, 0.06);
    kit.cyl(0.012, 0.012, 0.05, 8, brass, 0.2, 0.835, 0.06);
    kit.sphere(0.018, P.wood, 0.2, 0.87, 0.06);
    stack(3, 0.55, 0.78, -0.05, 0.2);
    stack(2, 0.32, 0.78, -0.18, -0.4);
    // P10 spectacles: two rings and a bridge.
    for (const sx of [-0.022, 0.022]) {
      const ring = new THREE.TorusGeometry(0.018, 0.0022, 6, 14);
      ring.rotateX(-Math.PI / 2 + 0.25);
      kit.geo(ring, brass, compose(-0.15 + sx, 0.79, 0.15));
    }
    kit.box(0.012, 0.003, 0.003, brass, -0.15, 0.792, 0.15);
    // P10 rolled maps: two of the three.
    kit.cyl(0.022, 0.022, 0.42, 10, P.paper, -0.5, 0.802, -0.15, 0, 0.2, Math.PI / 2);
    kit.cyl(0.018, 0.018, 0.36, 10, P.paper, -0.48, 0.836, -0.12, 0, -0.1, Math.PI / 2);
    kit.cyl(0.023, 0.023, 0.006, 10, brass, -0.29, 0.802, -0.11, 0, 0.2, Math.PI / 2);
    blob(-0.5, 0.78, -0.14, 0.5, 0.15);
    coverBook(2, 0.02, 0.78, -0.24, 0, 0.16);
  });
  coverBook(1, IX - 0.1, SILL + 0.045, WIN_Z[2] + 0.5, -Math.PI / 2, 0.16);
  // The staff-only chair behind the desk: not one of the eighteen.
  kit.at(LIB_X + 0.15, 0, LIB_Z - 0.62, 0, () => {
    for (const [lx, lz] of [[-0.19, 0.19], [0.19, 0.19], [-0.19, -0.19], [0.19, -0.19]] as const) {
      kit.box(0.035, 0.44, 0.035, P.wood2, lx, 0.22, lz);
      blob(lx, 0, lz, 0.1, 0.1);
    }
    kit.box(0.44, 0.05, 0.44, P.wood2, 0, 0.445, 0);
    kit.box(0.4, 0.04, 0.4, wool, 0, 0.49, 0);
    kit.box(0.42, 0.34, 0.03, P.wood2, 0, 0.73, -0.2, -0.08, 0, 0);
    kit.box(0.035, 0.42, 0.035, P.wood2, -0.19, 0.67, -0.205, -0.08, 0, 0);
    kit.box(0.035, 0.42, 0.035, P.wood2, 0.19, 0.67, -0.205, -0.08, 0, 0);
    kit.solid(0, 0.45, 0, 0.46, 0.9, 0.46);
  });

  // P04: the card catalogue, 24 drawers with brass label pulls.
  kit.at(LIB_X, 0, -IZ + WAINS_D + 0.225, 0, () => {
    kit.box(1.2, 0.9, 0.45, walnut, 0, 0.12 + 0.45, 0);
    kit.box(1.24, 0.04, 0.48, P.wood, 0, 1.04, 0.0);
    kit.box(1.16, 0.06, 0.42, P.wood, 0, 0.09, 0);
    for (const sx of [-0.55, 0.55]) {
      for (const sz of [-0.18, 0.18]) {
        kit.box(0.05, 0.08, 0.05, P.wood, sx, 0.04, sz);
        blob(sx, 0, sz, 0.12, 0.12);
      }
    }
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 4; r++) {
        const dx = -0.5 + c * 0.2;
        const dy = 0.24 + r * 0.205;
        kit.box(0.185, 0.19, 0.012, P.wood, dx, dy, 0.226);
        kit.box(0.06, 0.03, 0.006, brass, dx, dy + 0.04, 0.234);
        kit.box(0.045, 0.018, 0.003, P.paper, dx, dy + 0.04, 0.237);
        kit.box(0.04, 0.012, 0.016, brass, dx, dy - 0.03, 0.238);
      }
    }
    blob(0, 0, 0, 1.4, 0.6);
    // P08: two engravings above it.
  }, 'n');

  // P09: the returns cart, parked by the desk in the north aisle.
  kit.at(2.75, 0, -3.55, 0, () => {
    for (const sx of [-0.38, 0.38]) {
      for (const sz of [-0.17, 0.17]) {
        kit.box(0.03, 0.85, 0.03, P.wood2, sx, 0.47, sz);
        kit.cyl(0.03, 0.03, 0.02, 10, P.shadow, sx, 0.03, sz, 0, 0, Math.PI / 2);
        kit.box(0.02, 0.04, 0.02, brass, sx, 0.06, sz);
        blob(sx, 0, sz, 0.12, 0.12);
      }
    }
    let n = 0;
    for (const sy of [0.15, 0.47, 0.8]) {
      kit.box(0.8, 0.025, 0.38, timber, 0, sy, 0);
      kit.box(0.8, 0.05, 0.015, P.wood2, 0, sy + 0.035, 0.185);
      // Eight books between the shelves, stood and leaning.
      const count = sy < 0.2 ? 2 : 3;
      for (let i = 0; i < count && n < 8; i++, n++) {
        const t = 0.035 + R() * 0.02;
        const hgt = 0.2 + R() * 0.07;
        kit.box(t, hgt, 0.18, bookCol(), -0.25 + i * 0.12, sy + 0.0125 + hgt / 2, 0, 0, 0, i === count - 1 ? -0.3 : 0);
        looseBooks++;
      }
    }
    kit.box(0.025, 0.025, 0.4, brass, 0.42, 0.92, 0);
    blob(0, 0, 0, 1.0, 0.55);
    kit.solid(0, 0.45, 0, 0.84, 0.9, 0.42);
  });

  /* --------------------- F04 carrels, ARCH-08 ----------------------- */
  CARREL_X.forEach((cx, i) => {
    kit.at(cx, 0, CARREL_Z, Math.PI, () => {
      // Local +z faces the sitter (north); the back is against the wall.
      kit.box(0.95, 0.03, CARREL_D, timber, 0, 0.735, 0);
      kit.box(0.95, 0.006, 0.006, shade(C.wood2, 0.06), 0, 0.748, CARREL_D / 2 - 0.003);
      kit.box(0.93, 0.07, 0.02, P.wood2, 0, 0.685, CARREL_D / 2 - 0.03);
      // The partition: back and sides to 1.35 m, cork-lined inside, with a
      // gap under each panel for cables and bags.
      kit.box(0.95, 1.35 - 0.12, 0.03, P.wood2, 0, 0.12 + (1.35 - 0.12) / 2, -CARREL_D / 2 + 0.015);
      kit.box(0.85, 0.5, 0.008, cork, 0, 1.03, -CARREL_D / 2 + 0.034);
      for (const sx of [-1, 1]) {
        kit.box(0.03, 1.35 - 0.12, CARREL_D, P.wood2, sx * 0.475, 0.12 + (1.35 - 0.12) / 2, 0);
        kit.box(0.008, 0.5, CARREL_D - 0.08, cork, sx * 0.456, 1.03, 0.0);
        kit.box(0.04, 0.12, 0.04, P.wood2, sx * 0.475, 0.06, CARREL_D / 2 - 0.03);
        kit.box(0.04, 0.12, 0.04, P.wood2, sx * 0.475, 0.06, -CARREL_D / 2 + 0.03);
        blob(sx * 0.475, 0, 0, 0.12, CARREL_D + 0.1);
      }
      kit.box(1.0, 0.025, CARREL_D + 0.02, P.wood, 0, 1.36, 0);
      // Its number, on a brass plate at the top of the partition.
      {
        const g = new THREE.PlaneGeometry(0.08, 0.06);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + uv.getX(k)) / 4, 0.25 + uv.getY(k) * 0.5);
        kit.geo(g, numbers, compose(0, 1.31, -CARREL_D / 2 + 0.04));
      }
      // A pinned note on the cork.
      card(0.1, 0.13, notes, 0.25 - (i % 2) * 0.5, 1.08, -CARREL_D / 2 + 0.039, (R() - 0.5) * 0.2);
      blob(0, 0, 0, 1.05, CARREL_D + 0.15);
      // One banker lamp per carrel (P02), and a study kit.
      bankerLamp(-0.3, 0.75, -0.2, 0.25);
      studyKit(0.08, 0.75, 0.08, 0, i % 3, i === 3);
      if (i === 1) coverBook(3, 0.3, 0.75, -0.23, 0.0, 0.14);
    }, 's');
    chair(cx, 4.1, 0, burgundy);
  });

  /* -------------------------- F05 nook armchairs -------------------- */

  /**
   * 0.82 x 0.85 x 0.95 m: tufted, rolled arms, a short turned leg at each
   * corner, buttons on a diamond grid across the back. Origin is the
   * sitter, facing +z.
   */
  const armchair = (x: number, z: number, ry: number): void => {
    kit.at(x, 0, z, ry, () => {
      for (const sx of [-0.35, 0.35]) {
        for (const sz of [-0.38, 0.32]) {
          kit.cyl(0.025, 0.02, 0.12, 8, P.wood, sx, 0.06, sz);
          blob(sx, 0, sz, 0.12, 0.12);
        }
      }
      kit.box(0.8, 0.22, 0.8, tufted, 0, 0.23, -0.03);
      kit.box(0.6, 0.1, 0.62, tufted, 0, 0.395, 0.04);
      kit.box(0.602, 0.008, 0.622, P.shadow, 0, 0.36, 0.04);
      // Back, raked, with its buttons.
      kit.box(0.8, 0.62, 0.17, tufted, 0, 0.63, -0.355, -0.1, 0, 0);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4 - (r % 2); c++) {
          const bx = -0.24 + c * 0.16 + (r % 2) * 0.08;
          const by = 0.5 + r * 0.14;
          kit.sphere(0.012, P.shadow, bx, by, -0.265 + (by - 0.5) * 0.1);
        }
      }
      // Rolled arms.
      for (const sx of [-1, 1]) {
        kit.box(0.12, 0.3, 0.72, tufted, sx * 0.34, 0.47, -0.02);
        kit.cyl(0.075, 0.075, 0.74, 14, tufted, sx * 0.35, 0.63, -0.02, Math.PI / 2, 0, 0);
        kit.cyl(0.077, 0.077, 0.012, 14, shade(C.textile2, -0.07), sx * 0.35, 0.63, 0.35, Math.PI / 2, 0, 0);
      }
      blob(0, 0, -0.03, 0.95, 0.95);
      kit.solid(0, 0.47, -0.03, 0.82, 0.95, 0.85);
    });
  };

  /** F06: the fireplace chairs, a wingback in green wool. */
  const wingback = (x: number, z: number, ry: number): void => {
    kit.at(x, 0, z, ry, () => {
      for (const sx of [-0.33, 0.33]) {
        for (const sz of [-0.34, 0.32]) {
          kit.box(0.04, 0.12, 0.04, P.wood, sx, 0.06, sz);
          blob(sx, 0, sz, 0.12, 0.12);
        }
      }
      kit.box(0.74, 0.25, 0.74, wool, 0, 0.245, -0.02);
      kit.box(0.56, 0.08, 0.6, wool, 0, 0.41, 0.04);
      kit.box(0.562, 0.008, 0.602, P.shadow, 0, 0.375, 0.04);
      kit.box(0.7, 0.66, 0.14, wool, 0, 0.7, -0.33, -0.08, 0, 0);
      // The wings, turned in at the top.
      for (const sx of [-1, 1]) {
        kit.box(0.09, 0.36, 0.28, wool, sx * 0.34, 0.86, -0.2, 0, sx * -0.25, 0);
        kit.box(0.1, 0.24, 0.66, wool, sx * 0.33, 0.49, -0.02);
        kit.box(0.12, 0.04, 0.66, wool, sx * 0.33, 0.62, -0.02);
        // Brass nail heads down the arm front.
        for (let k = 0; k < 4; k++) kit.box(0.008, 0.008, 0.005, brass, sx * 0.33, 0.4 + k * 0.06, 0.312);
      }
      blob(0, 0, -0.02, 0.9, 0.9);
      kit.solid(0, 0.45, -0.02, 0.78, 0.9, 0.82);
    });
  };

  /** F07: a round 0.45 m side table on a pedestal with brass feet. */
  const sideTable = (x: number, z: number): void => {
    kit.at(x, 0, z, 0, () => {
      kit.cyl(0.225, 0.225, 0.03, 24, timber, 0, 0.535, 0);
      kit.cyl(0.228, 0.228, 0.006, 24, shade(C.wood2, 0.06), 0, 0.548, 0);
      kit.cyl(0.03, 0.04, 0.44, 10, P.wood2, 0, 0.3, 0);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        kit.box(0.2, 0.035, 0.035, P.wood2, Math.cos(a) * 0.1, 0.06, Math.sin(a) * 0.1, 0, -a, 0);
        kit.box(0.04, 0.03, 0.04, brass, Math.cos(a) * 0.2, 0.015, Math.sin(a) * 0.2, 0, -a, 0);
      }
      blob(0, 0, 0, 0.55, 0.55);
      kit.solid(0, 0.28, 0, 0.45, 0.55, 0.45);
    });
  };

  // 04 Reading nook: two armchairs, a side table between, a rug under them
  // and the footstool beside the north chair.
  armchair(-5.95, -1.75, Math.PI / 2);
  armchair(-5.95, 0.35, Math.PI / 2);
  // F07: "one per nook pair and lounge" -- one at each nook armchair and
  // one shared in the lounge, which is the three page 06 counts.
  sideTable(-6.08, -0.95);
  sideTable(-6.08, 1.05);
  kit.at(-5.45, 0, -2.75, 0.2, () => {
    for (const sx of [-0.18, 0.18]) {
      for (const sz of [-0.15, 0.15]) {
        kit.cyl(0.02, 0.016, 0.1, 8, P.wood, sx, 0.05, sz);
        blob(sx, 0, sz, 0.1, 0.1);
      }
    }
    kit.box(0.45, 0.24, 0.4, tufted, 0, 0.22, 0);
    kit.box(0.452, 0.008, 0.402, P.shadow, 0, 0.3, 0);
    for (const bx of [-0.1, 0.1]) kit.sphere(0.011, P.shadow, bx, 0.342, 0);
    kit.solid(0, 0.19, 0, 0.45, 0.38, 0.4);
  });
  // Each nook seat's study kit on its own table.
  studyKit(-6.08, 0.55, -0.95, Math.PI / 2, 0, false, true);
  studyKit(-6.08, 0.55, 1.05, Math.PI / 2, 0, true, true);
  // A floor stack beside the south table.
  stack(4, -5.6, 0, 1.3, 0.3);

  // 06 Fireplace lounge.
  wingback(4.5, 0.2, 0.865);
  wingback(4.5, 2.5, Math.PI - 0.865);
  sideTable(4.1, HEARTH_Z);
  // The north chair's kit is on the table. The south chair's is its lap
  // book, which belongs to the seated pose and arrives with the gameplay
  // pass; a second kit on a 0.45 m table would not fit.
  studyKit(4.1, 0.55, HEARTH_Z, -Math.PI / 2, 0, false, true);
  // P10: the second pair of spectacles, folded beside it.
  for (const sx of [-0.02, 0.02]) {
    const ring = new THREE.TorusGeometry(0.016, 0.002, 6, 14);
    ring.rotateX(-Math.PI / 2);
    kit.geo(ring, brass, compose(4.0 + sx, 0.553, HEARTH_Z + 0.16));
  }

  /* ---------------------------- F11 rugs ---------------------------- */
  kit.decal(1.6, 2.1, rugMat, -5.45, 0.006, -0.7);
  kit.decal(1.6, 2.1, rugMat, 4.75, 0.006, HEARTH_Z);
  for (const [rx, rz] of [[-5.45, -0.7], [4.75, HEARTH_Z]] as const) {
    // The pile's edge, so it does not read as a sticker.
    kit.box(1.6, 0.008, 0.012, P.shadow, rx, 0.004, rz - 1.05);
    kit.box(1.6, 0.008, 0.012, P.shadow, rx, 0.004, rz + 1.05);
  }

  /* -------------------- ARCH-05 hearth, P12, P06 ------------------- */
  kit.onSide('e', () => {
    const z0 = HEARTH_Z - BREAST_W / 2;
    const z1 = HEARTH_Z + BREAST_W / 2;
    const fz0 = HEARTH_Z - FIRE_W / 2;
    const fz1 = HEARTH_Z + FIRE_W / 2;
    const fireTop = FIRE_BASE + FIRE_H;
    const bx = BREAST_X + BREAST_D / 2;
    // The chimney breast, in plaster, cut around the firebox.
    kit.box(BREAST_D, H, fz0 - z0, plaster, bx, H / 2, (z0 + fz0) / 2);
    kit.box(BREAST_D, H, z1 - fz1, plaster, bx, H / 2, (fz1 + z1) / 2);
    kit.box(BREAST_D, H - fireTop, FIRE_W, plaster, bx, (H + fireTop) / 2, HEARTH_Z);
    // The firebox: shadow inside, a soot-dark back.
    kit.box(0.04, FIRE_H, FIRE_W, P.shadow, IX - 0.04, FIRE_BASE + FIRE_H / 2, HEARTH_Z);
    kit.box(BREAST_D, 0.02, FIRE_W, P.shadow, bx, FIRE_BASE, HEARTH_Z);
    // The 1.5 m burgundy stone surround, proud of the breast.
    const sx = BREAST_X - 0.05;
    kit.box(0.05, 1.2, 0.35, burgundy, sx + 0.025, 0.6, fz0 - 0.175);
    kit.box(0.05, 1.2, 0.35, burgundy, sx + 0.025, 0.6, fz1 + 0.175);
    kit.box(0.05, 1.2 - fireTop, FIRE_W, burgundy, sx + 0.025, (1.2 + fireTop) / 2, HEARTH_Z);
    kit.box(0.02, 0.012, FIRE_W + 0.04, P.shadow, sx - 0.005, fireTop, HEARTH_Z);
    kit.box(0.02, FIRE_H, 0.012, P.shadow, sx - 0.005, FIRE_BASE + FIRE_H / 2, fz0 - 0.006);
    kit.box(0.02, FIRE_H, 0.012, P.shadow, sx - 0.005, FIRE_BASE + FIRE_H / 2, fz1 + 0.006);
    // The mantel shelf on two corbels.
    kit.box(0.26, 0.05, 1.75, walnut, BREAST_X - 0.13, 1.225, HEARTH_Z);
    kit.box(0.27, 0.012, 1.76, shade(C.wood, 0.05), BREAST_X - 0.135, 1.254, HEARTH_Z);
    for (const cz of [z0 + 0.12, z1 - 0.12]) kit.box(0.1, 0.16, 0.08, P.wood, BREAST_X - 0.1, 1.12, cz);
    // Grate, logs, embers.
    kit.box(0.24, 0.02, 0.6, P.shadow, IX - 0.17, 0.2, HEARTH_Z);
    for (let k = 0; k < 6; k++) kit.box(0.02, 0.16, 0.02, P.shadow, IX - 0.28, 0.22, fz0 + 0.12 + k * 0.11);
    kit.cyl(0.05, 0.05, 0.5, 10, P.wood2, IX - 0.18, 0.26, HEARTH_Z - 0.05, Math.PI / 2, 0.25, 0);
    kit.cyl(0.048, 0.048, 0.48, 10, P.wood, IX - 0.2, 0.26, HEARTH_Z + 0.06, Math.PI / 2, -0.3, 0);
    kit.cyl(0.045, 0.045, 0.44, 10, P.wood2, IX - 0.19, 0.345, HEARTH_Z, Math.PI / 2, 0.05, 0);
    for (const ez of [-0.22, 0.22]) kit.cyl(0.046, 0.046, 0.012, 10, P.shadow, IX - 0.19, 0.345, HEARTH_Z + ez * 1.02, Math.PI / 2, 0.05, 0);
    // The guard screen on the hearth, in iron.
    const gx = BREAST_X - 0.12;
    kit.box(0.02, 0.02, 0.86, P.shadow, gx, 0.58, HEARTH_Z);
    kit.box(0.02, 0.02, 0.86, P.shadow, gx, 0.08, HEARTH_Z);
    for (let k = 0; k <= 14; k++) kit.box(0.008, 0.5, 0.008, P.shadow, gx, 0.33, HEARTH_Z - 0.43 + k * (0.86 / 14));
    for (const fz of [-0.43, 0.43]) {
      kit.box(0.02, 0.58, 0.02, P.shadow, gx, 0.29, HEARTH_Z + fz);
      kit.box(0.14, 0.015, 0.03, P.shadow, gx, 0.008, HEARTH_Z + fz);
      kit.sphere(0.015, brass, gx, 0.6, HEARTH_Z + fz);
    }
    blob(gx, 0.05, HEARTH_Z, 0.3, 1.0);
  });
  // The shallow stone hearth: a dark slab on the floor, too low to be a
  // wall. Page 04 colours only the surround; the hearthstone takes the
  // shadow token, as slate does, which keeps the burgundy to the 8% page
  // 02 allows instead of a red floor in the firelight.
  kit.box(0.6, 0.05, 1.5, P.shadow, BREAST_X - 0.3 - 0.05, 0.025, HEARTH_Z);
  kit.box(0.6, 0.006, 1.5, shade(C.shadow, 0.04), BREAST_X - 0.35, 0.052, HEARTH_Z);
  kit.solid(BREAST_X - 0.35, 0.3, HEARTH_Z, 0.6, 0.6, 1.5);
  // P12: poker and ash shovel on their stand, and three spare logs. They
  // stand against the chimney breast, so they fade with the east wall.
  kit.onSide('e', () => {
  kit.at(BREAST_X - 0.18, 0, HEARTH_Z + 1.05, 0, () => {
    kit.cyl(0.08, 0.09, 0.02, 12, P.shadow, 0, 0.01, 0);
    kit.cyl(0.01, 0.01, 0.62, 6, P.shadow, 0, 0.32, 0);
    kit.box(0.14, 0.012, 0.012, P.shadow, 0, 0.6, 0);
    kit.cyl(0.006, 0.006, 0.6, 6, P.shadow, -0.05, 0.33, 0.02, 0.05, 0, 0.05);
    kit.cyl(0.012, 0.012, 0.07, 6, brass, -0.035, 0.66, 0.024);
    kit.box(0.025, 0.04, 0.008, P.shadow, -0.065, 0.04, 0.02, 0, 0, 0.4);
    kit.cyl(0.006, 0.006, 0.58, 6, P.shadow, 0.05, 0.33, -0.01, -0.04, 0, -0.05);
    kit.cyl(0.012, 0.012, 0.07, 6, brass, 0.035, 0.65, -0.012);
    kit.box(0.08, 0.008, 0.1, P.shadow, 0.065, 0.06, -0.015, 0.2, 0, 0);
    blob(0, 0, 0, 0.25, 0.25);
    kit.solid(0, 0.35, 0, 0.2, 0.7, 0.2);
  });
  kit.at(BREAST_X - 0.25, 0, HEARTH_Z - 1.05, 0.3, () => {
    kit.cyl(0.05, 0.05, 0.38, 10, P.wood2, 0, 0.05, -0.06, Math.PI / 2, 0, 0);
    kit.cyl(0.048, 0.048, 0.4, 10, P.wood, 0, 0.05, 0.05, Math.PI / 2, 0, 0);
    kit.cyl(0.045, 0.045, 0.36, 10, P.wood2, 0, 0.13, 0, Math.PI / 2, 0, 0);
    blob(0, 0, 0, 0.35, 0.5);
    kit.solid(0, 0.1, 0, 0.3, 0.2, 0.4);
  });
  });
  // P06 the mantel clock: walnut case, dome top, brass bezel, paper face.
  const clockAt = new THREE.Vector3(BREAST_X - 0.13, 1.25, HEARTH_Z);
  kit.onSide('e', () => {
    kit.at(clockAt.x, clockAt.y, clockAt.z, -Math.PI / 2, () => {
      kit.box(0.26, 0.18, 0.11, walnut, 0, 0.11, 0);
      kit.box(0.3, 0.02, 0.13, P.wood, 0, 0.01, 0);
      kit.cyl(0.13, 0.13, 0.11, 18, walnut, 0, 0.2, 0, Math.PI / 2, 0, 0);
      kit.box(0.27, 0.012, 0.115, P.wood, 0, 0.205, 0);
      const bezel = new THREE.TorusGeometry(0.068, 0.009, 6, 24);
      kit.geo(bezel, brass, compose(0, 0.21, 0.058));
      const face = new THREE.CircleGeometry(0.064, 24);
      kit.geo(face, tex(clockTexture()), compose(0, 0.21, 0.056));
      for (const fx of [-0.11, 0.11]) kit.sphere(0.014, brass, fx, 0.01, 0.045, 1, 0.6, 1);
      blob(0, 0, 0, 0.36, 0.18);
    });
    // P01: one of the six covers, face-out on the mantel.
    coverBook(4, BREAST_X - 0.12, 1.26, HEARTH_Z - 0.32, -Math.PI / 2, 0.14);
    // A few books on the mantel, against the breast.
    stack(2, BREAST_X - 0.14, 1.25, HEARTH_Z + 0.58, Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      kit.box(0.17, 0.24, 0.035, bookCol(), BREAST_X - 0.13, 1.25 + 0.12, HEARTH_Z - 0.55 - i * 0.04, 0, 0, 0);
      looseBooks++;
    }
  });

  /* ------------------- F12 coat rack, P07 umbrellas ----------------- */
  // Both stand against the south wall, so they fade with it.
  kit.onSide('s', () => {
  kit.at(-6.05, 0, 4.5, 0, () => {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      kit.box(0.24, 0.03, 0.035, brass, Math.cos(a) * 0.11, 0.03, Math.sin(a) * 0.11, 0, -a, 0.12);
    }
    kit.cyl(0.018, 0.022, 1.66, 10, brass, 0, 0.85, 0);
    kit.sphere(0.03, brass, 0, 1.7, 0);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      kit.cyl(0.006, 0.006, 0.14, 6, brass, Math.cos(a) * 0.06, 1.58 - (k % 2) * 0.1, Math.sin(a) * 0.06, 0, -a, -0.9);
      kit.sphere(0.011, brass, Math.cos(a) * 0.115, 1.62 - (k % 2) * 0.1, Math.sin(a) * 0.115);
    }
    // P10: a cloth bag hung on a peg.
    kit.box(0.26, 0.3, 0.06, P.textile2, 0.12, 1.3, 0.0, 0, 0.2, 0.06);
    kit.box(0.01, 0.2, 0.01, P.textile2, 0.09, 1.52, 0.0, 0, 0, 0.3);
    blob(0, 0, 0, 0.5, 0.5);
    kit.solid(0, 0.85, 0, 0.45, 1.7, 0.45);
  });
  kit.at(-3.75, 0, 4.62, 0, () => {
    // The drip tray, then the stand: a blue-grey ceramic cylinder.
    kit.cyl(0.17, 0.17, 0.02, 18, brass, 0, 0.01, 0);
    kit.cyl(0.155, 0.155, 0.006, 18, P.shadow, 0, 0.021, 0);
    kit.cyl(0.12, 0.11, 0.5, 18, P.sky, 0, 0.27, 0);
    kit.cyl(0.124, 0.124, 0.03, 18, P.paper, 0, 0.5, 0);
    // Three folded umbrellas: two dark blue, one burgundy.
    const um = [shade(C.sky, -0.16), P.panel, shade(C.sky, -0.16)];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const ux = Math.cos(a) * 0.05;
      const uz = Math.sin(a) * 0.05;
      kit.cyl(0.022, 0.008, 0.62, 8, um[k]!, ux, 0.62, uz, Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12);
      kit.cyl(0.005, 0.005, 0.12, 6, P.wood, ux * 1.6, 0.98, uz * 1.6);
      kit.sphere(0.018, P.wood, ux * 1.6, 1.05, uz * 1.6, 1.2, 0.8, 1.2);
    }
    blob(0, 0, 0, 0.45, 0.45);
    kit.solid(0, 0.4, 0, 0.36, 0.8, 0.36);
  });
  });

  /* ------------------- the notice board and side table -------------- */
  kit.onSide('w', () => {
    kit.at(-IX + WAINS_D, 0, 2.6, Math.PI / 2, () => {
      kit.box(1.0, 0.7, 0.02, cork, 0, 1.55, 0.02);
      for (const [w, h, x, y] of [[1.06, 0.04, 0, 1.92], [1.06, 0.04, 0, 1.18], [0.04, 0.78, -0.51, 1.55], [0.04, 0.78, 0.51, 1.55]] as const) {
        kit.box(w, h, 0.035, walnut, x, y, 0.025);
      }
      const pins = [P.accent, P.textile, P.metal, P.accent, P.textile, P.metal];
      for (let k = 0; k < 6; k++) {
        const nx = -0.32 + (k % 3) * 0.32 + (R() - 0.5) * 0.06;
        const ny = 1.72 - Math.floor(k / 3) * 0.3 + (R() - 0.5) * 0.05;
        const nw = 0.16 + R() * 0.06;
        const nh = 0.18 + R() * 0.05;
        card(nw, nh, notes, nx, ny, 0.032, (R() - 0.5) * 0.18);
        kit.sphere(0.009, pins[k]!, nx, ny + nh / 2 - 0.02, 0.036);
      }
    });
    // P08: two engravings above the nook armchairs.
    for (const [ez, cell] of [[-1.75, 0], [0.35, 1]] as const) {
      kit.at(-IX + WAINS_D, 0, ez, Math.PI / 2, () => {
        kit.box(0.46, 0.58, 0.035, walnut, 0, 1.95, 0.0175);
        kit.box(0.36, 0.48, 0.01, P.paper, 0, 1.95, 0.032);
        const g = new THREE.PlaneGeometry(0.32, 0.42);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (cell % 2) * 0.5 + uv.getX(k) * 0.5, 0.5 - Math.floor(cell / 2) * 0.5 + uv.getY(k) * 0.5);
        kit.geo(g, engravings, compose(0, 1.95, 0.0375));
      });
    }
  });
  kit.onSide('n', () => {
    for (const [ex, cell] of [[LIB_X - 0.42, 2], [LIB_X + 0.42, 3]] as const) {
      kit.at(ex, 0, -IZ + WAINS_D, 0, () => {
        kit.box(0.46, 0.58, 0.035, walnut, 0, 1.75, 0.0175);
        kit.box(0.36, 0.48, 0.01, P.paper, 0, 1.75, 0.032);
        const g = new THREE.PlaneGeometry(0.32, 0.42);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, (cell % 2) * 0.5 + uv.getX(k) * 0.5, 0.5 - Math.floor(cell / 2) * 0.5 + uv.getY(k) * 0.5);
        kit.geo(g, engravings, compose(0, 1.75, 0.0375));
      });
    }
  });
  // An entry side table under the notice board, with leaflets on it, is
  // not in the inventory; the board is enough. The entry keeps its floor.

  /* --------------------------- P11 plants --------------------------- */
  /** A snake plant: a matte terracotta pot and a fan of pointed blades. */
  const terracotta = matte({ color: P.textile2 });
  const snakePlant = (x: number, z: number): void => {
    kit.at(x, 0, z, R() * Math.PI, () => {
      // Terracotta has no token of its own: page 02 says take the closest
      // existing role, which is the secondary textile, #A36B55.
      kit.cyl(0.15, 0.12, 0.3, 16, terracotta, 0, 0.15, 0);
      kit.cyl(0.165, 0.165, 0.04, 16, terracotta, 0, 0.3, 0);
      kit.cyl(0.14, 0.14, 0.01, 16, P.shadow, 0, 0.31, 0);
      const leaf = new THREE.Shape();
      leaf.moveTo(-0.03, 0);
      leaf.quadraticCurveTo(-0.045, 0.35, 0, 0.7);
      leaf.quadraticCurveTo(0.045, 0.35, 0.03, 0);
      leaf.closePath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + R();
        const tilt = 0.08 + R() * 0.18;
        const s = 0.75 + R() * 0.45;
        const g = new THREE.ShapeGeometry(leaf, 4);
        g.scale(1, s, 1);
        const col = k % 3 === 0 ? shade(C.leaf, -0.06) : P.leaf;
        kit.geo(g, col, compose(Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05, -Math.cos(a) * tilt, -a + Math.PI / 2, Math.sin(a) * tilt));
      }
      blob(0, 0, 0, 0.4, 0.4);
      kit.solid(0, 0.4, 0, 0.32, 0.8, 0.32);
    });
  };
  // Away from the books and away from the hearth, as page 08 asks.
  // Each fades with the wall it stands against.
  kit.onSide('e', () => snakePlant(6.05, 4.5));
  kit.onSide('w', () => snakePlant(-6.1, 2.0));

  /* --------------- page 03: the wall strips the camera ignores ------ */
  /*
   * A camera that wants to leave through a wall must not be stopped by
   * what is mounted on it. game.ts lets the lens through any collider
   * longer than twelve world units, so the bookcases, window desks and
   * carrels share one long strip per wall rather than a box each.
   */
  kit.solid(0, STACK_H / 2, -IZ + STACK_D / 2, IX * 2, STACK_H, STACK_D);
  kit.solid(IX - 0.32, 0.6, 0, 0.64, 1.2, IZ * 2);
  kit.solid(0, 0.7, IZ - CARREL_D / 2 - 0.02, IX * 2, 1.4, CARREL_D + 0.04);

  /* ===================== 3. EXTERIOR AND WEATHER ==================== */

  /**
   * Page 04: a wet ivy-covered brick courtyard, puddles beneath the window,
   * blurred tree silhouettes, the roof drip line and the rain -- all
   * outside the east glass, none of it inside the room.
   */
  const courtyard = new THREE.Group();
  {
    // Paving, wet: low roughness, so the key light sheens on it.
    const pavingTex = brickTexture(true);
    const paving = surface({ map: pavingTex, color: 0xffffff, roughness: 0.32, metalness: 0.05 });
    const pg = new THREE.PlaneGeometry(7, 22);
    pg.rotateX(-Math.PI / 2);
    const uv = pg.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 22);
    const ground = new THREE.Mesh(pg, paving);
    ground.position.set(IX + WT + 3.5, -0.01, 0);
    courtyard.add(ground);
    flat.push(ground);
    // A paved apron round the other three sides, just below the courtyard,
    // so a faded wall opens on wet ground and not on the clear colour.
    const aw = 2 * IX + 16;
    const ad = 2 * IZ + 16;
    const ag = new THREE.PlaneGeometry(aw, ad);
    ag.rotateX(-Math.PI / 2);
    const auv = ag.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < auv.count; i++) auv.setXY(i, auv.getX(i) * aw, auv.getY(i) * ad);
    // Rougher than the courtyard: seen from above, the wet sheen across a
    // whole apron is a white glare, not a glint.
    const apronMat = surface({ map: pavingTex, color: 0xffffff, roughness: 0.78, metalness: 0 });
    const apron = new THREE.Mesh(ag, apronMat);
    apron.position.set(0, -0.03, 0);
    courtyard.add(apron);
    flat.push(apron);

    // The courtyard wall, with a stone coping and ivy over it.
    const brick = surface({ map: brickTexture(false), color: 0xffffff, roughness: 0.55 });
    const wallX = IX + 4.4;
    const wg = new THREE.BoxGeometry(0.3, 3.4, 22);
    metreUV(wg, 0.3, 3.4, 22);
    const cw = new THREE.Mesh(wg, brick);
    cw.position.set(wallX, 1.7, 0);
    courtyard.add(cw);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 22), matte({ color: P.wall }));
    coping.position.set(wallX, 3.44, 0);
    courtyard.add(coping);
    const ivyTex = ivyTexture();
    ivyTex.repeat.set(6, 1);
    const ivy = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 2.6),
      matte({ map: ivyTex, color: 0xffffff, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })
    );
    ivy.rotation.y = -Math.PI / 2;
    ivy.position.set(wallX - 0.17, 2.25, 0);
    courtyard.add(ivy);
    flat.push(ivy);

    // Puddles beneath the windows, with rain ringing in them.
    const puddle = puddleMaterial(time);
    const pud = (x: number, z: number, w: number, d: number): void => {
      const g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, puddle);
      mesh.position.set(x, 0.004, z);
      mesh.userData['glazeSide'] = 'e';
      courtyard.add(mesh);
      glaze.push(mesh);
      flat.push(mesh);
    };
    pud(IX + 1.0, WIN_Z[0], 1.4, 2.2);
    pud(IX + 1.4, WIN_Z[1] + 0.3, 1.0, 1.4);
    pud(IX + 1.1, WIN_Z[2], 1.6, 1.9);
    pud(IX + 2.8, -0.2, 1.2, 1.0);
  }

  // Blurred trees beyond the wall, each swaying on its own clock (A09).
  const trees: { mesh: THREE.Mesh; phase: number; amp: number; period: number }[] = [];
  {
    const placements = [
      [IX + 6.5, -6.5, 7.5],
      [IX + 7.5, -2.6, 9],
      [IX + 6.2, 1.2, 6.8],
      [IX + 7.8, 4.6, 8.5],
      [IX + 9, -0.5, 10],
      [IX + 6.8, 8, 7],
    ] as const;
    placements.forEach(([x, z, h], i) => {
      const g = new THREE.PlaneGeometry(h * 0.8, h);
      g.translate(0, h / 2, 0);
      const mat = new THREE.MeshBasicMaterial({
        map: treeTexture(100 + i),
        transparent: true,
        opacity: 0.8 - i * 0.04,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = -Math.PI / 2;
      courtyard.add(mesh);
      flat.push(mesh);
      trees.push({ mesh, phase: R() * Math.PI * 2, amp: (1 + R() * 2) * (Math.PI / 180), period: 5 + R() * 3 });
    });
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 22),
      new THREE.MeshBasicMaterial({ map: skyTexture(), fog: false, depthWrite: false })
    );
    sky.rotation.y = -Math.PI / 2;
    sky.position.set(IX + 14, 8, 0);
    sky.renderOrder = -2;
    courtyard.add(sky);
    flat.push(sky);
  }

  // The eave and gutter over the east windows, outside: the drip line.
  {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, IZ * 2 + 1), m(P.wood));
    eave.position.set(IX + WT + 0.3, H + 0.15, 0);
    courtyard.add(eave);
    const gutter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, IZ * 2 + 1, 10, 1, true, 0, Math.PI),
      surface({ color: P.shadow, roughness: 0.4, side: THREE.DoubleSide })
    );
    gutter.rotation.x = Math.PI / 2;
    gutter.rotation.y = Math.PI / 2;
    gutter.position.set(IX + WT + 0.62, H + 0.08, 0);
    courtyard.add(gutter);
  }

  // A01: two depth layers of rain, and the drips off the gutter line.
  const rainNear = rainMesh(time, 520, IX + WT + 0.75, IX + 2.2, -IZ - 1, IZ + 1, H + 1.2, 0, 0.012, 0.42, [6, 8.5], 0.14, P.cool, 0.34, 71);
  const rainFar = rainMesh(time, 680, IX + 2.2, IX + 4.2, -IZ - 3, IZ + 3, H + 1.6, 0, 0.009, 0.34, [5, 7], 0.14, P.cool, 0.2, 73);
  const drips = rainMesh(time, 46, IX + WT + 0.66, IX + WT + 0.7, -IZ, IZ, H, 0, 0.016, 0.12, [4.5, 6], 0, P.cool, 0.45, 79);
  for (const r of [rainNear, rainFar, drips]) {
    r.userData['glazeSide'] = 'e';
    courtyard.add(r);
    glaze.push(r);
    flat.push(r);
  }
  group.add(courtyard);

  /* ============================ 4. FIRE ============================= */

  // A03: crossed flame cards in the firebox, frame-swapped at 10 fps.
  const flameTex = flameTexture();
  const flames: { mesh: THREE.Mesh; tex: THREE.Texture; frame: number; base: number }[] = [];
  {
    const offsets = [0, 0.7, -0.7];
    offsets.forEach((ry, i) => {
      const t = flameTex.clone();
      t.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      const g = new THREE.PlaneGeometry(i === 0 ? 0.55 : 0.4, 0.42);
      g.translate(0, 0.21, 0);
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(IX - 0.2, 0.27, HEARTH_Z + (i - 1) * 0.08);
      mesh.rotation.y = -Math.PI / 2 + ry;
      mesh.renderOrder = 2;
      mesh.userData['glazeSide'] = 'e';
      group.add(mesh);
      flat.push(mesh);
      glaze.push(mesh);
      flames.push({ mesh, tex: t, frame: i * 3, base: 1 });
    });
  }
  // The glow under the logs.
  {
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.3),
      new THREE.MeshBasicMaterial({ map: blobTex, color: P.accent, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(IX - 0.18, 0.215, HEARTH_Z);
    glow.userData['glazeSide'] = 'e';
    glaze.push(glow);
    group.add(glow);
    flat.push(glow);
  }
  // Embers: a small fixed pool, rising inside the guard and recycled.
  const EMBERS = 14;
  const emberPos = new Float32Array(EMBERS * 3);
  const emberLife = new Float32Array(EMBERS);
  for (let i = 0; i < EMBERS; i++) {
    emberLife[i] = R();
    emberPos[i * 3] = IX - 0.2 + (R() - 0.5) * 0.12;
    emberPos[i * 3 + 1] = 0.3 + R() * 0.5;
    emberPos[i * 3 + 2] = HEARTH_Z + (R() - 0.5) * 0.5;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({ color: P.warm, size: 0.018, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  embers.frustumCulled = false;
  group.add(embers);

  /* ======================= 5. MOVING PROPS ========================= */

  // P03: the globe, its own mesh so the gameplay pass can spin it on click.
  const globe = new THREE.Group();
  {
    kit.at(LIB_X - 0.62, 0.78, LIB_Z + 0.08, 0, () => {
      kit.cyl(0.07, 0.08, 0.02, 14, brass, 0, 0.01, 0);
      kit.cyl(0.01, 0.012, 0.12, 8, brass, 0, 0.08, 0);
      blob(0, 0, 0, 0.22, 0.22);
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), surface({ map: globeTexture(), color: 0xffffff, roughness: 0.6 }));
    ball.rotation.z = 0.41;
    globe.add(ball);
    const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.006, 6, 32, Math.PI * 1.2), brass);
    meridian.rotation.z = 0.41 - Math.PI * 0.1;
    globe.add(meridian);
    globe.position.set(LIB_X - 0.62, 0.78 + 0.13 + 0.14, LIB_Z + 0.08);
    globe.name = 'willow:globe';
    group.add(globe);
  }

  // P06: the clock's hands, which tell the real time (A06).
  const hands: { minute: THREE.Mesh; hour: THREE.Mesh } = (() => {
    const pivot = new THREE.Group();
    // The face looks west; the hands turn about the x axis.
    pivot.position.set(clockAt.x - 0.064, clockAt.y + 0.21, clockAt.z);
    pivot.rotation.y = -Math.PI / 2;
    const handMat = brass;
    const mk = (len: number, w: number, z: number): THREE.Mesh => {
      const g = new THREE.BoxGeometry(w, len, 0.003);
      g.translate(0, len / 2 - 0.008, 0);
      const mesh = new THREE.Mesh(g, handMat);
      mesh.position.z = z;
      pivot.add(mesh);
      return mesh;
    };
    const hour = mk(0.035, 0.006, 0.003);
    const minute = mk(0.054, 0.004, 0.006);
    group.add(pivot);
    shell.push(hour, minute);
    return { minute, hour };
  })();

  /* ============================ LIGHTS ============================== */

  /*
   * Four point lights, which is the count page 15's budget allows and the
   * least that lights the room the way page 13 describes:
   *
   *   two over the long table, each carrying three banker lamps' pools;
   *   one along the carrels, carrying their four;
   *   the hearth, #FFD49A at 0.45 over 1.6 m with a 2% drift.
   *
   * The lamps' own pools are drawn as light masks on the desks (poolMat),
   * which is what page 13 asks for -- "localized light masks and alpha
   * falloffs, not an overall color overlay" -- and costs nothing.
   */
  const warmLight = new THREE.Color(P.warm);
  for (const lx of [-0.9, 0.9]) {
    const l = new THREE.PointLight(warmLight, lamp * 0.75 * 3.0, 2.8, 1.6);
    l.position.set(lx, 1.15, TABLE_Z);
    group.add(l);
    lights.push(l);
  }
  {
    const l = new THREE.PointLight(warmLight, lamp * 0.75 * 2.0, 3.4, 1.6);
    l.position.set(0, 1.2, CARREL_Z - 0.3);
    group.add(l);
    lights.push(l);
  }
  const fire = new THREE.PointLight(warmLight, 0.45 * 1.4, 2.8, 1.9);
  fire.position.set(BREAST_X - 0.45, 0.6, HEARTH_Z);
  group.add(fire);
  lights.push(fire);
  const fireBase = fire.intensity;

  /* ========================= FLUSH AND SCALE ======================== */

  kit.flush(group, shell, glaze, flat);

  const motes = makeDust(30, { x: 11, y: 2.6, z: 8 }, P.paper, 0.022, 0.16);
  group.add(motes);

  const root = new THREE.Group();
  group.scale.setScalar(WS);
  root.add(group);
  const colliders = kit.colliders;
  for (const c of colliders) {
    c.min.multiplyScalar(WS);
    c.max.multiplyScalar(WS);
  }
  // A point light's reach is a distance rather than a transform; scale it
  // and lift the intensity to read the same falloff at the new radius.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= WS;
    pl.intensity *= Math.pow(WS, pl.decay);
  }
  const fireLit = fire.intensity;
  void fireBase;

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);
  applyShadows(root, new Set<THREE.Object3D>([motes, embers, ...flat, ...seats.map((s) => s.marker)]));

  /* ============================== LOOP ============================== */

  /*
   * Page 11's continuous-motion contract: delta time, staggered phases,
   * nothing that stops because the player is idle, and nothing that grows.
   * The weather is all shader-side off `time`; this loop only swaps flame
   * frames, nudges fourteen embers, sways six trees and sets two hands.
   */
  let flameClock = 0;
  let lastMinute = -1;
  const tick = (t: number, dt: number): void => {
    time.value = t;

    // A03: 8 frames at 10 fps, 0.85-1.15 scale.
    flameClock += dt;
    if (flameClock >= 0.1) {
      flameClock -= 0.1 * Math.floor(flameClock / 0.1);
      for (const f of flames) {
        f.frame = (f.frame + 1 + Math.floor(R() * 2)) % 8;
        f.tex.offset.set((f.frame % 4) * 0.25, f.frame < 4 ? 0.5 : 0);
        const s = 0.85 + R() * 0.3;
        f.mesh.scale.set(0.9 + R() * 0.2, s, 1);
      }
    }
    // The hearth light: 2% drift and no more (A04 forbids flicker).
    fire.intensity = fireLit * (1 + Math.sin(t * 1.7) * 0.012 + Math.sin(t * 4.3) * 0.008);

    // Embers: 2-5 a second leave the logs, rising and recycled.
    const a = emberGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < EMBERS; i++) {
      emberLife[i]! += dt * 0.28;
      if (emberLife[i]! >= 1) {
        emberLife[i] = 0;
        a.setXYZ(i, IX - 0.2 + (R() - 0.5) * 0.12, 0.32, HEARTH_Z + (R() - 0.5) * 0.45);
        continue;
      }
      a.setY(i, a.getY(i) + dt * 0.22);
      a.setZ(i, a.getZ(i) + Math.sin(t * 2.1 + i) * dt * 0.03);
    }
    a.needsUpdate = true;

    // A09: branch silhouettes, 1-3 degrees over 5-8 s, own phases.
    for (const tr of trees) tr.mesh.rotation.x = Math.sin((t / tr.period) * Math.PI * 2 + tr.phase) * tr.amp;

    // A06: the minute hand moves only with the clock.
    const now = new Date();
    const minute = now.getHours() * 60 + now.getMinutes();
    if (minute !== lastMinute) {
      lastMinute = minute;
      hands.minute.rotation.z = -(now.getMinutes() / 60) * Math.PI * 2;
      hands.hour.rotation.z = -(((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2;
    }
  };

  // For the gameplay pass: where things are, in the room's own metres.
  root.userData['willow'] = { globe, looseBooks };

  return {
    group: root,
    colliders,
    seats,
    lampShades: [],
    lights,
    dust: motes,
    shell,
    glaze,
    ceilingY: CEILING_LINE * WS,
    tick,
  };
}
