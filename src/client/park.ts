import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, PARK_PALETTE as P } from '../shared/rooms';
import { matte, surface } from './mats';
import {
  applyShadows,
  b,
  buildOutlines,
  canvasTex,
  colliderAt,
  hex,
  m,
  makeDust,
  placeSeats,
  scatter,
  shade,
  unitBox,
  type Piece,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * Willow & Lantern Park.
 *
 * The outdoor room, built from the measured site plan in the design
 * bible: 32 x 26 units, five zones around a central oak, 24 seats.
 *
 * The plan is the bible's and so are the colours. The vertical scale is
 * this game's, because the avatars and their sitting pose were built
 * against the library's furniture and the bible says twice to calibrate
 * to the existing avatar rather than to its own numbers.
 *
 * Concept art is not geometry: there is no bridge, no gazebo, no
 * greenhouse and no signage in here, per the art-to-game note.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.park;

/** Zone centres, from the map registry. */
const Z = {
  pergola: { x: -9, z: -7 },
  pond: { x: 9, z: -7 },
  cafe: { x: -9, z: 7 },
  meadow: { x: 9, z: 7 },
  oak: { x: 0, z: 0 },
} as const;

/* ----------------------------- textures ----------------------------- */

function grassTexture(): THREE.Texture {
  const base = hex(P.grass);
  const high = hex(P.leaf);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Sparse pixel flecks, per the texture rules: no noise field, just
    // scattered blades a few pixels tall.
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = Math.random();
      ctx.fillStyle =
        r > 0.72 ? high : r > 0.4 ? shade(base, 0.05) : shade(base, -0.06);
      ctx.fillRect(x, y, 1, 1 + (r > 0.9 ? 2 : 1));
    }
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = shade(base, 0.08);
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 3);
    }
  });
}

function pathTexture(): THREE.Texture {
  const base = hex(P.path);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = shade(base, -0.1);
    ctx.fillRect(0, 0, s, s);
    // Irregular square tiles with a visible joint, not a brick bond.
    const n = 4;
    const cell = s / n;
    for (let gx = 0; gx < n; gx++) {
      for (let gy = 0; gy < n; gy++) {
        const pad = 2 + Math.random() * 2;
        ctx.fillStyle = shade(base, (Math.random() - 0.5) * 0.09);
        ctx.fillRect(gx * cell + pad, gy * cell + pad, cell - pad * 2, cell - pad * 2);
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.05);
          ctx.fillRect(
            gx * cell + pad + Math.random() * (cell - pad * 2),
            gy * cell + pad + Math.random() * (cell - pad * 2),
            2,
            2
          );
        }
      }
    }
  });
}

function waterTexture(): THREE.Texture {
  const base = hex(P.water);
  return canvasTex(96, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Two tiled ripple layers, nothing reflective.
    for (const [amt, step, len] of [
      [0.07, 8, 14],
      [-0.06, 13, 22],
    ] as const) {
      ctx.fillStyle = shade(base, amt);
      for (let y = 0; y < s; y += step) {
        for (let x = (y % (step * 2)) * 0.5; x < s; x += len * 1.8) {
          ctx.fillRect(x, y, len, 2);
        }
      }
    }
  });
}

function deckTexture(): THREE.Texture {
  const base = hex(P.oak);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Alternating narrow bands: planks across the deck.
    const plank = s / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = shade(base, (i % 2 === 0 ? 1 : -1) * 0.055);
      ctx.fillRect(0, i * plank, s, plank);
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.06 : -0.07);
        ctx.fillRect(Math.random() * s, i * plank + 2 + Math.random() * (plank - 4), 8 + Math.random() * 20, 1);
      }
      ctx.fillStyle = shade(base, -0.14);
      ctx.fillRect(0, i * plank, s, 1);
    }
  });
}

/** The sky, as a gradient dome. Three stops, from the theme. */
function skyTexture(theme: Theme): THREE.Texture {
  const [top, mid, low] = theme.sky as [number, number, number];
  const night = theme.light.time === 'night';
  const t = canvasTex(64, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, hex(top));
    g.addColorStop(0.55, hex(mid));
    g.addColorStop(1, hex(low));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    if (night) {
      for (let i = 0; i < 110; i++) {
        ctx.fillStyle = Math.random() > 0.6 ? '#ffffff' : '#c8d4ff';
        ctx.fillRect(Math.random() * s, Math.random() * s * 0.6, 1, 1);
      }
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ----------------------------- pieces ------------------------------ */

/** The park's chair: the library's, in park timber. */
function chair(parent: THREE.Group, x: number, z: number, ry: number, wood: string, wood2: string): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  g.add(b(0.68, 0.12, 0.68, wood, 0, 0.6, 0));
  g.add(b(0.68, 0.8, 0.12, wood, 0, 1.0, -0.28));
  g.add(b(0.56, 0.1, 0.08, wood2, 0, 0.82, -0.26));
  for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]] as const) {
    g.add(b(0.09, 0.6, 0.09, wood2, lx, 0.3, lz));
  }
  parent.add(g);
}

/** A lantern on a post, or hanging from a beam. Returns its shade and light. */
function lantern(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  opts: { post?: number; intensity?: number; range?: number; lit?: boolean; glow?: number } = {}
): { shade: THREE.Mesh; light: THREE.PointLight | null } {
  if (opts.post) {
    parent.add(b(0.14, opts.post, 0.14, P.deepWood, x, opts.post / 2, z));
    parent.add(b(0.34, 0.08, 0.34, P.deepWood, x, opts.post + 0.04, z));
  }
  const glass = new THREE.Mesh(
    unitBox,
    surface({
      color: P.lantern,
      emissive: 0xffb347,
      // Glass by day, a lit lamp after dark.
      emissiveIntensity: opts.glow ?? 0.9,
      transparent: true,
    })
  );
  glass.scale.set(0.3, 0.42, 0.3);
  glass.position.set(x, y, z);
  parent.add(glass);
  parent.add(b(0.38, 0.08, 0.38, P.deepWood, x, y + 0.25, z));
  parent.add(b(0.38, 0.06, 0.38, P.deepWood, x, y - 0.23, z));
  if (!opts.lit) return { shade: glass, light: null };
  const light = new THREE.PointLight(0xffc474, opts.intensity ?? 16, opts.range ?? 9, 1.7);
  light.position.set(x, y, z);
  parent.add(light);
  return { shade: glass, light };
}

/** Oak, cherry or willow, as a trunk and a few faceted crowns. */
function tree(
  parent: THREE.Group,
  x: number,
  z: number,
  opts: { trunk?: number; height?: number; crown?: number; colors?: number[]; droop?: boolean } = {}
): void {
  const trunkW = opts.trunk ?? 0.5;
  const h = opts.height ?? 4.4;
  const crown = opts.crown ?? 3.4;
  const colors = opts.colors ?? [0x5f8a46, P.leaf, 0x4e7a3c];
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(b(trunkW, h, trunkW, P.deepWood, 0, h / 2, 0));
  const blobs = 5;
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2;
    const r = i === 0 ? 0 : crown * 0.26;
    const size = crown * (i === 0 ? 0.56 : 0.4);
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(size, 0),
      m(colors[i % colors.length]!)
    );
    leaf.position.set(Math.cos(a) * r, h + (i === 0 ? 0.3 : 0), Math.sin(a) * r);
    leaf.rotation.set(Math.random(), Math.random(), Math.random());
    g.add(leaf);
  }
  if (opts.droop) {
    // Willow: strands hanging off the crown.
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = crown * 0.3 + Math.random() * crown * 0.2;
      const len = 1.0 + Math.random() * 1.4;
      g.add(b(0.1, len, 0.1, 0x6d9050, Math.cos(a) * r, h - len / 2 + 0.2, Math.sin(a) * r));
    }
  }
  parent.add(g);
}

function flowers(parent: THREE.Group, x: number, z: number, n = 5, spread = 0.9): void {
  const petals = [P.rose, 0xf7d9e4, 0xffd98a, P.wisteria];
  for (let i = 0; i < n; i++) {
    const fx = x + (Math.random() - 0.5) * spread * 2;
    const fz = z + (Math.random() - 0.5) * spread * 2;
    parent.add(b(0.07, 0.26, 0.07, 0x5f8a46, fx, 0.13, fz));
    parent.add(b(0.18, 0.1, 0.18, petals[i % petals.length]!, fx, 0.3, fz));
  }
}

function pottedPlant(parent: THREE.Group, x: number, y: number, z: number, scale: number): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 7), m(0xb5684a));
  pot.position.y = 0.21;
  g.add(pot);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.random();
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.2 + Math.random() * 0.12, 0),
      m([0x4f8a4a, 0x5f9a52, P.leaf][i % 3]!)
    );
    leaf.position.set(Math.cos(a) * 0.18, 0.55 + Math.random() * 0.4, Math.sin(a) * 0.18);
    leaf.rotation.set(Math.random(), Math.random(), Math.random());
    g.add(leaf);
  }
  parent.add(g);
}

/** Paper, a mug and a laptop: what is already on the furniture. */
/**
 * What somebody studying has left on the table: paper, a mug, a couple of
 * books.
 *
 * There was a laptop here — a dark base and an upright screen in near-black
 * navy. It was the only thing in the park painted that dark, so on every
 * table it read as a black rectangle standing on end, and a row of them
 * along the pond deck looked like a mistake rather than a prop.
 */
function deskClutter(parent: THREE.Group, x: number, y: number, z: number, accent: number): void {
  parent.add(b(0.52, 0.02, 0.4, P.linen, x, y + 0.01, z));
  parent.add(b(0.16, 0.2, 0.16, accent, x + 0.42, y + 0.1, z + 0.1));
  // Two books, the top one open.
  parent.add(b(0.34, 0.07, 0.26, P.rose, x - 0.3, y + 0.035, z - 0.04));
  parent.add(b(0.3, 0.06, 0.22, P.wisteria, x - 0.28, y + 0.1, z - 0.02));
  parent.add(b(0.26, 0.02, 0.19, P.linen, x - 0.28, y + 0.14, z - 0.02));
}

/* ------------------------------ build ------------------------------- */

export function buildPark(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Ground, water and the sky dome: big flat things that must not cast. */
  const flat: THREE.Object3D[] = [];

  const wood = hex(P.oak);
  const wood2 = hex(P.deepWood);
  const night = theme.light.time === 'night';
  const lanternPower = theme.light.lantern;
  /**
   * The outline colour: a thin, light line, not a black one.
   *
   * It started three times this thick and near-black, which turned the park
   * into a tangle of dark edges you could not read the shapes out of. A line
   * is there to separate one shape from the next, and at this size it does
   * that without becoming the thing you see first.
   */
  const ink = night ? 0x312b4a : 0x4a3c42;
  const INK_W = 0.016;

  const add = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ): void => colliderAt(colliders, cx, cy, cz, w, h, d);

  /**
   * Every lantern is emissive geometry, which costs nothing and is what you
   * actually see glowing. Only a few of them are real point lights.
   *
   * A forward renderer compiles the light count into every shader, so the
   * twenty-nine lanterns in this park as twenty-nine lights would be slower
   * than the whole rest of the room put together, and would blow past the
   * uniform limit on the phones this has to run on. `hero` marks the handful
   * that actually cast light — at most one or two per zone — and by day,
   * when the preset says the lamps are off, none of them do.
   */
  let realLights = 0;
  const MAX_LIGHTS = 10;
  const addLantern = (
    x: number,
    y: number,
    z: number,
    opts: { post?: number; intensity?: number; range?: number; hero?: boolean } = {}
  ): void => {
    const lit = lanternPower > 0.01 && Boolean(opts.hero) && realLights < MAX_LIGHTS;
    // A lamp on a post is something you walk around.
    if (opts.post) colliderAt(colliders, x, opts.post / 2, z, 0.32, opts.post, 0.32);
    const l = lantern(group, x, y, z, {
      ...opts,
      lit,
      glow: 0.12 + lanternPower * 1.05,
      intensity: (opts.intensity ?? 16) * (0.6 + lanternPower),
    });
    lampShades.push(l.shade);
    if (l.light) {
      realLights += 1;
      lights.push(l.light);
    }
  };

  /* ---- sky ---- */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(62, 18, 12),
    new THREE.MeshBasicMaterial({ map: skyTexture(theme), side: THREE.BackSide, fog: false })
  );
  group.add(sky);
  flat.push(sky);

  /* ---- ground ---- */
  const grassTex = grassTexture();
  grassTex.repeat.set(18, 15);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 34),
    surface({ map: grassTex, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  flat.push(ground);

  const basePathTex = pathTexture();

  /** A paved surface, with its slabs the same size whatever the rectangle. */
  const pathMaterial = (w: number, d: number): THREE.Material => {
    const t = basePathTex.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    // One repeat per 2 units, which is one slab per unit.
    t.repeat.set(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(d / 2)));
    return matte({
      map: t,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  };

  /** A flat rectangle lying just above the grass. */
  const paving = (
    x: number,
    z: number,
    w: number,
    d: number,
    y = 0.02,
    mat?: THREE.Material
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat ?? pathMaterial(w, d));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    flat.push(mesh);
    return mesh;
  };

  /* ---- circulation: 2-unit paths on the cross, routed around the oak ---- */
  // The arms stop at the oak's path ring rather than crossing the trunk.
  paving(0, -8.6, 2, 8.8); // north arm
  paving(0, 8.6, 2, 8.8); // south arm, out through the gate
  paving(-9.8, 0, 11.4, 2); // west arm
  paving(9.8, 0, 11.4, 2); // east arm

  // The ring itself: paved disc, grass inside it, trunk in the middle.
  const ring = new THREE.Mesh(new THREE.CircleGeometry(4.1, 28), pathMaterial(8.2, 8.2));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  ring.receiveShadow = true;
  group.add(ring);
  flat.push(ring);

  const innerGrassTex = grassTexture();
  innerGrassTex.repeat.set(3, 3);
  const innerGrass = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 20),
    matte({
      map: innerGrassTex,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );
  innerGrass.rotation.x = -Math.PI / 2;
  innerGrass.position.y = 0.035;
  innerGrass.receiveShadow = true;
  group.add(innerGrass);
  flat.push(innerGrass);

  // Branch paths into each zone.
  paving(Z.pergola.x, -3.0, 2, 2.2);
  paving(Z.pond.x, -2.6, 2, 2.4);
  paving(Z.cafe.x, 3.0, 2, 2.2);
  paving(Z.meadow.x, 3.0, 2, 2.2);

  /* ---- perimeter fence, open at the south gate ---- */
  const fencePost = (x: number, z: number): void => {
    group.add(b(0.16, 1.15, 0.16, wood2, x, 0.58, z));
  };
  const fenceRun = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    skip?: (t: number) => boolean
  ): void => {
    const steps = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (skip?.(t)) continue;
      fencePost(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
    }
    const horizontal = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (const y of [0.45, 0.92]) {
      if (horizontal) {
        const w = Math.abs(x1 - x0);
        group.add(b(w, 0.1, 0.08, wood, (x0 + x1) / 2, y, z0));
      } else {
        const d = Math.abs(z1 - z0);
        group.add(b(0.08, 0.1, d, wood, x0, y, (z0 + z1) / 2));
      }
    }
  };
  fenceRun(-16, -13, 16, -13);
  fenceRun(-16, -13, -16, 13);
  fenceRun(16, -13, 16, 13);
  // South side: two runs with the gate between them.
  fenceRun(-16, 13, -2, 13);
  fenceRun(2, 13, 16, 13);
  // Gate posts, a little taller.
  for (const gx of [-2, 2]) group.add(b(0.24, 1.6, 0.24, wood2, gx, 0.8, 13));

  /**
   * The boundary is an invisible wall rather than the fence's own blocks: the
   * fence is a line of thin posts with gaps you could walk between, and the
   * site plan asks for a perimeter collider beyond it.
   */
  add(0, 1.2, -13.6, 34, 2.4, 1.2);
  add(-16.6, 1.2, 0, 1.2, 2.4, 28);
  add(16.6, 1.2, 0, 1.2, 2.4, 28);
  add(-9.2, 1.2, 13.6, 15.6, 2.4, 1.2);
  add(9.2, 1.2, 13.6, 15.6, 2.4, 1.2);

  /* ---- perimeter planting ---- */
  const edgeTrees: [number, number][] = [
    [-14.6, -11.4], [-11.2, -11.6], [-6.6, -11.5], [-2.4, -11.6],
    [2.6, -11.6], [6.4, -11.5], [14.6, -11.3],
    [-14.8, -7.6], [-14.9, -3.2], [-14.8, 3.4], [-14.7, 7.8], [-14.6, 11.4],
    [14.9, -2.6], [14.8, 2.8], [14.7, 7.6], [14.6, 11.4],
    [-11.4, 11.6], [-6.8, 11.5], [6.8, 11.5], [11.4, 11.6],
  ];
  edgeTrees.forEach(([tx, tz], i) => {
    const cherry = i % 4 === 1;
    tree(group, tx, tz, {
      trunk: 0.5 + (i % 3) * 0.08,
      height: 3.8 + (i % 4) * 0.4,
      crown: 3.0 + (i % 3) * 0.5,
      colors: cherry ? [P.rose, 0xf3c6d4, P.rose] : [0x5f8a46, P.leaf, 0x4e7a3c],
    });
    add(tx, 1.4, tz, 0.9, 2.8, 0.9);
  });

  /* ================= E — the central oak, the landmark ================= */
  {
    const h = 5.2;
    group.add(b(1.3, h, 1.3, P.deepWood, 0, h / 2, 0));
    // Roots flaring out of the grass disc.
    for (const [rx, rz] of [[0.75, 0.2], [-0.75, -0.2], [0.2, -0.75], [-0.2, 0.75]] as const) {
      group.add(b(0.5, 0.3, 0.5, P.deepWood, rx, 0.14, rz));
    }
    add(0, 1.6, 0, 1.5, 3.2, 1.5);

    // Canopy: wide, and high enough to clear a standing avatar everywhere.
    const crowns: [number, number, number, number][] = [
      [0, 5.9, 0, 2.5], [1.7, 5.3, 0.9, 1.7], [-1.6, 5.4, 1.1, 1.7],
      [0.9, 5.5, -1.8, 1.7], [-1.1, 5.2, -1.6, 1.6], [0, 6.6, 0.2, 1.7],
    ];
    const leafColors = [0x5f8a46, P.leaf, 0x4e7a3c];
    crowns.forEach(([cx, cy, cz, r], i) => {
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0),
        m(leafColors[i % leafColors.length]!)
      );
      leaf.position.set(cx, cy, cz);
      leaf.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      group.add(leaf);
    });

    // Four bench segments facing away from the tree, on the paved ring.
    for (const seat of LAYOUT.seats.filter((s) => s.id.startsWith('E'))) {
      const g = new THREE.Group();
      g.position.set(seat.x, 0, seat.z);
      g.rotation.y = seat.ry;
      g.add(b(1.5, 0.14, 0.92, wood, 0, 0.55, 0));
      g.add(b(1.5, 0.5, 0.14, wood, 0, 0.84, -0.39));
      g.add(b(0.16, 0.55, 0.8, wood2, -0.62, 0.28, 0));
      g.add(b(0.16, 0.55, 0.8, wood2, 0.62, 0.28, 0));
      group.add(g);
      // The bench is turned to face outward, so its collider turns with it.
      const along = Math.abs(Math.cos(seat.ry)) > 0.5;
      add(seat.x, 0.4, seat.z, along ? 1.6 : 1.0, 0.9, along ? 1.0 : 1.6);
      // A small tray on the arm, for a mug and a book.
      const tx = seat.x - Math.sin(seat.ry) * 0.0 + Math.cos(seat.ry) * 0.62;
      const tz = seat.z + Math.sin(seat.ry) * 0.62;
      group.add(b(0.5, 0.06, 0.5, wood, tx, 0.75, tz));
      group.add(b(0.14, 0.18, 0.14, theme.accent, tx, 0.87, tz));
    }

    // Lanterns and fairy lights hanging in the branches.
    for (const [i, [lx, lz]] of (
      [[1.9, 1.6], [-1.9, 1.5], [1.7, -1.8], [-1.8, -1.7]] as const
    ).entries()) {
      addLantern(lx, 3.3, lz, { intensity: 15, range: 9, hero: i % 2 === 0 });
      group.add(b(0.05, 0.9, 0.05, wood2, lx, 3.95, lz));
    }
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 2.6 + (i % 3) * 0.35;
      const bulb = new THREE.Mesh(
        unitBox,
        surface({ color: P.lantern, emissive: 0xffbe6a, emissiveIntensity: 0.1 + lanternPower })
      );
      bulb.scale.setScalar(0.1);
      bulb.position.set(Math.cos(a) * r, 3.9 + Math.sin(i * 1.7) * 0.25, Math.sin(a) * r);
      group.add(bulb);
    }

    flowers(group, 1.2, 1.2, 4, 0.5);
    flowers(group, -1.3, -1.1, 4, 0.5);
    // Fallen leaves on the ring.
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 2.0 + Math.random() * 1.9;
      group.add(
        b(0.2, 0.02, 0.16, [0xb98a4a, 0xc9a05a, 0x8a6a3a][i % 3]!, Math.cos(a) * r, 0.05, Math.sin(a) * r)
      );
    }
  }

  /* ================ A — wisteria pergola, north-west ================== */
  {
    const { x: cx, z: cz } = Z.pergola;
    // Deck: the bible's 9 x 7 footprint, as a plank floor just off the grass.
    const deckTex = deckTexture();
    deckTex.repeat.set(5, 4);
    paving(cx, cz, 9, 7, 0.07, matte({
      map: deckTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));

    // Two communal tables, 1.2 across and 3.0 long, one per group of three.
    for (const tx of [-11.1, -7.0]) {
      group.add(b(1.2, 0.16, 3.0, wood, tx, 0.98, cz));
      group.add(b(1.1, 0.1, 2.9, wood2, tx, 0.88, cz));
      for (const lz of [cz - 1.3, cz + 1.3]) {
        for (const lx of [tx - 0.45, tx + 0.45]) {
          group.add(b(0.14, 0.9, 0.14, wood2, lx, 0.45, lz));
        }
      }
      add(tx, 0.6, cz, 1.4, 1.2, 3.2);
      // Books, mugs and a lamp down the middle of each table.
      deskClutter(group, tx, 1.06, cz - 0.9, theme.accent);
      deskClutter(group, tx, 1.06, cz + 0.9, P.rose);
      group.add(b(0.46, 0.14, 0.34, 0xc45a6a, tx, 1.13, cz));
      group.add(b(0.44, 0.12, 0.32, 0x6a7fc4, tx, 1.25, cz));
    }

    for (const seat of LAYOUT.seats.filter((s) => s.id.startsWith('A'))) {
      chair(group, seat.x, seat.z, seat.ry, wood, wood2);
      add(seat.x, 0.4, seat.z, 0.78, 0.9, 0.78);
    }

    // Four posts and the beams across them, with wisteria hanging off.
    const px = [cx - 4.2, cx + 4.2];
    const pz = [cz - 3.2, cz + 3.2];
    for (const x of px) {
      for (const z of pz) {
        group.add(b(0.22, 4.2, 0.22, wood2, x, 2.1, z));
        add(x, 1.4, z, 0.5, 2.8, 0.5);
      }
    }
    for (const x of px) group.add(b(0.2, 0.28, 6.8, wood, x, 4.25, cz));
    for (let i = 0; i <= 6; i++) {
      const z = pz[0]! + (i / 6) * 6.4;
      group.add(b(8.6, 0.2, 0.18, wood, cx, 4.4, z));
      // Wisteria strands, 0.35-0.65 long in the bible, scaled with the room.
      for (let k = 0; k < 5; k++) {
        const sx = cx - 3.6 + k * 1.8 + (i % 2) * 0.4;
        const len = 0.5 + Math.random() * 0.5;
        group.add(b(0.16, len, 0.16, P.wisteria, sx, 4.3 - len / 2, z));
        group.add(b(0.2, 0.18, 0.2, shade(hex(P.wisteria), -0.08), sx, 4.3 - len - 0.08, z));
      }
    }
    // Lamps hanging from the beams.
    for (const [i, [lx, lz]] of (
      [[cx - 2.6, cz - 1.9], [cx + 2.6, cz - 1.9], [cx - 2.6, cz + 1.9], [cx + 2.6, cz + 1.9]] as const
    ).entries()) {
      addLantern(lx, 3.2, lz, { intensity: 17, range: 9, hero: i % 2 === 0 });
      group.add(b(0.05, 0.9, 0.05, wood2, lx, 3.85, lz));
    }

    // Bookshelf on the north boundary, noticeboard beside it.
    group.add(b(3.6, 2.2, 0.5, wood2, cx - 1.6, 1.1, cz - 3.3));
    for (let i = 0; i < 3; i++) {
      group.add(b(3.4, 0.08, 0.44, wood, cx - 1.6, 0.6 + i * 0.6, cz - 3.3));
      for (let k = 0; k < 11; k++) {
        const bx = cx - 3.2 + k * 0.3;
        const col = [0xc45a6a, 0x6a7fc4, 0xd9a24a, 0x6f9a5a, 0xb07fc4][k % 5]!;
        group.add(b(0.2, 0.4 + (k % 3) * 0.06, 0.3, col, bx, 0.86 + i * 0.6, cz - 3.3));
      }
    }
    add(cx - 1.6, 1.1, cz - 3.3, 3.8, 2.2, 0.7);

    group.add(b(2.0, 1.4, 0.16, wood, cx + 2.6, 1.6, cz - 3.3));
    group.add(b(1.8, 1.2, 0.08, 0x8a6a4a, cx + 2.6, 1.6, cz - 3.22));
    for (let i = 0; i < 6; i++) {
      group.add(
        b(0.34, 0.34, 0.03, [0xf7ecd2, P.rose, 0xd9e8c4][i % 3]!,
          cx + 1.9 + (i % 3) * 0.7, 1.95 - Math.floor(i / 3) * 0.6, cz - 3.16)
      );
    }
    add(cx + 2.6, 1.0, cz - 3.3, 2.1, 2.0, 0.4);

    pottedPlant(group, cx - 4.0, 0.07, cz + 2.9, 1.0);
    pottedPlant(group, cx + 4.0, 0.07, cz + 2.9, 0.9);
    flowers(group, cx - 4.6, cz, 6, 1.1);
    flowers(group, cx + 4.6, cz + 1.2, 5, 1.0);
  }

  /* =================== B — lily pond, north-east ====================== */
  {
    const { x: cx } = Z.pond;
    const pondZ = -8.4;
    const deckZ = -5.0;

    /**
     * The water sits a little ABOVE the lawn, inside a stone kerb.
     *
     * It was built sunk 0.14 below the ground, the way a real pond is — and
     * the ground is one unbroken plane, so the grass simply drew over the
     * top of it and the pond was invisible. Short of cutting a hole in the
     * terrain, a raised basin is the honest fix, and it is what voxel ponds
     * usually are anyway.
     */
    const rimX = 4.3;
    const rimZ = 2.25;
    // A continuous kerb, so the water has something to be held in.
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const rx = cx + Math.cos(a) * rimX;
      const rz = pondZ + Math.sin(a) * rimZ;
      if (rz > -6.3) continue; // the deck closes the south edge
      const w = 0.5 + ((i * 7) % 5) * 0.07;
      const h = 0.3 + ((i * 3) % 4) * 0.06;
      group.add(b(w, h, w, [0x8a8a7a, 0x9a9a86, 0x76766a][i % 3]!, rx, h / 2, rz));
    }
    // Bigger boulders dropped on the kerb, so it is not a tidy ring of teeth.
    for (const [ox, oz] of [[-4.0, -1.4], [-2.2, -2.3], [1.6, -2.4], [3.8, -1.0]] as const) {
      const sz = 0.7 + Math.random() * 0.3;
      group.add(b(sz, sz * 0.8, sz * 0.9, 0x82826f, cx + ox, sz * 0.35, pondZ + oz));
    }

    // The bed under the water, dark enough to read as depth.
    group.add(b(8.3, 0.3, 4.4, 0x3d4f4b, cx, 0.04, pondZ));
    const waterTex = waterTexture();
    waterTex.repeat.set(4, 2);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(8.2, 4.3),
      surface({
        map: waterTex,
        roughness: 0.28,
        metalness: 0.08,
        transparent: true,
        opacity: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, 0.2, pondZ);
    water.receiveShadow = true;
    group.add(water);
    flat.push(water);
    // Nobody walks into the pond.
    add(cx, 0.6, pondZ, 8.4, 1.2, 4.5);

    // Lily pads and blossoms.
    const pads: [number, number][] = [
      [-2.9, -0.5], [-1.4, 0.9], [-0.2, -1.1], [0.6, 0.4],
      [1.8, -0.8], [2.6, 0.7], [3.2, -0.3], [-2.2, 1.3],
    ];
    pads.forEach(([ox, oz], i) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 7), m(0x6f9a5a));
      pad.position.set(cx + ox, 0.23, pondZ + oz);
      group.add(pad);
      if (i % 3 === 0) {
        group.add(b(0.18, 0.12, 0.18, P.rose, cx + ox, 0.31, pondZ + oz));
      }
    });
    // Cattails along the bank.
    for (let i = 0; i < 22; i++) {
      const rx = cx - 3.9 + Math.random() * 7.8;
      const rz = pondZ + (Math.random() > 0.5 ? -1 : 1) * (2.4 + Math.random() * 0.7);
      if (rz > -6.4) continue;
      const h = 0.9 + Math.random() * 0.6;
      group.add(b(0.08, h, 0.08, 0x6f8a4a, rx, h / 2, rz));
      if (i % 3 === 0) group.add(b(0.14, 0.3, 0.14, 0x8a6a3a, rx, h + 0.1, rz));
      group.add(b(0.06, h * 0.7, 0.06, 0x7f9a56, rx + 0.16, h * 0.35, rz + 0.1));
    }

    // The willow at the north-east corner of the pond.
    tree(group, cx + 3.4, pondZ - 1.6, {
      trunk: 0.6, height: 4.6, crown: 4.0, droop: true,
      colors: [0x6d9050, 0x8aa863, 0x5c7f44],
    });
    add(cx + 3.4, 1.4, pondZ - 1.6, 1.0, 2.8, 1.0);

    // The deck: planks over the south edge of the water.
    const deckTex = deckTexture();
    deckTex.repeat.set(5, 2);
    paving(cx, deckZ, 8.6, 2.65, 0.1, matte({
      map: deckTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    group.add(b(8.6, 0.12, 2.65, wood2, cx, 0.04, deckZ));

    // Guardrail on the water edge only, so the approach from the south is open.
    for (let i = 0; i <= 8; i++) {
      group.add(b(0.12, 1.0, 0.12, wood2, cx - 4.3 + i * 1.075, 0.5, deckZ - 1.32));
    }
    for (const y of [0.45, 0.95]) {
      group.add(b(8.6, 0.09, 0.09, wood, cx, y, deckZ - 1.32));
    }
    add(cx, 0.5, deckZ - 1.32, 8.6, 1.0, 0.3);

    // Four individual desks, chairs facing north toward the water.
    for (const seat of LAYOUT.seats.filter((s) => s.id.startsWith('B'))) {
      const dz = seat.z - 0.82;
      group.add(b(1.3, 0.14, 0.78, wood, seat.x, 0.98, dz));
      for (const lx of [seat.x - 0.52, seat.x + 0.52]) {
        for (const lz of [dz - 0.28, dz + 0.28]) {
          group.add(b(0.1, 0.9, 0.1, wood2, lx, 0.45, lz));
        }
      }
      add(seat.x, 0.6, dz, 1.4, 1.2, 0.9);
      deskClutter(group, seat.x, 1.05, dz, theme.accent);
      // A desk lamp per desk, which is what lights this zone at night.
      group.add(b(0.08, 0.42, 0.08, wood2, seat.x + 0.5, 1.26, dz - 0.2));
      addLantern(seat.x + 0.5, 1.6, dz - 0.2, {
        intensity: 11,
        range: 6.5,
        hero: seat.id === 'B01' || seat.id === 'B03',
      });
      chair(group, seat.x, seat.z, seat.ry, wood, wood2);
      add(seat.x, 0.4, seat.z, 0.78, 0.9, 0.78);
    }

    flowers(group, cx - 4.4, deckZ + 1.6, 5, 0.9);
    flowers(group, cx + 4.4, deckZ + 1.6, 5, 0.9);
  }

  /* ==================== C — acorn cafe, south-west ==================== */
  {
    const { x: cx, z: cz } = Z.cafe;
    paving(cx, cz, 9, 7, 0.03);

    /**
     * The kiosk: a back wall, a roof, and a counter in front of it, with a
     * gap between them that Mocha stands in.
     *
     * It was one solid 2.35-deep block with the counter sunk into its front
     * face, which left the barista standing inside the woodwork — visible
     * from some angles and not from others. The shell is hollow now.
     */
    const kioskZ = 4.6;
    // Back wall and sides.
    group.add(b(8, 2.4, 0.3, wood2, cx, 1.2, kioskZ - 0.5));
    for (const sx of [cx - 3.85, cx + 3.85]) {
      group.add(b(0.3, 2.4, 2.4, wood2, sx, 1.2, kioskZ + 0.7));
    }
    // Shelves on the back wall: cups, jars and a row of beans.
    for (let i = 0; i < 2; i++) {
      group.add(b(7.2, 0.1, 0.34, wood, cx, 1.3 + i * 0.55, kioskZ - 0.3));
      for (let k = 0; k < 12; k++) {
        const jx = cx - 3.3 + k * 0.6;
        group.add(
          b(0.22, 0.3, 0.22, [P.linen, 0xd9a24a, P.rose, 0x8a6a4a][k % 4]!,
            jx, 1.5 + i * 0.55, kioskZ - 0.3)
        );
      }
    }
    // Roof over the whole thing.
    group.add(b(8.4, 0.28, 2.9, wood, cx, 2.52, kioskZ + 0.6));
    group.add(b(8.6, 0.16, 0.3, P.deepWood, cx, 2.72, kioskZ + 2.0));

    // Counter, facing south, with a gap behind it to stand in.
    const counterZ = kioskZ + 1.9;
    group.add(b(7.4, 1.15, 0.6, wood, cx, 0.58, counterZ));
    group.add(b(7.6, 0.12, 0.8, shade(wood, 0.12), cx, 1.2, counterZ));
    for (let i = 0; i < 9; i++) {
      group.add(b(0.1, 1.0, 0.08, P.deepWood, cx - 3.6 + i * 0.9, 0.5, counterZ - 0.3));
    }
    // One collider over the lot: players stay out front, which is where the
    // chairs are. The barista is not a player and ignores it.
    add(cx, 1.2, kioskZ + 0.7, 8.4, 2.4, 3.6);

    // A duckboard behind the counter, so the barista can see over it and so
    // can you. Deliberately under half a unit: anything taller counts as a
    // solid in the test that checks nobody is standing inside the scenery.
    group.add(b(3.2, 0.46, 1.2, wood2, cx, 0.23, 5.8));

    // Striped canopy, reaching past the counter.
    for (let i = 0; i < 10; i++) {
      const w = 0.86;
      group.add(
        b(w, 0.12, 2.0, i % 2 ? P.rose : P.linen, cx - 3.87 + i * w, 2.78, counterZ + 0.5)
      );
      // A scalloped edge, which is what reads as an awning from a distance.
      group.add(b(w * 0.9, 0.26, 0.12, i % 2 ? P.rose : P.linen, cx - 3.87 + i * w, 2.66, counterZ + 1.46));
    }
    for (const sx of [cx - 3.9, cx + 3.9]) {
      group.add(b(0.14, 1.5, 0.14, wood2, sx, 1.95, counterZ + 1.4));
    }

    // Machine, cups, pastries and a menu on the counter.
    group.add(b(0.7, 0.6, 0.5, 0xb2b7bd, cx - 2.4, 1.56, counterZ - 0.05));
    group.add(b(0.24, 0.18, 0.12, 0x8a8f95, cx - 2.4, 1.38, counterZ + 0.22));
    group.add(b(0.5, 0.1, 0.4, 0x8a8f95, cx - 2.4, 1.3, counterZ - 0.3));
    for (let i = 0; i < 6; i++) {
      group.add(b(0.16, 0.18, 0.16, P.linen, cx - 1.2 + i * 0.3, 1.35, counterZ - 0.1));
    }
    group.add(b(1.0, 0.1, 0.5, 0xd9a24a, cx + 1.4, 1.31, counterZ - 0.05));
    for (let i = 0; i < 4; i++) {
      group.add(b(0.2, 0.14, 0.2, 0xe0b878, cx + 1.0 + i * 0.26, 1.42, counterZ - 0.05));
    }
    group.add(b(1.4, 0.9, 0.06, 0x3f3a33, cx + 3.0, 1.9, counterZ - 0.3));
    for (let i = 0; i < 4; i++) {
      group.add(b(1.0, 0.06, 0.03, P.linen, cx + 3.0, 2.2 - i * 0.18, counterZ - 0.34));
    }

    // Two round tables with four chairs.
    for (const tx of [-11.2, -6.8]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.14, 10), m(P.oak));
      top.position.set(tx, 0.95, 8.1);
      group.add(top);
      group.add(b(0.22, 0.9, 0.22, wood2, tx, 0.47, 8.1));
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 8), m(P.deepWood));
      foot.position.set(tx, 0.08, 8.1);
      group.add(foot);
      add(tx, 0.6, 8.1, 1.7, 1.2, 1.7);
      group.add(b(0.16, 0.2, 0.16, P.rose, tx - 0.2, 1.12, 8.1));
      group.add(b(0.3, 0.08, 0.24, P.linen, tx + 0.25, 1.06, 8.2));
    }
    for (const seat of LAYOUT.seats.filter((s) => s.id.startsWith('C'))) {
      chair(group, seat.x, seat.z, seat.ry, wood, wood2);
      add(seat.x, 0.4, seat.z, 0.78, 0.9, 0.78);
    }

    // Planters along the south edge, with a wide gap between them.
    // Beside the tables they stood exactly where you walk in to sit down, and
    // run end to end they sealed the courtyard in: the way out of this zone
    // is south between them, because the kiosk closes the whole north side.
    for (const plx of [cx - 3.6, cx + 3.6]) {
      group.add(b(1.8, 0.5, 0.8, wood2, plx, 0.25, 10.6));
      flowers(group, plx, 10.6, 5, 0.8);
      add(plx, 0.3, 10.6, 1.9, 0.6, 0.9);
    }
    addLantern(cx - 3.4, 2.3, kioskZ + 2.2, { intensity: 16, range: 9, hero: true });
    addLantern(cx + 3.4, 2.3, kioskZ + 2.2, { intensity: 14, range: 8 });
    addLantern(cx - 4.6, 1.9, 10.2, { post: 1.85, intensity: 12, range: 8 });
  }

  /* ================== D — picnic meadow, south-east =================== */
  {
    const { x: cx, z: cz } = Z.meadow;
    // Grass, not paving: the meadow is the one zone with no hard floor.
    const blankets: [number, number, number][] = [
      [7.0, 5.7, 0xe3909f],
      [11.0, 5.7, 0xd9a24a],
      [9.0, 9.1, 0xa89ac4],
    ];
    for (const [bx, bz, colour] of blankets) {
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 2.0),
        matte({
          color: colour,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      cloth.rotation.x = -Math.PI / 2;
      cloth.position.set(bx, 0.04, bz);
      cloth.receiveShadow = true;
      group.add(cloth);
      flat.push(cloth);
      // Checks, so it reads as a picnic blanket and not a coloured rectangle.
      for (let i = 0; i < 4; i++) {
        group.add(b(2.8, 0.01, 0.12, P.linen, bx, 0.055, bz - 0.75 + i * 0.5));
      }
      for (let i = 0; i < 5; i++) {
        group.add(b(0.12, 0.01, 2.0, P.linen, bx - 1.1 + i * 0.55, 0.055, bz));
      }
    }

    for (const seat of LAYOUT.seats.filter((s) => s.id.startsWith('D'))) {
      // Cushion, and the tray it faces.
      group.add(b(0.76, 0.18, 0.76, P.linen, seat.x, 0.13, seat.z));
      group.add(b(0.68, 0.06, 0.68, shade(hex(P.linen), -0.1), seat.x, 0.23, seat.z));
      const tz = seat.z - 0.78;
      group.add(b(0.82, 0.08, 0.5, wood, seat.x, 0.32, tz));
      for (const lx of [seat.x - 0.3, seat.x + 0.3]) {
        group.add(b(0.07, 0.28, 0.07, wood2, lx, 0.16, tz));
      }
      group.add(b(0.14, 0.17, 0.14, theme.accent, seat.x - 0.2, 0.44, tz));
      group.add(b(0.34, 0.06, 0.26, P.linen, seat.x + 0.2, 0.39, tz));
      // Low enough to walk over, so no collider on the tray.
    }

    // Baskets, a thermos and books between the blankets.
    group.add(b(0.6, 0.42, 0.44, 0xc9a05a, 8.9, 0.21, 6.6));
    group.add(b(0.64, 0.08, 0.48, 0xb98a4a, 8.9, 0.45, 6.6));
    group.add(b(0.24, 0.6, 0.24, 0x7f6fa8, 9.6, 0.3, 6.5));
    group.add(b(0.46, 0.1, 0.34, 0xc45a6a, 10.0, 0.1, 7.2));
    group.add(b(0.44, 0.08, 0.32, 0x6a7fc4, 10.0, 0.19, 7.2));

    // Flower patches around the edge, and a couple of small trees.
    for (const [fx, fz] of [[5.2, 4.2], [12.6, 4.4], [5.0, 10.2], [12.8, 10.0], [9.0, 3.9]] as const) {
      flowers(group, fx, fz, 7, 1.2);
    }
    tree(group, 13.0, 6.8, { trunk: 0.44, height: 3.4, crown: 2.6, colors: [P.rose, 0xf3c6d4, P.rose] });
    add(13.0, 1.4, 6.8, 0.8, 2.8, 0.8);
    addLantern(cx - 4.4, 1.9, cz - 3.2, { post: 1.85, intensity: 15, range: 9, hero: true });
    addLantern(cx + 0.2, 1.9, cz + 3.4, { post: 1.85, intensity: 12, range: 8 });
  }

  /* ---- ground detail: tufts, kerb stones, petals, toadstools ---- */
  {
    // Fixed seed, not Math.random: the park should look the same every time
    // somebody opens it, and the geometry test should see what players see.
    let seed = 20261202;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Where detail is allowed: on the lawn, not on the paving, not in the
    // water, and not inside a zone where it would clash with the furniture.
    const keepOut: [number, number, number, number][] = [
      [Z.pergola.x, Z.pergola.z, 10, 8.6],
      [Z.cafe.x, Z.cafe.z, 10, 8.6],
      [Z.pond.x, -7.6, 10.2, 7.6],
      [Z.meadow.x, Z.meadow.z, 9.4, 7.4],
      [Z.pergola.x, -3.0, 3, 3.2],
      [Z.pond.x, -2.6, 3, 3.4],
      [Z.cafe.x, 3.0, 3, 3.2],
      [Z.meadow.x, 3.0, 3, 3.2],
    ];
    const onLawn = (x: number, z: number): boolean => {
      if (Math.abs(x) > 14.1 || Math.abs(z) > 12.1) return false;
      if (Math.hypot(x, z) < 4.7) return false; // the oak's paved ring
      if (Math.abs(x) < 1.5 && Math.abs(z) < 13) return false; // north/south arms
      if (Math.abs(z) < 1.5 && Math.abs(x) < 13) return false; // east/west arms
      for (const [rx, rz, rw, rd] of keepOut) {
        if (Math.abs(x - rx) < rw / 2 && Math.abs(z - rz) < rd / 2) return false;
      }
      return true;
    };

    // Grass in clumps of three blades, leaning different ways, in two greens
    // so the lawn has some weather in it.
    const blades: Piece[][] = [[], []];
    for (let gx = -14; gx <= 14; gx += 1.5) {
      for (let gz = -12; gz <= 12; gz += 1.5) {
        const x = gx + (rnd() - 0.5) * 1.2;
        const z = gz + (rnd() - 0.5) * 1.2;
        if (!onLawn(x, z)) continue;
        if (rnd() < 0.22) continue;
        const bucket = blades[rnd() < 0.5 ? 0 : 1]!;
        for (let k = 0; k < 3; k++) {
          // Fewer, bigger blades. At a third of the screen's resolution a
          // 7cm blade is a sub-pixel speck, and a lawn covered in specks is
          // noise; a clump you can actually make out reads as grass.
          const h = 0.26 + rnd() * 0.18;
          bucket.push({
            w: 0.13,
            h,
            d: 0.13,
            x: x + (rnd() - 0.5) * 0.3,
            y: h / 2,
            z: z + (rnd() - 0.5) * 0.3,
            ry: rnd() * Math.PI,
            rz: (rnd() - 0.5) * 0.5,
          });
        }
      }
    }
    // No outlines on the grass: a few hundred outlined blades is a field of
    // dark speckle, which is most of what made the lawn hard to read.
    scatter(group, P.leaf, blades[0]!);
    scatter(group, 0x6f9550, blades[1]!);

    // A kerb of stones down both sides of every path arm. The paths were
    // rectangles of texture before; an edge is what makes them read as a
    // route across a lawn rather than a lighter patch of it.
    const stones: Piece[] = [];
    const kerb = (x: number, z: number): void => {
      if (Math.abs(x) > 14.3 || Math.abs(z) > 12.4) return;
      stones.push({
        w: 0.42 + rnd() * 0.14,
        h: 0.15,
        d: 0.34 + rnd() * 0.12,
        x,
        y: 0.07,
        z,
        ry: (rnd() - 0.5) * 0.6,
      });
    };
    for (let t = -12.6; t <= 12.6; t += 0.62) {
      // Along the north and south arms, skipping the ring and the gateway.
      if (Math.abs(t) > 4.3 && Math.abs(t) < 12.5) {
        kerb(-1.12, t);
        kerb(1.12, t);
      }
      // And the east and west arms.
      if (Math.abs(t) > 4.3) {
        kerb(t, -1.12);
        kerb(t, 1.12);
      }
    }
    // A ring of stones round the oak's paved disc, with gaps where the paths
    // run into it.
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const x = Math.cos(a) * 4.22;
      const z = Math.sin(a) * 4.22;
      if (Math.abs(x) < 1.2 || Math.abs(z) < 1.2) continue;
      stones.push({ w: 0.4, h: 0.15, d: 0.32, x, y: 0.07, z, ry: a });
    }
    // The kerb keeps a faint line, because its whole job is to draw the
    // edge of the path.
    scatter(group, 0xcbb79a, stones, { ink, inkWidth: 0.01 });

    // Blossom on the grass by day, under the cherries especially. At night
    // the fireflies do this job instead.
    if (!night) {
      const petals: Piece[] = [];
      for (let i = 0; i < 70; i++) {
        const x = (rnd() - 0.5) * 28;
        const z = (rnd() - 0.5) * 24;
        if (!onLawn(x, z)) continue;
        petals.push({
          w: 0.2,
          h: 0.04,
          d: 0.14,
          x,
          y: 0.03,
          z,
          ry: rnd() * Math.PI,
        });
      }
      scatter(group, 0xf6d2dc, petals);
    }

    // Toadstools and pebbles at the foot of the perimeter trees, which is
    // where you look when you walk the fence line.
    const caps: Piece[] = [];
    const stems: Piece[] = [];
    const pebbles: Piece[] = [];
    for (const [tx, tz] of edgeTrees) {
      for (let k = 0; k < 3; k++) {
        const x = tx + (rnd() - 0.5) * 2.4;
        const z = tz + (rnd() - 0.5) * 2.0;
        if (!onLawn(x, z) && Math.abs(z) < 11.4 && Math.abs(x) < 13.6) continue;
        if (rnd() < 0.45) {
          pebbles.push({
            w: 0.3,
            h: 0.16,
            d: 0.26,
            x,
            y: 0.07,
            z,
            ry: rnd() * Math.PI,
          });
        } else {
          stems.push({ w: 0.1, h: 0.2, d: 0.1, x, y: 0.1, z });
          caps.push({ w: 0.3, h: 0.14, d: 0.3, x, y: 0.26, z, ry: rnd() * 0.8 });
        }
      }
    }
    scatter(group, P.linen, stems);
    scatter(group, 0xd4746e, caps, { ink, inkWidth: 0.01 });
    scatter(group, 0xa89c8e, pebbles);

    // Bunting strung between the lamp posts by the oak and over the gate.
    // It hangs at 1.8 and up, which is well over the animals' heads, and it
    // carries no collider: it is the one thing in the park you walk under.
    const cord: Piece[] = [];
    const flagsA: Piece[] = [];
    const flagsB: Piece[] = [];
    const bunting = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      y: number,
      sag: number
    ): void => {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const mid = (t0 + t1) / 2;
        // A parabola between the posts, lowest in the middle.
        const dip = (u: number): number => y - sag * 4 * u * (1 - u);
        const ax = x1 + (x2 - x1) * t0;
        const az = z1 + (z2 - z1) * t0;
        const bx = x1 + (x2 - x1) * t1;
        const bz = z1 + (z2 - z1) * t1;
        const len = Math.hypot(bx - ax, bz - az, dip(t1) - dip(t0));
        cord.push({
          w: 0.05,
          h: 0.05,
          d: len,
          x: (ax + bx) / 2,
          y: (dip(t0) + dip(t1)) / 2,
          z: (az + bz) / 2,
          ry: Math.atan2(bx - ax, bz - az),
          rz: Math.asin((dip(t0) - dip(t1)) / Math.max(0.001, len)),
        });
        // A flag on every other segment, hung as a turned square so it
        // reads as a triangle from across the park.
        (i % 2 ? flagsA : flagsB).push({
          w: 0.26,
          h: 0.26,
          d: 0.05,
          x: x1 + (x2 - x1) * mid,
          y: dip(mid) - 0.17,
          z: z1 + (z2 - z1) * mid,
          ry: Math.atan2(x2 - x1, z2 - z1),
          rz: Math.PI / 4,
        });
      }
    };
    // Shallow sags on purpose: the lowest point of each run has to stay
    // above the chase camera, which rides at about 1.6 behind the player.
    bunting(-3.2, -3.2, 3.2, -3.2, 1.95, 0.3);
    bunting(-3.2, 3.2, 3.2, 3.2, 1.95, 0.3);
    bunting(-2.2, 12.95, 2.2, 12.95, 1.9, 0.2);
    scatter(group, P.deepWood, cord);
    scatter(group, P.rose, flagsA, { ink, inkWidth: 0.01 });
    scatter(group, night ? P.lantern : P.wisteria, flagsB, { ink, inkWidth: 0.01 });
  }

  /* ---- lamps along the paths, so the route reads at night ---- */
  // All of them stand clear of the 2-unit paths: a lamp post in the middle of
  // the route is a lamp post you walk into.
  for (const [lx, lz] of [
    [-3.2, -3.2], [3.2, -3.2], [-3.2, 3.2], [3.2, 3.2],
    [-6.0, -1.6], [6.0, 1.6], [1.6, 6.4], [-1.6, -6.4],
    [-12.6, -2.6], [12.6, -2.6], [-12.6, 2.6], [12.6, 2.6],
  ] as const) {
    // The four by the oak light the junction; the rest are shape, not light.
    addLantern(lx, 1.95, lz, {
      post: 1.9,
      intensity: 13,
      range: 8,
      hero: Math.abs(lx) === 3.2 && Math.abs(lz) === 3.2,
    });
  }

  /* ---- the gate, and a welcome marker at the spawn ---- */
  group.add(b(4.6, 0.26, 0.3, wood, 0, 1.75, 13));
  group.add(b(0.9, 0.5, 0.06, P.linen, 0, 1.4, 12.9));

  /* ---- seats ---- */
  const seats = placeSeats(group, colliders, LAYOUT, theme.accent);

  /* ---- petals by day, fireflies at night ---- */
  const motes = night
    ? makeDust(90, { x: 26, y: 2.6, z: 22 }, 0xffe08a, 0.1, 0.85)
    : makeDust(120, { x: 30, y: 4.5, z: 24 }, 0xffd9e4, 0.07, 0.4);
  group.add(motes);

  applyShadows(
    group,
    new Set<THREE.Object3D>([motes, ...flat, ...seats.map((sp) => sp.marker)])
  );

  /* ---- the dark line around everything ---- */
  // Last, so it wraps the finished park. Everything solid gets a grown,
  // inside-out copy of itself, merged into one mesh: flat colour inside a
  // dark outline is most of what makes the reference art read as drawn
  // rather than rendered. Ink, not black — black on pastel is harsh.
  // minSize 0.5: only the things with a shape worth separating. Below that
  // an outline is a smudge on a prop you were not looking at anyway.
  const edges = buildOutlines(group, { color: ink, width: INK_W, minSize: 0.5 });
  if (edges) group.add(edges);

  return { group, colliders, seats, lampShades, lights, dust: motes };
}
