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
const PS = PAPER_SCALE;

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
export const PAPER_HALF_X = 6 * PS;
export const PAPER_HALF_Z = 4 * PS;

/** Page 04 A06: a 3.2 m ivory plaster ceiling. Low, which is the cosiness. */
export const PAPER_CEIL = 3.2 * PS;

/**
 * Seat heights in the spec's metres, read off the furniture page and off
 * what client/paper.ts actually builds, not guessed. Every piece stacks a
 * cushion or a pad on its frame, and a value a few centimetres low sinks
 * the animal into the seat.
 */
/** F04 study chair: 0.84 m overall, oak frame plus the butter-yellow pad. */
const SEAT_STUDY = 0.45 * PS;
/** F06 journal armchair: 0.9 m overall, deeper cushion so it sits lower. */
const SEAT_JOURNAL = 0.42 * PS;
/** F08 pen-test stool: 0.46 m, the round blue cushion is the whole seat. */
const SEAT_STOOL = 0.46 * PS;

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
  { id: 'letter1', kind: 'chair', label: 'Letter desk, by the north end', x: 4.85 * PS, z: -3.3 * PS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter2', kind: 'chair', label: 'Letter desk, second', x: 4.85 * PS, z: -2.3 * PS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter3', kind: 'chair', label: 'Letter desk, third', x: 4.85 * PS, z: -1.3 * PS, ry: E, seatY: SEAT_STUDY },
  { id: 'letter4', kind: 'chair', label: 'Letter desk, by the counter', x: 4.85 * PS, z: -0.3 * PS, ry: E, seatY: SEAT_STUDY },
  // 04 Journal lounge: two F06 armchairs turned in towards the low table
  // between them, backs to the west wall's panelling.
  { id: 'journal1', kind: 'armchair', label: 'Journal armchair, north side', x: -4.9 * PS, z: -0.95 * PS, ry: S, seatY: SEAT_JOURNAL },
  { id: 'journal2', kind: 'armchair', label: 'Journal armchair, south side', x: -4.9 * PS, z: 0.95 * PS, ry: N, seatY: SEAT_JOURNAL },
  // 05 Craft study table: 3.1 m of light oak in the middle of the shop,
  // three chairs a side, the tool tray down the centre line.
  { id: 'craft1', kind: 'chair', label: 'Craft table, north west', x: -1.05 * PS, z: -1.05 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft2', kind: 'chair', label: 'Craft table, north middle', x: 0, z: -1.05 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft3', kind: 'chair', label: 'Craft table, north east', x: 1.05 * PS, z: -1.05 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'craft4', kind: 'chair', label: 'Craft table, south west', x: -1.05 * PS, z: 1.05 * PS, ry: N, seatY: SEAT_STUDY },
  { id: 'craft5', kind: 'chair', label: 'Craft table, south middle', x: 0, z: 1.05 * PS, ry: N, seatY: SEAT_STUDY },
  { id: 'craft6', kind: 'chair', label: 'Craft table, south east', x: 1.05 * PS, z: 1.05 * PS, ry: N, seatY: SEAT_STUDY },
  // 06 Pen testing: two stools at the east counter, page 06's own wall.
  { id: 'pen1', kind: 'stool', label: 'Pen testing counter, north stool', x: 4.95 * PS, z: 1.2 * PS, ry: E, seatY: SEAT_STOOL },
  { id: 'pen2', kind: 'stool', label: 'Pen testing counter, south stool', x: 4.95 * PS, z: 2.0 * PS, ry: E, seatY: SEAT_STOOL },
  // 08 Quiet writing desks: four along the south wall under the
  // shopfront, each with its own lamp. Page 06 says approach from north.
  { id: 'quiet1', kind: 'chair', label: 'Quiet writing desk, first', x: -2.2 * PS, z: 2.94 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet2', kind: 'chair', label: 'Quiet writing desk, second', x: -0.75 * PS, z: 2.94 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet3', kind: 'chair', label: 'Quiet writing desk, third', x: 0.7 * PS, z: 2.94 * PS, ry: S, seatY: SEAT_STUDY },
  { id: 'quiet4', kind: 'chair', label: 'Quiet writing desk, fourth', x: 2.15 * PS, z: 2.94 * PS, ry: S, seatY: SEAT_STUDY },
];

export type LayoutId = 'library' | 'park' | 'train' | 'greenhouse' | 'lodge' | 'paper';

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
  paper: mkLayout('paper', PAPER_SEATS, {
    // The inside faces of the shell, less the player's own radius.
    bounds: { x: 5.6 * PS, z: 3.6 * PS },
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
    camBounds: { x: 8.8 * PS, z: 6.8 * PS, minY: 0.9, maxY: 5.2 * PS },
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
    spawn: { x: -0.5 * PS, z: 2.1 * PS, yaw: N },
    fallback: { x: -0.5 * PS, z: 2.1 * PS },
    places: [
      { name: 'PAPER', x: -3.8 * PS, z: -3.3 * PS },
      { name: 'CHECKOUT', x: -0.1 * PS, z: -3.0 * PS },
      { name: 'LETTERS', x: 5.4 * PS, z: -1.8 * PS },
      { name: 'LOUNGE', x: -4.9 * PS, z: 0 },
      { name: 'CRAFT', x: 0, z: 0 },
      { name: 'PENS', x: 5.5 * PS, z: 1.6 * PS },
      { name: 'ENTRY', x: -4.4 * PS, z: 3.0 * PS },
      { name: 'QUIET', x: 0, z: 3.5 * PS },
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
