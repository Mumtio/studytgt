/**
 * Open the built game in a real browser, photograph each room, and measure
 * what came out.
 *
 * This is the loop that lets a room be checked against its design spec
 * instead of guessed at: build, open, shoot, read the numbers, fix, repeat.
 * Every run writes PNGs plus a report.json holding, per room, the console
 * errors, the failed requests, and the frame's brightness, spread and
 * dominant colours.
 *
 *   npm run build
 *   npm run shots                      # a representative four rooms
 *   npm run shots -- --all             # every room
 *   npm run shots -- --theme train --theme park-golden
 *   npm run shots -- --headed          # watch it happen
 *
 * A room whose frame comes back `flat` never rendered. Read that before
 * reading anything else.
 */
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { statsForFile } from './png-stats.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PROJECT = resolve(HERE, '..');
const SHOTS = resolve(PROJECT, 'shots');

/** Every room the game can open, grouped the way the design pack groups them. */
export const ALL_THEMES = [
  'library',
  'rainy',
  'cafe',
  'night',
  'garden',
  'snow',
  'dusk',
  'park-morning',
  'park-afternoon',
  'park-golden',
  'park-night',
  'train',
  'lodge',
  'greenhouse',
  'observatory',
  'teahouse',
  'vinyl',
  'parlour',
  'paper',
  'willow',
];

/** One per layout and one night room: enough to catch most breakage fast. */
const DEFAULT_THEMES = ['library', 'park-golden', 'park-night', 'train', 'greenhouse', 'lodge', 'observatory', 'petal', 'teahouse', 'parlour', 'paper', 'willow'];

/**
 * Framed views, per room.
 *
 * The gameplay camera orbits a player and cannot be pointed at anything in
 * particular, so judging a room by it is judging wherever the player
 * happened to spawn. These are fixed poses driven through the `?shot=1`
 * hook: the same angles every run, which is the only way two runs can be
 * compared — and the only way a change to a bay shows up as a change to
 * the picture of that bay.
 *
 * A room with no entry here gets its spawn view, as before.
 */
/** The train's scale factor, straight from TRAIN_SCALE in shared/rooms.ts. */
const TS = (n) => n * 1.5;
/** And the greenhouse's, from GREENHOUSE_SCALE. */
const GS = (n) => n * 1.5;
// Petal & Stem, in the plan's own metres times PETAL_SCALE.
const PS = (n) => n * 1.5;

/** The lodge's scale factor, straight from LODGE_SCALE in shared/rooms.ts. */
const LS = (n) => n * 1.45;

/** And the parlour's, from PARLOUR_SCALE. */
const QS = (n) => n * 1.45;

/** And the stationery shop's, from PAPER_SCALE. */
const CS = (n) => n * 1.45;

const PAPER_POSES = [
  // Up the shop from the spawn: the craft table, the checkout and the
  // paper wall in one frame, with the east glass lighting all three.
  // The view the room is sold on.
  { name: 'room', pose: { x: CS(3.2), z: CS(2.6), yaw: -2.4, camYaw: -2.4, camPitch: -0.04, first: true } },
  // The paper wall close enough to read a slot: three racks, the blue
  // dividers and thirty-six notebooks.
  { name: 'paperwall', pose: { x: CS(-3.8), z: CS(-1.4), yaw: Math.PI, camYaw: Math.PI, camPitch: 0.02, first: true } },
  // The letter desks against the east glass, looking out at the street.
  { name: 'letters', pose: { x: CS(3.6), z: CS(-1.8), yaw: 1.5708, camYaw: 1.5708, camPitch: -0.04, first: true } },
  // The craft table from its north side, close enough to read a desk kit.
  { name: 'craft', pose: { x: CS(0), z: CS(-2.0), yaw: 0, camYaw: 0, camPitch: -0.14, first: true } },
  // The checkout and the wrapping station.
  { name: 'checkout', pose: { x: CS(-0.1), z: CS(-1.2), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.02, first: true } },
  // The journal lounge and the entry rack, which is what a player walks
  // past on the way in.
  { name: 'entry', pose: { x: CS(-3.0), z: CS(3.3), yaw: -2.7, camYaw: -2.7, camPitch: -0.03, first: true } },
  // The pen-testing counter and its pegboard, on the east wall.
  { name: 'pens', pose: { x: CS(3.4), z: CS(1.6), yaw: 1.5708, camYaw: 1.5708, camPitch: -0.03, first: true } },
  // And one from outside the avatar, because how big a study buddy is
  // against its own chair is only visible from behind it.
  { name: 'third', pose: { x: CS(0), z: CS(2.2), yaw: Math.PI, camYaw: 0.6, camPitch: -0.12, dist: 4.2, first: false } },
  // From outside the east glass, looking in. This is the one view that
  // proves the wall fade: the camera is out on the pavement and the
  // shopfront it is looking through has to be gone.
  { name: 'outside', pose: { x: CS(4.6), z: CS(0.2), yaw: 1.5708, camYaw: 1.5708, camPitch: -0.14, dist: 9.0, first: false } },
];

const LODGE_POSES = [
  // Across the long table at the hearth: the fire, the beams and the
  // stone in one frame. The view the room is sold on.
  { name: 'hearth', pose: { x: LS(-2.6), z: LS(2.4), yaw: -2.5, camYaw: -2.5, camPitch: -0.04, first: true } },
  // Standing at the window desks, looking out into the snow.
  { name: 'window', pose: { x: LS(4.6), z: LS(-3.6), yaw: 1.33, camYaw: 1.33, camPitch: -0.05, first: true } },
  // The long study table from its north side, close enough to read a desk.
  { name: 'table', pose: { x: LS(0.5), z: LS(-2.1), yaw: 0, camYaw: 0, camPitch: -0.14, first: true } },
  // The reading alcove, from the mouth of the niche.
  { name: 'alcove', pose: { x: LS(3.4), z: LS(1.4), yaw: 1.2, camYaw: 1.2, camPitch: -0.04, first: true } },
  // The entry and the quiet desks, which is what a player walks into.
  { name: 'entry', pose: { x: LS(-6.2), z: LS(4.4), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.05, first: true } },
  // And one from outside the avatar, because how big a study buddy is
  // against its own chair is only visible from behind it.
  { name: 'third', pose: { x: LS(0.5), z: LS(0.95), yaw: Math.PI, camYaw: 0.6, camPitch: -0.12, dist: 4.2, first: false } },
];

/**
 * The observatory's views.
 *
 * Written in plain metres, because the gallery is built at OBS_SCALE 1
 * and its seats are in plain metres too -- there is no factor to scale
 * these through, unlike every other room here.
 */
const OBSERVATORY_POSES = [
  // Up the room from the south aisle: the shared table, the reception
  // desk, both panoramic panels and the reef behind them in one frame.
  // The view the room is sold on.
  { name: 'room', pose: { x: -0.9, z: 3.5, yaw: Math.PI, camYaw: Math.PI, camPitch: -0.04, first: true } },
  // Standing at the panoramic desks, looking out through the acrylic.
  { name: 'panorama', pose: { x: 3.4, z: -2.5, yaw: Math.PI, camYaw: Math.PI, camPitch: -0.04, first: true } },
  // The viewing lounge: two armchairs, the low table, the west panel.
  { name: 'lounge', pose: { x: -3.6, z: -0.3, yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.05, first: true } },
  // The shared table from its north side, close enough to read a desk kit.
  { name: 'table', pose: { x: -0.9, z: -1.9, yaw: 0, camYaw: 0, camPitch: -0.14, first: true } },
  // Reception, the service partition and the reference shelves.
  { name: 'reception', pose: { x: -2.6, z: -1.6, yaw: Math.PI, camYaw: Math.PI, camPitch: -0.03, first: true } },
  // The quiet desks along the south wall, approached from the north.
  { name: 'quiet', pose: { x: 1.0, z: 2.2, yaw: 0, camYaw: 0, camPitch: -0.07, first: true } },
  // The side viewing desks and their small east panels.
  { name: 'side', pose: { x: 3.4, z: 1.15, yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.04, first: true } },
  // The dry entry and the cubbies, which is what a player walks in past.
  { name: 'entry', pose: { x: -4.3, z: 1.6, yaw: 0, camYaw: 0, camPitch: -0.04, first: true } },
  // And one from behind the buddy rather than through its eyes: how big
  // a study animal is against its own chair is only visible from outside.
  { name: 'third', pose: { x: -0.9, z: 1.3, yaw: Math.PI, camYaw: 0.6, camPitch: -0.12, dist: 3.6, first: false } },
  // The camera outside the shell, looking back in through the north wall.
  //
  // This is the view the fade exists for: the wall, its frames, its rail
  // and its signage all have to go, and so does the reef standing between
  // the lens and the gallery, or a faded wall just reveals a rock.
  { name: 'outside', pose: { x: 3.4, z: -3.3, yaw: 0, camYaw: 0, camPitch: -0.06, dist: 8.0, first: false } },
];

/** And the teahouse's, from TEAHOUSE_SCALE. */
const HS = (n) => n * 1.2;

/**
 * Views written in the teahouse plan's own metres, centred on the deck,
 * and scaled the same way the room is. The last three ask the question
 * this room was built around: the camera is let right out over the pond,
 * and whatever it is looking through has to get out of the way.
 */
const TEAHOUSE_POSES = [
  // The three-quarter view page 01 frames the whole pavilion from: in
  // from the south-west corner, low tables ahead, pond desks beyond.
  { name: 'room', pose: { x: HS(-3.4), z: HS(2.8), yaw: 2.29, camYaw: 2.29, camPitch: -0.05, first: true } },
  // The tea prep counter and the two display shelves, from the room.
  { name: 'counter', pose: { x: HS(-3.4), z: HS(-1.3), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.08, first: true } },
  // The two low shared tables, from the north, close enough to read one.
  { name: 'tables', pose: { x: HS(-0.4), z: HS(-2.5), yaw: 0, camYaw: 0, camPitch: -0.18, first: true } },
  // The four pond-view desks against the east glazing.
  { name: 'ponddesks', pose: { x: HS(2.2), z: HS(-1.9), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.08, first: true } },
  // The open verandah, the rail and the water past it.
  { name: 'verandah', pose: { x: HS(2.2), z: HS(2.5), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.05, first: true } },
  // The tatami lounge corner and its two floor chairs.
  { name: 'lounge', pose: { x: HS(-1.8), z: HS(0), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.12, first: true } },
  // The quiet desks and their dividers, which is a study room's own test.
  { name: 'quiet', pose: { x: HS(0), z: HS(1.3), yaw: 0, camYaw: 0, camPitch: -0.16, first: true } },
  // The entry: the shoe cabinet, the opening and the bridge beyond it.
  { name: 'entry', pose: { x: HS(-3.4), z: HS(1.2), yaw: 0, camYaw: 0, camPitch: -0.05, first: true } },
  // Straight up into the rafters, where the roof and the lanterns are.
  { name: 'roof', pose: { x: 0, z: HS(1.2), yaw: Math.PI, camYaw: Math.PI, camPitch: 0.4, first: true } },
  // From behind the avatar, because how big a study buddy is against
  // its own furniture is only visible from outside it.
  { name: 'third', pose: { x: HS(-1.3), z: HS(-2.0), yaw: 0, camYaw: 0, camPitch: -0.16, dist: 4.0, first: false } },
  // The camera out over the pond, looking back in through the east side.
  { name: 'outside', pose: { x: HS(2.4), z: HS(2.2), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.1, dist: 9.0, first: false } },
  // And the same question asked of the shoji wall on the west.
  { name: 'through', pose: { x: HS(-2.6), z: HS(0), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.1, dist: 8.0, first: false } },
  // From above the ridge, looking down through the roof.
  { name: 'overhead', pose: { x: 0, z: HS(1.0), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.8, dist: 8.5, first: false } },
];

/** The record shop's, from VINYL_SCALE, in the plan's own metres. */
const VS = (n) => n * 1.2;
const VINYL_POSES = [
  // What a new arrival sees: from behind the buddy at the spawn, up the
  // shop to the till and the turntable wall.
  { name: 'room', pose: { x: VS(0.2), z: VS(2.3), yaw: Math.PI, camYaw: 0, camPitch: -0.22, dist: 6.0, first: false } },
  { name: 'bins', pose: { x: VS(-3.5), z: VS(-1.0), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.2, first: true } },
  { name: 'till', pose: { x: 0, z: VS(-1.5), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.08, first: true } },
  { name: 'window', pose: { x: VS(3.4), z: VS(-1.9), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.1, first: true } },
  { name: 'lounge', pose: { x: VS(-2.5), z: VS(0.35), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.14, first: true } },
  { name: 'table', pose: { x: VS(0.2), z: VS(-1.5), yaw: 0, camYaw: 0, camPitch: -0.22, first: true } },
  { name: 'booths', pose: { x: VS(3.0), z: VS(1.75), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.1, first: true } },
  { name: 'quiet', pose: { x: VS(0.2), z: VS(2.3), yaw: 0, camYaw: 0, camPitch: -0.2, first: true } },
  { name: 'entry', pose: { x: VS(-3.2), z: VS(2.4), yaw: -0.8, camYaw: -0.8, camPitch: -0.08, first: true } },
  { name: 'third', pose: { x: VS(2.6), z: VS(0.3), yaw: Math.PI, camYaw: 0.7, camPitch: -0.16, dist: 4.0, first: false } },
  // The camera out in the street, looking back in through the glass.
  { name: 'outside', pose: { x: VS(3.6), z: VS(-1.9), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.1, dist: 9.0, first: false } },
  // Out through the south wall, as the default orbit ends up when zoomed.
  { name: 'south', pose: { x: VS(0.2), z: VS(3.0), yaw: Math.PI, camYaw: 0, camPitch: -0.12, dist: 9.0, first: false } },
  // And through the west wall, from behind the lounge.
  { name: 'west', pose: { x: VS(-4.0), z: VS(0.35), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.1, dist: 8.0, first: false } },
  { name: 'overhead', pose: { x: 0, z: VS(0.5), yaw: Math.PI, camYaw: 0.4, camPitch: -0.85, dist: 9.0, first: false } },
];

/** The Willow Library's scale, from WILLOW_SCALE in shared/rooms.ts. */
const WL = (n) => n * 1.45;

const WILLOW_POSES = [
  // Page 01's fixed view: a 3/4 cutaway from the south-west, north and
  // east walls standing. The lens is outside the room, so the south and
  // west walls -- and everything on them -- have to fade for this to work.
  { name: 'cutaway', pose: { x: WL(-2.4), z: WL(2.4), yaw: 2.36, camYaw: -0.785, camPitch: -0.42, dist: 11, first: false } },
  // Arriving: the spawn point mid-room, looking north.
  { name: 'spawn', pose: { x: WL(-0.3), z: WL(2.3), yaw: Math.PI, camPitch: -0.06, first: true } },
  // The window desks and the rain beyond the glass.
  { name: 'window', pose: { x: WL(4.4), z: WL(-2.6), yaw: Math.PI / 2, camPitch: 0.02, first: true } },
  // The hearth and the lounge.
  { name: 'hearth', pose: { x: WL(2.4), z: WL(1.4), yaw: Math.PI / 2, camPitch: -0.12, first: true } },
  // The stacks, ladder and catalogue on the north wall.
  { name: 'stacks', pose: { x: WL(-3.4), z: WL(-2.0), yaw: Math.PI, camPitch: 0.06, first: true } },
  // The reading nook, from the table.
  { name: 'nook', pose: { x: WL(-3.0), z: WL(-0.6), yaw: -Math.PI / 2, camPitch: -0.14, first: true } },
  // The long table close enough to read a place setting.
  { name: 'table', pose: { x: WL(2.7), z: WL(-1.9), yaw: -1.11, camPitch: -0.34, first: true } },
  // The carrels on the south wall.
  { name: 'carrels', pose: { x: WL(0.2), z: WL(2.3), yaw: 0, camPitch: -0.16, first: true } },
  // The entry corner: door, coat rack, umbrellas, notice board.
  { name: 'entry', pose: { x: WL(-2.4), z: WL(2.6), yaw: -2.0, camPitch: -0.08, first: true } },
  // Behind a buddy, to see its size against the room.
  { name: 'third', pose: { x: WL(-0.3), z: WL(2.3), yaw: Math.PI, camYaw: 0.3, camPitch: -0.18, dist: 4.4, first: false } },
  // The camera out through the east wall, looking back in: the wall,
  // windows, desks and hearth must all go.
  { name: 'outside', pose: { x: WL(3.4), z: WL(0.4), yaw: -Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.22, dist: 8, first: false } },
  // And down through the ceiling.
  { name: 'overhead', pose: { x: 0, z: WL(2.3), yaw: Math.PI, camYaw: 0, camPitch: -1.0, dist: 9, first: false } },
];

const POSES = {
  willow: WILLOW_POSES,
  vinyl: VINYL_POSES,
  paper: PAPER_POSES,
  // The parlour is laid out in its spec's metres multiplied through by
  // PARLOUR_SCALE, so these views are written in the plan's own numbers
  // and scaled the same way.
  parlour: [
    // What a player walks into: the middle of the room looking north at
    // the gelato case, the menu boards and the service counter.
    { name: 'room', pose: { x: 0, z: QS(1.9), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.05, first: true } },
    // The case close enough to count the twelve pans.
    { name: 'gelato', pose: { x: QS(-3.4), z: QS(-1.1), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.08, first: true } },
    // The soda fountain, the mixer and the back bar.
    { name: 'fountain', pose: { x: QS(2.4), z: QS(-0.6), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.05, first: true } },
    // The street glazing: four window desks, four lamps, the awning and
    // the sidewalk beyond.
    { name: 'windows', pose: { x: QS(3.1), z: QS(-0.8), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.04, first: true } },
    // The booth, from the aisle, with both benches and the pendants.
    { name: 'booth', pose: { x: QS(-2.4), z: QS(0.5), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.05, first: true } },
    // The shared table across its long axis and off-square, so three
    // chairs, the top and the east glazing land in the same frame.
    { name: 'table', pose: { x: QS(-2.3), z: QS(-1.5), yaw: 1.1, camYaw: 1.1, camPitch: -0.08, first: true } },
    // The quiet desks and the stool counter, the two south-east zones.
    { name: 'quiet', pose: { x: QS(0.7), z: QS(1.6), yaw: 0, camYaw: 0, camPitch: -0.1, first: true } },
    { name: 'stools', pose: { x: QS(2.6), z: QS(2.6), yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.05, first: true } },
    // The entry, the mat, the queue rail and the sign beside the door.
    { name: 'entry', pose: { x: QS(-1.9), z: QS(1.9), yaw: 0.9, camYaw: 0.9, camPitch: -0.05, first: true } },
    // And one from behind the buddy: how big a study animal is against
    // its own chair is only visible from outside it.
    { name: 'third', pose: { x: QS(0.1), z: QS(1.7), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.12, dist: 4.4, first: false } },
    // The camera out in the street, looking back in through the glazing.
    // The east wall, its three windows, the awning and the sidewalk all
    // have to fade together, or this frame is a pavement.
    { name: 'outside', pose: { x: QS(3.2), z: QS(-0.8), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.06, dist: 9.0, first: false } },
    // And the same question from over the ceiling, which is the view the
    // spec's three-quarter cutaway actually is.
    { name: 'cutaway', pose: { x: 0, z: QS(1.2), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.8, dist: 9.0, first: false } },
  ],
  teahouse: TEAHOUSE_POSES,
  lodge: LODGE_POSES,
  observatory: OBSERVATORY_POSES,
  // The flower shop is laid out in its spec's metres multiplied through
  // by PETAL_SCALE, so these views are written in the plan's own numbers
  // and scaled the same way.
  petal: [
    // Up the shop from the central aisle, which is where a new arrival
    // lands: the shared table, the wrapping counter and the stem racks
    // behind it, with the hanging greenery closing the top of frame.
    { name: 'room', pose: { x: 0, z: PS(4.4), yaw: Math.PI, camYaw: 0, camPitch: -0.2, dist: 5.6, first: false } },
    // The stem racks and the fresh-flower wall, which is the thing that
    // has to say "florist" within a second of the room loading.
    { name: 'stems', pose: { x: PS(-5.6), z: PS(-2.6), yaw: Math.PI, camYaw: 0, camPitch: -0.05, dist: 3.2, first: false } },
    // The staff end: wrapping counter, sink, backsplash, paper roll.
    { name: 'counter', pose: { x: PS(-0.2), z: PS(-2.4), yaw: Math.PI, camYaw: 0, camPitch: -0.04, dist: 3.0, first: false } },
    // The north glazing and its four window desks, with the rain on it.
    { name: 'window', pose: { x: PS(5.5), z: PS(-3.0), yaw: Math.PI, camYaw: 0, camPitch: -0.06, dist: 3.4, first: false } },
    // The botanical lounge, off its axis so both chairs and the low
    // table are in the frame rather than one chair back.
    { name: 'lounge', pose: { x: PS(-4.6), z: PS(0.4), yaw: -Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.08, dist: 3.4, first: false } },
    // The quiet desks along the south wall, from the aisle.
    { name: 'quiet', pose: { x: PS(0.2), z: PS(3.4), yaw: 0, camYaw: Math.PI, camPitch: -0.12, dist: 3.6, first: false } },
    // The plant-side tables against the east glazing.
    { name: 'plants', pose: { x: PS(5.0), z: PS(1.1), yaw: Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.06, dist: 3.2, first: false } },
    // Up at the beams, the hanging planters and the garland.
    { name: 'ceiling', pose: { x: 0, z: PS(1.0), yaw: Math.PI, camYaw: 0, camPitch: 0.5, first: true } },
    // From behind the buddy rather than through its eyes: how big it is
    // against its own furniture is only visible from outside.
    { name: 'third', pose: { x: PS(-2.0), z: PS(2.2), yaw: Math.PI, camYaw: 0, camPitch: -0.12, dist: 4.0, first: false } },
    /*
     * The camera outside the shop, looking back in through a wall.
     *
     * This is the view the user's brief turns on: a lens that has gone
     * behind a wall must not be blocked by it, and the wall must take
     * its glazing, its dado, its pictures and the shelving fixed to it
     * out of the way together. If any of those stays solid the frame
     * shows a wall with a hole in it instead of a room.
     */
    { name: 'outside', pose: { x: 0, z: PS(4.4), yaw: Math.PI, camYaw: 0, camPitch: -0.12, dist: 7.6, first: false } },
    // The same question asked of the north wall, from out on the street
    // past the canopy and the outdoor buckets.
    { name: 'street', pose: { x: PS(2.0), z: PS(-3.4), yaw: 0, camYaw: Math.PI, camPitch: -0.12, dist: 8.2, first: false } },
    // And of the ceiling, from above the plate.
    { name: 'overhead', pose: { x: 0, z: PS(1.0), yaw: Math.PI, camYaw: 0, camPitch: -0.85, dist: 9.0, first: false } },
  ],
  // The conservatory is laid out in its spec's metres multiplied through
  // by GREENHOUSE_SCALE, so these views are written in the plan's own
  // numbers and scaled the same way.
  greenhouse: [
    // Up the room from just inside the south-west door: the fountain
    // dead centre, the fern wall behind it, glass closing overhead.
    { name: 'room', pose: { x: GS(-6), z: GS(4.4), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.04, first: true } },
    // The fountain close enough to see it running.
    { name: 'fountain', pose: { x: 0, z: GS(2.9), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.06, first: true } },
    // The west glazing: four desks, four lamps, the garden beyond.
    { name: 'desks', pose: { x: GS(-5.6), z: GS(0.4), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.07, first: true } },
    // The shared table, from the fountain side and off its axis.
    //
    // Square-on at eye height the camera was two metres from the long
    // edge of a 1.125 m table top, so the frame was one block of
    // timber and the harness reported it flat. Looking diagonally
    // along the run puts three chairs, the table and the east glazing
    // in the same shot.
    { name: 'table', pose: { x: GS(2.4), z: GS(-1.6), yaw: 1.05, camYaw: 1.05, camPitch: -0.06, first: true } },
    // The quiet benches and the flower nook, the two south zones.
    { name: 'benches', pose: { x: GS(-0.2), z: GS(2.6), yaw: 0, camYaw: 0, camPitch: -0.08, first: true } },
    { name: 'nook', pose: { x: GS(6.0), z: GS(3.2), yaw: 0, camYaw: 0, camPitch: -0.06, first: true } },
    // The staff end: potting bench, tea counter, shade cloth, fern wall.
    { name: 'potting', pose: { x: GS(-6.1), z: GS(-2.6), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.05, first: true } },
    // Straight up at the glass roof, which is where the rain is.
    { name: 'roof', pose: { x: 0, z: GS(3.4), yaw: Math.PI, camYaw: Math.PI, camPitch: 0.42, first: true } },
    // And one from behind the buddy rather than through its eyes: how
    // big it is against its own furniture is only visible from outside.
    { name: 'third', pose: { x: GS(-4.2), z: GS(1.2), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.12, dist: 4.0, first: false } },
    // The camera outside the room, looking back in through a wall.
    //
    // The arm is longer than the gap to the south glazing, so the lens
    // ends up beyond it and the wall between it and the player has to
    // fade -- frame *and* glass. This is the view that caught the glass
    // staying behind after the frame went: a greenhouse has tint, two
    // layers of rain and a bead sheet in every wall, so a panel that
    // only fades its timber still reads as completely shut.
    { name: 'outside', pose: { x: 0, z: GS(5.2), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.1, dist: 9.0, first: false } },
    // Further out still, past the garden band, which used to be a
    // painted wall of hedge once the glass behind it had faded.
    { name: 'faroutside', pose: { x: 0, z: GS(4.6), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.16, dist: 14.0, first: false } },
    // And the same question asked of the roof, from above the ridge.
    { name: 'overhead', pose: { x: 0, z: GS(2.0), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.85, dist: 9.0, first: false } },
  ],
  // The carriage is laid out in the spec's metres multiplied through by
  // TRAIN_SCALE, so these views are written in the plan's own numbers and
  // scaled the same way.
  train: [
    // Down the aisle from vestibule A: six bays converging, twelve windows,
    // and the coast moving behind all of them.
    { name: 'aisle', pose: { x: TS(-7.4), z: 0, yaw: Math.PI / 2, camYaw: Math.PI / 2, camPitch: -0.03, first: true } },
    // Standing in bay B, close enough to read a table.
    { name: 'bay', pose: { x: TS(0.1), z: TS(0.42), yaw: Math.PI, camYaw: Math.PI, camPitch: -0.12, first: true } },
    // The service end: cabinet, trolley, staff perch, clock.
    { name: 'service', pose: { x: TS(8.95), z: TS(0.62), yaw: -3.05, camYaw: -3.05, camPitch: -0.12, first: true } },
    // Straight out of the glass, which is where a player spends the hour.
    // Lined up on a window rather than on a bay, so the view is the coast
    // and not the seat back between them; and tilted up, because the sill
    // now sits above a study buddy's eye line.
    { name: 'window', pose: { x: TS(-4.15), z: TS(0.3), yaw: 0, camYaw: 0, camPitch: 0.1, first: true } },
    { name: 'seated', pose: { x: TS(-5.0), z: TS(0.3), yaw: Math.PI, camYaw: 0, camPitch: -0.04, first: true } },
    // And one from behind the buddy rather than through its eyes, because
    // how big it is against its own seat is only visible from outside it.
    { name: 'third', pose: { x: TS(-3.2), z: 0, yaw: Math.PI / 2, camYaw: -Math.PI / 2, camPitch: -0.1, dist: 3.4, first: false } },
  ],
};

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const many = (name) =>
  argv.reduce((out, a, i) => (a === `--${name}` && argv[i + 1] ? [...out, argv[i + 1]] : out), []);

const PORT = Number(many('port')[0] ?? 5178);
const themes = flag('all') ? ALL_THEMES : many('theme').length ? many('theme') : DEFAULT_THEMES;
const headed = flag('headed');
const settleMs = Number(many('settle')[0] ?? 2500);

/** Start the stub server and wait for it to say it is listening. */
function startServer() {
  const child = spawn(
    process.execPath,
    [resolve(HERE, 'preview-server.mjs'), '--port', String(PORT)],
    { cwd: PROJECT, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  return new Promise((ok, fail) => {
    const bail = setTimeout(() => fail(new Error('preview server did not start')), 15000);
    child.stdout.on('data', (d) => {
      if (String(d).includes('preview ready')) {
        clearTimeout(bail);
        ok(child);
      }
    });
    child.stderr.on('data', (d) => process.stderr.write(`[preview] ${d}`));
    child.on('exit', (code) => {
      clearTimeout(bail);
      fail(new Error(`preview server exited with ${code}`));
    });
  });
}

async function shoot(browser, theme, viewport, shot) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();


  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    const text = `${msg.text()}`.slice(0, 400);
    if (msg.type() === 'error') consoleErrors.push(text);
    else if (msg.type() === 'warning') consoleWarnings.push(text);
  });
  page.on('pageerror', (err) => pageErrors.push(`${err.message}`.slice(0, 400)));
  page.on('requestfailed', (req) =>
    failedRequests.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText ?? 'failed'}`)
  );

  // The greenhouse has two atmospheres rather than two rooms, so it is
  // photographed in both: `--weather clear` swaps the whole weather
  // layer without touching the shell, the furniture or the planting.
  const weather = many('weather')[0];
  const url =
    `http://127.0.0.1:${PORT}/game.html?shot=1&theme=${encodeURIComponent(theme)}` +
    (weather ? `&weather=${encodeURIComponent(weather)}` : '');
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });

  // After the navigation, not before it — a style tag added to the blank
  // page it starts on is thrown away by the load. The frame loop re-shows
  // HUD elements as the player nears things, so inline hiding does not
  // hold either; a stylesheet !important rule beats what the game writes.
  await page.addStyleTag({
    content:
      '#timer,#topright,#chatbar,#bShot,#map,#prompt,#talkprompt,#toast,#lockhint,#loading,#bubbles{display:none!important}',
  });

  // The room is built before the client tries to join a realtime channel, and
  // that channel cannot exist off-platform. So the scene is there even when
  // boot reports a failure — clear the overlays sitting on top of it.
  await page.evaluate(() => {
    const loading = document.getElementById('loading');
    if (loading) loading.style.display = 'none';
    document.querySelectorAll('.modal.on, .drawer.on').forEach((el) => el.classList.remove('on'));
    const how = document.getElementById('howModal');
    if (how) how.classList.remove('on');
  });

  // Clear the HUD and aim the camera, where this room has framed views.
  await page.evaluate((pose) => {
    const api = window.__shot;
    if (!api) return;
    api.hideUi();
    // Seat pads are gameplay signposting, and bright pink. They hide the
    // upholstery they sit on, which is the thing an art shot is for.
    api.markers?.(false);
    if (pose) api.pose(pose);
  }, shot?.pose ?? null);

  // Let the lights, the idle animations and any lazy textures settle. The
  // camera eases towards its pose rather than cutting, so this wait is
  // also what lets it arrive.
  await page.waitForTimeout(settleMs);

  const canvas = await page.evaluate(() => {
    const c = document.getElementById('c');
    if (!(c instanceof HTMLCanvasElement)) return { present: false };
    let kind = 'none';
    try {
      // A context already in use is returned again, so this is a read, not a
      // second context that would evict the game's own.
      if (c.getContext('webgl2')) kind = 'webgl2';
      else if (c.getContext('webgl')) kind = 'webgl';
    } catch {
      kind = 'error';
    }
    return { present: true, width: c.width, height: c.height, context: kind };
  });

  // A room with more than one atmosphere is photographed in each, and
  // the two sets have to sit side by side rather than overwrite each
  // other — comparing them is the only way to see that the switch
  // actually changed something.
  const suffix = many('weather')[0] ? `-${many('weather')[0]}` : '';
  const label = (shot ? `${theme}-${shot.name}` : theme) + suffix;
  // Re-applied after the settle, not before it: the game re-syncs seat
  // availability while we wait, which turns the pads back on.
  await page.evaluate(() => {
    const api = window.__shot;
    api?.hideUi();
    api?.markers?.(false);
  });

  const file = resolve(SHOTS, `${label}-${viewport.name}.png`);
  await page.screenshot({ path: file, type: 'png' });
  const stats = statsForFile(await readFile(file));

  await context.close();

  return {
    theme,
    view: shot?.name ?? 'spawn',
    viewport: viewport.name,
    file,
    canvas,
    frame: stats,
    consoleErrors,
    consoleWarnings: consoleWarnings.slice(0, 10),
    pageErrors,
    failedRequests,
  };
}

async function main() {
  // `--keep` leaves what is already there, which is what lets a room
  // with two atmospheres be shot twice and compared. Without it every
  // run starts from an empty directory, so a stale PNG can never be
  // mistaken for this run's.
  if (!flag('keep')) await rm(SHOTS, { recursive: true, force: true });
  await mkdir(SHOTS, { recursive: true });

  const server = await startServer();
  const browser = await chromium.launch({
    headless: !headed,
    args: [
      // Headless Chromium has no GPU, so WebGL runs on SwiftShader. Without
      // these the canvas comes back blank and every shot looks broken.
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const results = [];
  try {
    for (const theme of themes) {
      const shots = POSES[theme] ?? [null];
      for (const shot of shots) {
      for (const viewport of VIEWPORTS) {
        const label = shot ? `${theme} · ${shot.name}` : theme;
        process.stdout.write(`shooting ${label} · ${viewport.name} … `);
        try {
          const r = await shoot(browser, theme, viewport, shot);
          results.push(r);
          const bad =
            r.frame.flat || r.pageErrors.length || r.consoleErrors.length || !r.canvas.present;
          console.log(
            bad ? 'PROBLEM' : 'ok',
            `(luma ${r.frame.meanLuma}, spread ${r.frame.stdDev}, ${r.frame.distinctColors} colours)`
          );
        } catch (err) {
          console.log('FAILED');
          results.push({
            theme,
            view: shot?.name ?? 'spawn',
            viewport: viewport.name,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }

  const problems = results.filter(
    (r) =>
      r.error ||
      r.frame?.flat ||
      r.pageErrors?.length ||
      r.consoleErrors?.length ||
      r.canvas?.present === false
  );

  await writeFile(
    resolve(SHOTS, 'report.json'),
    JSON.stringify({ when: new Date().toISOString(), themes, results }, null, 2)
  );

  console.log(`\n${results.length} shots in ${SHOTS}`);
  console.log(`report: ${resolve(SHOTS, 'report.json')}`);

  if (problems.length) {
    console.log(`\n${problems.length} need a look:`);
    for (const p of problems) {
      const why =
        p.error ??
        [
          p.canvas?.present === false ? 'no canvas' : null,
          p.frame?.flat ? 'frame is flat — nothing rendered' : null,
          p.frame?.veryDark ? 'frame is almost black' : null,
          p.pageErrors?.length ? `${p.pageErrors.length} page error(s)` : null,
          p.consoleErrors?.length ? `${p.consoleErrors.length} console error(s)` : null,
        ]
          .filter(Boolean)
          .join(', ');
      console.log(`  · ${p.theme} ${p.view ?? ''} ${p.viewport}: ${why}`);
      for (const e of [...(p.pageErrors ?? []), ...(p.consoleErrors ?? [])].slice(0, 3)) {
        console.log(`      ${e}`);
      }
    }
    process.exitCode = 1;
  } else {
    console.log('\nevery room rendered.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
