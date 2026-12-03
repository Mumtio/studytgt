/**
 * Room acceptance test.
 *
 * Run with: node src/client/rooms.test.mjs (after `npm run type-check`,
 * which is what emits the JS this imports).
 *
 * The design bible's checklist asks for walkable approaches, no blocked
 * paths, no water entry and no seat you cannot get out of. None of that is
 * visible in a screenshot and all of it is arithmetic, so it is checked here:
 * both rooms are built for real, and then every seat is flood-filled back to
 * the spawn across the actual collider set.
 *
 * The rooms are built out of browser canvases, so there is a small DOM stub
 * below. Nothing is rendered: only the geometry and the colliders matter.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

// The emitted JS keeps TypeScript's extensionless imports, which Node will
// not resolve on its own.
register('./test-resolve.mjs', import.meta.url);

/* ----------------------------- DOM stub ----------------------------- */

const ctx2d = new Proxy(
  {
    canvas: null,
    fillStyle: '',
    imageSmoothingEnabled: false,
    createLinearGradient: () => ({ addColorStop() {} }),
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
    assert.equal(tag, 'canvas', 'the rooms only ever make canvases');
    return { width: 0, height: 0, getContext: () => ctx2d };
  },
};
globalThis.self = globalThis;

const {
  LAYOUTS,
  THEMES,
  THEME_BY_ID,
  BAKERY_DEFAULTS,
  BAKERY_PALETTE,
  bakeryColorsChanged,
  bakeryColorsSource,
  resetBakeryColors,
  setBakeryColors,
} = await import('../../dist/types/shared/rooms.js');
const { buildWorld } = await import('../../dist/types/client/world.js');
const { SEAT_CLEARANCE } = await import('../../dist/types/client/voxel.js');

let checks = 0;
const ok = (cond, msg) => {
  checks += 1;
  assert.ok(cond, msg);
};

/** The same test game.ts walks the player against. */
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

/** Everywhere you can walk to from the spawn, on a 0.25-unit grid. */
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
  const [sx, sz] = at(start[0], start[1]);
  assert.ok(
    !blocked(colliders, sx, sz, layout.bounds),
    `${layout.id}: the spawn point is inside something`
  );

  const queue = [start];
  seen[idx(start[0], start[1])] = 1;
  while (queue.length) {
    const [i, j] = queue.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      if (seen[idx(ni, nj)]) continue;
      const [x, z] = at(ni, nj);
      if (blocked(colliders, x, z, layout.bounds)) continue;
      seen[idx(ni, nj)] = 1;
      queue.push([ni, nj]);
    }
  }

  return (x, z) => {
    // A standing spot lands between grid points, so accept any walkable
    // neighbour of it: the player is a circle, not a pixel.
    const i0 = Math.floor((x + layout.bounds.x) / step);
    const j0 = Math.floor((z + layout.bounds.z) / step);
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const i = i0 + di;
      const j = j0 + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      if (seen[idx(i, j)]) return true;
    }
    return false;
  };
}

function checkRoom(themeId, expectedSeats) {
  const theme = THEME_BY_ID[themeId];
  assert.ok(theme, `no theme ${themeId}`);
  const layout = LAYOUTS[theme.layout];
  const room = buildWorld(theme);

  ok(
    room.seats.length === expectedSeats,
    `${themeId}: ${room.seats.length} seats built, expected ${expectedSeats}`
  );
  const ids = new Set(room.seats.map((s) => s.id));
  ok(ids.size === room.seats.length, `${themeId}: duplicate seat id`);
  for (const seat of layout.seats) {
    ok(ids.has(seat.id), `${themeId}: seat ${seat.id} was never built`);
  }

  const canReach = reachable(room.colliders, layout);

  for (const seat of room.seats) {
    const where = `${themeId}/${seat.id}`;
    ok(
      Math.abs(seat.standX) <= layout.bounds.x && Math.abs(seat.standZ) <= layout.bounds.z,
      `${where}: standing spot is outside the room`
    );
    ok(
      !blocked(room.colliders, seat.standX, seat.standZ, layout.bounds),
      `${where}: standing spot is inside a collider`
    );
    // Shunted to the fallback means no clear spot was found near the chair.
    ok(
      Math.hypot(seat.standX - layout.fallback.x, seat.standZ - layout.fallback.z) > 0.01,
      `${where}: no standing spot could be placed, fell back to open ground`
    );
    ok(
      Math.hypot(seat.standX - seat.x, seat.standZ - seat.z) < 3.2,
      `${where}: standing spot is too far from the seat to be its approach`
    );
    ok(canReach(seat.standX, seat.standZ), `${where}: cannot be walked to from the spawn`);
    ok(seat.seatY > 0.1 && seat.seatY < 1.2, `${where}: seat height ${seat.seatY} is wrong`);
  }

  return room;
}

/* --------------------------- the library ---------------------------- */

checkRoom('library', 23);

/* ----------------------------- the park ----------------------------- */

const park = checkRoom('park-golden', 24);

// Water: the pond is enclosed, so the middle of it must not be walkable.
ok(
  blocked(park.colliders, 9, -8.4, LAYOUTS.park.bounds),
  'park: the pond is walkable, so avatars can stand in the water'
);
// ...and the deck in front of it is.
ok(
  !blocked(park.colliders, 9, -3.9, LAYOUTS.park.bounds),
  'park: the pond deck approach is blocked'
);

// The cross paths are the route between zones, so they stay clear.
for (let d = -12; d <= 12; d += 0.5) {
  const offRing = Math.abs(d) > 4.4;
  if (!offRing) continue;
  ok(!blocked(park.colliders, 0, d, LAYOUTS.park.bounds), `park: north-south path blocked at z=${d}`);
  ok(!blocked(park.colliders, d, 0, LAYOUTS.park.bounds), `park: east-west path blocked at x=${d}`);
}

// The oak is solid and the ring around it is not.
ok(blocked(park.colliders, 0, 0, LAYOUTS.park.bounds), 'park: you can walk through the oak');
// The benches reach to 2.75 from the trunk and the paved ring to 4.1, so the
// walking ring the bible asks for is the band between them.
for (let i = 0; i < 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  const x = Math.cos(a) * 3.6;
  const z = Math.sin(a) * 3.6;
  ok(
    !blocked(park.colliders, x, z, LAYOUTS.park.bounds),
    `park: the walking ring round the oak is blocked at ${a.toFixed(2)} rad`
  );
}

// You cannot leave through the fence, but you can through the gate.
ok(blocked(park.colliders, 0, 13.4, LAYOUTS.park.bounds), 'park: the south fence line is open');
ok(blocked(park.colliders, -8, 13.4, LAYOUTS.park.bounds), 'park: the south fence is missing');
ok(blocked(park.colliders, 16.2, 0, LAYOUTS.park.bounds), 'park: the east boundary is missing');

/* --------------------- the four times of day ------------------------ */

const times = THEMES.filter((t) => t.layout === 'park');
ok(times.length === 4, `expected four park rooms, found ${times.length}`);
ok(
  new Set(times.map((t) => t.light.time)).size === 4,
  'the four park rooms do not cover four different times of day'
);
for (const t of times) {
  const room = buildWorld(t);
  ok(room.seats.length === 24, `${t.id}: ${room.seats.length} seats`);
  // Every lantern is there as emissive geometry whatever the hour.
  ok(room.lampShades.length > 20, `${t.id}: only ${room.lampShades.length} lanterns built`);
  // A forward renderer pays for every real light in every shader, so the
  // count is capped and the day presets carry none at all.
  ok(
    room.lights.length <= 10,
    `${t.id}: ${room.lights.length} real lights, which is more than a phone should compile`
  );
  if (t.light.lantern === 0) {
    ok(room.lights.length === 0, `${t.id}: the lamps are off at this hour but still lit`);
  } else {
    ok(room.lights.length >= 6, `${t.id}: only ${room.lights.length} lanterns are lit after dark`);
  }
}

// Night must be darker than noon, or the presets are not doing anything.
const night = THEME_BY_ID['park-night'];
const noon = THEME_BY_ID['park-afternoon'];
ok(night.light.key < noon.light.key * 0.5, 'night is not darker than afternoon');
ok(night.light.lantern > noon.light.lantern, 'the lanterns do not come on at night');

/* --------------------------- the bakery ----------------------------- */

const bakery = checkRoom('bakery-afternoon', 18);
const BB = LAYOUTS.bakery.bounds;

// The spec's circulation rules, as arithmetic, on the re-spaced plan.
//
// Two of them are load-bearing: the aisle across the room in front of the
// counter has to stay open end to end, and so does the route up the east
// side to the window bar. Those two are the whole plan — everything else in
// the room hangs off them — and a counter ten centimetres longer would
// close one without looking any different in a screenshot. There is less
// slack in all of them than there was: that is the point of the room being
// smaller, and it is why they are checked at a finer step than before.
for (let x = -9; x <= 9; x += 0.25) {
  ok(!blocked(bakery.colliders, x, -0.6, BB), `bakery: the counter aisle is blocked at x=${x}`);
}
for (let z = -4.3; z <= -0.6; z += 0.25) {
  ok(!blocked(bakery.colliders, 8.9, z, BB), `bakery: the route to the window bar is blocked at z=${z}`);
}
// The nook is approached from the south, because its screen is a wall.
for (let x = 5.5; x <= 9.2; x += 0.25) {
  ok(!blocked(bakery.colliders, x, 3.75, BB), `bakery: the nook approach is blocked at x=${x}`);
}
// The way in: out of the door onto the back floor, and along it. You go
// round the long table from there rather than through it.
for (let z = 4.4; z <= 6.6; z += 0.25) {
  ok(!blocked(bakery.colliders, -0.575, z, BB), `bakery: the way in from the door is blocked at z=${z}`);
}
for (let x = -4; x <= 7.5; x += 0.25) {
  ok(!blocked(bakery.colliders, x, 5.0, BB), `bakery: the back of the room is blocked at x=${x}`);
}
// The strip behind the window chairs, which is the only way to two of the
// eighteen seats: a metre of floor between the west wall and the two-tops.
for (let z = -0.8; z <= 3.4; z += 0.25) {
  ok(!blocked(bakery.colliders, -9.15, z, BB), `bakery: the window chairs are cut off at z=${z}`);
}

// Every seat has its own chair under it. The seats live in the shared
// layout and the chairs are drawn from them, so the two can only drift
// apart if a zone moves and its seats do not — which is exactly what
// re-spacing the room could have done to any of the eighteen.
for (const seat of bakery.seats) {
  const near = bakery.colliders.some(
    (box) =>
      box.max.y > 0.35 &&
      Math.hypot(
        seat.x - Math.max(box.min.x, Math.min(box.max.x, seat.x)),
        seat.z - Math.max(box.min.z, Math.min(box.max.z, seat.z))
      ) < 0.3
  );
  ok(near, `bakery/${seat.id}: there is no chair under this seat`);
}

// The kitchen is staff only, and it is the geometry that says so rather
// than a sign: the pass counter and the screen seal it, so a player cannot
// walk through the prep table or round the back of the ovens.
const canWalk = reachable(bakery.colliders, LAYOUTS.bakery);
for (const [x, z] of [
  [-6.2, -3.4],
  [-8.4, -5.5],
  [-5.5, -6.8],
  [0.85, -5.0],
  [3.4, -6.0],
]) {
  ok(!canWalk(x, z), `bakery: the public can walk into the serving side at ${x}, ${z}`);
}
// ...and the counter itself is solid, or the seal means nothing.
ok(blocked(bakery.colliders, 0.85, -1.9, BB), 'bakery: you can walk through the display counter');
ok(blocked(bakery.colliders, 4.5, -5.1, BB), 'bakery: the staff screen is missing');

// The room is the size it is meant to be. Both halves of that matter: the
// walls came in, and the furniture did not shrink with them.
{
  let widest = 0;
  for (const c of bakery.colliders) widest = Math.max(widest, c.max.x - c.min.x);
  ok(BB.x * 2 < 20 && BB.z * 2 < 15, `bakery: the floor is ${BB.x * 2} x ${BB.z * 2}, not a bakery`);
  ok(widest > 6, 'bakery: the furniture shrank with the walls');
}

// All five hours, with the lamps on in every one: it is a shop, not a park,
// and the light over the counter does not go out at noon.
const hours = THEMES.filter((t) => t.layout === 'bakery');
ok(hours.length === 5, `expected five bakery rooms, found ${hours.length}`);
ok(
  new Set(hours.map((t) => t.light.sunColor)).size === 5,
  'the five bakery rooms are not five different lights'
);
for (const t of hours) {
  const room = buildWorld(t);
  ok(room.seats.length === 18, `${t.id}: ${room.seats.length} seats`);
  ok(room.lampShades.length >= 14, `${t.id}: only ${room.lampShades.length} lamps built`);
  ok(
    room.lights.length > 0 && room.lights.length <= 10,
    `${t.id}: ${room.lights.length} real lights, which is not a number a phone should compile`
  );
}

/* --------------------------- rain, and lamps -------------------------- */

// The rainy hour is the only room in the game with something that moves on
// its own, so it is the only one with a `tick`. The other four must not have
// one: a frame-loop hook that exists and does nothing is a cost every room
// pays for one room's weather.
{
  const wet = buildWorld(THEME_BY_ID['bakery-rain']);
  ok(typeof wet.tick === 'function', 'the rainy bakery has no rain to animate');
  for (const id of ['bakery-morning', 'bakery-afternoon', 'bakery-evening', 'bakery-night']) {
    ok(buildWorld(THEME_BY_ID[id]).tick === undefined, `${id}: has a tick and no rain`);
  }

  // Every sheet of rain has to actually move, and keep moving: the offsets
  // are wrapped, so a long session cannot walk them off into numbers too
  // big to hold a fraction in.
  const sheets = [];
  wet.group.traverse((obj) => {
    const map = obj.material && obj.material.map;
    if (map && map.offset) sheets.push(map);
  });
  ok(sheets.length >= 8, `only ${sheets.length} mapped surfaces in the rain`);
  const before = sheets.map((m) => m.offset.y);
  wet.tick(1, 0.1);
  const moved = sheets.filter((m, i) => m.offset.y !== before[i]).length;
  ok(moved >= 8, `only ${moved} sheets of rain moved`);
  for (let i = 0; i < 600; i++) wet.tick(i * 0.1, 0.1);
  for (const m of sheets) {
    ok(
      Math.abs(m.offset.y) <= 1 && Math.abs(m.offset.x) <= 1,
      `a rain offset ran away to ${m.offset.y}`
    );
  }
}

// A lamp is a light, and a light's colour multiplies its intensity — so a
// colour picked by looking at surfaces can hand the room a lamp that is
// nearly black and call it a colour. Whatever the palette says, every light
// in the bakery stays bright enough to light something.
for (const id of ['bakery-morning', 'bakery-rain', 'bakery-night']) {
  const room = buildWorld(THEME_BY_ID[id]);
  for (const light of room.lights) {
    const hsl = { h: 0, s: 0, l: 0 };
    light.color.getHSL(hsl);
    ok(hsl.l >= 0.67, `${id}: a lamp's colour is only ${hsl.l.toFixed(2)} bright`);
    ok(light.intensity > 0, `${id}: a lamp with no intensity`);
  }
}

/* ------------------------ recolouring the bakery ---------------------- */

// The colour panel is not a debug toggle: it writes into the live palette and
// the room is rebuilt from it, which is only true if every colour the bakery
// draws with comes from that palette. So a change has to reach a material —
// and it has to reach nothing else. A palette that moved a collider would be
// a palette that could wall somebody in.
{
  setBakeryColors({ oak: '#123456', notAColour: '#000000', vanilla: 'mauve' });
  ok(BAKERY_PALETTE.oak === 0x123456, 'a colour set by hex did not land');
  ok(BAKERY_PALETTE.vanilla === BAKERY_DEFAULTS.vanilla, 'a nonsense value overwrote a colour');
  ok(bakeryColorsChanged().length === 1, 'the changed list is wrong');
  ok(/oak: 0x123456/.test(bakeryColorsSource()), 'the palette it prints is missing the change');

  const painted = buildWorld(THEME_BY_ID['bakery-afternoon']);
  ok(painted.seats.length === 18, 'a recoloured bakery lost its seats');
  ok(
    painted.colliders.length === bakery.colliders.length,
    'recolouring the room changed what you can walk into'
  );
  let found = false;
  painted.group.traverse((obj) => {
    const mat = obj.material;
    if (mat && mat.color && typeof mat.color.getHex === 'function' && mat.color.getHex() === 0x123456) {
      found = true;
    }
  });
  ok(found, 'the new colour never reached a material');

  resetBakeryColors();
  ok(bakeryColorsChanged().length === 0, 'reset did not put the colours back');
  ok(BAKERY_PALETTE.oak === BAKERY_DEFAULTS.oak, 'reset left a colour behind');
}

/* ------------------ the residents stand somewhere real ---------------- */

// Living inside the scenery is the bug this guards against: a barista built
// into the kiosk and an owl standing in a lamp post, both of which read as an
// NPC flickering in and out of a wall.
//
// This tests against the geometry people actually see, not the colliders.
// A receptionist standing behind her desk and a barista in the gap behind a
// counter are both inside a collider on purpose — the collider is there to
// keep *players* out of the serving side. What is wrong is being inside a
// solid.
const THREE = await import('three');
const { buildResidents } = await import('../../dist/types/client/residents.js');

/** Every drawn box in the room, as a world-space AABB at body height. */
function solidsOf(group) {
  group.updateMatrixWorld(true);
  const boxes = [];
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = obj.material;
    // Markers and motes are not solid, and nor is the sky.
    if (mat && mat.isMeshBasicMaterial) return;
    const box = new THREE.Box3().setFromObject(obj);
    // Anything knee-high or lower is walked over, not into.
    if (box.max.y < 0.5) return;
    // The sky dome and the ground are not obstacles.
    if (box.max.x - box.min.x > 20) return;
    boxes.push(box);
  });
  return boxes;
}

/**
 * Is somebody standing here buried in the scenery?
 *
 * Two different mistakes, so two rules. Being *inside* a solid is the kiosk
 * bug: the centre of the body is well within the box. Standing against the
 * back of a counter puts the centre on its face, which is what a barista is
 * supposed to do, so a boundary does not count. Overlapping a *thin* solid is
 * the lamp-post bug: a post is narrower than a body, so any overlap at all
 * means the NPC is wearing it.
 */
function insideSolid(boxes, x, z, stationary, feet = 0) {
  for (const box of boxes) {
    // Something whose top is at or below your feet is a step you are
    // standing on, not scenery you are buried in.
    if (box.max.y <= feet + 0.06) continue;
    if (box.min.y > feet + 0.75 || box.max.y < feet + 0.3) continue;
    const w = box.max.x - box.min.x;
    const d = box.max.z - box.min.z;
    // Someone walking past brushes a stool for half a second; someone whose
    // post is a lamp post stands in it all day. Only the second is a bug.
    const thin = stationary && w < 0.7 && d < 0.7;
    const r = thin ? 0.22 : 0;
    if (x + r < box.min.x || x - r > box.max.x) continue;
    if (z + r < box.min.z || z - r > box.max.z) continue;
    if (thin) return box;
    const depth = Math.min(x - box.min.x, box.max.x - x, z - box.min.z, box.max.z - z);
    if (depth > 0.06) return box;
  }
  return null;
}

for (const id of ['library', 'park', 'bakery']) {
  const theme = THEMES.find((t) => t.layout === id);
  const built = buildWorld(theme);
  const solids = solidsOf(built.group);
  const people = buildResidents(new THREE.Scene(), id);
  ok(people.all.length > 0, `${id}: nobody lives here`);
  for (const r of people.all) {
    // Ducks swim where nothing is built, which is the whole point.
    if (r.kind === 'swim') continue;
    const spots = r.path ?? [[r.home.x, r.home.z]];
    for (let i = 0; i < spots.length; i++) {
      const a = spots[i];
      const b = spots[(i + 1) % spots.length];
      // Walk the leg, not just the corners: the corners were always clear.
      const steps = r.path ? 24 : 0;
      for (let k = 0; k <= steps; k++) {
        const t = steps ? k / steps : 0;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        const hit = insideSolid(solids, x, z, !r.path, r.home.y);
        ok(
          !hit,
          `${id}/${r.id}: inside the scenery at ${x.toFixed(1)}, ${z.toFixed(1)}` +
            (hit ? ` (a solid spanning ${hit.min.x.toFixed(1)},${hit.min.z.toFixed(1)} to ${hit.max.x.toFixed(1)},${hit.max.z.toFixed(1)})` : '')
        );
      }
    }
  }
}

/* -------------------- seats are the players' alone ------------------- */

const { npcsFor } = await import('../../dist/types/server/core/npc.js').catch(() => ({
  npcsFor: null,
}));
if (npcsFor) {
  for (const id of ['library', 'park', 'bakery']) {
    for (const npc of npcsFor(id)) {
      ok(
        LAYOUTS[id].seatById[npc.seatId],
        `${id}: ambient buddy sits in ${npc.seatId}, which is not a seat in this room`
      );
    }
  }
}

/* ------------------- the plan in the corner fits ------------------- */

// The map is arithmetic too: every wall, seat and label is projected into a
// 164 by 148 box, and anything landing outside it is a landmark the player
// cannot see. Drawn against a recording 2d context, so no renderer is needed.
{
  const { buildMinimap } = await import('../../dist/types/client/minimap.js');
  const W = 164;
  const H = 148;

  const recorder = () => {
    const ops = [];
    const ctx = new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === 'measureText') return () => ({ width: 8 });
          return (...args) => ops.push([String(prop), ...args]);
        },
        set: () => true,
      }
    );
    return { ctx, ops };
  };

  const realCreate = globalThis.document.createElement;
  globalThis.window = { devicePixelRatio: 1 };

  for (const id of ['library', 'park', 'bakery']) {
    const layout = LAYOUTS[id];
    const built = buildWorld(THEMES.find((t) => t.layout === id));
    const still = recorder();
    const front = recorder();
    // The offscreen layer the map blits every frame is the second canvas it
    // asks for; the first is the one it is handed.
    globalThis.document.createElement = () => ({
      width: 0,
      height: 0,
      getContext: () => still.ctx,
    });
    const canvas = {
      clientWidth: W,
      clientHeight: H,
      width: 0,
      height: 0,
      style: {},
      getContext: () => front.ctx,
    };
    const map = buildMinimap(canvas);
    map.setRoom(built, layout, layout.places);
    map.draw(layout.spawn.x, layout.spawn.z, layout.spawn.yaw);
    globalThis.document.createElement = realCreate;

    const inside = (x, y) => x >= -1 && y >= -1 && x <= W + 1 && y <= H + 1;
    let rects = 0;
    for (const [op, ...a] of still.ops) {
      if (op === 'fillRect' || op === 'strokeRect') {
        rects += 1;
        ok(
          inside(a[0], a[1]) && inside(a[0] + a[2], a[1] + a[3]),
          `${id}: the map draws a block at ${a[0]?.toFixed(1)}, ${a[1]?.toFixed(1)}, off the map`
        );
      }
      if (op === 'fillText') {
        ok(inside(a[1], a[2]), `${id}: the map's "${a[0]}" label is off the map`);
      }
    }
    ok(rects > layout.seats.length, `${id}: the map drew almost nothing`);

    const points = front.ops.filter(([op]) => op === 'moveTo' || op === 'lineTo');
    ok(points.length === 3, `${id}: the you-are-here arrow is not a triangle`);
    for (const [, x, y] of points) {
      ok(inside(x, y), `${id}: the arrow starts outside the map at the spawn`);
    }
  }
}

console.log(`rooms ok: ${checks} checks across all three rooms`);
void fileURLToPath;
