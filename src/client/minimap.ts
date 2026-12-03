import type { Layout } from '../shared/rooms';
import type { RoomBuild } from './voxel';

/* ------------------------------------------------------------------ *
 * The plan in the corner.
 *
 * The park is 32 by 26 units of lawn with five places in it that look
 * alike from the ground, especially after dark, and the complaint it
 * answers is a fair one: you cannot tell where you are. A chase camera
 * two metres off the grass shows you a hedge and a lamp post, and no
 * amount of detail on the hedge tells you which corner it is.
 *
 * It is drawn from the room's own collider set rather than a hand-made
 * picture of each room, so it cannot drift out of date and it works in
 * the library for free. North is up and stays up: a map that turns with
 * you is one you have to read twice.
 * ------------------------------------------------------------------ */

export type Place = { name: string; x: number; z: number };

export type Minimap = {
  setRoom(room: RoomBuild, layout: Layout, places: Place[]): void;
  draw(x: number, z: number, yaw: number): void;
  setVisible(on: boolean): void;
  visible(): boolean;
};

const INK = '#2a1f2d';
const PAPER = '#fff1d0';
const SOLID = '#9c8a6a';
const GRASS = '#d9cfa4';
const SEAT = '#ff5fa2';
const YOU = '#4aa6a0';

export function buildMinimap(canvas: HTMLCanvasElement): Minimap {
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const w = canvas.clientWidth || 164;
  const h = canvas.clientHeight || 148;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // The room's walls and furniture never move, so they are drawn once and
  // blitted every frame. Only the arrow is redrawn.
  const still = document.createElement('canvas');
  still.width = canvas.width;
  still.height = canvas.height;
  const sctx = still.getContext('2d')!;
  sctx.scale(dpr, dpr);

  const pad = 7;
  // One scale for both axes, not one each: a map stretched to fill its box
  // turns the oak's circle into an oval and lies about which way is further.
  let sx = 1;
  let ox = 0;
  let oz = 0;
  let bx = 1;
  let bz = 1;
  let on = true;

  const px = (x: number): number => ox + (x + bx) * sx;
  const py = (z: number): number => oz + (z + bz) * sx;

  function setRoom(room: RoomBuild, layout: Layout, places: Place[]): void {
    bx = layout.bounds.x;
    bz = layout.bounds.z;
    sx = Math.min((w - pad * 2) / (bx * 2), (h - pad * 2) / (bz * 2));
    ox = (w - bx * 2 * sx) / 2;
    oz = (h - bz * 2 * sx) / 2;

    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = GRASS;
    sctx.fillRect(ox, oz, bx * 2 * sx, bz * 2 * sx);

    // Anything you would walk into, at the size it really is. Knee-high
    // things are left out: they are scenery on the map, not landmarks.
    sctx.fillStyle = SOLID;
    const right = ox + bx * 2 * sx;
    const foot = oz + bz * 2 * sx;
    const clampX = (v: number): number => Math.max(ox, Math.min(right, v));
    const clampZ = (v: number): number => Math.max(oz, Math.min(foot, v));
    for (const box of room.colliders) {
      if (box.max.y < 0.5) continue;
      // Clipped to the frame: the library's walls stand just outside the
      // area you can walk in, and unclipped they paint over the border.
      const x0 = clampX(px(box.min.x));
      const z0 = clampZ(py(box.min.z));
      const x1 = clampX(px(box.max.x));
      const z1 = clampZ(py(box.max.z));
      if (x1 <= x0 || z1 <= z0) continue;
      sctx.fillRect(x0, z0, Math.max(1.5, x1 - x0), Math.max(1.5, z1 - z0));
    }

    // Every seat, so an empty corner of the map is an empty corner of the
    // room rather than somewhere you have not looked yet.
    sctx.fillStyle = SEAT;
    for (const seat of layout.seats) {
      sctx.fillRect(px(seat.x) - 1.5, py(seat.z) - 1.5, 3, 3);
    }

    sctx.font = '700 8px ui-monospace, "DejaVu Sans Mono", monospace';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    for (const place of places) {
      const tx = px(place.x);
      const tz = py(place.z);
      // Drawn twice: the pale pass underneath is what keeps a name legible
      // over a dark block of furniture.
      sctx.lineWidth = 3;
      sctx.strokeStyle = PAPER;
      sctx.strokeText(place.name, tx, tz);
      sctx.fillStyle = INK;
      sctx.fillText(place.name, tx, tz);
    }

    sctx.strokeStyle = INK;
    sctx.lineWidth = 2;
    sctx.strokeRect(ox, oz, bx * 2 * sx, bz * 2 * sx);
  }

  function draw(x: number, z: number, yaw: number): void {
    if (!on) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(still, 0, 0, w, h);

    // The avatar's model faces +z, so rotation.y of yaw points it this way.
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const cx = px(x);
    const cz = py(z);
    ctx.beginPath();
    ctx.moveTo(cx + fx * 6, cz + fz * 6);
    ctx.lineTo(cx - fz * 4 - fx * 3.5, cz + fx * 4 - fz * 3.5);
    ctx.lineTo(cx + fz * 4 - fx * 3.5, cz - fx * 4 - fz * 3.5);
    ctx.closePath();
    ctx.fillStyle = YOU;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.font = '700 8px ui-monospace, "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = INK;
    ctx.fillText('N', ox + 3, oz + 2);
  }

  function setVisible(next: boolean): void {
    on = next;
    canvas.style.display = next ? 'block' : 'none';
  }

  return { setRoom, draw, setVisible, visible: () => on };
}
