/**
 * Room acceptance test.
 *
 * Run with: node src/client/rooms.test.mjs (after `npm run type-check`,
 * which is what emits the JS this imports).
 *
 * The design bible's checklist asks for walkable approaches, no blocked
 * paths, no water entry and no seat you cannot get out of. None of that is
 * visible in a screenshot and all of it is arithmetic, so it is checked here:
 * every room is built for real, and then every seat is flood-filled back to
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
    assert.equal(tag, 'canvas', 'the rooms only ever make canvases');
    return { width: 0, height: 0, getContext: () => ctx2d };
  },
};
globalThis.self = globalThis;

const {
  LAYOUTS,
  THEMES,
  THEME_BY_ID,
  TRAIN_SCALE,
  GREENHOUSE_SCALE,
  LODGE_SCALE,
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

/* --------------------------- the train ------------------------------ */

const train = checkRoom('train', 12);
const TB = LAYOUTS.train.bounds;

// The aisle is the whole of the carriage's walkable floor, and page 03 asks
// for a continuous metre of it. If a table, a seat base or the trolley has
// crept into it, the room is a corridor with furniture in the way.
// The spec's metres are multiplied through by TRAIN_SCALE, so the checks
// below are written in the plan's own numbers and scaled the same way.
const TS = (n) => n * TRAIN_SCALE;
for (let x = TS(-7.2); x <= TS(7.2); x += TS(0.3)) {
  ok(!blocked(train.colliders, x, 0, TB), `train: the aisle is blocked at x=${x.toFixed(1)}`);
}

// Both vestibule doorways are 1.0 m and must stay walkable: they are the way
// in and the way to the service end.
for (const x of [TS(-8), TS(8)]) {
  ok(!blocked(train.colliders, x, 0, TB), `train: the vestibule doorway at x=${x} is blocked`);
}

// Twelve seats, tagged the way the spec's seat labels are, and every one of
// them with something underneath it to sit on.
ok(
  train.seats.map((s) => s.id).join(',') === 'A1,A2,B1,B2,C1,C2,D1,D2,E1,E2,F1,F2',
  `train: the seat tags are ${train.seats.map((s) => s.id).join(',')}`
);
for (const seat of train.seats) {
  const near = train.colliders.some(
    (c) =>
      seat.x > c.min.x - TS(0.4) &&
      seat.x < c.max.x + TS(0.4) &&
      seat.z > c.min.z - TS(0.4) &&
      seat.z < c.max.z + TS(0.4) &&
      c.max.y > TS(0.3)
  );
  ok(near, `train/${seat.id}: there is no seat under this anchor`);
}

// You have to be able to reach every seat from the aisle without walking
// through the furniture. The approach is sideways here, not from behind.
for (const seat of train.seats) {
  ok(
    Math.abs(seat.standZ) <= TB.z + 0.01 && Math.abs(seat.standX) <= TB.x + 0.01,
    `train/${seat.id}: you stand at ${seat.standX.toFixed(2)}, ${seat.standZ.toFixed(2)}, off the aisle`
  );
}

// The carriage is a carriage: twenty metres of it, and barely three across.
ok(
  TB.x * 2 > TS(15) && TB.z * 2 < TS(1.5),
  `train: the floor is ${TB.x * 2} x ${TB.z * 2}, not a carriage`
);

// The camera is kept inside the shell here, unlike every other room. A box
// that reaches past the walls is how it ended up out over the sea.
const TC = LAYOUTS.train.camBounds;
ok(LAYOUTS.train.camInside === true, 'train: the camera is not held inside the carriage');
ok(TC.x < TS(10) && TC.z < TS(1.6), `train: the camera box reaches past the shell at ${TC.x}, ${TC.z}`);
ok(TC.maxY < TS(2.6), `train: the camera box reaches through the roof at ${TC.maxY}`);
// And the other rooms keep the old advisory box: holding the camera inside
// one would pin it to the back of a player standing on the boundary.
for (const id of ['library', 'park']) {
  ok(!LAYOUTS[id].camInside, `${id}: the camera is now trapped in the room`);
}

// Seats and the table have to stay a pair: a buddy dropped on the cushion
// should have the table top somewhere near its chest, not its chin.
for (const seat of train.seats) {
  ok(
    Math.abs(seat.seatY - TS(0.47)) < 0.01,
    `train/${seat.id}: the cushion is at ${seat.seatY}, not the scaled 0.47`
  );
}

/* ----------------------- the coast keeps moving ----------------------- */

// The signature effect of the room, and the one page 16 tests for by
// running it for half an hour: the landscape never stops, and the offsets
// are wrapped so a long session cannot walk them off into numbers too big
// to hold a fraction in.
{
  ok(typeof train.tick === 'function', 'the train has no moving coast to animate');
  const sheets = [];
  train.group.traverse((obj) => {
    const map = obj.material && obj.material.map;
    if (map && map.offset) sheets.push(map);
  });
  ok(sheets.length >= 8, `only ${sheets.length} mapped surfaces outside and on the glass`);
  const before = sheets.map((m) => [m.offset.x, m.offset.y]);
  train.tick(1, 0.1);
  const moved = sheets.filter(
    (m, i) => m.offset.x !== before[i][0] || m.offset.y !== before[i][1]
  ).length;
  ok(moved >= 8, `only ${moved} surfaces moved`);
  for (let i = 0; i < 600; i++) train.tick(i * 0.1, 0.1);
  for (const m of sheets) {
    ok(
      Math.abs(m.offset.y) <= 1 && Math.abs(m.offset.x) <= 1,
      `an offset ran away to ${m.offset.x}, ${m.offset.y}`
    );
  }
}

// A lamp is a light, and a light's colour multiplies its intensity — so a
// colour picked by looking at surfaces can hand the room a lamp that is
// nearly black and call it a colour. Every light in the carriage stays
// bright enough to light something, and there are few enough of them that a
// phone can compile the shader.
{
  for (const light of train.lights) {
    const hsl = { h: 0, s: 0, l: 0 };
    light.color.getHSL(hsl);
    ok(hsl.l >= 0.67, `train: a lamp's colour is only ${hsl.l.toFixed(2)} bright`);
    ok(light.intensity > 0, 'train: a lamp with no intensity');
  }
  ok(
    train.lights.length > 0 && train.lights.length <= 16,
    `train: ${train.lights.length} real lights, which is not a number a phone should compile`
  );
}

// One room, not four. The spec's default atmosphere is the only one built.
{
  const carriages = THEMES.filter((t) => t.layout === 'train');
  ok(carriages.length === 1, `expected one carriage, found ${carriages.length}`);
  ok(carriages[0].outside === 'rain', 'the carriage is not on the rainy coast');
}

/* -------------------------- the greenhouse --------------------------- */

const greenhouse = checkRoom('greenhouse', 16);
const GB = LAYOUTS.greenhouse.bounds;
/** The spec's metres, scaled the way the room is built. */
const GS = (n) => n * GREENHOUSE_SCALE;

// Page 03 fixes the counts zone by zone: window desks 4, shared table 6,
// quiet benches 4, flower nook 2, and nothing else is a seat.
ok(
  greenhouse.seats.map((s) => s.id).join(',') ===
    'W01,W02,W03,W04,S01,S02,S03,S04,S05,S06,Q01,Q02,Q03,Q04,N01,N02',
  `greenhouse: the seat tags are ${greenhouse.seats.map((s) => s.id).join(',')}`
);

// The conservatory is the plan's 16 x 12 m, scaled.
ok(
  Math.abs(GB.x * 2 - GS(16) + 1.4) < 1.0 && Math.abs(GB.z * 2 - GS(12) + 1.4) < 1.0,
  `greenhouse: the floor is ${(GB.x * 2).toFixed(1)} x ${(GB.z * 2).toFixed(1)}, not a 16 x 12 room`
);

// ARCH-06: you cannot stand in the water, and page 03's 0.8 m clearance
// around it is real on every approach.
ok(blocked(greenhouse.colliders, 0, 0, GB), 'greenhouse: the fountain is walkable');
for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
  const r = GS(1.05 + 0.8) + 0.5;
  ok(
    !blocked(greenhouse.colliders, dx * r, dz * r, GB),
    `greenhouse: the clearance around the water is blocked at ${dx},${dz}`
  );
}

// Page 03's circulation: up the west aisle from the door, around the
// fountain either side, and across the room south of it. These are the
// 1.2 m paths, and furniture creeping into one is the bug.
for (let z = GS(-3); z <= GS(4.4); z += GS(0.4)) {
  ok(
    !blocked(greenhouse.colliders, GS(-5.7), z, GB),
    `greenhouse: the west aisle is blocked at z=${z.toFixed(1)}`
  );
}
for (let x = GS(-5.0); x <= GS(6.4); x += GS(0.4)) {
  ok(
    !blocked(greenhouse.colliders, x, GS(3.0), GB),
    `greenhouse: the south cross path is blocked at x=${x.toFixed(1)}`
  );
}
// Both ways round the water, which page 03 asks for by name.
for (const side of [-1, 1]) {
  for (let x = GS(-2.6); x <= GS(2.6); x += GS(0.4)) {
    ok(
      !blocked(greenhouse.colliders, x, side * GS(2.6), GB),
      `greenhouse: the route ${side < 0 ? 'north' : 'south'} of the fountain is blocked at x=${x.toFixed(1)}`
    );
  }
}

// Seat heights come off page 05's furniture, not off a guess: a buddy
// dropped on one of these should have the desk at its chest.
for (const seat of greenhouse.seats) {
  ok(
    seat.seatY > GS(0.4) && seat.seatY < GS(0.48),
    `greenhouse/${seat.id}: the cushion is at ${seat.seatY}, which is not a chair in this room`
  );
}
// The quiet benches face the south glazing, backs to the room, which is
// what gives them page 03's independent approach.
for (const id of ['Q01', 'Q02', 'Q03', 'Q04']) {
  ok(
    Math.abs(LAYOUTS.greenhouse.seatById[id].ry) < 1e-6,
    `greenhouse/${id}: a quiet bench is not facing the glass`
  );
}

/* ------------- the conservatory never stops moving ------------------- */

// Page 11's continuous motion contract, and page 16's loop-endurance
// check: rain, fountain and leaves run from entry to exit, and no offset
// walks off into a number too coarse to hold a fraction.
{
  ok(typeof greenhouse.tick === 'function', 'the greenhouse has nothing to animate');
  const sheets = [];
  greenhouse.group.traverse((obj) => {
    const map = obj.material && obj.material.map;
    if (map && map.offset) sheets.push(map);
  });
  ok(sheets.length >= 12, `only ${sheets.length} mapped surfaces of weather and water`);
  const before = sheets.map((m) => [m.offset.x, m.offset.y]);
  greenhouse.tick(1, 0.1);
  const moved = sheets.filter(
    (m, i) => m.offset.x !== before[i][0] || m.offset.y !== before[i][1]
  ).length;
  ok(moved >= 10, `only ${moved} weather surfaces moved`);
  // Half an hour at ten frames a second.
  for (let i = 0; i < 1800; i++) greenhouse.tick(i * 0.1, 0.1);
  for (const m of sheets) {
    ok(
      Math.abs(m.offset.y) <= 1 && Math.abs(m.offset.x) <= 1,
      `greenhouse: an offset ran away to ${m.offset.x}, ${m.offset.y}`
    );
  }
}

/* --------------------- the two atmospheres --------------------------- */

/**
 * Page 13: "Never combine clear blue sky with heavy roof rain." The two
 * states are one switch, so this checks they actually swap together and
 * that neither leaves anything of the other on screen.
 */
{
  const { setGreenhouseWeather, greenhouseWeather } = await import(
    '../../dist/types/client/greenhouse.js'
  );
  ok(greenhouseWeather(greenhouse) === 'rain', 'the greenhouse does not open on the spec default');

  /** Everything hidden, and everything shown, right now. */
  const census = () => {
    let shown = 0;
    let hidden = 0;
    greenhouse.group.traverse((o) => {
      if (o.visible) shown += 1;
      else hidden += 1;
    });
    return { shown, hidden };
  };
  const wet = census();
  setGreenhouseWeather(greenhouse, 'clear');
  ok(greenhouseWeather(greenhouse) === 'clear', 'the greenhouse would not switch to clear');
  const dry = census();
  ok(
    dry.hidden > 0 && wet.hidden > 0,
    'one of the two atmospheres hides nothing, so they are not actually different'
  );
  ok(
    dry.shown !== wet.shown,
    'the clear morning and the spring rain draw exactly the same objects'
  );
  // A05: the vents are shut in rain and open in clear, and page 11 gives
  // them two seconds to get there rather than a snap.
  const ventAngle = () => {
    let most = 0;
    greenhouse.group.traverse((o) => {
      most = Math.max(most, Math.abs(o.rotation.x), Math.abs(o.rotation.z));
    });
    return most;
  };
  for (let i = 0; i < 40; i++) greenhouse.tick(i * 0.05, 0.05);
  const open = ventAngle();
  setGreenhouseWeather(greenhouse, 'rain');
  for (let i = 0; i < 60; i++) greenhouse.tick(i * 0.05, 0.05);
  ok(open > 0.2, `greenhouse: the vents only reached ${open.toFixed(2)} rad in clear mode`);
  ok(greenhouseWeather(greenhouse) === 'rain', 'the greenhouse would not switch back to rain');
}

// Page 13's lamps: cream, few, and bright enough to light something. A
// light's colour multiplies its intensity, so a lamp coloured by reading
// a surface token off the palette is a lamp that is nearly black.
{
  for (const light of greenhouse.lights) {
    const hsl = { h: 0, s: 0, l: 0 };
    light.color.getHSL(hsl);
    ok(hsl.l >= 0.67, `greenhouse: a lamp's colour is only ${hsl.l.toFixed(2)} bright`);
    ok(light.intensity > 0, 'greenhouse: a lamp with no intensity');
  }
  ok(
    greenhouse.lights.length > 0 && greenhouse.lights.length <= 10,
    `greenhouse: ${greenhouse.lights.length} real lights, which is more than a phone should compile`
  );
}

// One room, two atmospheres — not two rooms. Page 01 makes spring rain
// the default and the clear morning something you select.
{
  const houses = THEMES.filter((t) => t.layout === 'greenhouse');
  ok(houses.length === 1, `expected one conservatory, found ${houses.length}`);
  ok(houses[0].outside === 'rain', 'the conservatory does not open in spring rain');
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

// The train is not here yet: page 10 names six for the carriage and they
// arrive with the gameplay pass, so it has no cast to stand anywhere.
for (const id of ['library', 'park', 'greenhouse', 'lodge']) {
  const theme = THEMES.find((t) => t.layout === id);
  const built = buildWorld(theme);
  const solids = solidsOf(built.group);
  const people = buildResidents(new THREE.Scene(), id);
  ok(people.all.length > 0, `${id}: nobody lives here`);
  for (const r of people.all) {
    // Ducks swim where nothing is built, which is the whole point.
    if (r.kind === 'swim') continue;
    /*
     * Everywhere this one actually ends up, not just where they were put.
     *
     * A barista sways 0.45 either side of their anchor every few
     * seconds, so an anchor that clears a counter by 0.3 is an anchor
     * that puts their head inside it twice a minute. A keeper on an
     * errand walks a straight line to it and back, so the line counts
     * too. Both were untested, and both are how a resident ended up
     * standing in the cocoa station.
     */
    const spots = r.path ?? [[r.home.x, r.home.z]];
    const extra = [];
    if (!r.path && r.kind === 'barista') {
      extra.push([r.home.x - 0.45, r.home.z], [r.home.x + 0.45, r.home.z]);
    }
    if (r.errand) {
      const steps = 20;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        extra.push([
          r.home.x + (r.errand.at[0] - r.home.x) * t,
          r.home.z + (r.errand.at[1] - r.home.z) * t,
        ]);
      }
    }
    for (const [x, z] of extra) {
      const hit = insideSolid(solids, x, z, false, r.home.y);
      ok(
        !hit,
        `${id}/${r.id}: inside the scenery at ${x.toFixed(1)}, ${z.toFixed(1)}` +
          (hit ? ` (a solid spanning ${hit.min.x.toFixed(1)},${hit.min.z.toFixed(1)} to ${hit.max.x.toFixed(1)},${hit.max.z.toFixed(1)})` : '')
      );
    }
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
  for (const id of ['library', 'park', 'train', 'greenhouse']) {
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

  for (const id of ['library', 'park', 'train', 'greenhouse']) {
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

/* -------------------------- Snowfall Lodge --------------------------- */

/**
 * Page 16's acceptance checks, as arithmetic.
 *
 * Seat integrity ("exactly 20 usable anchors... walk from entry to each
 * seat without crossing furniture") is what checkRoom already does. What
 * is added here is the three distances page 03 and page 04 state and a
 * screenshot cannot show: the 0.9 m hearth buffer, the 1.2 m aisle, and
 * the mudroom's clear exit.
 */
const lodge = checkRoom('lodge', 20);
const LB = LAYOUTS.lodge.bounds;
/** The lodge is drawn in the spec's metres and scaled; so are these. */
const L = (n) => n * LODGE_SCALE;

// Page 03: "0.9 m hearth buffer" and ARCH-08's "no seats inside fire
// buffer". The buffer is the stone apron plus 0.9 m, across the width of
// the chimney, and nothing a player sits on may be inside it.
const BUFFER_Z = L(-6 + 0.07 + 0.55 * 2 + 0.9);
for (const seat of lodge.seats) {
  const nearChimney = Math.abs(seat.x - L(-5.5)) < L(1.2);
  ok(
    !(nearChimney && seat.z < BUFFER_Z),
    `lodge/${seat.id}: seat is inside the 0.9 m hearth buffer`
  );
}
// And the guard itself is solid, so nobody walks into the fire.
ok(
  blocked(lodge.colliders, L(-5.5), L(-5.4), LB),
  'lodge: the hearth guard is walkable, so avatars can stand in the fire'
);
// The floor just outside the buffer is not, because the lounge is there.
ok(
  !blocked(lodge.colliders, L(-5.5), BUFFER_Z + 0.2, LB),
  'lodge: the floor in front of the hearth buffer is blocked'
);

// Page 03: "Walk via x=5 to main table, then along x=11 to windows and
// quiet desks", on a grid whose origin is top-left — so world x -3 and
// +3 — and "keep 1.2 m aisle". Both runs stay clear over their length.
for (let z = -3.5; z <= 4.5; z += 0.5) {
  ok(
    !blocked(lodge.colliders, L(-3), L(z), LB),
    `lodge: the lounge-to-table walkway is blocked at z=${z}`
  );
}
for (let z = -1.5; z <= 3.5; z += 0.5) {
  ok(
    !blocked(lodge.colliders, L(3), L(z), LB),
    `lodge: the table-to-windows walkway is blocked at z=${z}`
  );
}
// A 1.2 m aisle is 0.6 m clear either side of its centre line, which is
// more than the player's own radius — so both edges are walkable too.
for (const dx of [-0.6, 0.6]) {
  ok(
    !blocked(lodge.colliders, L(-3 + dx), L(1), LB),
    `lodge: the lounge walkway is under 1.2 m wide at x=${-3 + dx}`
  );
}

// ARCH-06: "1.2 m clear exit". The run from the door into the lounge is
// the route every player takes on arrival, so it is walkable end to end.
for (let z = 3.6; z <= 5.4; z += 0.3) {
  ok(
    !blocked(lodge.colliders, L(-6.2), L(z), LB),
    `lodge: the mudroom exit is blocked at z=${z}`
  );
}

// The shell is closed: the snow is outside, and so is everything else.
// A point beyond the east wall must not be reachable from the spawn.
ok(
  blocked(lodge.colliders, L(8.2), 0, LB),
  'lodge: the east wall is not solid, so the player can walk out into the snow'
);
ok(
  blocked(lodge.colliders, 0, L(-6.2), LB),
  'lodge: the north wall is not solid'
);

// Page 16, preset consistency: the lodge is lit by its own numbers and
// not by another room's. If these ever match the library's, the theme is
// not being applied.
{
  const lit = THEME_BY_ID['lodge'].light;
  ok(lit.key < 0.5, `lodge: key light ${lit.key} is not the spec's 0.42 dusk`);
  ok(lit.ambient < 0.32, `lodge: ceiling ambient ${lit.ambient} is above the spec's 0.28`);
  ok(
    THEME_BY_ID['lodge'].outside === 'snow',
    'lodge: the exterior is not snow, so A01 will never run'
  );
}

/**
 * The camera has to be able to look into a glass room.
 *
 * game.ts fades the wall between the lens and the player by writing
 * material.opacity straight onto every `shell` member -- which also
 * forces them opaque the rest of the time. Glass cannot survive that, so
 * the greenhouse's panes, rain and beads travel in `glaze` instead and
 * are faded by the panel that encloses them.
 *
 * Two ways that breaks, both checked here: a pane slipping back into
 * `shell` (it goes solid, and the room becomes a green box), or a pane
 * matching no panel at all (the frame fades, the glass stays, and from
 * outside the wall looks like it never moved).
 */
{
  const glaze = greenhouse.glaze ?? [];
  ok(glaze.length > 0, 'greenhouse: no glazing is registered to fade with the walls');

  const shellSet = new Set(greenhouse.shell ?? []);
  for (const mesh of glaze) {
    ok(
      !shellSet.has(mesh),
      'greenhouse: a pane is in `shell` too, which forces glass opaque'
    );
    ok(
      mesh.material.transparent === true && mesh.material.depthWrite === false,
      'greenhouse: a pane is not transparent, so it will never fade'
    );
    // A backdrop sheet is fully opaque by design -- it is a painted
    // garden, not a window. Only the glazing proper has to be see-through.
    if (mesh.userData.glazeSide === undefined) {
      ok(
        mesh.material.opacity > 0 && mesh.material.opacity < 1,
        `greenhouse: a pane at opacity ${mesh.material.opacity} is not glass`
      );
    }
  }

  // The same grouping game.ts does, so a pane that matches nothing here
  // matches nothing there either.
  const layout = LAYOUTS.greenhouse;
  const ceiling = greenhouse.ceilingY ?? 2.2;
  greenhouse.group.updateMatrixWorld(true);
  const bySide = new Map();
  for (const mesh of greenhouse.shell ?? []) {
    if (!mesh.isMesh) continue;
    const box = new THREE.Box3().setFromObject(mesh);
    if (box.max.y < 0.4) continue;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const side =
      box.min.y > ceiling
        ? 'up'
        : Math.abs(cx) / layout.bounds.x > Math.abs(cz) / layout.bounds.z
          ? cx > 0 ? 'e' : 'w'
          : cz > 0 ? 's' : 'n';
    const seen = bySide.get(side);
    if (seen) seen.union(box);
    else bySide.set(side, box.clone());
  }
  ok(bySide.has('up'), 'greenhouse: the roof is not grouped as overhead structure');
  for (const side of ['n', 's', 'e', 'w']) {
    ok(bySide.has(side), `greenhouse: the ${side} wall is not a fadeable panel`);
  }

  const at = new THREE.Vector3();
  for (const mesh of glaze) {
    // The backdrop names its wall rather than standing inside one.
    if (mesh.userData.glazeSide !== undefined) continue;
    at.setFromMatrixPosition(mesh.matrixWorld);
    let matched = false;
    for (const box of bySide.values()) {
      if (box.containsPoint(at) || box.distanceToPoint(at) <= 0.35) {
        matched = true;
        break;
      }
    }
    ok(matched, `greenhouse: a pane at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)} belongs to no wall, so it will never fade`);
  }

  // The backdrop fades with the wall it stands behind.
  //
  // It is outside every panel box, so it cannot be matched by position;
  // it names its wall instead. Left solid it would hide the room from
  // the one camera angle the fade exists to serve -- outside, looking
  // in -- so each band and each sheet of outdoor rain has to carry a
  // side, and that side has to be a wall that exists.
  const sides = new Set(['n', 's', 'e', 'w']);
  let named = 0;
  for (const mesh of glaze) {
    const side = mesh.userData.glazeSide;
    if (side === undefined) continue;
    named += 1;
    ok(sides.has(side), `greenhouse: glazing names side "${side}", which is not a wall`);
    ok(
      mesh.material.transparent === true,
      'greenhouse: a backdrop sheet is opaque, so naming a wall will not fade it'
    );
    ok(
      mesh.renderOrder < 0,
      'greenhouse: a backdrop sheet has no renderOrder, so it can sort over the room'
    );
  }
  // Three bands and the outdoor rain, on four walls each.
  ok(named === 16, `greenhouse: ${named} backdrop sheets are tied to a wall, expected 16`);
}

/**
 * The flower shop is the second glazed room: three shop windows, a
 * glazed door, rain outside each pane and trails on the inside of it.
 *
 * The thing that actually has to hold is that every piece of its
 * weather and its exterior is tied to a wall, by name or by the panel
 * that encloses it. Anything that is not would stay solid when that
 * wall fades, and hide the room the fade just revealed.
 */
{
  const petal = buildWorld(THEMES.find((t) => t.layout === 'petal'));
  ok(Array.isArray(petal.glaze) && petal.glaze.length > 0, 'petal: no glaze list');
  ok(Array.isArray(petal.shell) && petal.shell.length > 0, 'petal: no shell list');
  for (const mesh of petal.glaze) {
    const side = mesh.userData.glazeSide;
    ok(
      side === undefined || ['n', 's', 'e', 'w', 'up'].includes(side),
      `petal: glaze named an impossible wall ${String(side)}`
    );
  }
  // Nothing transparent may sit in the shell: the camera writes opacity
  // straight onto a shell material, which would force every pane solid.
  for (const obj of petal.shell) {
    const mat = obj.material;
    ok(!mat || !mat.transparent, 'petal: a transparent mesh is in the shell');
  }
}

/**
 * The teahouse glazes too: shoji paper on two runs of screen, and the
 * east bay's glass. Translucent members have to fade with their wall
 * rather than stay hanging in the air once it has gone.
 */
{
  const built = buildWorld(THEMES.find((t) => t.layout === 'teahouse'));
  const glaze = built.glaze ?? [];
  ok(glaze.length > 0, 'teahouse: no glaze list, so its paper will not fade with its walls');
  const sides = new Set(['n', 's', 'e', 'w']);
  let named = 0;
  for (const mesh of glaze) {
    ok(
      mesh.material.transparent === true,
      'teahouse: an opaque mesh is in the glaze list, where fading it does nothing'
    );
    const side = mesh.userData.glazeSide;
    if (side === undefined) continue;
    named += 1;
    ok(sides.has(side), `teahouse: glazing names side "${side}", which is not a wall`);
  }
  ok(named > 0, 'teahouse: the east bay glass names no wall, so it will never fade');
}

/**
 * And no other room pays for any of it. `glaze` is opt-in; a room that
 * leaves it out must still leave it out, or its walls start fading
 * things that were never glass.
 */
for (const theme of THEMES) {
  // The conservatory, the observatory, the flower shop and the
  // teahouse all glaze. Every other room must still leave it out.
  if (
    theme.layout === 'greenhouse' ||
    theme.layout === 'observatory' ||
    theme.layout === 'petal' ||
    theme.layout === 'teahouse' ||
    theme.layout === 'parlour' ||
    theme.layout === 'paper' ||
    theme.layout === 'vinyl' ||
    theme.layout === 'willow'
  ) continue;
  const built = buildWorld(theme);
  ok(
    built.glaze === undefined,
    `${theme.layout}: has picked up a glaze list it never asked for`
  );
}

/**
 * The observatory's glazing, on the same terms as the conservatory's.
 *
 * Two kinds of thing are in its list: the acrylic panes, which sit in
 * their own wall's box and are matched by position, and the reef outside
 * the north panels, which is nowhere near a panel box and names its wall
 * instead. Both have to be transparent, or naming a wall will not fade
 * them, and the reef has to be tied to a wall that exists.
 */
{
  const obs = buildWorld(THEME_BY_ID['observatory']);
  ok(Array.isArray(obs.glaze) && obs.glaze.length > 0, 'observatory: no glazing at all');
  const sides = new Set(['n', 's', 'e', 'w']);
  let panes = 0;
  let named = 0;
  for (const mesh of obs.glaze) {
    ok(
      mesh.material.transparent === true,
      'observatory: a glazed piece is opaque, so fading its wall will not fade it'
    );
    const side = mesh.userData.glazeSide;
    if (side === undefined) {
      panes += 1;
      continue;
    }
    named += 1;
    ok(sides.has(side), `observatory: glazing names side "${side}", which is not a wall`);
  }
  // A01's three main panels and the two small east side panels.
  ok(panes === 5, `observatory: ${panes} acrylic panes, expected 5`);
  ok(named > 0, 'observatory: nothing outside is tied to a wall, so the reef will not fade');
}

/**
 * The parlour is the second glazed room, and it is glazed for the same
 * reason the conservatory is: a shop with a street window is meant to
 * be looked into from the sidewalk. Three windows, a glass door, the
 * display hood, the jars and the shelves travel in `glaze`; so does
 * everything outside -- the pavement, the kerb, the awning, the
 * planters -- because a solid sidewalk hides exactly what the faded
 * wall just revealed.
 *
 * The same two failures are checked: a pane slipping back into `shell`,
 * and a pane matching no panel at all.
 */
{
  const theme = THEMES.find((t) => t.layout === 'parlour');
  ok(theme !== undefined, 'parlour: no theme is set in it');
  const parlour = buildWorld(theme);
  const glaze = parlour.glaze ?? [];
  ok(glaze.length > 0, 'parlour: no glazing is registered to fade with the walls');

  const shellSet = new Set(parlour.shell ?? []);
  for (const mesh of glaze) {
    ok(!shellSet.has(mesh), 'parlour: a pane is in `shell` too, which forces glass opaque');
    ok(
      mesh.material.transparent === true,
      'parlour: a pane is not transparent, so it will never fade'
    );
  }

  const layout = LAYOUTS.parlour;
  const ceiling = parlour.ceilingY ?? 2.2;
  parlour.group.updateMatrixWorld(true);
  const bySide = new Map();
  for (const mesh of parlour.shell ?? []) {
    if (!mesh.isMesh) continue;
    const box = new THREE.Box3().setFromObject(mesh);
    if (box.max.y < 0.4) continue;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const side =
      box.min.y > ceiling
        ? 'up'
        : Math.abs(cx) / layout.bounds.x > Math.abs(cz) / layout.bounds.z
          ? cx > 0 ? 'e' : 'w'
          : cz > 0 ? 's' : 'n';
    const seen = bySide.get(side);
    if (seen) seen.union(box);
    else bySide.set(side, box.clone());
  }
  ok(bySide.has('up'), 'parlour: the ceiling is not grouped as overhead structure');
  for (const side of ['n', 's', 'e', 'w']) {
    ok(bySide.has(side), `parlour: the ${side} wall is not a fadeable panel`);
  }

  const at = new THREE.Vector3();
  let named = 0;
  const sides = new Set(['n', 's', 'e', 'w']);
  for (const mesh of glaze) {
    const side = mesh.userData.glazeSide;
    if (side !== undefined) {
      named += 1;
      ok(sides.has(side), `parlour: glazing names side "${side}", which is not a wall`);
      ok(
        mesh.renderOrder < 0,
        'parlour: a street piece has no renderOrder, so it can sort over the room'
      );
      continue;
    }
    // Glass proper: restrained alpha, and no depth write, or the panes
    // occlude the room they are meant to show.
    ok(
      mesh.material.opacity > 0 && mesh.material.opacity < 1,
      `parlour: a pane at opacity ${mesh.material.opacity} is not glass`
    );
    ok(mesh.material.depthWrite === false, 'parlour: a pane writes depth, so it hides the room');
    at.setFromMatrixPosition(mesh.matrixWorld);
    let matched = false;
    for (const box of bySide.values()) {
      if (box.containsPoint(at) || box.distanceToPoint(at) <= 0.35) {
        matched = true;
        break;
      }
    }
    ok(
      matched,
      `parlour: a pane at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)} belongs to no wall, so it will never fade`
    );
  }
  ok(named > 0, 'parlour: nothing outside is tied to a wall, so the street stays solid');
}

/**
 * The library opts in too: window glass, rain, firelight and the contact
 * shadows fade with their wall. Each must name a real side and be able to
 * go transparent, or the wall fades and leaves it hanging in the air.
 */
{
  const theme = THEMES.find((t) => t.layout === 'willow');
  ok(theme, 'willow: no theme uses the willow layout');
  const built = buildWorld(theme);
  ok(Array.isArray(built.glaze) && built.glaze.length > 0, 'willow: has no glaze list');
  const sides = new Set(['n', 's', 'e', 'w', 'up']);
  for (const mesh of built.glaze) {
    const side = mesh.userData.glazeSide;
    if (side === undefined) continue;
    ok(sides.has(side), `willow: glaze names side "${side}", which is not a wall`);
    ok(mesh.material.transparent === true, `willow: glaze on "${side}" is opaque and cannot fade`);
  }
}

/**
 * Furniture you cannot walk through.
 *
 * Every chair in the room had geometry and no collider, so the player,
 * the residents and the camera all passed straight through the seating.
 * A chair is solid: there has to be a collider over each one, tall
 * enough that `blocked()` counts it (it ignores anything under 0.35).
 */
{
  const solidAt = (x, z) =>
    greenhouse.colliders.some(
      (c) =>
        c.max.y >= 0.35 &&
        x >= c.min.x - 0.02 &&
        x <= c.max.x + 0.02 &&
        z >= c.min.z - 0.02 &&
        z <= c.max.z + 0.02
    );
  for (const seat of LAYOUTS.greenhouse.seats) {
    // The bench seats are one long collider already; the chairs are the
    // ones that were missing, and a seat marks exactly where one stands.
    ok(solidAt(seat.x, seat.z), `greenhouse/${seat.id}: nothing solid where the seat is`);
  }
  // And the camera agrees. cameraBlocked deliberately waves through
  // anything under 0.62 on both axes -- fence posts and saplings, which
  // would otherwise pull the lens in and let it out once a second. A
  // seat is not one of those, so every collider standing on a seat has
  // to be bigger than that margin on at least one axis.
  for (const seat of LAYOUTS.greenhouse.seats) {
    const under = greenhouse.colliders.filter(
      (c) =>
        c.max.y >= 0.35 &&
        seat.x >= c.min.x - 0.02 &&
        seat.x <= c.max.x + 0.02 &&
        seat.z >= c.min.z - 0.02 &&
        seat.z <= c.max.z + 0.02
    );
    ok(
      under.some((c) => c.max.x - c.min.x >= 0.62 || c.max.z - c.min.z >= 0.62),
      `greenhouse/${seat.id}: the camera ignores everything at this seat and will fly into it`
    );
  }
}

/**
 * The camera arm may come all the way in, and only here.
 *
 * Without this the floor is 45% of an arm the room knows nothing about,
 * which at a four-unit orbit leaves the lens 1.8 units out -- still
 * inside the desk it was trying to clear.
 */
{
  ok(
    LAYOUTS.greenhouse.camMinArm === 0.9,
    `greenhouse: camMinArm is ${LAYOUTS.greenhouse.camMinArm}, so the arm cannot clear its own furniture`
  );
  // The observatory is the other room that sets it, and for the same
  // reason: 12 x 9 m with furniture against every wall is tighter than
  // the conservatory, so the arm has to be allowed in closer still.
  ok(
    LAYOUTS.observatory.camMinArm === 0.85,
    `observatory: camMinArm is ${LAYOUTS.observatory.camMinArm}, so the arm cannot clear its own furniture`
  );
  // The flower shop asks for it for the same reason: eighteen seats,
  // three stem stands and a 2.4 m counter in a 16 x 12 m room leave the
  // lens very little clear air to retreat into.
  ok(
    LAYOUTS.petal.camMinArm === 0.9,
    `petal: camMinArm is ${LAYOUTS.petal.camMinArm}, so the arm cannot clear its own furniture`
  );
  // And the parlour, for the same reason: it is a glazed room the camera
  // is meant to look into from the street, so it is not camInside, and a
  // room with twenty seats in it needs the arm to come all the way in.
  ok(
    LAYOUTS.parlour.camMinArm === 0.9,
    `parlour: camMinArm is ${LAYOUTS.parlour.camMinArm}, so the arm cannot clear its own furniture`
  );
  // The paper corner lets the lens outside its walls rather than sealing
  // it in, and is full of furniture, so the arm must come all the way in.
  ok(
    LAYOUTS.paper.camMinArm === 0.9,
    `paper: camMinArm is ${LAYOUTS.paper.camMinArm}, so the arm cannot clear its own furniture`
  );
  // A custom room asks for one too: players stand furniture wherever they
  // like, so it has the greenhouse's problem by construction.
  ok(LAYOUTS.custom.camMinArm === 1.2, `custom: camMinArm is ${LAYOUTS.custom.camMinArm}`);
  for (const [id, layout] of Object.entries(LAYOUTS)) {
    if (id === 'greenhouse' || id === 'observatory' || id === 'petal' || id === 'parlour' || id === 'paper' || id === 'custom') continue;
    ok(
      layout.camMinArm === undefined,
      `${id}: has picked up a camMinArm it never asked for`
    );
  }
}

/**
 * The same two promises for the parlour: something solid under every one
 * of its twenty seats, and solid enough that the camera counts it.
 */
{
  const theme = THEMES.find((t) => t.layout === 'parlour');
  const parlour = buildWorld(theme);
  for (const seat of LAYOUTS.parlour.seats) {
    const under = parlour.colliders.filter(
      (c) =>
        c.max.y >= 0.35 &&
        seat.x >= c.min.x - 0.02 &&
        seat.x <= c.max.x + 0.02 &&
        seat.z >= c.min.z - 0.02 &&
        seat.z <= c.max.z + 0.02
    );
    ok(under.length > 0, `parlour/${seat.id}: nothing solid where the seat is`);
    ok(
      under.some((c) => c.max.x - c.min.x >= 0.62 || c.max.z - c.min.z >= 0.62),
      `parlour/${seat.id}: the camera ignores everything at this seat and will fly into it`
    );
  }
  // Twenty anchors and no more: page 18's first layout check.
  ok(
    LAYOUTS.parlour.seats.length === 20,
    `parlour: ${LAYOUTS.parlour.seats.length} seats, and the spec fixes 20`
  );
  ok(parlour.seats.length === 20, 'parlour: not every seat anchor was placed');
  // Page 03 asks for 1.2 m clear primary routes. The spawn is in the
  // middle of the room, so it is the one point that must be open.
  const spawn = LAYOUTS.parlour.spawn;
  const blockedAtSpawn = parlour.colliders.some(
    (c) =>
      c.max.y >= 0.35 &&
      spawn.x >= c.min.x - 0.6 &&
      spawn.x <= c.max.x + 0.6 &&
      spawn.z >= c.min.z - 0.6 &&
      spawn.z <= c.max.z + 0.6
  );
  ok(!blockedAtSpawn, 'parlour: the spawn is inside the furniture');
}

/**
 * A free-arm room has to be a room the camera can actually leave.
 *
 * `camFreeArm` stops furniture shortening the arm, which leaves the
 * camera box as the only thing holding the lens in. If that box were
 * inside the walls the lens could never get behind one, and a wall only
 * fades once the lens is behind it -- so the player would be left
 * staring at a solid wall from a camera jammed against it, which is the
 * exact bug the flag exists to remove. The box must clear the walls.
 */
for (const [id, layout] of Object.entries(LAYOUTS)) {
  if (layout.camFreeArm !== true) continue;
  ok(
    layout.camInside !== true,
    `${id}: is both camFreeArm and camInside, so nothing can ever shorten its arm`
  );
  ok(
    layout.camBounds.x > layout.bounds.x + 1 && layout.camBounds.z > layout.bounds.z + 1,
    `${id}: camFreeArm but the camera box stops at the walls, so no wall can ever fade`
  );
  ok(
    layout.camMinArm !== undefined,
    `${id}: camFreeArm with no camMinArm, so the arm falls back to 45% of an unknown length`
  );
}

/**
 * The record shop: eighteen seats, every standing spot reachable from the
 * middle-of-the-room spawn, and every collider below the lens so the
 * camera can never be folded up against a wall or a shelf.
 */
{
  const vinyl = checkRoom('vinyl', 18);
  for (const c of vinyl.colliders) {
    ok(c.max.y < 0.7, `vinyl: a collider reaches ${c.max.y.toFixed(2)}, high enough to block the camera`);
  }
  ok(Array.isArray(vinyl.shell) && vinyl.shell.length > 0, 'vinyl: no shell, so no wall will fade');
  for (const obj of vinyl.shell) {
    ok(!Array.isArray(obj.material), 'vinyl: a multi-material mesh in the shell breaks the fade clone');
    ok(!obj.material.transparent, 'vinyl: a transparent mesh is in the shell');
  }
  const sides = new Set(vinyl.glaze.map((g) => g.userData.glazeSide));
  for (const s of sides) ok(['n', 's', 'e', 'w', 'up'].includes(s), `vinyl: glaze names wall ${s}`);
}

/**
 * No resident stands inside the furniture.
 *
 * Checked as a box against a box, not as a point against a collider.
 * Clover was placed "behind the tea counter" at a point that cleared
 * every collider centre, in a 0.72 m gap -- and she is 1.16 m deep, so
 * she was inside the counter from every angle. A spawn that misses the
 * colliders is not the same as a body that fits.
 */
/*
 * Greenhouse only, deliberately. Every other room has staff who stand
 * behind a counter and overlap its box on purpose -- that is what being
 * behind a counter is. Clover was not that: the counter is 1.38 tall
 * with 0.72 m behind it, so she was buried in it rather than serving
 * over it. Widening this to the other rooms would need each of their
 * placements judged, which is not this change.
 */
{
  const theme = THEME_BY_ID['greenhouse'];
  const room = buildWorld(theme);
  const people = buildResidents(new THREE.Scene(), theme.layout);
  /*
   * Driven, not posed. A resident's rest position is not where they
   * spend their time: a barista paces 0.45 m along x, and the first
   * version of this check passed Clover standing still at the end of a
   * counter she walked into two seconds later. Two minutes of real
   * updates covers every cycle in the room several times over.
   */
  const swept = new Map();
  for (let i = 0; i < 2400; i++) {
    people.update(i * 0.05, 0.05);
    for (const person of people.all) {
      const rig = person.rig && person.rig.group;
      if (!rig) continue;
      rig.updateMatrixWorld(true);
      const body = new THREE.Box3().setFromObject(rig);
      const seen = swept.get(person);
      if (seen) seen.union(body);
      else swept.set(person, body.clone());
    }
  }
  for (const [person, body] of swept) {
    // Their own feet are on the floor, and the floor is not furniture.
    body.min.y += 0.05;
    for (const box of room.colliders) {
      if (box.max.y < 0.35) continue;
      ok(
        !body.intersectsBox(box),
        `greenhouse/${person.name ?? person.id}: moves through furniture, sweeping ` +
          `x ${body.min.x.toFixed(2)}..${body.max.x.toFixed(2)}, ` +
          `z ${body.min.z.toFixed(2)}..${body.max.z.toFixed(2)}`
      );
    }
  }
}

console.log(`rooms ok: ${checks} checks across ${Object.keys(LAYOUTS).length} layouts`);
void fileURLToPath;
