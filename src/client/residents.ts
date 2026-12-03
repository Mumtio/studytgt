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
};

type RoomCast = {
  specs: Spec[];
  /** Where a wisp of steam rises: the coffee machine, wherever it is. */
  steam: [number, number, number];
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
      'Try first person with V. The desks look enormous from down here.',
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

/* ----------------------------- the bakery ------------------------------ */

/**
 * The bakery's three, from the spec's staff page: Mabel in the kitchen,
 * Theo on the machine, Pip doing the rounds — plus one regular reading the
 * board by the door, because a shop with only staff in it reads as shut.
 *
 * None of them stands anywhere near a real seat, so all eighteen are the
 * players'. Pip's loop is routed down the middle aisle and back along the
 * south of the room: through the open floor the spec keeps clear, never
 * between a table and its chairs.
 */
const BAKERY_SPECS: Spec[] = [
  {
    id: 'mabel',
    name: 'Mabel',
    kind: 'crafter',
    look: {
      species: 'bunny',
      body: '#f4ece0',
      accent: '#d88e92',
      hat: '',
      face: '',
      neck: 'neck_scarf',
    },
    // In the aisle between the ovens and the prep table, flour to the
    // elbows, facing out into the shop. She stood half inside the prep
    // table before, which from the shop side looks like a rabbit growing
    // out of the counter.
    at: [-5.6, -5.8],
    yaw: 0,
    lines: [
      'Buttercup Bakery. Any pink square is a seat — the window bar, the long table, the nook, the bench by the books.',
      'Every minute you focus in a seat is a coin. The clock only runs while you are sitting down.',
      'The ovens are on from four in the morning. You are allowed to be less impressive than that.',
      'Eighteen seats out here. I am in none of them, so take whichever one you like.',
      'Standing up pauses your timer. The bread will still be warm when you get back.',
    ],
  },
  {
    id: 'theo',
    name: 'Theo',
    kind: 'barista',
    look: {
      species: 'dog',
      body: '#8f6b4a',
      accent: '#efd39b',
      hat: 'hat_beanie',
      face: '',
      neck: 'neck_collar',
    },
    // Behind the counter, at the machine, facing the people in front of it.
    at: [1.0, -4.5],
    yaw: 0,
    lines: [
      'Everything here is free, which is the nice thing about a bakery that is not real.',
      'Four stools at the window if you want the good light. They go first.',
      'I pour, I wipe the machine, I pour again. It is a good life.',
      'Long round ahead? Take the nook. Screen in front of you, nobody walking past your screen.',
    ],
  },
  {
    id: 'pip',
    name: 'Pip',
    kind: 'wander',
    look: {
      species: 'cat',
      body: '#c9833f',
      accent: '#fff1d9',
      hat: '',
      face: 'face_glasses',
      neck: '',
    },
    at: [-4.0, 0.0],
    yaw: Math.PI / 2,
    // A loop of the public floor: along the front of the counter, down the
    // east side past the nook, back along the south.
    path: [
      [-4.0, 0.0],
      [3.5, 0.0],
      [3.5, 5.6],
      [-4.0, 5.6],
    ],
    speed: 1.1,
    lines: [
      'Clearing tables. Leave your crumbs, it is literally my whole job.',
      'The long table in the middle is the sociable one. The bench at the back is not, by design.',
      'If you want quiet: nook on the east wall, books in the south-west corner.',
      'I have wiped this table four times. Nobody has sat at it once.',
    ],
  },
  {
    id: 'rye',
    name: 'Rye',
    kind: 'desk',
    look: {
      species: 'panda',
      body: '#f0ece4',
      accent: '#2f2a30',
      hat: '',
      face: '',
      neck: 'neck_phones',
    },
    // Reading the chalkboard by the door, as everyone does on the way in.
    at: [2.9, 5.7],
    yaw: Math.PI,
    lines: [
      'I come in for the cinnamon and stay for four hours. Every time.',
      'Rain on the glass, lamp on, one more page. That is the whole trick.',
      'The board says there are buns. The board has said there are buns all week.',
    ],
  },
];

const CASTS: Record<LayoutId, RoomCast> = {
  library: { specs: LIBRARY_SPECS, steam: [2.8, 1.5, 6.4] },
  park: { specs: PARK_SPECS, steam: [-11.4, 1.7, 6.5] },
  bakery: { specs: BAKERY_SPECS, steam: [3.4, 1.95, -6.5] },
  /**
   * The train's six named NPCs are specified on page 10 but not built yet:
   * the carriage has been modelled first, and its cast comes with the
   * gameplay pass. An empty cast is a room with nobody in it, not a crash.
   * The steam marker is parked over the service cabinet's flask recess,
   * which is where it will belong once there is an attendant to pour one.
   */
  train: { specs: [], steam: [8.9, 1.2, -1.4] },
};

export type ResidentWorld = {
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

  function populate(id: LayoutId): void {
    for (const r of all) disposeAvatar(r.rig);
    all = [];
    const cast = CASTS[id];
    steamAt = cast.steam;
    for (const spec of cast.specs) {
      const rig =
        spec.shape === 'duck'
          ? buildDuck(spec.look.body, spec.look.accent)
          : buildAvatar(spec.look);
      rig.group.position.set(spec.at[0], spec.y ?? 0, spec.at[1]);
      rig.group.rotation.y = spec.yaw;
      scene.add(rig.group);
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

  function update(t: number, dt: number): void {
    for (const r of all) {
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
      }
      animateAvatar(r.rig, t, {
        seated: false,
        studying: r.kind === 'crafter',
        walking: false,
        dt,
      });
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
    setRoom(id) {
      populate(id);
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
