import * as THREE from 'three';
import { matte, shadingMode } from './mats';
import { inkMaterial } from './voxel';
import type { LayoutId } from '../shared/rooms';
import type { Avatar } from '../shared/types';
import { animateAvatar, buildAvatar, disposeAvatar, type AvatarRig } from './avatar3d';

/* ------------------------------------------------------------------ *
 * The people who live here.
 *
 * These are not players and they are not server presence: they are
 * part of the room, like the furniture. Indoors that is a receptionist,
 * a barista, somebody crafting and one regular doing laps on a break.
 * In the park it is the nine animals from the design bible, who keep
 * the place feeling inhabited without ever taking a real seat or
 * showing up in the online count.
 *
 * They can all be talked to, so there is something to do and something
 * to test even when the room is otherwise empty.
 * ------------------------------------------------------------------ */

export type ResidentKind = 'desk' | 'barista' | 'crafter' | 'wander' | 'sleep' | 'swim';

export type Resident = {
  id: string;
  name: string;
  kind: ResidentKind;
  rig: AvatarRig;
  lines: string[];
  said: number;
  /** Where they belong, for the fixed ones. */
  home: THREE.Vector3;
  yaw: number;
  phase: number;
  /** Set while they are walking, so the gait runs. */
  moving: boolean;
  /** The loop a wanderer walks, and where along it they are. */
  path?: [number, number][];
  leg: number;
  legT: number;
  pause: number;
  speed: number;
  /** A08: the errand away from the anchor, if they run one. */
  errand?: Errand;
  /** 0 at the anchor, 1 walking out, 2 there, 3 walking back. */
  errandPhase: number;
  /** Seconds left in the current phase, for 0 and 2. */
  errandT: number;
  /** How far into the lean they are, 0..1, eased over 0.7 s. */
  lean: number;
};
/**
 * A08: a staff errand. The keeper leaves the counter every few minutes,
 * walks to a point, leans for a moment and comes back. The point is a
 * safe standing spot the room's own geometry defines — outside the fire
 * buffer, for the lodge — so this type carries no notion of a hearth.
 */
export type Errand = {
  /** Where they go, in world metres. */
  at: [number, number];
  /** Which way they face once there. */
  yaw: number;
  /** Seconds between trips, low and high; picked fresh after each one. */
  every: [number, number];
  /** Seconds spent there once they arrive. */
  dwell: number;
};

type Spec = {
  id: string;
  name: string;
  kind: ResidentKind;
  look: Avatar;
  at: [number, number];
  yaw: number;
  lines: string[];
  /** Wanderers and swimmers walk this loop instead of standing at `at`. */
  path?: [number, number][];
  speed?: number;
  /** Height off the ground: a duck floats a little lower than it stands. */
  y?: number;
  /** Built by hand instead of from the player rig. */
  shape?: 'duck';
  /** A08: a periodic trip away from `at` and back. */
  errand?: Errand;
};

type RoomCast = {
  specs: Spec[];
  /** Where a wisp of steam rises: the coffee machine, wherever it is. */
  steam: [number, number, number];
  /**
   * A05: when the steam runs, for a room whose spec says it should not
   * run all the time. `on` seconds of wisps, then a gap picked between
   * the two bounds. Left out, the steam is continuous, which is what
   * every room before the lodge did.
   */
  steamDuty?: { on: number; gap: [number, number] };
};

/* ----------------------------- the library ----------------------------- */

const LIBRARY_SPECS: Spec[] = [
  {
    id: 'tilly',
    name: 'Tilly',
    kind: 'desk',
    look: {
      species: 'cat',
      body: '#c9833f',
      accent: '#fff1d0',
      hat: '',
      face: 'face_glasses',
      neck: 'neck_tie',
    },
    at: [6.5, 7.6],
    yaw: Math.PI,
    lines: [
      'Welcome in. Take any seat with a pink square in front of it.',
      'Every minute you focus in a seat earns you one coin. The clock only runs while you are sitting.',
      'A new room opens every day, and today it is this one.',
      'Standing up pauses your timer. Nobody minds, the shelves are right there.',
      'If you want to chat, wait for your break. The folks studying cannot hear you until then.',
    ],
  },
  {
    id: 'moss',
    name: 'Moss',
    kind: 'barista',
    look: {
      species: 'dog',
      body: '#8f6b4a',
      accent: '#f3dca6',
      hat: 'hat_beanie',
      face: '',
      neck: '',
    },
    at: [1.0, 7.15],
    yaw: Math.PI,
    lines: [
      'Coffee is free and bottomless. The catch is you have to come and get it.',
      'Grab a stool if you want to work somewhere noisy. Some people like that.',
      'I roast in the mornings, so the room smells like this all day.',
      'Long break coming up? I will have something warm ready.',
      'Decaf after eight. I am not responsible for what happens otherwise.',
    ],
  },
  {
    id: 'juni',
    name: 'Juni',
    kind: 'crafter',
    look: {
      species: 'bunny',
      body: '#d8d0c4',
      accent: '#ffc2d4',
      hat: 'hat_bow',
      face: '',
      neck: 'neck_scarf',
    },
    at: [5.5, 2.4],
    yaw: 0,
    lines: [
      'I make the hats. Spend your coins in the shop and one of these ends up on your head.',
      'Knitting counts as studying if you are studying knitting.',
      'That scarf you are eyeing took me four pomodoros.',
      'Sit across from me if you like. I do not talk much while I am counting stitches.',
    ],
  },
  {
    id: 'pip',
    name: 'Pip',
    kind: 'wander',
    look: {
      species: 'panda',
      body: '#f0ece4',
      accent: '#2f2a30',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
    at: [-3.4, 5.2],
    yaw: 0,
    // The loop Pip walks. Picked to miss every piece of furniture.
    // A lap of the open floor between the long table and the counter, which
    // is the one part of this room with nothing standing in it.
    path: [
      [-4.5, 4.3],
      [3.2, 4.3],
      [3.2, 1.8],
      [-4.5, 1.8],
    ],
    lines: [
      'On a break. Walking helps me think, so I do laps.',
      'When your timer hits a break you can get up and talk too. Press Enter.',
      'The board tracks who has focused the most here today. I am losing.',
      'Scroll to bring the camera in close. The desks look enormous from down here.',
    ],
  },
];

/* ------------------------------ the park ------------------------------- */

/**
 * The nine from the NPC cast pages, with the bible's colours and posts.
 *
 * The species are this game's four, which is what the bible asks for: use
 * the existing avatar rig and block style rather than modelling a fox. Each
 * one stands on its own decorative spot and none of them is anywhere near a
 * real seat, so the 24 seats are always the players'.
 */
const PARK_SPECS: Spec[] = [
  {
    id: 'maple',
    name: 'Maple',
    kind: 'crafter',
    look: {
      species: 'dog',
      body: '#c87947',
      accent: '#f5dfc2',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
    at: [-10.6, -9.4],
    yaw: 0,
    lines: [
      'Welcome to the park. Any pink square is a seat — the pergola, the pond, the cafe, the blankets, the oak.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'I like it under the beams. Shade, and nobody walks past your screen.',
      'There are twenty-four seats out here. I am not in any of them, so take whichever you like.',
      'Standing up pauses your timer. The lanterns will still be on when you get back.',
    ],
  },
  {
    id: 'mocha',
    name: 'Mocha',
    kind: 'barista',
    look: {
      species: 'dog',
      body: '#886044',
      accent: '#e5be93',
      hat: '',
      face: '',
      neck: 'neck_collar',
    },
    // On the duckboard behind the counter. On the floor she was invisible:
    // the counter top is at 1.26 and a standing animal is about 1.0, so the
    // whole barista was behind it.
    at: [-9, 5.78],
    y: 0.46,
    yaw: 0,
    lines: [
      'Acorn Cafe. Everything is free, which is the nice thing about a park that is not real.',
      'Two tables out front if you want to work with a cup next to you.',
      'I pour, I wipe the counter, I pour again. It is a good life.',
      'Long round ahead? Take the table in the shade, the sun comes round by the afternoon.',
    ],
  },
  {
    id: 'mochi',
    name: 'Mochi',
    kind: 'desk',
    look: {
      species: 'cat',
      body: '#eee8de',
      accent: '#d9b8b3',
      hat: '',
      face: 'face_glasses',
      neck: '',
    },
    at: [4.0, -4.4],
    yaw: Math.PI / 2,
    lines: [
      'The four desks on the deck are the quiet ones. Water on one side, nobody behind you.',
      'I am only reading. Take a desk, I am not using them.',
      'Watch the pond for a while if you are stuck. It helps more than it sounds like it would.',
      'Puddle will come over if you stand near the rail. Puddle comes over for everyone.',
    ],
  },
  {
    id: 'sprout',
    name: 'Sprout',
    kind: 'wander',
    look: {
      species: 'cat',
      body: '#84aa58',
      accent: '#d5de90',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
    at: [5.0, 4.0],
    yaw: 0,
    speed: 0.8,
    // Round the edge of the meadow, never across the blankets.
    path: [
      [5.6, 4.2],
      [11.8, 4.2],
      [11.9, 7.0],
      [12.4, 10.4],
      [6.2, 10.9],
      [5.4, 7.4],
    ],
    lines: [
      'Watering. The flowers out here will not do it themselves.',
      'Six cushions on the blankets, all yours. I work standing up.',
      'Butterflies come out when the sun is high. Do not chase them, it is undignified.',
      'If you sit on the grass your timer runs just the same. Nobody checks.',
    ],
  },
  {
    id: 'tofu',
    name: 'Tofu',
    kind: 'sleep',
    look: {
      species: 'cat',
      body: '#d39a60',
      accent: '#f1dfcb',
      hat: '',
      face: '',
      neck: '',
    },
    at: [12.2, 8.6],
    yaw: -Math.PI / 2,
    lines: [
      '...',
      'Mrrp.',
      'You woke me up. I forgive you, but only because you are studying.',
      'The mat is mine. The blankets are yours. That is the arrangement.',
    ],
  },
  {
    id: 'oliver',
    name: 'Oliver',
    kind: 'crafter',
    look: {
      species: 'cat',
      body: '#92694d',
      accent: '#e9ce9d',
      hat: '',
      face: 'face_glasses',
      neck: '',
    },
    at: [4.0, 2.8],
    yaw: Math.atan2(-4.0, -2.8),
    lines: [
      'The benches round the oak face outward, so you can look at the park instead of the bark.',
      'I write here most evenings. The light through the leaves is worth the walk.',
      'Four seats on the ring, one each side. The north one gets the breeze.',
      'Press F near anybody out here and they will say something. Most of it is useful.',
    ],
  },
  {
    id: 'puddle',
    name: 'Puddle',
    kind: 'swim',
    look: {
      species: 'bunny',
      body: '#f3e5b8',
      accent: '#e5a455',
      hat: '',
      face: '',
      neck: '',
    },
    at: [6.5, -8.4],
    yaw: 0,
    speed: 0.55,
    y: 0.12,
    shape: 'duck',
    // A loop inside the water only.
    path: [
      [6.5, -8.4],
      [8.4, -9.4],
      [11.0, -9.0],
      [11.6, -7.6],
      [9.4, -7.2],
      [7.0, -7.4],
    ],
    lines: [
      'Quack.',
      'Quack. (This is a duck. The duck has nothing else to say.)',
      'Quack!',
    ],
  },
  {
    id: 'chestnut',
    name: 'Chestnut',
    kind: 'wander',
    look: {
      species: 'cat',
      body: '#a66e49',
      accent: '#e8c59e',
      hat: '',
      face: '',
      neck: 'neck_collar',
    },
    at: [3.6, 0],
    yaw: 0,
    speed: 1.2,
    // A lap of the oak, on the walking ring between the benches and the
    // edge of the paving. Routed through the park proper, he kept clipping
    // lamp posts and the corner of the pond deck.
    path: [
      [3.60, 0.00],
      [3.12, 1.80],
      [1.80, 3.12],
      [0.00, 3.60],
      [-1.80, 3.12],
      [-3.12, 1.80],
      [-3.60, 0.00],
      [-3.12, -1.80],
      [-1.80, -3.12],
      [-0.00, -3.60],
      [1.80, -3.12],
      [3.12, -1.80]
    ],
    lines: [
      'Paths go everywhere. Follow one and you will end up somewhere with a seat in it.',
      'I have hidden things all over this park. I will not say where.',
      'Click the ground if you would rather not hold W. It walks you there.',
      'The oak is the middle of everything. If you are lost, head for the oak.',
    ],
  },
  {
    id: 'luna',
    name: 'Luna',
    kind: 'crafter',
    look: {
      species: 'bunny',
      body: '#f2e3d0',
      accent: '#dba4b0',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
    at: [-6.4, -9.4],
    yaw: 0,
    lines: [
      'The board says what everyone has focused today. Have a look before you go.',
      'Coins buy hats and scarves. Mine was four hundred minutes of statistics.',
      'Chat only opens on your break. It keeps the park quiet for the people working.',
      'If the sun is in your eyes, the pond deck faces the other way.',
    ],
  },
];

/* ------------------------------ the duck ------------------------------ */

/**
 * Puddle is a duck, and the avatar rig is a four-legged animal with ears.
 * Mapped onto it she came out as a rabbit with a beak, which is what you
 * see in the pond if this function is not here.
 *
 * So she is built by hand out of the same blocks as everything else: a
 * floating body, a neck, a head with a bill, and no legs, because the legs
 * are under the water. The shape it hands back is an `AvatarRig`, with the
 * parts the animator moves left empty, so `animateAvatar` can be called on
 * her harmlessly and the swim bob is applied to the group instead.
 */
function buildDuck(body: string, bill: string): AvatarRig {
  const group = new THREE.Group();
  const shape = new THREE.Group();
  group.add(shape);

  const px = (
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      // Through mats.ts, so the duck is drawn the same way the park it
      // swims in is: shaded in the library, flat and banded in the park.
      matte({ color })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shape.add(mesh);
    // And outlined the same way, for the bigger blocks: the park is drawn in
    // flat colour inside a dark line, and a duck without one floats on the
    // water looking like it came from somewhere else.
    if (shadingMode() === 'toon' && Math.max(w, h, d) >= 0.18) {
      const k = 0.016;
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(w + k * 2, h + k * 2, d + k * 2),
        inkMaterial(0x3b3036)
      );
      edge.position.copy(mesh.position);
      edge.renderOrder = -1;
      shape.add(edge);
    }
    return mesh;
  };

  // Body, sitting low in the water, with a tail up at the back.
  px(0.46, 0.3, 0.6, body, 0, 0.2, 0);
  px(0.38, 0.16, 0.2, body, 0, 0.34, 0.02);
  px(0.22, 0.18, 0.2, body, 0, 0.3, -0.34);
  // Folded wings.
  px(0.08, 0.18, 0.4, shadeHex(body, -0.07), -0.25, 0.22, 0);
  px(0.08, 0.18, 0.4, shadeHex(body, -0.07), 0.25, 0.22, 0);
  // Neck and head.
  px(0.2, 0.26, 0.2, body, 0, 0.52, 0.2);
  px(0.3, 0.26, 0.28, body, 0, 0.74, 0.24);
  // Bill.
  px(0.22, 0.09, 0.18, bill, 0, 0.7, 0.44);
  const eyes = [
    px(0.05, 0.06, 0.05, '#241a26', -0.1, 0.8, 0.37),
    px(0.05, 0.06, 0.05, '#241a26', 0.1, 0.8, 0.37),
  ];

  const empty = (): THREE.Group => {
    const g = new THREE.Group();
    group.add(g);
    return g;
  };
  return {
    group,
    body: empty(),
    head: empty(),
    tail: empty(),
    legs: { fl: empty(), fr: empty(), bl: empty(), br: empty() },
    eyes,
    // Ducks do not read.
    book: empty(),
    pose: 0,
    phase: 0,
    wobble: Math.random() * 6.28,
  };
}

function shadeHex(color: string, amt: number): string {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
}

/**
 * Fern & Bloom's staff three, off page 10 of its spec.
 *
 * Page 10 gives six characters and says staff "have separate non-study
 * anchors" — so the three who study take seats (server/core/npc.ts) and
 * these three do not. Jun Deer works the potting bench and the beds,
 * Leif Fox trims along the north planting, Clover Mouse keeps the tea
 * station. Their routines are page 10's, their outfit colours are page
 * 10's verbatim, and their positions are in the greenhouse's own scaled
 * metres.
 *
 * The species are approximations, as in npc.ts: this game's rig builds
 * a cat, a dog, a panda and a bunny, so the deer and the mouse are the
 * nearest shapes it has. The names and the colours are exact.
 */
const GREENHOUSE_SPECS: Spec[] = [
  {
    // N01 Jun Deer, horticulturist. Tan fur, sage apron, cream shirt.
    id: 'jun',
    name: 'Jun',
    kind: 'crafter',
    look: {
      species: 'dog',
      body: '#bc9368',
      accent: '#729d82',
      hat: '',
      face: '',
      neck: '',
    },
    // In front of the potting bench, clear of its footprint.
    at: [-9.45, -5.6],
    yaw: 0,
    lines: [
      'Fern and Bloom. Sixteen seats, and every pink square is one of them.',
      'Window desks down the west glass, the long table east, benches and the flower nook at the back.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'The fountain never stops. Nor does the rain, most days — it is that kind of spring.',
      'I water one plant every few minutes and check the labels. It is not a job, it is a hobby with an apron.',
    ],
  },
  {
    // N04 Leif Fox, gardener. Rust fur, green overalls, cream scarf.
    id: 'leif',
    name: 'Leif',
    kind: 'crafter',
    look: {
      species: 'dog',
      body: '#bd8053',
      accent: '#426b57',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
    at: [-3.6, -7.3],
    yaw: Math.PI,
    speed: 0.5,
    // Up and down in front of the fern wall, which is where page 10
    // puts him: the north beds, and never anybody's desk.
    path: [
      [-4.2, -7.3],
      [2.4, -7.3],
      [2.4, -6.6],
      [-4.2, -6.6],
    ],
    lines: [
      'Trimming. There is always something with a brown tip in here.',
      'Twelve ferns, three monstera, eight hanging baskets. I know them all by name, which is on the little cream stakes.',
      'I never water near a desk. Wet notebooks are how you lose a regular.',
      'If the vents are shut it is raining. If they are open, go and look at the butterflies.',
    ],
  },
  {
    // N06 Clover Mouse, tea keeper. Warm brown fur, pale green apron.
    id: 'clover',
    name: 'Clover',
    kind: 'barista',
    look: {
      species: 'bunny',
      body: '#b58e63',
      accent: '#aec9b2',
      hat: '',
      face: '',
      neck: '',
    },
    /*
     * At the open east end of the counter, not behind it.
     *
     * She used to stand in the gap between the counter and the north
     * bed, raised 0.2 so she cleared the 1.38 top. That gap is 0.72 m
     * and she is 1.16 m deep, so she was inside the counter from every
     * angle -- no shuffling along it helps, and widening the gap only
     * eats the aisle. The end of the counter is open floor, she is
     * fully visible standing on it, and she is still at her station.
     *
     * Set out far enough for the pacing, not just for standing still: a
     * barista slides 0.45 m along x every few seconds, which is pacing
     * *behind* a counter where that is open floor. At the end of one it
     * is a walk into the side of it, so the whole 0.45 has to clear the
     * counter, not just her resting pose.
     */
    at: [9.85, -6.9],
    y: 0,
    yaw: -Math.PI / 2,
    lines: [
      'Tea station. Mint, jasmine, hibiscus, iced matcha. None of it costs anything.',
      'Hot drinks steam, cold ones sweat. I am quite proud of that.',
      'There is a shade cloth over my head for the mornings it is not raining.',
      'Take a cup to a seat if you like. It stays where you put it.',
    ],
  },
];

/**
 * Snowfall Lodge's staff two, off page 10 of its spec.
 *
 * Page 10 gives six characters and says staff "have separate non-study
 * anchors", so the four who study take seats (server/core/npc.ts) and
 * these two do not. N01 Alder Bear keeps the cocoa station and checks
 * the hearth every 5-8 minutes; N06 Pip Mouse prepares drinks, returns
 * mugs and wipes the counter every 4-6 minutes. Their routines are page
 * 10's, their outfit colours are page 10's verbatim.
 *
 * The positions are world metres, which for this room is the spec's
 * metres times the lodge's 1.45 scale. The counter's front face is at
 * z = -7.57, so both of them stand at -7.05: clear of it, and clear of
 * the walkway behind the long table at z = -1.4.
 *
 * Alder's errand point, (-7.98, -5.48), is the one page 10 asks for:
 * "stays outside fire guard". The fire buffer ends at z = -5.70 in
 * world metres, the three floor cushions start at -4.64, and -5.48 is
 * the gap between them.
 *
 * The species are approximations, as in npc.ts. A bear is the panda rig
 * and a mouse is the bunny rig, which is what the greenhouse's own
 * mouse uses. The names and the colours are exact.
 */
const LODGE_SPECS: Spec[] = [
  {
    // N01 Alder Bear, lodge keeper. Brown fur, navy flannel, cream apron.
    id: 'alder',
    name: 'Alder',
    kind: 'barista',
    look: {
      species: 'panda',
      body: '#927253',
      accent: '#344c68',
      hat: '',
      face: '',
      neck: '',
    },
    // 0.95 clear of the counter's front face at z = -7.57. The body
    // cleared it at -7.05, but a resolver works on the body's 0.42
    // radius and an animal's muzzle reaches past that, so at -7.05 his
    // head was inside the cupboard doors while his feet were outside
    // them. Turned a few degrees off square as well, so he reads as
    // somebody working at a counter rather than facing it head-on.
    at: [-1.35, -6.62],
    yaw: Math.PI - 0.22,
    // A08: to the hearth and back, every five to eight minutes.
    errand: { at: [-7.98, -5.48], yaw: Math.PI, every: [300, 480], dwell: 5 },
    lines: [
      'Snowfall Lodge. Eighteen seats, and the fire does not go out.',
      'Sofa and two armchairs at the hearth, four at the window, six at the long table, two in the alcove, four at the quiet desk.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'I put a log on every few minutes. Behind the guard, always — that mesh is not decoration.',
      'Cocoa, cider, ginger tea, coffee, warm milk. None of it costs anything and none of it runs out.',
      'It is minus eleven out there and the pines have not moved all week. Stay as long as you like.',
    ],
  },
  {
    // N06 Pip Mouse, helper. Grey fur, navy apron, cream hat.
    id: 'pip',
    name: 'Pip',
    kind: 'barista',
    look: {
      species: 'bunny',
      body: '#b3b8ba',
      accent: '#344c68',
      hat: 'hat_beanie',
      face: '',
      neck: '',
    },
    at: [0.2, -6.62],
    yaw: Math.PI + 0.18,
    speed: 0.45,
    // Up and down the east half of the counter, wiping it: page 10's
    // "wipes counter every 4-6 min", as a slow patrol rather than a
    // timer, because a mouse standing still for five minutes reads as
    // a bug.
    path: [
      [0.2, -6.62],
      [1.65, -6.62],
    ],
    lines: [
      'Kettle is on. It is always on. That is the whole job.',
      'I take the mugs back when you are done. You will not see me do it.',
      'Hot drinks steam, dry snacks do not. Alder is very firm about that.',
      'Marshmallows in the cocoa unless you say otherwise.',
    ],
  },
];
/*
 * The staff of the eight rooms that came after the lodge.
 *
 * Each of these rooms' specs has a six-character NPC cast table. The ones
 * it seats are in server/core/npc.ts; these are the ones whose anchor is a
 * counter, a shelf or an aisle. Every point here is open floor, checked
 * against the room's own colliders with the radius the resolver uses, and
 * every walk between two points is checked along its whole length.
 *
 * The species follow npc.ts: the nearest shape the rig builds, with the
 * spec's fur and main garment colours verbatim.
 */

/** The Slow Train, page 10: the conductor and the attendant. */
const TRAIN_SPECS: Spec[] = [
  {
    // N01 Ellis Dog, conductor. Golden fur, teal cap.
    id: 'ellis',
    name: 'Ellis',
    kind: 'desk',
    look: { species: 'dog', body: '#c59a61', accent: '#235c65', hat: 'hat_beanie', face: '', neck: '' },
    // Vestibule A, and every five to eight minutes the length of the aisle
    // to vestibule B and back: page 10's "walks aisle A to B".
    at: [-13.0, 0],
    yaw: Math.PI / 2,
    errand: { at: [10.5, 0], yaw: -Math.PI / 2, every: [300, 480], dwell: 6 },
    lines: [
      'Tickets? No, nobody needs one. This train only goes slowly.',
      'Twelve seats, two to a bay. Any bay with a pink square is free.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'I walk the aisle every few minutes. I am only checking the bays are quiet.',
    ],
  },
  {
    // N05 Kit Fox, attendant. Rust fur, cherry vest.
    id: 'kit',
    name: 'Kit',
    kind: 'barista',
    look: { species: 'dog', body: '#c96950', accent: '#573a35', hat: '', face: '', neck: '' },
    // In vestibule B, facing the F05 service cabinet against its wall.
    at: [13.35, -0.75],
    yaw: Math.PI,
    lines: [
      'Closed cups only. The carriage sways, even when it does not look like it.',
      'Tea, cocoa, coffee. Nothing costs anything on this line.',
      'On your break I can bring the trolley round. Until then, I stay out of the aisle.',
    ],
  },
];

/** The Willow Library, page 10: the librarian and the assistant. */
const WILLOW_SPECS: Spec[] = [
  {
    // N01 Edwin Owl, librarian. Warm grey feathers, brass glasses, green vest.
    id: 'edwin',
    name: 'Edwin',
    kind: 'desk',
    look: { species: 'cat', body: '#8c8174', accent: '#244b3d', hat: '', face: 'face_glasses', neck: '' },
    // At the open west end of the F10 desk. Behind it, by his chair, the
    // 1.1 m desk hid a knee-high owl completely. Page 10's "desk > stacks
    // > desk" is the errand to the north stacks and back.
    at: [-0.6, -5.0],
    yaw: 0.6,
    errand: { at: [-5.0, -5.9], yaw: Math.PI, every: [240, 420], dwell: 6 },
    lines: [
      'Welcome to the Willow. Voices low, please. The rain is loud enough.',
      'Eighteen seats: the long table, the windows, the nook, the hearth and the carrels.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'If you want a recommendation, ask on your break. I have opinions.',
    ],
  },
  {
    // N06 Ivy Mouse, assistant. Taupe fur, green blouse, cream apron.
    id: 'ivy',
    name: 'Ivy',
    kind: 'wander',
    look: { species: 'bunny', body: '#b9a48a', accent: '#244b3d', hat: '', face: '', neck: '' },
    // From the staff corner by the returns cart, along the north aisle and
    // back: the round page 10 has her push the cart on.
    at: [5.3, -5.9],
    yaw: 0,
    speed: 0.45,
    path: [
      [5.3, -5.9],
      [5.3, -3.6],
      [-4.0, -3.6],
      [5.3, -3.6],
    ],
    lines: [
      'Returns go on the cart. I will shelve them, you keep reading.',
      'The fire is small on purpose. Sit by it on a break, not too close.',
      'Carrels on the south wall if you want nobody looking over your shoulder.',
    ],
  },
];

/** The Underwater Observatory, page 11: guide, educator and attendant. */
const OBSERVATORY_SPECS: Spec[] = [
  {
    // N01 Coral Otter, visitor guide. Brown fur, teal vest.
    id: 'coral',
    name: 'Coral',
    kind: 'desk',
    look: { species: 'dog', body: '#94785e', accent: '#176b87', hat: '', face: '', neck: '' },
    // On the visitor side of the F02 reception desk, facing in.
    at: [-1.4, -2.95],
    yaw: 0,
    lines: [
      'Welcome down. The glass is thick, the fish are curious, and the seats are free.',
      'The species guides by each panel tell you who is swimming past.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'Panorama desks face the big glass. Quiet desks face the wall, on purpose.',
    ],
  },
  {
    // N05 Lumi Seal, marine educator. Grey fur, coral vest.
    id: 'lumi',
    name: 'Lumi',
    kind: 'wander',
    look: { species: 'panda', body: '#8ca2a9', accent: '#e39a92', hat: '', face: '', neck: '' },
    // Between the F01 reference shelves and the reception desk.
    at: [-4.6, -3.4],
    yaw: 0,
    speed: 0.4,
    path: [
      [-4.6, -3.4],
      [-2.9, -2.9],
    ],
    lines: [
      'The shelves are reference only. The real thing is on the other side of the glass.',
      'Something new swims past the glass about once a pomodoro. Keep an eye out.',
      'Ask me about the reef on your break. I will talk for a whole one.',
    ],
  },
  {
    // N06 Sandy Mouse, facility attendant. Taupe fur, navy uniform.
    id: 'sandy',
    name: 'Sandy',
    kind: 'desk',
    look: { species: 'bunny', body: '#b3a495', accent: '#102d46', hat: '', face: '', neck: '' },
    // At the F11 service cabinets, and every few minutes to reception.
    at: [4.6, 3.2],
    yaw: Math.PI,
    errand: { at: [-0.1, -2.9], yaw: Math.PI, every: [240, 420], dwell: 5 },
    lines: [
      'Everything down here is checked twice a day. You are perfectly dry.',
      'The panels hum a little. That is the air, not the sea.',
      'No diving. I get asked more than you would think.',
    ],
  },
];

/** Petal & Stem, page 11: the florist and her assistant. */
const PETAL_SPECS: Spec[] = [
  {
    // N01 Flora Deer, florist owner. Fawn fur, sage apron.
    id: 'flora',
    name: 'Flora',
    kind: 'crafter',
    look: { species: 'dog', body: '#c9a07e', accent: '#78947b', hat: '', face: '', neck: '' },
    // At the F02 wrapping counter, trimming stems.
    at: [-0.3, -5.3],
    yaw: Math.PI,
    lines: [
      'Petal and Stem. Eighteen seats among the buckets, and every pink square is one.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'I tie one bouquet a pomodoro. It keeps my hands busy while the room studies.',
      'Rose tea and jasmine tea at the end of the bench. Help yourself.',
    ],
  },
  {
    // N02 Poppy Rabbit, assistant florist. Cream fur, blush apron.
    id: 'poppy',
    name: 'Poppy',
    kind: 'wander',
    look: { species: 'bunny', body: '#e9d9c5', accent: '#e9b5bf', hat: '', face: '', neck: '' },
    // From the F01 stem stands on the north wall to the wrapping bench.
    at: [-8.0, -7.2],
    yaw: 0,
    speed: 0.5,
    path: [
      [-8.0, -7.2],
      [-2.8, -5.3],
    ],
    lines: [
      'One bucket at a time. Two and I drip on somebody.',
      'If anything spills I am already on my way with a cloth.',
      'The ranunculus came in this morning. Go and look on your break.',
    ],
  },
];

/** The Floating Teahouse, page 11: host, assistant and gardener. */
const TEAHOUSE_SPECS: Spec[] = [
  {
    // N01 Aki Fox, tea host. Rust fur, deep green apron.
    id: 'aki',
    name: 'Aki',
    kind: 'barista',
    look: { species: 'dog', body: '#b7754e', accent: '#354f43', hat: '', face: '', neck: '' },
    // At the tea prep counter, facing the tetsubin.
    at: [-4.1, -3.25],
    yaw: Math.PI,
    lines: [
      'Welcome. Shoes are optional, quiet is not.',
      'Matcha, sencha, genmaicha. Whisked or poured, never rushed.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'The low tables are for kneeling. The lounge is for people whose knees disagree.',
    ],
  },
  {
    // N02 Hana Rabbit, tea assistant. Ivory fur, teal apron.
    id: 'hana',
    name: 'Hana',
    kind: 'wander',
    look: { species: 'bunny', body: '#eadcc5', accent: '#82b5b0', hat: '', face: '', neck: '' },
    // Along the north side of the shared table, taking trays out and back.
    at: [-2.3, -3.2],
    yaw: Math.PI / 2,
    speed: 0.45,
    path: [
      [-2.3, -3.2],
      [1.5, -3.2],
    ],
    lines: [
      'Fresh towels at the end of every round.',
      'If the light changes I open or close the screens. You do not need to get up.',
      'The koi are fed at noon. They will pretend they were not.',
    ],
  },
  {
    // N06 Mori Bear, gardener. Brown fur, green work vest.
    id: 'mori',
    name: 'Mori',
    kind: 'wander',
    look: { species: 'panda', body: '#947052', accent: '#537c58', hat: '', face: '', neck: '' },
    // Page 11 keeps him to the bridge and garden. The bridge is outside
    // the walkable bounds, so he walks the garden edge at its landing and
    // never the bridge itself; nobody in this room stands over the pond.
    at: [-4.8, 3.75],
    yaw: Math.PI / 2,
    speed: 0.35,
    path: [
      [-4.8, 3.75],
      [-3.6, 3.75],
    ],
    lines: [
      'The bamboo grows a hand a day in spring. I measure it.',
      'I check the pond edge, never the pond. The koi have it handled.',
      'Rain or shine, I am out here. The garden does not take breaks.',
    ],
  },
];

/** Strawberry Scoop, page 11: owner, soda attendant and assistant. */
const PARLOUR_SPECS: Spec[] = [
  {
    // N01 Rosie Rabbit, owner. Cream fur, mint uniform.
    id: 'rosie',
    name: 'Rosie',
    kind: 'barista',
    look: { species: 'bunny', body: '#f0deca', accent: '#a5d6c2', hat: '', face: '', neck: '' },
    // At the scoop counter, wiping the display edge.
    at: [-1.6, -3.65],
    yaw: Math.PI,
    lines: [
      'Welcome to Strawberry Scoop. Twenty seats and every one of them is sticky-free.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'One scoop per pomodoro is the house rule. I do not enforce it.',
      'Booths at the west wall, windows on the east, the long table in the middle.',
    ],
  },
  {
    // N02 Beau Bear, soda fountain attendant. Brown fur, cream shirt.
    id: 'beau',
    name: 'Beau',
    kind: 'crafter',
    look: { species: 'panda', body: '#a47a60', accent: '#fff8eb', hat: '', face: '', neck: '' },
    // At the counter's east end, turned to the mixer in the prep zone.
    at: [1.0, -3.65],
    yaw: 2.3,
    lines: [
      'Milkshake, float or soda. The mixer is loud, so I only run it between rounds.',
      'Nothing here steams. Everything here sweats.',
      'Your glass goes on the pickup mat. Nobody else will touch it.',
    ],
  },
  {
    // N06 Sage Deer, shop assistant. Fawn fur, striped cream shirt.
    id: 'sage',
    name: 'Sage',
    kind: 'wander',
    look: { species: 'dog', body: '#cea383', accent: '#fff8eb', hat: '', face: '', neck: '' },
    // Along the front of the dessert case, restocking cones and napkins.
    at: [-6.0, -3.45],
    yaw: Math.PI / 2,
    speed: 0.4,
    path: [
      [-6.0, -3.45],
      [-3.2, -3.45],
    ],
    lines: [
      'Cones on the left, napkins on the right, and never the other way round.',
      'I restock quietly. You will barely know I am here.',
      'Wafer or waffle? There is a correct answer and I will not tell you it.',
    ],
  },
];

/** The Paper Corner, page 11: the shopkeeper and the assistant. */
const PAPER_SPECS: Spec[] = [
  {
    // N01 Emi Rabbit, shopkeeper. Cream fur, powder-blue apron, glasses.
    id: 'emi',
    name: 'Emi',
    kind: 'crafter',
    look: { species: 'bunny', body: '#eadac5', accent: '#91afcb', hat: '', face: 'face_glasses', neck: '' },
    // At the east end of the checkout, stamping and wrapping.
    at: [2.0, -4.3],
    yaw: -Math.PI / 2,
    lines: [
      'The Paper Corner. Eighteen seats among the pens and the paper.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'Test any pen at the testing desk. Just put the cap back on.',
      'Drinks keep their lids on in here. Paper does not forgive.',
    ],
  },
  {
    // N05 Finn Mouse, shop assistant. Taupe fur, mustard apron.
    id: 'finn',
    name: 'Finn',
    kind: 'wander',
    look: { species: 'bunny', body: '#bba795', accent: '#e8cb85', hat: '', face: '', neck: '' },
    // Up and down in front of the paper racks on the north wall.
    at: [-7.0, -4.55],
    yaw: Math.PI / 2,
    speed: 0.4,
    path: [
      [-7.0, -4.55],
      [-3.0, -4.55],
    ],
    lines: [
      'Restocking the paper. Every sheet faces the same way, or I start again.',
      'The tape trays are in colour order. Please leave them in colour order.',
      'If you find a dot grid you like, there are more in the back.',
    ],
  },
];

/** Vinyl & Velvet, page 11: the owner and the shop assistant. */
const VINYL_SPECS: Spec[] = [
  {
    // N01 Otis Bear, owner and selector. Brown fur, burgundy waistcoat, glasses.
    id: 'otis',
    name: 'Otis',
    kind: 'crafter',
    look: { species: 'panda', body: '#946a4d', accent: '#803b48', hat: '', face: 'face_glasses', neck: '' },
    // At the till end of the F02 counter, by the turntable.
    at: [1.95, -3.9],
    yaw: -2.2,
    lines: [
      'Vinyl and Velvet. Eighteen seats and something always on the platter.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting.',
      'I keep it low during a round. Turn it up on your break, if you like.',
      'The listening booths are first come, first served.',
    ],
  },
  {
    // N04 Nora Fox, shop assistant. Rust fur, teal apron.
    id: 'nora',
    name: 'Nora',
    kind: 'wander',
    look: { species: 'dog', body: '#b66d48', accent: '#355d58', hat: '', face: '', neck: '' },
    // From the record bins to the till and back, filing sleeves.
    at: [-4.2, -1.55],
    yaw: Math.PI / 2,
    speed: 0.4,
    path: [
      [-4.2, -1.55],
      [-1.9, -1.55],
    ],
    lines: [
      'Filed by genre, then artist, then the mood I was in that morning.',
      'Three records at a time, no more. I learned that the hard way.',
      'If a sleeve is out of place, leave it on the bin. I will find it.',
    ],
  },
];
const CASTS: Record<LayoutId, RoomCast> = {
  /** The steam marker is over the reception desk's bottle tray. */
  observatory: { specs: OBSERVATORY_SPECS, steam: [-0.45, 1.05, -3.9] },
  library: { specs: LIBRARY_SPECS, steam: [2.8, 1.5, 6.4] },
  park: { specs: PARK_SPECS, steam: [-11.4, 1.7, 6.5] },
  /**
   * The Paper Corner. Two of its six are staff and belong here rather than
   * in server/core/npc.ts, because page 11 gives them non-study anchors:
   * N01 Emi Rabbit, who keeps the checkout, stamps receipts and wraps
   * notebooks, and N05 Finn Mouse, who restocks the paper rack and
   * aligns the tape trays. The other four take seats.
   *
   * The steam marker is parked over the checkout's wrapping end, where
   * page 09's lidded cups are handed over. Page 16 keeps liquid away
   * from merchandise, so this is the one place in the shop a hot drink
   * is allowed to sit uncapped, and it runs on a duty cycle like the
   * lodge's kettle rather than steaming all day.
   */
  paper: {
    specs: PAPER_SPECS,
    steam: [0.9, 1.4, -6.09],
    steamDuty: { on: 6, gap: [50, 110] },
  },
  /**
   * The steam marker is parked over the mixer, and stays unused:
   * page 16's location rule is that "cold desserts must not emit
   * steam", and the only warm thing on the menu is an iced coffee.
   */
  parlour: { specs: PARLOUR_SPECS, steam: [1.5, 1.9, -7.5] },
  /**
   * The steam marker is over the F05 service cabinet in vestibule B, where
   * Kit prepares the closed cups, and it runs only while a cup is being
   * made. It used to stand at the cabinet's unscaled x, which put it over
   * the bay C table instead.
   */
  train: { specs: TRAIN_SPECS, steam: [13.35, 1.62, -2.04], steamDuty: { on: 6, gap: [50, 110] } },
  /**
   * The steam marker stands over the cocoa station's kettle. Page 11's
   * A05 says that kettle steams "when preparing drink... 6 s", not all
   * day, so the lodge is the first room to run its steam on a duty
   * cycle: six seconds of wisps, then a minute or two of nothing.
   */
  lodge: { specs: LODGE_SPECS, steam: [0.9, 1.78, -8.14], steamDuty: { on: 6, gap: [50, 110] } },
  greenhouse: { specs: GREENHOUSE_SPECS, steam: [5.9, 1.42, -6.9] },
  /**
   * The steam marker is over the clear end of the wrapping counter, where
   * page 09's rose and jasmine teas are poured.
   */
  petal: { specs: PETAL_SPECS, steam: [1.2, 1.46, -6.5] },
  // Over the tetsubin on the tea counter, which sits at local
  // (-2.85, -3.49) in teahouse.ts and x1.2 into world metres.
  teahouse: { specs: TEAHOUSE_SPECS, steam: [-3.42, 1.46, -4.19], steamDuty: { on: 6, gap: [45, 100] } },
  // No counter steam: page 13 steams only a hot drink that is actually
  // shown.
  vinyl: { specs: VINYL_SPECS, steam: [0, -2, 0], steamDuty: { on: 0, gap: [1e6, 1e6] } },
  /** The steam marker is over the librarian's desk, in scaled metres. */
  willow: { specs: WILLOW_SPECS, steam: [1.3, 1.25, -4.8] },
  // A custom room has no staff: its furniture moves whenever its owner
  // likes, so there is nowhere fixed for a resident to stand. The steam
  // marker is parked under the floor, where it is never seen.
  custom: { specs: [], steam: [0, -5, 0] },
};

/**
 * Every fixed point a room's cast stands on or walks through.
 *
 * The runtime resolver pushes a resident out of anything they end up
 * inside, which keeps them out of the furniture but hides a spec point
 * that was wrong to begin with: a keeper whose anchor is inside a
 * counter is shoved half a metre sideways on frame one and stands
 * somewhere nobody chose. The tests check these against the room's own
 * colliders so a bad anchor fails the build instead.
 */
export function residentAnchors(id: LayoutId): [number, number][] {
  const out: [number, number][] = [];
  for (const spec of CASTS[id].specs) {
    // A duck's loop is the pond, which is solid to everything else.
    if (spec.shape === 'duck' || spec.kind === 'swim') continue;
    out.push(spec.at);
    if (spec.path) out.push(...spec.path);
    if (spec.errand) out.push(spec.errand.at);
  }
  return out;
}
export type ResidentWorld = {
  /**
   * Hands the cast the room's solid geometry.
   *
   * Residents used to be the only things in the room that walked through
   * furniture. The player has been pushed out of colliders since the
   * first build and so has the camera, but the staff and the locals were
   * posed straight from their spec and moved by lerping between points,
   * so a keeper on an errand walked through whatever stood on the line
   * and a barista swaying at a counter could put their head inside it.
   *
   * The resolver is the player's own, passed in rather than copied:
   * one definition of what is solid, and it already carries the room's
   * walkable bounds with it.
   */
  setSolid: (resolve: ((p: THREE.Vector3) => void) | null) => void;
  all: Resident[];
  /** Nearest resident within reach, or null. */
  nearest: (x: number, z: number, reach?: number) => Resident | null;
  /** Their next line, cycling so repeated chats are not repetitive. */
  nextLine: (r: Resident) => string;
  /** Swap the whole cast when the room changes. */
  setRoom: (id: LayoutId) => void;
  update: (t: number, dt: number) => void;
  dispose: () => void;
};

export function buildResidents(scene: THREE.Scene, room: LayoutId = 'library'): ResidentWorld {
  let all: Resident[] = [];
  let solid: ((p: THREE.Vector3) => void) | null = null;
  /**
   * Push one resident out of anything they have ended up inside.
   *
   * Swimmers are exempt: a duck's whole route is the pond, and the pond
   * has a collider so nobody walks into the water.
   */
  function unstick(r: Resident): void {
    if (!solid || r.kind === 'swim') return;
    const p = r.rig.group.position;
    const y = p.y;
    solid(p);
    p.y = y;
  }

  /* ---- steam off the coffee machine ---- */
  const STEAM = 26;
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(STEAM * 3), 3)
  );
  const steam = new THREE.Points(
    steamGeo,
    new THREE.PointsMaterial({
      color: 0xf4ece0,
      size: 0.09,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  scene.add(steam);
  let steamAt: [number, number, number] = CASTS.library.steam;
  let steamDuty: RoomCast['steamDuty'];
  /** How much of the duty cycle is left, and whether it is the on half. */
  let steamTimer = 0;
  let steamRunning = true;
  /** Eased 0..1, so the wisps fade rather than blink out. */
  let steamLevel = 1;
  const STEAM_OPACITY = 0.3;

  function populate(id: LayoutId): void {
    for (const r of all) disposeAvatar(r.rig);
    all = [];
    const cast = CASTS[id];
    steamAt = cast.steam;
    steamDuty = cast.steamDuty;
    steamRunning = !steamDuty;
    steamLevel = steamDuty ? 0 : 1;
    steamTimer = steamDuty ? steamDuty.gap[0] * Math.random() : 0;
    steam.material.opacity = STEAM_OPACITY * steamLevel;
    steam.visible = steamLevel > 0.01;
    for (const spec of cast.specs) {
      const rig =
        spec.shape === 'duck'
          ? buildDuck(spec.look.body, spec.look.accent)
          : buildAvatar(spec.look);
      rig.group.position.set(spec.at[0], spec.y ?? 0, spec.at[1]);
      rig.group.rotation.y = spec.yaw;
      scene.add(rig.group);
      // Checked once on arrival too, so a spec point that is a few
      // centimetres inside a counter is corrected rather than held.
      all.push({
        id: spec.id,
        name: spec.name,
        kind: spec.kind,
        rig,
        lines: spec.lines,
        said: 0,
        home: new THREE.Vector3(spec.at[0], spec.y ?? 0, spec.at[1]),
        yaw: spec.yaw,
        phase: Math.random() * 6.28,
        moving: false,
        path: spec.path,
        leg: 0,
        legT: Math.random(),
        pause: 0,
        speed: spec.speed ?? 1.15,
        errand: spec.errand,
        errandPhase: 0,
        // Staggered, so a room with two of them does not send them both
        // off on the same second the player walks in.
        errandT: spec.errand
          ? spec.errand.every[0] * (0.25 + Math.random() * 0.75)
          : 0,
        lean: 0,
      });
    }
    const sp = steam.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      sp.setXYZ(
        i,
        steamAt[0] + (Math.random() - 0.5) * 0.3,
        steamAt[1] + Math.random() * 0.9,
        steamAt[2] + (Math.random() - 0.5) * 0.3
      );
    }
    sp.needsUpdate = true;
  }

  populate(room);

  function walk(r: Resident, t: number, dt: number): void {
    const path = r.path!;
    if (r.pause > 0) {
      r.pause -= dt;
      r.moving = false;
    } else {
      let a = path[r.leg]!;
      let b = path[(r.leg + 1) % path.length]!;
      let dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      r.legT += (dt * r.speed) / Math.max(0.001, dist);
      // Carry the overshoot into the next leg and take the new leg's ends
      // with it.
      //
      // This is what made them teleport. The corner advanced the leg but
      // then placed them with the *old* leg's endpoints at t=0 — the start
      // of the leg they had just finished — so every corner threw them back
      // to where they set off from and they walked it again. On the duck's
      // twelve-point pond loop that happened constantly, which is the
      // stutter: she was being yanked backwards several times a lap.
      let guard = 0;
      while (r.legT >= 1 && guard++ < path.length) {
        r.legT -= 1;
        r.leg = (r.leg + 1) % path.length;
        a = path[r.leg]!;
        b = path[(r.leg + 1) % path.length]!;
        dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // Now and then something catches their eye. Rarely, and briefly:
        // stopping at half the corners reads as a fault, not a mood.
        if (Math.random() < 0.16) {
          r.pause = 0.8 + Math.random() * 1.8;
          r.legT = 0;
          break;
        }
      }
      const x = a[0] + (b[0] - a[0]) * r.legT;
      const z = a[1] + (b[1] - a[1]) * r.legT;
      r.rig.group.position.set(x, r.home.y, z);
      unstick(r);
      r.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      r.moving = true;
    }
    // Ease the turn rather than snapping at each corner.
    const cur = r.rig.group.rotation.y;
    let d = (r.yaw - cur) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    r.rig.group.rotation.y = cur + d * (1 - Math.exp(-6 * dt));
    if (r.kind === 'swim') {
      // A duck bobs and rolls rather than trotting.
      r.rig.group.position.y = r.home.y + Math.sin(t * 1.6 + r.phase) * 0.045;
      r.rig.group.rotation.z = Math.sin(t * 1.1 + r.phase) * 0.05;
      return;
    }
    animateAvatar(r.rig, t, { seated: false, studying: false, walking: r.moving, dt });
  }

  /** Ease a resident's facing toward `yaw` rather than snapping to it. */
  function face(r: Resident, yaw: number, dt: number): void {
    const cur = r.rig.group.rotation.y;
    let d = (yaw - cur) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    r.rig.group.rotation.y = cur + d * (1 - Math.exp(-6 * dt));
  }
  /** Walk one frame toward a point. True once they are standing on it. */
  function stepTo(r: Resident, tx: number, tz: number, dt: number): boolean {
    const pos = r.rig.group.position;
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.06) {
      pos.set(tx, r.home.y, tz);
      unstick(r);
      return true;
    }
    const step = Math.min(dist, r.speed * dt);
    pos.set(pos.x + (dx / dist) * step, r.home.y, pos.z + (dz / dist) * step);
    unstick(r);
    face(r, Math.atan2(dx, dz), dt);
    return false;
  }
  /**
   * A08: the keeper's trip away from the counter.
   *
   * Four phases — waiting, walking out, leaning there, walking back —
   * and the lean is the 0.7 s page 12 asks for, eased in and out of a
   * forward tilt rather than played as a clip, because these rigs have
   * no clips. Returns true if the errand took the frame, so the caller
   * leaves the idle business alone.
   */
  function errand(r: Resident, t: number, dt: number): boolean {
    const e = r.errand!;
    const LEAN = 0.26;
    if (r.errandPhase === 0) {
      r.errandT -= dt;
      r.lean = Math.max(0, r.lean - dt / 0.7);
      r.rig.group.rotation.x = r.lean * LEAN;
      if (r.errandT > 0) return false;
      r.errandPhase = 1;
      return false;
    }
    if (r.errandPhase === 1) {
      if (stepTo(r, e.at[0], e.at[1], dt)) {
        r.errandPhase = 2;
        r.errandT = e.dwell;
      }
      r.moving = r.errandPhase === 1;
      animateAvatar(r.rig, t, { seated: false, studying: false, walking: r.moving, dt });
      return true;
    }
    if (r.errandPhase === 2) {
      r.errandT -= dt;
      face(r, e.yaw, dt);
      // In over 0.7 s, held, then out over the last 0.7 s.
      const into = Math.min(1, (e.dwell - r.errandT) / 0.7);
      const outOf = Math.min(1, r.errandT / 0.7);
      r.lean = Math.min(into, outOf);
      r.rig.group.rotation.x = r.lean * LEAN;
      animateAvatar(r.rig, t, { seated: false, studying: false, walking: false, dt });
      if (r.errandT <= 0) r.errandPhase = 3;
      return true;
    }
    if (stepTo(r, r.home.x, r.home.z, dt)) {
      r.errandPhase = 0;
      r.errandT = e.every[0] + Math.random() * (e.every[1] - e.every[0]);
      r.rig.group.rotation.x = 0;
      r.lean = 0;
    }
    r.moving = r.errandPhase === 3;
    animateAvatar(r.rig, t, { seated: false, studying: false, walking: r.moving, dt });
    return true;
  }
  function update(t: number, dt: number): void {
    for (const r of all) {
      if (r.errand && errand(r, t, dt)) continue;
      if (r.path) {
        walk(r, t, dt);
        continue;
      }
      r.moving = false;
      if (r.kind === 'sleep') {
        // Asleep: no sway, just breathing, and sitting low on the mat.
        r.rig.group.rotation.y = r.yaw;
        r.rig.group.position.y = r.home.y + Math.sin(t * 1.1 + r.phase) * 0.012;
        animateAvatar(r.rig, t, { seated: true, studying: false, walking: false, dt });
        continue;
      }
      // Small idle business so they are not statues: a shift of weight, and
      // the ones at work lean into it.
      const sway = Math.sin(t * 0.7 + r.phase) * 0.09;
      r.rig.group.rotation.y = r.yaw + sway;
      if (r.kind === 'barista') {
        r.rig.group.position.x = r.home.x + Math.sin(t * 0.45 + r.phase) * 0.45;
        unstick(r);
      }
      animateAvatar(r.rig, t, {
        seated: false,
        studying: r.kind === 'crafter',
        walking: false,
        dt,
      });
    }

    // A05: in a room with a duty cycle, the kettle only steams while a
    // drink is being made. The wisps keep travelling either way — they
    // fade, they do not freeze — so the cycle moves the opacity, not
    // the simulation.
    if (steamDuty) {
      steamTimer -= dt;
      if (steamTimer <= 0) {
        steamRunning = !steamRunning;
        steamTimer = steamRunning
          ? steamDuty.on
          : steamDuty.gap[0] + Math.random() * (steamDuty.gap[1] - steamDuty.gap[0]);
      }
      const want = steamRunning ? 1 : 0;
      steamLevel += (want - steamLevel) * (1 - Math.exp(-2.2 * dt));
      steam.material.opacity = STEAM_OPACITY * steamLevel;
      steam.visible = steamLevel > 0.01;
    }
    const sp = steam.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      let y = sp.getY(i) + dt * 0.22;
      if (y > steamAt[1] + 1.1) y = steamAt[1] - 0.05;
      sp.setY(i, y);
      sp.setX(i, steamAt[0] + Math.sin(t * 0.8 + i) * 0.14);
    }
    sp.needsUpdate = true;
  }

  return {
    get all() {
      return all;
    },
    nearest(x, z, reach = 2.8) {
      let best: Resident | null = null;
      let bestD = reach;
      for (const r of all) {
        const d = Math.hypot(r.rig.group.position.x - x, r.rig.group.position.z - z);
        if (d < bestD) {
          bestD = d;
          best = r;
        }
      }
      return best;
    },
    nextLine(r) {
      const line = r.lines[r.said % r.lines.length]!;
      r.said += 1;
      return line;
    },
    setSolid(resolve) {
      solid = resolve;
      for (const r of all) unstick(r);
    },
    setRoom(id) {
      populate(id);
      for (const r of all) unstick(r);
    },
    update,
    dispose() {
      for (const r of all) r.rig.group.removeFromParent();
      steam.removeFromParent();
    },
  };
}

/** Something for the seated study buddies to say when you lean over. */
const SEATED_LINES = [
  'Shh. Two minutes left on this round.',
  'This chapter is longer than it looked.',
  'I will be on a break soon, come find me.',
  'There is coffee at the counter if you need it.',
  'Good luck. You have got this.',
];

const saidBy = new Map<string, number>();

export function seatedLineFor(username: string): string {
  const n = saidBy.get(username) ?? 0;
  saidBy.set(username, n + 1);
  return SEATED_LINES[n % SEATED_LINES.length]!;
}
