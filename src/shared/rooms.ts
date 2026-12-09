import { customLayout, starterDesign, FLOOR_COLORS, TRIM_COLORS, WALL_COLORS, type CustomDesign } from './custom';

export type SeatKind =
  | 'desk'
  | 'chair'
  | 'bench'
  | 'armchair'
  | 'stool'
  | 'cushion'
  | 'booth';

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
  /**
   * Where page 09's refreshments rest: the two world points on the
   * surface this seat eats off, and that surface's height.
   *
   * Both points are written out rather than derived from the seat's
   * yaw, because the surfaces are all different sizes and all already
   * have a lamp, a notebook or a book stack on them. A rule that put a
   * mug 0.15 m to the sitter's right would put four of them inside
   * something. These are the gaps that are actually free.
   *
   * Only the lodge fills this in. A seat without it takes no tray.
   */
  rest?: { y: number; drink: [number, number]; snack: [number, number] };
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

/**
 * The carriage is drawn in the spec's metres and then set down this much
 * larger.
 *
 * Page 03 describes a real carriage: a 0.47 m seat, a 0.74 m table, a
 * 2.6 m roof. The study buddies are not people. They are knee-high
 * animals living in rooms whose desks already stand at 1.14 m, and in a
 * carriage at true human size they towered over the seats they were
 * supposed to be sitting in. So every length the spec gives is kept and
 * multiplied by this one number: the proportions are exactly the plan's,
 * and only the unit changes.
 */
export const TRAIN_SCALE = 1.5;
/** Short, because every number in this section is written through it. */
const SC = TRAIN_SCALE;

/** Half the carriage's length and width: the inner faces of the shell. */
export const TRAIN_HALF_X = 10 * SC;
export const TRAIN_HALF_Z = 1.6 * SC;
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
      kind: 'booth',
      label: `${name}, facing forward`,
      x: (cx - BAY_DX) * SC,
      z: cz * SC,
      ry: E,
      seatY: 0.47 * SC,
    },
    {
      id: `${tag}2`,
      kind: 'booth',
      label: `${name}, facing back`,
      x: (cx + BAY_DX) * SC,
      z: cz * SC,
      ry: W,
      seatY: 0.47 * SC,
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

/* ------------------------------------------------------------------ *
 * Fern & Bloom Greenhouse.
 *
 * A 16 x 12 m conservatory from its environment spec: glass roof on sage
 * iron, pale limestone paving, raised planting beds, a circulating
 * fountain in the middle and sixteen study seats around it.
 *
 * The plan on page 03 is given on a 16 x 12 grid with its origin at the
 * top-left of the north wall. This is that grid resolved into metres and
 * recentred on the room, so grid (gx, gz) is world (gx - 8, gz - 6):
 * north is -Z, south (the camera side, and the door) is +Z.
 * ------------------------------------------------------------------ */

/**
 * The greenhouse is drawn in the spec's metres and then set down this
 * much larger, for the same reason the carriage is — see TRAIN_SCALE.
 *
 * Page 05 is a room of real furniture: a 0.75 m desk, a 0.86 m chair
 * whose seat pad is about 0.45 m off the floor. The study buddies are
 * knee-high animals who sit at 0.66 in the library, under a table top at
 * 1.12 — a 0.46 m drop from top to cushion. At 1.5x the greenhouse gives
 * 1.125 and 0.675, the same 0.45 drop, so a buddy dropped into one of
 * these chairs has the desk at its chest exactly as it does next door.
 * Every length on every page is kept and multiplied by this one number:
 * the proportions are the spec's and only the unit changes.
 */
export const GREENHOUSE_SCALE = 1.5;
/** Short, because every number in this section is written through it. */
const GH = GREENHOUSE_SCALE;

/** Half the conservatory, inner faces: 16 m by 12 m. */
export const GH_HALF_X = 8 * GH;
export const GH_HALF_Z = 6 * GH;

/**
 * Seat anchors, zone by zone, in the plan's own metres before scaling.
 *
 * Page 03 fixes the counts: window desks 4, shared table 6, quiet benches
 * 4, flower nook 2 — sixteen usable seats and no others. Each is a
 * cushion centre, not a standing spot; voxel.ts works the approach out
 * from the colliders once the furniture is built.
 */
export const GREENHOUSE_SEATS: Seat[] = [
  // 04 Window desks, zone (0,4) 4x5: four desks down the west glazing,
  // each sitter facing out into the garden beds.
  { id: 'W01', kind: 'desk', label: 'Window desk, north end', x: -7.0 * GH, z: -1.4 * GH, ry: W, seatY: 0.66 },
  { id: 'W02', kind: 'desk', label: 'Window desk, second', x: -7.0 * GH, z: -0.2 * GH, ry: W, seatY: 0.66 },
  { id: 'W03', kind: 'desk', label: 'Window desk, third', x: -7.0 * GH, z: 1.0 * GH, ry: W, seatY: 0.66 },
  { id: 'W04', kind: 'desk', label: 'Window desk, south end', x: -7.0 * GH, z: 2.2 * GH, ry: W, seatY: 0.66 },
  // 06 Shared table, zone (11,4) 5x5: 3.3 m of pale timber with three
  // chairs a side, the long axis north-south so everyone at it can see
  // the fountain.
  { id: 'S01', kind: 'chair', label: 'Shared table, west side north', x: 4.35 * GH, z: -0.6 * GH, ry: E, seatY: 0.675 },
  { id: 'S02', kind: 'chair', label: 'Shared table, west side middle', x: 4.35 * GH, z: 0.5 * GH, ry: E, seatY: 0.675 },
  { id: 'S03', kind: 'chair', label: 'Shared table, west side south', x: 4.35 * GH, z: 1.6 * GH, ry: E, seatY: 0.675 },
  { id: 'S04', kind: 'chair', label: 'Shared table, east side north', x: 6.05 * GH, z: -0.6 * GH, ry: W, seatY: 0.675 },
  { id: 'S05', kind: 'chair', label: 'Shared table, east side middle', x: 6.05 * GH, z: 0.5 * GH, ry: W, seatY: 0.675 },
  { id: 'S06', kind: 'chair', label: 'Shared table, east side south', x: 6.05 * GH, z: 1.6 * GH, ry: W, seatY: 0.675 },
  // 08 Quiet benches, zone (5,9) 6x3: two benches of two, backs to the
  // room and desks against the south glazing. Page 03 asks for an
  // independent approach, and facing out is what gives them one — you
  // walk up behind the bench instead of across anybody's desk.
  { id: 'Q01', kind: 'bench', label: 'Quiet bench, west pair left', x: -1.98 * GH, z: 4.6 * GH, ry: S, seatY: 0.675 },
  { id: 'Q02', kind: 'bench', label: 'Quiet bench, west pair right', x: -1.22 * GH, z: 4.6 * GH, ry: S, seatY: 0.675 },
  { id: 'Q03', kind: 'bench', label: 'Quiet bench, east pair left', x: 1.22 * GH, z: 4.6 * GH, ry: S, seatY: 0.675 },
  { id: 'Q04', kind: 'bench', label: 'Quiet bench, east pair right', x: 1.98 * GH, z: 4.6 * GH, ry: S, seatY: 0.675 },
  // 09 Flower nook, zone (12,10) 4x2: two wicker chairs either side of
  // the glazed side table, both looking back up the room.
  { id: 'N01', kind: 'armchair', label: 'Flower nook, west chair', x: 5.25 * GH, z: 5.3 * GH, ry: N, seatY: 0.63 },
  { id: 'N02', kind: 'armchair', label: 'Flower nook, east chair', x: 6.95 * GH, z: 5.3 * GH, ry: N, seatY: 0.63 },
];

/* ------------------------------------------------------------------ *
 * Snowfall Lodge.
 *
 * A 16 x 12 m alpine reading lodge, from its environment spec. Page 03
 * gives the plan on a 16 x 12 grid with the origin at the top-left,
 * north at the back and east on the right; this is that grid resolved
 * into world coordinates, where x = gridX - 8 and z = gridY - 6. So the
 * room runs x -8..8 and z -6..6 in the spec's own metres, with north at
 * -Z and east at +X, which is where the hearth and the picture windows
 * land.
 * ------------------------------------------------------------------ */

/**
 * The lodge is drawn in the spec's metres and then set down this much
 * larger, for the same reason the carriage is.
 *
 * Page 05 gives a 0.9 m study chair, which is a chair with its seat at
 * about 0.45 m. The study buddies are knee-high animals who sit at 0.65
 * in every other room in this game, and dropped onto a true-scale chair
 * they hang twenty centimetres over the cushion. So every length the
 * spec gives is kept and multiplied by this one number: 0.45 x 1.45 is
 * 0.65, the proportions stay exactly the plan's, and only the unit
 * changes.
 */
export const LODGE_SCALE = 1.45;
/** Short, because every number in this section is written through it. */
const LS = LODGE_SCALE;

/** Half the lodge: 16 m east-west, 12 m north-south, inner faces. */
export const LODGE_HALF_X = 8 * LS;
export const LODGE_HALF_Z = 6 * LS;

/**
 * Seat heights, in the spec's metres, read off the furniture page rather
 * than guessed: a 0.9 m chair seats at 0.45, a 0.85 m sofa at 0.42.
 */
/*
 * Measured off what client/lodge.ts actually builds, not assumed.
 *
 * Every one of these was a guess at the spec's nominal seat height, and
 * every piece of furniture in the room builds a cushion stack on top of
 * its frame -- so the player was seated below the surface they were
 * sitting on, worst of all in the alcove at a tenth of a metre under. A
 * padded chair genuinely sits higher than a bare one, so the two get
 * their own constant rather than being forced to agree.
 */
const SEAT_SOFA = 0.437 * LS;
const SEAT_ARM = 0.447 * LS;
/** F02 bare: timber deck plus the wool pad. */
const SEAT_CHAIR = 0.48 * LS;
/** F04 / F09: the same chair with page 06's cranberry cushion on it. */
const SEAT_PADDED = 0.541 * LS;
const SEAT_ALCOVE = 0.51 * LS;

/**
 * Twenty usable seats, zone by zone, exactly the count page 03 gives:
 * 4 hearth lounge, 4 window desks, 6 long study table, 2 reading alcove,
 * 4 quiet desks. The fireplace, the cocoa station and the entry carry no
 * seats, as the plan says.
 *
 * The plan's seat dots are schematic — page 03 says so itself, "colored
 * boxes show zones rather than exact furniture footprints" — so each
 * seat is placed where the furniture text puts it inside its zone, not
 * where the diagram's row of circles falls.
 */
export const LODGE_SEATS: Seat[] = [
  // 02 Hearth lounge: the sofa and the two cranberry armchairs, turned
  // in towards the fire with their backs to the x = -3 walkway.
  { id: 'sofa1', kind: 'bench', label: 'Lounge sofa, hearth side', x: -6.3 * LS, z: 1.6 * LS, ry: N, seatY: SEAT_SOFA, rest: { y: 0.710 * LS, drink: [-6.37 * LS, 1.46 * LS], snack: [-6.37 * LS, 1.74 * LS] } },
  { id: 'sofa2', kind: 'bench', label: 'Lounge sofa, room side', x: -4.7 * LS, z: 1.6 * LS, ry: N, seatY: SEAT_SOFA, rest: { y: 0.480 * LS, drink: [-5.06 * LS, 0.84 * LS], snack: [-5.26 * LS, 0.84 * LS] } },
  { id: 'arm1', kind: 'armchair', label: 'Cranberry armchair, west of the fire', x: -6.9 * LS, z: -0.5 * LS, ry: 2.9, seatY: SEAT_ARM, rest: { y: 0.480 * LS, drink: [-5.72 * LS, 0.33 * LS], snack: [-5.93 * LS, 0.33 * LS] } },
  { id: 'arm2', kind: 'armchair', label: 'Cranberry armchair, east of the fire', x: -3.95 * LS, z: -0.5 * LS, ry: -2.84, seatY: SEAT_ARM, rest: { y: 0.480 * LS, drink: [-5.07 * LS, 0.37 * LS], snack: [-5.28 * LS, 0.37 * LS] } },
  // 04 Window desks: a run of four 1 m slabs under the north picture
  // window, every seat facing out into the snow.
  { id: 'win1', kind: 'chair', label: 'Window desk, first', x: 6.95 * LS, z: -5.4 * LS, ry: E, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [7.76 * LS, -5.53 * LS], snack: [7.76 * LS, -5.23 * LS] } },
  { id: 'win2', kind: 'chair', label: 'Window desk, second', x: 6.95 * LS, z: -4.4 * LS, ry: E, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [7.76 * LS, -4.53 * LS], snack: [7.76 * LS, -4.23 * LS] } },
  { id: 'win3', kind: 'chair', label: 'Window desk, third', x: 6.95 * LS, z: -3.4 * LS, ry: E, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [7.76 * LS, -3.53 * LS], snack: [7.76 * LS, -3.23 * LS] } },
  { id: 'win4', kind: 'chair', label: 'Window desk, fourth', x: 6.95 * LS, z: -2.4 * LS, ry: E, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [7.76 * LS, -2.53 * LS], snack: [7.76 * LS, -2.23 * LS] } },
  // 05 Long study table: 3.3 m of pale spruce in the middle of the room,
  // three chairs a side.
  { id: 'tbl1', kind: 'chair', label: 'Long table, north west', x: -0.6 * LS, z: -0.95 * LS, ry: S, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [-0.86 * LS, -0.44 * LS], snack: [-0.6 * LS, -0.44 * LS] } },
  { id: 'tbl2', kind: 'chair', label: 'Long table, north middle', x: 0.5 * LS, z: -0.95 * LS, ry: S, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [0.14 * LS, -0.44 * LS], snack: [0.4 * LS, -0.44 * LS] } },
  { id: 'tbl3', kind: 'chair', label: 'Long table, north east', x: 1.6 * LS, z: -0.95 * LS, ry: S, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [1.46 * LS, -0.44 * LS], snack: [1.72 * LS, -0.44 * LS] } },
  { id: 'tbl4', kind: 'chair', label: 'Long table, south west', x: -0.6 * LS, z: 0.95 * LS, ry: N, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [-0.86 * LS, 0.44 * LS], snack: [-0.6 * LS, 0.44 * LS] } },
  { id: 'tbl5', kind: 'chair', label: 'Long table, south middle', x: 0.5 * LS, z: 0.95 * LS, ry: N, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [0.44 * LS, 0.44 * LS], snack: [0.7 * LS, 0.44 * LS] } },
  { id: 'tbl6', kind: 'chair', label: 'Long table, south east', x: 1.6 * LS, z: 0.95 * LS, ry: N, seatY: SEAT_CHAIR, rest: { y: 0.752 * LS, drink: [1.6 * LS, 0.44 * LS], snack: [1.86 * LS, 0.44 * LS] } },
  // 06 Reading alcove: a 1.3 m niche off the east wall, two seats facing
  // back into the room over their lap desks.
  { id: 'alc1', kind: 'bench', label: 'Reading alcove, north seat', x: 7.45 * LS, z: 1.6 * LS, ry: W, seatY: SEAT_ALCOVE, rest: { y: 0.760 * LS, drink: [6.86 * LS, 1.445 * LS], snack: [6.86 * LS, 1.755 * LS] } },
  { id: 'alc2', kind: 'bench', label: 'Reading alcove, south seat', x: 7.45 * LS, z: 2.4 * LS, ry: W, seatY: SEAT_ALCOVE, rest: { y: 0.760 * LS, drink: [6.86 * LS, 2.245 * LS], snack: [6.86 * LS, 2.555 * LS] } },
  // 08 Quiet desks: four along the south wall, low dividers between.
  { id: 'quiet1', kind: 'chair', label: 'Quiet desk, first', x: -0.6 * LS, z: 4.95 * LS, ry: S, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [-0.73 * LS, 5.4 * LS], snack: [-0.47 * LS, 5.4 * LS] } },
  { id: 'quiet2', kind: 'chair', label: 'Quiet desk, second', x: 1.1 * LS, z: 4.95 * LS, ry: S, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [0.97 * LS, 5.4 * LS], snack: [1.23 * LS, 5.4 * LS] } },
  { id: 'quiet3', kind: 'chair', label: 'Quiet desk, third', x: 2.8 * LS, z: 4.95 * LS, ry: S, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [2.67 * LS, 5.4 * LS], snack: [2.93 * LS, 5.4 * LS] } },
  { id: 'quiet4', kind: 'chair', label: 'Quiet desk, fourth', x: 4.5 * LS, z: 4.95 * LS, ry: S, seatY: SEAT_PADDED, rest: { y: 0.752 * LS, drink: [4.37 * LS, 5.4 * LS], snack: [4.63 * LS, 5.4 * LS] } },
];

/* --------------------- the underwater observatory --------------------- */

/**
 * The observatory is built in true metres: OBS_SCALE is 1.
 *
 * Every other room multiplies its plan through by 1.45-1.5, because those
 * plans were drawn before the avatar was, and a 1.2 m study buddy standing
 * in a literal hall read as a doll in a gymnasium. Scaling the room up made
 * the furniture match the animal.
 *
 * This room goes the other way on purpose. The brief asks for a small,
 * compact, closed and cosy place to study in, and page 11 of the spec fixes
 * the characters at 1.15-1.45 m -- which is what the avatar already is at
 * its own 0.74 scale. So the metres on the page are the metres in the
 * world: the furniture is the size pages 05-06 say, and a sitting animal is
 * the size of a sitting animal.
 */
export const OBS_SCALE = 1;

/**
 * Half the observatory: 12 m east-west, 9 m north-south, inner faces.
 *
 * Page 03 draws a 16 x 12 m footprint and calls it "a conceptual zone map,
 * not a construction drawing"; page 18 says to validate it against the game
 * before locking the technical defaults. Validated against this game it is
 * too big: 192 m2 of floor for 18 seats is a concourse, the far wall is
 * 16 m from the near one, and the brief for the room is explicitly a
 * compact, closed, cosy study space.
 *
 * So the eight zones of page 03 are all here, in the same relative
 * positions and with every piece of furniture at the exact dimensions
 * pages 05-06 give -- packed into 108 m2 instead of 192. Nothing is
 * shrunk; the aisles between zones are, from the plan's 1.0-1.2 m grid
 * gaps to 0.9-2.3 m of real walking room measured piece to piece.
 */
export const OBS_HALF_X = 6;
export const OBS_HALF_Z = 4.5;

/**
 * Seat heights, measured off what client/observatory.ts builds rather than
 * guessed from the overall heights on page 05.
 *
 * F04 is a .85 m chair whose woven pad tops out at .45; F06 is a .9 m
 * armchair that page 05 calls "low profile", so its cushion sits lower than
 * a dining chair's rather than higher.
 */
const OBS_CHAIR = 0.45;
const OBS_ARM = 0.42;

/**
 * Eighteen usable study seats, exactly the count page 03 gives: 4 at the
 * panoramic desks, 2 in the viewing lounge, 6 at the shared study table,
 * 2 at the side viewing desks and 4 at the quiet desks. Reception, the
 * reference shelves, the staff corner and the dry entry carry no seats,
 * as the plan says.
 *
 * Page 03's own coloured boxes are "allocation zones, not literal furniture
 * footprints", so each seat is placed where pages 05-06 put its furniture
 * inside its zone rather than on the diagram's row of dots -- which, for
 * zone 03, would have stood four chairs several metres back from the glass
 * they are named after.
 *
 * The origin is the middle of the room, +x east and +z south.
 */
export const OBSERVATORY_SEATS: Seat[] = [
  // 03 Panoramic desks: four F03 desks in a row under the north glazing,
  // every seat facing out through the two main view panels.
  { id: 'pan1', kind: 'chair', label: 'Panoramic desk, first', x: 1.75, z: -3.45, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [1.45, -4.12], snack: [2.05, -4.12] } },
  { id: 'pan2', kind: 'chair', label: 'Panoramic desk, second', x: 2.85, z: -3.45, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [2.55, -4.12], snack: [3.15, -4.12] } },
  { id: 'pan3', kind: 'chair', label: 'Panoramic desk, third', x: 3.95, z: -3.45, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [3.65, -4.12], snack: [4.25, -4.12] } },
  { id: 'pan4', kind: 'chair', label: 'Panoramic desk, fourth', x: 5.05, z: -3.45, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [4.75, -4.12], snack: [5.35, -4.12] } },
  // 04 Viewing lounge: the two coral armchairs either side of the low
  // table, turned to the west panel.
  { id: 'lounge1', kind: 'armchair', label: 'Viewing armchair, north', x: -5.2, z: -1.2, ry: W, seatY: OBS_ARM, rest: { y: 0.45, drink: [-5.47, -0.6], snack: [-5.23, -0.6] } },
  { id: 'lounge2', kind: 'armchair', label: 'Viewing armchair, south', x: -5.2, z: 0.6, ry: W, seatY: OBS_ARM, rest: { y: 0.45, drink: [-5.47, 0.0], snack: [-5.23, 0.0] } },
  // 05 Shared study: 3.2 m of ivory top in the middle of the room, three
  // chairs a side.
  { id: 'share1', kind: 'chair', label: 'Shared table, north west', x: -2.0, z: -0.7, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-2.26, -0.16], snack: [-1.74, -0.16] } },
  { id: 'share2', kind: 'chair', label: 'Shared table, north middle', x: -0.9, z: -0.7, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-1.16, -0.16], snack: [-0.64, -0.16] } },
  { id: 'share3', kind: 'chair', label: 'Shared table, north east', x: 0.2, z: -0.7, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-0.06, -0.16], snack: [0.46, -0.16] } },
  { id: 'share4', kind: 'chair', label: 'Shared table, south west', x: -2.0, z: 1.3, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-2.26, 0.76], snack: [-1.74, 0.76] } },
  { id: 'share5', kind: 'chair', label: 'Shared table, south middle', x: -0.9, z: 1.3, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-1.16, 0.76], snack: [-0.64, 0.76] } },
  { id: 'share6', kind: 'chair', label: 'Shared table, south east', x: 0.2, z: 1.3, ry: N, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-0.06, 0.76], snack: [0.46, 0.76] } },
  // 06 Side viewing desks: two F07 desks on the east wall, each at its own
  // small side panel, set back so neither blocks the aisle.
  { id: 'side1', kind: 'chair', label: 'Side viewing desk, north', x: 5.0, z: 0.5, ry: E, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [5.6, 0.24], snack: [5.6, 0.76] } },
  { id: 'side2', kind: 'chair', label: 'Side viewing desk, south', x: 5.0, z: 1.8, ry: E, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [5.6, 1.54], snack: [5.6, 2.06] } },
  // 08 Quiet desks: four along the south wall, approached from the north
  // as page 06 asks.
  { id: 'quiet1', kind: 'chair', label: 'Quiet desk, first', x: -1.1, z: 3.53, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [-1.4, 4.18], snack: [-0.8, 4.18] } },
  { id: 'quiet2', kind: 'chair', label: 'Quiet desk, second', x: 0.3, z: 3.53, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [0.0, 4.18], snack: [0.6, 4.18] } },
  { id: 'quiet3', kind: 'chair', label: 'Quiet desk, third', x: 1.7, z: 3.53, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [1.4, 4.18], snack: [2.0, 4.18] } },
  { id: 'quiet4', kind: 'chair', label: 'Quiet desk, fourth', x: 3.1, z: 3.53, ry: S, seatY: OBS_CHAIR, rest: { y: 0.75, drink: [2.8, 4.18], snack: [3.4, 4.18] } },
];

/* ------------------------------------------------------------------ *
 * Strawberry Scoop ice cream parlour.
 *
 * A retro soda-fountain parlour, from its environment spec. Page 03
 * gives the plan on a 16 x 12 grid with the origin at the north-west
 * corner, north at the back and east on the right. Two things are this
 * build's rather than the plan's, and both are deliberate:
 *
 * 1. The footprint is 10 x 7.4 m, not 16 x 12. Page 03 calls the plan
 *    "a conceptual zone map, not literal furniture footprints" and page
 *    18 repeats it ("not a construction drawing"); what it actually
 *    fixes is the zone list, the seat counts and 1.2 m clear primary
 *    routes. 192 square metres for twenty seats left aisles three and
 *    four metres wide, and rendered it is worse than it sounds: the
 *    study buddies are knee-high, so a plan drawn for people reads at
 *    double size to them and the first build came out a tiled hall
 *    with the furniture pushed to its edges. So every furniture
 *    dimension on pages 05-06 is kept exactly, the back bar goes
 *    behind the fountain counter where a soda fountain actually puts
 *    it, and the slack between the zones is taken out, down to routes
 *    of 1.2 m or better. The zone order -- service north,
 *    street glazing east, booths west, shared table centre, quiet desks
 *    south, entry south-west -- is the plan's.
 *
 * 2. The street frontage is the east wall, with the door in the south
 *    wall near its west end. Page 03 asks for a "southwest entry" and
 *    puts the window desks in the north-east and the stool counter on
 *    the east, so the glazing and the door are on two different
 *    elevations: this is that corner shop.
 *
 * So world x = (gridX / 16) * 14.5 - 7.25 in spirit, but the numbers
 * below are laid out from the furniture outwards rather than scaled off
 * the grid, which is what keeps the aisles honest.
 * ------------------------------------------------------------------ */

/**
 * The parlour is drawn in the spec's metres and then set down this much
 * larger, for exactly the reason the lodge is: page 05's .84 m study
 * chair is a chair with its pad at about .45 m, and the study buddies
 * are knee-high animals who sit at 0.65 in every other room. 0.45 x
 * 1.45 is 0.65, so proportions stay the plan's and only the unit moves.
 */
export const PARLOUR_SCALE = 1.45;
/** Short, because every number in this section is written through it. */
const PQS = PARLOUR_SCALE;

/** Half the parlour, inner faces: 10 m east-west, 7.4 m north-south. */
export const PARLOUR_HALF_X = 5.0 * PQS;
export const PARLOUR_HALF_Z = 3.7 * PQS;

/**
 * The twenty study anchors, zone by zone, in the spec's own metres
 * before scaling. Page 03 fixes the counts: window desks 4, booths 4,
 * shared table 6, counter stools 2, quiet desks 4. Page 18 wants
 * "exactly 20 reservable study anchors", and staff positions are not
 * among them -- nothing behind the service counter is a seat.
 */
export const PARLOUR_SEATS: Seat[] = [
  // 03 Window desks: four F03 desks down the street glazing, each
  // sitter facing out through the east windows under the awning.
  { id: 'W01', kind: 'desk', label: 'Window desk, north end', x: 4.1 * PQS, z: -2.3 * PQS, ry: E, seatY: 0.65 },
  { id: 'W02', kind: 'desk', label: 'Window desk, second', x: 4.1 * PQS, z: -1.2 * PQS, ry: E, seatY: 0.65 },
  { id: 'W03', kind: 'desk', label: 'Window desk, third', x: 4.1 * PQS, z: -0.1 * PQS, ry: E, seatY: 0.65 },
  { id: 'W04', kind: 'desk', label: 'Window desk, south end', x: 4.1 * PQS, z: 1.0 * PQS, ry: E, seatY: 0.65 },
  // 04 Pastel booths: two F06 benches facing each other across one F07
  // table, against the west wall. Two positions a bench, four in all.
  { id: 'B01', kind: 'bench', label: 'Booth, north bench west', x: -4.55 * PQS, z: -0.15 * PQS, ry: S, seatY: 0.667 },
  { id: 'B02', kind: 'bench', label: 'Booth, north bench east', x: -3.75 * PQS, z: -0.15 * PQS, ry: S, seatY: 0.667 },
  { id: 'B03', kind: 'bench', label: 'Booth, south bench west', x: -4.55 * PQS, z: 1.15 * PQS, ry: N, seatY: 0.667 },
  { id: 'B04', kind: 'bench', label: 'Booth, south bench east', x: -3.75 * PQS, z: 1.15 * PQS, ry: N, seatY: 0.667 },
  // 05 Shared study: 3.2 m of cream laminate in the middle of the room,
  // three F04 chairs a side, the long axis east-west.
  { id: 'S01', kind: 'chair', label: 'Shared table, north side west', x: -1.0 * PQS, z: -0.775 * PQS, ry: S, seatY: 0.65 },
  { id: 'S02', kind: 'chair', label: 'Shared table, north side middle', x: 0.1 * PQS, z: -0.775 * PQS, ry: S, seatY: 0.65 },
  { id: 'S03', kind: 'chair', label: 'Shared table, north side east', x: 1.2 * PQS, z: -0.775 * PQS, ry: S, seatY: 0.65 },
  { id: 'S04', kind: 'chair', label: 'Shared table, south side west', x: -1.0 * PQS, z: 0.975 * PQS, ry: N, seatY: 0.65 },
  { id: 'S05', kind: 'chair', label: 'Shared table, south side middle', x: 0.1 * PQS, z: 0.975 * PQS, ry: N, seatY: 0.65 },
  { id: 'S06', kind: 'chair', label: 'Shared table, south side east', x: 1.2 * PQS, z: 0.975 * PQS, ry: N, seatY: 0.65 },
  // 06 Counter stools: the pair at the east study counter, well south of
  // the food prep, both looking out at the street.
  { id: 'C01', kind: 'stool', label: 'Study counter, north stool', x: 3.95 * PQS, z: 2.2 * PQS, ry: E, seatY: 0.914 },
  { id: 'C02', kind: 'stool', label: 'Study counter, south stool', x: 3.95 * PQS, z: 3.0 * PQS, ry: E, seatY: 0.914 },
  // 08 Quiet desks: four individual F10 desks along the south wall, each
  // with its own task lamp, approached from the room behind.
  { id: 'Q01', kind: 'desk', label: 'Quiet desk, west end', x: -1.225 * PQS, z: 2.88 * PQS, ry: S, seatY: 0.65 },
  { id: 'Q02', kind: 'desk', label: 'Quiet desk, second', x: 0.075 * PQS, z: 2.88 * PQS, ry: S, seatY: 0.65 },
  { id: 'Q03', kind: 'desk', label: 'Quiet desk, third', x: 1.375 * PQS, z: 2.88 * PQS, ry: S, seatY: 0.65 },
  { id: 'Q04', kind: 'desk', label: 'Quiet desk, east end', x: 2.675 * PQS, z: 2.88 * PQS, ry: S, seatY: 0.65 },
];

/* ------------------------------------------------------------------ *
 * The Paper Corner.
 *
 * A 16 x 12 m Japanese-inspired stationery shop on an overcast morning,
 * from its environment spec. Page 03's plan is a 16 x 12 grid measured
 * from the north-west corner; everything below is that plan with the
 * origin moved to the middle of the room, so a spec coordinate (sx, sz)
 * becomes (sx - 8, sz - 6) and then takes the scale.
 * ------------------------------------------------------------------ */

/**
 * The shop is drawn in the spec's metres and then set down this much
 * larger, for the reason the lodge and the carriage are.
 *
 * Page 05 gives a 0.84 m chair, a 0.75 m desk and a 0.46 m stool: real
 * furniture for real people. The study buddies are not people, and at
 * true human size they sit with the desk at eye level. 1.45 is the
 * lodge's number and it is kept here deliberately, so a player walking
 * from one room to the other finds chairs at the same height: 0.45 x
 * 1.45 is 0.65, which is the chair the rest of the game already uses.
 *
 * Every length on pages 04-08 is kept and multiplied by this one
 * number, so the proportions are exactly the plan's and only the unit
 * changes.
 */
export const PAPER_SCALE = 1.45;
/** Short, because every number in this section is written through it. */
const PCS = PAPER_SCALE;

/**
 * Half the shop: 12 m east-west, 8 m north-south, inner faces.
 *
 * Page 03 heads its plan "16 x 12 m conceptual footprint", and this is
 * 12 x 8. The reduction is deliberate and it is the plan's own licence:
 * page 03 calls the coloured boxes "allocation zones, not literal
 * furniture footprints", and page 18 closes with "The floor plan is a
 * conceptual zone map, not a construction drawing. Validate
 * implementation against the existing game before locking the technical
 * defaults."
 *
 * Validated against the game, 16 x 12 is a hall. Every piece of
 * furniture on pages 05 and 06 is built at the exact dimensions given
 * and all eighteen seats are here; what came out is the empty floor
 * between them, which at the original footprint left four metres of
 * bare boards between the craft table and the quiet desks. The spec's
 * one hard circulation rule -- "Keep 1.2 m clear primary routes" -- is
 * still met everywhere, and the narrowest route in the room is 1.64 m.
 *
 * The shop is meant to feel like a corner shop. A 3.2 m ceiling over
 * 96 m2 reads as one; over 192 m2 it reads as a supermarket.
 */
export const PAPER_HALF_X = 6 * PCS;
export const PAPER_HALF_Z = 4 * PCS;

/** Page 04 A06: a 3.2 m ivory plaster ceiling. Low, which is the cosiness. */
export const PAPER_CEIL = 3.2 * PCS;

/**
 * Seat heights in the spec's metres, read off the furniture page and off
 * what client/paper.ts actually builds, not guessed. Every piece stacks a
 * cushion or a pad on its frame, and a value a few centimetres low sinks
 * the animal into the seat.
 */
/** F04 study chair: 0.84 m overall, oak frame plus the butter-yellow pad. */
const SEAT_STUDY = 0.45 * PCS;
/** F06 journal armchair: 0.9 m overall, deeper cushion so it sits lower. */
const SEAT_JOURNAL = 0.42 * PCS;
/** F08 pen-test stool: 0.46 m, the round blue cushion is the whole seat. */
const SEAT_STOOL = 0.46 * PCS;

/**
 * Eighteen usable seats, zone by zone, exactly the count page 03 gives:
 * 4 letter desks, 2 journal lounge, 6 craft table, 2 pen testing,
 * 4 quiet writing desks. The paper wall, the checkout and the entry rack
 * carry no seats, as the plan says.
 *
 * Page 03 says its own dots are schematic -- "Colored boxes indicate
 * allocation zones, not literal furniture footprints" -- so each seat is
 * placed where pages 05-06 put its furniture inside its zone, not where
 * the diagram's row of circles falls.
 */
export const PAPER_SEATS: Seat[] = [
  // 03 Letter desks: four F03 desks against the east glass, every seat
  // facing out into the street. Page 05 calls them "window side".
  { id: 'letter1', kind: 'chair', label: 'Letter desk, by the north end', x: 4.85 * PCS, z: -3.3 * PCS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter2', kind: 'chair', label: 'Letter desk, second', x: 4.85 * PCS, z: -2.3 * PCS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter3', kind: 'chair', label: 'Letter desk, third', x: 4.85 * PCS, z: -1.3 * PCS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter4', kind: 'chair', label: 'Letter desk, by the counter', x: 4.85 * PCS, z: -0.3 * PCS, ry: E, seatY: SEAT_STUDY },
  // 04 Journal lounge: two F06 armchairs turned in towards the low table
  // between them, backs to the west wall's panelling.
  { id: 'journal1', kind: 'armchair', label: 'Journal armchair, north side', x: -4.9 * PCS, z: -0.95 * PCS, ry: S, seatY: SEAT_JOURNAL },
  { id: 'journal2', kind: 'armchair', label: 'Journal armchair, south side', x: -4.9 * PCS, z: 0.95 * PCS, ry: N, seatY: SEAT_JOURNAL },
  // 05 Craft study table: 3.1 m of light oak in the middle of the shop,
  // three chairs a side, the tool tray down the centre line.
  { id: 'craft1', kind: 'chair', label: 'Craft table, north west', x: -1.05 * PCS, z: -1.05 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft2', kind: 'chair', label: 'Craft table, north middle', x: 0, z: -1.05 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft3', kind: 'chair', label: 'Craft table, north east', x: 1.05 * PCS, z: -1.05 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft4', kind: 'chair', label: 'Craft table, south west', x: -1.05 * PCS, z: 1.05 * PCS, ry: N, seatY: SEAT_STUDY },
  { id: 'craft5', kind: 'chair', label: 'Craft table, south middle', x: 0, z: 1.05 * PCS, ry: N, seatY: SEAT_STUDY },
  { id: 'craft6', kind: 'chair', label: 'Craft table, south east', x: 1.05 * PCS, z: 1.05 * PCS, ry: N, seatY: SEAT_STUDY },
  // 06 Pen testing: two stools at the east counter, page 06's own wall.
  { id: 'pen1', kind: 'stool', label: 'Pen testing counter, north stool', x: 4.95 * PCS, z: 1.2 * PCS, ry: E, seatY: SEAT_STOOL },
  { id: 'pen2', kind: 'stool', label: 'Pen testing counter, south stool', x: 4.95 * PCS, z: 2.0 * PCS, ry: E, seatY: SEAT_STOOL },
  // 08 Quiet writing desks: four along the south wall under the
  // shopfront, each with its own lamp. Page 06 says approach from north.
  { id: 'quiet1', kind: 'chair', label: 'Quiet writing desk, first', x: -2.2 * PCS, z: 2.94 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet2', kind: 'chair', label: 'Quiet writing desk, second', x: -0.75 * PCS, z: 2.94 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet3', kind: 'chair', label: 'Quiet writing desk, third', x: 0.7 * PCS, z: 2.94 * PCS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet4', kind: 'chair', label: 'Quiet writing desk, fourth', x: 2.15 * PCS, z: 2.94 * PCS, ry: S, seatY: SEAT_STUDY },
];

/* ------------------------------------------------------------------ *
 * The Willow Library.
 *
 * Dark academia on a rainy afternoon, from its environment spec. Like the
 * lodge it is drawn in the spec's metres and set down larger, for the
 * same reason: page 05's study chair seats at 0.45 m and the study
 * buddies sit at 0.65, so every length is multiplied by one number and
 * the proportions stay the spec's.
 *
 * One deliberate departure, recorded here because everything below
 * depends on it: page 03 gives a 16 x 12 m footprint, and this room is
 * built at 13 x 10 m. The player asked for a room that is not too big --
 * realistic and cosy to study in -- and at 16 x 12 x 1.45 the shell would
 * be 23 world units across, a third larger than the original library.
 * Every asset keeps the count and the dimensions pages 04-08 give, every
 * zone keeps its place on the plan relative to the others, and only the
 * empty floor between them is taken in. 13 x 10 x 1.45 is 18.9 x 14.5,
 * which is the original library's own size.
 * ------------------------------------------------------------------ */

export const WILLOW_SCALE = 1.45;
const WS = WILLOW_SCALE;

/** Half the library's inner footprint, in the spec's metres. */
export const WILLOW_IX = 6.5;
export const WILLOW_IZ = 5;

/*
 * Seat heights, measured off what client/willow.ts builds: the study and
 * carrel chairs share one frame with its cushion top at 0.47 m, the
 * tufted armchairs and the fireplace chairs sit at 0.45.
 */
const W_CHAIR = 0.47 * WS;
const W_ARM = 0.45 * WS;

/**
 * Eighteen usable seats, zone by zone as page 03 counts them: 4 window
 * desks, 2 reading nook, 6 long study table, 2 fireplace lounge, 4 quiet
 * carrels. The stacks, the librarian and the entry carry none.
 */
export const WILLOW_SEATS: Seat[] = [
  // 05 Long study table, 3.6 m of walnut in the middle of the room: three
  // chairs a side.
  { id: 'tbl1', kind: 'chair', label: 'Long table, north west', x: -1.2 * WS, z: -1.4 * WS, ry: S, seatY: W_CHAIR },
  { id: 'tbl2', kind: 'chair', label: 'Long table, north middle', x: 0, z: -1.4 * WS, ry: S, seatY: W_CHAIR },
  { id: 'tbl3', kind: 'chair', label: 'Long table, north east', x: 1.2 * WS, z: -1.4 * WS, ry: S, seatY: W_CHAIR },
  { id: 'tbl4', kind: 'chair', label: 'Long table, south west', x: -1.2 * WS, z: 0.2 * WS, ry: N, seatY: W_CHAIR },
  { id: 'tbl5', kind: 'chair', label: 'Long table, south middle', x: 0, z: 0.2 * WS, ry: N, seatY: W_CHAIR },
  { id: 'tbl6', kind: 'chair', label: 'Long table, south east', x: 1.2 * WS, z: 0.2 * WS, ry: N, seatY: W_CHAIR },
  // 03 Window desks: four under the two northern arched windows on the
  // east wall, every chair facing the rain.
  { id: 'win1', kind: 'chair', label: 'Window desk, first', x: 5.63 * WS, z: -4.2 * WS, ry: E, seatY: W_CHAIR },
  { id: 'win2', kind: 'chair', label: 'Window desk, second', x: 5.63 * WS, z: -3.1 * WS, ry: E, seatY: W_CHAIR },
  { id: 'win3', kind: 'chair', label: 'Window desk, third', x: 5.63 * WS, z: -2.0 * WS, ry: E, seatY: W_CHAIR },
  { id: 'win4', kind: 'chair', label: 'Window desk, fourth', x: 5.63 * WS, z: -0.9 * WS, ry: E, seatY: W_CHAIR },
  // 04 Reading nook: two tufted armchairs against the west wall.
  { id: 'nook1', kind: 'armchair', label: 'Reading nook, north armchair', x: -5.95 * WS, z: -1.75 * WS, ry: E, seatY: W_ARM },
  { id: 'nook2', kind: 'armchair', label: 'Reading nook, south armchair', x: -5.95 * WS, z: 0.35 * WS, ry: E, seatY: W_ARM },
  // 06 Fireplace lounge: two green chairs angled in at the hearth from
  // either side, so neither stands in front of it.
  { id: 'hearth1', kind: 'armchair', label: 'Fireplace chair, north', x: 4.5 * WS, z: 0.2 * WS, ry: 0.865, seatY: W_ARM },
  { id: 'hearth2', kind: 'armchair', label: 'Fireplace chair, south', x: 4.5 * WS, z: 2.5 * WS, ry: Math.PI - 0.865, seatY: W_ARM },
  // 08 Quiet carrels: four along the south wall, each facing its own
  // cork-lined partition.
  { id: 'carrel1', kind: 'chair', label: 'Quiet carrel 1', x: -1.5 * WS, z: 4.1 * WS, ry: S, seatY: W_CHAIR },
  { id: 'carrel2', kind: 'chair', label: 'Quiet carrel 2', x: -0.5 * WS, z: 4.1 * WS, ry: S, seatY: W_CHAIR },
  { id: 'carrel3', kind: 'chair', label: 'Quiet carrel 3', x: 0.5 * WS, z: 4.1 * WS, ry: S, seatY: W_CHAIR },
  { id: 'carrel4', kind: 'chair', label: 'Quiet carrel 4', x: 1.5 * WS, z: 4.1 * WS, ry: S, seatY: W_CHAIR },
];

export type LayoutId =
  | 'library'
  | 'park'
  | 'train'
  | 'greenhouse'
  | 'lodge'
  | 'observatory'
  | 'petal'
  | 'teahouse'
  | 'parlour'
  | 'paper'
  | 'vinyl'
  | 'willow'
  | 'custom';

/* ------------------------------------------------------------------ *
 * Petal & Stem Flower Shop.
 *
 * A 16 x 12 m neighbourhood florist with a quiet botanical study
 * corner, from its environment spec. Page 03 gives the plan on a 16 x 12
 * grid measured from the north-west corner; this is that grid resolved
 * into world coordinates, where x = gridX - 8 and z = gridY - 6. North
 * is -Z and east is +X, which is where the back wall and the plant-side
 * tables land, and the camera's fixed three-quarter view comes in from
 * the south-west.
 * ------------------------------------------------------------------ */

/**
 * The shop is drawn in the spec's metres and then set down this much
 * larger, for the same reason the conservatory and the lodge are.
 *
 * Page 05 gives a 0.85 m study chair, which is a chair with its seat at
 * about 0.43 m. The study buddies are knee-high animals who sit at 0.65
 * in every other room in this game, and dropped onto a true-scale chair
 * they hang twenty centimetres over the cushion. 0.43 x 1.5 is 0.65, so
 * every length the spec gives is kept and multiplied by this one
 * number: the proportions stay exactly page 03's and only the unit
 * changes.
 */
export const PETAL_SCALE = 1.5;
/** Short, because every number in this section is written through it. */
const PS = PETAL_SCALE;

/** Half the shop, inner faces: 16 m east-west, 12 m north-south. */
export const PETAL_HALF_X = 8 * PS;
export const PETAL_HALF_Z = 6 * PS;

/**
 * Seat anchors, zone by zone, in the plan's own metres before scaling.
 *
 * Page 03 fixes the counts and no others: window desks 4, botanical
 * lounge 2, shared study 6, plant-side tables 2, quiet desks 4 —
 * eighteen usable seats, with the wrapping bench excluded as staff-only.
 *
 * Where page 03's diagram and its text disagree, the text wins, as the
 * project's rules require. The diagram draws zone 03's four seat dots
 * along the zone's *southern* edge, which would face the sitters back
 * into the room; the text calls them "window desks" with a "clear
 * window sightline" (F04, page 05). So the desks stand against the
 * north glazing and the sitters face north, out into the rain, and the
 * dots are read as the seat count rather than as seat positions — which
 * is what page 03 itself says they are ("18 seat markers, not NPCs...
 * colored boxes indicate allocation zones, not literal furniture
 * footprints").
 */
export const PETAL_SEATS: Seat[] = [
  // 03 Window desks, zone (11,0) 5x4: four desks along the north
  // glazing, each sitter looking out at the wet street.
  { id: 'W01', kind: 'desk', label: 'Window desk, west end', x: 3.8 * PS, z: -5.0 * PS, ry: N, seatY: 0.65 },
  { id: 'W02', kind: 'desk', label: 'Window desk, second', x: 4.95 * PS, z: -5.0 * PS, ry: N, seatY: 0.65 },
  { id: 'W03', kind: 'desk', label: 'Window desk, third', x: 6.1 * PS, z: -5.0 * PS, ry: N, seatY: 0.65 },
  { id: 'W04', kind: 'desk', label: 'Window desk, east end', x: 7.25 * PS, z: -5.0 * PS, ry: N, seatY: 0.65 },
  // 04 Botanical lounge, zone (0,4) 4x4: two dusty-rose lounge chairs
  // either side of the low table, as F07 asks ("facing low table").
  { id: 'L01', kind: 'armchair', label: 'Lounge chair, north', x: -6.0 * PS, z: -1.0 * PS, ry: S, seatY: 0.7 },
  { id: 'L02', kind: 'armchair', label: 'Lounge chair, south', x: -6.0 * PS, z: 1.0 * PS, ry: N, seatY: 0.7 },
  // 05 Shared study, zone (5,4) 5x4: F06's 3.2 m of pale oak with three
  // chairs a side, long axis east-west so the table sits across the
  // middle of the room rather than blocking the central aisle.
  //
  // Set at the southern end of its zone rather than the middle of it.
  // Centred, it left four clear metres of tile between the table and
  // the quiet desks, and a 16 x 12 m shop with a void down the middle
  // reads as a hall. Page 03 asks for 1.2 m clear routes; this leaves
  // better than two, and the zone still contains the whole table.
  { id: 'S01', kind: 'chair', label: 'Shared table, north side west', x: -1.6 * PS, z: -0.2 * PS, ry: S, seatY: 0.65 },
  { id: 'S02', kind: 'chair', label: 'Shared table, north side middle', x: -0.5 * PS, z: -0.2 * PS, ry: S, seatY: 0.65 },
  { id: 'S03', kind: 'chair', label: 'Shared table, north side east', x: 0.6 * PS, z: -0.2 * PS, ry: S, seatY: 0.65 },
  { id: 'S04', kind: 'chair', label: 'Shared table, south side west', x: -1.6 * PS, z: 1.7 * PS, ry: N, seatY: 0.65 },
  { id: 'S05', kind: 'chair', label: 'Shared table, south side middle', x: -0.5 * PS, z: 1.7 * PS, ry: N, seatY: 0.65 },
  { id: 'S06', kind: 'chair', label: 'Shared table, south side east', x: 0.6 * PS, z: 1.7 * PS, ry: N, seatY: 0.65 },
  // 06 Plant-side tables, zone (12,5) 4x4: two single desks against the
  // east glazing, each with its own included chair (F08).
  { id: 'P01', kind: 'desk', label: 'Plant-side desk, north', x: 7.0 * PS, z: 0.2 * PS, ry: E, seatY: 0.65 },
  { id: 'P02', kind: 'desk', label: 'Plant-side desk, south', x: 7.0 * PS, z: 2.0 * PS, ry: E, seatY: 0.65 },
  // 08 Quiet desks, zone (5,10) 6x2: four thin-drawer desks along the
  // south wall. F09 fixes both the wall and the approach — "south;
  // approach north" — so you walk up behind each chair from the aisle.
  { id: 'Q01', kind: 'desk', label: 'Quiet desk, west end', x: -2.25 * PS, z: 5.05 * PS, ry: S, seatY: 0.65 },
  { id: 'Q02', kind: 'desk', label: 'Quiet desk, second', x: -0.75 * PS, z: 5.05 * PS, ry: S, seatY: 0.65 },
  { id: 'Q03', kind: 'desk', label: 'Quiet desk, third', x: 0.75 * PS, z: 5.05 * PS, ry: S, seatY: 0.65 },
  { id: 'Q04', kind: 'desk', label: 'Quiet desk, east end', x: 2.25 * PS, z: 5.05 * PS, ry: S, seatY: 0.65 },
];


/* ------------------------ The Floating Teahouse ----------------------- */

/**
 * The teahouse is laid out in the spec's own metres and then scaled up,
 * the way the carriage, the conservatory and the lodge are: the avatar
 * is a chunky 0.74-scaled animal rather than a 1.8 m human, so a room
 * built at literal metres seats it like doll's furniture.
 */
export const TEAHOUSE_SCALE = 1.2;
/** Short, because every number in this section is written through it. */
const TH = TEAHOUSE_SCALE;

/**
 * Half the pavilion: a 10 x 8 m deck.
 *
 * Page 03 draws its zone plan on a 16 x 12 m footprint and in the same
 * breath calls that plan "a conceptual zone map, not a construction
 * drawing". Built at 16 x 12 the pavilion came out as a hall — eighteen
 * seats pushed to the walls with forty square metres of bare cedar in
 * the middle of every frame — which is the opposite of what this room
 * was commissioned as. The footprint is cut to 10 x 8 — in three
 * passes, each after looking at the last — the zones keep the order
 * and the adjacencies page 03 gives them, the aisles between them stay
 * at the 1.2 m it asks for, and everything else the spec fixes —
 * eighteen seats, the furniture dimensions, the counts, the palette —
 * is unchanged.
 */
export const TEAHOUSE_HALF_X = 5 * TH;
export const TEAHOUSE_HALF_Z = 4 * TH;

/**
 * Coordinates in this section are the pavilion's own metres, measured
 * from the middle of the deck: x east, z south, exactly as
 * client/teahouse.ts builds them. Reading a seat back against the model
 * is then a division, not a reconstruction.
 */
const t = (v: number): number => v * TH;

/**
 * Seat heights, measured off what client/teahouse.ts actually builds
 * rather than guessed from the furniture page.
 *
 * Three of the five zones seat on the floor, which is the thing this
 * room does that no other room does: a zabuton is 9 cm of cotton on a
 * 5 cm tatami mat, so the sitter's weight goes at 14 cm, not at the
 * 20 cm the shared cushion default assumes.
 */
/** F06 zabuton on a tatami mat: 0.05 mat + 0.09 cushion. */
const SEAT_ZABUTON = 0.142 * TH;
/** F07 tatami lounge chair: a padded seat pan on the mat. */
const SEAT_LOUNGE = 0.207 * TH;
/** F04 standard chair: a 0.43 frame plus the muted teal cushion. */
const SEAT_CHAIR_TH = 0.476 * TH;
/** F08 verandah chair: the same chair without the cushion. */
const SEAT_VERANDAH = 0.44 * TH;

/**
 * Eighteen usable study seats, zone by zone, exactly the count page 03
 * gives: 4 pond-view desks, 2 tatami lounge, 6 low shared tables, 2
 * verandah tables, 4 quiet tatami desks. Zones 01, 02 and 07 — tea
 * prep, tea service and the shoe entry — carry no seats, as it says.
 *
 * Page 03 calls its own dots schematic ("18 seat markers, not NPCs.
 * Colored boxes indicate allocation zones, not literal furniture
 * footprints"), and page 05 says where the furniture actually goes.
 * Where the two disagree the text wins, per the project's rule: the
 * four pond-view desks are strung along the east glazing because F03
 * says "east glazing", not along the bottom edge of zone 03 where the
 * diagram draws them.
 */
export const TEAHOUSE_SEATS: Seat[] = [
  // 03 Pond-view desks: four raised cedar desks against the east
  // glazing, every seat facing out over the koi.
  { id: 'pond1', kind: 'desk', label: 'Pond-view desk, first', x: t(4.025), z: t(-3.3), ry: E, seatY: SEAT_CHAIR_TH },
  { id: 'pond2', kind: 'desk', label: 'Pond-view desk, second', x: t(4.025), z: t(-2.35), ry: E, seatY: SEAT_CHAIR_TH },
  { id: 'pond3', kind: 'desk', label: 'Pond-view desk, third', x: t(4.025), z: t(-1.4), ry: E, seatY: SEAT_CHAIR_TH },
  { id: 'pond4', kind: 'desk', label: 'Pond-view desk, fourth', x: t(4.025), z: t(-0.45), ry: E, seatY: SEAT_CHAIR_TH },
  // 04 Tatami lounge: two low-backed floor chairs either side of the
  // small tea table, in the bay behind the west screens.
  { id: 'lounge1', kind: 'cushion', label: 'Tatami lounge, north chair', x: t(-3.9), z: t(-0.9), ry: S, seatY: SEAT_LOUNGE },
  { id: 'lounge2', kind: 'cushion', label: 'Tatami lounge, south chair', x: t(-3.9), z: t(0.9), ry: N, seatY: SEAT_LOUNGE },
  // 05 Low shared tables: two 1.5 m tables side by side in the middle
  // of the room, three zabuton each — two on the north side, one on
  // the south, which is how three cushions fit a 1.5 x 0.75 m table
  // without anybody sitting on a corner.
  { id: 'share1', kind: 'cushion', label: 'Shared table one, north left', x: t(-1.7), z: t(-1.1), ry: S, seatY: SEAT_ZABUTON },
  { id: 'share2', kind: 'cushion', label: 'Shared table one, north right', x: t(-0.9), z: t(-1.1), ry: S, seatY: SEAT_ZABUTON },
  { id: 'share3', kind: 'cushion', label: 'Shared table one, south', x: t(-1.3), z: t(0.26), ry: N, seatY: SEAT_ZABUTON },
  { id: 'share4', kind: 'cushion', label: 'Shared table two, north left', x: t(0.2), z: t(-1.1), ry: S, seatY: SEAT_ZABUTON },
  { id: 'share5', kind: 'cushion', label: 'Shared table two, north right', x: t(1.0), z: t(-1.1), ry: S, seatY: SEAT_ZABUTON },
  { id: 'share6', kind: 'cushion', label: 'Shared table two, south', x: t(0.6), z: t(0.26), ry: N, seatY: SEAT_ZABUTON },
  // 06 Verandah tables: two small cedar tables on the open east deck,
  // each with its chair turned to the rail and the pond beyond it.
  { id: 'veranda1', kind: 'chair', label: 'Verandah table, north', x: t(3.47), z: t(1.9), ry: E, seatY: SEAT_VERANDAH },
  { id: 'veranda2', kind: 'chair', label: 'Verandah table, south', x: t(3.47), z: t(3.1), ry: E, seatY: SEAT_VERANDAH },
  // 08 Quiet tatami desks: a run of four low desks along the south
  // wall, approached from the north, with two shoji dividers between.
  { id: 'quiet1', kind: 'cushion', label: 'Quiet tatami desk, first', x: t(-1.875), z: t(3.085), ry: S, seatY: SEAT_ZABUTON },
  { id: 'quiet2', kind: 'cushion', label: 'Quiet tatami desk, second', x: t(-0.625), z: t(3.085), ry: S, seatY: SEAT_ZABUTON },
  { id: 'quiet3', kind: 'cushion', label: 'Quiet tatami desk, third', x: t(0.625), z: t(3.085), ry: S, seatY: SEAT_ZABUTON },
  { id: 'quiet4', kind: 'cushion', label: 'Quiet tatami desk, fourth', x: t(1.875), z: t(3.085), ry: S, seatY: SEAT_ZABUTON },
];

/* ---------------------- Vinyl & Velvet Record Shop --------------------- */

/**
 * The record shop is drawn in its spec's metres and set down this much
 * larger, as the teahouse is: the study buddies are chunky animals, and a
 * 0.47 m chair at true scale seats them like doll's furniture.
 */
export const VINYL_SCALE = 1.2;
const VS = VINYL_SCALE;
const v = (n: number): number => n * VS;

/**
 * Half the shop, inner faces: 11 x 8.5 m.
 *
 * Page 03 draws a 16 x 12 m footprint and calls it "a conceptual zone
 * map, not a construction drawing", with "1.0 m grid gaps [that] are not
 * final aisle widths". Built at 16 x 12 a neighbourhood record shop is a
 * warehouse, and this room was commissioned to be small and cozy. So the
 * plan is compressed to 11 x 8.5: every zone keeps page 03's order and
 * neighbours, the primary routes keep the 1.2 m page 03 asks for, and the
 * counts, furniture dimensions and palette are unchanged.
 */
export const VINYL_HALF_X = 5.5 * VS;
export const VINYL_HALF_Z = 4.25 * VS;

/** F05 desk chair: a 0.44 m frame and its 4.5 cm teal pad. */
const SEAT_VV_CHAIR = 0.485 * VS;
/** F07 velvet armchair: the cushion crown. */
const SEAT_VV_ARM = 0.47 * VS;
/** F08 booth seat: a padded 0.5 m stool pan. */
const SEAT_VV_BOOTH = 0.475 * VS;

/**
 * Eighteen usable seats, page 03's counts exactly: 4 window desks, 2
 * lounge armchairs, 6 at the shared table, 2 headphone booths, 4 quiet
 * desks. Zones 01, 02 and 07 (bins, till, entry display) carry none.
 *
 * Coordinates are the shop's own metres from its middle, x east and z
 * south, exactly as client/vinyl.ts builds them; `v()` scales them.
 * Where page 03's dots and the furniture pages disagree the text wins:
 * F04 puts the window desks on the "east glass side", so the four
 * sitters face east into the rain rather than along the zone's edge.
 */
export const VINYL_SEATS: Seat[] = [
  // 03 Window desks: four F04 desks against the east glazing.
  { id: 'window1', kind: 'desk', label: 'Window desk, first', x: v(4.62), z: v(-3.5), ry: E, seatY: SEAT_VV_CHAIR },
  { id: 'window2', kind: 'desk', label: 'Window desk, second', x: v(4.62), z: v(-2.45), ry: E, seatY: SEAT_VV_CHAIR },
  { id: 'window3', kind: 'desk', label: 'Window desk, third', x: v(4.62), z: v(-1.4), ry: E, seatY: SEAT_VV_CHAIR },
  { id: 'window4', kind: 'desk', label: 'Window desk, fourth', x: v(4.62), z: v(-0.35), ry: E, seatY: SEAT_VV_CHAIR },
  // 04 Listening lounge: two F07 velvet armchairs angled to the table.
  { id: 'lounge1', kind: 'armchair', label: 'Velvet armchair, north', x: v(-4.45), z: v(-0.55), ry: S + 0.42, seatY: SEAT_VV_ARM },
  { id: 'lounge2', kind: 'armchair', label: 'Velvet armchair, south', x: v(-4.45), z: v(1.25), ry: N - 0.42, seatY: SEAT_VV_ARM },
  // 05 Shared study: F06's 3.2 m walnut table, three places a side.
  { id: 'shared1', kind: 'chair', label: 'Shared table, north west', x: v(-0.85), z: v(-0.41), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'shared2', kind: 'chair', label: 'Shared table, north middle', x: v(0.2), z: v(-0.41), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'shared3', kind: 'chair', label: 'Shared table, north east', x: v(1.25), z: v(-0.41), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'shared4', kind: 'chair', label: 'Shared table, south west', x: v(-0.85), z: v(1.11), ry: N, seatY: SEAT_VV_CHAIR },
  { id: 'shared5', kind: 'chair', label: 'Shared table, south middle', x: v(0.2), z: v(1.11), ry: N, seatY: SEAT_VV_CHAIR },
  { id: 'shared6', kind: 'chair', label: 'Shared table, south east', x: v(1.25), z: v(1.11), ry: N, seatY: SEAT_VV_CHAIR },
  // 06 Headphone booths: two F08 booths on the east wall.
  { id: 'booth1', kind: 'desk', label: 'Headphone booth, north', x: v(4.47), z: v(1.15), ry: E, seatY: SEAT_VV_BOOTH },
  { id: 'booth2', kind: 'desk', label: 'Headphone booth, south', x: v(4.47), z: v(2.35), ry: E, seatY: SEAT_VV_BOOTH },
  // 08 Quiet desks: four F09 desks on the south edge, approached from
  // the north as page 06 asks.
  { id: 'quiet1', kind: 'desk', label: 'Quiet desk, first', x: v(-1.875), z: v(3.5), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'quiet2', kind: 'desk', label: 'Quiet desk, second', x: v(-0.625), z: v(3.5), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'quiet3', kind: 'desk', label: 'Quiet desk, third', x: v(0.625), z: v(3.5), ry: S, seatY: SEAT_VV_CHAIR },
  { id: 'quiet4', kind: 'desk', label: 'Quiet desk, fourth', x: v(1.875), z: v(3.5), ry: S, seatY: SEAT_VV_CHAIR },
];


export type Layout = {
  id: LayoutId;
  seats: Seat[];
  seatById: Record<string, Seat>;
  /** How far from the middle the player may walk. */
  bounds: { x: number; z: number };
  camBounds: { x: number; z: number; minY: number; maxY: number };
  /**
   * Whether camBounds is a wall the camera may not pass, rather than the
   * edge of the world it is pulled back from.
   *
   * Everywhere else the box is advisory: the park's gate spawn stands on
   * its own boundary, and holding the camera inside there would jam it
   * into the back of the player's head. In the carriage it is the shell,
   * and a camera let through it is out in the rain looking at a roof.
   */
  camInside?: boolean;
  /**
   * The shortest the camera arm may get, as a distance in world units.
   *
   * When something blocks the view the arm shortens until it is clear.
   * How far it may shorten is a floor, and by default that floor is 45%
   * of the arm -- which is a fraction of a length the room does not
   * know, so in a room full of furniture it is simply wherever the lens
   * happened to be. At a four-unit orbit it is 1.8 units out, far enough
   * to still be inside the table it was trying to escape.
   *
   * A distance says the thing actually meant: come in as close as you
   * must, but no closer than this to the player's own head. `camInside`
   * rooms have always used 0.9 that way. Set it here for a room that is
   * not `camInside` and needs the same. Left out, the old 45% stands, so
   * no room changes unless it asks to.
   */
  camMinArm?: number;
  /**
   * Whether furniture is allowed to shorten the camera arm.
   *
   * Set, it is not. A `camInside` room already works this way, and the
   * reason is in `clearArmFraction`: sweeping the lens round a room full
   * of chairs and partitions means the arm is blocked for part of every
   * turn and clear for the rest, so the distance changes while the
   * player is only rotating. That reads as the game zooming by itself,
   * and next to a tall shelf it reads as the lens diving into the
   * avatar's back.
   *
   * `camInside` buys that smoothness by making the camera box a hard
   * wall, which is the other half of the problem: the lens can never get
   * behind a wall, and a wall only fades once the lens is behind it. So
   * the carriage and the lodge are smooth but sealed in.
   *
   * This flag is the half worth having on its own. The room keeps an
   * open shell -- the camera flies out through the walls and whichever
   * panel is in the way fades -- and the arm still stops jumping,
   * because the only things left to clamp it are the camera box, which
   * is a smooth geometric limit, and `camMinArm`.
   *
   * Left out, nothing changes for any room that does not ask.
   */
  camFreeArm?: boolean;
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
  // A custom room's real layout comes from its saved design (customLayout
  // in shared/custom.ts). This entry is the starter design's, so code that
  // only knows a layout id still has a room-shaped answer for 'custom'.
  custom: customLayout(starterDesign()),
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
  train: mkLayout('train', TRAIN_SEATS, {
    // The aisle is the only floor a player walks: half a metre each side of
    // the centre line, less the player's own radius, and the full length
    // between the two vestibule doors.
    bounds: { x: 9.3 * SC, z: 0.52 * SC },
    // The camera stays in the carriage. Everywhere else it is let outside
    // the shell and the panel in the way is faded, which works when there
    // is a room to look into; here it only ever flew out over the sea and
    // left you watching the roof from the rain. So the box is the inside
    // of the carriage, a little clear of the walls and under the crown.
    camBounds: { x: 9.55 * SC, z: 1.36 * SC, minY: 0.8, maxY: 1.9 * SC },
    camInside: true,
    // Standing in vestibule A, looking down the carriage.
    spawn: { x: -8.9 * SC, z: 0, yaw: E },
    fallback: { x: -7.4 * SC, z: 0 },
    places: [
      { name: 'VESTIBULE A', x: -9.0 * SC, z: 0 },
      { name: 'BAY A', x: -5 * SC, z: -1.2 * SC },
      { name: 'BAY B', x: 0, z: -1.2 * SC },
      { name: 'BAY C', x: 5 * SC, z: -1.2 * SC },
      { name: 'BAY D', x: -5 * SC, z: 1.2 * SC },
      { name: 'BAY E', x: 0, z: 1.2 * SC },
      { name: 'BAY F', x: 5 * SC, z: 1.2 * SC },
      { name: 'SERVICE', x: 9.0 * SC, z: 0 },
    ],
  }),
  greenhouse: mkLayout('greenhouse', GREENHOUSE_SEATS, {
    // The paving, less the raised beds along the north and the plinth
    // everywhere else, less the player's own radius.
    bounds: { x: 11.3, z: 8.3 },
    // Outside the glass and well over the ridge: this is a room you are
    // meant to be able to look down into through its own roof, and the
    // panel in the way fades rather than blocking the shot.
    /*
     * Well outside the shop on every side, and that margin is the
     * point rather than slack.
     *
     * `cameraBlocked` treats the edge of this box as an obstacle, and
     * `camMinArm` then collapses a blocked arm to 0.9 m. So a box only
     * a little larger than the room does not give a camera that is
     * "allowed out" — it gives one that is jammed against the player's
     * back the moment the lens tries to leave, which is exactly what
     * the faded wall exists to prevent. The room is 24 x 18 world
     * units; this leaves about seven units of standing room outside
     * every wall, which is more than the longest orbit.
     */
    camBounds: { x: 20.0, z: 16.0, minY: 0.9, maxY: 11.0 },
    /*
     * Not camInside: the cutaway camera is the whole point of a glass
     * house, and the wall it looks through fades. But the room is dense
     * -- sixteen seats, six plant stands, a fountain -- so the arm has
     * to be allowed all the way in when something is in the way, or it
     * stops half a desk short and the frame is the inside of a table.
     */
    camMinArm: 0.9,
    // Just inside the south-west double door, looking up the west aisle.
    spawn: { x: -6 * GH, z: 4.8 * GH, yaw: N },
    fallback: { x: -6.1 * GH, z: 3.0 * GH },
    places: [
      { name: 'POTTING', x: -6.3 * GH, z: -4.6 * GH },
      { name: 'FERNS', x: -1.0 * GH, z: -5.3 * GH },
      { name: 'TEA', x: 4.5 * GH, z: -4.6 * GH },
      { name: 'DESKS', x: -7.3 * GH, z: 0.5 * GH },
      { name: 'FOUNTAIN', x: 0, z: 0 },
      { name: 'TABLE', x: 5.2 * GH, z: 0.5 * GH },
      { name: 'ENTRY', x: -6 * GH, z: 5.3 * GH },
      { name: 'BENCHES', x: 0, z: 5.3 * GH },
      { name: 'NOOK', x: 6.1 * GH, z: 5.3 * GH },
    ],
  }),
  lodge: mkLayout('lodge', LODGE_SEATS, {
    // The inside faces of the shell, less the player's own radius. The
    // reading alcove is a niche formed by two partitions standing in the
    // room rather than a bay pushed out through the east wall, so every
    // seat in the lodge is inside this box.
    bounds: { x: 7.6 * LS, z: 5.6 * LS },
    // Wider and taller than the lodge, on purpose: the camera is allowed
    // out through the walls and up over the ridge, and whichever panel it
    // is looking through fades out of its way.
    // maxY keeps the lens under the tie beams (their underside is at 4.02
    // world), so the roof stays solid over a room you only ever look at from
    // inside it.
    /*
     * The lens stays in the room.
     *
     * It used to be allowed out through the walls, on the theory that the
     * shell fades whatever it looks through. In a 16 x 12 room that means
     * a third-person camera spends much of its time outside in the snow
     * looking in through a hole, and near a wall it ends up jammed against
     * the boards. camInside makes the box a hard stop, as the carriage
     * does, so the arm shortens instead of leaving.
     */
    // maxY is the overhead limit: at 2.5 the lens could not rise far enough
    // to look down on the room at all. 2.7 * LS is 3.92 world, under the
    // tie beams at 4.02 and still clear of the chimney breast.
    /*
     * Well outside the walls, not hard up against them.
     *
     * At 7.7 / 5.7 the box stopped a tenth of a metre past the walkable
     * floor, so the lens could never get behind a wall -- and a wall only
     * fades when the lens is behind it. The result was a camera jammed
     * against the inside of the boards with the boards still solid. The
     * carriage needs a tight box because it is 1.5 m across; a 16 x 12 m
     * lodge does not, and the whole point of the fade is the view in from
     * outside.
     */
    camBounds: { x: 9.8 * LS, z: 7.8 * LS, minY: 0.9, maxY: 2.7 * LS },
    camInside: true,
    /*
     * The middle of the room, not the mudroom corner.
     *
     * Spawning just inside the door put the player's back 0.6 m from two
     * walls at once, so the camera had nowhere to stand and opened into
     * the boards. From here it has better than four metres behind it in
     * every direction, and the view down the room takes in the long table,
     * the hearth and the cocoa counter at once.
     */
    spawn: { x: 3.2 * LS, z: 2.2 * LS, yaw: N },
    fallback: { x: -3.0 * LS, z: 3.0 * LS },
    places: [
      { name: 'HEARTH', x: -5.5 * LS, z: -5.0 * LS },
      { name: 'LOUNGE', x: -5.5 * LS, z: 0.9 * LS },
      { name: 'COCOA', x: 0, z: -5.2 * LS },
      { name: 'WINDOWS', x: 6.6 * LS, z: -3.9 * LS },
      { name: 'TABLE', x: 0.5 * LS, z: 0 },
      { name: 'ALCOVE', x: 7.2 * LS, z: 2.0 * LS },
      { name: 'ENTRY', x: -6.2 * LS, z: 5.4 * LS },
      { name: 'QUIET', x: 2.0 * LS, z: 5.3 * LS },
    ],
  }),
  willow: mkLayout('willow', WILLOW_SEATS, {
    // The inner faces of the shell, less the player's own radius.
    bounds: { x: (WILLOW_IX - 0.4) * WS, z: (WILLOW_IZ - 0.4) * WS },
    /*
     * Wider and taller than the room, on purpose, and not camInside.
     *
     * The camera is allowed out through a wall rather than folding up
     * against it, and the wall it is looking through fades -- with the
     * bookcases, windows, hearth and carrels mounted on it. Three metres
     * of slack each side; the courtyard wall outside the east windows
     * stands beyond that, so the lens can never end up inside the brick.
     */
    camBounds: { x: (WILLOW_IX + 3) * WS, z: (WILLOW_IZ + 3) * WS, minY: 0.9, maxY: 8.6 },
    /*
     * The middle of the room, not the door.
     *
     * Page 03 puts the door in the south-west corner; the player asked
     * for the entry point to be mid-room. Here, on the open floor between
     * the long table and the carrels, facing north, the first view takes
     * in the table, the librarian's desk, the stacks and the rain at the
     * east windows at once.
     */
    spawn: { x: -0.3 * WS, z: 2.3 * WS, yaw: N },
    fallback: { x: -3.2 * WS, z: 2.4 * WS },
    places: [
      { name: 'STACKS', x: -3.9 * WS, z: -4.3 * WS },
      { name: 'DESK', x: 0.9 * WS, z: -3.3 * WS },
      { name: 'WINDOWS', x: 5.6 * WS, z: -2.6 * WS },
      { name: 'NOOK', x: -5.6 * WS, z: -0.7 * WS },
      { name: 'TABLE', x: 0, z: -0.6 * WS },
      { name: 'HEARTH', x: 4.9 * WS, z: 1.35 * WS },
      { name: 'CARRELS', x: 0, z: 4.3 * WS },
      { name: 'ENTRY', x: -4.9 * WS, z: 4.3 * WS },
    ],
  }),
  observatory: mkLayout('observatory', OBSERVATORY_SEATS, {
    bounds: { x: OBS_HALF_X - 0.5, z: OBS_HALF_Z - 0.5 },
    /*
     * Deliberately wider and taller than the room, and deliberately not
     * camInside.
     *
     * The lodge and the carriage hold the lens inside their shell. This
     * room does the opposite on purpose: in a 12 x 9 m box with furniture
     * against every wall, an arm that may not leave spends its time jammed
     * into composite panelling. Letting it out means the panel between the
     * lens and the player fades instead -- wall, glazing, the rail and the
     * signage pinned to it, and the reef and the fish on the far side of
     * it, all of which are listed as shell or glaze so they go together.
     * What is left is a clean look into the gallery from the water.
     */
    camBounds: { x: OBS_HALF_X + 2.6, z: OBS_HALF_Z + 2.6, minY: 0.9, maxY: 4.2 },
    // A 12 x 9 m room is small enough that the default 45% arm floor puts
    // the lens inside the furniture it was backing away from.
    camMinArm: 0.85,
    // And the furniture does not shorten the arm at all. With a desk or a
    // chair against every wall, the furniture test was blocked for part of
    // every turn, so the lens dived into the avatar's back as the player
    // rotated. The box above is the only limit; walls between fade.
    camFreeArm: true,
    /*
     * The middle of the room, not the entry corner.
     *
     * The dry entry is in the south-west, and spawning in it put the
     * player's back half a metre from two walls at once, so the camera
     * had nowhere to stand. From the centre aisle there is open floor in
     * every direction and the view north takes in the shared table, the
     * reception desk and both panoramic panels at once.
     */
    spawn: { x: -0.9, z: 2.3, yaw: N },
    fallback: { x: -0.9, z: 2.6 },
    places: [
      { name: 'SHELVES', x: -4.6, z: -4.0 },
      { name: 'DESK', x: -1.4, z: -3.6 },
      { name: 'PANORAMA', x: 3.4, z: -3.9 },
      { name: 'LOUNGE', x: -5.2, z: -0.3 },
      { name: 'STUDY', x: -0.9, z: 0.3 },
      { name: 'SIDE', x: 5.3, z: 1.15 },
      { name: 'ENTRY', x: -4.3, z: 3.8 },
      { name: 'QUIET', x: 1.0, z: 4.0 },
      { name: 'SERVICE', x: 5.2, z: 3.6 },
    ],
  }),
  petal: mkLayout('petal', PETAL_SEATS, {
    // The inside faces of the shell, less the player's own radius.
    bounds: { x: 7.6 * PS, z: 5.6 * PS },
    /*
     * Wider and taller than the shop, deliberately.
     *
     * The lens is allowed out through the walls and up over the ceiling,
     * and whichever panel it is looking through fades out of its way —
     * the walls, the glazing set into them and everything hung on them
     * together. A camera that is merely *stopped* by a wall ends up
     * jammed into the player's back in a room this size.
     */
    /*
     * Well outside the shop on every side, and that margin is the
     * point rather than slack.
     *
     * `cameraBlocked` treats the edge of this box as an obstacle, and
     * `camMinArm` then collapses a blocked arm to 0.9 m. So a box only
     * a little larger than the room does not give a camera that is
     * "allowed out" — it gives one that is jammed against the player's
     * back the moment the lens tries to leave, which is exactly what
     * the faded wall exists to prevent. The room is 24 x 18 world
     * units; this leaves about seven units of standing room outside
     * every wall, which is more than the longest orbit.
     */
    camBounds: { x: 20.0, z: 16.0, minY: 0.9, maxY: 11.0 },
    /*
     * The shop is dense — eighteen seats, three stem stands, a counter
     * and twelve buckets — so the arm is allowed all the way in when
     * something is in the way. Without a floor in world units it stops
     * at 45% of its length, which in here is still inside the table it
     * was trying to escape.
     */
    camMinArm: 0.9,
    /*
     * The middle of the shop, not the doorway corner.
     *
     * Page 03 puts the entrance at the south-west, beside the buckets,
     * and the door is built there — but spawning in it would stand the
     * player's back 0.6 m from two walls at once, with nowhere for the
     * camera to go. This is the clear central aisle between the shared
     * table and the quiet desks: better than three metres behind the
     * lens in every direction, and the opening view takes in the
     * wrapping counter, the stem racks and the window desks at once.
     */
    spawn: { x: 0, z: 3.0 * PS, yaw: N },
    fallback: { x: -0.5 * PS, z: 2.6 * PS },
    places: [
      { name: 'STEMS', x: -5.5 * PS, z: -4.5 * PS },
      { name: 'WRAP', x: 0, z: -4.5 * PS },
      { name: 'WINDOW', x: 5.5 * PS, z: -4.6 * PS },
      { name: 'LOUNGE', x: -6.0 * PS, z: 0 },
      { name: 'SHARED', x: -0.5 * PS, z: 0.75 * PS },
      { name: 'PLANTS', x: 7.0 * PS, z: 1.1 * PS },
      { name: 'ENTRY', x: -6.0 * PS, z: 5.0 * PS },
      { name: 'QUIET', x: 0, z: 5.05 * PS },
    ],
  }),
  teahouse: mkLayout('teahouse', TEAHOUSE_SEATS, {
    // The deck edge, less the player's own radius. Every walkable
    // surface in the pavilion is deck: the verandah is deck under the
    // eaves, and page 03's "no open water on navigable floor" is kept
    // by this box rather than by a rail the player can be pushed
    // through — which is also why the rail carries no collider.
    bounds: { x: TEAHOUSE_HALF_X - 0.62, z: TEAHOUSE_HALF_Z - 0.62 },
    /*
     * Well outside the pavilion, and deliberately not `camInside`.
     *
     * The lodge pens its lens in because a camera loose outside a
     * sixteen-metre cabin spends its time in the snow looking at
     * clapboard. A teahouse is the opposite case: the whole point of
     * the room is that it sits over water, and the view worth having
     * is the one from out on the pond looking back in through the
     * shoji. So the box is half as big again as the deck in each
     * direction, the camera is free to leave, and whichever panel it
     * is looking through fades.
     *
     * Nothing outside the deck carries a collider — not the piers, the
     * lanterns, the bamboo, the cherry or the bridge — so there is
     * nothing out there for the arm to snag on. The four walls are
     * single boxes longer than twelve world units, which is the span
     * cameraBlocked() already ignores in a shelled room, so standing
     * against a screen does not fold the arm either.
     *
     * maxY clears the ridge (3.4 m x 1.2 = 4.08 world) so the lens can
     * rise over the roof and look down through it.
     */
    /*
     * Big enough that the orbit arm never reaches it.
     *
     * cameraBlocked() treats the box as geometry, and clearArmFraction
     * collapses the arm to camMinArm the moment anything blocks it. So
     * a box only a little outside the walls does not "let the camera
     * out" at all: at full zoom the lens crosses it, reads as blocked
     * and snaps back to a metre off the avatar's head, which is the
     * stuck camera this room was asked to avoid. There is nothing
     * outside the deck to collide with, so the box is drawn well past
     * anything a zoomed-out arm can reach, and the wall the lens ends
     * up behind fades instead.
     */
    camBounds: { x: 16, z: 14, minY: 0.9, maxY: 7.0 },
    /*
     * And no camMinArm. It reads as "how close the lens may come", but
     * clearArmFraction uses it as the floor the arm collapses TO, so
     * naming 1.0 here would pull the lens a metre from the avatar's
     * head on every block. The default 45% of the arm keeps it further
     * out, which is what this room wants.
     */
    /*
     * The middle of the deck, not the footbridge.
     *
     * Page 03 lands the player at the south-west shoe step, which puts
     * their back half a metre from two walls at once and opens the
     * camera into the boards. The brief for this build asks for the
     * entry point to be in the middle of the room instead, so the
     * spawn is the open cross-aisle between the shared tables and the
     * quiet desks, looking north up the room: both low tables, the
     * pond-view desks and the tea counter in one view. The footbridge
     * and the shoe cabinet are still built where page 03 puts them.
     */
    spawn: { x: t(0.4), z: t(1.5), yaw: N },
    fallback: { x: t(2.8), z: t(1.5) },
    places: [
      { name: 'TEA PREP', x: t(-3.4), z: t(-3.2) },
      { name: 'SERVICE', x: t(1.5), z: t(-3.2) },
      { name: 'POND DESKS', x: t(3.8), z: t(-1.9) },
      { name: 'LOUNGE', x: t(-3.9), z: 0 },
      { name: 'LOW TABLES', x: t(-0.4), z: t(-0.45) },
      { name: 'VERANDAH', x: t(4.0), z: t(2.5) },
      { name: 'ENTRY', x: t(-3.6), z: t(3.5) },
      { name: 'QUIET', x: t(0), z: t(3.5) },
    ],
  }),
  parlour: mkLayout('parlour', PARLOUR_SEATS, {
    // The inside faces of the shell, less the player's own radius.
    bounds: { x: 4.65 * PQS, z: 3.35 * PQS },
    /*
     * Well outside the walls and up over the ceiling, on purpose.
     *
     * A wall only fades once the lens is behind it, so a box that stops
     * at the plaster is a camera jammed against solid boards -- the
     * failure the lodge comment describes. This is a shop with a street
     * window: looking in from the sidewalk is the view it is for.
     */
    camBounds: { x: 7.4 * PQS, z: 6.0 * PQS, minY: 0.9, maxY: 4.6 * PQS },
    /*
     * camInside, with the box two and a half metres outside the walls.
     *
     * The flag does not mean "keep the lens indoors" -- it means the
     * box is a hard stop rather than advice, and it is the one thing
     * that stops furniture shortening the camera arm. Without it a room
     * this dense snags the lens on every table it sweeps past: the arm
     * collapses to its floor, and the shot becomes the back of the
     * player's head. The box is drawn well outside the shell instead,
     * so the camera can still get behind a wall -- and a wall only
     * fades once the lens is behind it -- while nothing inside the room
     * can ever pull it in.
     */
    camInside: true,
    camMinArm: 0.9,
    // The middle of the room, not the entry corner: a new arrival lands
    // in the open floor between the shared table and the quiet desks,
    // looking up the room at the gelato case, with better than three
    // metres behind them for the camera.
    spawn: { x: 0, z: 1.9 * PQS, yaw: N },
    fallback: { x: -2.3 * PQS, z: 1.9 * PQS },
    places: [
      { name: 'GELATO', x: -3.4 * PQS, z: -3.0 * PQS },
      { name: 'FOUNTAIN', x: 2.4 * PQS, z: -2.9 * PQS },
      { name: 'WINDOWS', x: 4.3 * PQS, z: -0.6 * PQS },
      { name: 'BOOTHS', x: -4.15 * PQS, z: 0.5 * PQS },
      { name: 'SHARED', x: 0.1 * PQS, z: 0.1 * PQS },
      { name: 'COUNTER', x: 4.3 * PQS, z: 2.6 * PQS },
      { name: 'ENTRY', x: -3.4 * PQS, z: 3.0 * PQS },
      { name: 'QUIET', x: 0.7 * PQS, z: 3.3 * PQS },
    ],
  }),
  paper: mkLayout('paper', PAPER_SEATS, {
    // The inside faces of the shell, less the player's own radius.
    bounds: { x: 5.6 * PCS, z: 3.6 * PCS },
    /*
     * Well outside the shop, and over its roof.
     *
     * This room is meant to be looked into. Not `camInside`: the lens
     * goes out through the walls and the panel in the way fades, which
     * is the whole reason the shell is grouped into panels at all. The
     * box is three and a half metres clear of every wall so the camera
     * is properly behind one before it is asked to fade -- a box that
     * stopped at the boards left the lens jammed against the inside of
     * a wall that was still solid, which is the bug this avoids.
     *
     * maxY clears the 3.2 m ceiling by a good margin, so the lens can
     * rise above the roof and look straight down into the shop with the
     * ceiling faded out of the way.
     */
    camBounds: { x: 8.8 * PCS, z: 6.8 * PCS, minY: 0.9, maxY: 5.2 * PCS },
    /*
     * Eighteen seats, three paper racks, two cabinets and a 3.1 m craft
     * table in the middle: the shop is dense, so the arm has to be
     * allowed all the way in when something is in the way, or it stops
     * half a desk short and the frame is the inside of a table.
     */
    camMinArm: 0.9,
    // And nothing in the room is allowed to shorten it on its own. See
    // the field's own note: this is what stops the view breathing in and
    // out while the player stands still and turns.
    camFreeArm: true,
    /*
     * The middle of the shop, not the doorway.
     *
     * The spec puts the entrance in the south-west corner and the door
     * is built there, but spawning in it would put the player's back
     * 0.6 m from two walls at once, so the camera would have nowhere to
     * stand and would open into the boards. This is the clear 2 m
     * east-west route between the craft table and the quiet desks, with
     * better than four metres behind it: the view north takes in the
     * craft table, the checkout and the paper wall at once, with the
     * east windows throwing light across all three.
     */
    spawn: { x: -0.5 * PCS, z: 2.1 * PCS, yaw: N },
    fallback: { x: -0.5 * PCS, z: 2.1 * PCS },
    places: [
      { name: 'PAPER', x: -3.8 * PCS, z: -3.3 * PCS },
      { name: 'CHECKOUT', x: -0.1 * PCS, z: -3.0 * PCS },
      { name: 'LETTERS', x: 5.4 * PCS, z: -1.8 * PCS },
      { name: 'LOUNGE', x: -4.9 * PCS, z: 0 },
      { name: 'CRAFT', x: 0, z: 0 },
      { name: 'PENS', x: 5.5 * PCS, z: 1.6 * PCS },
      { name: 'ENTRY', x: -4.4 * PCS, z: 3.0 * PCS },
      { name: 'QUIET', x: 0, z: 3.5 * PCS },
    ],
  }),
  vinyl: mkLayout('vinyl', VINYL_SEATS, {
    // The inner faces of the shell, less the player's own radius.
    bounds: { x: VINYL_HALF_X - v(0.42), z: VINYL_HALF_Z - v(0.42) },
    /*
     * Far outside the shop, and not camInside.
     *
     * The camera may leave through any wall or the ceiling; whatever is
     * between it and the player fades, together with everything fixed to
     * that wall. client/vinyl.ts gives the walls no collider and keeps
     * every furniture collider below the lens's lowest height, so nothing
     * can fold the arm up against the player's back: the box is drawn
     * well past the longest orbit so the edge of it is never reached.
     */
    camBounds: { x: 18, z: 16, minY: 0.9, maxY: 9.0 },
    /*
     * The middle of the shop, as this build was asked for.
     *
     * Page 03 puts the door at the south-west, and it is built there, but
     * landing on its mat stands the player's back against two walls. This
     * is the clear cross-aisle between the shared table and the quiet
     * desks, facing north: the table, the till and the turntable wall in
     * one view.
     */
    spawn: { x: v(0.2), z: v(2.3), yaw: N },
    fallback: { x: v(2.9), z: v(0.4) },
    places: [
      { name: 'RECORDS', x: v(-3.8), z: v(-3.0) },
      { name: 'TILL', x: 0, z: v(-3.0) },
      { name: 'WINDOW', x: v(4.4), z: v(-2.0) },
      { name: 'LOUNGE', x: v(-4.0), z: v(0.35) },
      { name: 'TABLE', x: v(0.2), z: v(0.35) },
      { name: 'BOOTHS', x: v(4.4), z: v(1.75) },
      { name: 'ENTRY', x: v(-4.3), z: v(3.5) },
      { name: 'QUIET', x: 0, z: v(3.6) },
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
  outside: 'sunset' | 'night' | 'rain' | 'morning' | 'snow' | 'ocean';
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

/**
 * Fern & Bloom's locked colour contract: the sixteen tokens off page 02
 * of its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule they are kept under — "use these codes
 * verbatim for large surfaces, not a similar named color... never
 * regenerate the palette". So nothing in the conservatory picks a
 * colour; everything names a token. The handful of values the spec
 * defines on its own asset pages (bed soil, fern tips, daisy centres,
 * fountain pebbles, the food HEXes, the NPC furs) are listed beside the
 * asset that uses them rather than mixed in here, which is what page 02
 * asks for.
 *
 * Page 02's hierarchy, which the build is composed to: 40% pale sage and
 * glass, 30% varied green foliage, 15% pale timber and stone, 10% cream,
 * 5% coral.
 */
export const GREENHOUSE_PALETTE = {
  /** Primary wall / envelope. */
  wall: 0xe6efe3,
  /** Secondary wall / panel. */
  panel: 0xaec9b2,
  /** Floor base. */
  floor: 0xbfc9b5,
  /** Main wood / structural. */
  wood: 0x426b57,
  /** Furniture wood / secondary. */
  wood2: 0xb58e63,
  /** Metal / hardware. */
  metal: 0x31564c,
  /** Main textile. */
  textile: 0x729d82,
  /** Secondary textile. */
  textile2: 0xe7c0a5,
  /** Accent / focal. */
  accent: 0xd66e74,
  /** Foliage / landscape. */
  leaf: 0x397b52,
  /** Paper / ceramic light. */
  paper: 0xfff4db,
  /** Deep shadow / outline. */
  shadow: 0x263e36,
  /** Exterior / sky. */
  sky: 0x8eadb7,
  /** Warm light emission. */
  warm: 0xffe7a6,
  /** Cool light emission. */
  cool: 0xcdebf0,
  /** UI focus / selection. */
  focus: 0xe87f83,
} as const;

/**
 * Snowfall Lodge's locked colour contract: the sixteen tokens off page 02
 * of its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule these are kept under — "use these codes
 * verbatim for large surfaces, not a similar named color... never
 * regenerate the palette". So nothing in the lodge picks a colour;
 * everything names a token, and the handful of values the spec defines on
 * its own asset pages (the food HEXes on page 09) are listed beside the
 * asset that uses them rather than mixed in here.
 *
 * Page 02 also fixes the proportions: 33% timber, 25% winter cream and
 * stone, 20% navy, 12% ice blue, 10% cranberry. That is why the floor,
 * the boards and the beams carry the room and the accent appears on two
 * armchairs, four cushions and a seat pad and nowhere else.
 */
export const LODGE_PALETTE = {
  /** Primary wall / envelope. */
  wall: 0xe5ded1,
  /** Secondary wall / panel. */
  panel: 0xb3b8ba,
  /** Floor base. */
  floor: 0x927253,
  /** Main wood / structural. */
  wood: 0x674a38,
  /** Furniture wood / secondary. */
  wood2: 0xc09b72,
  /** Metal / hardware. */
  metal: 0x6b7378,
  /** Main textile. */
  textile: 0x344c68,
  /** Secondary textile. */
  textile2: 0xb77872,
  /** Accent / focal. */
  accent: 0xa83f4f,
  /** Foliage / landscape. */
  leaf: 0x365b52,
  /** Paper / ceramic light. */
  paper: 0xf5efe2,
  /** Deep shadow / outline. */
  shadow: 0x283440,
  /** Exterior / sky. */
  sky: 0x8aa8c4,
  /** Warm light emission. */
  warm: 0xffcb89,
  /** Cool light emission. */
  cool: 0xd4e8f9,
  /** UI focus / selection. */
  focus: 0xf0a6a5,
} as const;

/**
 * The Willow Library's locked colour contract: the sixteen tokens off
 * page 02 of its spec (and Willow_Library_palette.json), verbatim, in
 * the spec's own order.
 *
 * "Base colors locked. Lighting is separate. Do not substitute or
 * regenerate." Nothing in client/willow.ts picks a colour of its own:
 * everything names a token, and the few values the spec defines on its
 * asset pages (food HEXes, NPC outfits) stay beside the asset that uses
 * them. Page 02's hierarchy, which the build is composed to: 45% walnut
 * and shadow, 25% parchment and cream, 17% forest green, 8% burgundy,
 * 5% brass.
 */
export const WILLOW_PALETTE = Object.freeze({
  /** Primary wall / envelope. */
  wall: 0xd7c5a4,
  /** Secondary wall / panel. */
  panel: 0x7d302f,
  /** Floor base. */
  floor: 0x614637,
  /** Main wood / structural. */
  wood: 0x382922,
  /** Furniture wood / secondary. */
  wood2: 0x79533c,
  /** Metal / hardware. */
  metal: 0xa78a52,
  /** Main textile. */
  textile: 0x244b3d,
  /** Secondary textile. */
  textile2: 0xa36b55,
  /** Accent / focal. */
  accent: 0xb8474a,
  /** Foliage / landscape. */
  leaf: 0x46624a,
  /** Paper / ceramic light. */
  paper: 0xf4e8cf,
  /** Deep shadow / outline. */
  shadow: 0x201d20,
  /** Exterior / sky. */
  sky: 0x536b83,
  /** Warm light emission. */
  warm: 0xffd49a,
  /** Cool light emission. */
  cool: 0xb4cfe3,
  /** UI focus / selection. */
  focus: 0x8ddfc3,
} as const);

/**
 * The observatory's sixteen locked tokens, straight off page 02 of its
 * spec. Exact six-digit sRGB, treated as design tokens and not as
 * approximate inspiration: lighting and shadow are separate layers that
 * never replace one of these.
 */
export const OBS_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xe0f0ee,
  /** Secondary wall / panel. */
  panel: 0x176b87,
  /** Floor / ground. */
  floor: 0x35576b,
  /** Main structural finish. */
  wood: 0x24475c,
  /** Secondary timber / finish. */
  wood2: 0x6a9fa9,
  /** Metal / hardware. */
  metal: 0xa7c0c8,
  /** Main textile. */
  textile: 0x66c7c2,
  /** Secondary textile. */
  textile2: 0xe39a92,
  /** Focal accent. */
  accent: 0xe39a92,
  /** Foliage / exterior plant. */
  leaf: 0x508c82,
  /** Paper / ceramic light. */
  paper: 0xf0f5f1,
  /** Deep shadow / outline. */
  shadow: 0x102d46,
  /** Exterior / sky or water. */
  sky: 0x174d70,
  /** Warm lamp emission. */
  warm: 0xffe0b5,
  /** Cool light emission. */
  cool: 0x8ed9e5,
  /** Focus / selection. */
  focus: 0xffd59c,
} as const;

/**
 * Petal & Stem's locked colour contract: the sixteen tokens off page 02
 * of its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule these are kept under — "treat these as design
 * tokens, not approximate inspiration... any new material must
 * reference one of these tokens or be approved explicitly". So nothing
 * in the shop picks a colour; everything names a token. The handful of
 * values the spec defines on its own asset pages — the petal and leaf
 * HEXes on page 07, the food HEXes on pages 09-10, the fur and outfit
 * HEXes on page 11 — are explicit per-asset overrides and are listed
 * beside the asset that uses them rather than mixed in here.
 *
 * Page 02 also fixes the proportions the build is composed to: 36%
 * cream, 25% sage foliage and cabinets, 18% pale wood, 12% blush, 6%
 * dusty rose, 3% brass and dark stems. That is why cream plaster and
 * pale oak carry the room, sage appears on the cabinetry and the
 * window frames, and the focal accent is on two lounge chairs and a
 * handful of ribbon spools and nowhere else.
 */
export const PETAL_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xf6ebdd,
  /** Secondary wall / panel. */
  panel: 0x78947b,
  /** Floor / ground. */
  floor: 0xd5c0a4,
  /** Main structural finish. */
  wood: 0xa78868,
  /** Secondary timber / finish. */
  wood2: 0xe3d2ba,
  /** Metal / hardware. */
  metal: 0xb89d70,
  /** Main textile. */
  textile: 0xe9b5bf,
  /** Secondary textile. */
  textile2: 0xbd7791,
  /** Focal accent. */
  accent: 0x9b526c,
  /** Foliage / exterior plant. */
  leaf: 0x567758,
  /** Paper / ceramic light. */
  paper: 0xfff6e9,
  /** Deep shadow / outline. */
  shadow: 0x37423a,
  /** Exterior / sky or water. */
  sky: 0x819daa,
  /** Warm lamp emission. */
  warm: 0xffd9a8,
  /** Cool light emission. */
  cool: 0xc9dfe8,
  /** Focus / selection. */
  focus: 0x2c7165,
} as const;

/**
 * Strawberry Scoop's locked colour contract: the sixteen tokens off page
 * 02 of its spec, verbatim, in the spec's own order.
 *
 * Page 02's rule, kept: "treat these as design tokens, not approximate
 * inspiration... do not auto-generate a palette from adjectives". So
 * nothing in the parlour picks a colour; everything names a token, and
 * the explicit food, fur and topping HEXes pages 07-11 define are
 * written beside the asset that uses them rather than mixed in here.
 *
 * Page 02 also fixes the proportions -- 40% cream, 24% mint, 15%
 * strawberry pink, 10% pale wood, 7% lavender, 4% cherry and metal --
 * which is why the walls and floor carry the room, the mint is joinery
 * and vinyl, and the cherry red appears on the queue rail, the menu
 * headings and the clock and nowhere else.
 */
export const PARLOUR_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xfff1db,
  /** Secondary wall / panel. */
  panel: 0xa5d6c2,
  /** Floor / ground. */
  floor: 0xf5e5d5,
  /** Main structural finish. */
  wood: 0xd2a98c,
  /** Secondary timber / finish. */
  wood2: 0xe3c5ab,
  /** Metal / hardware. */
  metal: 0xa9b6b9,
  /** Main textile. */
  textile: 0xeda6b6,
  /** Secondary textile. */
  textile2: 0xb9a5d7,
  /** Focal accent. */
  accent: 0xc75d68,
  /** Foliage / exterior plant. */
  leaf: 0x779779,
  /** Paper / ceramic light. */
  paper: 0xfff8eb,
  /** Deep shadow / outline. */
  shadow: 0x493a48,
  /** Exterior / sky. */
  sky: 0x9ecbe1,
  /** Warm lamp emission. */
  warm: 0xffe5bc,
  /** Cool light emission. */
  cool: 0xe0f1fa,
  /** Focus / selection. */
  focus: 0x307c77,
} as const;

/**
 * The Paper Corner's locked colour contract: the sixteen tokens off page
 * 02 of its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule they are kept under -- "Use the accompanying
 * JSON tokens verbatim for unlit base colors. Lighting and shadows are
 * separate layers, never replacements... Any new material must reference
 * one of these tokens or be approved explicitly." So nothing in the shop
 * picks a colour; everything names a token, and the handful of values
 * the spec defines on its own asset pages (the food HEXes on pages 09
 * and 10, the six NPC fur colours on page 11) are listed beside the
 * asset that uses them rather than mixed in here.
 *
 * Page 02 also fixes the proportions: 42% warm ivory, 22% light oak,
 * 15% powder blue, 10% butter yellow, 7% dusty mauve, 4% dark ink and
 * muted green. That is why ivory plaster and oak carry the room, the
 * blue is the lower wall panels and the cabinet fronts and nothing else,
 * and the mauve appears on two armchairs and the washi trays.
 */
export const PAPER_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xf5efe4,
  /** Secondary wall / panel. */
  panel: 0x91afcb,
  /** Floor / ground. */
  floor: 0xd8c6aa,
  /** Main structural finish. */
  wood: 0x82735e,
  /** Secondary timber / finish. */
  wood2: 0xcdb28c,
  /** Metal / hardware. */
  metal: 0xa58d72,
  /** Main textile. */
  textile: 0xe8cb85,
  /** Secondary textile. */
  textile2: 0xc69ab8,
  /** Focal accent. */
  accent: 0x537f91,
  /** Foliage / exterior plant. */
  leaf: 0x819b77,
  /** Paper / ceramic light. */
  paper: 0xfff8e8,
  /** Deep shadow / outline. */
  shadow: 0x393d42,
  /** Exterior / sky. */
  sky: 0xb6c9d7,
  /** Warm lamp emission. */
  warm: 0xffe0ad,
  /** Cool light emission. */
  cool: 0xd8e8f2,
  /** Focus / selection. */
  focus: 0x337f85,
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
 * The Floating Teahouse's locked colour contract: the sixteen tokens off
 * page 02 of its spec, verbatim, in the spec's own order.
 *
 * Page 02 states the rule these are kept under — "use the accompanying
 * JSON tokens verbatim for unlit base colors. Lighting and shadows are
 * separate layers, never replacements. Do not auto-generate a palette
 * from adjectives." So nothing in the pavilion picks a colour; everything
 * names a token, and the handful of values the spec defines on its own
 * asset pages (the koi, the cherry trunk, the pond fixtures, the food
 * HEXes on pages 09 and 10) are listed beside the asset that uses them
 * rather than mixed in here.
 *
 * Page 02 also fixes the proportions: 35% tatami and cream paper, 23%
 * cedar, 20% deep foliage, 12% pond teal, 7% blossom pink, 3% bronze and
 * ink. That is why the mats, the shoji paper and the deck carry the room,
 * the panel green is the screen frames and the pond edge, and the accent
 * appears on the zabuton, the lounge backs and nowhere else.
 */
export const TEAHOUSE_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xd9c5a0,
  /** Secondary wall / panel. */
  panel: 0x354f43,
  /** Floor / ground. */
  floor: 0xc4b58f,
  /** Main structural finish. */
  wood: 0x884b39,
  /** Secondary timber / finish. */
  wood2: 0xb28a65,
  /** Metal / hardware. */
  metal: 0x776c54,
  /** Main textile. */
  textile: 0xdda6af,
  /** Secondary textile. */
  textile2: 0x82b5b0,
  /** Focal accent. */
  accent: 0xaf686f,
  /** Foliage / exterior plant. */
  leaf: 0x537c58,
  /** Paper / ceramic light. */
  paper: 0xf3e9d1,
  /** Deep shadow / outline. */
  shadow: 0x302d2a,
  /** Exterior / sky or water. */
  sky: 0xa7c7ce,
  /** Warm lamp emission. */
  warm: 0xffd8a3,
  /** Cool light emission. */
  cool: 0xc5e5ea,
  /** Focus / selection. */
  focus: 0x2f776c,
} as const;

/**
 * Vinyl & Velvet's locked colour contract: the sixteen tokens off page
 * 02, verbatim, in the spec's own order. Nothing in the shop picks a
 * colour; it names one of these, and the few HEXes the spec gives on an
 * asset's own line (food, fur) sit beside that asset instead.
 *
 * Page 02's balance — 35% dark walnut and floor, 30% parchment, 20% deep
 * teal, 10% burgundy, 5% brass and mustard — is why the floor, the
 * shelving and the counter carry the room, the plaster is the parchment,
 * the teal is chairs, felt and booths, and burgundy is the dado, the
 * velvet and the sign.
 */
export const VINYL_PALETTE = {
  /** Primary wall / shell. */
  wall: 0xe5d3ba,
  /** Secondary wall / panel. */
  panel: 0x803b48,
  /** Floor / ground. */
  floor: 0x493b38,
  /** Main structural finish. */
  wood: 0x392f2d,
  /** Secondary timber / finish. */
  wood2: 0x86634d,
  /** Metal / hardware. */
  metal: 0xcf9b55,
  /** Main textile. */
  textile: 0x355d58,
  /** Secondary textile. */
  textile2: 0x803b48,
  /** Focal accent. */
  accent: 0xcf9b55,
  /** Foliage / exterior plant. */
  leaf: 0x607b58,
  /** Paper / ceramic light. */
  paper: 0xf3e8d3,
  /** Deep shadow / outline. */
  shadow: 0x201c24,
  /** Exterior / sky or water. */
  sky: 0x526a85,
  /** Warm lamp emission. */
  warm: 0xffd2a0,
  /** Cool light emission. */
  cool: 0xb3c8e2,
  /** Focus / selection. */
  focus: 0xa7e3d3,
} as const;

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
  {
    id: 'train',
    name: 'The Slow Train — Rainy Coast',
    blurb:
      'A carriage converted to a study lounge. Rain on the glass, the coast going by, and nowhere to be until it stops.',
    layout: 'train',
    // Shaded, not outlined. The park is drawn as flat bands of colour
    // inside a dark line, and on a cherry-and-brass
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
  {
    id: 'greenhouse',
    name: 'Fern & Bloom Greenhouse',
    blurb:
      'A bright conservatory of ferns, pale stone and sage iron. Rain patters on the glass roof, the fountain never stops, and there is a seat free among the plants.',
    layout: 'greenhouse',
    /**
     * Shaded, not outlined, for the same reason the carriage is: an
     * inked hull round every frond turns a fern into a cartoon leaf,
     * and the whole point of this room is the soft falloff of diffuse
     * daylight through tinted glass across pale stone.
     */
    look: 'pixel',
    /**
     * SPRING RAIN, the spec's one default atmosphere, as a preset.
     *
     * Page 13 gives it as art-direction weights rather than as a time of
     * day: diffuse sky #CDEBF0 at 0.65, cream task lamps #FFE7A6 at
     * 0.40, fountain cool reflection #CDEBF0 at 0.15, and — the line the
     * whole preset turns on — "no hard beams during rain". So the key is
     * weak and cool and most of the light in the room is hemisphere:
     * under an overcast sky through a glass roof there is no sun, only
     * a bright ceiling. The warmth all comes from the four task lamps,
     * which is what keeps it cosy instead of clinical.
     */
    light: {
      time: 'afternoon',
      // High and nearly overhead, because what little directional light
      // there is arrives through the roof rather than through a wall.
      sunElev: 64,
      sunBearing: 200,
      sunColor: GREENHOUSE_PALETTE.cool,
      key: 0.5,
      ambient: 0.42,
      hemiSky: GREENHOUSE_PALETTE.cool,
      /**
       * The bounce off the floor, and the floor here is pale limestone.
       *
       * This was a dark planting green to begin with, on the reasoning
       * that the garden outside bounces back up — but the garden is
       * outside and 24 x 18 m of #BFC9B5 paving is in. Everything
       * facing away from the glass took its fill from that dark green
       * and went to silhouette: the woven chair backs at the window
       * desks read as black slabs against the rain.
       */
      hemiGround: 0x93a391,
      hemi: 0.95,
      fillColor: GREENHOUSE_PALETTE.sky,
      fill: 0.3,
      lantern: 0.4,
      // Held at 1.0 deliberately. Page 02 forbids "overexposed white
      // lighting", and exposure is the one control that would undo the
      // whole palette by lifting every surface at once.
      exposure: 1.0,
    },
    floor: GREENHOUSE_PALETTE.floor,
    // No loose rugs on limestone paving, so the rug role is the coir mat
    // inside the door.
    rug: GREENHOUSE_PALETTE.wood2,
    wall: GREENHOUSE_PALETTE.wall,
    wainscot: GREENHOUSE_PALETTE.panel,
    wood: GREENHOUSE_PALETTE.wood,
    wood2: GREENHOUSE_PALETTE.wood2,
    // Overcast spring sky: the exterior token at the top, hazing paler
    // towards the hedge line. Atmosphere, not a surface, so it sits
    // outside the locked sixteen — and page 04 requires the exterior to
    // stay cooler and less saturated than the planting inside.
    // game.ts paints the background with `fog`, not with `sky`, so this
    // is the overcast the player actually sees through the glass. It is
    // deliberately a shade deeper than the envelope: rain on glass is
    // mostly darker than the sky behind it, and against a near-white
    // background the whole weather layer was invisible.
    sky: [0x7f99a4, 0x95abb0, 0xaebfbb],
    fog: 0x8ea7ab,
    outside: 'rain',
    accent: GREENHOUSE_PALETTE.accent,
  },
  {
    id: 'lodge',
    name: 'Snowfall Lodge',
    blurb:
      'An alpine reading lodge. A stone hearth, navy wool, icy blue windows, and snow that has been falling since before you got here.',
    layout: 'lodge',
    // Shaded, not outlined, for the same reason the carriage is: stacked
    // slate and oiled spruce inside a thick ink line read as a cartoon
    // cabin. This room is carried by falloff across a surface — it is how
    // one hearth lights the whole west end.
    look: 'pixel',
    /**
     * SNOWFALL DUSK, the spec's one default atmosphere, as a preset.
     *
     * Page 13 gives these as art-direction weights rather than as a time
     * of day: cool window light #D4E8F9 at 0.42, hearth #FFCB89 at 0.70
     * over 2 m, desk lamps at 0.58 over 0.7 m pools, ceiling ambient
     * 0.28, dusk exterior #8AA8C4. The two that belong to the room as a
     * whole are here; the hearth and the lamps are point lights in
     * client/lodge.ts, where their radii can be what page 13 asks for.
     *
     * The key comes from the east at eleven degrees because that is where
     * the glass is: at dusk the only daylight in the lodge rakes in
     * through the two picture windows, low and blue, and every warm thing
     * in the room is a fire or a filament. Page 02 forbids a warm filter
     * over the whole scene, so the fill is the hearth's bounce off the
     * west end rather than a tint on everything.
     */
    light: {
      time: 'golden',
      sunElev: 11,
      sunBearing: 96,
      sunColor: LODGE_PALETTE.cool,
      key: 0.42,
      ambient: 0.28,
      hemiSky: LODGE_PALETTE.sky,
      // The bounce comes off a spruce floor, not off the navy in the
      // shadow token. With shadow here the cream upper wall saw cool sky
      // above and cold navy below and resolved as concrete; the floor
      // token puts the timber back under it without touching a base colour.
      hemiGround: LODGE_PALETTE.floor,
      // 0.44, because the hemisphere is the only thing reaching the cream
      // band above the wainscot and at 0.54 that band was the brightest
      // surface in every frame -- which puts the plaster at the top of a
      // hierarchy page 02 gives to the hearth.
      hemi: 0.44,
      fillColor: LODGE_PALETTE.warm,
      fill: 0.42,
      lantern: 1,
      // Deliberately under the library's. The brief asks for restrained,
      // contrastive colour, and exposure is the one control that would
      // undo the whole palette by lifting every surface at once.
      exposure: 1.04,
    },
    floor: LODGE_PALETTE.floor,
    // The two wool rugs are modelled where page 06 puts them, so the rug
    // role here is the lounge textile rather than a floor covering.
    rug: LODGE_PALETTE.textile,
    wall: LODGE_PALETTE.wall,
    wainscot: LODGE_PALETTE.wood2,
    wood: LODGE_PALETTE.wood,
    wood2: LODGE_PALETTE.wood2,
    // Soft blue twilight, from the exterior token down to the haze over
    // the snow. Atmosphere, not a surface, so it sits outside the locked
    // set — as the carriage's sea does.
    sky: [0x6d8bab, 0x8aa8c4, 0xbed3e2],
    fog: 0x7e97af,
    outside: 'snow',
    accent: LODGE_PALETTE.accent,
  },
  {
    id: 'willow',
    name: 'The Willow Library',
    blurb:
      'A quiet old reading library. Rain down tall arched windows, green banker lamps over open books, and a small fire keeping the room warm.',
    layout: 'willow',
    // Shaded, not outlined: walnut and burgundy inside an ink line read as
    // a cartoon. The room is carried by lamp pools falling off into dark
    // wood, which only shading gives.
    look: 'pixel',
    /**
     * RAINY AFTERNOON, the spec's default atmosphere, as a preset.
     *
     * Page 13: window ambient #B4CFE3 at 0.35, ceiling ambient 0.24,
     * overcast with no direct sun shafts. Those two belong to the room as a
     * whole and are here; the banker lamps (#FFD49A 0.75, 0.8 m pools)
     * and the fire (#FFD49A 0.45, 1.6 m, 2% drift) are point lights and
     * light masks in client/willow.ts, where their radii can be the
     * spec's. The key comes in low from the east because that is where the
     * glass is; there is no sun, so it is cool and weak.
     */
    light: {
      time: 'afternoon',
      sunElev: 22,
      sunBearing: 90,
      sunColor: WILLOW_PALETTE.cool,
      // Raised from page 13's 0.35 / 0.24 after looking: those are relative
      // weights, and on this room's 45% walnut-and-shadow palette they left
      // the wainscot and chairs as silhouettes. The order is kept -- window
      // light over ceiling ambient, both well under the lamps.
      key: 0.55,
      ambient: 0.36,
      hemiSky: WILLOW_PALETTE.cool,
      // The bounce comes off the parquet, not off the near-black shadow
      // token, which would turn every underside to soot.
      hemiGround: WILLOW_PALETTE.floor,
      hemi: 0.8,
      fillColor: WILLOW_PALETTE.warm,
      fill: 0.36,
      lantern: 1,
      // A touch over 1.0, and no more: the brief is dull and contrastive,
      // and exposure lifts every surface at once.
      exposure: 1.1,
    },
    floor: WILLOW_PALETTE.floor,
    rug: WILLOW_PALETTE.panel,
    wall: WILLOW_PALETTE.wall,
    wainscot: WILLOW_PALETTE.wood,
    wood: WILLOW_PALETTE.wood,
    wood2: WILLOW_PALETTE.wood2,
    // Overcast rain over a brick courtyard: the exterior token at the top,
    // greying down. Atmosphere, not a surface, so outside the locked set.
    sky: [0x45586b, 0x536b83, 0x6a7d8e],
    fog: 0x3a4653,
    outside: 'rain',
    accent: WILLOW_PALETTE.accent,
  },
  {
    id: 'observatory',
    name: 'The Underwater Observatory',
    blurb:
      'A sealed visitor gallery eight metres down on a shallow reef. Acrylic viewing panels, warm desk lamps, and fish that have no idea you are revising.',
    layout: 'observatory',
    // Shaded, not outlined. The whole room is one quiet blue, and what
    // separates a pale composite wall from a blue-grey floor from a dark
    // steel frame is falloff across a surface. An ink line around every
    // box would flatten all three into the same cartoon.
    look: 'pixel',
    /**
     * CLEAR SHALLOW OCEAN DAY, the spec's one default atmosphere, as a
     * preset. Page 01 names it and page 14 gives the numbers.
     *
     * The key is page 14's "Exterior surface fill", #8ED9E5 at .58: blue
     * daylight arriving from above and in through the three main panels,
     * never from the side. The room's own broad light is the four ceiling
     * diffusers at .35, which is a flat neutral and so lives in the
     * ambient and the hemisphere rather than in a fixture. The eight task
     * lamps at .55 are point lights in client/observatory.ts, where their
     * radii can be the reading pools page 14 asks for.
     *
     * Page 14 forbids a blue or orange full-screen overlay, so the fill is
     * the water's own colour bouncing off the floor rather than a tint on
     * everything, and exposure stays near 1.
     */
    light: {
      time: 'afternoon',
      // Nearly overhead and a little north of it: at 8 m under a calm
      // surface the sun is a bright patch above you, not a direction.
      sunElev: 64,
      sunBearing: 352,
      sunColor: OBS_PALETTE.cool,
      // Lifted from 1.12 after the first screenshot pass. At 1.12 the key
      // was the only thing separating the pale composite wall from the
      // blue-grey floor, and it was not enough: the ceiling read as wet
      // concrete and every chair was a black silhouette. Page 02 allows
      // this -- lighting is a separate layer that never changes a base
      // token -- and the exposure stays where it was.
      key: 1.55,
      ambient: 0.56,
      hemiSky: OBS_PALETTE.cool,
      // The bounce comes off blue-grey rubber tile. Using the shadow
      // token here put cold navy under every upward-facing surface and
      // the pale composite ceiling resolved as wet concrete.
      hemiGround: OBS_PALETTE.floor,
      // 0.78: the hemisphere is the only thing reaching the pale band
      // above the dado and the underside of the ceiling panels, and page
      // 14 gives the four ceiling diffusers 0.35 of broad neutral room
      // light that has to come from somewhere.
      hemi: 0.78,
      fillColor: OBS_PALETTE.cool,
      fill: 0.42,
      lantern: 1,
      // Held just over 1. Page 02 forbids overexposed lighting and page 14
      // forbids a colour overlay, and exposure is the one control that
      // would undo the locked palette by lifting every surface at once.
      exposure: 1.06,
    },
    floor: OBS_PALETTE.floor,
    // No loose rugs on sealed rubber tile, so the rug role is the teal
    // runner down the centre aisle.
    rug: OBS_PALETTE.textile,
    wall: OBS_PALETTE.wall,
    wainscot: OBS_PALETTE.panel,
    wood: OBS_PALETTE.wood,
    wood2: OBS_PALETTE.wood2,
    // Open water, read from the seabed up towards the surface glow.
    // Atmosphere rather than a surface, so it sits outside the locked
    // sixteen, as the lodge's twilight and the carriage's sea do.
    sky: [0x0b2235, 0x133f5e, 0x23647c],
    // game.ts paints the background with `fog`, so this is the water the
    // player actually sees through the acrylic. Deliberately darker than
    // the SKY token: a lit room only reads as lit against water that is
    // darker than the room is.
    fog: 0x113c58,
    outside: 'ocean',
    accent: OBS_PALETTE.accent,
  },
  {
    id: 'petal',
    name: 'Petal & Stem Flower Shop',
    blurb:
      'A neighbourhood florist of cream plaster, sage cabinets and overflowing buckets. Spring rain streaks the windows, the shop smells of eucalyptus, and there is a quiet desk free at the back.',
    layout: 'petal',
    /**
     * Shaded, not outlined, for the same reason the conservatory is: an
     * inked hull round every petal turns a rose into a cartoon blob,
     * and page 01 asks for "rounded but physically plausible objects,
     * textured matte materials, clean silhouettes" — which is soft
     * falloff across cream plaster, not flat colour inside a line.
     */
    look: 'pixel',
    /**
     * GENTLE SPRING RAIN, the spec's one default atmosphere.
     *
     * Page 01 and page 14 both give it, and page 14 gives it as fixture
     * levels rather than as a time of day: rainy glazing #C9DFE8 at
     * .44, wrapping pendants and task lamps #FFD9A8 at .51 and .45,
     * the flower shelf strip at .28, the lounge floor lamp at .43 — and
     * the line the whole preset turns on, "no direct sun while
     * raining".
     *
     * So the key is weak and cool and most of the light in the room is
     * hemisphere: under a rainy spring sky there is no sun, only a
     * bright window wall. All the warmth comes from the lamps, which is
     * what keeps the shop cosy rather than grey. The user's brief and
     * the project's own rules agree with page 02 here — dull, cosy and
     * contrastive, never bright or saturated.
     *
     * The spec's optional CLEAR SPRING DAY is deliberately not built as
     * a second room: one room, one atmosphere.
     */
    light: {
      time: 'afternoon',
      // High and from the north-east, so what little directional light
      // there is arrives through the shop glazing rather than raking
      // along the floor. Page 14 allows one soft primary daylight
      // direction and no more.
      sunElev: 58,
      sunBearing: 25,
      sunColor: PETAL_PALETTE.cool,
      // .44 of a normal key, which is page 14's rainy-glazing level.
      key: 0.52,
      /*
       * Deliberately low, and lower than the conservatory's.
       *
       * The first pass lit this room at ambient .4 and hemisphere .92
       * and it came out washed: 36% cream walls and a pale limestone
       * floor under an even wash have nothing to be lighter *than*, so
       * the whole shop sat in one bright band with the lamps invisible
       * inside it. Page 02 asks for a cosy, dull, contrastive room, not
       * a bright one. Cutting the ambient fill is what gives the five
       * warm lamp pools something to read against.
       */
      ambient: 0.26,
      hemiSky: PETAL_PALETTE.cool,
      /**
       * The bounce off the floor, and the floor here is pale limestone
       * tile (A03 #D5C0A4), not planting.
       *
       * Taking this from a green or a shadow token sends everything
       * facing away from the windows to silhouette — the mistake the
       * conservatory had to correct — so it is the floor's own colour,
       * one step down in lightness.
       */
      hemiGround: 0x7d6e5c,
      hemi: 0.58,
      fillColor: PETAL_PALETTE.sky,
      fill: 0.2,
      // The lamps are the only warmth in a room with no sun, so they
      // carry it. Raised with the ambient cut: the two have to move
      // together or the room goes dim rather than contrastive.
      lantern: 0.85,
      // A touch under 1.0, and no further. Page 02 forbids a "glitter
      // effect" and page 14 a full-screen tint, and exposure is the one
      // control that would undo the locked palette by moving every
      // surface at once — so the room is darkened by cutting its fill
      // lights, not by pulling this down to hide them.
      exposure: 0.96,
    },
    floor: PETAL_PALETTE.floor,
    // No loose rugs on ceramic tile, so the rug role is the absorbent
    // threshold mat inside the door (A04, P12).
    rug: PETAL_PALETTE.panel,
    wall: PETAL_PALETTE.wall,
    wainscot: PETAL_PALETTE.panel,
    wood: PETAL_PALETTE.wood,
    wood2: PETAL_PALETTE.wood2,
    // Wet spring overcast: the exterior token at the top, hazing paler
    // towards the far side of the street. Atmosphere, not a surface, so
    // it sits outside the locked sixteen. game.ts paints the background
    // with `fog` rather than `sky`, and rain on glass reads darker than
    // the sky behind it, so the fog is a shade deeper than the envelope
    // or the whole weather layer disappears.
    sky: [0x6f8795, 0x819daa, 0x9db3ba],
    fog: 0x7d94a0,
    outside: 'rain',
    accent: PETAL_PALETTE.accent,
  },
  {
    id: 'teahouse',
    name: 'The Floating Teahouse',
    blurb:
      'A cedar pavilion on piers over a koi pond. Tatami, paper screens, an open verandah, and water moving under the floor all afternoon.',
    layout: 'teahouse',
    // Shaded, not outlined. Page 01 asks for "soft stylized 3D... rounded
    // but physically plausible objects, textured matte materials, clean
    // silhouettes and distinct warm/cool light", and an ink line around
    // every rafter would read as a cartoon, not a pavilion. The room is
    // carried by falloff across cedar and rush matting.
    look: 'pixel',
    /**
     * CLEAR SPRING AFTERNOON, page 01's one default atmosphere, as a
     * preset.
     *
     * Page 14 gives these as normalised weights rather than as a time of
     * day: pond daylight #C5E5EA at 0.62 from three sides, paper pendants
     * #FFD8A3 at 0.42, tea counter at 0.45, desk lamps at 0.36, and a
     * water-reflected fill #C5E5EA at 0.12. The two that belong to the
     * room as a whole are here; the pendants, the counter and the desk
     * lamps are point lights in client/teahouse.ts, where their radii can
     * be what page 14 asks for.
     *
     * The key is high and soft rather than a sunbeam: page 14 says
     * "diffuse reflected blue-green fill... no sharp sunbeam", so the sun
     * is a warm-neutral wash from the south-west — the three-quarter view
     * page 01 frames the room from — and the cool half of the contrast
     * comes off the water as fill, not as a filter over everything.
     */
    light: {
      time: 'afternoon',
      sunElev: 54,
      sunBearing: 218,
      // Warm-neutral spring daylight, not the orange of a golden hour.
      // Page 02 forbids a generic orange tint, and this is the one value
      // that would put one over every surface at once.
      sunColor: 0xfff1dc,
      // Well under the library's 2.1. The brief asks for dull,
      // contrastive, cozy colour, and a hot key flattens matte cedar
      // into tan card.
      key: 1.06,
      ambient: 0.26,
      hemiSky: TEAHOUSE_PALETTE.cool,
      /*
       * The bounce comes off cedar, not out of the shadow token.
       *
       * With shadow here the cream shoji paper saw cool sky above and
       * near-black below and resolved as concrete. With the floor
       * token the sand walls still read olive, because the only other
       * thing reaching them was the cyan of the pond: a cool sky over
       * a pale ground turns #D9C5A0 green. The deck timber is what
       * actually bounces light up a wall in this room, and 0.38 is
       * low enough that the hemisphere is fill rather than the key.
       */
      hemiGround: TEAHOUSE_PALETTE.wood2,
      hemi: 0.38,
      // Page 14's "water reflected fill": the pond throwing cool light up
      // under the eaves from the open east side.
      fillColor: TEAHOUSE_PALETTE.cool,
      fill: 0.24,
      lantern: 1,
      // Deliberately under the library's 1.12. Exposure is the one
      // control that would undo the whole locked palette by lifting
      // every surface at once.
      exposure: 0.95,
    },
    floor: TEAHOUSE_PALETTE.floor,
    // The tatami mats are modelled where page 04 puts them, so the rug
    // role here is the zabuton textile rather than a floor covering.
    rug: TEAHOUSE_PALETTE.textile,
    wall: TEAHOUSE_PALETTE.wall,
    wainscot: TEAHOUSE_PALETTE.wood2,
    wood: TEAHOUSE_PALETTE.wood,
    wood2: TEAHOUSE_PALETTE.wood2,
    // Pale spring overcast down to haze on the far bank. Atmosphere, not
    // a surface, so it sits outside the locked set — as the carriage's
    // sea and the lodge's dusk do.
    sky: [0x8fb0bb, 0xa7c7ce, 0xcfe0e2],
    fog: 0xa3bec4,
    outside: 'morning',
    accent: TEAHOUSE_PALETTE.accent,
  },
  {
    id: 'parlour',
    name: 'Strawberry Scoop',
    blurb:
      'A retro ice cream parlour on a summer afternoon. Pastel booths, a soda fountain, twelve pans of gelato under the glass, and the street going by outside the window.',
    layout: 'parlour',
    /**
     * Shaded, not outlined. Page 01 asks for "soft stylized 3D...
     * rounded but physically plausible objects, textured matte
     * materials" and forbids exaggerated bloom; an ink hull round every
     * scoop and chrome tap turns the display case into a sticker. This
     * room is carried by soft falloff across pale cream surfaces.
     */
    look: 'pixel',
    /**
     * SUNNY SUMMER AFTERNOON, page 01's default atmosphere, as a preset.
     *
     * Page 14 gives it as five fixtures with relative levels: window
     * daylight #E0F1FA at .64 with "soft shadow to west, no direct
     * sun", two booth pendants #FFE5BC at .47, two display strips
     * #E0F1FA at .48, eight task lamps #FFE5BC at .43 and four ceiling
     * diffusers #FFF8EB at .34. The two that belong to the room as a
     * whole are here; the pendants, the strips and the lamps are in
     * client/parlour.ts, where their pools can be the size page 14
     * asks for.
     *
     * The key comes from the east because that is where the glazing is,
     * and it is cool and weak rather than a hard summer sun: page 14's
     * "soft shadow to west, no direct sun" plus page 02's ban on "pure
     * white glare". All the warmth in the room is a filament.
     */
    light: {
      time: 'afternoon',
      // High and from the street side, so the daylight rakes in through
      // the three east windows and falls west across the floor.
      /*
        * East by north, which is what puts the fill on the shopfittings.
        *
        * game.ts aims the fill light at the opposite corner from the
        * key, so the two together decide which way a surface may face
        * and still be lit. Every counter front in this room faces
        * south, into the camera: with the key swung round to the
        * south-east the fill went north with it and the case, the
        * service counter and the fountain all resolved on ambient
        * alone -- #A5D6C2 mint reading as dark teal. From the
        * east-north-east the key still arrives through the street
        * glazing and still throws its shadow west, as page 14
        * requires, and the fill lands square on the fronts.
        */
      sunElev: 44,
      sunBearing: 112,
      sunColor: PARLOUR_PALETTE.cool,
      // .8 and not the 1.1 the first pass used. Page 14 asks for "soft
      // shadow to west, no direct sun" and page 02 for cosy, dull and
      // contrastive: at full strength 40% cream walls and a cream floor
      // simply clipped, and the room photographed at luma 160 with no
      // shadow left in it to read shape by.
      key: 1.05,
      // .26 and not lower. With shadow maps off, ambient is the only
      // light a south-facing vertical surface gets at all -- and every
      // shopfitting in this room faces south, into the camera. At .2
      // the mint case front resolved as dark teal.
      ambient: 0.36,
      hemiSky: PARLOUR_PALETTE.sky,
      // The bounce comes off cream and blush porcelain tiles, so the
      // ground half of the hemisphere is the floor token. The shadow
      // token here put a plum cast under every cream surface and the
      // whole room resolved grey.
      hemiGround: PARLOUR_PALETTE.floor,
      // The hemisphere is what was blowing the room out: it reaches
      // every upward face at once, and in a room whose walls, ceiling
      // and floor are all pale there is nothing for it to fall off
      // against. Down from .74, with the warm fill up to carry the
      // afternoon instead, which is where page 14 puts the warmth.
      hemi: 0.42,
      fillColor: PARLOUR_PALETTE.warm,
      // The fill comes from opposite the key, so it is what lifts the
      // faces the key never reaches: the counter fronts, the case and
      // the booth, which are the room.
      fill: 0.58,
      lantern: 1,
      /*
        * Under 1.0, deliberately.
        *
        * Page 02 forbids "pure white glare" and asks for cosy, dull and
        * contrastive. Shadow maps are off across this game for frame
        * budget, so nothing in the room is cast into shade by geometry:
        * the only separation between a cream wall, a cream ceiling and a
        * cream floor is how steeply each faces the key. At exposure 1.0
        * with a strong hemisphere all three resolved to the same pale
        * value and the room photographed hazy. The hemisphere is down,
        * the key is up, and this takes the top off what is left.
        */
      exposure: 0.95,
    },
    floor: PARLOUR_PALETTE.floor,
    // No rugs on a tiled parlour floor, so the rug role is the entry mat
    // inside the door.
    rug: PARLOUR_PALETTE.accent,
    wall: PARLOUR_PALETTE.wall,
    wainscot: PARLOUR_PALETTE.panel,
    wood: PARLOUR_PALETTE.wood,
    wood2: PARLOUR_PALETTE.wood2,
    // Summer afternoon sky: the exterior token in the middle, deeper
    // overhead and hazing pale towards the storefronts. Atmosphere
    // rather than a surface, so it sits outside the locked sixteen.
    sky: [0x7fb4cf, 0x9ecbe1, 0xc9e3ef],
    fog: 0xaed3e3,
    outside: 'morning',
    accent: PARLOUR_PALETTE.accent,
  },
  {
    id: 'paper',
    name: 'The Paper Corner',
    blurb:
      'A Japanese-inspired stationery shop. Slanted racks of paper, a long craft table, test pens on a string, and a quiet street through the glass on an overcast morning.',
    layout: 'paper',
    // Shaded, not outlined. Page 01 asks for "rounded but physically
    // plausible objects, textured matte materials, clean silhouettes",
    // and page 02 forbids a flat recolour; a room of ivory plaster and
    // pale oak inside a thick ink line reads as a cartoon, and the one
    // thing carrying a 42%-ivory room is falloff across a surface.
    look: 'pixel',
    /**
     * OVERCAST MORNING, the spec's one default atmosphere, as a preset.
     *
     * Page 14 gives these as normalised weights rather than as a time of
     * day: overcast window #D8E8F2 at 0.58, ceiling diffusers #FFF8E8 at
     * 0.35, task lamps #FFE0AD at 0.48, checkout pendants at 0.42, a
     * display strip at 0.22. The two that belong to the room as a whole
     * are here; the lamps, the pendants and the strip are lights in
     * client/paper.ts, where their radii can be what page 14 asks for.
     *
     * The key comes from the east at a low angle because that is where
     * the glass is, and page 14 says so in as many words: "Diffuse from
     * east; no hard shadows". It is cool and weak on purpose -- an
     * overcast sky is a big soft source, not a sun -- and the warmth in
     * the room comes from the lamps rather than from a filter over
     * everything, which page 02 forbids outright.
     */
    light: {
      time: 'morning',
      // Low and from the east: a bright overcast sky seen through a
      // shopfront, not a sun. High enough to reach the back of the room
      // across sixteen metres, low enough to rake the floorboards.
      sunElev: 27,
      sunBearing: 90,
      sunColor: PAPER_PALETTE.cool,
      // 0.58 is page 14's overcast window level. It is the brightest
      // thing in the room, as it should be in a shop with one glass
      // wall, but it is under a sun's intensity because there is no sun.
      key: 0.58,
      // 0.35, page 14's ceiling diffusers: "Broad neutral light; no
      // blowout on paper". The room is 42% ivory and 15% paper white, so
      // this is the number that decides whether the shop reads as paper
      // or as a lightbox. It is deliberately low.
      ambient: 0.35,
      hemiSky: PAPER_PALETTE.cool,
      // The bounce comes off a pale oak floor. With the shadow token
      // here the ivory plaster saw cool sky above and charcoal below and
      // resolved as wet concrete; the floor token puts the timber back
      // under it without touching a base colour.
      hemiGround: PAPER_PALETTE.floor,
      hemi: 0.52,
      // Warm fill, not a warm filter. Page 02 forbids an orange wash and
      // page 14 repeats it, so this is the lamps' bounce off the oak at
      // the back of the shop rather than a tint on the whole frame.
      fillColor: PAPER_PALETTE.warm,
      fill: 0.3,
      lantern: 1,
      // Under 1.0 on purpose. The brief asks for calm, muted, contrastive
      // colour, and exposure is the one control that would undo the whole
      // palette by lifting every surface at once -- which in a room this
      // pale means blowing the paper out to white, the single thing page
      // 02 forbids by name ("No pure white glare").
      exposure: 0.96,
    },
    floor: PAPER_PALETTE.floor,
    // There is no rug in the shop. Page 05's main textile is the butter
    // yellow on fourteen chair pads, so the rug role carries that.
    rug: PAPER_PALETTE.textile,
    wall: PAPER_PALETTE.wall,
    // Page 04 A02: a 1.0 m dusty blue lower panel under ivory plaster.
    wainscot: PAPER_PALETTE.panel,
    wood: PAPER_PALETTE.wood,
    wood2: PAPER_PALETTE.wood2,
    // A flat overcast morning: pale grey-blue all the way down, with no
    // sun anywhere in it. Atmosphere rather than a surface, so it sits
    // outside the locked set, as the lodge's dusk and the carriage's sea
    // do.
    sky: [0xa8bccc, 0xb6c9d7, 0xcfdce4],
    fog: 0xbcccd6,
    outside: 'morning',
    accent: PAPER_PALETTE.accent,
  },
  {
    id: 'vinyl',
    name: 'Vinyl & Velvet Record Shop',
    blurb:
      'A neighbourhood record shop at rainy blue hour. Walnut bins, a turning record, velvet armchairs and amber desk lamps against the wet street.',
    layout: 'vinyl',
    look: 'pixel',
    /**
     * RAINY BLUE HOUR, page 01's one default atmosphere.
     *
     * Page 14: one soft daylight direction — the window fill, #B3C8E2 at
     * 0.40 from the east, no direct sun in rain — plus the local lamp
     * pools. So the key is the cool window fill and it is low; the warm
     * half of the contrast is the lamps in client/vinyl.ts, and the
     * hemisphere bounces off walnut so the parchment walls do not go grey.
     */
    light: {
      time: 'afternoon',
      sunElev: 22,
      sunBearing: 90,
      sunColor: VINYL_PALETTE.cool,
      key: 0.78,
      ambient: 0.36,
      hemiSky: VINYL_PALETTE.cool,
      hemiGround: VINYL_PALETTE.wood2,
      hemi: 0.58,
      fillColor: VINYL_PALETTE.warm,
      fill: 0.16,
      lantern: 1,
      exposure: 0.98,
    },
    floor: VINYL_PALETTE.floor,
    rug: VINYL_PALETTE.panel,
    wall: VINYL_PALETTE.wall,
    wainscot: VINYL_PALETTE.panel,
    wood: VINYL_PALETTE.wood,
    wood2: VINYL_PALETTE.wood2,
    // Wet blue-hour air beyond the glass. Atmosphere, not a surface.
    sky: [0x3e4f66, 0x526a85, 0x687e98],
    fog: 0x3a4a5e,
    outside: 'rain',
    accent: VINYL_PALETTE.accent,
  },
];


/**
 * The theme a custom room plays under, from its design: the light preset
 * for its time of day and its own wall, trim and floor colours. Kept out of
 * THEMES, which is the daily rotation; a custom room is never a daily room.
 */
export function customTheme(design: CustomDesign): Theme {
  const light = PRESETS[design.time];
  const night = design.time === 'night';
  const wall = WALL_COLORS[design.wall] ?? WALL_COLORS[0]!;
  const trim = TRIM_COLORS[design.trim] ?? TRIM_COLORS[0]!;
  const floor = FLOOR_COLORS[design.floor] ?? FLOOR_COLORS[0]!;
  const SKY: Record<Theme['outside'], number[]> = {
    sunset: [0xffb46b, 0xff7a94, 0x4a3a6a],
    night: [0x1b2340, 0x2a2a52, 0x11162a],
    rain: [0x8fa3b0, 0x6d8392, 0x4a5a66],
    morning: [0xffe6a8, 0xffc98a, 0xa8d8e8],
    snow: [0xc9d6e2, 0xaabccb, 0x8aa8c4],
    // Only the observatory sits under water; a custom room never does,
    // but the record wants every backdrop, so it borrows a deep blue.
    ocean: [0x2a5a72, 0x1d4458, 0x10283a],
  };
  return {
    id: 'custom',
    name: design.name,
    blurb: 'A study room someone furnished themselves.',
    layout: 'custom',
    look: 'pixel',
    // Indoors, the lamps are the room's own: light them in the evening.
    light: { ...light, lantern: night ? 1 : light.time === 'golden' ? 0.7 : 0.35 },
    floor,
    rug: floor,
    wall,
    wainscot: trim,
    wood: 0x8a5a3b,
    wood2: 0x5a3a28,
    sky: SKY[design.outside],
    fog: night ? 0x15121c : 0x2a1f2d,
    outside: design.outside,
    accent: 0xff5fa2,
  };
}

export const CUSTOM_THEME: Theme = customTheme(starterDesign());

export const THEME_BY_ID: Record<string, Theme> = {
  ...Object.fromEntries(THEMES.map((t) => [t.id, t])),
  custom: CUSTOM_THEME,
};

/** The four park rooms, in the order they are posted. */
export const PARK_THEME_IDS = [
  'park-morning',
  'park-afternoon',
  'park-golden',
  'park-night',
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
