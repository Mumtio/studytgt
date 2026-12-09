/**
 * The Floating Teahouse — a cedar pavilion on fixed piers over a koi pond.
 *
 * Built from `The_Floating_Teahouse_Design_Specification.pdf`, page by
 * page: page 03's zone plan, page 04's envelope, pages 05 and 06's
 * furniture, pages 07 and 08's props, page 12 and 13's motion, page 14's
 * light. Every colour is a token off page 02 — see TEAHOUSE_PALETTE in
 * shared/rooms.ts — and the handful of HEXes the spec names on an asset's
 * own line (the koi, the cherry, the pond fixtures) sit beside that asset
 * here rather than in the locked set.
 *
 * Everything in this file is drawn in the spec's own metres, centred on
 * the middle of the deck: x runs east, z runs south, y is up, and the
 * deck's top face is y = 0. Page 03 measures from the north-west corner
 * instead, so a plan coordinate (px, pz) is (px - 8, pz - 6) here. The
 * whole room is scaled by TEAHOUSE_SCALE at the bottom of buildTeahouse,
 * which is where these metres meet the game's units.
 *
 * Page 01: "The pavilion does not float or rock." Nothing in here moves
 * the deck. The water moves; the building does not.
 */
import * as THREE from 'three';
import {
  TEAHOUSE_PALETTE,
  TEAHOUSE_SCALE,
  LAYOUTS,
  type Theme,
} from '../shared/rooms';
import { matte, surface } from './mats';
import {
  applyShadows,
  b,
  canvasTex,
  colliderAt,
  hex,
  makeDust,
  mute,
  placeSeats,
  scatter,
  shade,
  type Piece,
  type RoomBuild,
} from './voxel';

const P = TEAHOUSE_PALETTE;
const LAYOUT = LAYOUTS.teahouse;

/** A token as a CSS string, for shade() and mute(). */
const hx = (n: number): string => hex(n);

/* ---------------------------- the envelope ---------------------------- */

/**
 * The deck: 10 x 8 m, half of each from its middle.
 *
 * Page 03 draws its zone plan on a 16 x 12 m footprint and says in the
 * same breath that the plan is "a conceptual zone map, not a
 * construction drawing". Built at 16 x 12 the pavilion came out as a
 * hall: eighteen seats pushed to the walls with forty square metres of
 * bare cedar in the middle of every frame, which is the opposite of the
 * brief this room was commissioned under. So the footprint is cut to
 * 10 x 8 — in three passes, each after looking at the last — the zones
 * keep their order and their adjacencies off page 03, and the aisles
 * between them stay at the 1.2 m page 03 asks for.
 * Everything else the spec fixes — eighteen seats, the furniture
 * dimensions, the counts, the palette — is unchanged.
 */
const HX = 5;
const HZ = 4;
/** Page 04 A02: 0.14 m cedar deck planks. */
const DECK = 0.14;
/** Page 04 A01: the waterline sits 0.45 m below the deck. */
const WATER_Y = -0.45;
/**
 * Page 04 A06: a 3.4 m ceiling with pitched eaves over the verandah.
 *
 * The spec gives the ridge height and the eave condition but not a pitch,
 * and 3.4 m over a 12 m span resolves to a shallow one. Rather than
 * invent a steeper roof the spec did not ask for, the roof is read
 * through its 1.0 m overhang, its exposed rafters and the deep shadow
 * under the eaves — which is what a pond pavilion actually looks like
 * from the water — and the ridge stays at the 3.4 m page 04 gives.
 */
const RIDGE = 3.4;
/**
 * The head of the wall, where the roof crosses it.
 *
 * 2.42, which is the shoji head track plus its transom. Page 04 fixes
 * the ridge at 3.4 m and says nothing about the plate, and a low eave
 * over a small deck is what makes a pavilion feel sheltered rather than
 * merely roofed.
 */
const PLATE = 2.42;
/** How far the eaves carry past the wall, and the pitch that follows. */
const EAVE_OUT = 1.0;
const SLOPE = (RIDGE - PLATE) / HZ;
const EAVE_TIP = RIDGE - (HZ + EAVE_OUT) * SLOPE;
const SLOPE_ANGLE = Math.atan(SLOPE);
/** Page 04 A08 / A07: both rails are 1.05 m. */
const RAIL = 1.05;
/** Page 04 A03: 0.9 x 1.8 m mats, 0.05 m of rush on the deck. */
const MAT = 0.05;

/* ------------------------------ textures ------------------------------ */

/**
 * Cedar, with the fine lengthwise grain page 05 asks for and nothing
 * else: "matte or satin seal, subtle end grain". The streaks are two
 * steps either side of the token, never a second colour, so a plank reads
 * as one piece of timber rather than as stripes.
 */
function cedarTexture(token: number, scale = 1): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(token);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) {
      const y = Math.random() * s;
      const w = 0.6 + Math.random() * 1.8;
      ctx.fillStyle = shade(hx(token), (Math.random() - 0.5) * 0.17);
      ctx.fillRect(0, y, s, w);
    }
    // A handful of knots and end-grain flecks, small and dull.
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = shade(hx(token), -0.2);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1);
    }
  });
  t.repeat.set(scale, scale);
  return t;
}

/**
 * Rush matting: page 04 A03's "straw weave" as a fine warp and weft, in
 * the floor token with a 4 cm woven green edge drawn on by the mat mesh
 * rather than by this texture.
 */
function tatamiTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.floor);
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      ctx.fillStyle = shade(hx(P.floor), y % 4 === 0 ? -0.055 : 0.035);
      ctx.fillRect(0, y, s, 1);
    }
    // The weft, every eight pixels, so the weave has a direction.
    for (let x = 0; x < s; x += 8) {
      ctx.fillStyle = shade(hx(P.floor), -0.03);
      ctx.fillRect(x, 0, 1, s);
    }
  });
}

/**
 * Shoji paper: page 04 A04's "translucent cream paper" behind a lattice.
 * Almost flat, with the faint cloud a laid paper has when light is behind
 * it, and no pattern — page 07 forbids text or imagery on a prop and the
 * same holds for a wall.
 */
function shojiPaperTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(P.paper);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = shade(hx(P.paper), (Math.random() - 0.5) * 0.06);
      ctx.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 1);
    }
  });
}

/**
 * The pond bed, read through the water: fine sand with pebbles and a
 * little weed. Page 01 calls the pond shallow, and the only thing that
 * actually says shallow is a bottom you can see.
 */
function pondBedTexture(): THREE.Texture {
  const sand = mute(hx(P.wood2), 0.4, -0.2);
  const t = canvasTex(64, (ctx, sz) => {
    ctx.fillStyle = sand;
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = shade(sand, (Math.random() - 0.5) * 0.18);
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = shade(mute(hx(P.leaf), 0.5, -0.1), (Math.random() - 0.5) * 0.14);
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 2 + Math.random() * 5, 1 + Math.random() * 2);
    }
  });
  t.repeat.set(9, 8);
  return t;
}

/**
 * The pond surface: a displaced, translucent sheet rather than a
 * painted one.
 *
 * The first pass drew page 12 AN01's "3-5 low amplitude overlapping
 * wave bands" as literal bands in a canvas texture and scrolled it.
 * Read from a metre above the rail that is not water, it is pale blue
 * card with white squiggles on it, and no amount of scrolling fixes a
 * surface that is geometrically flat.
 *
 * So the bands are four real directional waves summed in the vertex
 * shader, with the normal taken analytically from their derivatives.
 * That gives the surface a shading response — it catches light on the
 * crests and goes deep in the troughs — which is what reads as a thick,
 * slow, slightly gelatinous body of water rather than as a plane.
 *
 * It stays inside the spec. Page 12 asks for 3-5 bands at 0.7-2.0 s
 * cycles and "low amplitude": these are four, at 0.7-1.9 s, summing to
 * 7 cm of displacement on a pond 0.45 m deep. Page 14 asks for a
 * "restrained specular response" on water and forbids moving caustics,
 * so there is one tight highlight and no projected light at all.
 *
 * Alpha is angle-dependent, as real water is: looking straight down you
 * see the bed and the koi through it, and at a grazing angle across the
 * pond it closes up and mirrors the sky.
 */
function waterMaterial(sky: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      // Both body colours are pond, not sky. Taking the pale side from
      // P.sky gave a pond the colour of the air above it, which is what
      // made it read as white card. P.focus is the palette's dull teal.
      uDeep: { value: new THREE.Color(mute(hx(P.panel), 0.78, -0.04)) },
      uShallow: { value: new THREE.Color(mute(hx(P.focus), 0.74, 0.1)) },
      uSky: { value: new THREE.Color(sky) },
      uSun: { value: new THREE.Vector3(-0.52, 0.74, -0.42).normalize() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWPos;
      varying vec3 vNrm;
      varying float vH;
      void main() {
        vec3 pos = position;
        vec2 p = position.xy;
        float h = 0.0;
        vec2 g = vec2(0.0);
        // amplitude, wavelength, period, direction
        #define WAVE(A, L, T, DX, DZ) { \
          vec2 d = normalize(vec2(DX, DZ)); \
          float k = 6.2831853 / (L); \
          float ph = dot(p, d) * k + uTime * 6.2831853 / (T); \
          h += (A) * sin(ph); \
          g += (A) * cos(ph) * k * d; }
        WAVE(0.030, 2.60, 1.90, 0.97, 0.24)
        WAVE(0.021, 1.70, 1.30, -0.37, 0.93)
        WAVE(0.013, 1.05, 0.95, 0.75, -0.66)
        WAVE(0.008, 0.70, 0.72, -0.93, -0.36)
        pos.z += h;
        vH = h;
        vNrm = normalize(mat3(modelMatrix) * vec3(-g.x, -g.y, 1.0));
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uSun;
      varying vec3 vWPos;
      varying vec3 vNrm;
      varying float vH;
      void main() {
        vec3 N = normalize(vNrm);
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        /*
         * Two things shade the body, and neither of them is N.y.
         *
         * The waves are centimetres high, so N.y never leaves 0.98 and
         * keying the colour off it gave a pond of one flat grey. What
         * does vary is how each face is turned relative to the light,
         * and how deep the trough under it is: together they read as a
         * thick slab with the light bending through it.
         */
        float lam = smoothstep(0.54, 0.94, clamp(dot(N, uSun), 0.0, 1.0));
        float body = clamp(vH / 0.055 * 0.5 + 0.5, 0.0, 1.0);
        vec3 base = mix(uDeep, uShallow, mix(lam, body, 0.45));
        // Only a little sky. A pond at a grazing angle that mirrors the
        // whole sky reads as white card, which is where this started.
        vec3 col = mix(base, uSky, fres * 0.22);
        // One tight highlight, and nothing else. Page 14: restrained.
        vec3 H = normalize(uSun + V);
        col += uSky * pow(clamp(dot(N, H), 0.0, 1.0), 56.0) * 0.18;
        // Thick rather than glassy: it never goes clear, and it closes
        // up at a grazing angle the way standing water does.
        float a = mix(0.72, 0.97, fres);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** River stone and pond edging: page 08 P12's #8C9790, lightly mottled. */
const STONE = 0x8c9790;
function stoneTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hx(STONE);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = shade(hx(STONE), (Math.random() - 0.5) * 0.22);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
  });
  t.repeat.set(5, 5);
  return t;
}

/**
 * The far bank: a single opaque band of bank, grove and haze, painted
 * once and wrapped round the scene on a cylinder.
 *
 * Opaque on purpose. A transparent sheet leaves the opaque queue and is
 * then sorted by object origin rather than by what is in front of what,
 * so a room-centred backdrop and a half-faded wall end up in the same
 * list and whichever three picks gets drawn last — which is how the
 * lodge once painted mountains over a solid wall.
 */
function bankTexture(fog: number): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    const sky = ctx.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, hx(fog));
    sky.addColorStop(0.52, shade(hx(fog), -0.04));
    sky.addColorStop(1, shade(hx(P.leaf), -0.12));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s);
    // A soft line of distant foliage along the waterline, flattened into
    // the fog so it reads as depth rather than as a wall of trees.
    for (let i = 0; i < 230; i++) {
      const x = Math.random() * s;
      const h = 10 + Math.random() * 42;
      const y = s * 0.66 - h;
      ctx.fillStyle = shade(mute(hx(P.leaf), 0.5, 0.02), (Math.random() - 0.5) * 0.14);
      ctx.fillRect(x, y, 4 + Math.random() * 12, h + 20);
    }
    /*
     * And the water meeting it, so the horizon is a line and not a seam.
     *
     * Painted in the pond's own teal, hazed toward the fog at the far
     * edge. It used to be P.sky, which put a pale blue band between the
     * real water and the trees and broke the illusion that they were
     * one lake.
     */
    const far = ctx.createLinearGradient(0, s * 0.66, 0, s);
    far.addColorStop(0, mute(hx(P.focus), 0.42, 0.12));
    far.addColorStop(0.35, mute(hx(P.focus), 0.6, 0.08));
    far.addColorStop(1, mute(hx(P.focus), 0.74, 0.04));
    ctx.fillStyle = far;
    ctx.fillRect(0, s * 0.66, s, s * 0.34);
  });
}

/* ------------------------- envelope components ------------------------ */

/**
 * A shared-geometry box, so a pavilion made of a few thousand members is
 * still a handful of geometries. `b()` already does this; this wrapper
 * only exists to keep the call sites short.
 */
const box = (
  w: number, h: number, d: number, c: THREE.ColorRepresentation,
  x: number, y: number, z: number
): THREE.Mesh => b(w, h, d, c, x, y, z);

/** A textured box, where a token alone would read as flat card. */
function tex(
  w: number, h: number, d: number, t: THREE.Texture,
  x: number, y: number, z: number,
  opts: { color?: number } = {}
): THREE.Mesh {
  // White, always. Three multiplies the map by the material colour, so
  // handing back the token the texture was drawn in squares it and a dark
  // surface goes black. Page 02's tokens live in the canvas, not here.
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    surface({ map: t, color: opts.color ?? 0xffffff })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * Page 04 A03: a 0.9 x 1.8 m rush mat with a 4 cm woven green edge.
 *
 * `long` is which way the 1.8 m runs — page 04 asks for alternate
 * orientations, which is how a tatami floor is actually laid and the one
 * thing that stops twelve identical rectangles reading as lino.
 */
function tatamiMat(matTex: THREE.Texture, long: 'x' | 'z'): THREE.Group {
  const g = new THREE.Group();
  const w = long === 'x' ? 1.8 : 0.9;
  const d = long === 'x' ? 0.9 : 1.8;
  const face = matTex.clone();
  face.needsUpdate = true;
  // The weave runs along the mat's length, as it does on a real one.
  face.repeat.set(long === 'x' ? 2.6 : 1.3, long === 'x' ? 1.3 : 2.6);
  if (long === 'z') face.rotation = Math.PI / 2;
  g.add(tex(w - 0.08, MAT, d - 0.08, face, 0, MAT / 2, 0));
  // The 4 cm heri — a dark green woven binding on the two long edges.
  const edge = 0.04;
  if (long === 'x') {
    g.add(box(w, MAT * 0.96, edge, P.panel, 0, MAT / 2, -(d / 2) + edge / 2));
    g.add(box(w, MAT * 0.96, edge, P.panel, 0, MAT / 2, (d / 2) - edge / 2));
    g.add(box(w, MAT * 0.5, 0.012, shade(hx(P.panel), 0.1), 0, MAT * 0.78, -(d / 2) + edge));
    g.add(box(w, MAT * 0.5, 0.012, shade(hx(P.panel), 0.1), 0, MAT * 0.78, (d / 2) - edge));
  } else {
    g.add(box(edge, MAT * 0.96, d, P.panel, -(w / 2) + edge / 2, MAT / 2, 0));
    g.add(box(edge, MAT * 0.96, d, P.panel, (w / 2) - edge / 2, MAT / 2, 0));
    g.add(box(0.012, MAT * 0.5, d, shade(hx(P.panel), 0.1), -(w / 2) + edge, MAT * 0.78, 0));
    g.add(box(0.012, MAT * 0.5, d, shade(hx(P.panel), 0.1), (w / 2) - edge, MAT * 0.78, 0));
  }
  return g;
}

/**
 * Page 04 A04: a 0.9 x 2.1 m sliding screen — a wood lattice over
 * translucent cream paper, in its own track.
 *
 * The frame and the lattice are returned in `solid`; the paper is
 * returned separately in `paper` so the camera can fade it with the wall
 * it belongs to at its own authored opacity. A paper panel driven
 * straight from `shell` is forced to opacity 1, which is how a screen
 * wall ends up looking like a plank wall.
 */
function shojiScreen(): { group: THREE.Group; solid: THREE.Mesh[] } {
  const g = new THREE.Group();
  const solid: THREE.Mesh[] = [];
  const W = 0.9;
  const H = 2.1;
  const T = 0.045;
  const rail = 0.07;
  const add = (mesh: THREE.Mesh): void => { g.add(mesh); solid.push(mesh); };
  // Stiles and rails: the frame proper.
  add(box(rail, H, T, P.wood, -(W / 2) + rail / 2, H / 2, 0));
  add(box(rail, H, T, P.wood, (W / 2) - rail / 2, H / 2, 0));
  add(box(W, rail, T, P.wood, 0, H - rail / 2, 0));
  add(box(W, rail, T, P.wood, 0, rail / 2, 0));
  // The kickboard a shoji has at the bottom, so the paper never meets
  // the floor.
  add(box(W - rail * 2, 0.26, T * 0.8, shade(hx(P.wood), -0.05), 0, rail + 0.13, 0));
  // The lattice: 3 vertical bars and 6 horizontal, merged into one mesh.
  const bars: Piece[] = [];
  const inner = W - rail * 2;
  const top = H - rail;
  const bot = rail + 0.26;
  for (let i = 1; i <= 3; i++) {
    bars.push({ w: 0.022, h: top - bot, d: T * 0.62, x: -inner / 2 + (inner * i) / 4, y: (top + bot) / 2, z: 0.006 });
  }
  for (let j = 1; j <= 6; j++) {
    bars.push({ w: inner, h: 0.022, d: T * 0.62, x: 0, y: bot + ((top - bot) * j) / 7, z: 0.006 });
  }
  const lat = new THREE.Group();
  scatter(lat, P.wood, bars);
  g.add(lat);
  // The merged lattice has to join the frame in `solid`, or the wall
  // fades and leaves a grid of bars hanging in front of the room. A
  // scatter() result is a new child mesh, so it is collected by hand.
  for (const child of lat.children) solid.push(child as THREE.Mesh);
  return { group: g, solid };
}

/**
 * The paper behind a screen, as its own mesh.
 *
 * Built apart from the lattice because it goes in `glaze` and the
 * lattice goes in `shell`, and because both faces of a shoji are lit:
 * DoubleSide, so the screen still reads as paper from the pond.
 */
function shojiPaper(paperTex: THREE.Texture, w: number, h: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: paperTex,
      color: 0xffffff,
      transparent: true,
      // Page 04 calls the paper translucent, not clear. At 0.78 a lamp
      // behind a screen is a glow and a person behind one is a shape,
      // which is the whole point of the material.
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  return mesh;
}

/**
 * Page 04 A08: 1.05 m of continuous timber railing with vertical
 * pickets. One call builds a run of it along x or z.
 */
function railingRun(len: number, axis: 'x' | 'z'): THREE.Group {
  const g = new THREE.Group();
  const post = 0.09;
  const along = (v: number): [number, number] => (axis === 'x' ? [v, 0] : [0, v]);
  // Handrail and bottom rail.
  const [hw, hd] = axis === 'x' ? [len, 0.075] : [0.075, len];
  g.add(box(hw, 0.075, hd, P.wood, 0, RAIL - 0.037, 0));
  g.add(box(hw, 0.05, hd, shade(hx(P.wood), -0.06), 0, 0.14, 0));
  // Newel posts every 2 m, and the pickets between them merged into one.
  const pickets: Piece[] = [];
  const n = Math.max(2, Math.round(len / 0.14));
  for (let i = 0; i <= n; i++) {
    const v = -len / 2 + (len * i) / n;
    const [px, pz] = along(v);
    pickets.push({ w: axis === 'x' ? 0.028 : 0.04, h: RAIL - 0.21, d: axis === 'x' ? 0.04 : 0.028, x: px, y: 0.165 + (RAIL - 0.21) / 2, z: pz });
  }
  scatter(g, shade(hx(P.wood), 0.04), pickets);
  const posts = Math.max(1, Math.round(len / 2));
  for (let i = 0; i <= posts; i++) {
    const v = -len / 2 + (len * i) / posts;
    const [px, pz] = along(v);
    g.add(box(post, RAIL, post, shade(hx(P.wood), -0.07), px, RAIL / 2, pz));
    // Page 04 A08's bronze cap: metal, brushed, no chrome.
    g.add(box(post + 0.02, 0.03, post + 0.02, P.metal, px, RAIL + 0.015, pz));
  }
  return g;
}

/* ------------------------------ furniture ----------------------------- */

/**
 * Page 05 F01: a 2.1 x 0.65 x 0.9 m cedar cabinet with a washable stone
 * inset, at the north left of the room. The kettle and the matcha set
 * stand on it; they are page 07's props and are placed separately.
 */
function teaPrepCounter(cedar: THREE.Texture, stone: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 2.1, D = 0.65, H = 0.9;
  // Carcass, set back from the plinth so the counter has a toe recess.
  g.add(tex(W - 0.06, H - 0.14, D - 0.08, cedar, 0, 0.07 + (H - 0.14) / 2, 0));
  g.add(box(W - 0.2, 0.07, D - 0.18, shade(hx(P.wood), -0.18), 0, 0.035, 0));
  // Worktop with a 2 cm nosing, and the stone inset let into its left.
  g.add(tex(W, 0.05, D, cedar, 0, H - 0.025, 0));
  g.add(box(W, 0.016, D, shade(hx(P.wood2), -0.1), 0, H - 0.055, 0));
  g.add(tex(0.72, 0.022, D - 0.12, stone, -W / 2 + 0.44, H + 0.006, 0));
  g.add(box(0.76, 0.012, D - 0.08, P.metal, -W / 2 + 0.44, H - 0.004, 0));
  // Four doors with a shadow gap between them and a brushed pull each.
  for (let i = 0; i < 4; i++) {
    const x = -W / 2 + 0.28 + i * 0.51;
    g.add(tex(0.46, H - 0.24, 0.025, cedar, x, 0.1 + (H - 0.24) / 2, D / 2 - 0.02));
    g.add(box(0.46, 0.012, 0.03, shade(hx(P.wood), -0.22), x, H - 0.145, D / 2 - 0.02));
    g.add(box(0.16, 0.022, 0.022, P.metal, x, H - 0.3, D / 2 - 0.004));
  }
  return g;
}

/**
 * Page 05 F02: a 1.25 x 0.35 x 1.8 m display shelf — open shelves above,
 * closed base cabinets below, for canisters, bowls and folded linen.
 */
function displayShelf(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 1.25, D = 0.35, H = 1.8;
  const BASE = 0.78;
  // Closed base.
  g.add(tex(W, BASE - 0.06, D, cedar, 0, 0.06 + (BASE - 0.06) / 2, 0));
  g.add(box(W - 0.1, 0.06, D - 0.06, shade(hx(P.wood), -0.2), 0, 0.03, 0));
  for (const s of [-1, 1]) {
    g.add(tex(W / 2 - 0.05, BASE - 0.22, 0.022, cedar, (s * W) / 4, 0.1 + (BASE - 0.22) / 2, D / 2 - 0.015));
    g.add(box(0.1, 0.02, 0.02, P.metal, (s * W) / 4, BASE - 0.2, D / 2));
  }
  // Open shelving: sides, back and four boards.
  g.add(tex(0.04, H - BASE, D, cedar, -W / 2 + 0.02, BASE + (H - BASE) / 2, 0));
  g.add(tex(0.04, H - BASE, D, cedar, W / 2 - 0.02, BASE + (H - BASE) / 2, 0));
  // The back of the open shelving in the pale wall token, not in a
  // darkened timber: a cedar back inside an unlit niche resolves to
  // black, which reads as a hole rather than as a shelf.
  g.add(box(W, H - BASE, 0.02, shade(hx(P.wall), -0.1), 0, BASE + (H - BASE) / 2, -D / 2 + 0.01));
  for (let i = 0; i <= 3; i++) {
    const y = BASE + 0.02 + ((H - BASE - 0.06) * i) / 3;
    g.add(tex(W - 0.08, 0.03, D - 0.02, cedar, 0, y, 0.005));
  }
  g.add(tex(W, 0.045, D + 0.03, cedar, 0, H - 0.02, 0));
  return g;
}

/**
 * Page 05 F03: a 0.95 x 0.6 x 0.75 m raised desk with a 4 cm round edge,
 * facing the east glazing. Page 05 forbids duplicating the chair as a
 * separate asset, so F04 is built by this function too, a step back from
 * the desk where its own seat anchor is.
 */
function pondDesk(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 0.95, D = 0.6, H = 0.75;
  // A 4 cm rounded edge, as a chamfer rather than a bevelled box: three
  // stacked slabs read as a soft nose from any angle the camera reaches.
  g.add(tex(W, 0.028, D, cedar, 0, H - 0.014, 0));
  g.add(tex(W - 0.03, 0.016, D - 0.03, cedar, 0, H - 0.036, 0));
  g.add(box(W - 0.07, 0.014, D - 0.07, shade(hx(P.wood2), -0.12), 0, H - 0.051, 0));
  // Apron and legs.
  g.add(tex(W - 0.1, 0.07, 0.035, cedar, 0, H - 0.1, -D / 2 + 0.06));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(tex(0.05, H - 0.06, 0.05, cedar, (sx * (W - 0.12)) / 2, (H - 0.06) / 2, (sz * (D - 0.12)) / 2));
  }
  // A low stretcher, which is what stops four legs reading as four sticks.
  g.add(box(W - 0.12, 0.03, 0.03, shade(hx(P.wood), -0.08), 0, 0.14, -D / 2 + 0.06));
  g.add(box(W - 0.12, 0.03, 0.03, shade(hx(P.wood), -0.08), 0, 0.14, D / 2 - 0.06));
  return g;
}

/**
 * Page 05 F04: a 0.46 x 0.5 x 0.85 m cedar chair with a muted teal
 * cushion. Four of them, at the window desks only.
 */
function standardChair(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 0.46, D = 0.5, H = 0.85, SEAT = 0.43;
  for (const sx of [-1, 1]) {
    g.add(tex(0.042, SEAT, 0.042, cedar, (sx * (W - 0.06)) / 2, SEAT / 2, (D - 0.06) / 2));
    // Back legs run on up into the stiles of the backrest.
    g.add(tex(0.042, H, 0.042, cedar, (sx * (W - 0.06)) / 2, H / 2, -(D - 0.06) / 2));
  }
  g.add(tex(W, 0.035, D, cedar, 0, SEAT - 0.017, 0));
  // Page 05: a muted teal cushion, with the 1-2 px edge highlight and the
  // gentle compression page 05's surface note asks of every textile.
  g.add(box(W - 0.05, 0.045, D - 0.06, P.textile2, 0, SEAT + 0.023, 0.01));
  g.add(box(W - 0.09, 0.012, D - 0.1, shade(hx(P.textile2), 0.08), 0, SEAT + 0.049, 0.01));
  // Two back slats, the lower one shaped to the spine.
  g.add(tex(W - 0.07, 0.09, 0.028, cedar, 0, H - 0.07, -(D - 0.06) / 2));
  g.add(tex(W - 0.07, 0.07, 0.025, cedar, 0, H - 0.26, -(D - 0.06) / 2 + 0.012));
  g.add(box(W - 0.1, 0.022, 0.03, shade(hx(P.wood), -0.1), 0, SEAT + 0.12, -(D - 0.06) / 2));
  // Side stretchers.
  for (const sx of [-1, 1]) {
    g.add(box(0.025, 0.025, D - 0.1, shade(hx(P.wood), -0.08), (sx * (W - 0.06)) / 2, 0.16, 0));
  }
  return g;
}

/**
 * Page 05 F05: a 1.5 x 0.75 x 0.35 m low shared table. Two of them, side
 * by side in the central zone, three zabuton each.
 */
function lowSharedTable(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 1.5, D = 0.75, H = 0.35;
  g.add(tex(W, 0.04, D, cedar, 0, H - 0.02, 0));
  g.add(tex(W - 0.04, 0.022, D - 0.04, cedar, 0, H - 0.051, 0));
  g.add(box(W - 0.1, 0.012, D - 0.1, shade(hx(P.wood2), -0.14), 0, H - 0.068, 0));
  // Two plank trestles rather than four legs: a chabudai's own structure,
  // and two shadows on the mat instead of four.
  for (const sx of [-1, 1]) {
    g.add(tex(0.07, H - 0.06, D - 0.14, cedar, (sx * (W - 0.3)) / 2, (H - 0.06) / 2, 0));
    g.add(box(0.1, 0.03, D - 0.1, shade(hx(P.wood), -0.14), (sx * (W - 0.3)) / 2, 0.015, 0));
  }
  g.add(box(W - 0.44, 0.045, 0.05, shade(hx(P.wood), -0.05), 0, H - 0.14, 0));
  return g;
}

/**
 * Page 05 F06: a 0.55 x 0.55 x 0.09 m cotton zabuton with stitched
 * corners, alternating pink and teal down each table.
 */
function zabuton(teal: boolean): THREE.Group {
  const g = new THREE.Group();
  const c = teal ? P.textile2 : P.textile;
  const S = 0.55;
  g.add(box(S, 0.072, S, c, 0, 0.036, 0));
  // The compressed middle and the fuller edge a filled cushion has.
  g.add(box(S - 0.07, 0.022, S - 0.07, shade(hx(c), 0.07), 0, 0.082, 0));
  g.add(box(S - 0.02, 0.028, S - 0.02, shade(hx(c), -0.07), 0, 0.014, 0));
  // Stitched corners: four small tufts, merged.
  const tufts: Piece[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    tufts.push({ w: 0.035, h: 0.012, d: 0.035, x: (sx * (S - 0.14)) / 2, y: 0.086, z: (sz * (S - 0.14)) / 2 });
  }
  tufts.push({ w: 0.04, h: 0.012, d: 0.04, x: 0, y: 0.09, z: 0 });
  scatter(g, shade(hx(c), -0.2), tufts);
  return g;
}

/**
 * Page 06 F07: a 0.68 x 0.74 x 0.48 m low-backrest floor chair with a
 * teal padded back, for the lounge corner.
 */
function loungeChair(): THREE.Group {
  const g = new THREE.Group();
  const W = 0.68, D = 0.74, H = 0.48;
  // The seat pan: a frame of cedar with the padding dropped into it.
  g.add(box(W, 0.05, D - 0.1, P.wood2, 0, 0.025, 0.05));
  g.add(box(W - 0.05, 0.1, D - 0.16, P.textile2, 0, 0.1, 0.05));
  g.add(box(W - 0.11, 0.022, D - 0.22, shade(hx(P.textile2), 0.08), 0, 0.157, 0.05));
  // The raked back, in two pads so it has a shoulder line.
  const backZ = -(D / 2) + 0.07;
  g.add(box(W, H - 0.1, 0.07, P.wood2, 0, 0.09 + (H - 0.1) / 2, backZ - 0.035));
  g.add(box(W - 0.07, 0.19, 0.08, P.textile2, 0, 0.23, backZ + 0.02));
  g.add(box(W - 0.07, 0.17, 0.07, shade(hx(P.textile2), -0.05), 0, 0.41, backZ + 0.015));
  g.add(box(W - 0.13, 0.012, 0.085, shade(hx(P.textile2), 0.1), 0, 0.325, backZ + 0.02));
  // Two short arms, which is what makes it a chair and not a cushion.
  for (const sx of [-1, 1]) {
    g.add(box(0.06, 0.1, D - 0.24, P.wood2, (sx * (W - 0.06)) / 2, 0.19, 0.06));
  }
  return g;
}

/**
 * Page 06 F08: a 0.75 x 0.55 x 0.75 m verandah table with its chair
 * included, turned to the rail. Page 06 is explicit that nothing dangles
 * over the water, so the set sits a clear 0.4 m inside the railing.
 */
function verandahSet(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 0.75, D = 0.55, H = 0.75;
  g.add(tex(W, 0.036, D, cedar, 0, H - 0.018, 0));
  g.add(box(W - 0.06, 0.014, D - 0.06, shade(hx(P.wood2), -0.12), 0, H - 0.043, 0));
  // A single turned post and a cross foot: a café table, not a desk.
  g.add(tex(0.085, H - 0.08, 0.085, cedar, 0, (H - 0.08) / 2, 0));
  g.add(box(W - 0.2, 0.04, 0.07, shade(hx(P.wood), -0.1), 0, 0.02, 0));
  g.add(box(0.07, 0.04, D - 0.12, shade(hx(P.wood), -0.1), 0, 0.02, 0));
  // Its chair, a step to the west of the table: plain cedar, no cushion,
  // because page 05 gives the teal pads to the four window desks only.
  const ch = new THREE.Group();
  const CW = 0.44, CD = 0.46, SEAT = 0.44, CH = 0.78;
  for (const sx of [-1, 1]) {
    ch.add(tex(0.04, SEAT, 0.04, cedar, (sx * (CW - 0.06)) / 2, SEAT / 2, (CD - 0.06) / 2));
    ch.add(tex(0.04, CH, 0.04, cedar, (sx * (CW - 0.06)) / 2, CH / 2, -(CD - 0.06) / 2));
  }
  ch.add(tex(CW, 0.032, CD, cedar, 0, SEAT - 0.016, 0));
  ch.add(tex(CW - 0.06, 0.085, 0.026, cedar, 0, CH - 0.065, -(CD - 0.06) / 2));
  ch.add(tex(CW - 0.06, 0.06, 0.024, cedar, 0, CH - 0.24, -(CD - 0.06) / 2));
  ch.position.set(-0.78, 0, 0);
  ch.rotation.y = Math.PI / 2;
  g.add(ch);
  return g;
}

/**
 * Page 06 F09: a 1.15 x 0.52 x 0.35 m quiet low desk, approached from the
 * north, with its zabuton on the mat in front of it.
 */
function quietDesk(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 1.15, D = 0.52, H = 0.35;
  g.add(tex(W, 0.038, D, cedar, 0, H - 0.019, 0));
  g.add(box(W - 0.05, 0.016, D - 0.05, shade(hx(P.wood2), -0.12), 0, H - 0.046, 0));
  // Solid end panels with a cut foot, which is how a low writing desk is
  // actually made and reads better than four sticks at this height.
  for (const sx of [-1, 1]) {
    const x = (sx * (W - 0.09)) / 2;
    g.add(tex(0.045, H - 0.09, D - 0.08, cedar, x, 0.06 + (H - 0.09) / 2, 0));
    g.add(box(0.07, 0.06, D - 0.04, shade(hx(P.wood), -0.14), x, 0.03, 0));
  }
  // A shallow rail at the back, so pens do not roll off onto the mat.
  g.add(box(W - 0.14, 0.03, 0.025, shade(hx(P.wood), -0.05), 0, H + 0.013, -D / 2 + 0.03));
  g.add(box(W - 0.14, 0.05, 0.03, shade(hx(P.wood), -0.08), 0, H - 0.09, -D / 2 + 0.05));
  return g;
}

/**
 * Page 06 F10: a 1.6 x 0.34 x 0.8 m open-cubby shoe cabinet at the entry,
 * with a separate row of clean indoor slippers.
 */
function shoeCabinet(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 1.6, D = 0.34, H = 0.8;
  g.add(tex(W, 0.035, D, cedar, 0, H - 0.018, 0));
  g.add(tex(0.04, H, D, cedar, -W / 2 + 0.02, H / 2, 0));
  g.add(tex(0.04, H, D, cedar, W / 2 - 0.02, H / 2, 0));
  g.add(box(W, H, 0.02, shade(hx(P.wood), -0.16), 0, H / 2, -D / 2 + 0.01));
  g.add(box(W - 0.08, 0.035, D - 0.02, shade(hx(P.wood), -0.1), 0, 0.09, 0.005));
  // Two shelves and three dividers: six cubbies.
  for (const y of [0.33, 0.57]) g.add(tex(W - 0.08, 0.025, D - 0.02, cedar, 0, y, 0.005));
  for (const x of [-W / 4, 0, W / 4]) g.add(tex(0.022, H - 0.14, D - 0.02, cedar, x, 0.09 + (H - 0.14) / 2, 0.005));
  // Slippers, paired on the mat beside it: page 06's "separate clean
  // indoor slippers". Merged, because there are twelve little boxes here.
  const slip: Piece[] = [];
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 0.2 + i * 0.25;
    for (const dz of [-0.055, 0.055]) {
      slip.push({ w: 0.1, h: 0.035, d: 0.21, x, y: 0.018, z: D / 2 + 0.2 + dz * 0.3 });
      slip.push({ w: 0.1, h: 0.045, d: 0.08, x, y: 0.04, z: D / 2 + 0.13 + dz * 0.3 });
    }
  }
  scatter(g, P.paper, slip);
  return g;
}

/** Page 06 F11: a 0.8 x 0.5 x 0.35 m tea table for the lounge. */
function lowTeaTable(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 0.8, D = 0.5, H = 0.35;
  g.add(tex(W, 0.036, D, cedar, 0, H - 0.018, 0));
  g.add(box(W - 0.05, 0.014, D - 0.05, shade(hx(P.wood2), -0.12), 0, H - 0.043, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(tex(0.045, H - 0.04, 0.045, cedar, (sx * (W - 0.12)) / 2, (H - 0.04) / 2, (sz * (D - 0.12)) / 2));
  }
  g.add(box(W - 0.14, 0.022, 0.022, shade(hx(P.wood), -0.1), 0, 0.1, 0));
  return g;
}

/**
 * Page 06 F12: a 0.95 x 0.04 x 1.35 m low shoji partition between the
 * quiet desks. Page 06 is explicit that it must not obstruct faces, which
 * at 1.35 m it does not — a seated player's head is well above it.
 */
function screenDivider(paperTex: THREE.Texture): { group: THREE.Group; paper: THREE.Mesh } {
  const g = new THREE.Group();
  const W = 0.95, H = 1.35, T = 0.04;
  g.add(box(0.055, H, T, P.wood, -W / 2 + 0.028, H / 2, 0));
  g.add(box(0.055, H, T, P.wood, W / 2 - 0.028, H / 2, 0));
  g.add(box(W, 0.06, T, P.wood, 0, H - 0.03, 0));
  g.add(box(W, 0.05, T, P.wood, 0, 0.025, 0));
  g.add(box(W, 0.2, T * 0.8, shade(hx(P.wood), -0.05), 0, 0.15, 0));
  // Feet, so it stands on the mat rather than growing out of it.
  for (const sx of [-1, 1]) g.add(box(0.1, 0.03, 0.2, shade(hx(P.wood), -0.14), (sx * (W - 0.1)) / 2, 0.015, 0));
  const bars: Piece[] = [];
  for (let i = 1; i <= 2; i++) bars.push({ w: 0.02, h: H - 0.36, d: T * 0.6, x: -W / 2 + (W * i) / 3, y: 0.43, z: 0.006 });
  for (let j = 1; j <= 3; j++) bars.push({ w: W - 0.1, h: 0.02, d: T * 0.6, x: 0, y: 0.26 + ((H - 0.34) * j) / 4, z: 0.006 });
  scatter(g, P.wood, bars);
  const paper = shojiPaper(paperTex, W - 0.11, H - 0.33);
  paper.position.set(0, 0.26 + (H - 0.33) / 2 - 0.005, 0);
  g.add(paper);
  return { group: g, paper };
}

/* -------------------------------- props ------------------------------- */

/**
 * A turned shape — a cup, a bowl, a canister, a lantern post.
 *
 * Boxes carry the building; crockery is round and a boxed teacup reads as
 * a mistake rather than as a style. Segment counts stay low (10-14) so a
 * table of eighteen cups is still cheap.
 */
function cyl(
  rTop: number, rBot: number, h: number, seg: number,
  c: THREE.ColorRepresentation, x: number, y: number, z: number,
  open = false
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open),
    matte({ color: c, side: open ? THREE.DoubleSide : THREE.FrontSide })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

/** Page 07 P05: a cup on its saucer, cream glaze with a dark foot ring. */
function teaCup(): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.055, 0.05, 0.008, 12, P.paper, 0, 0.004, 0));
  g.add(cyl(0.056, 0.052, 0.004, 12, shade(hx(P.metal), -0.1), 0, 0.001, 0));
  g.add(cyl(0.033, 0.024, 0.052, 12, P.paper, 0, 0.034, 0));
  g.add(cyl(0.026, 0.026, 0.006, 12, shade(hx(P.metal), -0.12), 0, 0.011, 0));
  // The tea itself, a disc below the rim; page 09's usucha green.
  g.add(cyl(0.029, 0.029, 0.004, 12, 0x739b50, 0, 0.052, 0));
  return g;
}

/** Page 07 P05: a shallow bowl, 12 cm across, for matcha. */
function teaBowl(): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.06, 0.038, 0.055, 14, P.paper, 0, 0.0275, 0));
  g.add(cyl(0.04, 0.04, 0.008, 14, shade(hx(P.metal), -0.12), 0, 0.004, 0));
  g.add(cyl(0.055, 0.055, 0.004, 14, 0x739b50, 0, 0.044, 0));
  return g;
}

/**
 * Page 07 P01: the matcha set — two bamboo whisks, two bowls, a scoop and
 * a lidded tea tin, on the prep counter.
 */
function matchaSet(): THREE.Group {
  const g = new THREE.Group();
  const bowlA = teaBowl(); bowlA.position.set(-0.17, 0, 0.02); g.add(bowlA);
  const bowlB = teaBowl(); bowlB.position.set(-0.01, 0, -0.07); g.add(bowlB);
  // Two chasen: a handle and a crown of split bamboo tines, merged.
  for (const [i, x] of [0.15, 0.25].entries()) {
    g.add(cyl(0.017, 0.019, 0.045, 10, mute(hx(P.wood2), 0.55, 0.14), x, 0.0225, 0.02));
    const tines: Piece[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      tines.push({ w: 0.004, h: 0.05, d: 0.004, x: x + Math.cos(a) * 0.015, y: 0.07, z: 0.02 + Math.sin(a) * 0.015, rz: Math.cos(a) * 0.12 });
    }
    scatter(g, mute(hx(P.paper), 0.5, -0.04), tines);
    void i;
  }
  // The chashaku scoop: a thin bamboo blade with a bend in it.
  g.add(box(0.012, 0.005, 0.17, mute(hx(P.wood2), 0.55, 0.12), 0.04, 0.0025, 0.1));
  g.add(box(0.016, 0.008, 0.03, mute(hx(P.wood2), 0.5, 0.06), 0.04, 0.006, 0.185));
  // The lidded tin, in the panel green page 07 gives the canisters.
  g.add(cyl(0.042, 0.042, 0.07, 12, P.panel, 0.33, 0.035, -0.06));
  g.add(cyl(0.044, 0.044, 0.012, 12, shade(hx(P.panel), -0.12), 0.33, 0.076, -0.06));
  g.add(cyl(0.015, 0.015, 0.008, 10, P.metal, 0.33, 0.086, -0.06));
  return g;
}

/**
 * Page 07 P02: an 18 cm iron tetsubin on a stable heat pad, with a lid
 * and a curved handle. One per room; page 15 is firm that it never boils
 * on a loop, so nothing here animates.
 */
function kettle(): THREE.Group {
  const g = new THREE.Group();
  // The pad: cast iron on a cedar trivet.
  g.add(cyl(0.12, 0.13, 0.022, 14, shade(hx(P.metal), -0.18), 0, 0.011, 0));
  g.add(cyl(0.1, 0.105, 0.012, 14, P.shadow, 0, 0.028, 0));
  // The body, in three courses so it has a shoulder rather than being a
  // drum: page 07's base token is the shadow ink, which is what cast iron
  // actually is next to cream paper.
  g.add(cyl(0.085, 0.072, 0.03, 14, P.shadow, 0, 0.049, 0));
  g.add(cyl(0.09, 0.085, 0.055, 14, P.shadow, 0, 0.0915, 0));
  g.add(cyl(0.05, 0.09, 0.045, 14, P.shadow, 0, 0.1415, 0));
  g.add(cyl(0.042, 0.042, 0.012, 14, shade(hx(P.metal), -0.2), 0, 0.17, 0));
  g.add(cyl(0.016, 0.02, 0.016, 10, P.metal, 0, 0.184, 0));
  // The spout, angled up and out.
  const spout = cyl(0.014, 0.024, 0.08, 10, P.shadow, 0, 0, 0);
  spout.position.set(0.085, 0.125, 0);
  spout.rotation.z = -0.95;
  g.add(spout);
  // The curved handle: an arc of short links, merged into one mesh.
  const links: Piece[] = [];
  for (let i = 0; i <= 9; i++) {
    const a = Math.PI * (i / 9);
    links.push({ w: 0.014, h: 0.028, d: 0.014, x: Math.cos(a) * 0.088, y: 0.172 + Math.sin(a) * 0.082, z: 0, rz: -a });
  }
  scatter(g, P.metal, links);
  return g;
}

/**
 * Page 07 P03: a closed ceramic tea tin with a cream paper label and a
 * dark ink band. Page 07 allows green tea names only and forbids drawn
 * text, so the label is a band, not a word.
 */
function canister(): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.045, 0.045, 0.14, 12, P.panel, 0, 0.07, 0));
  g.add(cyl(0.046, 0.046, 0.042, 12, P.paper, 0, 0.082, 0));
  g.add(cyl(0.0465, 0.0465, 0.006, 12, shade(hx(P.shadow), 0.08), 0, 0.064, 0));
  g.add(cyl(0.047, 0.047, 0.016, 12, shade(hx(P.panel), -0.14), 0, 0.148, 0));
  g.add(cyl(0.016, 0.016, 0.01, 10, P.metal, 0, 0.161, 0));
  return g;
}

/**
 * Page 07 P04: a 0.34 x 0.23 m dark cedar tray with cup recesses and a
 * folded cloth.
 */
function teaTray(cedar: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const W = 0.34, D = 0.23;
  g.add(tex(W, 0.016, D, cedar, 0, 0.008, 0, { color: 0xbfb0a2 }));
  for (const sx of [-1, 1]) g.add(box(0.018, 0.026, D, shade(hx(P.wood), -0.18), (sx * (W - 0.018)) / 2, 0.025, 0));
  for (const sz of [-1, 1]) g.add(box(W, 0.026, 0.018, shade(hx(P.wood), -0.18), 0, 0.025, (sz * (D - 0.018)) / 2));
  // Two shallow recesses, as a darker ring rather than a hole.
  for (const x of [-0.07, 0.07]) g.add(cyl(0.05, 0.05, 0.004, 12, shade(hx(P.wood), -0.24), x, 0.018, -0.02));
  // The folded cloth, in the secondary textile page 07 names.
  g.add(box(0.1, 0.012, 0.08, P.textile2, 0.11, 0.022, 0.06));
  g.add(box(0.098, 0.01, 0.078, shade(hx(P.textile2), 0.08), 0.11, 0.032, 0.06));
  return g;
}

/**
 * Page 08 P07: a 28 cm paper shade on a square wood frame, hung from a
 * ceiling beam. Page 14 asks for "soft paper diffusion; no visible
 * glowing flame inside paper", so the shade is lit from the point light
 * beside it and carries no emissive core of its own.
 */
function shojiLantern(paperTex: THREE.Texture, drop: number): { group: THREE.Group; shade: THREE.Mesh } {
  const g = new THREE.Group();
  const S = 0.28;
  g.add(box(0.025, drop, 0.025, P.metal, 0, -drop / 2, 0));
  g.add(box(S + 0.04, 0.035, S + 0.04, P.wood, 0, -drop - 0.017, 0));
  g.add(box(S + 0.04, 0.03, S + 0.04, P.wood, 0, -drop - S - 0.015, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(box(0.024, S, 0.024, P.wood, (sx * S) / 2, -drop - S / 2 - 0.015, (sz * S) / 2));
  }
  // The four paper faces, as one open box so the shade glows all round.
  const shadeMesh = new THREE.Mesh(
    new THREE.BoxGeometry(S - 0.01, S - 0.02, S - 0.01),
    new THREE.MeshBasicMaterial({
      map: paperTex,
      color: P.warm,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shadeMesh.position.set(0, -drop - S / 2 - 0.015, 0);
  g.add(shadeMesh);
  return { group: g, shade: shadeMesh };
}

/**
 * Page 08 P08: one glass bell with a narrow paper strip, under the roof
 * outside. Page 13 AN08 swings it 3-7 degrees and strikes it at most once
 * every 25-60 s, so the strip and the bell are returned for the tick.
 */
function windChime(): { group: THREE.Group; swing: THREE.Group } {
  const g = new THREE.Group();
  const swing = new THREE.Group();
  g.add(box(0.012, 0.16, 0.012, P.metal, 0, -0.08, 0));
  swing.position.set(0, -0.16, 0);
  // The furin itself: a small glass bell, cool token, genuinely see-through.
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    matte({ color: P.cool, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  bell.rotation.x = Math.PI;
  bell.position.y = -0.03;
  swing.add(bell);
  swing.add(cyl(0.014, 0.01, 0.016, 10, shade(hx(P.cool), -0.1), 0, 0.004, 0));
  // The clapper and the paper strip hanging off it.
  swing.add(box(0.006, 0.07, 0.006, P.metal, 0, -0.085, 0));
  swing.add(box(0.03, 0.14, 0.004, P.paper, 0, -0.19, 0));
  swing.add(box(0.03, 0.012, 0.005, P.accent, 0, -0.125, 0));
  g.add(swing);
  return { group: g, swing };
}

/* ------------------------------ exterior ------------------------------ */

/**
 * Page 08 P09: twelve grouped bamboo stems with green joint segments
 * (#537C58) and slim leaves, rooted behind the stone border.
 *
 * Returned as a group per clump so page 12 AN04 can sway each on its own
 * phase: "1.5-3 degrees, independent 5-8 s cycles, base fixed, tips move
 * most". The tip-weighted part of that is why the leaves hang off the
 * upper third of each culm and the whole clump pivots about its foot.
 */
function bambooClump(stems: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  let r = seed;
  const rnd = (): number => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const culms: Piece[] = [];
  const joints: Piece[] = [];
  const leaves: Piece[] = [];
  for (let i = 0; i < stems; i++) {
    const x = (rnd() - 0.5) * 1.5;
    const z = (rnd() - 0.5) * 1.1;
    const h = 3.0 + rnd() * 2.4;
    const t = 0.05 + rnd() * 0.022;
    const lean = (rnd() - 0.5) * 0.1;
    culms.push({ w: t, h, d: t, x, y: h / 2, z, rz: lean });
    // The joints page 08 asks for, every 40 cm or so.
    for (let y = 0.38; y < h; y += 0.42 + rnd() * 0.1) {
      joints.push({ w: t * 1.22, h: 0.035, d: t * 1.22, x: x + lean * (y - h / 2) * -1, y, z, rz: lean });
    }
    // Slim leaves on the upper third only.
    for (let k = 0; k < 9; k++) {
      const ly = h * (0.62 + rnd() * 0.36);
      const a = rnd() * Math.PI * 2;
      leaves.push({
        w: 0.3 + rnd() * 0.22, h: 0.012, d: 0.045,
        x: x + Math.cos(a) * 0.19, y: ly, z: z + Math.sin(a) * 0.19,
        ry: a, rz: -0.3 - rnd() * 0.4,
      });
    }
  }
  scatter(g, mute(hx(P.leaf), 0.8, 0.1), culms);
  scatter(g, P.leaf, joints);
  scatter(g, shade(hx(P.leaf), 0.06), leaves);
  return g;
}

/**
 * Page 08 P10: one flowering cherry — trunk #785548, blossom clusters
 * #DDA6AF and #F3C8C8 — rooted on land, never on the deck.
 *
 * Page 02 forbids oversized blossom, so the clusters are many small
 * clumps merged into one mesh rather than a few big pink balls.
 */
const CHERRY_TRUNK = 0x785548;
const CHERRY_PALE = 0xf3c8c8;
function cherryTree(): THREE.Group {
  const g = new THREE.Group();
  let r = 20260114;
  const rnd = (): number => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const wood: Piece[] = [];
  const petalsA: Piece[] = [];
  const petalsB: Piece[] = [];
  // A short leaning trunk in four courses, as an old cherry grows.
  const nodes: { x: number; y: number; z: number }[] = [{ x: 0, y: 0, z: 0 }];
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < 4; i++) {
    const h = 0.75 - i * 0.07;
    const t = 0.42 - i * 0.075;
    cy += h / 2;
    cx += 0.07;
    wood.push({ w: t, h, d: t * 0.94, x: cx, y: cy, z: cz, rz: -0.09 });
    cy += h / 2;
    nodes.push({ x: cx, y: cy, z: cz });
  }
  // Six limbs out of the crown, each with a fork.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const len = 1.5 + rnd() * 0.9;
    const bx = cx + Math.cos(a) * len * 0.5;
    const bz = cz + Math.sin(a) * len * 0.5;
    const by = cy + 0.45 + rnd() * 0.5;
    wood.push({ w: len, h: 0.14, d: 0.14, x: bx, y: by, z: bz, ry: -a, rz: 0.28 });
    const fx = cx + Math.cos(a) * len * 0.92;
    const fz = cz + Math.sin(a) * len * 0.92;
    const fy = by + 0.5;
    wood.push({ w: len * 0.6, h: 0.09, d: 0.09, x: fx, y: fy, z: fz, ry: -a - 0.4, rz: 0.4 });
    // Blossom: a dozen small clusters along the outer half of each limb.
    for (let k = 0; k < 15; k++) {
      const t = 0.45 + rnd() * 0.6;
      const px = cx + Math.cos(a + (rnd() - 0.5) * 0.7) * len * t;
      const pz = cz + Math.sin(a + (rnd() - 0.5) * 0.7) * len * t;
      const py = by + 0.3 + rnd() * 0.95;
      const s = 0.3 + rnd() * 0.26;
      (rnd() > 0.45 ? petalsA : petalsB).push({ w: s, h: s * 0.62, d: s, x: px, y: py, z: pz, ry: rnd() * 1.5 });
    }
  }
  scatter(g, CHERRY_TRUNK, wood);
  scatter(g, P.textile, petalsA);
  scatter(g, CHERRY_PALE, petalsB);
  return g;
}

/**
 * Page 08 P11: a koi, 35-55 cm long, in one of the three patterns the
 * spec names. Built nose-first along +x so page 12 AN02 can point it
 * along its own path.
 */
const KOI_CREAM = 0xefe4cf;
const KOI_ORANGE = 0xc97841;
const KOI_BLACK = 0x343b3b;
function koiFish(len: number, body: number, patch: number): { group: THREE.Group; tail: THREE.Group } {
  const g = new THREE.Group();
  const w = len * 0.26;
  const h = len * 0.2;
  // Five tapering courses: a fish, not a slab.
  g.add(box(len * 0.16, h * 0.62, w * 0.6, body, len * 0.42, 0, 0));
  g.add(box(len * 0.22, h * 0.9, w * 0.88, body, len * 0.26, 0, 0));
  g.add(box(len * 0.26, h, w, body, 0.0, 0.002, 0));
  g.add(box(len * 0.2, h * 0.82, w * 0.78, body, -len * 0.23, 0.004, 0));
  g.add(box(len * 0.12, h * 0.5, w * 0.44, body, -len * 0.39, 0.006, 0));
  // The patches page 08 asks for: two or three, never a stripe.
  g.add(box(len * 0.16, h * 0.42, w * 0.9, patch, len * 0.14, h * 0.3, 0));
  g.add(box(len * 0.12, h * 0.34, w * 0.72, patch, -len * 0.2, h * 0.28, 0.01));
  g.add(box(len * 0.07, h * 0.26, w * 0.5, patch, len * 0.38, h * 0.22, -0.004));
  // Pectoral fins and a dorsal.
  for (const sz of [-1, 1]) {
    g.add(box(len * 0.12, 0.008, w * 0.5, shade(hx(body), -0.1), len * 0.16, -h * 0.16, (sz * w) / 1.6));
  }
  g.add(box(len * 0.26, h * 0.3, 0.008, shade(hx(body), -0.08), -len * 0.02, h * 0.55, 0));
  // The tail, on its own pivot: page 12 wants 1.2-2.0 Hz of it.
  const tail = new THREE.Group();
  tail.position.set(-len * 0.44, 0, 0);
  tail.add(box(len * 0.16, h * 0.78, 0.01, shade(hx(body), -0.06), -len * 0.08, 0.01, 0));
  tail.add(box(len * 0.1, h * 1.05, 0.008, shade(hx(body), -0.12), -len * 0.15, 0.01, 0));
  g.add(tail);
  return { group: g, tail };
}

/**
 * Page 08 P12: a stone lantern (#8A8A7A), the pond fixture that sits on
 * the bank rather than in the water.
 */
const LANTERN_STONE = 0x8a8a7a;
function stoneLantern(stone: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const S = LANTERN_STONE;
  g.add(cyl(0.3, 0.36, 0.1, 10, S, 0, 0.05, 0));
  g.add(cyl(0.11, 0.13, 0.52, 10, S, 0, 0.36, 0));
  g.add(cyl(0.21, 0.15, 0.08, 10, S, 0, 0.66, 0));
  // The fire box, with four open faces and a warm paper panel inside.
  g.add(tex(0.36, 0.3, 0.36, stone, 0, 0.85, 0, { color: 0xd2d2c6 }));
  for (const sx of [-1, 1]) {
    g.add(box(0.02, 0.2, 0.2, P.warm, (sx * 0.37) / 2, 0.85, 0));
    g.add(box(0.2, 0.2, 0.02, P.warm, 0, 0.85, (sx * 0.37) / 2));
  }
  // The roof: a shallow pyramid read as two stacked slabs with a finial.
  g.add(tex(0.56, 0.07, 0.56, stone, 0, 1.035, 0, { color: 0xd2d2c6 }));
  g.add(tex(0.4, 0.09, 0.4, stone, 0, 1.11, 0, { color: 0xd2d2c6 }));
  g.add(cyl(0.0, 0.08, 0.14, 8, S, 0, 1.22, 0));
  return g;
}

/* ============================ the pavilion ============================ */

export function buildTeahouse(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Water, paper, glass, petals: flat things that never cast a shadow. */
  const flat: THREE.Object3D[] = [];
  /**
   * The opaque envelope, which the camera fades panel by panel when it is
   * looking through it. Frames, posts, boards, roof — nothing already
   * transparent, because game.ts drives these by writing `opacity` and
   * `depthWrite` straight onto the material, which forces anything in
   * here fully opaque the moment its panel is not fading. That is what
   * once drew the greenhouse's glass as a solid green sheet.
   */
  const shell: THREE.Object3D[] = [];
  /**
   * The translucent half of the envelope: shoji paper and the three pond
   * panes. These fade *with* the panel that encloses them and keep their
   * own authored opacity, so looking in from the pond actually looks in
   * rather than through two layers of paper.
   */
  const glaze: THREE.Mesh[] = [];

  const add = (cx: number, cy: number, cz: number, w: number, h: number, d: number): void =>
    colliderAt(colliders, cx, cy, cz, w, h, d);
  const place = (g: THREE.Object3D, x: number, z: number, ry = 0, y = 0): THREE.Object3D => {
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
    return g;
  };
  /** A shell member: into the room and onto the fade list in one call. */
  const wall = (mesh: THREE.Mesh): THREE.Mesh => {
    group.add(mesh);
    shell.push(mesh);
    return mesh;
  };
  /**
   * A light's colour, made usable.
   *
   * A point light's colour multiplies its intensity, so page 02's warm
   * token handed straight to a lamp is a dim lamp rather than a warm one.
   * This keeps the hue page 14 asks for and lifts only the brightness.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.74, hsl.l));
  };

  const cedar = cedarTexture(P.wood2, 2);
  const cedarDark = cedarTexture(P.wood, 2);
  /**
   * The deck, as boards rather than as a field of tan.
   *
   * Page 04 A02 asks for 0.14 m cedar planks "along length... with
   * subtle darker seams", and the seam is doing most of the work: a
   * grain texture alone turned ninety square metres of floor into one
   * smear, and a floor with no joint in it has no scale, which is what
   * made the first pass read as a hall.
   */
  const deckTex = canvasTex(64, (ctx, sz) => {
    ctx.fillStyle = hx(P.wood2);
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = shade(hx(P.wood2), (Math.random() - 0.5) * 0.16);
      ctx.fillRect(0, Math.random() * sz, sz, 0.6 + Math.random() * 1.6);
    }
    // Four boards across the tile, each with its own tone, and a dark
    // seam between them.
    for (let b2 = 0; b2 < 4; b2++) {
      const x = (sz / 4) * b2;
      ctx.fillStyle = shade(hx(P.wood2), -0.02 + b2 * 0.016);
      ctx.globalAlpha = 0.3;
      ctx.fillRect(x + 1, 0, sz / 4 - 2, sz);
      ctx.globalAlpha = 1;
      // A seam, not a trench. At -0.14 the floor read as a black grid
      // once the toon ramp had taken another step off it.
      ctx.fillStyle = mute(hx(P.wood), 0.7, -0.14);
      ctx.fillRect(x, 0, 1, sz);
    }
    // And the butt joints where one board ends and the next begins.
    for (let b2 = 0; b2 < 4; b2++) {
      ctx.fillStyle = mute(hx(P.wood), 0.7, -0.09);
      ctx.fillRect((sz / 4) * b2, ((b2 * 17) % sz), sz / 4, 1);
    }
  });
  deckTex.repeat.set(7, 5);
  const matTex = tatamiTexture();
  const paperTex = shojiPaperTexture();
  const stoneTex = stoneTexture();
  const bedTex = pondBedTexture();
  const waterMat = waterMaterial(theme.sky[1] ?? theme.fog);

  /**
   * Shinkabe plaster: the pale earthen infill between exposed posts.
   *
   * A flat token here is what made the first pass read as four olive
   * cards. Real teahouse plaster has a tooth, and a tooth is what gives
   * a large unlit wall somewhere for the light to fall off across.
   */
  const plasterTex = canvasTex(64, (ctx, sz) => {
    ctx.fillStyle = hx(P.wall);
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = shade(hx(P.wall), (Math.random() - 0.5) * 0.1);
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 1 + Math.random() * 2, 1);
    }
    // The straw fibre in the render. Short and barely darker: at four
    // pixels on a tile this size each one came out a 25 cm tan patch.
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = shade(mute(hx(P.wood2), 0.4, -0.04), -0.04);
      ctx.fillRect(Math.random() * sz, Math.random() * sz, 1 + Math.random() * 1.6, 1);
    }
  });
  plasterTex.repeat.set(6, 2);

  /* ------------------------- water and banks -------------------------- */

  /**
   * Page 01: a shallow ornamental pond under and around the pavilion,
   * with stone edging, and koi that stay in the water.
   *
   * The water is one opaque sheet with a scrolling ripple map rather
   * than a transparent one. A transparent sheet leaves the opaque queue
   * and is then sorted by object origin, which puts a pond-sized plane
   * in the same sorted list as a half-faded wall — and whichever three
   * picks gets drawn last.
   */
  const POND_X = 9.5;
  const POND_N = -8.5;
  const POND_S = 7;
  // 0.24 m a segment, which is a third of the shortest wave: any
  // coarser and the two small bands alias into a shimmer.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(
      POND_X * 2, POND_S - POND_N,
      Math.round((POND_X * 2) / 0.24), Math.round((POND_S - POND_N) / 0.24)
    ),
    waterMat
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, (POND_N + POND_S) / 2);
  // After the opaque pass, so the bed and the koi are already there to
  // be seen through, and before the paper and the glazing, which are
  // nearer the lens than any part of the pond.
  water.renderOrder = -2;
  group.add(water);
  flat.push(water);

  // The bed, read faintly through the water: page 01 calls the pond
  // shallow, and a visible bottom is what says so.
  const bedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(POND_X * 2, POND_S - POND_N),
    matte({ map: bedTex, color: 0xffffff })
  );
  bedMesh.rotation.x = -Math.PI / 2;
  bedMesh.position.set(0, WATER_Y - 0.45, (POND_N + POND_S) / 2);
  group.add(bedMesh);
  flat.push(bedMesh);

  // The banks: four bands of planting around the pond, above the water.
  const BANK_OUT = 20;
  const bankY = WATER_Y + 0.2;
  const grass = mute(hx(P.leaf), 0.6, -0.04);
  for (const [bx, bz, bw, bd] of [
    [0, (POND_N - BANK_OUT) / 2 + 0.4, BANK_OUT * 2, BANK_OUT + POND_N],
    [0, (POND_S + BANK_OUT) / 2 - 0.4, BANK_OUT * 2, BANK_OUT - POND_S],
    [-(POND_X + BANK_OUT) / 2 + 0.4, (POND_N + POND_S) / 2, BANK_OUT - POND_X, POND_S - POND_N],
    [(POND_X + BANK_OUT) / 2 - 0.4, (POND_N + POND_S) / 2, BANK_OUT - POND_X, POND_S - POND_N],
  ] as [number, number, number, number][]) {
    group.add(box(bw, 0.4, bd, grass, bx, bankY - 0.2, bz));
  }

  /**
   * Planting on the banks, merged into two meshes.
   *
   * Four flat slabs of green around a pond read as four flat slabs of
   * green. The tufts cost one draw call each and are the difference
   * between a bank and a billiard table.
   */
  {
    const tufts: Piece[] = [];
    const shrubs: Piece[] = [];
    let bseed = 4421;
    const brnd = (): number => ((bseed = (bseed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 540; i++) {
      // Anywhere on the bank ring, which is everywhere outside the pond
      // and inside the backdrop.
      const gx = (brnd() - 0.5) * BANK_OUT * 1.9;
      const gz = (brnd() - 0.5) * BANK_OUT * 1.9 - 1;
      // Keep a bare margin of bank between the planting and the water,
      // or the tufts line the shore like a hedge.
      if (Math.abs(gx) < POND_X + 1.3 && gz > POND_N - 1.3 && gz < POND_S + 1.3) continue;
      const h = 0.18 + brnd() * 0.3;
      tufts.push({ w: 0.1 + brnd() * 0.1, h, d: 0.1 + brnd() * 0.1, x: gx, y: bankY + h / 2 - 0.04, z: gz, ry: brnd() * 2 });
      if (brnd() > 0.86) {
        const sh = 0.34 + brnd() * 0.44;
        shrubs.push({ w: sh * 1.3, h: sh, d: sh * 1.2, x: gx, y: bankY + sh / 2 - 0.08, z: gz, ry: brnd() * 2 });
      }
    }
    scatter(group, shade(mute(hx(P.leaf), 0.72, 0.04), 0.05), tufts);
    scatter(group, mute(hx(P.leaf), 0.8, -0.06), shrubs);
  }

  // Page 01's stone edging, with page 08 P12's river stones along it.
  const edging: Piece[] = [];
  const stones: Piece[] = [];
  let seed = 7731;
  const rnd = (): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const edgeAt = (ex: number, ez: number, ew: number, ed: number): void => {
    edging.push({ w: ew, h: 0.32, d: ed, x: ex, y: bankY - 0.13, z: ez });
    const n = Math.round(Math.max(ew, ed) / 0.5);
    for (let i = 0; i < n; i++) {
      const sx = ew > ed ? ex - ew / 2 + (ew * i) / n : ex + (rnd() - 0.5) * ew;
      const sz = ew > ed ? ez + (rnd() - 0.5) * ed : ez - ed / 2 + (ed * i) / n;
      const r = 0.13 + rnd() * 0.18;
      stones.push({ w: r * 1.7, h: r * 0.8, d: r * 1.5, x: sx, y: bankY - 0.02, z: sz, ry: rnd() * 2 });
    }
  };
  edgeAt(0, POND_N + 0.3, POND_X * 2, 0.6);
  edgeAt(0, POND_S - 0.3, POND_X * 2, 0.6);
  edgeAt(-POND_X + 0.3, (POND_N + POND_S) / 2, 0.6, POND_S - POND_N);
  edgeAt(POND_X - 0.3, (POND_N + POND_S) / 2, 0.6, POND_S - POND_N);
  scatter(group, shade(hx(STONE), -0.06), edging);
  scatter(group, STONE, stones);

  /**
   * The far bank, on a cylinder rather than four flat backdrops: the
   * camera is allowed right out over the pond and round the pavilion,
   * so a flat sheet would turn edge-on and vanish. Its radius sits past
   * the scene's fog start, so it reads as distance and not as scenery.
   */
  const bank = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 28, 15, 36, 1, true),
    new THREE.MeshBasicMaterial({ map: bankTexture(theme.fog), side: THREE.BackSide, fog: true })
  );
  bank.position.set(0, 4.4, -1);
  bank.renderOrder = -6;
  group.add(bank);
  flat.push(bank);

  /* --------------------- piers, deck and matting ---------------------- */

  /**
   * Page 04 A01: eight 0.28 m posts fixed to the pond bed, with cross
   * bracing below the floor. Page 01 and page 16 both insist the
   * structure is fixed and never bobs, so nothing here animates.
   */
  const PIER = 0.28;
  const pierXs = [-4.2, 0, 4.2];
  const pierZs = [-3.3, 0, 3.3];
  const pierPieces: Piece[] = [];
  const bracePieces: Piece[] = [];
  for (const pz of pierZs) for (const px of pierXs) {
    // Eight, not nine: page 04 gives eight, and the middle of the deck
    // is the one position a pier is not needed in.
    if (px === 0 && pz === 0) continue;
    pierPieces.push({ w: PIER, h: 1.4, d: PIER, x: px, y: -0.14 - 0.7, z: pz });
    bracePieces.push({ w: PIER + 0.05, h: 0.1, d: PIER + 0.05, x: px, y: WATER_Y + 0.02, z: pz });
  }
  for (const pz of pierZs) for (let i = 0; i < pierXs.length - 1; i++) {
    const a = pierXs[i]!, c = pierXs[i + 1]!;
    if (pz === 0 && (a === 0 || c === 0)) continue;
    bracePieces.push({ w: c - a, h: 0.12, d: 0.1, x: (a + c) / 2, y: -0.7, z: pz });
    bracePieces.push({ w: Math.hypot(c - a, 0.8), h: 0.08, d: 0.08, x: (a + c) / 2, y: -0.6, z: pz, rz: 0.14 });
  }
  for (const px of pierXs) for (let i = 0; i < pierZs.length - 1; i++) {
    const a = pierZs[i]!, c = pierZs[i + 1]!;
    if (px === 0 && (a === 0 || c === 0)) continue;
    bracePieces.push({ w: 0.1, h: 0.12, d: c - a, x: px, y: -0.7, z: (a + c) / 2 });
  }
  scatter(group, P.wood, pierPieces);
  scatter(group, shade(hx(P.shadow), 0.1), bracePieces);

  /** Page 04 A02: a 0.14 m cedar plank deck with a nosing at the edges. */
  const deck = tex(HX * 2, DECK, HZ * 2, deckTex, 0, -DECK / 2, 0);
  group.add(deck);
  shell.push(deck);
  const joists: Piece[] = [];
  for (let z = -HZ + 0.4; z < HZ; z += 0.8) {
    joists.push({ w: HX * 2 - 0.1, h: 0.1, d: 0.09, x: 0, y: -DECK - 0.05, z });
  }
  for (const bx of [-HX + 0.2, -2.2, 2.2, HX - 0.2]) {
    joists.push({ w: 0.12, h: 0.16, d: HZ * 2, x: bx, y: -DECK - 0.08, z: 0 });
  }
  scatter(group, shade(hx(P.wood), -0.08), joists);
  for (const sz of [-1, 1]) {
    const n = box(HX * 2 + 0.06, DECK + 0.05, 0.08, shade(hx(P.wood), -0.1), 0, -DECK / 2 + 0.01, sz * (HZ + 0.03));
    group.add(n); shell.push(n);
  }
  for (const sx of [-1, 1]) {
    const n = box(0.08, DECK + 0.05, HZ * 2 + 0.06, shade(hx(P.wood), -0.1), sx * (HX + 0.03), -DECK / 2 + 0.01, 0);
    group.add(n); shell.push(n);
  }

  /**
   * Page 04 A03: twelve 0.9 x 1.8 m rush mats in alternate orientations.
   *
   * Laid as three islands — the lounge, the two shared tables and the
   * four quiet desks — rather than tiled wall to wall. Twelve mats is
   * 19 m2 against a 108 m2 deck, and a tatami island on a cedar deck is
   * how a pavilion of this kind is actually floored.
   */
  const matPlan: { x: number; z: number; long: 'x' | 'z' }[] = [
    // The lounge, running east-west under the two floor chairs.
    { x: -3.85, z: -1.35, long: 'x' }, { x: -3.85, z: -0.45, long: 'x' },
    { x: -3.85, z: 0.45, long: 'x' }, { x: -3.85, z: 1.35, long: 'x' },
    // The two shared tables, two mats each, turned the other way.
    { x: -1.75, z: -0.45, long: 'z' }, { x: -0.85, z: -0.45, long: 'z' },
    { x: 0.15, z: -0.45, long: 'z' }, { x: 1.05, z: -0.45, long: 'z' },
    // One mat per quiet desk, carrying both the cushion and the desk.
    { x: -1.875, z: 3.1, long: 'z' }, { x: -0.625, z: 3.1, long: 'z' },
    { x: 0.625, z: 3.1, long: 'z' }, { x: 1.875, z: 3.1, long: 'z' },
  ];
  for (const mp of matPlan) place(tatamiMat(matTex, mp.long), mp.x, mp.z);

  /* ----------------------------- the shell ---------------------------- */

  /**
   * A run of wall between two posts, built as shinkabe: an earthen
   * plaster panel with the timber frame left showing on the inside.
   *
   * Each run is one box from the deck to the plate. That matters for
   * more than tidiness: game.ts decides whether a shell piece is wall or
   * ceiling from its lowest point, and a wall split into a dado and an
   * upper band loses its top half to the ceiling group the moment the
   * lens looks up.
   */
  const T_WALL = 0.11;
  const plankWall = (axis: 'x' | 'z', at: number, from: number, to: number): void => {
    const len = Math.abs(to - from);
    if (len < 0.02) return;
    const mid = (from + to) / 2;
    const [x, z] = axis === 'x' ? [mid, at] : [at, mid];
    const [w, d] = axis === 'x' ? [len, T_WALL] : [T_WALL, len];
    const face = plasterTex.clone();
    face.needsUpdate = true;
    face.repeat.set(len / 2.4, 1);
    wall(tex(w, PLATE, d, face, x, PLATE / 2, z));
    const inward = at < 0 ? 1 : -1;
    const off = T_WALL / 2 + 0.012;
    const [ix, iz] = axis === 'x' ? [x, z + inward * off] : [x + inward * off, z];
    const along = (v: number): [number, number] => (axis === 'x' ? [v, iz] : [ix, v]);
    // The nuki: two horizontal ties through the plaster, which is what
    // a shinkabe wall is held together with and reads as at any range.
    for (const ny of [0.92, 1.86]) {
      const r = box(
        axis === 'x' ? len : 0.035, 0.075, axis === 'x' ? 0.035 : len,
        shade(hx(P.wood), -0.06), ix, ny, iz
      );
      wall(r);
    }
    // And the hashira: a post every 1.8 m or so, standing proud of the
    // plaster. Without them a six-metre run is one flat card.
    const n = Math.max(1, Math.round(len / 1.8));
    for (let i = 1; i < n; i++) {
      const v = from + ((to - from) * i) / n;
      const [px, pz] = along(v);
      wall(tex(axis === 'x' ? 0.1 : 0.05, PLATE, axis === 'x' ? 0.05 : 0.1, cedarDark, px, PLATE / 2, pz));
    }
    // The skirting the plaster stops short of.
    wall(box(
      axis === 'x' ? len : 0.05, 0.12, axis === 'x' ? 0.05 : len,
      shade(hx(P.wood), -0.14), ix, 0.06, iz
    ));
  };

  /** Posts, the plate and the sill: the frame every run is hung in. */
  const POST = 0.16;
  const postAt = (x: number, z: number): void => {
    wall(tex(POST, PLATE, POST, cedarDark, x, PLATE / 2, z));
    wall(box(POST + 0.04, 0.05, POST + 0.04, shade(hx(P.wood), -0.18), x, 0.025, z));
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) postAt(sx * (HX - POST / 2), sz * (HZ - POST / 2));
  for (const px of [-1.6, 1.6]) for (const sz of [-1, 1]) postAt(px, sz * (HZ - POST / 2));
  for (const pz of [-1.7, 1.7]) postAt(-(HX - POST / 2), pz);
  postAt(HX - POST / 2, 1.05);
  // The plate: one continuous beam round the head of all four walls.
  // 0.26 deep, so the plate's own lowest point stays under `ceilingY`
  // and the head of the wall fades with the wall and not with the roof.
  for (const sz of [-1, 1]) wall(tex(HX * 2, 0.26, 0.19, cedarDark, 0, PLATE - 0.13, sz * (HZ - 0.095)));
  for (const sx of [-1, 1]) wall(tex(0.19, 0.26, HZ * 2 - 0.38, cedarDark, sx * (HX - 0.095), PLATE - 0.13, 0));

  // North: plastered end to end, with the tea prep and service in front.
  plankWall('x', -(HZ - T_WALL / 2), -HX, HX);
  // West: plastered, with page 04's first three shoji in the lounge bay.
  plankWall('z', -(HX - T_WALL / 2), -HZ, -1.4);
  plankWall('z', -(HX - T_WALL / 2), 1.4, HZ);
  // South: the entry opening at the south-west, the other three shoji
  // behind the quiet desks, plaster between.
  plankWall('x', HZ - T_WALL / 2, -HX, -4.1);
  plankWall('x', HZ - T_WALL / 2, -2.5, -1.4);
  plankWall('x', HZ - T_WALL / 2, 1.4, HX);

  /**
   * Page 04 A04: six 0.9 x 2.1 m sliding screens in two tracks — three
   * in the west lounge bay, three behind the quiet desks.
   *
   * Page 01 lists SPRING RAIN as an optional preset that closes the
   * windward set. This build ships the one CLEAR SPRING AFTERNOON the
   * brief asked for, so the screens are modelled in their track and
   * shut; the rain state and its sliding are not built.
   */
  const shojiRun = (axis: 'x' | 'z', at: number, centre: number): void => {
    const g = new THREE.Group();
    g.position.set(axis === 'x' ? centre : at, 0, axis === 'x' ? at : centre);
    g.rotation.y = axis === 'x' ? 0 : Math.PI / 2;
    group.add(g);
    const RUN = 2.7;
    // The head track and the transom above it are one member, not two.
    // game.ts groups a shell piece by its lowest point, and a 0.2 m
    // transom sitting at 2.22 m is above any ceiling line this roof can
    // carry -- so built on its own it fades with the roof and leaves a
    // slot of daylight over a wall that has not faded.
    const header = tex(RUN + 0.16, PLATE - 2.1, 0.16, cedarDark, 0, 2.1 + (PLATE - 2.1) / 2, 0);
    const sill = tex(RUN + 0.16, 0.08, 0.16, cedarDark, 0, 0.04, 0);
    g.add(header); shell.push(header);
    g.add(sill); shell.push(sill);
    for (let i = 0; i < 3; i++) {
      const sx = -RUN / 2 + 0.45 + i * 0.9;
      const scr = shojiScreen();
      // Alternate panels ride the front groove, as they do in a real
      // track: it is what lets them pass one another.
      scr.group.position.set(sx, 0.07, i % 2 === 0 ? 0.028 : -0.028);
      g.add(scr.group);
      for (const mesh of scr.solid) shell.push(mesh);
      const paper = shojiPaper(paperTex, 0.82, 1.68);
      paper.position.set(sx, 0.07 + 0.26 + 1.68 / 2 + 0.03, i % 2 === 0 ? 0.028 : -0.028);
      g.add(paper);
      glaze.push(paper);
      flat.push(paper);
      paper.userData['glazeSide'] = axis === 'x' ? (at < 0 ? 'n' : 's') : (at < 0 ? 'w' : 'e');
    }
  };
  shojiRun('z', -(HX - T_WALL / 2), 0);
  shojiRun('x', HZ - T_WALL / 2, 0);

  /**
   * Page 04 A05: three 1.5 x 2.25 m clear panes behind an openable
   * lattice, in the east wall over the four pond-view desks.
   */
  const GLASS_SILL = 0.17;
  const GLASS_TOP = PLATE - 0.22;
  const bayFrom = -3.89;
  const bayTo = 1.01;
  wall(tex(0.13, GLASS_SILL, bayTo - bayFrom, cedarDark, HX - 0.065, GLASS_SILL / 2, (bayFrom + bayTo) / 2));
  wall(tex(0.13, PLATE - GLASS_TOP, bayTo - bayFrom, cedarDark, HX - 0.065, GLASS_TOP + (PLATE - GLASS_TOP) / 2, (bayFrom + bayTo) / 2));
  const paneZ = [-3.09, -1.44, 0.21];
  for (let i = 0; i <= 3; i++) {
    const z = bayFrom + ((bayTo - bayFrom) * i) / 3;
    wall(tex(0.13, GLASS_TOP - GLASS_SILL, 0.1, cedarDark, HX - 0.065, (GLASS_SILL + GLASS_TOP) / 2, z));
  }
  for (const z of paneZ) {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, GLASS_TOP - GLASS_SILL),
      new THREE.MeshBasicMaterial({
        color: P.cool,
        // Page 05: "glass — restrained alpha, visible rim and contact
        // shadow". Restrained means you can see the koi through it.
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    pane.rotation.y = Math.PI / 2;
    pane.position.set(HX - 0.065, (GLASS_SILL + GLASS_TOP) / 2, z);
    pane.userData['glazeSide'] = 'e';
    group.add(pane);
    glaze.push(pane);
    flat.push(pane);
    // The openable lattice page 04 puts in front of the glass.
    const bars: Piece[] = [];
    // Three by four, not four by six. The denser grid page 05 draws is
    // the one thing in this room you look at for an hour, and at that
    // count it read as a cage over the pond rather than a window.
    for (let k = 1; k <= 3; k++) bars.push({ w: 0.032, h: GLASS_TOP - GLASS_SILL - 0.04, d: 0.028, x: HX - 0.015, y: (GLASS_SILL + GLASS_TOP) / 2, z: z - 0.75 + (1.5 * k) / 4 });
    for (let k = 1; k <= 4; k++) bars.push({ w: 0.032, h: 0.028, d: 1.46, x: HX - 0.015, y: GLASS_SILL + ((GLASS_TOP - GLASS_SILL) * k) / 5, z });
    scatter(group, P.wood, bars);
  }

  /**
   * Page 04 A08: 1.05 m of continuous railing along the open verandah
   * edge, and nothing walkable past it.
   *
   * The rail carries no collider, and neither does any wall. The player
   * is already held inside the deck by `bounds` in shared/rooms.ts, half
   * a metre short of the rail, so a collider here would stop nobody —
   * and it would stop the camera. cameraBlocked() ignores a collider
   * longer than twelve world units, which covers the four walls; a
   * four-metre rail is well under that line, so a box on it is exactly
   * the thing that folds the arm against the verandah edge and leaves
   * you looking at the back of your own head. The only colliders in
   * this room are furniture.
   */
  const railFrom = 1.1;
  place(railingRun(HZ - railFrom, 'z'), HX - 0.09, (railFrom + HZ) / 2, 0);

  /**
   * Page 04 A06: a 3.4 m ceiling in exposed cedar, pitched, with eaves
   * carried out over the verandah and drained to the pond.
   *
   * Two planes meeting at a ridge over the middle of the deck, each
   * carried a metre past the wall. Everything in the roof assembly —
   * sheathing, tiles, rafters, purlins, fascia — goes into `shell`, so
   * the camera fades the roof as one piece when it climbs over the
   * ridge. Leaving the rafters out is what once left forty red battens
   * hanging in mid-air over a dissolved roof.
   */
  wall(tex(HX * 2 + EAVE_OUT * 2, 0.2, 0.24, cedarDark, 0, RIDGE - 0.1, 0));
  /**
   * Each slope is built in two pieces, split at the wall line, and the
   * split is not cosmetic.
   *
   * game.ts groups a shell piece as ceiling when its *lowest* point is
   * above `ceilingY`, and as a wall otherwise, by which side its centre
   * falls on. A roof modelled as one plane from the ridge to the eave
   * tip has its lowest point out past the wall, under any ceiling line
   * the room can carry — so the whole roof would group with the north
   * or south wall and never fade when the camera lifts over the ridge.
   *
   * Split, the inner plane sits entirely above the line and fades as
   * ceiling, which is what lets you look down into the room; the eave
   * overhang sits below it, groups with the wall it projects from, and
   * fades when you look in through that wall. Both are what you want,
   * and neither is available from one mesh.
   */
  const roofPlane = (
    fromZ: number, toZ: number, sz: 1 | -1
  ): void => {
    const len = Math.hypot(toZ - fromZ, (toZ - fromZ) * SLOPE);
    const midZ = (fromZ + toZ) / 2;
    const g = new THREE.Group();
    g.position.set(0, RIDGE - midZ * SLOPE - 0.02, sz * midZ);
    g.rotation.x = sz * SLOPE_ANGLE;
    group.add(g);
    const W = HX * 2 + EAVE_OUT * 2;
    const sheath = tex(W, 0.1, len, cedarDark, 0, 0, 0);
    g.add(sheath); shell.push(sheath);
    const tiles = box(W, 0.05, len, mute(hx(P.panel), 0.5, -0.1), 0, 0.075, 0);
    g.add(tiles); shell.push(tiles);
    // Exposed rafters under the sheathing, every 0.55 m, merged into
    // one mesh and pushed into `shell` with it. Left out, they are
    // forty battens hanging in mid-air over a roof that has faded.
    const rafters: Piece[] = [];
    for (let x = -W / 2 + 0.28; x < W / 2; x += 0.55) {
      rafters.push({ w: 0.07, h: 0.1, d: len - 0.02, x, y: -0.1, z: 0 });
    }
    rafters.push({ w: W - 0.1, h: 0.12, d: 0.13, x: 0, y: -0.15, z: 0 });
    const before = g.children.length;
    scatter(g, P.wood, rafters);
    for (let i = before; i < g.children.length; i++) shell.push(g.children[i] as THREE.Mesh);
  };
  for (const sz of [-1, 1] as (1 | -1)[]) {
    // Ridge to wall head: the ceiling you see from a chair.
    roofPlane(0, HZ, sz);
    // Wall head to eave tip: the overhang, and the shade under it.
    roofPlane(HZ, HZ + EAVE_OUT, sz);
    // The fascia that closes the eave, and the gutter board behind it
    // that page 04 says drains to the pond.
    const tipY = EAVE_TIP;
    const f = box(HX * 2 + EAVE_OUT * 2, 0.16, 0.07, shade(hx(P.wood), -0.12), 0, tipY - 0.09, sz * (HZ + EAVE_OUT));
    group.add(f); shell.push(f);
  }
  // The two gable ends, as a stepped run of boards following the rake.
  for (const sx of [-1, 1]) {
    const boards: Piece[] = [];
    const STEPS = 9;
    for (let i = 0; i < STEPS; i++) {
      const z0 = -HZ + (HZ * 2 * i) / STEPS;
      const z1 = -HZ + (HZ * 2 * (i + 1)) / STEPS;
      const top = RIDGE - Math.min(Math.abs(z0), Math.abs(z1)) * SLOPE - 0.08;
      boards.push({ w: 0.09, h: top - PLATE, d: z1 - z0, x: sx * (HX - 0.045), y: (top + PLATE) / 2, z: (z0 + z1) / 2 });
    }
    const gable = new THREE.Group();
    const before = gable.children.length;
    scatter(gable, P.wall, boards);
    group.add(gable);
    for (let i = before; i < gable.children.length; i++) shell.push(gable.children[i] as THREE.Mesh);
    for (const sz of [-1, 1]) {
      const len = Math.hypot(HZ, RIDGE - PLATE);
      const barge = box(0.13, 0.15, len, shade(hx(P.wood), -0.1), sx * (HX - 0.045), (RIDGE + PLATE) / 2 - 0.02, (sz * HZ) / 2);
      barge.rotation.x = -sz * SLOPE_ANGLE;
      group.add(barge); shell.push(barge);
    }
  }

  /**
   * The hisashi: the lower pent roof page 04 asks for over the verandah,
   * hung off the east wall below the main eave.
   *
   * It sits under `ceilingY`, so the camera groups it with the east wall
   * and fades the two together — which is the behaviour that matters,
   * because the view this room is sold on is the one in from the pond.
   */
  {
    const OUT = 1.5;
    const inner = 2.3;
    const outer = 1.92;
    const angle = Math.atan((inner - outer) / OUT);
    const len = Math.hypot(OUT, inner - outer);
    const span = HZ - railFrom + 0.4;
    const eave = new THREE.Group();
    eave.position.set(HX + OUT / 2 - 0.05, (inner + outer) / 2, (railFrom + HZ) / 2);
    eave.rotation.z = angle;
    group.add(eave);
    const sheath = tex(len, 0.08, span, cedarDark, 0, 0, 0);
    eave.add(sheath); shell.push(sheath);
    const tiles = box(len, 0.04, span, mute(hx(P.panel), 0.5, -0.1), 0, 0.06, 0);
    eave.add(tiles); shell.push(tiles);
    const ribs: Piece[] = [];
    for (let z = -span / 2 + 0.3; z < span / 2; z += 0.6) {
      ribs.push({ w: len - 0.02, h: 0.08, d: 0.06, x: 0, y: -0.08, z });
    }
    const before = eave.children.length;
    scatter(eave, P.wood, ribs);
    for (let i = before; i < eave.children.length; i++) shell.push(eave.children[i] as THREE.Mesh);
    const fascia = box(0.06, 0.14, span, shade(hx(P.wood), -0.12), (len / 2) * 0.98, -0.02, 0);
    eave.add(fascia); shell.push(fascia);
    for (const bz of [railFrom + 0.6, HZ - 0.6]) {
      const br = box(0.85, 0.08, 0.09, P.wood, HX + 0.32, 1.86, bz);
      br.rotation.z = 0.42;
      group.add(br); shell.push(br);
    }
  }

  /**
   * Page 04 A07: a 1.6 x 3 m cedar footbridge with a fixed 1.05 m rail,
   * reaching the south bank, and a dry shoe platform inside the opening.
   *
   * Page 16: "keep walking route dry and separate from water". The
   * bridge is modelled and lit but carries no collider and sits outside
   * the player's bounds, so nobody is ever standing over the pond.
   */
  {
    const BW = 1.6, BL = POND_S - HZ;
    const bx = -3.3;
    const bridge = new THREE.Group();
    bridge.position.set(bx, 0, HZ + BL / 2);
    group.add(bridge);
    const boards: Piece[] = [];
    for (let i = 0; i < 11; i++) {
      boards.push({ w: BW, h: 0.07, d: BL / 11 - 0.012, x: 0, y: -0.035, z: -BL / 2 + (BL * (i + 0.5)) / 11 });
    }
    scatter(bridge, P.wood2, boards);
    for (const sx of [-1, 1]) {
      bridge.add(box(0.12, 0.16, BL, shade(hx(P.wood), -0.1), (sx * (BW - 0.16)) / 2, -0.15, 0));
      bridge.add(box(0.18, 1.4, 0.18, P.wood, (sx * BW) / 2, -0.7, -BL / 2 + 0.3));
      bridge.add(box(0.18, 1.4, 0.18, P.wood, (sx * BW) / 2, -0.7, BL / 2 - 0.3));
      const rail = railingRun(BL, 'z');
      rail.position.set((sx * BW) / 2, 0, 0);
      bridge.add(rail);
    }
    group.add(tex(1.7, 0.06, 0.75, cedar, bx, 0.03, HZ - 0.52));
    group.add(box(1.74, 0.03, 0.79, shade(hx(P.wood), -0.14), bx, 0.005, HZ - 0.52));
  }

  /* ---------------------------- furniture ----------------------------- */

  const lamp = theme.light.lantern;
  /** Floor furniture stands on the mat, not through it. */
  const ON_MAT = MAT;

  // F01: the tea prep counter, north left, as page 05 places it.
  place(teaPrepCounter(cedar, stoneTex), -3.4, -3.52);
  add(-3.4, 0.45, -3.52, 2.1, 0.9, 0.65);
  // F02: two display shelves along the north wall, one in each of the
  // tea prep and tea service zones.
  const shelfX = [-1.0, 1.5];
  const shelfZ = -3.7;
  for (const sx of shelfX) {
    place(displayShelf(cedar), sx, shelfZ);
    add(sx, 0.9, shelfZ, 1.25, 1.8, 0.35);
  }

  // F03 and F04: four raised desks against the east glazing, each with
  // its chair. Page 05 forbids building the chair as a separate asset,
  // so one call puts both down on the seat anchor the layout names.
  const pondZ = [-3.3, -2.35, -1.4, -0.45];
  for (const z of pondZ) {
    place(pondDesk(cedar), 4.575, z, Math.PI / 2);
    add(4.575, 0.375, z, 0.6, 0.75, 0.95);
    place(standardChair(cedar), 4.025, z, Math.PI / 2);
  }

  // F05 and F06: the two low shared tables and their six zabuton, pink
  // and teal alternating as page 05 asks.
  const sharedSeats: [number, number, number, boolean][] = [
    [-1.7, -1.1, 0, false], [-0.9, -1.1, 0, true], [-1.3, 0.26, Math.PI, false],
    [0.2, -1.1, 0, true], [1.0, -1.1, 0, false], [0.6, 0.26, Math.PI, true],
  ];
  for (const tx2 of [-1.3, 0.6]) {
    place(lowSharedTable(cedar), tx2, -0.45, 0, ON_MAT);
    add(tx2, 0.2 + ON_MAT, -0.45, 1.5, 0.35, 0.75);
  }
  for (const [sx, sz, sry, teal] of sharedSeats) place(zabuton(teal), sx, sz, sry, ON_MAT);

  // F07 and F11: the lounge corner — two floor chairs either side of
  // the low tea table, in the bay behind the west screens.
  place(loungeChair(), -3.9, -0.9, 0, ON_MAT);
  place(loungeChair(), -3.9, 0.9, Math.PI, ON_MAT);
  place(lowTeaTable(cedar), -3.9, 0, 0, ON_MAT);
  add(-3.9, 0.2 + ON_MAT, 0, 0.8, 0.35, 0.5);

  // F08: two verandah sets, each turned to the rail.
  const verandahZ = [1.9, 3.1];
  for (const vz of verandahZ) {
    place(verandahSet(cedar), 4.25, vz);
    add(4.25, 0.375, vz, 0.75, 0.75, 0.55);
  }

  // F09, F06 and F12: four quiet desks along the south wall, a zabuton
  // in front of each and two shoji dividers between them.
  const quietX = [-1.875, -0.625, 0.625, 1.875];
  for (const [i, qx] of quietX.entries()) {
    place(quietDesk(cedar), qx, 3.605, Math.PI, ON_MAT);
    add(qx, 0.175 + ON_MAT, 3.605, 1.15, 0.35, 0.52);
    place(zabuton(i % 2 === 1), qx, 3.085, 0, ON_MAT);
  }
  for (const dx of [-1.25, 1.25]) {
    const div = screenDivider(paperTex);
    place(div.group, dx, 3.5, Math.PI / 2, ON_MAT);
    flat.push(div.paper);
    add(dx, 0.675 + ON_MAT, 3.5, 0.04, 1.35, 0.95);
  }

  // F10: the shoe cabinet at the entry, facing into the room, with its
  // row of indoor slippers on the deck beside it.
  place(shoeCabinet(cedar), -4.72, 2.9, Math.PI / 2);
  add(-4.72, 0.4, 2.9, 0.34, 0.8, 1.6);

  /* ------------------------------- props ------------------------------ */

  // P01 and P02: the matcha set and the tetsubin, on the prep counter.
  place(matchaSet(), -4.12, -3.49, 0, 0.9);
  place(kettle(), -2.85, -3.49, 0, 0.9);

  // P03: eight closed canisters, four to a shelf, on the two lower
  // boards. Page 07 allows green tea names only and forbids drawn text,
  // so each label is a cream band with an ink rule and no word on it.
  for (const sx of shelfX) {
    for (const [i, ox] of [-0.42, -0.14, 0.14, 0.42].entries()) {
      place(canister(), sx + ox, shelfZ, 0, i < 2 ? 0.815 : 1.135);
    }
  }
  // P04: six trays — two on the counter, two on each shelf.
  // On the counter's open middle. At x -1.9 it was past the counter's east
  // end (-2.35) and hung in the air beside the display shelf.
  place(teaTray(cedar), -3.5, -3.45, 0.1, 0.9);
  place(teaTray(cedar), -4.3, -3.61, -0.06, 0.9);
  for (const sx of shelfX) {
    place(teaTray(cedar), sx - 0.26, shelfZ, 0, 1.455);
    place(teaTray(cedar), sx + 0.26, shelfZ, 0.04, 1.775);
  }
  // P05: eighteen cup and saucer sets, six shallow bowls and eight
  // pairs of chopsticks. Most of the service lives on the shelves; a
  // handful are out on the tables, upright and level as page 07 asks.
  for (const sx of shelfX) {
    for (const ox of [-0.4, -0.13, 0.14, 0.41]) place(teaCup(), sx + ox, shelfZ, 0, 1.455);
    for (const ox of [-0.3, 0.0, 0.3]) place(teaBowl(), sx + ox, shelfZ - 0.03, 0, 1.775);
  }
  for (const [cx, cz, cy] of [
    [4.25, 1.9, 0.75], [4.25, 3.1, 0.75],
    [-4.02, 0.1, 0.35 + ON_MAT], [-3.78, -0.1, 0.35 + ON_MAT],
    [-1.3, -0.45, 0.35 + ON_MAT], [0.6, -0.45, 0.35 + ON_MAT],
  ] as [number, number, number][]) place(teaCup(), cx, cz, 0, cy);
  const sticks: Piece[] = [];
  for (let i = 0; i < 8; i++) {
    for (const d of [-0.012, 0.012]) {
      sticks.push({ w: 0.009, h: 0.009, d: 0.22, x: shelfX[1]! - 0.1 + i * 0.028 + d * 0.3, y: 1.81, z: shelfZ + 0.04 + d });
    }
  }
  scatter(group, mute(hx(P.wood2), 0.6, 0.06), sticks);

  /**
   * P06: eighteen study kits, one per seat.
   *
   * Every kit is merged into the room's few kit meshes rather than
   * built as eighteen little groups: a notebook, a pen and a book is
   * six boxes, and six times eighteen is a hundred draw calls for
   * something nobody looks at directly. Page 07 also asks for at least
   * 60% of each desk left clear, so the kit sits to one side of the
   * seat and never over the marker.
   */
  const kitPaper: Piece[] = [];
  const kitCloth: Piece[] = [];
  const kitSpine: Piece[] = [];
  const kitInk: Piece[] = [];
  const kitMetal: Piece[] = [];
  const kitBoard: Piece[] = [];
  const kitEdge: Piece[] = [];
  const kitAt = (x: number, y: number, z: number, ry: number, withBook: boolean): void => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const at = (ox: number, oz: number): [number, number] => [x + ox * c + oz * s, z - ox * s + oz * c];
    const put = (list: Piece[], w: number, h: number, d: number, ox: number, oy: number, oz: number): void => {
      const [px, pz] = at(ox, oz);
      list.push({ w: c * c > 0.5 ? w : d, h, d: c * c > 0.5 ? d : w, x: px, y: y + oy, z: pz, ry });
    };
    put(kitCloth, 0.19, 0.006, 0.25, 0, 0.003, 0);
    put(kitPaper, 0.184, 0.013, 0.244, 0, 0.012, 0);
    put(kitSpine, 0.013, 0.017, 0.25, -0.089, 0.008, 0);
    put(kitInk, 0.011, 0.009, 0.14, 0.053, 0.023, -0.018);
    put(kitMetal, 0.009, 0.008, 0.028, 0.053, 0.023, 0.057);
    if (withBook) {
      put(kitBoard, 0.14, 0.028, 0.2, 0.2, 0.014, 0.035);
      put(kitEdge, 0.129, 0.023, 0.188, 0.204, 0.015, 0.035);
    }
  };
  const TOP_LOW = 0.35 + ON_MAT;
  const kitPlan: [number, number, number, number, boolean][] = [
    ...pondZ.map((z, i): [number, number, number, number, boolean] => [4.47, 0.75, z, Math.PI / 2, i % 2 === 0]),
    [-1.65, TOP_LOW, -0.7, 0, true], [-0.95, TOP_LOW, -0.7, 0, false],
    [-1.35, TOP_LOW, -0.2, Math.PI, false],
    [0.25, TOP_LOW, -0.7, 0, false], [0.95, TOP_LOW, -0.7, 0, true],
    [0.55, TOP_LOW, -0.2, Math.PI, false],
    [-3.9, TOP_LOW, -0.14, 0, false], [-3.9, TOP_LOW, 0.14, Math.PI, true],
    ...verandahZ.map((z, i): [number, number, number, number, boolean] => [4.15, 0.75, z, Math.PI / 2, i === 1]),
    ...quietX.map((x, i): [number, number, number, number, boolean] => [x, TOP_LOW, 3.54, Math.PI, i % 2 === 1]),
  ];
  for (const [kx, ky, kz, kry, bk] of kitPlan) kitAt(kx, ky, kz, kry, bk);
  scatter(group, P.paper, kitPaper);
  scatter(group, P.textile2, kitCloth);
  scatter(group, shade(hx(P.textile2), -0.18), kitSpine);
  scatter(group, P.shadow, kitInk);
  scatter(group, P.metal, kitMetal);
  scatter(group, P.wood2, kitBoard);
  scatter(group, P.paper, kitEdge);

  /* ------------------------- lanterns and light ----------------------- */

  /**
   * P07 and page 14's paper pendants: four 28 cm shades on two tie
   * beams, at 0.42. Page 14 forbids a visible flame inside the paper,
   * so the shade is a translucent box lit from the point light beside
   * it and carries no emissive core of its own.
   */
  for (const bz of [-1.6, 1.6]) wall(tex(HX * 2 - 0.28, 0.13, 0.16, cedarDark, 0, 2.66, bz));
  for (const [lx, lz] of [[-2.6, -1.6], [1.0, -1.6], [-2.6, 1.6], [1.0, 1.6]] as [number, number][]) {
    const lan = shojiLantern(paperTex, 0.26);
    lan.group.position.set(lx, 2.6, lz);
    group.add(lan.group);
    lampShades.push(lan.shade);
    flat.push(lan.shade);
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.42 * 1.8, 4.0, 1.6);
    light.position.set(lx, 2.15, lz);
    group.add(light);
    lights.push(light);
  }

  /**
   * Page 14's tea counter light: two fixtures at 0.45 over the prep
   * counter, on one point light between them.
   *
   * Two emitters and two lights is two shadow-free pools overlapping in
   * the same half-metre, and this project's own rules are firm that
   * point lights are the expensive ones. Both housings page 14 asks for
   * are modelled; the light they throw is one.
   */
  for (const cx of [-4.0, -2.8]) {
    group.add(box(0.28, 0.08, 0.15, P.metal, cx, 1.84, -3.8));
    const sh = box(0.24, 0.05, 0.12, P.warm, cx, 1.79, -3.8);
    group.add(sh);
    lampShades.push(sh);
  }
  {
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.45 * 1.7, 3.1, 1.6);
    light.position.set(-3.4, 1.6, -3.5);
    group.add(light);
    lights.push(light);
  }

  /**
   * Page 14's desk lamps: four low-profile fixtures at 0.36, one per
   * pond-view desk, "do not block pond view" — so each is a flat shade
   * on a short arm at the back corner of its desk, under eye level.
   * As with the counter, the four housings are modelled and the pool
   * they cast is one light over the run.
   */
  for (const z of pondZ) {
    group.add(cyl(0.05, 0.065, 0.015, 10, P.metal, 4.79, 0.758, z - 0.33));
    group.add(cyl(0.011, 0.011, 0.2, 8, P.metal, 4.79, 0.865, z - 0.33));
    const sh = box(0.19, 0.032, 0.095, P.warm, 4.7, 0.965, z - 0.33);
    sh.rotation.z = 0.3;
    group.add(sh);
    lampShades.push(sh);
    group.add(box(0.2, 0.028, 0.105, P.metal, 4.71, 0.99, z - 0.33));
  }
  {
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.36 * 2.0, 3.6, 1.6);
    light.position.set(4.45, 1.0, -1.9);
    group.add(light);
    lights.push(light);
  }

  /* ------------------------- outside the rail ------------------------- */

  // P08: the wind chime, under the verandah eave. Page 13 AN08 swings
  // it 3-7 degrees over 2.5 s and strikes it at most once every 25-60 s.
  const chime = windChime();
  chime.group.position.set(6.05, 1.9, 2.5);
  group.add(chime.group);

  // P09: twelve bamboo stems in three clumps, rooted behind the stone
  // border and never on the deck.
  const bamboo: THREE.Group[] = [];
  for (const [bx, bz, n, sd] of [
    [-11.4, -2.8, 4, 11], [-11.8, 3.0, 4, 29], [2.6, -11.2, 4, 53],
  ] as [number, number, number, number][]) {
    const clump = bambooClump(n, sd);
    clump.position.set(bx, bankY, bz);
    group.add(clump);
    bamboo.push(clump);
  }

  // P10: one flowering cherry on the south bank, by the end of the
  // bridge. Page 02 forbids oversized blossom; these are many small
  // clusters, not three pink spheres.
  const cherry = cherryTree();
  cherry.position.set(-7.4, bankY, 8.8);
  group.add(cherry);

  // P12: two stone lanterns, five lily pads, a recirculation spout and
  // the river stones already heaped along the edging.
  place(stoneLantern(stoneTex), -8.2, 7.8, 0.4, bankY);
  place(stoneLantern(stoneTex), 8.3, -7.3, -0.6, bankY);
  const LILY = 0x638a61;
  for (const [px, pz, r] of [
    [-7.2, -5.3, 0.4], [-6.5, -4.3, 0.32], [7.1, 4.0, 0.38], [7.8, 4.9, 0.28], [-1.6, 5.6, 0.35],
  ] as [number, number, number][]) {
    const pad = cyl(r, r, 0.03, 12, LILY, px, WATER_Y + 0.015, pz);
    group.add(pad);
    flat.push(pad);
    group.add(cyl(r * 0.26, r * 0.26, 0.032, 8, shade(hx(LILY), -0.14), px + r * 0.5, WATER_Y + 0.016, pz));
  }
  // The spout: a bamboo pipe off the north bank with a thin fixed stream.
  const spoutX = 2.2;
  const spoutZ = POND_N + 1.0;
  group.add(cyl(0.065, 0.065, 1.2, 10, mute(hx(P.leaf), 0.8, 0.1), spoutX, bankY + 0.6, spoutZ - 0.3));
  const pipe = cyl(0.055, 0.055, 0.75, 10, mute(hx(P.leaf), 0.8, 0.08), spoutX, bankY + 1.05, spoutZ + 0.1);
  pipe.rotation.x = Math.PI / 2.6;
  group.add(pipe);
  const stream = cyl(0.017, 0.025, bankY + 0.92 - WATER_Y, 8, P.cool, spoutX, (bankY + 0.92 + WATER_Y) / 2, spoutZ + 0.4);
  (stream.material as THREE.Material).transparent = true;
  (stream.material as THREE.Material).opacity = 0.5;
  group.add(stream);
  flat.push(stream);
  const splash = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.62, 16),
    new THREE.MeshBasicMaterial({ color: P.cool, transparent: true, opacity: 0.4, depthWrite: false })
  );
  splash.rotation.x = -Math.PI / 2;
  splash.position.set(spoutX, WATER_Y + 0.012, spoutZ + 0.4);
  splash.renderOrder = -1;
  group.add(splash);
  flat.push(splash);

  /**
   * P11: six koi, 35-55 cm, in the three patterns page 08 names.
   *
   * Page 12 AN02 puts them on smooth curved paths at 0.15-0.35 m/s,
   * clear of each other and of the pier footprints. Each swims its own
   * rounded circuit around the deck, so none of them ever crosses under
   * the building and the paths cannot intersect.
   */
  const koi: { node: THREE.Group; tail: THREE.Group; a: number; bz: number; w: number; phase: number }[] = [];
  const KOI_SPEC: [number, number, number][] = [
    [0.52, KOI_CREAM, KOI_ORANGE],
    [0.44, KOI_ORANGE, KOI_CREAM],
    [0.38, KOI_CREAM, KOI_BLACK],
    [0.5, KOI_ORANGE, KOI_BLACK],
    [0.35, KOI_CREAM, KOI_ORANGE],
    [0.47, KOI_BLACK, KOI_CREAM],
  ];
  for (const [i, [len, body, patch]] of KOI_SPEC.entries()) {
    const fish = koiFish(len, body, patch);
    // Under the surface, but shallow: the water is 0.45 m deep and the
    // koi have to read through it.
    fish.group.position.y = WATER_Y - 0.13;
    const holder = new THREE.Group();
    holder.add(fish.group);
    group.add(holder);
    flat.push(fish.group);
    koi.push({
      node: holder,
      tail: fish.tail,
      // The circuits clear the deck corner — a superellipse at 45
      // degrees sits at 0.84 of each half axis, so the inner fish still
      // passes outside (6, 4.5) — and stay inside the stone edging.
      a: 6.3 + i * 0.36,
      bz: 5.05 + i * 0.18,
      // 0.15-0.35 m/s over a circuit of roughly 2 pi r, as radians a
      // second; alternate directions so nobody tailgates.
      w: (i % 2 === 0 ? 1 : -1) * (0.021 + i * 0.004),
      phase: (i / KOI_SPEC.length) * Math.PI * 2,
    });
  }

  /* ------------------------------- the air ---------------------------- */

  const motes = makeDust(24, { x: 10, y: 2.0, z: 7 }, P.cool, 0.04, 0.16);
  group.add(motes);

  /**
   * AN05: cherry petals, one every 2-5 s, drifting and settling on the
   * pond rather than looping indoors forever.
   *
   * Twelve quads, recycled: page 12 is explicit that particles are
   * recycled beyond the mask and that counts are capped, and page 17
   * repeats it. Nothing here allocates after the scene has loaded.
   */
  const PETALS = 12;
  const petalGeo = new THREE.PlaneGeometry(0.1, 0.07);
  const petalMat = new THREE.MeshBasicMaterial({
    color: P.textile, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
  });
  const petals: { mesh: THREE.Mesh; t: number; life: number; x: number; z: number; drift: number; roll: number }[] = [];
  for (let i = 0; i < PETALS; i++) {
    const mesh = new THREE.Mesh(petalGeo, petalMat);
    mesh.visible = false;
    group.add(mesh);
    flat.push(mesh);
    petals.push({ mesh, t: -i * 0.8, life: 7 + Math.random() * 4, x: 0, z: 0, drift: 0, roll: 0 });
  }

  /* ---------------------- into the game's units ----------------------- */

  /**
   * Everything above is drawn in the spec's metres. The pavilion is set
   * down in the game larger than that — see TEAHOUSE_SCALE for why —
   * and the seats in shared/rooms.ts are already written in the scaled
   * units, so this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(TEAHOUSE_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(TEAHOUSE_SCALE);
    c.max.multiplyScalar(TEAHOUSE_SCALE);
  }
  // And a point light's reach is a distance in metres rather than a
  // transform: scaling moved the lamps apart but left each one lighting
  // the same small sphere.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= TEAHOUSE_SCALE;
    pl.intensity *= Math.pow(TEAHOUSE_SCALE, pl.decay);
  }

  /* ------------------------------ seats ------------------------------- */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /* ------------------------------ the loop ---------------------------- */

  let chimeStrike = 18 + Math.random() * 30;
  const tick = (t: number, dt: number): void => {
    // AN01: four overlapping wave bands at 0.7-1.9 s, summed in the
    // vertex shader. One uniform drives all of them, so the surface
    // costs a float a frame rather than a texture upload.
    (waterMat.uniforms['uTime'] as { value: number }).value = t;

    // AN02: six koi on their own circuits, tails at 1.2-2.0 Hz.
    for (const [i, k] of koi.entries()) {
      const a = t * k.w + k.phase;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // A rounded rectangle rather than a circle: it keeps every fish
      // in the ring of open water and out from under the deck.
      const px = k.a * Math.sign(c) * Math.sqrt(Math.abs(c));
      const pz = k.bz * Math.sign(s) * Math.sqrt(Math.abs(s));
      const nx = k.a * Math.sign(Math.cos(a + 0.05)) * Math.sqrt(Math.abs(Math.cos(a + 0.05)));
      const nz = k.bz * Math.sign(Math.sin(a + 0.05)) * Math.sqrt(Math.abs(Math.sin(a + 0.05)));
      k.node.position.set(px, Math.sin(t * 0.33 + i) * 0.04, pz - 1);
      k.node.rotation.y = Math.atan2(nx - px, nz - pz) - Math.PI / 2;
      k.tail.rotation.y = Math.sin(t * (1.2 + i * 0.14) * Math.PI * 2) * 0.42;
    }

    // AN03: the splash ring expanding 0.25 m over 1.3 s, on repeat,
    // with no sudden stop — it fades out as it grows.
    const sp = (t % 1.3) / 1.3;
    const r = 0.42 + sp * 0.46;
    splash.scale.set(r, r, 1);
    (splash.material as THREE.MeshBasicMaterial).opacity = 0.34 * (1 - sp) * (1 - sp);

    // AN04: 1.5-3 degrees of sway, independent 5-8 s cycles, base fixed
    // and the tips moving most — which is why the clump pivots about
    // its foot rather than translating.
    for (const [i, clump] of bamboo.entries()) {
      const period = 5.4 + i * 1.1;
      const amp = (1.6 + i * 0.5) * (Math.PI / 180);
      clump.rotation.z = Math.sin((t / period) * Math.PI * 2 + i * 2.1) * amp;
      clump.rotation.x = Math.cos((t / period) * Math.PI * 2 + i) * amp * 0.6;
    }

    // AN05: one petal every 2-5 s, 10 degrees a second of roll,
    // settling on the pond. Each slot respawns itself; nothing is
    // allocated here.
    for (const [i, p] of petals.entries()) {
      p.t += dt;
      if (p.t < 0) continue;
      if (p.t > p.life) {
        p.t = 0;
        p.life = 7 + ((i * 2.7) % 4);
        p.x = -8.8 + ((i * 3.1) % 5);
        p.z = 7.8 + ((i * 1.9) % 4) - 2;
        p.drift = 0.2 + ((i * 0.37) % 0.3);
        p.roll = (i % 2 === 0 ? 1 : -1) * (10 * Math.PI) / 180;
        p.mesh.visible = true;
      }
      const fall = p.t / p.life;
      const y = bankY + 4.2 - fall * (4.2 + bankY - WATER_Y);
      p.mesh.position.set(
        p.x + Math.sin(p.t * 1.3 + i) * 0.5 + p.drift * p.t,
        Math.max(WATER_Y + 0.02, y),
        p.z + Math.cos(p.t * 0.9 + i) * 0.35
      );
      // Settled: lie flat on the water rather than keep tumbling.
      const landed = y <= WATER_Y + 0.02;
      p.mesh.rotation.set(landed ? -Math.PI / 2 : p.t * p.roll, p.t * 0.6, landed ? 0 : p.t * p.roll * 0.6);
    }

    // AN08: 3-7 degrees over 2.5 s, and a strike at most once every
    // 25-60 s — the swing is continuous, the sound event is not.
    chime.swing.rotation.z = Math.sin((t / 2.5) * Math.PI * 2) * (5 * Math.PI) / 180;
    chime.swing.rotation.x = Math.cos((t / 2.9) * Math.PI * 2) * (3.5 * Math.PI) / 180;
    if (t > chimeStrike) {
      chimeStrike = t + 25 + Math.random() * 35;
      chime.group.userData['struck'] = t;
    }
  };

  return {
    group: root,
    colliders,
    seats,
    lampShades,
    lights,
    dust: motes,
    shell,
    glaze,
    /*
     * Under everything the roof is made of and over everything the
     * walls are.
     *
     * game.ts groups a shell piece as ceiling when its *lowest* point
     * is above this line. Every wall, post and screen in this room
     * starts at the deck, so no positive value can sweep one into the
     * ceiling group; the lowest thing in the roof assembly is the
     * rafter run at the eave, about 2.0 m up in the spec's metres.
     * 1.85 x the scale sits between the two, which is what lets the
     * camera lift over the ridge and look down through the roof while
     * the four walls stay where they are.
     */
    ceilingY: 2.2 * TEAHOUSE_SCALE,
    tick,
  };
}
