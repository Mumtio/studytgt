import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import {
  FLOOR_COLORS,
  PIECE_BY_ID,
  TRIM_COLORS,
  WALL_COLORS,
  WALL_H,
  customLayout,
  roomSize,
  snapWall,
  tintOf,
  yawOf,
  type CustomDesign,
  type FloorStyle,
  type WallStyle,
} from '../shared/custom';
import { matte } from './mats';
import { buildPiece, type PieceEnv } from './pieces';
import { stoneTex, viewTex } from './pieces/kit';
import {
  applyShadows,
  b,
  canvasTex,
  colliderAt,
  hex,
  makeDust,
  placeSeats,
  shade,
  unitBox,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * A custom room: four walls, a floor, and whatever its owner put in it.
 *
 * The shell is generated from the design's size and finishes; every piece
 * is built by its own factory in pieces/ and stood where the design says.
 * Colliders come from each solid piece's built bounding box, so a piece
 * blocks exactly the floor it covers, and seats are placed by the same
 * placeSeats the authored rooms use.
 * ------------------------------------------------------------------ */

/**
 * Point lights are the expensive ones. The library runs on six (three
 * pendants, three desk lamps), which is what a mid phone holds at frame
 * rate, so a custom room gets the same six. Lamps past the budget still
 * glow -- their bulbs and shades are unlit materials -- they just do not
 * throw light.
 */
export const LIGHT_BUDGET = 6;

/** The outside a custom room's windows show. */
export function envFor(theme: Theme): PieceEnv {
  return { sky: theme.sky, night: theme.light.time === 'night' };
}

function floorTexture(style: FloorStyle, color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    if (style === 'boards') {
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        ctx.fillStyle = shade(base, row % 2 ? 0.025 : -0.02);
        ctx.fillRect(0, y, s, 8);
        ctx.fillStyle = shade(base, -0.1);
        ctx.fillRect(0, y + 7, s, 1);
        ctx.fillRect((row * 11) % s, y, 1, 7);
        ctx.fillStyle = shade(base, -0.045);
        ctx.fillRect((row * 7 + 3) % s, y + 3, 6, 1);
      }
    } else if (style === 'carpet') {
      for (let y = 0; y < s; y++) {
        for (let x = (y % 2); x < s; x += 2) {
          ctx.fillStyle = shade(base, -0.035);
          ctx.fillRect(x, y, 1, 1);
        }
      }
    } else if (style === 'stone') {
      ctx.fillStyle = shade(base, -0.12);
      for (const [x, y, w, h] of [[0, 0, 18, 13], [18, 0, 14, 13], [0, 13, 11, 19], [11, 13, 21, 19]] as const) {
        ctx.strokeStyle = shade(base, -0.12);
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = shade(base, ((i * 37) % 9) / 100 - 0.04);
        ctx.fillRect((i * 13) % s, (i * 7) % s, 2, 1);
      }
    } else if (style === 'tile') {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 ? shade(base, 0.06) : shade(base, -0.06);
          ctx.fillRect(x * 8, y * 8, 8, 8);
        }
      }
      ctx.fillStyle = shade(base, -0.16);
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(i * 8, 0, 1, s);
        ctx.fillRect(0, i * 8, s, 1);
      }
    } else {
      // Grass: blades in two greens, the park's lawn indoors.
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = i % 3 ? shade(base, 0.05) : shade(base, -0.07);
        ctx.fillRect((i * 29) % s, (i * 17) % s, 1, 2);
      }
    }
  });
}

function wallTexture(style: WallStyle, color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    if (style === 'plaster') {
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = shade(base, ((i * 53) % 7) / 100 - 0.03);
        ctx.fillRect((i * 19) % s, (i * 23) % s, 2, 2);
      }
    } else if (style === 'panel') {
      ctx.fillStyle = shade(base, -0.06);
      for (let x = 0; x < s; x += 16) {
        ctx.fillRect(x + 2, 2, 12, 1);
        ctx.fillRect(x + 2, s - 3, 12, 1);
        ctx.fillRect(x + 2, 2, 1, s - 4);
        ctx.fillRect(x + 13, 2, 1, s - 4);
      }
    } else if (style === 'boards') {
      for (let x = 0; x < s; x += 6) {
        ctx.fillStyle = shade(base, (x % 12 ? 0.02 : -0.02));
        ctx.fillRect(x, 0, 6, s);
        ctx.fillStyle = shade(base, -0.11);
        ctx.fillRect(x + 5, 0, 1, s);
      }
    } else if (style === 'brick') {
      ctx.fillStyle = shade(base, -0.13);
      for (let row = 0; row < 8; row++) {
        const y = row * 4;
        ctx.fillRect(0, y + 3, s, 1);
        for (let x = row % 2 ? 4 : 0; x < s; x += 8) ctx.fillRect(x, y, 1, 3);
      }
    }
  });
}

export function buildCustom(theme: Theme, design: CustomDesign): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  const shell: THREE.Object3D[] = [];
  const noCast = new Set<THREE.Object3D>();
  const ticks: ((t: number) => void)[] = [];
  const { w, d } = roomSize(design.size);
  const hx = w / 2;
  const hz = d / 2;
  const wallC = WALL_COLORS[design.wall] ?? WALL_COLORS[0]!;
  const trimC = TRIM_COLORS[design.trim] ?? TRIM_COLORS[0]!;
  const floorC = FLOOR_COLORS[design.floor] ?? FLOOR_COLORS[0]!;
  const env = envFor(theme);

  /* ---- floor ---- */
  const ft = floorTexture(design.floorStyle, floorC);
  ft.repeat.set(w / 3, d / 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matte({ map: ft, color: 0xffffff }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  noCast.add(floor);
  // The slab sits clearly below the floor; sharing a height flickers.
  const slab = b(w + 0.8, 0.5, d + 0.8, shade(hex(trimC), -0.05), 0, -0.33, 0);
  group.add(slab);
  shell.push(slab);

  /* ---- walls ---- */
  const T = 0.4;
  const glass = design.wallStyle === 'glass';
  const wt = wallTexture(design.wallStyle, wallC);
  const wallMat = glass
    ? new THREE.MeshBasicMaterial({ map: viewTex(env.sky, env.night ? 0x1a2030 : 0x4a5a3a), toneMapped: false })
    : matte({ map: wt, color: 0xffffff });
  const mkWall = (sx: number, sz: number, x: number, z: number, along: number): void => {
    const mesh = new THREE.Mesh(unitBox, wallMat);
    mesh.scale.set(sx, WALL_H, sz);
    mesh.position.set(x, WALL_H / 2, z);
    if (!glass) {
      const t = wt.clone();
      t.needsUpdate = true;
      t.repeat.set(along / 3, WALL_H / 3);
      mesh.material = matte({ map: t, color: 0xffffff });
    }
    group.add(mesh);
    shell.push(mesh);
  };
  mkWall(w + 2 * T, T, 0, -hz - T / 2, w);
  mkWall(w + 2 * T, T, 0, hz + T / 2, w);
  mkWall(T, d, -hx - T / 2, 0, d);
  mkWall(T, d, hx + T / 2, 0, d);
  colliderAt(colliders, 0, WALL_H / 2, -hz - 0.45, w + 2, WALL_H, 0.9);
  colliderAt(colliders, 0, WALL_H / 2, hz + 0.45, w + 2, WALL_H, 0.9);
  colliderAt(colliders, -hx - 0.45, WALL_H / 2, 0, 0.9, WALL_H, d + 2);
  colliderAt(colliders, hx + 0.45, WALL_H / 2, 0, 0.9, WALL_H, d + 2);

  const trim = (bw: number, bh: number, bd: number, x: number, y: number, z: number, c: number | string): void => {
    const mesh = b(bw, bh, bd, c, x, y, z);
    group.add(mesh);
    shell.push(mesh);
  };
  if (glass) {
    // A conservatory: mullions and a sill in the trim colour over the view.
    for (let x = -hx; x <= hx + 0.01; x += 2) {
      trim(0.14, WALL_H, 0.12, x, WALL_H / 2, -hz + 0.02, trimC);
      trim(0.14, WALL_H, 0.12, x, WALL_H / 2, hz - 0.02, trimC);
    }
    for (let z = -hz; z <= hz + 0.01; z += 2) {
      trim(0.12, WALL_H, 0.14, -hx + 0.02, WALL_H / 2, z, trimC);
      trim(0.12, WALL_H, 0.14, hx - 0.02, WALL_H / 2, z, trimC);
    }
    for (const y of [0.45, 2.4, WALL_H - 0.1]) {
      trim(w, 0.12, 0.16, 0, y, -hz + 0.04, trimC);
      trim(w, 0.12, 0.16, 0, y, hz - 0.04, trimC);
      trim(0.16, 0.12, d, -hx + 0.04, y, 0, trimC);
      trim(0.16, 0.12, d, hx - 0.04, y, 0, trimC);
    }
  } else {
    // Wainscot to 1.2, a rail on top, and a skirting board.
    const wc = trimC;
    const rail = shade(hex(trimC), 0.08);
    trim(w, 1.2, 0.12, 0, 0.6, -hz + 0.06, wc);
    trim(w, 1.2, 0.12, 0, 0.6, hz - 0.06, wc);
    trim(0.12, 1.2, d, -hx + 0.06, 0.6, 0, wc);
    trim(0.12, 1.2, d, hx - 0.06, 0.6, 0, wc);
    trim(w, 0.1, 0.18, 0, 1.24, -hz + 0.09, rail);
    trim(w, 0.1, 0.18, 0, 1.24, hz - 0.09, rail);
    trim(0.18, 0.1, d, -hx + 0.09, 1.24, 0, rail);
    trim(0.18, 0.1, d, hx - 0.09, 1.24, 0, rail);
  }

  /* ---- ceiling ---- */
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matte({ color: shade(hex(trimC), -0.04) }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = WALL_H;
  group.add(ceil);
  shell.push(ceil);
  for (let x = -hx + 2; x < hx - 0.5; x += 4) {
    const beam = b(0.36, 0.28, d, shade(hex(trimC), -0.08), x, WALL_H - 0.14, 0);
    group.add(beam);
    shell.push(beam);
  }

  /* ---- the pieces ---- */
  type Want = { light: THREE.PointLight };
  const wants: Want[] = [];
  for (const it of design.items) {
    const def = PIECE_BY_ID[it.p];
    if (!def) continue;
    const built = buildPiece(def.id, tintOf(it) ?? 0, env);
    if (!built) continue;
    const g = built.group;
    let x = it.x;
    let z = it.z;
    let r = it.r;
    let y = 0;
    if (def.mount === 'wall') {
      const s = snapWall(design.size, x, z);
      x = s.x;
      z = s.z;
      r = s.r;
    } else if (def.mount === 'ceiling') {
      y = WALL_H;
    } else if (def.mount === 'surface') {
      y = it.y;
    }
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.y = yawOf(r);
    holder.add(g);
    holder.userData['item'] = it.i;
    group.add(holder);
    if (def.mount === 'flat') holder.traverse((o) => noCast.add(o));
    if (built.shades) lampShades.push(...built.shades);
    if (built.tick) ticks.push(built.tick);
    holder.updateMatrixWorld(true);
    for (const l of built.lamps ?? []) {
      const p = new THREE.Vector3(l.x, l.y, l.z).applyMatrix4(holder.matrixWorld);
      const light = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
      light.position.copy(p);
      wants.push({ light });
    }
    if (def.solid) {
      const box = new THREE.Box3().setFromObject(holder);
      // A wall piece only blocks the strip it stands out from the wall.
      if (box.max.y > 0.35 && box.min.y < 2.2) colliders.push(box);
    }
  }
  for (const wnt of wants.slice(0, LIGHT_BUDGET)) {
    group.add(wnt.light);
    lights.push(wnt.light);
  }

  /* ---- seats ---- */
  const seats = placeSeats(group, colliders, customLayout(design), theme.accent);

  /* ---- dust ---- */
  const dust = makeDust(70, { x: w - 1, y: WALL_H - 1, z: d - 1 }, 0xffe7b8, 0.045, 0.32);
  group.add(dust);

  applyShadows(
    group,
    new Set<THREE.Object3D>([dust, ceil, ...noCast, ...shell, ...seats.map((sp) => sp.marker)])
  );

  return {
    group,
    colliders,
    seats,
    lampShades,
    lights,
    dust,
    shell,
    ...(ticks.length ? { tick: (t: number) => ticks.forEach((f) => f(t)) } : {}),
  };
}

void stoneTex;
