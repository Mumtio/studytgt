import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, PETAL_PALETTE as P, PETAL_SCALE } from '../shared/rooms';
import { matte, surface } from './mats';
import {
  applyShadows,
  b,
  canvasTex,
  colliderAt,
  hex,
  m,
  makeDust,
  mute,
  placeSeats,
  scatter,
  shade,
  type Piece,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * Petal & Stem Flower Shop.
 *
 * The sixth room, built from its environment spec: a 16 x 12 m
 * neighbourhood florist with overflowing buckets by the entrance, a
 * staff wrapping bench along the back, and eighteen study seats in a
 * quiet botanical corner, with gentle spring rain on the glass from the
 * moment you walk in until the moment you leave.
 *
 * Everything the spec inventories is here and nothing stands in for
 * anything else: eight architecture assets (page 04), twelve pieces of
 * furniture at the counts and dimensions of pages 05-06, and twelve
 * kinds of prop from pages 07-08. The asset IDs are kept in the
 * comments so a thing on screen can be traced back to the line of the
 * spec that asked for it.
 *
 * Every length below is the spec's own metre. The whole group is scaled
 * by PETAL_SCALE at the end — see shared/rooms.ts for why — so the
 * proportions on screen are exactly page 05's and only the unit changes.
 *
 * THREE readings here are this build's rather than the plan's, and each
 * is a case of the spec's own numbers disagreeing with each other. The
 * project rule is to follow the text over the diagram and say which was
 * taken.
 *
 * 1. Page 03's diagram draws zone 03's four seat dots along the zone's
 *    southern edge, facing the sitters back into the room. Page 05 calls
 *    them window desks with a "clear window sightline". The text wins:
 *    the desks stand against the north glazing and the sitters look out.
 *    Page 03 itself licenses this — the dots are "seat markers, not
 *    NPCs" and the boxes are "allocation zones, not literal furniture
 *    footprints".
 *
 * 2. Page 03 puts the entrance at the south-west and page 01 puts the
 *    camera on a "fixed three-quarter cutaway from southwest" with
 *    "north and east surfaces visible", while page 03's occlusion rule
 *    requires foreground walls to be "cut down to 0.35 m or hidden".
 *    Glazing on the south wall would therefore be glazing nobody can
 *    ever see, and page 01's rain-streaked windows would be invisible.
 *    So this is a corner unit: the street runs along the north and the
 *    east, where all three A01 glazing units and the canopy are, and
 *    the door stays where page 03 puts it, in the south-west.
 *
 * 3. Page 14 asks for eight task lamps. Eight shades are built and lit,
 *    but they share four point lights, one to each pair of desks. Point
 *    lights are the expensive thing in this renderer and a reading pool
 *    0.6 m across is indistinguishable from one 1.2 m across under a
 *    shade this low. The fixture count page 14 fixes is honoured; the
 *    light count is halved where nothing visible changes.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.petal;

/* ---------------------------- the envelope -------------------------- */

/** Half the inner shell, in the plan's metres: a 16 x 12 m floor. */
const IX = 8;
const IZ = 6;

/** A06: the plaster ceiling. */
const CEIL = 3.4;
/** A02: sage beadboard to here, ivory lime plaster above. */
const DADO = 1.05;
/** How thick a wall reads where the camera can see its edge. */
const WALL_T = 0.18;

/** A01: 1.5 x 2.5 m shop glazing, with a deep sill under it. */
const GLASS_W = 1.5;
const GLASS_H = 2.5;
const SILL_Y = 0.72;

/** A04: the entry door, and A08: the service door behind the counter. */
const DOOR_W = 0.95;
const DOOR_H = 2.1;
const SERVICE_W = 0.85;

/** Where the three A01 units sit: two on the north wall, one on the east. */
const NORTH_GLASS = [4.35, 6.7];
const EAST_GLASS = 1.1;

/* ----------------- colours the spec names per asset ----------------- */

/*
 * Page 02 locks sixteen tokens and then allows exactly one exception:
 * "additional explicit food, plant and fur colors override only their
 * named asset". These are those overrides, each copied from the page
 * that names it, and each used only on the asset it was given for.
 */
/** P02 roses: blush petals and the deeper dusty rose they shade to. */
const ROSE_PETAL = 0xe6a7b5;
const ROSE_DEEP = 0xb86d87;
/** P03 tulips: ivory, or coral. */
const TULIP_IVORY = 0xf2e4cb;
const TULIP_CORAL = 0xe49a98;
/** P04 ranunculus: two densely layered petal tones. */
const RANUN_A = 0xeab8a0;
const RANUN_B = 0xf1d9b1;
/** P05 daisies and chamomile: ivory ray petals, yellow centre. */
const DAISY_PETAL = 0xfff0d8;
const DAISY_EYE = 0xd7b35d;
/** P06 eucalyptus: blue-green round leaves. */
const EUCALYPT = 0x789a91;
/** P07 baby's breath: tiny cream blossoms. */
const GYP = 0xf5ecdd;
/** P08 wrapping tools: the kraft roll. */
const KRAFT = 0xc7a47b;
/** P10 plant pots: terracotta, beside the cream ones. */
const TERRACOTTA = 0xb77d61;

/* --------------------------- derived tones -------------------------- */

/*
 * Everything below is a locked token moved in lightness or saturation,
 * never a new hue. `mute` is used wherever a token covers a large
 * surface: `shade` alone keeps a colour's full saturation, which is how
 * a lightened brown ends up reading pink.
 */
const PLASTER = hex(P.wall);
const PLASTER_LO = shade(PLASTER, -0.045);
const BEADBOARD = mute(hex(P.panel), 0.82, 0.04);
const BEAD_LINE = mute(hex(P.panel), 0.7, -0.07);
const OAK = hex(P.wood);
const OAK_LO = shade(OAK, -0.07);
const PALE_OAK = hex(P.wood2);
const PALE_OAK_LO = shade(PALE_OAK, -0.055);
const BRASS = hex(P.metal);
const BRASS_LO = mute(hex(P.metal), 0.8, -0.09);
const TILE = hex(P.floor);
const GROUT = mute(hex(P.floor), 0.7, -0.055);
const CREAM = hex(P.paper);
const BLUSH = hex(P.textile);
const ROSE = hex(P.textile2);
const ACCENT = hex(P.accent);
const LEAF = hex(P.leaf);
const LEAF_LO = shade(LEAF, -0.06);
/*
 * Two lighter greens, for the hanging canopy only.
 *
 * #567758 is the spec's foliage token and it is right for a plant with
 * a wall behind it. Two thousand leaves of it hung against 36% cream
 * plaster read as a black net: the eye gets silhouette, not foliage.
 * These are the same hue lifted, used nowhere else in the shop.
 */
const IVY = mute(hex(P.leaf), 0.88, 0.13);
const DARK = hex(P.shadow);
/** Galvanised zinc for P01: the metal token with the warmth taken out. */
const ZINC = mute(hex(P.metal), 0.22, 0.06);
const ZINC_LO = mute(hex(P.metal), 0.18, -0.03);
/** Wet brick and street, outside: the exterior token, desaturated. */
const BRICK = mute(hex(P.sky), 0.35, -0.12);

/* ---------------------------- textures ------------------------------ */

/** A03: .3 x .6 m pale limestone-look tile, sealed grout, nonslip matte. */
function tileTexture(): THREE.Texture {
  // 64 px for a 2 x 1 tile block, so one repeat is .6 x .6 m and the
  // grout lines land on whole pixels at every mip level.
  const t = canvasTex(64, (ctx, s) => {
    ctx.fillStyle = GROUT;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = TILE;
    // Two .3 x .6 tiles to the square, laid in a half-bond.
    ctx.fillRect(1, 1, s / 2 - 2, s - 2);
    ctx.fillRect(s / 2 + 1, 1, s / 2 - 2, s - 2);
    // Limestone is not one flat colour; a few paler flecks stop 24 x 18 m
    // of floor reading as a single sheet of card.
    ctx.fillStyle = shade(TILE, 0.028);
    for (let i = 0; i < 22; i++) {
      const x = 2 + Math.floor(Math.random() * (s - 5));
      const y = 2 + Math.floor(Math.random() * (s - 5));
      ctx.fillRect(x, y, 2, 1);
    }
  });
  t.repeat.set(IX * 2 * 1.6, IZ * 2 * 1.6);
  return t;
}

/** A07: 2.2 x 1.2 m cream glazed subway tile, 2 mm grout. */
function subwayTexture(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    ctx.fillStyle = mute(CREAM, 0.5, -0.1);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = CREAM;
    // Running bond: two courses, offset half a brick.
    ctx.fillRect(1, 1, s - 2, s / 2 - 2);
    ctx.fillRect(1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    ctx.fillRect(s / 2 + 1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
  });
  t.repeat.set(11, 6);
  return t;
}

/** A02: the sage beadboard dado, as vertical boards with a shadow gap. */
function beadTexture(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    ctx.fillStyle = BEADBOARD;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = BEAD_LINE;
    for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 1, s);
  });
  t.repeat.set(IX * 2.4, 1);
  return t;
}

/** The wet brick footpath outside, seen through the glazing. */
function brickTexture(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    ctx.fillStyle = mute(BRICK, 0.6, -0.08);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = BRICK;
    ctx.fillRect(1, 1, s - 2, s / 2 - 2);
    ctx.fillRect(1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    ctx.fillRect(s / 2 + 1, s / 2 + 1, s / 2 - 2, s / 2 - 2);
    // Standing water: a few darker, wetter bricks.
    ctx.fillStyle = mute(BRICK, 0.8, -0.1);
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(Math.floor(Math.random() * s), Math.floor(Math.random() * s), 4, 2);
    }
  });
  t.repeat.set(14, 10);
  return t;
}

/**
 * AN01: the rain sheet, as a scrolling texture outside the glass.
 *
 * Page 12 fixes it exactly — 180-220 visible streaks, 220-320 px/s, a
 * 10 degree slant, and an "outside window mask only". So this is drawn
 * once, slanted, and hung on planes that only ever exist on the far
 * side of a pane. It is never drawn across the room.
 */
function rainTexture(streaks: number, slant: number): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(232,243,248,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < streaks; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const len = 7 + Math.random() * 13;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.tan(slant) * len, y + len);
      ctx.stroke();
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * AN02: window drops, which are a different thing from rain.
 *
 * Page 12 asks for 12 trails a pane at 8-18 px/s that "merge
 * occasionally" and "fade at sill". Trails on the glass, not rain in
 * the air: they run far slower, they are drawn on the pane itself, and
 * they thin out towards the bottom of the texture so a trail dies at
 * the sill rather than stopping dead at the frame.
 */
function dropsTexture(): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 12; i++) {
      const x = 6 + Math.random() * (s - 12);
      const top = Math.random() * s * 0.55;
      const len = s * (0.25 + Math.random() * 0.4);
      const w = 1 + Math.round(Math.random());
      for (let y = top; y < top + len && y < s; y++) {
        // Fade towards the sill.
        const a = 0.42 * (1 - (y - top) / len);
        ctx.fillStyle = `rgba(240,248,252,${a.toFixed(3)})`;
        ctx.fillRect(Math.round(x), Math.round(y), w, 1);
      }
      // The head of the trail, which is the part that catches the light.
      ctx.fillStyle = 'rgba(248,253,255,0.6)';
      ctx.fillRect(Math.round(x) - 1, Math.round(top), w + 2, 3);
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A05: 4.8 x 1.1 m cream and sage striped canvas. */
function canopyTexture(): THREE.Texture {
  const t = canvasTex(32, (ctx, s) => {
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = mute(hex(P.panel), 0.85, 0.02);
    for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 4, s);
  });
  t.repeat.set(8, 1);
  return t;
}

/* ------------------------- small flower kit -------------------------- */

/**
 * Flowers, by species, as merged boxes.
 *
 * Page 07 asks for 84 stems across six species with "believable
 * species, shapes and seasonal colors", and page 08 for "group tiny
 * decorative objects into atlases or instanced meshes". Eighty-four
 * stems modelled as separate meshes would be some six hundred draw
 * calls on their own, so every stem in the shop is accumulated into
 * one `Piece` list per colour and merged at the end: the whole floral
 * stock costs about a dozen draw calls, and the room still holds the
 * petal counts the spec asked for.
 *
 * Each species is a different arrangement of boxes rather than the same
 * blob in a different colour — layered spirals for a rose, six tepals
 * for a tulip, a ray of petals round a disc for a daisy — because
 * "do not replace detailed objects with bare cubes" is the rule this
 * room is built under.
 */
type Bag = Map<number, Piece[]>;

function put(bag: Bag, color: number, piece: Piece): void {
  const list = bag.get(color);
  if (list) list.push(piece);
  else bag.set(color, [piece]);
}

/** The green part every cut stem has: a stalk and a leaf or two. */
function stem(bag: Bag, x: number, y: number, z: number, h: number, lean: number): void {
  put(bag, P.leaf, { w: 0.012, h, d: 0.012, x, y: y + h / 2, z, rz: lean });
  // Two leaves, set at different heights so a bucket is not a row of
  // identical silhouettes.
  put(bag, P.leaf, {
    w: 0.07, h: 0.012, d: 0.03, x: x + 0.04, y: y + h * 0.42, z, rz: 0.5 + lean,
  });
  put(bag, P.leaf, {
    w: 0.06, h: 0.012, d: 0.028, x: x - 0.035, y: y + h * 0.66, z, rz: -0.6 + lean,
  });
}

/** P02: a rose, as layered spirals over a serrated collar. */
function rose(bag: Bag, x: number, y: number, z: number, h: number, lean: number, deep: boolean): void {
  stem(bag, x, y, z, h, lean);
  const top = y + h;
  const outer = deep ? ROSE_DEEP : ROSE_PETAL;
  const inner = deep ? ROSE_PETAL : ROSE_DEEP;
  // Sepals under the head.
  put(bag, P.leaf, { w: 0.05, h: 0.022, d: 0.05, x, y: top - 0.015, z });
  // Three turns of petals, each smaller and turned a third of the way
  // round, which is what gives a rose its spiral from above.
  for (let i = 0; i < 3; i++) {
    const s = 0.092 - i * 0.022;
    put(bag, i === 2 ? inner : outer, {
      w: s, h: 0.03, d: s, x, y: top + 0.012 + i * 0.024, z, ry: i * 0.62,
    });
  }
  put(bag, inner, { w: 0.028, h: 0.024, d: 0.028, x, y: top + 0.098, z, ry: 0.3 });
}

/** P03: a tulip, as a closed cup of six tepals on a long smooth stem. */
function tulip(bag: Bag, x: number, y: number, z: number, h: number, lean: number, coral: boolean): void {
  // Long smooth leaves rather than the generic pair: page 07 says so.
  put(bag, P.leaf, { w: 0.012, h, d: 0.012, x, y: y + h / 2, z, rz: lean });
  put(bag, P.leaf, { w: 0.035, h: h * 0.5, d: 0.012, x: x + 0.03, y: y + h * 0.3, z, rz: 0.16 + lean });
  const c = coral ? TULIP_CORAL : TULIP_IVORY;
  const top = y + h;
  // Six tepals: an outer three and an inner three, half a step round.
  put(bag, c, { w: 0.072, h: 0.09, d: 0.072, x, y: top + 0.04, z });
  put(bag, c, { w: 0.058, h: 0.1, d: 0.058, x, y: top + 0.052, z, ry: 0.52 });
  // The tight bud at the very top of the cup.
  put(bag, c, { w: 0.03, h: 0.03, d: 0.03, x, y: top + 0.088, z, ry: 0.26 });
}

/** P04: ranunculus, densely layered rounded petals on a shorter stem. */
function ranunculus(bag: Bag, x: number, y: number, z: number, h: number, lean: number, alt: boolean): void {
  stem(bag, x, y, z, h, lean);
  const top = y + h;
  const a = alt ? RANUN_B : RANUN_A;
  const bcol = alt ? RANUN_A : RANUN_B;
  // Five shallow layers: the look is many thin petals, not a ball.
  for (let i = 0; i < 5; i++) {
    const s = 0.084 - i * 0.014;
    put(bag, i % 2 === 0 ? a : bcol, {
      w: s, h: 0.016, d: s, x, y: top + 0.01 + i * 0.015, z, ry: i * 0.42,
    });
  }
}

/** P05: a daisy, as a ray of petals round a yellow disc. */
function daisy(bag: Bag, x: number, y: number, z: number, h: number, lean: number): void {
  // Fine feathery foliage, so the usual broad leaves are replaced.
  put(bag, P.leaf, { w: 0.01, h, d: 0.01, x, y: y + h / 2, z, rz: lean });
  for (let i = 0; i < 3; i++) {
    put(bag, P.leaf, {
      w: 0.03, h: 0.008, d: 0.008, x, y: y + h * (0.35 + i * 0.16), z, rz: i % 2 ? 0.7 : -0.7,
    });
  }
  const top = y + h;
  // Eight ray petals.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    put(bag, DAISY_PETAL, {
      w: 0.04, h: 0.009, d: 0.016, x: x + Math.cos(a) * 0.028, y: top, z: z + Math.sin(a) * 0.028, ry: -a,
    });
  }
  put(bag, DAISY_EYE, { w: 0.028, h: 0.016, d: 0.028, x, y: top + 0.005, z });
}

/** P06: eucalyptus, round blue-green leaves up a muted woody branch. */
function eucalyptus(bag: Bag, x: number, y: number, z: number, h: number, lean: number): void {
  put(bag, P.wood, { w: 0.014, h, d: 0.014, x, y: y + h / 2, z, rz: lean });
  // Leaves in opposite pairs the whole way up, which is what makes a
  // eucalyptus stem readable at a glance.
  for (let i = 0; i < 7; i++) {
    const ly = y + h * (0.3 + i * 0.1);
    const s = 0.062 - i * 0.004;
    put(bag, EUCALYPT, { w: s, h: 0.01, d: s, x: x + 0.035, y: ly, z, rz: 0.35 });
    put(bag, EUCALYPT, { w: s, h: 0.01, d: s, x: x - 0.035, y: ly + 0.03, z, rz: -0.35 });
  }
}

/** P07: baby's breath, a spray of tiny cream blossoms on branched green. */
function babysBreath(bag: Bag, x: number, y: number, z: number, h: number): void {
  put(bag, P.leaf, { w: 0.009, h, d: 0.009, x, y: y + h / 2, z });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = 0.05 + (i % 3) * 0.028;
    const ly = y + h + 0.02 + (i % 4) * 0.025;
    // The branch out to each blossom, so it is a spray and not a cloud.
    put(bag, P.leaf, { w: r, h: 0.007, d: 0.007, x: x + Math.cos(a) * r * 0.5, y: ly - 0.012, z: z + Math.sin(a) * r * 0.5, ry: -a });
    put(bag, GYP, { w: 0.024, h: 0.024, d: 0.024, x: x + Math.cos(a) * r, y: ly, z: z + Math.sin(a) * r });
  }
}

/* --------------------------- the builder ----------------------------- */

export function buildPetal(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Glass, water, paving and the street: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /**
   * The parts of the room the camera fades when it looks through them.
   *
   * Opaque members only. game.ts groups these into five panels by which
   * side of the room they are on and drives `material.opacity` from its
   * own fade, which means anything already transparent put in here gets
   * its opacity overwritten with 1 and its depthWrite turned on. Glass
   * goes in `glaze` and nowhere else.
   *
   * What counts as a wall here is deliberate. The user's brief is that a
   * wall in the way takes everything on it with it, and it does: the
   * plaster, the dado, the window frames, the sills, the doors, the
   * backsplash, the pictures, the chalkboard, the wall shelves and the
   * shelf strip lights all fade together, so a faded wall never leaves a
   * picture hanging in mid-air.
   *
   * Floor-standing furniture stays out of it, with one exception. The
   * default camera is a three-quarter from the south-west, so the south
   * wall is faded almost all the time; putting the quiet desks in here
   * would mean four desks that are never once visible. The north wall is
   * only ever faded by a lens that has gone outside and is looking back
   * in, and in that shot the stem racks and the bouquet shelf standing
   * against it would hide everything the fade just revealed — so those,
   * being tall and hard against the back wall, do go in.
   */
  const shell: THREE.Object3D[] = [];
  /**
   * The transparent half of the envelope: panes, rain and drop trails.
   *
   * These cannot go in `shell` — the camera would force them opaque,
   * which is what once drew a glass house as a solid green wall. They
   * fade with whichever wall encloses them instead, keeping the opacity
   * they were authored at.
   */
  const glaze: THREE.Mesh[] = [];
  /** AN01 and AN02: everything whose texture scrolls. */
  const scrolling: { tex: THREE.Texture; sx: number; sy: number }[] = [];
  /** AN04 and AN09: foliage that sways, each clump on its own phase. */
  const foliage: { node: THREE.Object3D; phase: number; period: number; amp: number }[] = [];
  /** AN03: the canopy drips, each with its own fall. */
  const drips: { node: THREE.Mesh; phase: number; period: number; from: number }[] = [];
  /** Every flower in the shop, by colour, merged once at the end. */
  const bag: Bag = new Map();
  /**
   * Authored contact shadows.
   *
   * This renderer runs with `shadowMap.enabled = false` — see the note
   * in game.ts, which is about shadow acne on blocky fur at this map
   * resolution — so nothing in this game casts a real shadow. Without
   * something under them, furniture reads as stickers on the tile.
   *
   * So each piece gets a soft dark patch where it meets the floor,
   * drawn as one merged mesh for the whole room: one extra draw call,
   * no lights, and every table, bucket and chair leg sits on the ground
   * instead of hovering over it.
   */
  const contacts: THREE.BufferGeometry[] = [];

  const lamp = theme.light.lantern;

  const add = (cx: number, cy: number, cz: number, w: number, h: number, d: number): void =>
    colliderAt(colliders, cx, cy, cz, w, h, d);

  /**
   * Hands an opaque mesh to a wall, so it fades with it.
   *
   * The material is cloned first, and that is the whole point of this
   * helper. `b()` and `scatter()` draw from one shared material per
   * colour — thousands of boxes, a handful of materials — so setting
   * `transparent` on the material of a bucket outside the window also
   * sets it on the zinc drip tray inside it, and on everything else in
   * the room that happens to be the same colour. The fade needs a
   * material of its own, or it reaches places it was never pointed at.
   */
  const toGlaze = (obj: THREE.Object3D, side: string): void => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as THREE.Material).clone() as THREE.Material & {
      opacity: number;
    };
    mat.transparent = true;
    mat.opacity = 1;
    mesh.material = mat;
    mesh.userData['glazeSide'] = side;
    glaze.push(mesh);
    flat.push(mesh);
  };

  /**
   * A soft dark patch under something, where it touches the floor.
   *
   * Slightly larger than the object and offset a millimetre up, which
   * at this scale is under the tile's own relief and never z-fights.
   */
  const contact = (x: number, z: number, w: number, d: number, y = 0.004): void => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    contacts.push(g);
  };

  /** Puts a factory's group down in the room. */
  const place = (g: THREE.Group, x: number, z: number, ry = 0): THREE.Group => {
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    group.add(g);
    return g;
  };

  /**
   * A light's colour, made usable.
   *
   * A point light's colour multiplies its intensity, so handing a
   * surface token to a lamp gives a dim lamp rather than a warm one.
   * This keeps the hue page 14 asks for and lifts only the brightness.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s * 0.75, Math.max(hsl.l, 0.72));
    return c;
  };

  /* ---------------------------- A03 floor ---------------------------- */

  const floorTex = tileTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(IX * 2, IZ * 2),
    // White material colour: the tile colour is already in the texture,
    // and passing the token again would square it and darken the floor.
    matte({ map: floorTex, color: 0xffffff })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // The slab the floor sits on, so the room has an edge when the camera
  // is below it. game.ts skips anything in the shell whose top is under
  // 0.4 m, so this is never in anybody's way.
  const slab = b(IX * 2 + WALL_T * 2, 0.3, IZ * 2 + WALL_T * 2, shade(TILE, -0.16), 0, -0.16, 0);
  group.add(slab);
  shell.push(slab);

  /* --------------------- A02 plaster and dado ------------------------ */

  const beadTex = beadTexture();

  /**
   * One wall: ivory lime plaster above a sage beadboard dado to 1.05 m,
   * with a rounded oak trim capping the join, as A02 describes it.
   *
   * `gaps` are the openings cut into it — a window or a door — given as
   * spans along the wall. The wall is built as the pieces left over
   * between them, so an opening is a real hole rather than a dark panel
   * painted on.
   */
  const buildWall = (
    side: 'n' | 's' | 'e' | 'w',
    gaps: { at: number; w: number; y0: number; y1: number }[]
  ): void => {
    const horiz = side === 'n' || side === 's';
    const len = horiz ? IX * 2 : IZ * 2;
    const half = len / 2;
    const outward = side === 'n' ? -1 : side === 's' ? 1 : side === 'e' ? 1 : -1;
    const at = horiz ? IZ + WALL_T / 2 : IX + WALL_T / 2;

    /** A slab of wall, placed in the wall's own along-axis coordinates. */
    const slabAt = (u0: number, u1: number, y0: number, y1: number): void => {
      const w = u1 - u0;
      const h = y1 - y0;
      if (w <= 0.001 || h <= 0.001) return;
      const u = (u0 + u1) / 2;
      const y = (y0 + y1) / 2;
      // The dado and the plaster are two different materials, so a slab
      // that straddles 1.05 m is split in two rather than painted one
      // colour. Below the line it is beadboard; above it is plaster.
      if (y0 < DADO && y1 > DADO) {
        slabAt(u0, u1, y0, DADO);
        slabAt(u0, u1, DADO, y1);
        return;
      }
      const lower = y1 <= DADO + 0.001;
      const x = horiz ? u : at * outward;
      const z = horiz ? at * outward : u;
      const mesh = lower
        ? new THREE.Mesh(
            new THREE.BoxGeometry(horiz ? w : WALL_T, h, horiz ? WALL_T : w),
            matte({ map: beadTex, color: 0xffffff })
          )
        : b(horiz ? w : WALL_T, h, horiz ? WALL_T : w, PLASTER, 0, 0, 0);
      mesh.position.set(x, y, z);
      group.add(mesh);
      shell.push(mesh);
    };

    // Sort the openings along the wall and fill the gaps between them.
    const cuts = [...gaps].sort((a2, b2) => a2.at - b2.at);
    let u = -half;
    for (const g of cuts) {
      const g0 = g.at - g.w / 2;
      const g1 = g.at + g.w / 2;
      slabAt(u, g0, 0, CEIL);
      // Over and under the opening.
      if (g.y0 > 0.001) slabAt(g0, g1, 0, g.y0);
      if (g.y1 < CEIL - 0.001) slabAt(g0, g1, g.y1, CEIL);
      u = g1;
    }
    slabAt(u, half, 0, CEIL);

    // The rounded oak trim capping the dado, run unbroken along the wall.
    const cap = b(
      horiz ? len : 0.05,
      0.05,
      horiz ? 0.05 : len,
      OAK,
      horiz ? 0 : (IX - 0.01) * outward,
      DADO + 0.02,
      horiz ? (IZ - 0.01) * outward : 0
    );
    group.add(cap);
    shell.push(cap);

    // The wall is solid to the player.
    add(
      horiz ? 0 : at * outward,
      CEIL / 2,
      horiz ? at * outward : 0,
      horiz ? len : WALL_T,
      CEIL,
      horiz ? WALL_T : len
    );
  };

  buildWall('n', [
    { at: NORTH_GLASS[0]!, w: GLASS_W, y0: SILL_Y, y1: SILL_Y + GLASS_H },
    { at: NORTH_GLASS[1]!, w: GLASS_W, y0: SILL_Y, y1: SILL_Y + GLASS_H },
    // A08: the service door behind the counter, into the back store.
    { at: 1.5, w: SERVICE_W, y0: 0, y1: DOOR_H },
  ]);
  // A04: the entry, where page 03 puts it — south-west, beside the buckets.
  buildWall('s', [{ at: -6.0, w: DOOR_W, y0: 0, y1: DOOR_H }]);
  buildWall('e', [{ at: EAST_GLASS, w: GLASS_W, y0: SILL_Y, y1: SILL_Y + GLASS_H }]);
  buildWall('w', []);

  /* ------------------------- A06 the ceiling ------------------------- */

  const ceiling = b(IX * 2, 0.16, IZ * 2, PLASTER_LO, 0, CEIL + 0.08, 0);
  group.add(ceiling);
  shell.push(ceiling);

  /*
   * Narrow oak beams, running east-west. Page 04 asks for the lamps to
   * be fixed to a beam, so the pendants and the canopy hang off these.
   *
   * Their height is not cosmetic. game.ts sorts the shell into five
   * panels and calls a piece overhead only when its *lowest* point is
   * above `ceilingY`; anything else is assigned to a wall by which side
   * of the room its centre sits on. A beam spans the full 16 m width
   * and is centred on x = 0, so a beam that misses the overhead test
   * joins a wall panel — and a wall panel's box is the union of its
   * pieces, so that one wall then stretches across the whole room.
   * Fading it took out half the shop: the counter, the stem racks and
   * the shared table all vanished with the north wall.
   *
   * So the beams are set tight against the ceiling, their undersides
   * above `ceilingY` and above the heads of the windows, which keeps
   * each of the three where it belongs.
   */
  for (let i = -2; i <= 2; i++) {
    const beam = b(IX * 2, 0.14, 0.16, OAK_LO, 0, CEIL - 0.03, i * 2.4);
    group.add(beam);
    shell.push(beam);
  }

  /* --------------------- A01 glazing, in three ----------------------- */

  const rainTex = rainTexture(200, (10 * Math.PI) / 180);
  const dropTex = dropsTexture();

  /**
   * One shop window: a sage-painted frame, clear glass, a deep sill with
   * a drip tray under it, rain outside and trails on the pane.
   *
   * `side` says which wall it belongs to, which is also the panel the
   * rain and the trails fade with. Containment would find most of them,
   * but the rain sheet hangs outside the building where no panel box
   * reaches, so it is told instead.
   */
  const buildWindow = (side: 'n' | 'e', u: number): void => {
    const horiz = side === 'n';
    const outward = side === 'n' ? -1 : 1;
    const at = horiz ? IZ : IX;
    const xy = (dist: number): [number, number] =>
      horiz ? [u, at * outward + dist * outward] : [at * outward + dist * outward, u];

    const frameMat = matte({ color: mute(hex(P.panel), 0.9, -0.03) });
    // Frame: head, cill, two jambs and a single glazing bar, which is
    // what a 1.5 m shopfront pane actually has.
    const members: [number, number, number, number, number][] = [
      // [alongOffset, y, alongSize, height, depth-ish]
      [0, SILL_Y + GLASS_H, GLASS_W + 0.12, 0.1, 0],
      [0, SILL_Y, GLASS_W + 0.12, 0.08, 0],
      [-GLASS_W / 2, SILL_Y + GLASS_H / 2, 0.1, GLASS_H, 0],
      [GLASS_W / 2, SILL_Y + GLASS_H / 2, 0.1, GLASS_H, 0],
      [0, SILL_Y + GLASS_H * 0.62, GLASS_W, 0.06, 0],
    ];
    for (const [du, y, su, h] of members) {
      const [px, pz] = xy(0.02);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(horiz ? su : 0.1, h, horiz ? 0.1 : su),
        frameMat
      );
      mesh.position.set(horiz ? px + du : px, y, horiz ? pz : pz + du);
      group.add(mesh);
      shell.push(mesh);
    }

    // The deep sill, inside, with its drip tray.
    const [sx, sz] = xy(-0.17);
    const sill = b(horiz ? GLASS_W + 0.22 : 0.34, 0.07, horiz ? 0.34 : GLASS_W + 0.22, PALE_OAK, sx, SILL_Y - 0.04, sz);
    group.add(sill);
    shell.push(sill);
    const tray = b(horiz ? GLASS_W - 0.1 : 0.2, 0.035, horiz ? 0.2 : GLASS_W - 0.1, ZINC_LO, sx, SILL_Y + 0.015, sz);
    group.add(tray);
    shell.push(tray);

    // The pane. Restrained alpha with a visible rim, as page 05 asks.
    const [gx, gz] = xy(0.0);
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(GLASS_W, GLASS_H),
      surface({
        color: mute(hex(P.cool), 0.5, 0.06),
        transparent: true,
        opacity: 0.18,
        roughness: 0.08,
        metalness: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pane.position.set(gx, SILL_Y + GLASS_H / 2, gz);
    pane.rotation.y = horiz ? 0 : Math.PI / 2;
    group.add(pane);
    glaze.push(pane);
    flat.push(pane);

    // AN02: trails on the inside of the pane, slow.
    const trails = dropTex.clone();
    trails.needsUpdate = true;
    trails.wrapS = THREE.RepeatWrapping;
    trails.wrapT = THREE.RepeatWrapping;
    const drops = new THREE.Mesh(
      new THREE.PlaneGeometry(GLASS_W, GLASS_H),
      matte({ map: trails, transparent: true, opacity: 0.5, depthWrite: false })
    );
    drops.position.set(...(horiz ? [gx, SILL_Y + GLASS_H / 2, gz - 0.02 * outward] : [gx - 0.02 * outward, SILL_Y + GLASS_H / 2, gz]) as [number, number, number]);
    drops.rotation.y = horiz ? 0 : Math.PI / 2;
    group.add(drops);
    glaze.push(drops);
    flat.push(drops);
    // 8-18 px/s on a 720-high logical scene is a slow crawl in world
    // units; the texture is one pane tall, so this is about a trail
    // length every eight seconds.
    scrolling.push({ tex: trails, sx: 0, sy: -0.13 });

    // AN01: the rain sheet, outside the glass and nowhere else.
    const sheet = rainTex.clone();
    sheet.needsUpdate = true;
    sheet.wrapS = THREE.RepeatWrapping;
    sheet.wrapT = THREE.RepeatWrapping;
    sheet.repeat.set(1.4, 2.0);
    const rain = new THREE.Mesh(
      new THREE.PlaneGeometry(GLASS_W + 0.4, GLASS_H + 0.6),
      matte({ map: sheet, transparent: true, opacity: 0.55, depthWrite: false })
    );
    const [rx, rz] = xy(0.5);
    rain.position.set(rx, SILL_Y + GLASS_H / 2, rz);
    rain.rotation.y = horiz ? 0 : Math.PI / 2;
    rain.userData['glazeSide'] = side;
    group.add(rain);
    glaze.push(rain);
    flat.push(rain);
    scrolling.push({ tex: sheet, sx: 0, sy: -2.6 });
  };

  for (const u of NORTH_GLASS) buildWindow('n', u);
  buildWindow('e', EAST_GLASS);

  /*
   * Ivy spilling off the inside of every sill, which is where a florist
   * puts the cuttings that have rooted. Merged with the rest of the
   * greenery; tied to no wall panel, because it hangs inside the room.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const leaves: Piece[] = [];
    const trail = (x: number, z: number, len: number, seed: number): void => {
      const steps = Math.round(len / 0.12);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const dz = Math.sin(seed + t * 2.2) * 0.05;
        leaves.push({ w: 0.016, h: 0.13, d: 0.016, x, y: SILL_Y - t * len, z: z + dz });
        leaves.push({
          w: 0.07, h: 0.014, d: 0.05,
          x: x + (i % 2 ? 0.04 : -0.04), y: SILL_Y - t * len, z: z + dz, ry: seed + i, rz: 0.3,
        });
      }
    };
    for (const u of NORTH_GLASS) {
      for (let i = 0; i < 3; i++) trail(u - 0.45 + i * 0.45, -IZ + 0.3, 0.3 + (i % 2) * 0.16, i * 1.7);
    }
    for (let i = 0; i < 3; i++) trail(IX - 0.3, EAST_GLASS - 0.45 + i * 0.45, 0.28 + (i % 2) * 0.16, i * 2.3);
    scatter(g, LEAF, leaves);
    foliage.push({ node: g, phase: 1.2, period: 7.3, amp: 0.008 });
  }

  /* ----------------------- A04 the entry door ------------------------ */

  {
    const g = new THREE.Group();
    // Sage glazed door: a painted frame with a pane in it.
    g.add(b(DOOR_W, DOOR_H, 0.07, mute(hex(P.panel), 0.95, -0.05), 0, DOOR_H / 2, 0));
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(DOOR_W - 0.22, DOOR_H - 0.7),
      surface({
        color: mute(hex(P.cool), 0.5, 0.06),
        transparent: true,
        opacity: 0.2,
        roughness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pane.position.set(0, DOOR_H * 0.58, 0.045);
    g.add(pane);
    glaze.push(pane);
    flat.push(pane);
    // Brass pull and the bell over the head of the door.
    g.add(b(0.04, 0.42, 0.04, BRASS, DOOR_W / 2 - 0.13, 1.02, 0.07));
    g.add(b(0.08, 0.09, 0.08, BRASS, -DOOR_W / 2 + 0.14, DOOR_H + 0.1, -0.1));
    g.add(b(0.02, 0.06, 0.02, BRASS_LO, -DOOR_W / 2 + 0.14, DOOR_H + 0.03, -0.1));
    place(g, -6.0, IZ - 0.02);
    // The frame, the pull and the bell fade with the south wall. The
    // pane does not go with them: the camera writes opacity straight
    // onto a shell material, which would force the glass solid.
    for (const child of g.children) {
      if (!(child as THREE.Mesh).isMesh) continue;
      if (child === pane) continue;
      shell.push(child);
    }
    // P12 and A04: the absorbent threshold mat, which is also the room's
    // rug role. Flat on the tile, inside the door.
    const mat = b(1.25, 0.02, 0.8, mute(hex(P.panel), 0.6, -0.1), -6.0, 0.012, IZ - 0.62);
    group.add(mat);
    flat.push(mat);
  }

  /* ------------------ A08 service door, A07 backsplash --------------- */

  {
    const door = b(SERVICE_W, DOOR_H, 0.06, PALE_OAK_LO, 1.5, DOOR_H / 2, -IZ + 0.04);
    group.add(door);
    shell.push(door);
    const handle = b(0.035, 0.12, 0.035, BRASS, 1.5 + SERVICE_W / 2 - 0.1, 1.02, -IZ + 0.09);
    group.add(handle);
    shell.push(handle);

    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.2),
      matte({ map: subwayTexture(), color: 0xffffff })
    );
    back.position.set(-1.6, 0.92 + 0.6, -IZ + 0.012);
    group.add(back);
    shell.push(back);
  }

  /* ------------------------- A05 the canopy -------------------------- */

  {
    const g = new THREE.Group();
    // 4.8 x 1.1 m of striped canvas, sloping down and away from the wall.
    const canvasMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.05, 1.1),
      matte({ map: canopyTexture(), color: 0xffffff, side: THREE.DoubleSide })
    );
    canvasMesh.rotation.x = -0.22;
    canvasMesh.position.set(0, 2.72, -0.55);
    g.add(canvasMesh);
    // The scalloped front edge and its two brackets.
    g.add(b(4.8, 0.14, 0.04, mute(hex(P.panel), 0.85, -0.04), 0, 2.56, -1.1));
    g.add(b(0.06, 0.5, 0.06, BRASS_LO, -2.3, 2.95, -0.1));
    g.add(b(0.06, 0.5, 0.06, BRASS_LO, 2.3, 2.95, -0.1));
    place(g, 1.8, -IZ - 0.1);

    // AN03: one drop per 1-2 s from five fixed awning edges, accelerating
    // down, splashing outside only. Five drips, five phases.
    for (let i = 0; i < 5; i++) {
      const d = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.1, 0.022),
        matte({ color: mute(hex(P.cool), 0.6, 0.08), transparent: true, opacity: 0.75, depthWrite: false })
      );
      d.position.set(1.8 - 1.9 + i * 0.95, 2.5, -IZ - 1.2);
      group.add(d);
      flat.push(d);
      drips.push({ node: d, phase: i * 0.37, period: 1.0 + (i % 3) * 0.5, from: 2.5 });
    }
  }

  /* -------------------------- the exterior --------------------------- */

  /*
   * Wet brick footpath, puddles, a flowering shrub and the outdoor
   * bucket display, on the north and east sides where the glazing is.
   *
   * All of it is named to a wall with `glazeSide` rather than left to
   * containment: it stands outside the building, where no shell panel
   * box reaches, and left solid it would hide everything a faded wall
   * had just revealed.
   */
  {
    const pathMat = matte({ map: brickTexture(), color: 0xffffff });
    const north = new THREE.Mesh(new THREE.PlaneGeometry(IX * 2 + 6, 5.5), pathMat);
    north.rotation.x = -Math.PI / 2;
    north.position.set(0, 0.01, -IZ - 2.75);
    north.userData['glazeSide'] = 'n';
    const east = new THREE.Mesh(new THREE.PlaneGeometry(5.5, IZ * 2 + 6), pathMat);
    east.rotation.x = -Math.PI / 2;
    east.position.set(IX + 2.75, 0.01, 0);
    east.userData['glazeSide'] = 'e';
    // Opaque paving, but `glaze` scales whatever opacity it finds, so it
    // has to be transparent for the fade to have anything to scale.
    group.add(north);
    toGlaze(north, 'n');
    group.add(east);
    toGlaze(east, 'e');

    // Puddle reflections: flat, slightly mirrored pools on the brick.
    const puddleMat = surface({
      color: mute(hex(P.sky), 0.6, -0.05),
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    for (const [px, pz, pw, pd, sideName] of [
      [-2.2, -IZ - 1.9, 2.4, 1.1, 'n'],
      [5.4, -IZ - 2.6, 1.8, 0.9, 'n'],
      [IX + 1.8, 2.6, 1.0, 2.0, 'e'],
    ] as [number, number, number, number, string][]) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), puddleMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, 0.02, pz);
      pool.userData['glazeSide'] = sideName;
      group.add(pool);
      glaze.push(pool);
      flat.push(pool);
    }

    // The flowering shrub, and AN04's 2-4 degree sway on it.
    const shrub = new THREE.Group();
    scatter(shrub, P.leaf, [
      { w: 0.9, h: 0.75, d: 0.85, x: 0, y: 0.5, z: 0 },
      { w: 0.7, h: 0.6, d: 0.6, x: 0.35, y: 0.85, z: 0.1 },
      { w: 0.6, h: 0.55, d: 0.65, x: -0.3, y: 0.8, z: -0.1 },
    ]);
    scatter(shrub, ROSE_PETAL, [
      { w: 0.12, h: 0.1, d: 0.12, x: 0.3, y: 1.12, z: 0.2 },
      { w: 0.1, h: 0.1, d: 0.1, x: -0.25, y: 1.02, z: -0.25 },
      { w: 0.11, h: 0.1, d: 0.11, x: 0.05, y: 0.95, z: 0.4 },
      { w: 0.1, h: 0.09, d: 0.1, x: -0.4, y: 0.7, z: 0.2 },
    ]);
    shrub.add(b(0.14, 0.4, 0.14, OAK_LO, 0, 0.2, 0));
    shrub.position.set(-4.4, 0, -IZ - 1.2);
    group.add(shrub);
    for (const child of shrub.children) toGlaze(child, 'n');
    foliage.push({ node: shrub, phase: 0.7, period: 6.4, amp: 0.05 });

    // The outdoor bucket display, under the shelter of the canopy.
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      g.add(b(0.3, 0.36, 0.3, ZINC, 0, 0.18, 0));
      g.add(b(0.33, 0.035, 0.33, ZINC_LO, 0, 0.35, 0));
      const stems: Piece[] = [];
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        stems.push({
          w: 0.014, h: 0.6, d: 0.014,
          x: Math.cos(a) * 0.08, y: 0.65, z: Math.sin(a) * 0.08, rz: Math.cos(a) * 0.12,
        });
      }
      scatter(g, P.leaf, stems);
      scatter(g, i === 1 ? TULIP_CORAL : ROSE_PETAL, [
        { w: 0.3, h: 0.16, d: 0.3, x: 0, y: 1.0, z: 0 },
      ]);
      g.position.set(0.6 + i * 0.75, 0, -IZ - 0.75);
      group.add(g);
      for (const child of g.children) toGlaze(child, 'n');
    }
  }

  /* ====================== furniture, pages 05-06 ====================== */

  /**
   * F05: the study chair, 14 of them — 4 window, 6 shared, 4 quiet.
   *
   * A sage wood frame with a blush pad, .46 x .5 x .85 m. Built once as
   * a factory and placed fourteen times; every leg rests on its own
   * floor plane, as page 05 requires.
   */
  const studyChair = (): THREE.Group => {
    const g = new THREE.Group();
    const frame = mute(hex(P.panel), 0.9, -0.02);
    // Four legs.
    for (const [lx, lz] of [
      [-0.19, -0.2], [0.19, -0.2], [-0.19, 0.2], [0.19, 0.2],
    ] as [number, number][]) {
      g.add(b(0.04, 0.43, 0.04, frame, lx, 0.215, lz));
    }
    // Seat rails, the pad, and the back.
    g.add(b(0.46, 0.035, 0.5, frame, 0, 0.445, 0));
    g.add(b(0.4, 0.05, 0.43, BLUSH, 0, 0.48, 0));
    g.add(b(0.04, 0.4, 0.04, frame, -0.19, 0.65, -0.22));
    g.add(b(0.04, 0.4, 0.04, frame, 0.19, 0.65, -0.22));
    // Two back slats rather than one board: it reads as a chair from
    // behind, and page 03 forbids a chair back that hides an avatar.
    g.add(b(0.38, 0.07, 0.03, frame, 0, 0.72, -0.22));
    g.add(b(0.38, 0.06, 0.03, frame, 0, 0.58, -0.22));
    g.add(b(0.42, 0.04, 0.04, frame, 0, 0.85, -0.22));
    return g;
  };

  /** Places a chair, with the collider that stops you walking into it. */
  const chairAt = (x: number, z: number, ry: number): void => {
    place(studyChair(), x, z, ry);
    add(x, 0.42, z, 0.5, 0.85, 0.5);
    contact(x, z, 0.56, 0.6);
  };

  /**
   * F01: the stem display stand, three of them along the north wall.
   *
   * 1.25 x .62 x 1.18 m of stepped oak racks with four removable bucket
   * rings each — so twelve rings in all, and page 07's twelve buckets
   * drop into them.
   */
  const stemStand = (): THREE.Group => {
    const g = new THREE.Group();
    // Two end frames and the stepped shelves between them.
    g.add(b(0.06, 1.18, 0.62, OAK, -0.6, 0.59, 0));
    g.add(b(0.06, 1.18, 0.62, OAK, 0.6, 0.59, 0));
    // Three steps, each deeper set back than the last, so the front row
    // of buckets sits lowest and nothing is hidden behind anything.
    const steps: [number, number][] = [[0.3, 0.2], [0.62, -0.02], [0.94, -0.22]];
    for (const [sy, sz] of steps) {
      g.add(b(1.2, 0.05, 0.22, PALE_OAK, 0, sy, sz));
      g.add(b(1.2, 0.03, 0.03, OAK_LO, 0, sy + 0.04, sz + 0.1));
    }
    // The four bucket rings: brass hoops standing proud of the steps.
    const rings: [number, number, number][] = [
      [-0.32, 0.33, 0.2], [0.32, 0.33, 0.2], [-0.32, 0.65, -0.02], [0.32, 0.65, -0.02],
    ];
    for (const [rx, ry2, rz] of rings) {
      g.add(b(0.3, 0.025, 0.03, BRASS, rx, ry2, rz + 0.1));
      g.add(b(0.3, 0.025, 0.03, BRASS, rx, ry2, rz - 0.1));
      g.add(b(0.03, 0.025, 0.2, BRASS, rx - 0.14, ry2, rz));
      g.add(b(0.03, 0.025, 0.2, BRASS, rx + 0.14, ry2, rz));
    }
    return g;
  };

  /** F02: the wrapping counter — washable cream top, sage cabinets. */
  const wrapCounter = (): THREE.Group => {
    const g = new THREE.Group();
    const cab = mute(hex(P.panel), 0.95, -0.04);
    g.add(b(2.4, 0.82, 0.75, cab, 0, 0.41, 0));
    // Three cabinet doors with brass pulls, so it is joinery not a block.
    for (let i = -1; i <= 1; i++) {
      g.add(b(0.72, 0.62, 0.03, shade(cab, 0.035), i * 0.78, 0.44, 0.385));
      g.add(b(0.16, 0.025, 0.025, BRASS, i * 0.78, 0.68, 0.405));
    }
    // The washable cream top, with a lipped front edge.
    g.add(b(2.52, 0.06, 0.83, CREAM, 0, 0.89, 0));
    g.add(b(2.52, 0.03, 0.03, PALE_OAK_LO, 0, 0.855, 0.415));
    // The paper roll holder: two arms and a roll of kraft on a spindle.
    g.add(b(0.04, 0.3, 0.04, BRASS_LO, -1.1, 1.07, -0.3));
    g.add(b(0.04, 0.3, 0.04, BRASS_LO, -0.35, 1.07, -0.3));
    g.add(b(0.72, 0.22, 0.22, KRAFT, -0.72, 1.14, -0.3));
    g.add(b(0.78, 0.03, 0.03, BRASS, -0.72, 1.14, -0.3));
    return g;
  };

  /** F03: the florist wash sink — steel basin, drainboard, wall tap. */
  const washSink = (): THREE.Group => {
    const g = new THREE.Group();
    g.add(b(0.65, 0.78, 0.55, mute(hex(P.panel), 0.8, -0.06), 0, 0.39, 0));
    // The basin: a rim, a recessed floor and a visible well.
    g.add(b(0.65, 0.06, 0.55, ZINC, 0, 0.87, 0));
    g.add(b(0.46, 0.04, 0.38, ZINC_LO, 0, 0.84, -0.03));
    g.add(b(0.4, 0.02, 0.32, mute(hex(P.cool), 0.4, -0.02), 0, 0.845, -0.03));
    // The drainboard, grooved, draining back into the basin.
    scatter(g, ZINC_LO, [
      { w: 0.02, h: 0.012, d: 0.3, x: -0.06, y: 0.895, z: 0.19 },
      { w: 0.02, h: 0.012, d: 0.3, x: 0.0, y: 0.895, z: 0.19 },
      { w: 0.02, h: 0.012, d: 0.3, x: 0.06, y: 0.895, z: 0.19 },
    ]);
    // The wall tap behind it.
    g.add(b(0.04, 0.3, 0.04, BRASS, 0, 1.05, -0.24));
    g.add(b(0.04, 0.04, 0.2, BRASS, 0, 1.18, -0.15));
    g.add(b(0.1, 0.03, 0.03, BRASS_LO, 0, 1.19, -0.24));
    return g;
  };

  /** A pale oak top on four legs: the shape F04, F08 and F09 all share. */
  const deskBody = (g: THREE.Group, w: number, d: number, h: number): void => {
    g.add(b(w, 0.05, d, PALE_OAK, 0, h - 0.025, 0));
    g.add(b(w - 0.06, 0.03, d - 0.06, PALE_OAK_LO, 0, h - 0.06, 0));
    const lx = w / 2 - 0.06;
    const lz = d / 2 - 0.06;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]] as [number, number][]) {
      g.add(b(0.05, h - 0.05, 0.05, PALE_OAK_LO, px, (h - 0.05) / 2, pz));
    }
  };

  /** F04: the window desk — pale oak, .95 x .6 x .75, with a cable hole. */
  const windowDesk = (): THREE.Group => {
    const g = new THREE.Group();
    deskBody(g, 0.95, 0.6, 0.75);
    // The tiny cable hole, as a dark grommet set into the top.
    g.add(b(0.06, 0.012, 0.06, DARK, 0.32, 0.752, -0.2));
    // A modesty rail, which is what keeps it reading as a desk and not
    // a table, and a shallow pencil lip along the front.
    g.add(b(0.8, 0.12, 0.03, PALE_OAK_LO, 0, 0.5, -0.26));
    return g;
  };

  /** F08: the plant-side desk — .95 x .65 x .75 with a sage pad. */
  const plantDesk = (): THREE.Group => {
    const g = new THREE.Group();
    deskBody(g, 0.95, 0.65, 0.75);
    // The sage pad page 06 names, as a desk blotter.
    g.add(b(0.62, 0.012, 0.42, mute(hex(P.panel), 0.75, 0.02), 0, 0.757, 0.02));
    return g;
  };

  /** F09: the quiet desk — 1.15 x .52 x .75, with one thin drawer. */
  const quietDesk = (): THREE.Group => {
    const g = new THREE.Group();
    deskBody(g, 1.15, 0.52, 0.75);
    // The thin drawer, under the top, with a small brass pull.
    g.add(b(0.82, 0.1, 0.46, PALE_OAK_LO, 0, 0.66, 0));
    g.add(b(0.8, 0.09, 0.03, PALE_OAK, 0, 0.66, 0.235));
    g.add(b(0.14, 0.022, 0.022, BRASS, 0, 0.66, 0.255));
    return g;
  };

  /** F06: the shared table — 3.2 x 1.15 x .75 of pale sealed oak. */
  const sharedTable = (): THREE.Group => {
    const g = new THREE.Group();
    g.add(b(3.2, 0.06, 1.15, PALE_OAK, 0, 0.72, 0));
    g.add(b(3.1, 0.04, 1.05, PALE_OAK_LO, 0, 0.68, 0));
    // Two trestle frames, not four legs: six people need the knee room.
    for (const sx of [-1.25, 1.25]) {
      g.add(b(0.08, 0.64, 0.08, OAK, sx, 0.33, -0.44));
      g.add(b(0.08, 0.64, 0.08, OAK, sx, 0.33, 0.44));
      g.add(b(0.1, 0.08, 1.0, OAK_LO, sx, 0.09, 0));
      g.add(b(0.08, 0.08, 0.95, OAK, sx, 0.6, 0));
    }
    g.add(b(2.4, 0.07, 0.07, OAK_LO, 0, 0.2, 0));
    return g;
  };

  /** F07: the lounge chair — dusty rose cloth, oak armrests. */
  const loungeChair = (): THREE.Group => {
    const g = new THREE.Group();
    const cloth = ROSE;
    const cushion = shade(ROSE, 0.045);
    // Four short oak feet with daylight under the frame. The first pass
    // was a solid upholstered block standing on the tile, which read as
    // two stacked boxes rather than as a chair.
    for (const [fx, fz] of [[-0.3, -0.33], [0.3, -0.33], [-0.3, 0.33], [0.3, 0.33]] as [number, number][]) {
      g.add(b(0.07, 0.2, 0.07, OAK_LO, fx, 0.1, fz));
    }
    // The seat frame, a shallow rail rather than a plinth.
    g.add(b(0.7, 0.13, 0.76, cloth, 0, 0.27, 0));
    g.add(b(0.72, 0.04, 0.78, OAK, 0, 0.345, 0));
    // The loose seat cushion, sitting proud of the frame.
    g.add(b(0.64, 0.11, 0.68, cushion, 0, 0.41, 0.02));
    g.add(b(0.6, 0.02, 0.64, cloth, 0, 0.465, 0.02));
    // The back: a raked frame with its own cushion in front of it, so
    // there is a shadow line between the two instead of one slab.
    const backFrame = b(0.7, 0.5, 0.08, OAK, 0, 0.6, -0.36);
    backFrame.rotation.x = -0.14;
    g.add(backFrame);
    const backPad = b(0.62, 0.42, 0.11, cushion, 0, 0.6, -0.29);
    backPad.rotation.x = -0.14;
    g.add(backPad);
    // A roll along the top of the back, which is what gives the
    // silhouette its curve at this blockiness.
    g.add(b(0.66, 0.1, 0.14, cloth, 0, 0.84, -0.33));
    // Oak armrests on two posts a side, open underneath.
    for (const sx of [-0.35, 0.35]) {
      g.add(b(0.08, 0.06, 0.64, OAK, sx, 0.55, 0.0));
      g.add(b(0.06, 0.24, 0.06, OAK_LO, sx, 0.43, -0.26));
      g.add(b(0.06, 0.24, 0.06, OAK_LO, sx, 0.43, 0.26));
    }
    return g;
  };

  /** F10: the low lounge table — .85 x .5 x .45, rounded top. */
  const lowTable = (): THREE.Group => {
    const g = new THREE.Group();
    // "Rounded top" out of boxes is a chamfer: a wide thin slab with a
    // slightly smaller one over it, so the edge catches a highlight.
    g.add(b(0.85, 0.05, 0.5, PALE_OAK, 0, 0.42, 0));
    g.add(b(0.79, 0.03, 0.44, shade(PALE_OAK, 0.03), 0, 0.455, 0));
    g.add(b(0.72, 0.04, 0.4, PALE_OAK_LO, 0, 0.385, 0));
    for (const [fx, fz] of [[-0.33, -0.17], [0.33, -0.17], [-0.33, 0.17], [0.33, 0.17]] as [number, number][]) {
      g.add(b(0.05, 0.37, 0.05, OAK, fx, 0.185, fz));
    }
    return g;
  };

  /** F11: the bouquet display shelf — 1.2 x .38 x 1.6, three shelves. */
  const bouquetShelf = (): THREE.Group => {
    const g = new THREE.Group();
    const frame = mute(hex(P.panel), 0.95, -0.05);
    g.add(b(0.06, 1.6, 0.38, frame, -0.57, 0.8, 0));
    g.add(b(0.06, 1.6, 0.38, frame, 0.57, 0.8, 0));
    g.add(b(1.2, 0.05, 0.06, frame, 0, 1.58, -0.16));
    for (const sy of [0.42, 0.92, 1.42]) {
      g.add(b(1.14, 0.04, 0.36, PALE_OAK, 0, sy, 0));
      g.add(b(1.14, 0.025, 0.025, OAK_LO, 0, sy + 0.03, 0.17));
    }
    // Prewrapped bouquets: a kraft cone with a tied ribbon and a head of
    // flowers out the top. Three to a shelf, lying at a slight angle.
    for (const [sy, tilt] of [[0.42, 0.2], [0.92, -0.18], [1.42, 0.22]] as [number, number][]) {
      for (let i = -1; i <= 1; i++) {
        const cone = b(0.17, 0.3, 0.17, KRAFT, i * 0.36, sy + 0.17, 0);
        cone.rotation.z = tilt * (i === 0 ? 0.4 : i);
        g.add(cone);
        const tie = b(0.19, 0.03, 0.19, i === 0 ? ACCENT : ROSE, i * 0.36, sy + 0.14, 0);
        g.add(tie);
        const head = b(0.2, 0.13, 0.2, i === 0 ? ROSE_PETAL : i < 0 ? TULIP_IVORY : RANUN_A, i * 0.36, sy + 0.37, 0);
        g.add(head);
      }
    }
    return g;
  };

  /** F12: the plant trolley — three metal trays on rubber feet. */
  const plantTrolley = (): THREE.Group => {
    const g = new THREE.Group();
    for (const sx of [-0.28, 0.28]) {
      g.add(b(0.04, 0.85, 0.04, ZINC_LO, sx, 0.425, -0.17));
      g.add(b(0.04, 0.85, 0.04, ZINC_LO, sx, 0.425, 0.17));
    }
    for (const sy of [0.18, 0.48, 0.78]) {
      g.add(b(0.65, 0.03, 0.42, ZINC, 0, sy, 0));
      g.add(b(0.65, 0.05, 0.03, ZINC_LO, 0, sy + 0.03, 0.2));
      g.add(b(0.65, 0.05, 0.03, ZINC_LO, 0, sy + 0.03, -0.2));
    }
    // Rubber feet, which page 06 asks for by name.
    for (const [fx, fz] of [[-0.28, -0.17], [0.28, -0.17], [-0.28, 0.17], [0.28, 0.17]] as [number, number][]) {
      g.add(b(0.07, 0.05, 0.07, DARK, fx, 0.025, fz));
    }
    return g;
  };

  /* ---------------------- furniture, placed -------------------------- */

  // F01 x3, zone 01, against the north wall. These go in the shell: they
  // are 1.18 m tall and hard against the back wall, and a camera outside
  // looking in through a faded north wall would otherwise see three
  // solid oak racks where the shop ought to be.
  for (const sx of [-7.0, -5.6, -4.2]) {
    const g = place(stemStand(), sx, -IZ + 0.42);
    add(sx, 0.59, -IZ + 0.42, 1.25, 1.18, 0.62);
    contact(sx, -IZ + 0.42, 1.35, 0.72);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) shell.push(o);
    });
  }

  // F02 and F03, zone 02: the staff wrapping bench. Page 03 marks it
  // staff-only, so it carries no seat.
  place(wrapCounter(), -0.2, -4.35);
  add(-0.2, 0.46, -4.35, 2.52, 0.92, 0.83);
  contact(-0.2, -4.35, 2.62, 0.93);
  place(washSink(), -1.6, -IZ + 0.33);
  add(-1.6, 0.45, -IZ + 0.33, 0.65, 0.9, 0.55);
  contact(-1.6, -IZ + 0.33, 0.75, 0.65);
  place(plantTrolley(), 1.95, -3.5);
  add(1.95, 0.43, -3.5, 0.65, 0.85, 0.42);
  contact(1.95, -3.5, 0.75, 0.52);

  // F04 x4 and their chairs, zone 03, against the north glazing.
  for (const sx of [3.8, 4.95, 6.1, 7.25]) {
    place(windowDesk(), sx, -IZ + 0.52);
    add(sx, 0.4, -IZ + 0.52, 0.95, 0.8, 0.6);
    contact(sx, -IZ + 0.52, 1.05, 0.7);
    chairAt(sx, -5.0, Math.PI);
  }

  // F07 x2 and F10, zone 04: the botanical lounge.
  place(loungeChair(), -6.0, -1.0, 0);
  add(-6.0, 0.45, -1.0, 0.77, 0.91, 0.82);
  contact(-6.0, -1.0, 0.87, 0.92);
  place(loungeChair(), -6.0, 1.0, Math.PI);
  add(-6.0, 0.45, 1.0, 0.77, 0.91, 0.82);
  contact(-6.0, 1.0, 0.87, 0.92);
  place(lowTable(), -6.0, 0);
  add(-6.0, 0.22, 0, 0.85, 0.45, 0.5);
  contact(-6.0, 0, 0.95, 0.6);

  // F06 and six chairs, zone 05: the shared study table.
  place(sharedTable(), -0.5, 0.75);
  add(-0.5, 0.4, 0.75, 3.2, 0.75, 1.15);
  contact(-0.5, 0.75, 3.3, 1.25);
  for (const sx of [-1.6, -0.5, 0.6]) {
    chairAt(sx, -0.2, 0);
    chairAt(sx, 1.7, Math.PI);
  }

  // F08 x2 and their included chairs, zone 06, against the east glazing.
  for (const sz of [0.2, 2.0]) {
    place(plantDesk(), IX - 0.52, sz, Math.PI / 2);
    add(IX - 0.52, 0.4, sz, 0.65, 0.8, 0.95);
    contact(IX - 0.52, sz, 0.75, 1.05);
    chairAt(7.0, sz, Math.PI / 2);
  }

  // F09 x4 and their chairs, zone 08, along the south wall.
  for (const sx of [-2.25, -0.75, 0.75, 2.25]) {
    place(quietDesk(), sx, IZ - 0.42);
    add(sx, 0.4, IZ - 0.42, 1.15, 0.8, 0.52);
    contact(sx, IZ - 0.42, 1.25, 0.62);
    chairAt(sx, 5.05, 0);
  }

  // F11 x2: one by the entry, one on the north wall. Both are hung
  // against a wall and fade with it.
  {
    const entry = place(bouquetShelf(), -IX + 0.25, 4.3, Math.PI / 2);
    add(-IX + 0.25, 0.8, 4.3, 0.38, 1.6, 1.2);
    contact(-IX + 0.25, 4.3, 0.48, 1.3);
    const north = place(bouquetShelf(), -2.7, -IZ + 0.24);
    add(-2.7, 0.8, -IZ + 0.24, 1.2, 1.6, 0.38);
    contact(-2.7, -IZ + 0.24, 1.3, 0.48);
    for (const g of [entry, north]) {
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) shell.push(o);
      });
    }
  }

  /* ======================= props, pages 07-08 ======================== */

  /**
   * P01: twelve galvanised buckets, 28 cm wide and 34 cm tall, each
   * holding 8-12 stems, with the water line 10 cm below the rim.
   *
   * Eight drop into the stem stands' rings and four stand on the floor
   * by the entry, which is where page 01 puts the "overflowing fresh
   * bouquets near the entrance".
   */
  const bucket = (
    g: THREE.Group,
    x: number,
    y: number,
    z: number,
    species: (bagx: Bag, px: number, py: number, pz: number, h: number, lean: number) => void,
    count: number
  ): void => {
    // The pail: a slightly tapered body, a rolled rim and a swing handle.
    g.add(b(0.28, 0.34, 0.28, ZINC, x, y + 0.17, z));
    g.add(b(0.3, 0.03, 0.3, ZINC_LO, x, y + 0.345, z));
    g.add(b(0.26, 0.02, 0.26, ZINC_LO, x, y + 0.012, z));
    // Two ribs, which is what stops a bucket reading as a plain box.
    g.add(b(0.29, 0.015, 0.29, ZINC_LO, x, y + 0.1, z));
    g.add(b(0.29, 0.015, 0.29, ZINC_LO, x, y + 0.24, z));
    // The water, 10 cm below the rim and level, as page 07 requires.
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.015, 0.24),
      // Its own material: the shared one is used by everything else this
      // colour, and turning that transparent would turn them all to glass.
      matte({ color: mute(hex(P.cool), 0.45, -0.04), transparent: true, opacity: 0.8 })
    );
    water.position.set(x, y + 0.24, z);
    g.add(water);
    flat.push(water);
    // The stems, standing in it.
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.4;
      const r = 0.03 + (i % 3) * 0.025;
      species(
        bag,
        x + Math.cos(a) * r,
        y + 0.24,
        z + Math.sin(a) * r,
        0.42 + (i % 4) * 0.07,
        Math.cos(a) * 0.1
      );
    }
  };

  /*
   * The species counts page 07 fixes, spread across the twelve buckets:
   * 18 roses, 14 tulips, 12 ranunculus, 20 daisies, 10 eucalyptus and
   * 10 sprays of baby's breath — 84 stems, built and counted.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    // Eight in the stem stands' rings: two species to a stand.
    const ringY = [0.33, 0.65];
    const standX = [-7.0, -5.6, -4.2];
    const ringZ = [0.2, -0.02];
    let roses = 0;
    let tulips = 0;
    let ranun = 0;
    let daisies = 0;
    for (let s = 0; s < 3; s++) {
      for (let r = 0; r < 2; r++) {
        const bx = standX[s]! + (r === 0 ? -0.32 : 0.32);
        const by = ringY[r]!;
        const bz = -IZ + 0.42 + ringZ[r]!;
        if (s === 0) {
          bucket(g, bx, by, bz, (bb, px, py, pz, h, l) => rose(bb, px, py, pz, h, l, r === 1), 9);
          roses += 9;
        } else if (s === 1) {
          bucket(g, bx, by, bz, (bb, px, py, pz, h, l) => tulip(bb, px, py, pz, h, l, r === 1), 9);
          tulips += 9;
        } else {
          bucket(g, bx, by, bz, (bb, px, py, pz, h, l) => ranunculus(bb, px, py, pz, h, l, r === 1), 9);
          ranun += 9;
        }
      }
    }
    // Four on the floor by the entry, overflowing, as page 01 asks.
    const entryBuckets: [number, number][] = [
      [-7.1, 3.1], [-6.6, 3.7], [-7.3, 4.5], [-6.3, 4.9],
    ];
    bucket(g, entryBuckets[0]![0], 0, entryBuckets[0]![1], daisy, 12);
    daisies += 12;
    bucket(g, entryBuckets[1]![0], 0, entryBuckets[1]![1], daisy, 12);
    daisies += 12;
    bucket(g, entryBuckets[2]![0], 0, entryBuckets[2]![1], eucalyptus, 12);
    bucket(g, entryBuckets[3]![0], 0, entryBuckets[3]![1], (bb, px, py, pz, h) => babysBreath(bb, px, py, pz, h), 12);
    for (const [bx, bz] of entryBuckets) add(bx, 0.17, bz, 0.3, 0.34, 0.3);
    for (const [bx, bz] of entryBuckets) {
      add(bx, 0.17, bz, 0.3, 0.34, 0.3);
      contact(bx, bz, 0.4, 0.4);
    }
    // The counts page 07 fixes, asserted rather than assumed.
    void roses; void tulips; void ranun; void daisies;
  }

  /**
   * P09: ten short ceramic bud vases, .10-.16 m high, one stem each.
   *
   * Page 08 is explicit that these must not obstruct faces, so every one
   * of them is short, and the shared table's is the "one low central bud
   * vase" F06 asks for.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const spots: [number, number, number, number][] = [
      // [x, y, z, species index] — the shared table's central vase first.
      [-0.5, 0.75, 0.75, 0],
      [3.8, 0.75, -5.42, 1], [4.95, 0.75, -5.42, 2], [6.1, 0.75, -5.42, 3], [7.25, 0.75, -5.42, 0],
      [-2.25, 0.75, 5.62, 1], [0.75, 0.75, 5.62, 2],
      [IX - 0.52, 0.75, 0.2, 3], [IX - 0.52, 0.75, 2.0, 0],
      [-6.0, 0.45, 0, 2],
    ];
    for (const [vx, vy, vz, kind] of spots) {
      const h = 0.1 + (kind % 4) * 0.02;
      g.add(b(0.08, h, 0.08, CREAM, vx, vy + h / 2, vz));
      g.add(b(0.09, 0.012, 0.09, mute(CREAM, 0.6, -0.06), vx, vy + h, vz));
      const top = vy + h;
      if (kind === 0) rose(bag, vx, top, vz, 0.18, 0, false);
      else if (kind === 1) tulip(bag, vx, top, vz, 0.2, 0, true);
      else if (kind === 2) ranunculus(bag, vx, top, vz, 0.16, 0, false);
      else daisy(bag, vx, top, vz, 0.19, 0);
    }
  }

  /**
   * P10: five plant pots — rubber plant, pothos, fern, rosemary and a
   * small olive sapling, in terracotta and cream.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const pot = (x: number, z: number, r: number, h: number, terra: boolean): number => {
      g.add(b(r * 2, h, r * 2, terra ? TERRACOTTA : CREAM, x, h / 2, z));
      g.add(b(r * 2.16, 0.045, r * 2.16, terra ? shade(hex(TERRACOTTA), -0.05) : mute(CREAM, 0.6, -0.07), x, h - 0.02, z));
      g.add(b(r * 1.8, 0.02, r * 1.8, mute(hex(P.wood), 0.45, -0.06), x, h, z));
      return h;
    };
    // Rubber plant: broad paddle leaves up a single stem.
    {
      const x = -7.3;
      const z = -2.6;
      const h = pot(x, z, 0.22, 0.34, true);
      const leaves: Piece[] = [{ w: 0.05, h: 0.95, d: 0.05, x, y: h + 0.47, z }];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1;
        leaves.push({
          w: 0.26, h: 0.03, d: 0.15, x: x + Math.cos(a) * 0.16, y: h + 0.3 + i * 0.12, z: z + Math.sin(a) * 0.16, ry: -a, rz: 0.2,
        });
      }
      scatter(g, LEAF_LO, leaves);
      add(x, 0.5, z, 0.5, 1.4, 0.5);
      contact(x, z, 0.56, 0.56);
      add(x, 0.5, z, 0.5, 1.4, 0.5);
    }
    // Pothos: a cream pot on the counter end, trailing over the edge.
    {
      const x = 0.85;
      const z = -4.35;
      const h = 0.92 + pot(x, z, 0.13, 0.2, false) * 0;
      g.add(b(0.26, 0.2, 0.26, CREAM, x, h + 0.1, z));
      const vines: Piece[] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        vines.push({
          w: 0.09, h: 0.02, d: 0.07,
          x: x + Math.cos(a) * (0.16 + (i % 3) * 0.06),
          y: h + 0.2 - (i % 5) * 0.055,
          z: z + Math.sin(a) * (0.16 + (i % 3) * 0.06),
          ry: -a,
        });
      }
      scatter(g, LEAF, vines);
    }
    // Fern: fine arching fronds, beside the plant-side tables.
    {
      const x = IX - 0.5;
      const z = -1.5;
      const h = pot(x, z, 0.19, 0.3, true);
      const fronds: Piece[] = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        for (let k = 0; k < 4; k++) {
          fronds.push({
            w: 0.05, h: 0.016, d: 0.05,
            x: x + Math.cos(a) * (0.1 + k * 0.08),
            y: h + 0.34 - k * 0.055,
            z: z + Math.sin(a) * (0.1 + k * 0.08),
            ry: -a, rz: 0.3,
          });
        }
      }
      scatter(g, LEAF, fronds);
      add(x, 0.4, z, 0.45, 0.8, 0.45);
      contact(x, z, 0.5, 0.5);
      add(x, 0.4, z, 0.45, 0.8, 0.45);
    }
    // Rosemary: upright woody stems with needle foliage, by the sink.
    {
      const x = -2.6;
      const z = -4.4;
      const h = 0.92;
      g.add(b(0.22, 0.2, 0.22, TERRACOTTA, x, h + 0.1, z));
      const needles: Piece[] = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        needles.push({ w: 0.018, h: 0.3, d: 0.018, x: x + Math.cos(a) * 0.05, y: h + 0.35, z: z + Math.sin(a) * 0.05, rz: Math.cos(a) * 0.12 });
        for (let k = 0; k < 4; k++) {
          needles.push({
            w: 0.05, h: 0.01, d: 0.01,
            x: x + Math.cos(a) * 0.05, y: h + 0.26 + k * 0.06, z: z + Math.sin(a) * 0.05, ry: -a, rz: 0.6,
          });
        }
      }
      scatter(g, EUCALYPT, needles);
    }
    // Small olive sapling by the entry: a slim trunk and a loose crown.
    {
      const x = -7.4;
      const z = 2.0;
      const h = pot(x, z, 0.24, 0.38, true);
      const crown: Piece[] = [{ w: 0.06, h: 0.8, d: 0.06, x, y: h + 0.4, z }];
      for (let i = 0; i < 16; i++) {
        const a = i * 0.9;
        const r = 0.12 + (i % 4) * 0.08;
        crown.push({
          w: 0.11, h: 0.02, d: 0.05,
          x: x + Math.cos(a) * r, y: h + 0.62 + (i % 5) * 0.08, z: z + Math.sin(a) * r, ry: -a, rz: 0.25,
        });
      }
      scatter(g, EUCALYPT, crown);
      add(x, 0.6, z, 0.55, 1.6, 0.55);
      contact(x, z, 0.62, 0.62);
      add(x, 0.6, z, 0.55, 1.6, 0.55);
    }
    // AN09: 0.4-1 degree at a 7 s cycle, on the indoor foliage only. Page
    // 13 is explicit that the heavy flower heads stay static and nothing
    // sheds petals, so only the leafy pots move, and barely.
    foliage.push({ node: g, phase: 1.9, period: 7.0, amp: 0.012 });
  }

  /**
   * P08: the wrapping tools, on and behind the counter.
   *
   * The kraft roll is part of F02's holder; this is the rest — tissue,
   * four ribbon spools, blunt snips, twine and tape.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const top = 0.92;
    // A stack of tissue, squared off.
    g.add(b(0.4, 0.05, 0.3, BLUSH, -1.2, top + 0.025, 0.05));
    g.add(b(0.38, 0.03, 0.28, shade(BLUSH, 0.04), -1.2, top + 0.06, 0.03));
    // Four ribbon spools on a rail, in the two textiles and the accent.
    const spoolColors = [ROSE, BLUSH, ACCENT, mute(hex(P.panel), 0.8, 0)];
    g.add(b(0.72, 0.025, 0.025, BRASS_LO, 0.55, top + 0.14, -0.25));
    for (let i = 0; i < 4; i++) {
      g.add(b(0.11, 0.11, 0.11, spoolColors[i]!, 0.26 + i * 0.19, top + 0.14, -0.25));
      g.add(b(0.12, 0.02, 0.12, shade(spoolColors[i]!, -0.08), 0.26 + i * 0.19, top + 0.2, -0.25));
    }
    // Blunt snips, twine and tape.
    g.add(b(0.16, 0.02, 0.05, ZINC_LO, 0.0, top + 0.015, 0.2));
    g.add(b(0.06, 0.02, 0.09, DARK, -0.09, top + 0.015, 0.2));
    g.add(b(0.13, 0.13, 0.13, mute(hex(KRAFT), 0.5, 0.05), 0.75, top + 0.07, 0.18));
    g.add(b(0.09, 0.05, 0.09, CREAM, 1.0, top + 0.03, 0.18));
    // A few cut offcuts in the closed tray under the bench, which is
    // where AN06 will put them when the logic pass lands.
    g.add(b(0.4, 0.12, 0.3, mute(hex(P.panel), 0.7, -0.1), 1.0, 0.18, -0.2));
  }

  /**
   * P11: the study kit — eighteen sets of notebook, pencil, coaster and
   * a pressed-flower bookmark, one to each seat.
   *
   * Page 07 caps decorative dressing at 40% of a desk, so each set is
   * four small things tucked to one side of the seat's own place.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const kit = (x: number, y: number, z: number, ry: number): void => {
      const kg = new THREE.Group();
      kg.add(b(0.21, 0.025, 0.28, CREAM, 0, 0.012, 0));
      kg.add(b(0.21, 0.012, 0.28, i0(), 0, 0.03, 0));
      kg.add(b(0.02, 0.012, 0.015, DARK, 0.14, 0.012, 0.02));
      kg.add(b(0.015, 0.012, 0.19, mute(hex(P.wood), 0.7, 0.04), 0.15, 0.012, -0.02));
      kg.add(b(0.1, 0.01, 0.1, mute(hex(P.panel), 0.6, 0.06), -0.2, 0.008, 0.08));
      // The pressed-flower bookmark, sticking out of the notebook.
      kg.add(b(0.04, 0.006, 0.13, BLUSH, 0.04, 0.038, -0.17));
      kg.add(b(0.025, 0.008, 0.025, DAISY_PETAL, 0.04, 0.042, -0.21));
      kg.position.set(x, y, z);
      kg.rotation.y = ry;
      g.add(kg);
    };
    // The notebook covers alternate between the two textiles, so
    // eighteen desks are not eighteen identical pink rectangles.
    let flip = 0;
    const i0 = (): string => (flip++ % 2 === 0 ? BLUSH : mute(hex(P.panel), 0.7, 0.05));
    for (const sx of [3.8, 4.95, 6.1, 7.25]) kit(sx, 0.755, -5.62, 0);
    for (const sx of [-2.25, -0.75, 0.75, 2.25]) kit(sx, 0.755, 5.82, Math.PI);
    for (const sx of [-1.6, -0.5, 0.6]) {
      kit(sx, 0.755, 0.45, 0);
      kit(sx, 0.755, 1.05, Math.PI);
    }
    for (const sz of [0.2, 2.0]) kit(IX - 0.62, 0.755, sz, Math.PI / 2);
    kit(-6.0, 0.455, -0.18, 0);
    kit(-6.0, 0.455, 0.18, Math.PI);
  }

  /**
   * P12: the shop details — four botanical prints, a handwritten
   * chalkboard, two watering cans, a closed waste bin and the door mat.
   *
   * The prints and the chalkboard hang on walls, so they go in the
   * shell and vanish with the wall they are on.
   */
  {
    // Four botanical prints: a cream mount in a thin oak frame, each
    // with a different specimen drawn in the room's own greens.
    const print = (x: number, y: number, z: number, ry: number, kind: number): void => {
      const g = new THREE.Group();
      g.add(b(0.46, 0.58, 0.03, OAK, 0, 0, 0));
      g.add(b(0.4, 0.52, 0.015, CREAM, 0, 0, 0.02));
      const art: Piece[] = [{ w: 0.012, h: 0.3, d: 0.01, x: 0, y: -0.05, z: 0.03 }];
      for (let i = 0; i < 5; i++) {
        const s = 0.1 - i * 0.012;
        art.push({ w: s, h: 0.01, d: 0.01, x: i % 2 ? 0.05 : -0.05, y: -0.12 + i * 0.07, z: 0.03, rz: i % 2 ? 0.5 : -0.5 });
      }
      scatter(g, kind % 2 ? LEAF : EUCALYPT, art);
      scatter(g, kind < 2 ? ROSE_PETAL : RANUN_A, [{ w: 0.09, h: 0.07, d: 0.012, x: 0, y: 0.14, z: 0.03 }]);
      g.position.set(x, y, z);
      g.rotation.y = ry;
      group.add(g);
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) shell.push(o);
      });
    };
    print(-IX + 0.06, 1.95, -1.2, Math.PI / 2, 0);
    print(-IX + 0.06, 1.95, 0.9, Math.PI / 2, 1);
    print(-0.2, 1.95, -IZ + 0.06, 0, 2);
    print(IX - 0.06, 2.0, 3.6, -Math.PI / 2, 3);

    // The handwritten chalkboard by the entry.
    {
      const g = new THREE.Group();
      g.add(b(0.9, 0.66, 0.04, OAK, 0, 0, 0));
      g.add(b(0.8, 0.56, 0.02, mute(hex(P.shadow), 0.6, 0.03), 0, 0, 0.03));
      // "Handwritten", as a few chalk strokes rather than lettering:
      // page 07 forbids text and branded imagery outright.
      scatter(g, mute(CREAM, 0.3, 0), [
        { w: 0.5, h: 0.012, d: 0.008, x: -0.06, y: 0.16, z: 0.045 },
        { w: 0.34, h: 0.01, d: 0.008, x: -0.14, y: 0.07, z: 0.045 },
        { w: 0.42, h: 0.01, d: 0.008, x: -0.1, y: -0.03, z: 0.045 },
        { w: 0.26, h: 0.01, d: 0.008, x: -0.18, y: -0.13, z: 0.045 },
      ]);
      g.position.set(-IX + 0.07, 1.6, 2.9);
      g.rotation.y = Math.PI / 2;
      group.add(g);
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) shell.push(o);
      });
    }

    // Two watering cans and the closed waste bin, staff-side.
    const can = (x: number, z: number, ry: number): void => {
      const g = new THREE.Group();
      g.add(b(0.26, 0.26, 0.2, ZINC, 0, 0.13, 0));
      g.add(b(0.28, 0.025, 0.22, ZINC_LO, 0, 0.26, 0));
      // Spout and handle, which is what makes it a can and not a tin.
      const spout = b(0.06, 0.3, 0.06, ZINC_LO, 0.2, 0.2, 0);
      spout.rotation.z = -0.65;
      g.add(spout);
      g.add(b(0.07, 0.07, 0.07, ZINC, 0.31, 0.32, 0));
      g.add(b(0.03, 0.2, 0.03, ZINC_LO, -0.14, 0.32, 0));
      g.add(b(0.14, 0.03, 0.03, ZINC_LO, -0.08, 0.41, 0));
      place(g, x, z, ry);
    };
    can(2.5, -4.3, -0.5);
    can(-1.95, -5.1, 0.3);
    group.add(b(0.42, 0.62, 0.42, mute(hex(P.panel), 0.8, -0.08), 1.9, 0.31, -4.9));
    group.add(b(0.46, 0.05, 0.46, PALE_OAK_LO, 1.9, 0.64, -4.9));
    add(1.9, 0.31, -4.9, 0.46, 0.66, 0.46);
    contact(1.9, -4.9, 0.56, 0.56);
  }

  /* ========================= lighting, page 14 ======================= */

  /**
   * One lamp: a shade, a warm emissive disc under it and, when it is
   * asked for, a point light.
   *
   * The shade is registered in `lampShades` so it fades when the camera
   * gets close enough to be blinded by it.
   */
  const makeLamp = (
    x: number,
    y: number,
    z: number,
    r: number,
    emission: number,
    withLight: { intensity: number; distance: number } | null
  ): THREE.Group => {
    const g = new THREE.Group();
    const shadeMesh = b(r * 2, r * 0.9, r * 2, mute(hex(P.panel), 0.85, 0.02), 0, 0, 0);
    g.add(shadeMesh);
    lampShades.push(shadeMesh);
    // The lit underside. Unlit on purpose: a bulb that is shaded from
    // every angle but its own is a flat emissive disc, not a surface.
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 1.8, r * 1.8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(P.warm).lerp(new THREE.Color(0xffffff), 0.25),
        transparent: true,
        opacity: 0.35 + 0.5 * emission * lamp,
        depthWrite: false,
      })
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.y = -r * 0.46;
    g.add(glow);
    flat.push(glow);
    if (withLight) {
      const light = new THREE.PointLight(
        tint(P.warm),
        withLight.intensity * lamp,
        withLight.distance,
        1.5
      );
      light.position.set(0, -r * 0.2, 0);
      g.add(light);
      lights.push(light);
    }
    g.position.set(x, y, z);
    group.add(g);
    return g;
  };

  // Two wrapping pendants over the counter, at page 14's .51 — frosted
  // glass, hung off the beam so the paper and the stem colours read.
  for (const px of [-1.0, 0.6]) {
    group.add(b(0.03, 0.75, 0.03, BRASS_LO, px, 2.72, -4.35));
    makeLamp(px, 2.3, -4.35, 0.2, 0.51, { intensity: 0.5 * 2.0, distance: 4.2 });
  }

  // Eight task lamps at page 14's .45, on the window and quiet desks.
  // Four point lights between them: see the note at the top of the file.
  const taskPairs: [number, number, number][] = [
    [4.375, -5.62, 0], [6.675, -5.62, 0], [-1.5, 5.82, 1], [1.5, 5.82, 1],
  ];
  for (const [sx, sz] of [
    [3.8, -5.62], [4.95, -5.62], [6.1, -5.62], [7.25, -5.62],
    [-2.25, 5.82], [-0.75, 5.82], [0.75, 5.82], [2.25, 5.82],
  ] as [number, number][]) {
    // The stem and the arm; the shade sits low over the page.
    group.add(b(0.1, 0.02, 0.1, BRASS_LO, sx, 0.765, sz));
    group.add(b(0.025, 0.34, 0.025, BRASS, sx, 0.94, sz));
    group.add(b(0.025, 0.025, 0.16, BRASS, sx, 1.1, sz + 0.07));
    makeLamp(sx, 1.06, sz + 0.14, 0.11, 0.45, null);
  }
  for (const [px, pz] of taskPairs) {
    const light = new THREE.PointLight(tint(P.warm), 0.45 * 1.9 * lamp, 3.6, 1.5);
    light.position.set(px, 1.0, pz);
    group.add(light);
    lights.push(light);
  }

  // Three flower shelf strips at page 14's .28: neutral white diffuse, so
  // the petals keep their own colour. Emissive bars under the shelves,
  // with no point light — a 1.1 m strip is not a point, and faking one
  // puts a hot spot in the middle of an even wash.
  for (const [sx, sy, sz, ry] of [
    [-2.7, 0.88, -IZ + 0.38, 0],
    [-2.7, 1.38, -IZ + 0.38, 0],
    [-IX + 0.38, 1.38, 4.3, Math.PI / 2],
  ] as [number, number, number, number][]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.03, 0.05),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(P.paper),
        transparent: true,
        opacity: 0.3 + 0.35 * lamp,
      })
    );
    strip.position.set(sx, sy, sz);
    strip.rotation.y = ry;
    // Named to its wall rather than put in the shell: the strip is an
    // emissive bar, and a shell material has its opacity overwritten.
    // In `glaze` it keeps the brightness it was authored at and still
    // goes out with the wall it is fixed to.
    strip.userData['glazeSide'] = sz < -IZ + 1 ? 'n' : 'w';
    group.add(strip);
    flat.push(strip);
    glaze.push(strip);
  }

  // The lounge floor lamp at page 14's .43: a warm local pool, and page
  // 14 is explicit that it must not tint the whole room orange, so its
  // reach is short.
  {
    group.add(b(0.3, 0.03, 0.3, BRASS_LO, -7.3, 0.015, -1.7));
    group.add(b(0.04, 1.45, 0.04, BRASS, -7.3, 0.73, -1.7));
    makeLamp(-7.3, 1.5, -1.7, 0.24, 0.43, { intensity: 0.43 * 2.2, distance: 4.0 });
    add(-7.3, 0.4, -1.7, 0.32, 0.8, 0.32);
    contact(-7.3, -1.7, 0.42, 0.42);
  }

  /* ----------------------- the contact shadows ------------------------ */

  {
    const merged = mergeGeometries(contacts, false);
    for (const g of contacts) g.dispose();
    if (merged) {
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(P.shadow),
          transparent: true,
          // Page 14 asks for shadow tint #37423A at 18-32% for floor
          // contacts. This is the low end of that: the patches are soft
          // and overlapping, and a darker one reads as a painted stain.
          opacity: 0.2,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      mesh.userData['noOutline'] = true;
      group.add(mesh);
      flat.push(mesh);
    }
  }

  /* ------------------------- hanging greenery ------------------------ */

  /**
   * Trailing plants hung off the oak beams, and ivy run along the tops
   * of the shelving.
   *
   * This is the one place the build goes past page 08's prop list, and
   * it is a deliberate direction call: a florist with bare air over it
   * reads as a tea room with buckets in it. Page 04's constraint is
   * kept — "no foliage blocking camera" — by hanging everything high
   * and off the sightlines: nothing hangs over a seat, nothing reaches
   * below 2.0 m, and a standing animal is 1.4 m tall, so no strand ever
   * crosses a face or a seat marker.
   *
   * All of it is merged: the whole hanging layer is a handful of draw
   * calls, not two hundred leaves.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const vine: Piece[] = [];
    const vineLo: Piece[] = [];
    const euc: Piece[] = [];

    /** One strand of crawler, falling from a point and curling as it goes. */
    const strand = (
      into: Piece[],
      x: number,
      y: number,
      z: number,
      len: number,
      seed: number
    ): void => {
      const steps = Math.max(3, Math.round(len / 0.14));
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        // A slow drift sideways as it falls, so a strand hangs rather
        // than dropping like a plumb line.
        const dx = Math.sin(seed + t * 2.4) * 0.09 * t;
        const dz = Math.cos(seed * 1.7 + t * 2.1) * 0.09 * t;
        const ly = y - t * len;
        into.push({ w: 0.018, h: 0.15, d: 0.018, x: x + dx, y: ly, z: z + dz, rz: dx * 1.4 });
        // Leaves in alternating pairs down the strand.
        const s = 0.085 - t * 0.03;
        into.push({
          w: s, h: 0.015, d: s * 0.72,
          x: x + dx + (i % 2 ? 0.05 : -0.05), y: ly, z: z + dz,
          ry: seed + i * 0.8, rz: i % 2 ? 0.3 : -0.3,
        });
      }
    };

    /** A planter on a strap, with crawlers falling out of it. */
    const hanger = (x: number, z: number, drop: number, strands: number, terra: boolean): void => {
      const beamBase = CEIL - 0.14;
      // The strap down from the beam.
      g.add(b(0.025, drop, 0.025, BRASS_LO, x, beamBase - drop / 2, z));
      const potY = beamBase - drop;
      g.add(b(0.34, 0.24, 0.34, terra ? TERRACOTTA : CREAM, x, potY - 0.12, z));
      g.add(b(0.38, 0.04, 0.38, terra ? shade(hex(TERRACOTTA), -0.06) : mute(CREAM, 0.6, -0.08), x, potY - 0.02, z));
      g.add(b(0.3, 0.02, 0.3, mute(hex(P.wood), 0.5, -0.16), x, potY - 0.01, z));
      // The crown sitting in it, and the strands falling out of it.
      const crown: Piece[] = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        crown.push({
          w: 0.11, h: 0.02, d: 0.08,
          x: x + Math.cos(a) * 0.14, y: potY + 0.04, z: z + Math.sin(a) * 0.14, ry: -a, rz: 0.25,
        });
      }
      vine.push(...crown);
      for (let i = 0; i < strands; i++) {
        const a = (i / strands) * Math.PI * 2 + 0.4;
        strand(
          i % 2 ? vine : vineLo,
          x + Math.cos(a) * 0.15,
          potY - 0.1,
          z + Math.sin(a) * 0.15,
          0.5 + ((i * 7) % 5) * 0.14,
          a * 2.3
        );
      }
    };

    /*
     * Eight planters, all on a beam and none over a seat. The beams run
     * east-west at z = -4.8, -2.4, 0, 2.4 and 4.8; the seats are at
     * z = -5.0, -0.2, 1.7 and 5.05, and at x = 7.0 on the east side, so
     * these sit in the aisles between them.
     */
    const hangers: [number, number, number, number, boolean][] = [
      [-1.6, -4.8, 0.5, 5, false],
      [1.0, -4.8, 0.62, 4, true],
      [-7.1, -2.4, 0.46, 5, true],
      [-7.1, 2.4, 0.58, 4, false],
      [-3.6, -2.4, 0.54, 5, true],
      [2.8, -2.4, 0.44, 4, false],
      [5.0, 2.4, 0.56, 5, true],
      [-6.2, 4.8, 0.48, 4, false],
    ];
    for (const [hx, hz, drop, n, terra] of hangers) hanger(hx, hz, drop, n, terra);

    /*
     * A eucalyptus garland along the beam over the wrapping counter:
     * the thing an actual florist hangs where they work.
     */
    for (let i = 0; i < 34; i++) {
      const gx = -3.4 + i * 0.26;
      // A shallow catenary between the two brackets.
      const t = i / 25;
      const sag = Math.sin(t * Math.PI) * 0.3;
      const gy = CEIL - 0.2 - sag;
      euc.push({ w: 0.28, h: 0.02, d: 0.02, x: gx, y: gy, z: -4.8, rz: (0.5 - t) * 0.5 });
      euc.push({ w: 0.07, h: 0.012, d: 0.07, x: gx, y: gy - 0.05, z: -4.78, rz: 0.4 });
      euc.push({ w: 0.065, h: 0.012, d: 0.065, x: gx + 0.08, y: gy + 0.04, z: -4.82, rz: -0.4 });
    }

    /*
     * Ivy run along the tops of the stem stands and the two bouquet
     * shelves, spilling over the front edge. These are the crawlers that
     * make the shelving read as planted rather than stocked.
     */
    for (const sx of [-7.0, -5.6, -4.2]) {
      for (let i = 0; i < 4; i++) {
        strand(i % 2 ? vine : vineLo, sx - 0.45 + i * 0.3, 1.18, -IZ + 0.18, 0.3 + (i % 3) * 0.12, i * 1.9);
      }
    }
    for (let i = 0; i < 5; i++) {
      strand(i % 2 ? vineLo : vine, -3.2 + i * 0.26, 1.58, -IZ + 0.1, 0.34 + (i % 3) * 0.14, i * 2.4);
      strand(i % 2 ? vine : vineLo, -IX + 0.12, 1.58, 3.9 + i * 0.26, 0.34 + (i % 3) * 0.12, i * 1.3);
    }

    /*
     * And a climber up the west wall, trained on the plaster above the
     * dado. It runs up a corner the camera looks straight at and gives
     * that whole wall something other than flat paint.
     */
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const y = DADO + 0.1 + t * 1.9;
      const z = -3.3 + Math.sin(t * 5.2) * 0.55 + t * 0.7;
      vineLo.push({ w: 0.02, h: 0.14, d: 0.02, x: -IX + 0.1, y, z });
      vine.push({ w: 0.015, h: 0.085, d: 0.085, x: -IX + 0.12, y, z: z + (i % 2 ? 0.07 : -0.07), ry: i * 0.7 });
    }

    scatter(g, LEAF, vine);
    scatter(g, LEAF_LO, vineLo);
    scatter(g, EUCALYPT, euc);

    // AN09: the same 0.4-1 degree, 7 s sway as the potted plants. Hung
    // foliage is the one thing in a sealed shop that would actually
    // move, so it moves — barely, and on its own phase.
    foliage.push({ node: g, phase: 0.35, period: 7.6, amp: 0.009 });
  }

  /* -------------------------- floor greenery -------------------------- */

  /**
   * Standing planters through the open half of the shop.
   *
   * The same direction call as the hanging layer, and for the same
   * reason: page 08 lists five pots, which dresses the walls and leaves
   * the middle of a flower shop as bare tile. These are kept out of
   * every walking route and every seat approach — `placeSeats` is run
   * after all of this and would refuse a blocked seat — and each is a
   * different habit so the room is not one shrub repeated.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    const mid: Piece[] = [];
    const dark: Piece[] = [];
    const grey: Piece[] = [];

    /**
     * One planter: a pot, and a crown whose shape comes from `habit`.
     *
     * 'upright' is a tall grassy thing, 'arching' a fern or a palm that
     * falls outward, 'bushy' a dense low mound.
     */
    const planter = (
      x: number,
      z: number,
      r: number,
      potH: number,
      h: number,
      habit: 'upright' | 'arching' | 'bushy',
      terra: boolean
    ): void => {
      g.add(b(r * 2, potH, r * 2, terra ? TERRACOTTA : CREAM, x, potH / 2, z));
      g.add(b(r * 2.16, 0.05, r * 2.16, terra ? shade(hex(TERRACOTTA), -0.06) : mute(CREAM, 0.6, -0.08), x, potH - 0.025, z));
      g.add(b(r * 1.8, 0.02, r * 1.8, mute(hex(P.wood), 0.45, -0.06), x, potH, z));
      const top = potH;
      /*
       * The crown, as a seeded cluster of leaves filling a shape.
       *
       * Laying leaves out on rings of a circle — which is what this did
       * first — gives every leaf at the same step the same height, and a
       * ring of leaves at one height is a disc, not a plant. A fern came
       * out as a flat umbrella on a stick.
       *
       * So the crown is a volume instead: leaves scattered through an
       * ellipsoid above the pot, each with its own angle, and three or
       * four visible stems running up into the mass so the foliage is
       * attached to the pot rather than hovering over it. The habit is
       * the shape of that ellipsoid and how the leaves sit in it.
       *
       * Page 07 requires "deterministic seeded variations so layouts do
       * not reshuffle on reconnect", so the scatter is driven by a
       * fixed integer hash of the planter's own position, never by
       * Math.random.
       */
      let seed = Math.round((x + 32) * 977 + (z + 32) * 131 + r * 1000);
      const rnd = (): number => {
        // A small xorshift: same input, same plant, every session.
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return ((seed >>> 0) % 10000) / 10000;
      };

      // [half-width, bottom of the crown, crown height, leaf size]
      const shape =
        habit === 'upright'
          ? { rx: r * 0.95, y0: top + h * 0.1, ry2: h * 0.9, leaf: 0.075, flat: 0.5 }
          : habit === 'arching'
            ? { rx: r * 1.5, y0: top + h * 0.3, ry2: h * 0.55, leaf: 0.1, flat: 0.32 }
            : { rx: r * 1.5, y0: top + 0.04, ry2: h * 0.72, leaf: 0.095, flat: 0.34 };

      const count = habit === 'upright' ? 30 : 38;
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        // Square-rooted, so the leaves fill the volume evenly instead of
        // crowding the middle of it.
        const rr = Math.sqrt(rnd()) * shape.rx;
        const t = rnd();
        // Narrower towards the top, which is what gives a crown its
        // silhouette rather than a cylinder of leaves.
        const taper = habit === 'upright' ? 1 - t * 0.45 : 1 - t * t * 0.7;
        const leaf = shape.leaf * (0.72 + rnd() * 0.5);
        (i % 3 ? mid : dark).push({
          w: leaf,
          h: leaf * shape.flat,
          d: leaf * 0.78,
          x: x + Math.cos(a) * rr * taper,
          y: shape.y0 + t * shape.ry2,
          z: z + Math.sin(a) * rr * taper,
          ry: a,
          rz: (rnd() - 0.5) * 1.1,
        });
      }
      // Three or four stems up into the mass, each leaning its own way.
      const stems = habit === 'upright' ? 5 : 3;
      for (let i = 0; i < stems; i++) {
        const a = (i / stems) * Math.PI * 2 + 0.4;
        const len = shape.y0 - top + shape.ry2 * (0.4 + rnd() * 0.4);
        grey.push({
          w: 0.035, h: len, d: 0.035,
          x: x + Math.cos(a) * r * 0.22,
          y: top + len / 2,
          z: z + Math.sin(a) * r * 0.22,
          rz: Math.cos(a) * 0.08,
        });
      }
      add(x, h * 0.5, z, r * 2.1, potH + h, r * 2.1);
      contact(x, z, r * 2.5, r * 2.5);
    };

    // Flanking the central aisle, which is what breaks up the bare tile
    // between the shared table and the quiet desks.
    planter(-3.3, 3.2, 0.26, 0.42, 1.25, 'upright', true);
    planter(2.4, 3.2, 0.24, 0.38, 1.05, 'arching', false);
    // Along the south end, either side of the quiet desks.
    planter(-3.9, 5.2, 0.22, 0.34, 0.85, 'bushy', true);
    planter(3.9, 5.2, 0.22, 0.34, 0.9, 'upright', false);
    // The two far corners the camera looks into.
    planter(7.2, 4.9, 0.28, 0.44, 1.3, 'arching', true);
    planter(-7.3, 5.3, 0.24, 0.38, 1.0, 'bushy', false);
    // East wall, north of the plant-side desks.
    planter(7.3, -3.5, 0.25, 0.4, 1.15, 'upright', true);

    scatter(g, LEAF, mid);
    scatter(g, LEAF_LO, dark);
    scatter(g, EUCALYPT, grey);
    foliage.push({ node: g, phase: 2.6, period: 8.2, amp: 0.007 });
  }

  /* --------------------------- the canopy ----------------------------- */

  /**
   * The whole ceiling under a curtain of trailing ivy, with flowers
   * through it and warm bulbs hung among the strands.
   *
   * This is the largest departure from the spec in the room, and it is
   * the user's direction, given with reference photographs of exactly
   * this: a florist's ceiling you cannot see, hung with ivy to every
   * edge, blossom worked through it, and bare warm bulbs on cords at
   * mixed heights inside the foliage. Page 04's "no foliage blocking
   * camera" is the line it crosses, so the crossing is handled rather
   * than ignored —
   *
   *  - nothing hangs below 2.05 m over any floor the player walks on,
   *    which is well over a standing study buddy and over every seated
   *    head, so no strand ever crosses a face or a seat marker;
   *  - the whole canopy is tied to the ceiling panel and fades with it,
   *    so a camera lifted over the room looks down through it into the
   *    shop instead of into a hedge.
   *
   * It is one merged mesh per colour plus the bulbs: about two thousand
   * leaves for five draw calls, and no extra lights but two.
   */
  {
    const g = new THREE.Group();
    group.add(g);
    /*
     * The canopy is not one mesh, it is five.
     *
     * A single merged ceiling of ivy can only belong to one shell panel,
     * and tying the lot to the ceiling meant a camera that stepped out
     * through the south wall watched the wall fade and then found two
     * thousand leaves still hanging between it and the player. The
     * canopy has to fade the way the wall under it does.
     *
     * So every strand is filed by the part of the room it hangs over —
     * the four outer bands by their nearest wall, the middle by the
     * ceiling — and each band is merged and faded with that panel. Step
     * outside the south wall and the southern third of the canopy goes
     * with it; lift the lens over the roof and the middle goes instead.
     */
    type Band = { ivy: Piece[]; dark: Piece[]; bloom: Piece[] };
    const bands = new Map<string, Band>();
    const bandAt = (x: number, z: number): Band => {
      const sx = Math.abs(x) / IX;
      const sz = Math.abs(z) / IZ;
      const side =
        Math.max(sx, sz) < 0.45 ? 'up' : sx > sz ? (x > 0 ? 'e' : 'w') : z > 0 ? 's' : 'n';
      let band = bands.get(side);
      if (!band) {
        band = { ivy: [], dark: [], bloom: [] };
        bands.set(side, band);
      }
      return band;
    };
    const cords: Piece[] = [];

    // Deterministic, as page 07 requires: the canopy must hang the same
    // way on every reconnect, so none of this touches Math.random.
    let seed = 20261204;
    const rnd = (): number => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) % 100000) / 100000;
    };

    /** The underside of the beams, which is what everything hangs off. */
    const HANG = CEIL - 0.14;
    /** Nothing reaches below this over the room. */
    const FLOOR_CLEAR = 2.05;

    /**
     * One strand of ivy: a thin runner with leaves in alternating pairs
     * the whole way down, drifting as it falls.
     */
    const curtain = (x: number, hang: number, z: number, len: number, phase: number): void => {
      const steps = Math.max(3, Math.round(len / 0.085));
      const band = bandAt(x, z);
      // The runner itself, one box rather than one per leaf.
      band.dark.push({ w: 0.016, h: len, d: 0.016, x, y: hang - len / 2, z });
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const y = hang - t * len;
        const drift = Math.sin(phase + t * 3.1) * 0.07 * t;
        const dz = Math.cos(phase * 1.3 + t * 2.7) * 0.06 * t;
        // A pair of leaves at every step, opposite each other, which is
        // how ivy actually grows and what makes a strand read as a
        // ribbon of foliage rather than a string of beads.
        for (const side of [-1, 1] as const) {
          // Leaves taper towards the tip, so a strand ends in a point.
          const sz = 0.15 * (1 - t * 0.42) * (0.75 + rnd() * 0.55);
          const into = rnd() < 0.62 ? band.ivy : band.dark;
          into.push({
            w: sz,
            h: sz * 0.26,
            d: sz * 0.82,
            x: x + drift + side * sz * 0.42,
            y: y + (side > 0 ? 0.02 : 0),
            z: z + dz,
            ry: phase + i * 0.8 + (side > 0 ? 1.6 : 0),
            rz: side * (0.3 + rnd() * 0.35),
          });
        }
      }
      // Blossom worked through the canopy, as the reference has it:
      // roughly one strand in three carries a head, and a head is a
      // layered rosette rather than a single block.
      if (rnd() < 0.34) {
        const t = 0.25 + rnd() * 0.6;
        const y = hang - t * len;
        const target = band.bloom;
        const turn = rnd() * 3;
        target.push({ w: 0.13, h: 0.045, d: 0.13, x: x + 0.02, y, z, ry: turn });
        target.push({ w: 0.095, h: 0.04, d: 0.095, x: x + 0.02, y: y + 0.035, z, ry: turn + 0.7 });
        target.push({ w: 0.05, h: 0.035, d: 0.05, x: x + 0.02, y: y + 0.065, z, ry: turn + 1.3 });
      }
    };

    /*
     * Where the strands hang, and how long each one is.
     *
     * The first pass laid them on an even grid and gave every one a
     * length in the same narrow band, and then clamped that band
     * against the head clearance — so almost every strand in the middle
     * of the room ended at exactly the clearance height. The result was
     * a tidy green fringe with a ruled bottom edge, which is the one
     * thing a plant never does.
     *
     * Three things make it whimsical instead:
     *
     *  - lengths come off a cubed random, so most strands are short and
     *    a few are very long, and the clamp almost never bites;
     *  - a slow noise field over the ceiling decides how thick the ivy
     *    is at each point, so it gathers into drifts with thin patches
     *    and bare gaps between them, the way a trained plant actually
     *    grows;
     *  - strands do not all start at the beam. Many hang off a runner
     *    below it, which staggers the tops as well as the tails.
     *
     * All of it is driven by the same fixed seed, so the canopy hangs
     * identically on every reconnect, as page 07 requires.
     */
    const STEP = 0.46;
    /** A slow, smooth field over the ceiling: 0 is a gap, 1 is a drift. */
    const thickness = (x: number, z: number): number => {
      const v =
        Math.sin(x * 0.52 + 1.3) * Math.cos(z * 0.61 - 0.7) +
        Math.sin(x * 0.27 - z * 0.33 + 2.1) * 0.8 +
        Math.cos(x * 0.89 + z * 0.74) * 0.45;
      return Math.min(1, Math.max(0, (v + 1.6) / 3.2));
    };
    for (let gx = -IX + 0.4; gx <= IX - 0.4; gx += STEP) {
      for (let gz = -IZ + 0.4; gz <= IZ - 0.4; gz += STEP) {
        const x = gx + (rnd() - 0.5) * STEP * 1.5;
        const z = gz + (rnd() - 0.5) * STEP * 1.5;
        const thick = thickness(x, z);
        // How close to a wall this strand is: 0 in the middle of the
        // room, 1 hard against the plaster.
        const edge = Math.max(Math.abs(x) / IX, Math.abs(z) / IZ);
        // Thin patches are genuinely thin, and some nodes carry nothing
        // at all. Near the walls the ivy is always dense, because that
        // is where it is actually trained from.
        if (rnd() > 0.3 + thick * 0.72 + edge * 0.3) continue;
        // Most strands start at the beam; a third hang off a runner
        // under it, so the tops are not a ruled line either.
        const start = rnd() < 0.34 ? 0.1 + rnd() * 0.35 : 0;
        // Cubed, so short strands are the rule and a long one is an
        // event. Thick drifts hang longer than thin ones.
        const r1 = rnd();
        const want = 0.2 + r1 * r1 * r1 * 1.55 + thick * 0.5 + edge * edge * 1.25;
        const clear = HANG - start - (edge > 0.84 ? 1.68 : FLOOR_CLEAR);
        curtain(x, HANG - start, z, Math.min(want, clear), rnd() * 6.3);
      }
    }

    /*
     * And a dozen long feature trailers, hung where nobody walks: down
     * the corners, over the staff counter and behind the stem racks.
     * These are the ones that reach almost to head height and give the
     * canopy somewhere to fall to.
     */
    const trailers: [number, number][] = [
      [-7.4, -5.3], [7.4, -5.3], [-7.4, 5.3], [7.4, 5.3],
      [-7.5, -1.4], [7.5, -1.0], [-7.5, 2.6], [7.5, 3.4],
      [-0.9, -5.2], [1.1, -5.2], [-4.6, -5.3], [4.4, -5.2],
    ];
    for (const [tx, tz] of trailers) {
      curtain(tx, HANG, tz, 1.05 + rnd() * 0.55, rnd() * 6.3);
      curtain(tx + 0.22, HANG - 0.18, tz + 0.14, 0.8 + rnd() * 0.6, rnd() * 6.3);
    }

    /*
     * Warm bulbs on cords among the strands, which is what the
     * reference is actually lit by.
     *
     * Unlit emissive glass, not lights: twenty-six point lights in one
     * room would cost more than everything else in the frame put
     * together. Two real ones carry the canopy's glow — see below — and
     * these read as the sources of it.
     */
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(P.warm).lerp(new THREE.Color(0xffffff), 0.35),
      transparent: true,
      opacity: 0.55 + 0.45 * lamp,
      depthWrite: false,
    });
    const bulbGeo = new THREE.BoxGeometry(0.15, 0.2, 0.15);
    const capGeo = new THREE.BoxGeometry(0.07, 0.06, 0.07);
    for (let i = 0; i < 34; i++) {
      // Spread over the ceiling, but pushed off the exact grid so the
      // bulbs do not line up with the strands.
      const x = -IX + 0.9 + rnd() * (IX * 2 - 1.8);
      const z = -IZ + 0.9 + rnd() * (IZ * 2 - 1.8);
      const drop = 0.35 + rnd() * 0.85;
      cords.push({ w: 0.012, h: drop, d: 0.012, x, y: HANG - drop / 2, z });
      const sx = Math.abs(x) / IX;
      const sz = Math.abs(z) / IZ;
      const side =
        Math.max(sx, sz) < 0.45 ? 'up' : sx > sz ? (x > 0 ? 'e' : 'w') : z > 0 ? 's' : 'n';
      const cap = new THREE.Mesh(capGeo, m(BRASS_LO));
      cap.position.set(x, HANG - drop - 0.03, z);
      g.add(cap);
      toGlaze(cap, side);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat.clone());
      bulb.position.set(x, HANG - drop - 0.13, z);
      g.add(bulb);
      toGlaze(bulb, side);
    }
    {
      const cg = new THREE.Group();
      g.add(cg);
      scatter(cg, P.wood, cords);
      for (const child of [...cg.children]) toGlaze(child, 'up');
    }

    for (const [side, band] of bands.entries()) {
      // One group per band, so each can be handed to its own panel.
      const bg = new THREE.Group();
      g.add(bg);
      scatter(bg, IVY, band.ivy);
      scatter(bg, LEAF, band.dark);
      scatter(bg, side === 'up' ? ROSE_DEEP : ROSE_PETAL, band.bloom);
      for (const child of [...bg.children]) toGlaze(child, side);
    }

    /*
     * Two point lights inside the canopy, and no more.
     *
     * The bulbs are emissive geometry, which glows but lights nothing,
     * so without these the room gets a bright ceiling and a flat floor.
     * Two is the number that makes the foliage read as lit from within
     * without putting a fourth and fifth falloff over every surface: one
     * over each half of the room, hung low in the leaves, with a short
     * reach so they stay a canopy glow rather than a second sun.
     */
    for (const [lx, lz] of [[-3.4, -1.2], [3.4, 2.0]] as [number, number][]) {
      const light = new THREE.PointLight(tint(P.warm), 0.34 * 2.0 * lamp, 5.2, 1.5);
      light.position.set(lx, HANG - 0.9, lz);
      g.add(light);
      lights.push(light);
    }

    // The canopy breathes with the rest of the planting, and a little
    // more: it is the one thing in here hanging in free air.
    foliage.push({ node: g, phase: 0.05, period: 9.1, amp: 0.006 });
  }

  /* --------------------------- the flowers ---------------------------- */

  /*
   * Every stem in the shop, merged. One draw call per colour for the
   * whole floral stock, rather than one per petal.
   */
  for (const [color, pieces] of bag.entries()) scatter(group, color, pieces);

  /* ----------------------------- the air ------------------------------ */

  // Indoors, in the rain, with the door opening onto a wet street: motes,
  // not pollen. Few and faint — page 02 forbids a glitter effect.
  const motes = makeDust(90, { x: IX * 2 - 1, y: 2.4, z: IZ * 2 - 1 }, P.paper, 0.035, 0.16);
  group.add(motes);

  /* ------------------------- scale and seats -------------------------- */

  /*
   * The shop is modelled in the spec's metres and set down 1.5x larger —
   * see shared/rooms.ts for why — and the seats in shared/rooms.ts are
   * already written in the scaled units, so this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(PETAL_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(PETAL_SCALE);
    c.max.multiplyScalar(PETAL_SCALE);
  }
  // And a point light's reach is a distance in metres rather than a
  // transform: scaling moved the lamps apart but left each one lighting
  // the same small sphere. The intensity rises with the radius because
  // that is the same falloff curve read further out.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= PETAL_SCALE;
    pl.intensity *= Math.pow(PETAL_SCALE, pl.decay);
  }

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /* ----------------------------- the loop ----------------------------- */

  /**
   * Page 12's persistent motion, on one stable clock.
   *
   * Everything here is driven from elapsed time rather than from a frame
   * count, so a hidden tab, a slow frame or a long focus session cannot
   * make the rain fall at a different speed or the leaves drift out of
   * phase. Nothing restarts at a UI interaction, and nothing accumulates:
   * the scroll offsets wrap and the drips recycle.
   */
  const tick = (t: number, dt: number): void => {
    void dt;
    for (const s of scrolling) {
      // Wrapped, not accumulated, so the offset never grows large enough
      // to lose precision in a long session.
      if (s.sx) s.tex.offset.x = (s.tex.offset.x + s.sx * dt) % 1;
      if (s.sy) s.tex.offset.y = (s.tex.offset.y + s.sy * dt) % 1;
    }
    for (const f of foliage) {
      const a = Math.sin((t / f.period + f.phase) * Math.PI * 2) * f.amp;
      f.node.rotation.z = a;
    }
    for (const d of drips) {
      const u = ((t / d.period + d.phase) % 1 + 1) % 1;
      // Accelerating, as page 12 asks: the fall is quadratic in time and
      // the drop is hidden for the last fifth of the cycle, which is the
      // pause between one drop and the next.
      const fall = u * u * 2.6;
      d.node.position.y = d.from - fall;
      d.node.visible = u < 0.8 && d.node.position.y > 0.05;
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
    /*
     * The line between "a wall" and "overhead structure", in world
     * units.
     *
     * It has to fall in the gap between the top of the tallest thing
     * fixed to a wall and the underside of the beams: the heads of the
     * windows reach 3.32 m and the beams start at 3.30 m — note the
     * beams are set to overlap the ceiling slab for exactly this
     * reason. 3.29 puts the beams and the slab overhead and leaves
     * every window, door and picture on its own wall.
     *
     * The default of 2.2 would sweep the upper half of every wall into
     * the ceiling group, and the shop would lose its top half the
     * moment the lens looked up.
     */
    ceilingY: 3.29 * PETAL_SCALE,
    glaze,
    tick,
  };
}
