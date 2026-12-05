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
const BY_LAYOUT: Record<LayoutId, Npc[]> = {
  library: LIBRARY_NPCS,
  park: PARK_NPCS,
  // Page 10 names six for the carriage; they arrive with the gameplay
  // pass, after the room itself has been signed off.
  train: [],
  greenhouse: GREENHOUSE_NPCS,
  lodge: LODGE_NPCS,
  // A custom room's seats are its owner's to move, so no ambient buddy
  // holds one: every seat in it is free for a real person.
  custom: [],
  // Page 11 names six for the stationery shop, four of whom take seats;
  // they arrive with the gameplay pass, after the room itself has been
  // signed off, as the carriage's did.
  paper: [],
  // Page 11 names six for the parlour; they arrive with the gameplay
  // pass, after the room itself has been signed off.
  parlour: [],
  // Page 11 names six for the gallery; they arrive with the gameplay
  // pass, after the room itself has been signed off.
  observatory: [],
  // Page 11 names six for the flower shop — Flora, Poppy, Iris, Jules,
  // Hazel and Moss — and they arrive with the gameplay pass, after the
  // room itself has been signed off.
  petal: [],
  // Page 11 names six for the teahouse — Aki, Hana, Ren, Sora, Yui and
  // Mori. They arrive with the gameplay pass, after the room itself has
  // been signed off; an empty cast is a quiet pavilion, not a crash.
  teahouse: [],
  // Page 11 names six for the record shop; built with the logic pass.
  vinyl: [],
  // Page 10 names six for the Willow Library; they arrive with the
  // gameplay pass, after the room itself has been signed off.
  willow: [],
};

export function npcsFor(layout: LayoutId): Npc[] {
  return BY_LAYOUT[layout] ?? LIBRARY_NPCS;
}

/** Every ambient name in every room, so no real user can be mistaken for one. */
export const NPC_NAMES = new Set(
  [...LIBRARY_NPCS, ...PARK_NPCS, ...GREENHOUSE_NPCS, ...LODGE_NPCS].map((n) => n.username)
);
