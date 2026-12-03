export type SeatKind = 'desk' | 'chair' | 'bench' | 'armchair' | 'stool' | 'cushion';

export type Seat = {
  id: string;
  kind: SeatKind;
  label: string;
  x: number;
  z: number;
  ry: number;
  /**
   * Height of the seating surface, when it is not the standard height for the
   * kind. The park's ground cushions sit lower than the library's.
   */
  seatY?: number;
};

/**
 * `ry` is the yaw the sitter faces, where the facing direction is
 * (sin ry, 0, cos ry) — matching the avatar model, whose front is +Z.
 *
 * The park plan in the design bible names compass directions instead, with
 * N = -Z, E = +X, S = +Z, W = -X. These four constants are that conversion,
 * so a park seat's yaw can be read straight off the bible's seat registry.
 */
const N = Math.PI;
const E = Math.PI / 2;
const S = 0;
const W = -Math.PI / 2;

/** The indoor library: the room this game opened with. */
export const LIBRARY_SEATS: Seat[] = [
  { id: 'desk1', kind: 'desk', label: 'Lamp desk by the shelves', x: -8.4, z: -3, ry: W },
  { id: 'desk2', kind: 'desk', label: 'Lamp desk, middle', x: -8.4, z: 0, ry: W },
  { id: 'desk3', kind: 'desk', label: 'Lamp desk by the rug', x: -8.4, z: 3, ry: W },
  { id: 'tableN1', kind: 'chair', label: 'Long table, north end', x: -0.8, z: -1.3, ry: S },
  { id: 'tableN2', kind: 'chair', label: 'Long table, north middle', x: 0.6, z: -1.3, ry: S },
  { id: 'tableN3', kind: 'chair', label: 'Long table, north far', x: 2.0, z: -1.3, ry: S },
  { id: 'tableS1', kind: 'chair', label: 'Long table, south end', x: -0.8, z: 1.3, ry: N },
  { id: 'tableS2', kind: 'chair', label: 'Long table, south middle', x: 0.6, z: 1.3, ry: N },
  { id: 'tableS3', kind: 'chair', label: 'Long table, south far', x: 2.0, z: 1.3, ry: N },
  { id: 'bench1', kind: 'bench', label: 'Window bench, left', x: 5.3, z: -7.0, ry: S },
  { id: 'bench2', kind: 'bench', label: 'Window bench, right', x: 6.9, z: -7.0, ry: S },
  { id: 'armchair', kind: 'armchair', label: 'Big armchair', x: 9.3, z: 7.2, ry: W - 0.4 },
  { id: 'stool1', kind: 'stool', label: 'Round table stool', x: 7.4, z: -2.6, ry: E },
  { id: 'stool2', kind: 'stool', label: 'Round table stool', x: 9.8, z: -2.6, ry: W },
  { id: 'cushion1', kind: 'cushion', label: 'Floor cushion on the rug', x: -6.7, z: 5.6, ry: E },
  { id: 'cushion2', kind: 'cushion', label: 'Floor cushion on the rug', x: -4.9, z: 5.6, ry: W },
  // The coffee bar, the craft table and the sofa by the south wall.
  { id: 'bar1', kind: 'stool', label: 'Coffee bar, left stool', x: 0.0, z: 5.3, ry: S },
  { id: 'bar2', kind: 'stool', label: 'Coffee bar, middle stool', x: 1.2, z: 5.3, ry: S },
  { id: 'bar3', kind: 'stool', label: 'Coffee bar, right stool', x: 2.4, z: 5.3, ry: S },
  { id: 'craft1', kind: 'stool', label: 'Craft table, near side', x: 3.9, z: 3.6, ry: E },
  { id: 'craft2', kind: 'stool', label: 'Craft table, far side', x: 6.5, z: 3.6, ry: W },
  { id: 'sofa1', kind: 'bench', label: 'Reading sofa, left', x: -9.1, z: 7.0, ry: N },
  { id: 'sofa2', kind: 'bench', label: 'Reading sofa, right', x: -7.5, z: 7.0, ry: N },
];

/**
 * Willow & Lantern Park: the outdoor room.
 *
 * Seat ids, plan positions and facings are the design bible's seat registry
 * verbatim. The heights are not: the bible's 0.48 chair is a person's chair,
 * and it says in two places to calibrate to the existing avatar, which sits on
 * furniture built at this game's scale. So the plan is the bible's and the
 * vertical scale is the library's.
 */
export const PARK_SEATS: Seat[] = [
  // A — wisteria pergola, communal study, north-west
  { id: 'A01', kind: 'chair', label: 'Pergola, west table north side', x: -12.08, z: -7.0, ry: E },
  { id: 'A02', kind: 'chair', label: 'Pergola, west table south side', x: -10.12, z: -7.0, ry: W },
  { id: 'A03', kind: 'chair', label: 'Pergola, west table end', x: -11.1, z: -5.1, ry: N },
  { id: 'A04', kind: 'chair', label: 'Pergola, east table north side', x: -7.98, z: -7.0, ry: E },
  { id: 'A05', kind: 'chair', label: 'Pergola, east table south side', x: -6.02, z: -7.0, ry: W },
  { id: 'A06', kind: 'chair', label: 'Pergola, east table end', x: -7.0, z: -5.1, ry: N },
  // B — lily pond, quiet individual study, north-east
  { id: 'B01', kind: 'desk', label: 'Pond deck, first desk', x: 5.8, z: -4.8, ry: N },
  { id: 'B02', kind: 'desk', label: 'Pond deck, second desk', x: 7.9, z: -4.8, ry: N },
  { id: 'B03', kind: 'desk', label: 'Pond deck, third desk', x: 10.1, z: -4.8, ry: N },
  { id: 'B04', kind: 'desk', label: 'Pond deck, far desk', x: 12.2, z: -4.8, ry: N },
  // C — acorn cafe, south-west
  { id: 'C01', kind: 'chair', label: 'Cafe, west table left', x: -12.22, z: 8.1, ry: E },
  { id: 'C02', kind: 'chair', label: 'Cafe, west table right', x: -10.18, z: 8.1, ry: W },
  { id: 'C03', kind: 'chair', label: 'Cafe, east table left', x: -7.82, z: 8.1, ry: E },
  { id: 'C04', kind: 'chair', label: 'Cafe, east table right', x: -5.78, z: 8.1, ry: W },
  // D — picnic meadow, south-east. Cushions on the ground, so a low seat.
  { id: 'D01', kind: 'cushion', label: 'Pink blanket, left cushion', x: 6.34, z: 5.7, ry: N, seatY: 0.22 },
  { id: 'D02', kind: 'cushion', label: 'Pink blanket, right cushion', x: 7.66, z: 5.7, ry: N, seatY: 0.22 },
  { id: 'D03', kind: 'cushion', label: 'Mustard blanket, left cushion', x: 10.34, z: 5.7, ry: N, seatY: 0.22 },
  { id: 'D04', kind: 'cushion', label: 'Mustard blanket, right cushion', x: 11.66, z: 5.7, ry: N, seatY: 0.22 },
  { id: 'D05', kind: 'cushion', label: 'Lavender blanket, left cushion', x: 8.34, z: 9.1, ry: N, seatY: 0.22 },
  { id: 'D06', kind: 'cushion', label: 'Lavender blanket, right cushion', x: 9.66, z: 9.1, ry: N, seatY: 0.22 },
  //
  // E — central oak, the landmark
  { id: 'E01', kind: 'bench', label: 'Oak bench, north side', x: 0, z: -2.25, ry: N, seatY: 0.62 },
  { id: 'E02', kind: 'bench', label: 'Oak bench, east side', x: 2.25, z: 0, ry: E, seatY: 0.62 },
  { id: 'E03', kind: 'bench', label: 'Oak bench, south side', x: 0, z: 2.25, ry: S, seatY: 0.62 },
  { id: 'E04', kind: 'bench', label: 'Oak bench, west side', x: -2.25, z: 0, ry: W, seatY: 0.62 },
];

/* ------------------------------ the bakery ----------------------------- */

/**
 * Buttercup Bakery: the third room, and an indoor one again.
 *
 * Its spec is a 24 x 18 tile plan with every seat on a tile anchor, and it
 * was built that way first: one tile to 1.15 units, which made the room
 * 27.6 x 20.7. Walked, that was a hall. Eighteen seats in five hundred and
 * seventy square metres puts a metre of air between a chair and its own
 * table, four metres between the counter and the nearest table, and two and
 * a half between neighbouring stools at a bar. Nothing was wrong with it
 * except that nobody in it was ever near anybody.
 *
 * So the plan was re-spaced by hand, which is what these numbers are: the
 * furniture is the same furniture at the same size, in the same zones, in
 * the same order, with the air taken out from between it. The room is
 * 20 x 15.4 and the ceiling came down from 4.6 to 3.8. A chair is a hand's
 * width from its table, bar stools are a metre apart, and the counter is
 * close enough that the person at it is part of the room.
 *
 * The tile grid itself is gone from the code: a seat is a position now, not
 * a tile anchor, because half of them no longer sit on an anchor. The spec
 * is still the spec — zones, counts, facings, what faces what — and the next
 * room from one should start the way this one did, just not at a tile of
 * 1.15. Two metres of tile is a corridor in a drawing and a car park to
 * walk down.
 */

/**
 * The seat registry: 18 seats in five zones, in world units.
 *
 * The facings are the spec's. Heights are this game's, as in the park: the
 * sitting pose was built against the library's chairs.
 */
export const BAKERY_SEATS: Seat[] = [
  // D — the window bar under the north glass, four stools a metre apart
  { id: 'D1', kind: 'stool', label: 'Window bar, first stool', x: 5.55, z: -5.6, ry: N },
  { id: 'D2', kind: 'stool', label: 'Window bar, second stool', x: 6.75, z: -5.6, ry: N },
  { id: 'D3', kind: 'stool', label: 'Window bar, third stool', x: 7.95, z: -5.6, ry: N },
  { id: 'D4', kind: 'stool', label: 'Window bar, corner stool', x: 9.15, z: -5.6, ry: N },
  // E — two two-tops along the west wall, each pair across a small table
  { id: 'E1', kind: 'chair', label: 'First two-top, window side', x: -8.15, z: 0.7, ry: E },
  { id: 'E2', kind: 'chair', label: 'First two-top, aisle side', x: -5.85, z: 0.7, ry: W },
  { id: 'E3', kind: 'chair', label: 'Second two-top, window side', x: -8.15, z: 2.7, ry: E },
  { id: 'E4', kind: 'chair', label: 'Second two-top, aisle side', x: -5.85, z: 2.7, ry: W },
  // F — the communal table in the middle of the floor, three a side
  { id: 'F1', kind: 'chair', label: 'Communal table, north west', x: -1.975, z: 1.15, ry: S },
  { id: 'F2', kind: 'chair', label: 'Communal table, north middle', x: -0.575, z: 1.15, ry: S },
  { id: 'F3', kind: 'chair', label: 'Communal table, north east', x: 0.825, z: 1.15, ry: S },
  { id: 'F4', kind: 'chair', label: 'Communal table, south west', x: -1.975, z: 3.45, ry: N },
  { id: 'F5', kind: 'chair', label: 'Communal table, south middle', x: -0.575, z: 3.45, ry: N },
  { id: 'F6', kind: 'chair', label: 'Communal table, south east', x: 0.825, z: 3.45, ry: N },
  // G — the quiet nook, two desks side by side behind a screen
  { id: 'G1', kind: 'desk', label: 'Quiet nook, west desk', x: 6.8, z: 2.45, ry: N },
  { id: 'G2', kind: 'desk', label: 'Quiet nook, east desk', x: 9.0, z: 2.45, ry: N },
  // H — the lounge bench, with the shelf of books behind it
  { id: 'H1', kind: 'bench', label: 'Lounge bench, left', x: -7.5, z: 6.8, ry: N },
  { id: 'H2', kind: 'bench', label: 'Lounge bench, right', x: -6.1, z: 6.8, ry: N },
];

/* ------------------------------------------------------------------ *
 * The Slow Train.
 *
 * A 20 x 3.2 m coastal carriage, from its environment spec. The plan is
 * given on a normalised 20 x 7 grid; this is that grid resolved into
 * metres, with the one correction the spec's own text demands. Seven
 * width units across 3.2 m makes the central aisle 0.46 m, and page 03
 * asks for "1.0 m continuous clear central aisle" — so the aisle is set
 * at a metre and the two seating strips take the 1.1 m left either side.
 *
 * Six bays, two facing seats each. Bay centres land on the plan's zone
 * centres: grid x 5, 10 and 15, which is world x -5, 0 and +5.
 * ------------------------------------------------------------------ */

/** Half the carriage's length and width: the inner faces of the shell. */
export const TRAIN_HALF_X = 10;
export const TRAIN_HALF_Z = 1.6;
/** Where a seated person's centre line sits, each side of the aisle. */
const BAY_Z = 1.2;
/** Half the gap between two facing seats: table 0.55 plus a seat's depth. */
const BAY_DX = 0.665;

function bay(
  tag: string,
  name: string,
  cx: number,
  cz: number
): Seat[] {
  return [
    {
      id: `${tag}1`,
      kind: 'chair',
      label: `${name}, facing forward`,
      x: cx - BAY_DX,
      z: cz,
      ry: E,
      seatY: 0.47,
    },
    {
      id: `${tag}2`,
      kind: 'chair',
      label: `${name}, facing back`,
      x: cx + BAY_DX,
      z: cz,
      ry: W,
      seatY: 0.47,
    },
  ];
}

/**
 * Twelve seats, tagged A1-A2 through F1-F2 the way the spec's seat labels
 * are. A, B, C are the north window wall; D, E, F the south.
 */
export const TRAIN_SEATS: Seat[] = [
  ...bay('A', 'Bay A, north window', -5, -BAY_Z),
  ...bay('B', 'Bay B, north window', 0, -BAY_Z),
  ...bay('C', 'Bay C, north window', 5, -BAY_Z),
  ...bay('D', 'Bay D, south window', -5, BAY_Z),
  ...bay('E', 'Bay E, south window', 0, BAY_Z),
  ...bay('F', 'Bay F, south window', 5, BAY_Z),
];

export type LayoutId = 'library' | 'park' | 'bakery' | 'train';

export type Layout = {
  id: LayoutId;
  seats: Seat[];
  seatById: Record<string, Seat>;
  /** How far from the middle the player may walk. */
  bounds: { x: number; z: number };
  camBounds: { x: number; z: number; minY: number; maxY: number };
  /** Where a new arrival lands, and the yaw they land facing. */
  spawn: { x: number; z: number; yaw: number };
  /** Somewhere open, used when a seat's standing spot cannot be placed. */
  fallback: { x: number; z: number };
  /**
   * Named parts of the room, for the plan in the corner of the screen. One
   * ground-level view of a 32-unit park looks much like another, so the map
   * labels them rather than leaving five identical clumps of furniture.
   */
  places: { name: string; x: number; z: number }[];
};

function mkLayout(
  id: LayoutId,
  seats: Seat[],
  rest: Omit<Layout, 'id' | 'seats' | 'seatById'>
): Layout {
  return { id, seats, seatById: Object.fromEntries(seats.map((s) => [s.id, s])), ...rest };
}

export const LAYOUTS: Record<LayoutId, Layout> = {
  library: mkLayout('library', LIBRARY_SEATS, {
    bounds: { x: 9.4, z: 7.1 },
    // Wider and taller than the room, on purpose: the camera is allowed out
    // through the walls and up over the roof, and whichever panel it is
    // looking through fades out of its way.
    camBounds: { x: 13.5, z: 11.0, minY: 0.9, maxY: 8.0 },
    // Facing the shelves, with room behind for the orbit camera.
    spawn: { x: -1.5, z: 3.6, yaw: Math.PI },
    fallback: { x: -1.5, z: 2.6 },
    places: [
      { name: 'DESK', x: 6.5, z: 5.6 },
      { name: 'CAFE', x: 1.0, z: 5.8 },
      { name: 'CRAFT', x: 5.2, z: 2.4 },
      { name: 'STACKS', x: -5.0, z: -6.2 },
      { name: 'LOUNGE', x: -5.6, z: 5.4 },
    ],
  }),
  park: mkLayout('park', PARK_SEATS, {
    // The site plan's boundary is X +/-16, Z +/-13, less the fence itself.
    bounds: { x: 15.2, z: 12.3 },
    camBounds: { x: 15.6, z: 12.7, minY: 0.9, maxY: 7.6 },
    // Just inside the south gate, looking up the path at the oak.
    spawn: { x: 0, z: 11.2, yaw: Math.PI },
    fallback: { x: 0, z: 7.6 },
    places: [
      { name: 'PERGOLA', x: -9, z: -10.6 },
      { name: 'POND', x: 9, z: -11.2 },
      { name: 'CAFE', x: -9, z: 11.4 },
      { name: 'MEADOW', x: 9, z: 11.4 },
      { name: 'OAK', x: 0, z: -4.9 },
      { name: 'GATE', x: 0, z: 11.9 },
    ],
  }),
  bakery: mkLayout('bakery', BAKERY_SEATS, {
    // The walls are at 10 and 7.7, and these are those less the player's
    // own radius.
    bounds: { x: 9.4, z: 7.1 },
    // Out through the walls and over the roof. The ceiling is a one-sided
    // plane and a camera above it used to look down into a room with no
    // roof, which is why this was capped under it; it is faded out now
    // instead, along with whichever wall is in the way.
    camBounds: { x: 13.0, z: 10.5, minY: 0.9, maxY: 6.5 },
    // Just inside the door in the south wall, looking up the room at the
    // counter — which is the first thing the spec wants you to see.
    spawn: { x: -0.575, z: 6.4, yaw: Math.PI },
    fallback: { x: -0.575, z: 4.6 },
    places: [
      { name: 'KITCHEN', x: -6.0, z: -5.0 },
      { name: 'COUNTER', x: 0.85, z: -0.9 },
      { name: 'WINDOW', x: 7.35, z: -5.0 },
      { name: 'TABLES', x: -7.0, z: 1.7 },
      { name: 'COMMUNAL', x: -0.575, z: 2.3 },
      { name: 'NOOK', x: 7.9, z: 2.0 },
      { name: 'BOOKS', x: -7.0, z: 6.3 },
      { name: 'DOOR', x: -0.575, z: 6.8 },
    ],
  }),
  train: mkLayout('train', TRAIN_SEATS, {
    // The aisle is the only floor a player walks: half a metre each side of
    // the centre line, less the player's own radius, and the full length
    // between the two vestibule doors.
    bounds: { x: 9.3, z: 0.52 },
    // A dollhouse cutaway from the south-west, as page 03 asks. The camera
    // is allowed well outside the shell so the whole carriage can be seen
    // down its length, and whichever panel is in the way fades.
    camBounds: { x: 15.0, z: 9.0, minY: 0.8, maxY: 6.0 },
    // Standing in vestibule A, looking down the carriage.
    spawn: { x: -8.9, z: 0, yaw: E },
    fallback: { x: -7.4, z: 0 },
    places: [
      { name: 'VESTIBULE A', x: -9.0, z: 0 },
      { name: 'BAY A', x: -5, z: -1.2 },
      { name: 'BAY B', x: 0, z: -1.2 },
      { name: 'BAY C', x: 5, z: -1.2 },
      { name: 'BAY D', x: -5, z: 1.2 },
      { name: 'BAY E', x: 0, z: 1.2 },
      { name: 'BAY F', x: 5, z: 1.2 },
      { name: 'SERVICE', x: 9.0, z: 0 },
    ],
  }),
};

export function layoutOf(id: string | undefined): Layout {
  return LAYOUTS[id as LayoutId] ?? LAYOUTS.library;
}

/* ------------------------------ lighting ------------------------------ */

export type TimeOfDay = 'morning' | 'afternoon' | 'golden' | 'night';

/**
 * One time of day, as the renderer needs it. The design bible gives these as
 * relative numbers ("key 0.85; ambient 0.65; lamps off"); these are those
 * ratios resolved against the intensities the library room was already lit
 * with, so both rooms sit at the same exposure.
 */
export type LightPreset = {
  time: TimeOfDay;
  /** Sun elevation in degrees, and the compass bearing it comes from. */
  sunElev: number;
  sunBearing: number;
  sunColor: number;
  key: number;
  ambient: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  fillColor: number;
  fill: number;
  /** 0 turns every lantern and lamp off; 1 is full night lighting. */
  lantern: number;
  exposure: number;
};

export const PRESETS: Record<TimeOfDay, LightPreset> = {
  morning: {
    time: 'morning', sunElev: 38, sunBearing: 110, sunColor: 0xffeccd, key: 1.9,
    ambient: 0.4, hemiSky: 0xd4e6ff, hemiGround: 0x5c6a46, hemi: 0.72,
    fillColor: 0xc8dcff, fill: 0.46, lantern: 0, exposure: 1.0,
  },
  afternoon: {
    time: 'afternoon', sunElev: 62, sunBearing: 205, sunColor: 0xfff4de, key: 2.2,
    ambient: 0.44, hemiSky: 0xc4dcff, hemiGround: 0x62744c, hemi: 0.78,
    fillColor: 0xcfe0ff, fill: 0.5, lantern: 0, exposure: 0.98,
  },
  golden: {
    time: 'golden', sunElev: 14, sunBearing: 288, sunColor: 0xffb46b, key: 2.0,
    ambient: 0.38, hemiSky: 0xffd2a8, hemiGround: 0x4a3a52, hemi: 0.5,
    fillColor: 0xa8b0ff, fill: 0.34, lantern: 0.7, exposure: 1.06,
  },
  night: {
    // Moonlight, but legible moonlight. The first pass was dark enough that
    // the park was a silhouette: you could see the lanterns and little else,
    // and with everything in flat bands of colour the whole room fell into
    // the one darkest band. The sky and the colour temperature say night;
    // the levels are set so you can still read the ground you are walking on.
    time: 'night', sunElev: 52, sunBearing: 25, sunColor: 0xb6c8ff, key: 0.62,
    ambient: 0.46, hemiSky: 0x44548c, hemiGround: 0x232a3d, hemi: 0.58,
    fillColor: 0x8fa2e2, fill: 0.3, lantern: 1, exposure: 1.16,
  },
};

/* ------------------------------- themes ------------------------------- */

export type RoomLook = 'pixel' | 'storybook';

export type Theme = {
  id: string;
  name: string;
  blurb: string;
  layout: LayoutId;
  /**
   * How the room is drawn. 'pixel' is the library: shaded surfaces, pixel
   * textures, no outlines. 'storybook' is the park: flat bands of colour
   * inside a dark line, the way the reference art reads. One field, so a
   * room's whole art direction is one thing to change.
   */
  look: RoomLook;
  light: LightPreset;
  floor: number;
  rug: number;
  wall: number;
  wainscot: number;
  wood: number;
  wood2: number;
  sky: number[];
  fog: number;
  outside: 'sunset' | 'night' | 'rain' | 'morning' | 'snow';
  accent: number;
};

/**
 * The library's own lighting, from before there were presets: the numbers its
 * key light, hemisphere and fill were already built with. Keeping it as a
 * preset is what lets one code path light both rooms without the library
 * changing at all.
 */
const INDOOR: LightPreset = {
  time: 'afternoon', sunElev: 36, sunBearing: 215, sunColor: 0xffd9a8, key: 2.1,
  ambient: 0.3, hemiSky: 0xffe4bd, hemiGround: 0x3b2f40, hemi: 0.55,
  fillColor: 0xbcd0ff, fill: 0.5, lantern: 1, exposure: 1.12,
};

/**
 * The park's palette, straight off the material library page of the bible.
 * All four park rooms share it; only the light and the sky change with the
 * time of day.
 */
export const PARK_PALETTE = {
  grass: 0x7da051,
  leaf: 0xb4d178,
  path: 0xf6dfb2,
  oak: 0x9a6b44,
  rose: 0xeda1ad,
  lantern: 0xf7c766,
  plum: 0x55475f,
  water: 0x74b7b1,
  deepWood: 0x5c3d2c,
  linen: 0xfcefd8,
  wisteria: 0xb49fc4,
  nightSky: 0x2e2c48,
} as const;

/**
 * The Slow Train's locked colour contract: the sixteen tokens off page 02 of
 * its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule these are kept under — "use these codes verbatim
 * for large surfaces, not a similar named color... never regenerate the
 * palette". So nothing in the carriage picks a colour; everything names a
 * token, and the handful of values the spec defines on its own asset pages
 * (the food HEXes, the rust and tan of the luggage) are listed beside the
 * asset that uses them rather than mixed in here.
 */
export const TRAIN_PALETTE = {
  /** Primary wall / envelope. */
  wall: 0xf0e3c9,
  /** Secondary wall / panel. */
  panel: 0xa65e49,
  /** Floor base. */
  floor: 0x6d5141,
  /** Main wood / structural. */
  wood: 0x573a35,
  /** Furniture wood / secondary. */
  wood2: 0xb77e57,
  /** Metal / hardware. */
  metal: 0xb69a65,
  /** Main textile. */
  textile: 0x235c65,
  /** Secondary textile. */
  textile2: 0xd5b58b,
  /** Accent / focal. */
  accent: 0xc96950,
  /** Foliage / landscape. */
  leaf: 0x617d6b,
  /** Paper / ceramic light. */
  paper: 0xfff2d7,
  /** Deep shadow / outline. */
  shadow: 0x27343d,
  /** Exterior / sky. */
  sky: 0x86a8c2,
  /** Warm light emission. */
  warm: 0xffd8a0,
  /** Cool light emission. */
  cool: 0xc5dfed,
  /** UI focus / selection. */
  focus: 0x75d6df,
} as const;

function parkTheme(
  id: string,
  name: string,
  blurb: string,
  time: TimeOfDay,
  sky: number[],
  fog: number,
  outside: Theme['outside']
): Theme {
  return {
    id, name, blurb,
    layout: 'park',
    look: 'storybook',
    light: PRESETS[time],
    floor: PARK_PALETTE.path,
    rug: PARK_PALETTE.grass,
    wall: PARK_PALETTE.leaf,
    wainscot: PARK_PALETTE.plum,
    wood: PARK_PALETTE.oak,
    wood2: PARK_PALETTE.deepWood,
    sky, fog, outside,
    accent: time === 'night' ? PARK_PALETTE.lantern : PARK_PALETTE.rose,
  };
}

/**
 * The bakery's palette, the twelve colours off its spec's material page.
 * All five bakery rooms share it; only the light and the window change.
 */
export const BAKERY_DEFAULTS = {
  // Picked in the room with the colour panel, not off the spec's swatches:
  // pink walls, white tiles over grey grout, green woodwork, a deep red
  // oven. One palette for all five hours — only the light changes.
  vanilla: 0xeea0c9,
  butter: 0x47381a,
  blush: 0xf7f7f7,
  rose: 0xffa3a3,
  sage: 0x5ba467,
  mint: 0xaebcba,
  oak: 0xb38056,
  crust: 0x6a1601,
  cocoa: 0x6d564f,
  grout: 0x82807d,
  glass: 0xbfd6e3,
  ink: 0x5c4253,
  // The outline colour after dark, which is not the daytime one: ink on a
  // night-lit room reads as black holes between the shapes.
  inkNight: 0x3a3044,
  // The kitchen's metal. Three tones rather than the eight near-identical
  // greys this was built with, because eight pickers of the same grey is a
  // worse tool than three you can actually tell apart.
  steel: 0x616365,
  steelLight: 0xf7fafd,
  steelDark: 0x529dff,
  // Light. These are the colours of the lamps themselves, so they move the
  // whole room rather than one prop. The three that are a light's colour
  // rather than a surface's are lifted to a usable brightness where they
  // are used: see `tint` in bakery.ts.
  bulb: 0xfff1c8,
  lampDay: 0xd4c9a0,
  lampNight: 0x654e25,
  lampWarm: 0xffe6b8,
  ember: 0xa37652,
  ovenGlow: 0xfc811d,
  // The small things.
  chalkboard: 0x47271f,
  chalk: 0xf5f5f5,
  flour: 0xfff8e8,
  leaf2: 0x359711,
  leaf3: 0xb6c9a6,
  motes: 0xfff6e2,
  motesNight: 0xffe6b4,
} as const;

export type BakeryColorKey = keyof typeof BAKERY_DEFAULTS;

/**
 * The bakery's palette, live.
 *
 * Mutable on purpose, and the only mutable state in this file. The colour
 * panel in the game writes into it and rebuilds the room, which is what lets
 * a palette be chosen by eye in the room it is for, on the device it will be
 * looked at on, under each of the five lights — rather than by me picking
 * hex codes out of the air. Once a set is settled on it goes back into
 * `BAKERY_DEFAULTS` above and the panel is only a way to try the next one.
 */
export const BAKERY_PALETTE: Record<BakeryColorKey, number> = { ...BAKERY_DEFAULTS };

/** The panel's rows, grouped the way somebody would think about them. */
export const BAKERY_COLOR_GROUPS: {
  name: string;
  keys: { key: BakeryColorKey; label: string }[];
}[] = [
  {
    name: 'The room',
    keys: [
      { key: 'vanilla', label: 'Walls' },
      { key: 'grout', label: 'Floor grout' },
      { key: 'blush', label: 'Floor tiles, rugs' },
      { key: 'sage', label: 'Wainscot, screens' },
      { key: 'butter', label: 'Trim, counter tops' },
      { key: 'cocoa', label: 'Beams, skirting, legs' },
      { key: 'oak', label: 'Furniture' },
      { key: 'crust', label: 'Oven brick, door, pots' },
      { key: 'rose', label: 'Cushions, lamp shades' },
      { key: 'mint', label: 'Jars, bowls, cushions' },
      { key: 'glass', label: 'Window glass' },
      { key: 'ink', label: 'Outlines' },
      { key: 'inkNight', label: 'Outlines at night' },
    ],
  },
  {
    name: 'Kitchen metal',
    keys: [
      { key: 'steel', label: 'Bodies' },
      { key: 'steelLight', label: 'Tops, trays' },
      { key: 'steelDark', label: 'Taps, handles' },
    ],
  },
  {
    name: 'Light',
    keys: [
      { key: 'bulb', label: 'Bulbs' },
      { key: 'lampDay', label: 'Pendants by day' },
      { key: 'lampNight', label: 'Pendants at night' },
      { key: 'lampWarm', label: 'Desk and floor lamps' },
      { key: 'ember', label: 'Oven fire' },
      { key: 'ovenGlow', label: 'Oven light' },
    ],
  },
  {
    name: 'Details',
    keys: [
      { key: 'chalkboard', label: 'Chalkboards' },
      { key: 'chalk', label: 'Chalk' },
      { key: 'flour', label: 'Flour' },
      { key: 'leaf2', label: 'Leaves, mid' },
      { key: 'leaf3', label: 'Leaves, light' },
      { key: 'motes', label: 'Flour in the air' },
      { key: 'motesNight', label: 'Flour in the air, night' },
    ],
  },
];

/** Hex for one colour, in the `#rrggbb` an `<input type="color">` wants. */
export function bakeryColorHex(key: BakeryColorKey): string {
  return `#${BAKERY_PALETTE[key].toString(16).padStart(6, '0')}`;
}

/** Writes colours into the live palette. Unknown keys and bad values are ignored. */
export function setBakeryColors(next: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(next)) {
    if (!(key in BAKERY_DEFAULTS)) continue;
    const n =
      typeof value === 'number'
        ? value
        : typeof value === 'string'
          ? Number.parseInt(value.replace('#', ''), 16)
          : NaN;
    if (!Number.isFinite(n) || n < 0 || n > 0xffffff) continue;
    BAKERY_PALETTE[key as BakeryColorKey] = n;
  }
}

export function resetBakeryColors(): void {
  setBakeryColors(BAKERY_DEFAULTS);
}

/** Every colour that has been moved off its default. */
export function bakeryColorsChanged(): BakeryColorKey[] {
  return (Object.keys(BAKERY_DEFAULTS) as BakeryColorKey[]).filter(
    (k) => BAKERY_PALETTE[k] !== BAKERY_DEFAULTS[k]
  );
}

/**
 * The palette as the source it would be pasted back into.
 *
 * This is the whole point of the panel: you pick colours in the room, press
 * the button, and what comes out is the block that makes them permanent.
 */
export function bakeryColorsSource(): string {
  const keys = Object.keys(BAKERY_DEFAULTS) as BakeryColorKey[];
  const changed = bakeryColorsChanged();
  const lines = keys.map((k) => {
    const hex = BAKERY_PALETTE[k].toString(16).padStart(6, '0');
    const moved = BAKERY_PALETTE[k] !== BAKERY_DEFAULTS[k];
    return `  ${k}: 0x${hex},${moved ? ' // changed' : ''}`;
  });
  // The short list goes first, because most of the time only a few colours
  // have moved and a photograph of the top of the box is the whole message.
  const head = changed.length
    ? `// ${changed.length} changed\n${changed.map((k) => `// ${k} ${bakeryColorHex(k)}`).join('\n')}\n`
    : '// nothing changed yet\n';
  return `${head}BAKERY_DEFAULTS = {\n${lines.join('\n')}\n}`;
}

/** The spec's five hours, as light. Its tint is the key light's colour. */
export type BakeryHour = 'morning' | 'afternoon' | 'rain' | 'evening' | 'night';

const BAKERY_LIGHT: Record<BakeryHour, LightPreset> = {
  morning: {
    time: 'morning', sunElev: 24, sunBearing: 95, sunColor: 0xfff1d6, key: 1.75,
    ambient: 0.42, hemiSky: 0xffeedb, hemiGround: 0x5e4a42, hemi: 0.6,
    fillColor: 0xd2e2ff, fill: 0.42, lantern: 0.3, exposure: 1.04,
  },
  afternoon: {
    time: 'afternoon', sunElev: 48, sunBearing: 160, sunColor: 0xf3d4a7, key: 1.95,
    ambient: 0.44, hemiSky: 0xffe8c8, hemiGround: 0x5a4840, hemi: 0.64,
    fillColor: 0xcfe0ff, fill: 0.44, lantern: 0.22, exposure: 1.0,
  },
  rain: {
    // Flat grey daylight: the key light barely does anything, so the lamps
    // carry the room. It is the cosiest of the five on purpose.
    time: 'afternoon', sunElev: 60, sunBearing: 200, sunColor: 0xccd9dc, key: 0.95,
    ambient: 0.5, hemiSky: 0xd3dfe6, hemiGround: 0x4e4a4c, hemi: 0.6,
    fillColor: 0xc4d2e0, fill: 0.4, lantern: 0.8, exposure: 1.1,
  },
  evening: {
    time: 'golden', sunElev: 11, sunBearing: 268, sunColor: 0xe2bc9f, key: 1.3,
    ambient: 0.4, hemiSky: 0xffd8b4, hemiGround: 0x4a3a44, hemi: 0.52,
    fillColor: 0xb8b4ff, fill: 0.34, lantern: 1, exposure: 1.08,
  },
  night: {
    time: 'night', sunElev: 54, sunBearing: 20, sunColor: 0x8f93ae, key: 0.5,
    ambient: 0.42, hemiSky: 0x49548c, hemiGround: 0x262a3c, hemi: 0.5,
    fillColor: 0x8fa2e2, fill: 0.28, lantern: 1, exposure: 1.16,
  },
};

function bakeryTheme(
  id: string,
  name: string,
  blurb: string,
  hour: BakeryHour,
  sky: number[],
  fog: number,
  outside: Theme['outside']
): Theme {
  return {
    id, name, blurb,
    layout: 'bakery',
    look: 'storybook',
    light: BAKERY_LIGHT[hour],
    floor: BAKERY_PALETTE.grout,
    rug: BAKERY_PALETTE.blush,
    wall: BAKERY_PALETTE.vanilla,
    wainscot: BAKERY_PALETTE.sage,
    wood: BAKERY_PALETTE.oak,
    wood2: BAKERY_PALETTE.cocoa,
    sky, fog, outside,
    accent: BAKERY_PALETTE.rose,
  };
}

/** One theme per day, cycled by day number. Add a theme = add a new daily room. */
export const THEMES: Theme[] = [
  {
    id: 'library',
    name: 'The Old Library',
    blurb: 'Warm wood, tall shelves, a sunset through the glass.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x8a5a3b, rug: 0x86a62f, wall: 0x6a4a52, wainscot: 0x4a3038,
    wood: 0x8a5a3b, wood2: 0x5a3a28, sky: [0xffb46b, 0xff7a94, 0x4a3a6a],
    fog: 0x2a1f2d, outside: 'sunset', accent: 0xff5fa2,
  },
  {
    id: 'rainy',
    name: 'Rainy Reading Room',
    blurb: 'Grey light, rain on the windows, nobody in a hurry.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x6f5a4a, rug: 0x3f6069, wall: 0x50545e, wainscot: 0x343841,
    wood: 0x6f5a4a, wood2: 0x45362c, sky: [0x8fa3b0, 0x6d8392, 0x4a5a66],
    fog: 0x262c33, outside: 'rain', accent: 0x6fd3e0,
  },
  {
    id: 'cafe',
    name: 'Corner Study Cafe',
    blurb: 'Cream walls, coffee somewhere, morning on the street.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0xb08154, rug: 0x9a7b4f, wall: 0x8c6f62, wainscot: 0x5f4a42,
    wood: 0xa2744b, wood2: 0x6b4a30, sky: [0xffe6a8, 0xffc98a, 0xa8d8e8],
    fog: 0x3a2f2a, outside: 'morning', accent: 0xff8a4a,
  },
  bakeryTheme(
    'bakery-morning',
    'Buttercup Bakery — Morning',
    'First trays out of the oven, flour still in the air. Find a seat before the queue does.',
    'morning',
    [0xffe7c4, 0xffd9b0, 0xdceaf2],
    0x3b2e2a,
    'morning'
  ),
  bakeryTheme(
    'bakery-afternoon',
    'Buttercup Bakery — Afternoon',
    'Warm bread, a cup going cold beside you, the good light on the long table.',
    'afternoon',
    [0xf6e2b8, 0xf0cfa0, 0xcfe3ef],
    0x3a2d28,
    'morning'
  ),
  parkTheme(
    'park-morning',
    'Willow & Lantern Park — Morning',
    'A little fresh air, a warm cup, and one more page. Dew still on the grass.',
    'morning',
    [0xbfe3f5, 0x9fd0ee, 0xdcefe4],
    0x9ec3cf,
    'morning'
  ),
  {
    id: 'night',
    name: 'Midnight Shelves',
    blurb: 'Lamp light only. The quietest room of the week.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x4a3a46, rug: 0x33405c, wall: 0x332b42, wainscot: 0x241e2e,
    wood: 0x5a4450, wood2: 0x332530, sky: [0x1b2340, 0x2a2a52, 0x11162a],
    fog: 0x15121c, outside: 'night', accent: 0xa98cff,
  },
  parkTheme(
    'park-afternoon',
    'Willow & Lantern Park — Afternoon',
    'A little fresh air, a warm cup, and one more page. Shade under the oak.',
    'afternoon',
    [0xa8d8f0, 0x8cc6e8, 0xd8ecc8],
    0x8fb8cc,
    'morning'
  ),
  {
    id: 'garden',
    name: 'Greenhouse Desk',
    blurb: 'Plants everywhere, soft green light, slow afternoon.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x9a7a50, rug: 0x5f8a4a, wall: 0x6f7a5a, wainscot: 0x47523a,
    wood: 0x8a6a46, wood2: 0x56402c, sky: [0xd8f0a8, 0xa8d88a, 0x8ac0e0],
    fog: 0x2c3426, outside: 'morning', accent: 0x7ad06a,
  },
  parkTheme(
    'park-golden',
    'Willow & Lantern Park — Golden Hour',
    'A little fresh air, a warm cup, and one more page. Lanterns just coming on.',
    'golden',
    [0xffb46b, 0xf2849a, 0x6a5890],
    0x6c5570,
    'sunset'
  ),
  {
    id: 'snow',
    name: 'Snowed-In Cabin',
    blurb: 'Thick walls, white windows, warm socks implied.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x8a6245, rug: 0x9a4a4a, wall: 0x6a564a, wainscot: 0x443830,
    wood: 0x8a6245, wood2: 0x523c2c, sky: [0xe8f0f8, 0xc8daea, 0xa8bdd0],
    fog: 0x2e2a28, outside: 'snow', accent: 0xff7a7a,
  },
  parkTheme(
    'park-night',
    'Willow & Lantern Park — Night',
    'A little fresh air, a warm cup, and one more page. Lanterns, fireflies, crickets.',
    'night',
    [0x28263f, 0x312c4d, 0x16142a],
    0x1d1b30,
    'night'
  ),
  {
    id: 'dusk',
    name: 'Study Hall at Dusk',
    blurb: 'Long shadows, last light, everyone finishing one more page.',
    layout: 'library', look: 'pixel', light: INDOOR,
    floor: 0x7a5a42, rug: 0x6a4a6a, wall: 0x5a4a5e, wainscot: 0x3a2f3e,
    wood: 0x7a5a42, wood2: 0x4a3426, sky: [0xff9a7a, 0xb06a9a, 0x4a3a7a],
    fog: 0x241f2a, outside: 'sunset', accent: 0xffa8d8,
  },
  bakeryTheme(
    'bakery-rain',
    'Buttercup Bakery — Rainy Afternoon',
    'Rain on the glass, lamps on at three in the afternoon, nobody going anywhere.',
    'rain',
    [0xc9d8de, 0xb4c6d0, 0x9fb2be],
    0x33363a,
    'rain'
  ),
  bakeryTheme(
    'bakery-evening',
    'Buttercup Bakery — Evening',
    'Last of the pastries, the ovens off, every lamp in the place turned on.',
    'evening',
    [0xffb784, 0xe98f8f, 0x6d5a84],
    0x2e2430,
    'sunset'
  ),
  bakeryTheme(
    'bakery-night',
    'Buttercup Bakery — After Closing',
    'Shutters down, one lamp per table, and the whole bakery to study in.',
    'night',
    [0x2a2b42, 0x33304e, 0x18172c],
    0x1b1a26,
    'night'
  ),
  {
    id: 'train',
    name: 'The Slow Train — Rainy Coast',
    blurb:
      'A carriage converted to a study lounge. Rain on the glass, the coast going by, and nowhere to be until it stops.',
    layout: 'train',
    // Shaded, not outlined. The park and the bakery are drawn as flat
    // bands of colour inside a dark line, and on a cherry-and-brass
    // carriage that reads as a cartoon rather than as a train: the ink
    // turns every seat frame and window reveal into a thick black border.
    // This room wants falloff across a surface instead.
    look: 'pixel',
    /**
     * The spec's one default atmosphere, RAINY COAST, as a preset.
     *
     * Page 13 gives these as art-direction weights rather than as a time of
     * day: window light #C5DFED at 0.55, reading lamps #FFD8A0 at 0.60,
     * ceiling domes at 0.32 and ambient 0.32. They are carried across here
     * as-is. The key is cool and low because the only daylight is overcast
     * sea light through glass; the warmth in the carriage all comes from the
     * lamps, which is what keeps it cosy rather than bright.
     */
    light: {
      time: 'afternoon',
      sunElev: 26,
      sunBearing: 200,
      sunColor: TRAIN_PALETTE.cool,
      key: 0.55,
      ambient: 0.32,
      hemiSky: TRAIN_PALETTE.sky,
      hemiGround: TRAIN_PALETTE.shadow,
      hemi: 0.52,
      fillColor: TRAIN_PALETTE.warm,
      fill: 0.4,
      lantern: 0.6,
      // Deliberately under the other rooms'. The brief asks for restrained,
      // contrastive colour, and exposure is the one control that would undo
      // the whole palette by lifting every surface at once.
      exposure: 1.0,
    },
    floor: TRAIN_PALETTE.floor,
    // No loose rugs in the aisle, says page 04, so the rug role is the floor.
    rug: TRAIN_PALETTE.floor,
    wall: TRAIN_PALETTE.wall,
    wainscot: TRAIN_PALETTE.panel,
    wood: TRAIN_PALETTE.wood,
    wood2: TRAIN_PALETTE.wood2,
    // Overcast sea light: the sky token at the top, hazing down towards the
    // water. Atmosphere, not a surface, so it sits outside the locked set.
    sky: [0x8ea6b8, 0x9db2c0, 0xb3c4cd],
    fog: 0x6d8599,
    outside: 'rain',
    accent: TRAIN_PALETTE.accent,
  },
];

export const THEME_BY_ID: Record<string, Theme> = Object.fromEntries(
  THEMES.map((t) => [t.id, t])
);

/** The four park rooms, in the order they are posted. */
export const PARK_THEME_IDS = [
  'park-morning',
  'park-afternoon',
  'park-golden',
  'park-night',
] as const;

/** The five bakery rooms, in the order they are posted. */
export const BAKERY_THEME_IDS = [
  'bakery-morning',
  'bakery-afternoon',
  'bakery-rain',
  'bakery-evening',
  'bakery-night',
] as const;

export function layoutForTheme(theme: Theme): Layout {
  return LAYOUTS[theme.layout];
}

/** The seat list a given post is drawn from and validated against. */
export function seatsForTheme(themeId: string | undefined): Seat[] {
  const t = themeId ? THEME_BY_ID[themeId] : undefined;
  return LAYOUTS[t?.layout ?? 'library'].seats;
}

/** Day number since epoch -> theme, so each day's post gets the next room. */
export function themeForDay(dayKey: string): Theme {
  const n = Number(dayKey.replace(/-/g, ''));
  const days = Math.floor(Date.UTC(
    Math.floor(n / 10000),
    Math.floor((n % 10000) / 100) - 1,
    n % 100
  ) / 86400000);
  return THEMES[((days % THEMES.length) + THEMES.length) % THEMES.length]!;
}

export function dayKeyFor(d: Date): string {
  return [
    d.getUTCFullYear(),
    String(d.getUTCMonth() + 1).padStart(2, '0'),
    String(d.getUTCDate()).padStart(2, '0'),
  ].join('-');
}
