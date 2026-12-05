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

export type LayoutId = 'library' | 'park' | 'train' | 'greenhouse' | 'lodge' | 'willow';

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
    camBounds: { x: 16.5, z: 13.5, minY: 0.9, maxY: 10.5 },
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
    camBounds: { x: 7.7 * LS, z: 5.7 * LS, minY: 0.9, maxY: 2.7 * LS },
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
