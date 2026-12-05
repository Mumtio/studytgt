/**
 * Custom room acceptance test.
 *
 * Run with: node src/client/custom.test.mjs (after `npm run type-check`).
 *
 * The room maker lets anybody stand any of the pieces anywhere, so the
 * pieces have to hold up on their own. This checks, for every piece in the
 * catalog: that it has a factory; that it builds in every colour it can be
 * given; that it stands on the floor rather than sinking or floating; that
 * a wall piece stays in front of the wall and a floor piece under the
 * ceiling beams; and that every seat it brings can be walked to and sat in.
 * Then that a room holding everything builds within the light budget, and
 * that the sanitiser holds the limits the server relies on.
 *
 * Same DOM stub as rooms.test.mjs: nothing is rendered.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./test-resolve.mjs', import.meta.url);

const ctx2d = new Proxy(
  {
    canvas: null,
    fillStyle: '',
    imageSmoothingEnabled: false,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  },
  {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => undefined;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  }
);
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas', 'pieces only ever make canvases');
    return { width: 0, height: 0, getContext: () => ctx2d };
  },
};
globalThis.self = globalThis;

const THREE = await import('three');
const C = await import('../../dist/types/shared/custom.js');
const { customTheme, THEME_BY_ID, THEMES } = await import('../../dist/types/shared/rooms.js');
const { buildWorld, setCustomDesign, layoutFor } = await import('../../dist/types/client/world.js');
const { MAKERS, missingMakers, buildPiece } = await import('../../dist/types/client/pieces/index.js');
const { SEAT_CLEARANCE } = await import('../../dist/types/client/voxel.js');

let checks = 0;
const failures = [];
// Collects rather than throws, so one run names every broken piece.
const ok = (cond, msg) => {
  checks += 1;
  if (!cond) failures.push(msg);
};

/* ------------------------ catalog and factories ------------------------ */

ok(missingMakers().length === 0, `pieces with no factory: ${missingMakers().join(', ')}`);
for (const id of Object.keys(MAKERS)) ok(C.PIECE_BY_ID[id], `factory ${id} has no catalog entry`);
ok(new Set(C.PIECES.map((p) => p.id)).size === C.PIECES.length, 'duplicate piece id in the catalog');
for (const def of C.PIECES) {
  if (def.tint !== 'none') {
    ok(def.tone < C.SWATCHES[def.tint].length, `${def.id}: default tone ${def.tone} is past its swatch row`);
  }
}

/* ------------------------- each piece on its own ------------------------ */

/** Beams hang to WALL_H - 0.28; nothing standing on the floor may reach them. */
const BEAMS = C.WALL_H - 0.28;
const EPS = 0.02;
/** Pieces built to meet the ceiling: they must reach it and not pass it. */
const TO_CEILING = new Set(['train-pole', 'lodge-fireplace']);

for (const def of C.PIECES) {
  const tones = def.tint === 'none' ? [0] : C.SWATCHES[def.tint];
  for (const tint of tones) {
    const built = buildPiece(def.id, tint);
    ok(built && built.group instanceof THREE.Group, `${def.id}: factory returned no group`);
    if (!built) continue;
    built.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.group);
    const where = `${def.id} (tint ${tint.toString(16)})`;
    for (const v of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
      ok(Number.isFinite(v), `${where}: geometry has a non-finite bound`);
    }
    ok(box.max.x - box.min.x > 0.02 && box.max.z - box.min.z > 0.02, `${where}: built empty`);

    if (def.mount === 'wall') {
      // Origin is the wall's face: nothing may go behind it.
      ok(box.min.z > -EPS, `${where}: sinks ${(-box.min.z).toFixed(3)} into the wall`);
      ok(box.max.y < BEAMS, `${where}: reaches ${box.max.y.toFixed(2)}, into the ceiling beams`);
    } else if (def.mount === 'ceiling') {
      ok(box.max.y < EPS, `${where}: pokes up through the ceiling`);
    } else {
      // Floor, flat and surface pieces stand on y = 0: not under it, and
      // touching it (lowest point within a hair of it).
      ok(box.min.y > -EPS, `${where}: sinks ${(-box.min.y).toFixed(3)} below its floor`);
      ok(box.min.y < 0.05, `${where}: floats ${box.min.y.toFixed(3)} above its floor`);
      if (def.mount !== 'surface' && !TO_CEILING.has(def.id)) ok(box.max.y < BEAMS, `${where}: reaches ${box.max.y.toFixed(2)}, into the ceiling beams`);
    }
    if (TO_CEILING.has(def.id)) ok(Math.abs(box.max.y - C.WALL_H) < EPS, `${where}: should meet the ceiling, tops out at ${box.max.y.toFixed(2)}`);
    for (const l of built.lamps ?? []) {
      ok(l.intensity > 0 && l.distance > 0, `${where}: a lamp with no light`);
    }
  }
}

/* --------------------------- reachability ------------------------------ */

function blocked(colliders, x, z, bounds) {
  if (Math.abs(x) > bounds.x || Math.abs(z) > bounds.z) return true;
  for (const box of colliders) {
    if (box.max.y < 0.35) continue;
    const cx = Math.max(box.min.x, Math.min(box.max.x, x));
    const cz = Math.max(box.min.z, Math.min(box.max.z, z));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < SEAT_CLEARANCE * SEAT_CLEARANCE) return true;
  }
  return false;
}

function reachable(colliders, layout) {
  const step = 0.25;
  const nx = Math.ceil((layout.bounds.x * 2) / step) + 1;
  const nz = Math.ceil((layout.bounds.z * 2) / step) + 1;
  const at = (i, j) => [-layout.bounds.x + i * step, -layout.bounds.z + j * step];
  const idx = (i, j) => j * nx + i;
  const seen = new Uint8Array(nx * nz);
  const start = [
    Math.round((layout.spawn.x + layout.bounds.x) / step),
    Math.round((layout.spawn.z + layout.bounds.z) / step),
  ];
  const queue = [start];
  seen[idx(start[0], start[1])] = 1;
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz || seen[idx(ni, nj)]) continue;
      const [x, z] = at(ni, nj);
      if (blocked(colliders, x, z, layout.bounds)) continue;
      seen[idx(ni, nj)] = 1;
      queue.push([ni, nj]);
    }
  }
  return (x, z) => {
    const i0 = Math.floor((x + layout.bounds.x) / step);
    const j0 = Math.floor((z + layout.bounds.z) / step);
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = i0 + di;
      const j = j0 + dj;
      if (i >= 0 && j >= 0 && i < nx && j < nz && seen[idx(i, j)]) return true;
    }
    return false;
  };
}

function build(design) {
  const clean = C.sanitizeDesign(design);
  setCustomDesign(clean);
  const theme = customTheme(clean);
  const layout = layoutFor(theme);
  return { clean, theme, layout, room: buildWorld(theme) };
}

function checkSeats(label, design, expected) {
  const { layout, room } = build(design);
  ok(room.seats.length === expected, `${label}: ${room.seats.length} seats built, expected ${expected}`);
  ok(layout.seats.length === expected, `${label}: layout lists ${layout.seats.length} seats`);
  ok(!blocked(room.colliders, layout.spawn.x, layout.spawn.z, layout.bounds), `${label}: spawn is inside something`);
  const canReach = reachable(room.colliders, layout);
  for (const seat of room.seats) {
    const where = `${label}/${seat.id}`;
    ok(!blocked(room.colliders, seat.standX, seat.standZ, layout.bounds), `${where}: standing spot is inside a collider`);
    ok(
      Math.hypot(seat.standX - layout.fallback.x, seat.standZ - layout.fallback.z) > 0.01,
      `${where}: no standing spot found, fell back to the spawn`
    );
    ok(Math.hypot(seat.standX - seat.x, seat.standZ - seat.z) < 3.2, `${where}: standing spot too far from the seat`);
    ok(canReach(seat.standX, seat.standZ), `${where}: cannot be walked to from the spawn`);
    ok(seat.seatY > 0.1 && seat.seatY < 1.6, `${where}: seat height ${seat.seatY} is wrong`);
  }
  return room;
}

// The room every new post starts with.
checkSeats('starter', C.starterDesign(), C.seatsOf(C.starterDesign()).length);

// Every piece that seats somebody, alone in a large room, at each of the
// four square turns. A seat that only works facing one way is a bug.
for (const def of C.PIECES.filter((p) => p.seats?.length)) {
  for (const r of [0, 2, 4, 6]) {
    checkSeats(`${def.id}@${r}`, { size: 'l', items: [{ i: 'a', p: def.id, x: 0, z: -1.5, r, c: def.tone }] }, def.seats.length);
  }
}

/* ------------------------- everything at once -------------------------- */

{
  // All of it, gridded across the large room, through the same path a
  // saved design takes. Overlap is allowed here: this is about building.
  const { w, d } = C.roomSize('l');
  const cols = 12;
  const items = C.PIECES.map((p, n) => ({
    i: `p${n}`,
    p: p.id,
    x: -w / 2 + 1 + (n % cols) * ((w - 2) / (cols - 1)),
    z: -d / 2 + 1 + Math.floor(n / cols) * ((d - 2) / Math.ceil(C.PIECES.length / cols)),
    y: p.mount === 'surface' ? 1.0 : 0,
    r: n % 8,
    c: p.tone,
  }));
  const { clean, room } = build({ size: 'l', items });
  const seatTotal = C.PIECES.reduce((s, p) => s + (p.seats?.length ?? 0), 0);
  const kept = clean.items.length;
  ok(kept === Math.min(C.PIECES.length, C.MAX_ITEMS) || seatTotal > C.MAX_SEATS, 'the full catalog lost pieces it should have kept');
  ok(C.seatsOf(clean).length <= C.MAX_SEATS, 'more seats than MAX_SEATS got through');
  const lights = [];
  room.group.traverse((o) => o.isPointLight && lights.push(o));
  ok(lights.length <= 6, `${lights.length} point lights in one custom room; the budget is 6`);
  ok(room.seats.length === C.seatsOf(clean).length, 'built seats differ from the design\'s seats');
}

/* ------------------------------ sanitiser ------------------------------ */

{
  const s = C.sanitizeDesign;
  ok(s(null).items.length === C.starterDesign().items.length, 'garbage did not fall back to the starter room');
  const many = Array.from({ length: C.MAX_ITEMS + 40 }, (_, n) => ({ i: `k${n}`, p: 'lib-plant', x: 0, z: 0 }));
  ok(s({ items: many }).items.length === C.MAX_ITEMS, 'MAX_ITEMS was not enforced');
  const chairs = Array.from({ length: C.MAX_SEATS + 10 }, (_, n) => ({ i: `c${n}`, p: 'park-chair', x: 0, z: 0 }));
  ok(C.seatsOf(s({ items: chairs })).length === C.MAX_SEATS, 'MAX_SEATS was not enforced');
  const odd = s({
    name: '<b>' + 'x'.repeat(200),
    size: 'huge',
    wallStyle: 'neon',
    wall: 99,
    items: [
      { i: 'a', p: 'not-a-piece' },
      { i: 'b', p: 'lib-sofa', x: 1e9, z: -1e9, y: 50, r: 99, c: 99 },
      { i: 'b', p: 'lib-sofa', x: NaN },
    ],
  });
  ok(odd.name.length <= C.NAME_MAX && !odd.name.includes('<'), 'name was not cleaned');
  ok(odd.size === 'm' && odd.wallStyle === 'plaster' && odd.wall === C.WALL_COLORS.length - 1, 'room fields were not held to their lists');
  ok(odd.items.length === 2, 'the unknown piece was kept, or a duplicate id dropped a real one');
  const sofa = odd.items[0];
  const { w, d } = C.roomSize('m');
  ok(sofa.x === w / 2 && sofa.z === -d / 2 && sofa.y === 3 && sofa.r === 7, 'positions were not clamped');
  ok(sofa.c === C.SWATCHES.fabric.length - 1 || sofa.c === C.SWATCHES.wood.length - 1, 'colour index was not clamped');
  ok(odd.items[1].i !== 'b', 'a duplicate item id survived');
}

/* ------------------------- the five rooms intact ----------------------- */

// The custom theme must never come up in the daily rotation.
ok(!THEMES.some((t) => t.id === 'custom'), 'the custom theme is in the daily rotation');
ok(THEME_BY_ID['custom'], 'the custom theme is not registered');

if (failures.length) {
  console.error(failures.map((f) => `FAIL ${f}`).join('\n'));
  console.error(`custom rooms: ${failures.length} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`custom rooms: ${checks} checks passed`);
