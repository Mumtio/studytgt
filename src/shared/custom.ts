/* ------------------------------------------------------------------ *
 * Custom rooms: a room a player furnishes themselves.
 *
 * Every other room is authored once, in code, and its seats are a fixed
 * list in rooms.ts. A custom room is data instead: a floor size, wall and
 * floor finishes, a time of day, and a list of placed pieces. Its seats
 * are derived from the pieces, so the server can validate a seat in a
 * custom room exactly as it does in the library: by looking it up in the
 * room's Layout.
 *
 * This file is shared by client and server, so it holds only data and
 * arithmetic. What each piece looks like lives in src/client/pieces/.
 * ------------------------------------------------------------------ */

import type { Layout, Seat, SeatKind, TimeOfDay } from './rooms';

/** The room a piece was taken from, for the build tray's filter. */
export type PieceSource = 'library' | 'park' | 'train' | 'greenhouse' | 'lodge';

export type PieceCat =
  | 'seating'
  | 'tables'
  | 'storage'
  | 'lighting'
  | 'plants'
  | 'decor'
  | 'kitchen'
  | 'small'
  | 'outdoor';

/**
 * Where a piece may go.
 * - floor: stands on the floor.
 * - wall: hangs on the nearest wall, facing into the room.
 * - ceiling: hangs from the ceiling.
 * - surface: sits on top of whatever table is under it, or on the floor.
 * - flat: lies on the floor and can be walked over (rugs, mats).
 */
export type PieceMount = 'floor' | 'wall' | 'ceiling' | 'surface' | 'flat';

/** Which row of swatches recolours a piece. 'none' means it is fixed. */
export type SwatchFamily = 'wood' | 'fabric' | 'paint' | 'plant' | 'none';

/** A seat on a piece, in the piece's own axes (built facing +Z). */
export type PieceSeat = { dx: number; dz: number; ry: number; y: number; kind: SeatKind };

export type PieceDef = {
  id: string;
  name: string;
  cat: PieceCat;
  src: PieceSource;
  mount: PieceMount;
  tint: SwatchFamily;
  /** Index into the family's swatch row a fresh piece starts with. */
  tone: number;
  seats?: PieceSeat[];
  /**
   * Whether the player walks into it. Rugs, cushions and small things on
   * tables are not solid; everything else is, by its built bounding box.
   */
  solid: boolean;
  /** Emits a real point light (subject to the room's light budget). */
  lamp?: boolean;
};

const P = Math.PI;
/** Lodge pieces are modelled in metres and scaled into game units. */
export const LODGE_K = 1.45;
/** Greenhouse and train pieces likewise, at their rooms' own scale. */
export const GH_K = 1.5;
export const TRAIN_K = 1.5;

function seat(dx: number, dz: number, ry: number, y: number, kind: SeatKind): PieceSeat {
  return { dx, dz, ry, y, kind };
}

/**
 * Every placeable piece. The order is the build tray's order inside each
 * category. Ids are permanent: they are stored in saved rooms.
 */
export const PIECES: PieceDef[] = [
  /* ------------------------------ library ----------------------------- */
  { id: 'lib-desk', name: 'Lamp reading desk', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true, lamp: true },
  { id: 'lib-chair', name: 'Library chair', cat: 'seating', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true, seats: [seat(0, 0, 0, 0.66, 'chair')] },
  { id: 'lib-bookcase', name: 'Tall bookcase', cat: 'storage', src: 'library', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'lib-shelf', name: 'Freestanding shelf', cat: 'storage', src: 'library', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'lib-longtable', name: 'Long study table', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-roundtable', name: 'Round jar table', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-stool', name: 'Round stool', cat: 'seating', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true, seats: [seat(0, 0, 0, 0.65, 'stool')] },
  { id: 'lib-armchair', name: 'Big armchair', cat: 'seating', src: 'library', mount: 'floor', tint: 'fabric', tone: 0, solid: true, seats: [seat(0, 0.05, 0, 0.7, 'armchair')] },
  { id: 'lib-cushion', name: 'Floor cushion', cat: 'seating', src: 'library', mount: 'flat', tint: 'fabric', tone: 0, solid: false, seats: [seat(0, 0, 0, 0.2, 'cushion')] },
  { id: 'lib-lowtable', name: 'Low tea table', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-plant', name: 'Leafy pot plant', cat: 'plants', src: 'library', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'lib-pendant', name: 'Pendant lamp', cat: 'lighting', src: 'library', mount: 'ceiling', tint: 'paint', tone: 0, solid: false, lamp: true },
  { id: 'lib-counter', name: 'Coffee counter', cat: 'kitchen', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-cupshelf', name: 'Cup and tin shelf', cat: 'kitchen', src: 'library', mount: 'wall', tint: 'wood', tone: 1, solid: true },
  { id: 'lib-crafttable', name: 'Craft table', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-sofa', name: 'Reading sofa', cat: 'seating', src: 'library', mount: 'floor', tint: 'fabric', tone: 1, solid: true, seats: [seat(-0.8, 0.1, 0, 0.69, 'bench'), seat(0.8, 0.1, 0, 0.69, 'bench')] },
  { id: 'lib-reception', name: 'Reception desk', cat: 'tables', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true },
  { id: 'lib-picture', name: 'Framed picture', cat: 'decor', src: 'library', mount: 'wall', tint: 'wood', tone: 0, solid: false },
  { id: 'lib-windowbench', name: 'Window bench', cat: 'seating', src: 'library', mount: 'floor', tint: 'wood', tone: 0, solid: true, seats: [seat(-0.8, 0.1, 0, 0.69, 'bench'), seat(0.8, 0.1, 0, 0.69, 'bench')] },
  { id: 'lib-rug', name: 'Woven rug', cat: 'decor', src: 'library', mount: 'flat', tint: 'fabric', tone: 2, solid: false },
  { id: 'lib-window', name: 'Paned window', cat: 'decor', src: 'library', mount: 'wall', tint: 'wood', tone: 0, solid: false },

  /* -------------------------------- park ------------------------------ */
  { id: 'park-chair', name: 'Garden chair', cat: 'seating', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true, seats: [seat(0, 0, 0, 0.66, 'chair')] },
  { id: 'park-bench', name: 'Oak ring bench', cat: 'seating', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true, seats: [seat(-0.5, 0.05, 0, 0.62, 'bench'), seat(0.5, 0.05, 0, 0.62, 'bench')] },
  { id: 'park-picnictable', name: 'Communal table', cat: 'tables', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-desk', name: 'Pond-side desk', cat: 'tables', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true, lamp: true },
  { id: 'park-cafetable', name: 'Cafe round table', cat: 'tables', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-blanket', name: 'Picnic blanket', cat: 'seating', src: 'park', mount: 'flat', tint: 'fabric', tone: 4, solid: false, seats: [seat(-0.66, 0, 0, 0.22, 'cushion'), seat(0.66, 0, 0, 0.22, 'cushion')] },
  { id: 'park-lantern', name: 'Hanging lantern post', cat: 'lighting', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true, lamp: true },
  { id: 'park-lamppost', name: 'Path lamp post', cat: 'lighting', src: 'park', mount: 'floor', tint: 'wood', tone: 7, solid: true, lamp: true },
  { id: 'park-tree', name: 'Round tree', cat: 'plants', src: 'park', mount: 'floor', tint: 'plant', tone: 0, solid: true },
  { id: 'park-cherry', name: 'Cherry tree', cat: 'plants', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-willow', name: 'Willow tree', cat: 'plants', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-oak', name: 'Old oak', cat: 'plants', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-flowers', name: 'Flower patch', cat: 'plants', src: 'park', mount: 'flat', tint: 'none', tone: 0, solid: false },
  { id: 'park-pot', name: 'Terracotta planter', cat: 'plants', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-planter', name: 'Long planter box', cat: 'plants', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-cattails', name: 'Cattails', cat: 'plants', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: false },
  { id: 'park-pond', name: 'Lily pond', cat: 'outdoor', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-boulder', name: 'Mossy boulder', cat: 'outdoor', src: 'park', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'park-toadstools', name: 'Toadstools and pebbles', cat: 'outdoor', src: 'park', mount: 'flat', tint: 'none', tone: 0, solid: false },
  { id: 'park-fence', name: 'Garden fence', cat: 'outdoor', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-gate', name: 'Garden gate arch', cat: 'outdoor', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: false },
  { id: 'park-pergola', name: 'Wisteria pergola', cat: 'outdoor', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: false },
  { id: 'park-shelf', name: 'Pergola bookshelf', cat: 'storage', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-notice', name: 'Noticeboard', cat: 'decor', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-sign', name: 'Welcome sign', cat: 'decor', src: 'park', mount: 'floor', tint: 'wood', tone: 2, solid: true },
  { id: 'park-kiosk', name: 'Acorn cafe kiosk', cat: 'kitchen', src: 'park', mount: 'floor', tint: 'fabric', tone: 4, solid: true },
  { id: 'park-basket', name: 'Picnic basket', cat: 'small', src: 'park', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'park-bunting', name: 'Bunting', cat: 'decor', src: 'park', mount: 'wall', tint: 'none', tone: 0, solid: false },

  /* ------------------------------- train ------------------------------ */
  {
    // One bay as the carriage has it: two single seats facing across the
    // table, BAY_DX = 0.665 m either side of it.
    id: 'train-bay', name: 'Facing seat bay', cat: 'seating', src: 'train', mount: 'floor', tint: 'fabric', tone: 8, solid: true,
    seats: [
      seat(0, -0.665 * TRAIN_K, 0, 0.47 * TRAIN_K, 'booth'),
      seat(0, 0.665 * TRAIN_K, P, 0.47 * TRAIN_K, 'booth'),
    ],
  },
  { id: 'train-seat', name: 'Double carriage seat', cat: 'seating', src: 'train', mount: 'floor', tint: 'fabric', tone: 8, solid: true, seats: [seat(-0.27 * TRAIN_K, 0.02, 0, 0.47 * TRAIN_K, 'booth'), seat(0.27 * TRAIN_K, 0.02, 0, 0.47 * TRAIN_K, 'booth')] },
  { id: 'train-table', name: 'Bay table', cat: 'tables', src: 'train', mount: 'floor', tint: 'wood', tone: 8, solid: true },
  { id: 'train-lamp', name: 'Swivel reading lamp', cat: 'lighting', src: 'train', mount: 'wall', tint: 'none', tone: 0, solid: false, lamp: true },
  { id: 'train-rack', name: 'Luggage rack', cat: 'storage', src: 'train', mount: 'wall', tint: 'none', tone: 0, solid: false },
  { id: 'train-luggage', name: 'Suitcase stack', cat: 'storage', src: 'train', mount: 'floor', tint: 'paint', tone: 2, solid: true },
  { id: 'train-map', name: 'Framed route map', cat: 'decor', src: 'train', mount: 'wall', tint: 'none', tone: 0, solid: false },
  { id: 'train-clock', name: 'Carriage clock', cat: 'decor', src: 'train', mount: 'wall', tint: 'none', tone: 0, solid: false },
  { id: 'train-bin', name: 'Waste bin', cat: 'decor', src: 'train', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'train-pole', name: 'Grab pole', cat: 'decor', src: 'train', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'train-cabinet', name: 'Service cabinet', cat: 'kitchen', src: 'train', mount: 'floor', tint: 'wood', tone: 6, solid: true },
  { id: 'train-trolley', name: 'Tea trolley', cat: 'kitchen', src: 'train', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'train-perch', name: 'Fold-down perch', cat: 'seating', src: 'train', mount: 'floor', tint: 'fabric', tone: 8, solid: true, seats: [seat(0, 0, 0, 0.7 * TRAIN_K, 'stool')] },
  { id: 'train-kit', name: 'Journal and ticket', cat: 'small', src: 'train', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'train-snack', name: 'Tea and a sandwich', cat: 'small', src: 'train', mount: 'surface', tint: 'none', tone: 0, solid: false },

  /* ----------------------------- greenhouse --------------------------- */
  { id: 'gh-sharedtable', name: 'Pale timber table', cat: 'tables', src: 'greenhouse', mount: 'floor', tint: 'wood', tone: 3, solid: true },
  { id: 'gh-sharedchair', name: 'Sage frame chair', cat: 'seating', src: 'greenhouse', mount: 'floor', tint: 'paint', tone: 1, solid: true, seats: [seat(0, 0, 0, 0.675, 'chair')] },
  { id: 'gh-windowdesk', name: 'Window desk', cat: 'tables', src: 'greenhouse', mount: 'floor', tint: 'wood', tone: 3, solid: true, lamp: true },
  { id: 'gh-windowchair', name: 'Rattan chair', cat: 'seating', src: 'greenhouse', mount: 'floor', tint: 'fabric', tone: 3, solid: true, seats: [seat(0, 0, 0, 0.66, 'chair')] },
  { id: 'gh-benchdesk', name: 'Bench desk', cat: 'tables', src: 'greenhouse', mount: 'floor', tint: 'wood', tone: 3, solid: true },
  { id: 'gh-bench', name: 'Cushioned bench', cat: 'seating', src: 'greenhouse', mount: 'floor', tint: 'fabric', tone: 6, solid: true, seats: [seat(-0.38 * GH_K, 0.02, 0, 0.675, 'bench'), seat(0.38 * GH_K, 0.02, 0, 0.675, 'bench')] },
  { id: 'gh-nookchair', name: 'Wicker nook chair', cat: 'seating', src: 'greenhouse', mount: 'floor', tint: 'fabric', tone: 7, solid: true, seats: [seat(0, 0.03, 0, 0.63, 'armchair')] },
  { id: 'gh-sidetable', name: 'Round side table', cat: 'tables', src: 'greenhouse', mount: 'floor', tint: 'paint', tone: 1, solid: true },
  { id: 'gh-potting', name: 'Potting bench', cat: 'kitchen', src: 'greenhouse', mount: 'floor', tint: 'wood', tone: 3, solid: true },
  { id: 'gh-teacounter', name: 'Tea counter', cat: 'kitchen', src: 'greenhouse', mount: 'floor', tint: 'paint', tone: 1, solid: true },
  { id: 'gh-standlow', name: 'Low plant stand', cat: 'plants', src: 'greenhouse', mount: 'floor', tint: 'paint', tone: 1, solid: true },
  { id: 'gh-standtall', name: 'Tall plant stand', cat: 'plants', src: 'greenhouse', mount: 'floor', tint: 'paint', tone: 1, solid: true },
  { id: 'gh-mat', name: 'Coir entry mat', cat: 'decor', src: 'greenhouse', mount: 'flat', tint: 'none', tone: 0, solid: false },
  { id: 'gh-fern', name: 'Fern cluster', cat: 'plants', src: 'greenhouse', mount: 'floor', tint: 'none', tone: 0, solid: false },
  { id: 'gh-monstera', name: 'Monstera', cat: 'plants', src: 'greenhouse', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'gh-vine', name: 'Hanging vine', cat: 'plants', src: 'greenhouse', mount: 'ceiling', tint: 'none', tone: 0, solid: false },
  { id: 'gh-flowerpot', name: 'Flower pot', cat: 'plants', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-succulent', name: 'Succulent', cat: 'plants', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-bed', name: 'Raised planting bed', cat: 'plants', src: 'greenhouse', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'gh-fountain', name: 'Stone fountain', cat: 'outdoor', src: 'greenhouse', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'gh-label', name: 'Plant label', cat: 'small', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-can', name: 'Watering can', cat: 'small', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-tools', name: 'Potting tools', cat: 'small', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-kit', name: 'Notebook and laptop', cat: 'small', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'gh-tea', name: 'Tea service', cat: 'small', src: 'greenhouse', mount: 'surface', tint: 'none', tone: 0, solid: false },

  /* -------------------------------- lodge ----------------------------- */
  { id: 'lodge-longtable', name: 'Long lodge table', cat: 'tables', src: 'lodge', mount: 'floor', tint: 'wood', tone: 4, solid: true },
  { id: 'lodge-chair', name: 'Slat-back chair', cat: 'seating', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 5, solid: true, seats: [seat(0, 0, 0, 0.48 * LODGE_K, 'chair')] },
  { id: 'lodge-padchair', name: 'Cushioned desk chair', cat: 'seating', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 6, solid: true, seats: [seat(0, 0, 0, 0.541 * LODGE_K, 'chair')] },
  { id: 'lodge-windowdesk', name: 'Window desk with lamp', cat: 'tables', src: 'lodge', mount: 'floor', tint: 'wood', tone: 4, solid: true, lamp: true },
  { id: 'lodge-carrel', name: 'Quiet carrel desk', cat: 'tables', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 5, solid: true, lamp: true },
  { id: 'lodge-sofa', name: 'Navy wool sofa', cat: 'seating', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 5, solid: true, seats: [seat(-0.43 * LODGE_K, 0.03, 0, 0.437 * LODGE_K, 'bench'), seat(0.43 * LODGE_K, 0.03, 0, 0.437 * LODGE_K, 'bench')] },
  { id: 'lodge-armchair', name: 'Rolled-arm armchair', cat: 'seating', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 6, solid: true, seats: [seat(0, 0.03, 0, 0.447 * LODGE_K, 'armchair')] },
  { id: 'lodge-loungetable', name: 'Lounge table', cat: 'tables', src: 'lodge', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'lodge-counter', name: 'Cocoa counter', cat: 'kitchen', src: 'lodge', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'lodge-rug', name: 'Geometric wool rug', cat: 'decor', src: 'lodge', mount: 'flat', tint: 'fabric', tone: 5, solid: false },
  { id: 'lodge-fireplace', name: 'Stone hearth', cat: 'lighting', src: 'lodge', mount: 'floor', tint: 'none', tone: 0, solid: true, lamp: true },
  { id: 'lodge-logs', name: 'Log basket', cat: 'decor', src: 'lodge', mount: 'floor', tint: 'none', tone: 0, solid: true },
  { id: 'lodge-cushion', name: 'Knitted floor cushion', cat: 'seating', src: 'lodge', mount: 'flat', tint: 'fabric', tone: 6, solid: false, seats: [seat(0, 0, 0, 0.14 * LODGE_K, 'cushion')] },
  { id: 'lodge-alcove', name: 'Reading alcove seat', cat: 'seating', src: 'lodge', mount: 'floor', tint: 'fabric', tone: 5, solid: true, seats: [seat(0, 0.05, 0, 0.51 * LODGE_K, 'bench')] },
  { id: 'lodge-bookcase', name: 'Lodge bookcase', cat: 'storage', src: 'lodge', mount: 'floor', tint: 'wood', tone: 1, solid: true },
  { id: 'lodge-lantern', name: 'Tin lantern', cat: 'lighting', src: 'lodge', mount: 'surface', tint: 'none', tone: 0, solid: false, lamp: true },
  { id: 'lodge-kit', name: 'Study kit', cat: 'small', src: 'lodge', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'lodge-books', name: 'Open book', cat: 'small', src: 'lodge', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'lodge-mug', name: 'Stoneware mug', cat: 'small', src: 'lodge', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'lodge-kettle', name: 'Kettle and tins', cat: 'small', src: 'lodge', mount: 'surface', tint: 'none', tone: 0, solid: false },
  { id: 'lodge-print', name: 'Mountain print', cat: 'decor', src: 'lodge', mount: 'wall', tint: 'none', tone: 0, solid: false },
  { id: 'lodge-snowflake', name: 'Carved snowflake', cat: 'decor', src: 'lodge', mount: 'wall', tint: 'none', tone: 0, solid: false },
];

export const PIECE_BY_ID: Record<string, PieceDef> = Object.fromEntries(PIECES.map((p) => [p.id, p]));

/* ------------------------------ swatches ------------------------------ */

/**
 * Curated colours, drawn from the five rooms' own palettes so that any
 * combination a player picks stays in the game's range: cozy, dull and
 * contrastive, nothing neon. A player picks an index, never a hex code.
 */
export const SWATCHES: Record<Exclude<SwatchFamily, 'none'>, number[]> = {
  // library oak, library walnut, park oak, greenhouse timber, lodge
  // walnut, lodge honey, train teak, park deep wood, train veneer
  wood: [0x8a5a3b, 0x5a3a28, 0x9a6b44, 0xb58e63, 0x674a38, 0xc09b72, 0x573a35, 0x5c3d2c, 0xb77e57],
  // library rose, library moss, cafe rug, greenhouse sage, park rose,
  // lodge navy, lodge cranberry, greenhouse coral, train mohair teal
  fabric: [0xb07a86, 0x6d7f4a, 0x9a7b4f, 0x729d82, 0xd59aa3, 0x344c68, 0xa83f4f, 0xc98a7c, 0x235c65],
  // cream, sage frame, train panel, lodge slate, butter, greenhouse metal,
  // plum, ink blue
  paint: [0xf0e3c9, 0x426b57, 0xa65e49, 0x6b7378, 0xe8c873, 0x31564c, 0x55475f, 0x3f6069],
  plant: [0x5f8a4a, 0x397b52, 0x617d6b, 0x7da051],
};

/** Wall paint: the existing rooms' walls, each a tested room colour. */
export const WALL_COLORS = [
  0x6a4a52, 0x50545e, 0x8c6f62, 0x332b42, 0xf0e3c9, 0xe6efe3, 0xe5ded1, 0xa65e49, 0x7a8a6a, 0xc9b08a,
];
/** Trim and wainscot. */
export const TRIM_COLORS = [0x4a3038, 0x343841, 0x5f4a42, 0x241e2e, 0x573a35, 0x426b57, 0x674a38, 0xb58e63];
/** Floor colour, read by the floor style's texture. */
export const FLOOR_COLORS = [0x8a5a3b, 0x6f5a4a, 0xb08154, 0x4a3a46, 0x927253, 0x6d5141, 0xbfc9b5, 0x7da051];

export type WallStyle = 'plaster' | 'panel' | 'boards' | 'brick' | 'glass';
export type FloorStyle = 'boards' | 'carpet' | 'stone' | 'tile' | 'grass';
export const WALL_STYLES: WallStyle[] = ['plaster', 'panel', 'boards', 'brick', 'glass'];
export const FLOOR_STYLES: FloorStyle[] = ['boards', 'carpet', 'stone', 'tile', 'grass'];
export type Outside = 'sunset' | 'night' | 'rain' | 'morning' | 'snow';
export const OUTSIDES: Outside[] = ['morning', 'sunset', 'night', 'rain', 'snow'];
export const TIMES: TimeOfDay[] = ['morning', 'afternoon', 'golden', 'night'];

/** Room footprints, in game units. The largest is the library's. */
export const ROOM_SIZES = [
  { id: 's', name: 'Cosy', w: 12, d: 10 },
  { id: 'm', name: 'Roomy', w: 16, d: 12 },
  { id: 'l', name: 'Grand', w: 21, d: 16 },
] as const;
export type RoomSizeId = (typeof ROOM_SIZES)[number]['id'];

export const WALL_H = 4.6;

/* ------------------------------- design ------------------------------- */

/** One placed piece. Short keys: a full room is stored as one JSON blob. */
export type Placed = {
  /** Unique within the room; seats are named after it. */
  i: string;
  /** Piece id. */
  p: string;
  x: number;
  z: number;
  /** Height it rests at: 0 on the floor, a table top for a surface prop. */
  y: number;
  /** Eighths of a turn, 0-7. */
  r: number;
  /** Swatch index in the piece's family. */
  c: number;
};

export type CustomDesign = {
  v: 1;
  name: string;
  size: RoomSizeId;
  wallStyle: WallStyle;
  wall: number;
  trim: number;
  floorStyle: FloorStyle;
  floor: number;
  time: TimeOfDay;
  outside: Outside;
  items: Placed[];
};

export const MAX_ITEMS = 160;
export const MAX_SEATS = 40;
export const NAME_MAX = 40;

export function roomSize(id: RoomSizeId): { w: number; d: number } {
  return ROOM_SIZES.find((s) => s.id === id) ?? ROOM_SIZES[1];
}

/**
 * The room a fresh custom post opens with: a library corner, so a new
 * owner walks into something cozy and sees how pieces go together, rather
 * than into an empty box.
 */
export function starterDesign(name = 'My Study Room'): CustomDesign {
  let n = 0;
  const it = (p: string, x: number, z: number, r = 0, y = 0): Placed => {
    const def = PIECE_BY_ID[p];
    return { i: `s${n++}`, p, x, z, y, r, c: def?.tone ?? 0 };
  };
  return {
    v: 1,
    name,
    size: 'm',
    wallStyle: 'plaster',
    wall: 0,
    trim: 0,
    floorStyle: 'boards',
    floor: 0,
    time: 'afternoon',
    outside: 'sunset',
    items: [
      it('lib-rug', 0, 0.4),
      it('lib-longtable', 0, 0),
      it('lib-chair', -1.4, -1.3, 0),
      it('lib-chair', 1.4, -1.3, 0),
      it('lib-chair', -1.4, 1.3, 4),
      it('lib-chair', 1.4, 1.3, 4),
      it('lib-bookcase', -4.6, -5.55),
      it('lib-bookcase', -2.2, -5.55),
      it('lib-window', 3.2, -6),
      it('lib-sofa', 5.2, 4.9, 4),
      it('lib-plant', -7.1, -5.1),
      it('lib-pendant', 0, 0),
      it('lib-armchair', -6.0, 4.0, 3),
    ],
  };
}

const num = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.max(lo, Math.min(hi, n));
};
const pick = <T>(v: unknown, list: readonly T[], d: T): T =>
  list.includes(v as T) ? (v as T) : d;
const idx = (v: unknown, len: number, d = 0): number =>
  Math.round(num(v, 0, len - 1, d));

/**
 * Turns whatever came over the wire into a design the game can build.
 *
 * Never trusts a field: unknown pieces are dropped, positions are held
 * inside the walls, and anything past the item or seat limits is cut.
 * The server runs this before saving and the client before building, so
 * a stored room that predates a rule still loads.
 */
export function sanitizeDesign(raw: unknown): CustomDesign {
  const base = starterDesign();
  if (!raw || typeof raw !== 'object') return base;
  const o = raw as Record<string, unknown>;
  const size = pick(o['size'], ROOM_SIZES.map((s) => s.id), 'm' as RoomSizeId);
  const { w, d } = roomSize(size);
  const name =
    typeof o['name'] === 'string'
      ? o['name'].replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX)
      : '';
  const items: Placed[] = [];
  const seen = new Set<string>();
  let seats = 0;
  const list = Array.isArray(o['items']) ? o['items'] : [];
  for (const r of list) {
    if (items.length >= MAX_ITEMS) break;
    if (!r || typeof r !== 'object') continue;
    const q = r as Record<string, unknown>;
    const def = typeof q['p'] === 'string' ? PIECE_BY_ID[q['p']] : undefined;
    if (!def) continue;
    let id = typeof q['i'] === 'string' ? q['i'].replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) : '';
    if (!id || seen.has(id)) id = `x${items.length}`;
    if (seen.has(id)) continue;
    const n = def.seats?.length ?? 0;
    if (n && seats + n > MAX_SEATS) continue;
    seats += n;
    seen.add(id);
    const fam = def.tint === 'none' ? 1 : SWATCHES[def.tint].length;
    items.push({
      i: id,
      p: def.id,
      x: Math.round(num(q['x'], -w / 2, w / 2, 0) * 100) / 100,
      z: Math.round(num(q['z'], -d / 2, d / 2, 0) * 100) / 100,
      y: Math.round(num(q['y'], 0, 3, 0) * 1000) / 1000,
      r: Math.round(num(q['r'], 0, 7, 0)),
      c: idx(q['c'], fam, def.tone),
    });
  }
  return {
    v: 1,
    name: name || base.name,
    size,
    wallStyle: pick(o['wallStyle'], WALL_STYLES, 'plaster'),
    wall: idx(o['wall'], WALL_COLORS.length),
    trim: idx(o['trim'], TRIM_COLORS.length),
    floorStyle: pick(o['floorStyle'], FLOOR_STYLES, 'boards'),
    floor: idx(o['floor'], FLOOR_COLORS.length),
    time: pick(o['time'], TIMES, 'afternoon'),
    outside: pick(o['outside'], OUTSIDES, 'sunset'),
    items,
  };
}

/** The colour a placed piece is drawn in, or null for a fixed piece. */
export function tintOf(item: Placed): number | null {
  const def = PIECE_BY_ID[item.p];
  if (!def || def.tint === 'none') return null;
  const row = SWATCHES[def.tint];
  return row[item.c] ?? row[def.tone] ?? row[0]!;
}

/** Eighths of a turn to radians. */
export const yawOf = (r: number): number => (r * Math.PI) / 4;

/**
 * Puts a wall piece on the wall nearest (x, z), facing into the room.
 * The editor and the room builder both use this, so a hung picture is
 * flush with the plaster wherever it was dropped.
 */
export function snapWall(size: RoomSizeId, x: number, z: number): { x: number; z: number; r: number } {
  const { w, d } = roomSize(size);
  const hx = w / 2;
  const hz = d / 2;
  const along = (v: number, h: number): number => Math.max(-h + 1, Math.min(h - 1, v));
  const opts = [
    { dist: z + hz, x: along(x, hx), z: -hz, r: 0 },
    { dist: hz - z, x: along(x, hx), z: hz, r: 4 },
    { dist: x + hx, x: -hx, z: along(z, hz), r: 2 },
    { dist: hx - x, x: hx, z: along(z, hz), r: 6 },
  ];
  opts.sort((a, b2) => a.dist - b2.dist);
  const o = opts[0]!;
  return { x: o.x, z: o.z, r: o.r };
}

/** Every seat in a design, in world coordinates. */
export function seatsOf(design: CustomDesign): Seat[] {
  const out: Seat[] = [];
  for (const it of design.items) {
    const def = PIECE_BY_ID[it.p];
    if (!def?.seats) continue;
    const a = yawOf(it.r);
    const c = Math.cos(a);
    const s = Math.sin(a);
    def.seats.forEach((st, n) => {
      out.push({
        id: `${it.i}.${n}`,
        kind: st.kind,
        label: def.seats!.length > 1 ? `${def.name}, seat ${n + 1}` : def.name,
        x: it.x + st.dx * c + st.dz * s,
        z: it.z - st.dx * s + st.dz * c,
        ry: st.ry + a,
        seatY: st.y,
      });
    });
  }
  return out;
}

/** The Layout a custom room plays as: its seats, walls and spawn. */
export function customLayout(design: CustomDesign): Layout {
  const { w, d } = roomSize(design.size);
  const seats = seatsOf(design);
  return {
    id: 'custom',
    seats,
    seatById: Object.fromEntries(seats.map((s) => [s.id, s])),
    bounds: { x: w / 2 - 0.55, z: d / 2 - 0.55 },
    camBounds: { x: w / 2 + 4, z: d / 2 + 4, minY: 0.9, maxY: WALL_H + 3 },
    camMinArm: 1.2,
    // Three units in from the front wall: at 1.4 the chase camera was
    // pressed against the wall and the player's own avatar filled the view.
    spawn: { x: 0, z: d / 2 - 3, yaw: Math.PI },
    fallback: { x: 0, z: d / 2 - 3 },
    places: [],
  };
}
