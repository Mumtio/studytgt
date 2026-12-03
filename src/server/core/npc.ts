import type { LayoutId } from '../../shared/rooms';
import type { Avatar } from '../../shared/types';

/**
 * Ambient study buddies. They keep a brand new room from looking empty, they
 * never chat, and they give up their seat the moment a real person sits there.
 * The client draws them with a dotted nameplate so they are not mistaken for
 * other players.
 */
export type Npc = { username: string; seatId: string; avatar: Avatar };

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

const BY_LAYOUT: Record<LayoutId, Npc[]> = {
  library: LIBRARY_NPCS,
  park: PARK_NPCS,
  // Page 10 names six for the carriage; they arrive with the gameplay
  // pass, after the room itself has been signed off.
  train: [],
};

export function npcsFor(layout: LayoutId): Npc[] {
  return BY_LAYOUT[layout] ?? LIBRARY_NPCS;
}

/** Every ambient name in every room, so no real user can be mistaken for one. */
export const NPC_NAMES = new Set(
  [...LIBRARY_NPCS, ...PARK_NPCS].map((n) => n.username)
);
