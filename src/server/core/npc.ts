import type { LayoutId } from '../../shared/rooms';
import type { Avatar } from '../../shared/types';

/**
 * Ambient study buddies. They keep a brand new room from looking empty, they
 * never chat, and they give up their seat the moment a real person sits there.
 * The client draws them with a dotted nameplate so they are not mistaken for
 * other players.
 */
export type Npc = {
  username: string;
  seatId: string;
  avatar: Avatar;
  /**
   * What is already on the table in front of them, as shared/menu.ts
   * writes it. Page 10 gives two of the lodge's four their drink —
   * Wren "sips cocoa" and Lumi reads — so the room has something on it
   * before any real player orders anything.
   */
  tray?: string;
};

const LIBRARY_NPCS: Npc[] = [
  {
    username: 'a sleepy regular',
    seatId: 'desk1',
    avatar: {
      species: 'cat',
      body: '#c9833f',
      accent: '#fff1d0',
      hat: '',
      face: 'face_glasses',
      neck: 'neck_collar',
    },
  },
  {
    username: 'someone with notes',
    seatId: 'tableN3',
    avatar: {
      species: 'dog',
      body: '#8f6b4a',
      accent: '#f3dca6',
      hat: 'hat_beanie',
      face: '',
      neck: 'neck_scarf',
    },
  },
  {
    username: 'the quiet one',
    seatId: 'bench2',
    avatar: {
      species: 'panda',
      body: '#f0ece4',
      accent: '#2f2a30',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
  },
];

/**
 * The park's three. Different seats, different names, same rule: they are
 * scenery, they never count as players, and the first real person to take
 * the seat gets it.
 */
const PARK_NPCS: Npc[] = [
  {
    username: 'someone under the wisteria',
    seatId: 'A02',
    avatar: {
      species: 'cat',
      body: '#c9833f',
      accent: '#fff1d0',
      hat: '',
      face: 'face_glasses',
      neck: 'neck_collar',
    },
  },
  {
    username: 'a quiet one by the pond',
    seatId: 'B03',
    avatar: {
      species: 'dog',
      body: '#8f6b4a',
      accent: '#f3dca6',
      hat: 'hat_beanie',
      face: '',
      neck: 'neck_scarf',
    },
  },
  {
    username: 'somebody on a blanket',
    seatId: 'D04',
    avatar: {
      species: 'panda',
      body: '#f0ece4',
      accent: '#2f2a30',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
  },
];

/**
 * Fern & Bloom's seated three, off page 10 of its spec.
 *
 * Page 10 names six characters, and three of them study: Poppy Rabbit
 * at window desk 01, Sam Frog at shared seat 02, Nami Cat at quiet
 * bench 02. Those seats are the ones the spec gives them, so those are
 * the ones they take. The other three — Jun Deer at the potting bench,
 * Leif Fox at the north beds, Clover Mouse at the tea station — are
 * staff with "separate non-study anchors", so they are scenery in
 * client/residents.ts rather than seat occupants here.
 *
 * Every outfit colour is page 10's, verbatim. The species are not: this
 * game's avatar rig builds a cat, a dog, a panda and a bunny, and page
 * 10 asks for a deer, a rabbit, a frog, a fox, a cat and a mouse. Each
 * is mapped to the nearest shape the rig can actually build, and the
 * names and the colours stay exact. Four new species meshes would be a
 * change to every room's avatar system, not to this room.
 */
const GREENHOUSE_NPCS: Npc[] = [
  {
    // N02 Poppy Rabbit, botany student. Cream fur, coral cardigan.
    username: 'someone sketching a leaf',
    seatId: 'W01',
    avatar: {
      species: 'bunny',
      body: '#fff4db',
      accent: '#d66e74',
      hat: '',
      face: '',
      neck: '',
    },
  },
  {
    // N03 Sam Frog, programmer. Green skin, cream hoodie.
    username: 'someone typing quietly',
    seatId: 'S02',
    avatar: {
      species: 'cat',
      body: '#729d82',
      accent: '#fff4db',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
  },
  {
    // N05 Nami Cat, reader. Grey-green fur, coral scarf, cream blouse.
    username: 'someone watching the rain',
    seatId: 'Q02',
    avatar: {
      species: 'cat',
      body: '#aec9b2',
      accent: '#d66e74',
      hat: '',
      face: 'face_glasses',
      neck: 'neck_scarf',
    },
  },
];

/**
 * Snowfall Lodge's seated four, off page 10 of its spec.
 *
 * Page 10 names six characters and gives four of them a study seat:
 * N02 Wren Rabbit at window desk 01, N03 Lumi at alcove seat 01, N04
 * Otto Otter at study seat 04, N05 Maple Deer at quiet desk 02. Those
 * are the seats they take. N01 Alder Bear keeps the cocoa station and
 * N06 Pip Mouse prepares the drinks; page 10 says staff "have separate
 * non-study anchors", so those two are scenery in client/residents.ts
 * rather than seat occupants here.
 *
 * "Study seat 04" is the long table's fourth chair, tbl4, counting the
 * north row first as the seat list does.
 *
 * Every outfit colour is page 10's, verbatim. The species are not, for
 * the reason given above GREENHOUSE_NPCS: the rig builds a cat, a dog,
 * a panda and a bunny, and page 10 asks for a rabbit, an arctic fox, an
 * otter and a deer. Each takes the nearest shape the rig can build; the
 * names and the colours stay exact.
 */
const LODGE_NPCS: Npc[] = [
  {
    // N02 Wren Rabbit, student. Cream fur, cranberry sweater, navy skirt.
    username: 'someone watching the snow',
    seatId: 'win1',
    tray: 'M01|M06',
    avatar: {
      species: 'bunny',
      body: '#f5efe2',
      accent: '#a83f4f',
      hat: '',
      face: '',
      neck: '',
    },
  },
  {
    // N03 Lumi, arctic fox reader. Ivory fur, pale blue scarf, navy trousers.
    username: 'someone turning a page',
    seatId: 'alc1',
    tray: 'M03|',
    avatar: {
      species: 'dog',
      body: '#e5ded1',
      accent: '#8aa8c4',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
  },
  {
    // N04 Otto Otter, developer. Brown fur, blue cardigan, cream shirt.
    username: 'someone typing by the fire',
    seatId: 'tbl4',
    tray: 'M04|',
    avatar: {
      species: 'cat',
      body: '#674a38',
      accent: '#344c68',
      hat: '',
      face: 'face_glasses',
      neck: 'neck_phones',
    },
  },
  {
    // N05 Maple Deer, visitor. Tan fur, cranberry coat, navy scarf.
    username: 'someone writing it all down',
    seatId: 'quiet2',
    tray: '|M07',
    avatar: {
      species: 'dog',
      body: '#c09b72',
      accent: '#a83f4f',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
  },
];
/**
 * One outfit, in the order the specs list it: species, fur, the main
 * garment, then whichever accessory slots the rig has a piece for.
 */
function look(
  species: Avatar['species'],
  body: string,
  accent: string,
  extra: Partial<Pick<Avatar, 'hat' | 'face' | 'neck'>> = {}
): Avatar {
  return { species, body, accent, hat: '', face: '', neck: '', ...extra };
}

/*
 * The eight rooms below each name six characters in their spec's NPC
 * cast table. The ones the table gives a seat take it here; the staff,
 * whose anchors are counters, shelves and aisles, stand in
 * client/residents.ts instead. Fur and the main garment colour are the
 * spec's verbatim. The species are the rig's nearest shape, as for the
 * greenhouse and the lodge: rabbit and mouse are the bunny, bear and seal
 * the panda, deer, fox, otter and dog the dog, and an owl the cat.
 */

/** The Slow Train, page 10: four passengers in bays A2, C1, E2, F1. */
const TRAIN_NPCS: Npc[] = [
  // N02 Sora Cat, student. Cream fur, rust sweater.
  { username: 'someone writing a travel journal', seatId: 'A2', avatar: look('cat', '#f0e3c9', '#a65e49') },
  // N03 Finn Otter, engineer. Brown fur, blue-grey shirt.
  { username: 'someone typing by the window', seatId: 'C1', avatar: look('dog', '#6d5141', '#86a8c2') },
  // N04 Bea Rabbit, commuter. Grey fur, teal cardigan, cream scarf.
  { username: 'someone reading with tea', seatId: 'E2', avatar: look('bunny', '#a6a9ad', '#235c65', { neck: 'neck_scarf' }) },
  // N06 Moss Bear, traveler. Dark brown fur, sage jacket.
  { username: 'someone sketching the hills', seatId: 'F1', avatar: look('panda', '#573a35', '#617d6b') },
];

/** The Willow Library, page 10: window 02, communal 03, carrel 01, nook 01. */
const WILLOW_NPCS: Npc[] = [
  // N02 Mira Rabbit, graduate student. Ivory fur, burgundy cardigan.
  { username: 'someone annotating in the rain light', seatId: 'win2', avatar: look('bunny', '#e9dcc2', '#7d302f') },
  // N03 Rowan Fox, literature student. Rust fur, green sweater, cream scarf.
  { username: 'someone turning a long page', seatId: 'tbl3', avatar: look('dog', '#b46b43', '#244b3d', { neck: 'neck_scarf' }) },
  // N04 Theo Bear, researcher. Brown fur, navy jacket.
  { username: 'someone stacking their notes', seatId: 'carrel1', avatar: look('panda', '#79533c', '#334a60') },
  // N05 Nell Cat, regular. Grey fur, red vest.
  { username: 'someone deep in a novel', seatId: 'nook1', avatar: look('cat', '#8a8d89', '#7d302f') },
];

/** The Underwater Observatory, page 11: panorama 02, shared 03, quiet 01. */
const OBSERVATORY_NPCS: Npc[] = [
  // N02 Neri Rabbit, marine student. Ivory fur, teal sweater, cream collar.
  { username: 'someone sketching a fish', seatId: 'pan2', avatar: look('bunny', '#eadfd0', '#66c7c2', { neck: 'neck_collar' }) },
  // N03 Kai Cat, engineering student. Grey fur, blue jacket, coral scarf.
  { username: 'someone typing under the glass', seatId: 'share3', avatar: look('cat', '#8c9aa1', '#176b87', { neck: 'neck_scarf' }) },
  // N04 Wren Fox, study regular. Rust fur, cream cardigan.
  { username: 'someone reading by the blue', seatId: 'quiet1', avatar: look('dog', '#b67752', '#f0f5f1') },
];

/** Petal & Stem, page 11: window 01, shared 03, lounge 02, plant desk 01. */
const PETAL_NPCS: Npc[] = [
  // N03 Iris Cat, botany student. Grey fur, sage cardigan, pink scarf.
  { username: 'someone drawing leaf veins', seatId: 'W01', avatar: look('cat', '#979a97', '#78947b', { neck: 'neck_scarf' }) },
  // N04 Jules Fox, design student. Rust fur, ivory top.
  { username: 'someone painting colour swatches', seatId: 'S03', avatar: look('dog', '#b76f47', '#fff6e9') },
  // N05 Hazel Bear, regular reader. Brown fur, blush cardigan.
  { username: 'someone watching the rain fall', seatId: 'L02', avatar: look('panda', '#a57a5c', '#e9b5bf') },
  // N06 Moss Mouse, plant enthusiast. Taupe fur, green vest, rose bow.
  { username: 'someone labelling seedlings', seatId: 'P01', avatar: look('bunny', '#b5a491', '#567758', { hat: 'hat_bow' }) },
];

/** The Floating Teahouse, page 11: shared 02, pond-view 01, lounge 01. */
const TEAHOUSE_NPCS: Npc[] = [
  // N03 Ren Cat, language student. Grey fur, green sweater, cream collar.
  { username: 'someone practising characters', seatId: 'share2', avatar: look('cat', '#969c99', '#354f43', { neck: 'neck_collar' }) },
  // N04 Sora Deer, sketching student. Fawn fur, teal vest, pink scarf.
  { username: 'someone sketching the koi', seatId: 'pond1', avatar: look('dog', '#caa17f', '#82b5b0', { neck: 'neck_scarf' }) },
  // N05 Yui Mouse, regular reader. Taupe fur, rose cardigan.
  { username: 'someone holding a warm cup', seatId: 'lounge1', avatar: look('bunny', '#b8a690', '#af686f') },
];

/** Strawberry Scoop, page 11: booth 01, window 02, shared 05. */
const PARLOUR_NPCS: Npc[] = [
  // N03 Cleo Cat, art student. Grey fur, pink cardigan.
  { username: 'someone sketching a sundae', seatId: 'B01', avatar: look('cat', '#9a979f', '#eda6b6') },
  // N04 Niko Fox, math student. Rust fur, mint sweater.
  { username: 'someone working an equation', seatId: 'W02', avatar: look('dog', '#c47c50', '#a5d6c2') },
  // N05 Mina Mouse, regular. Taupe fur, lavender vest, pink ribbon.
  { username: 'someone with a slow spoonful', seatId: 'S05', avatar: look('bunny', '#b7a69b', '#b9a5d7', { hat: 'hat_bow' }) },
];

/**
 * The Paper Corner, page 11: lounge 01, shared 02, letter desk 03, quiet 02.
 * The shop's lounge is its journal armchairs and its shared table the craft
 * table, so those are the seats page 11's "Lounge 01" and "Shared 02" mean.
 */
const PAPER_NPCS: Npc[] = [
  // N02 Tess Cat, journal regular. Grey fur, mauve cardigan.
  { username: 'someone decorating a journal', seatId: 'journal1', avatar: look('cat', '#969a9f', '#c69ab8') },
  // N03 Noah Fox, architecture student. Russet fur, blue shirt.
  { username: 'someone ruling straight lines', seatId: 'craft2', avatar: look('dog', '#b96f49', '#91afcb') },
  // N04 Lina Deer, letter writer. Fawn fur, green vest.
  { username: 'someone folding an envelope', seatId: 'letter3', avatar: look('dog', '#c9a181', '#819b77') },
  // N06 Aya Bear, exam student. Brown fur, teal sweater.
  { username: 'someone revising quietly', seatId: 'quiet2', avatar: look('panda', '#a77d60', '#537f91') },
];

/** Vinyl & Velvet, page 11: booth 01, window 02, shared 04, lounge 02. */
const VINYL_NPCS: Npc[] = [
  // N02 June Rabbit, listening regular. Ivory fur, teal cardigan, headphones.
  { username: 'someone listening closely', seatId: 'booth1', avatar: look('bunny', '#e8d7bb', '#355d58', { neck: 'neck_phones' }) },
  // N03 Milo Cat, design student. Grey fur, burgundy jumper, cream collar.
  { username: 'someone drawing a sleeve', seatId: 'window2', avatar: look('cat', '#92969e', '#803b48', { neck: 'neck_collar' }) },
  // N05 Ellis Deer, exam student. Fawn fur, navy cardigan.
  { username: 'someone writing very quietly', seatId: 'shared4', avatar: look('dog', '#c49a78', '#526a85') },
  // N06 Pip Mouse, collector. Taupe fur, mustard vest, burgundy bow.
  { username: 'someone with a new record', seatId: 'lounge2', avatar: look('bunny', '#b4a394', '#cf9b55', { hat: 'hat_bow' }) },
];

const BY_LAYOUT: Record<LayoutId, Npc[]> = {
  library: LIBRARY_NPCS,
  park: PARK_NPCS,
  train: TRAIN_NPCS,
  greenhouse: GREENHOUSE_NPCS,
  lodge: LODGE_NPCS,
  // A custom room's seats are its owner's to move, so no ambient buddy
  // holds one: every seat in it is free for a real person.
  custom: [],
  paper: PAPER_NPCS,
  parlour: PARLOUR_NPCS,
  observatory: OBSERVATORY_NPCS,
  petal: PETAL_NPCS,
  teahouse: TEAHOUSE_NPCS,
  vinyl: VINYL_NPCS,
  willow: WILLOW_NPCS,
};

export function npcsFor(layout: LayoutId): Npc[] {
  return BY_LAYOUT[layout] ?? LIBRARY_NPCS;
}

/** Every ambient name in every room, so no real user can be mistaken for one. */
export const NPC_NAMES = new Set(
  Object.values(BY_LAYOUT).flatMap((cast) => cast.map((n) => n.username))
);
