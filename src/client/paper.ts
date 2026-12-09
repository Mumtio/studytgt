import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, PAPER_PALETTE as P, PAPER_SCALE } from '../shared/rooms';
import { matte, surface } from './mats';
import {
  applyShadows,
  b,
  canvasTex,
  colliderAt,
  makeDust,
  mute,
  placeSeats,
  scatter,
  shade,
  type Piece,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * The Paper Corner.
 *
 * The sixth room, built from its environment spec: a 16 x 12 m
 * Japanese-inspired stationery shop on an overcast morning, with a
 * public journalling table, test pens, letter-writing desks, neatly
 * sorted paper and eighteen seats.
 *
 * Everything the spec inventories is here: eight architecture assets,
 * twelve pieces of furniture and twelve kinds of prop, at the counts and
 * the dimensions pages 04 to 08 give. The asset IDs are kept in the
 * comments so a piece on screen can be traced back to the line of the
 * spec that asked for it.
 *
 * Three readings are this build's rather than the plan's, and all three
 * are recorded where they are used:
 *
 *  - Which wall the windows are on. Page 03's diagram puts the camera
 *    and the entrance in the south, page 04 lists three "front windows",
 *    and page 14 says the daylight is "diffuse from east". Page 05 then
 *    calls the letter desks "window side" and page 06 puts the pen-test
 *    counter on the "east wall" -- and both of those zones are in the
 *    east half of the plan. The rule for a spec that disagrees with
 *    itself is to follow the text, and three pieces of text say east
 *    against one diagram, so the glazing is the east wall and the door
 *    stays in the south-west where page 03 puts it. The shop is called
 *    The Paper Corner, and a corner shop has its door on one street and
 *    its window on the other, so the two are not in conflict on the
 *    ground.
 *
 *  - Which two walls are panelled. Page 04 A02 gives a quantity of two
 *    for a 1.0 m dusty blue lower panel. Panelling all four would put
 *    powder blue far past the 15% page 02 allows it, so it goes on the
 *    two solid walls -- north and west -- and the south and east keep
 *    their shopfront and their glass.
 *
 *  - The eave of the fixed camera. Page 01 asks for a "fixed
 *    three-quarter cutaway"; this game has a free orbit camera and fades
 *    whichever wall it is behind, which is a superset of that view, so
 *    the room is built to be legible from any side rather than from one.
 *
 * Like the lodge and the carriage and unlike the park it is shaded
 * rather than outlined. Page 01 asks for "rounded but physically
 * plausible objects, textured matte materials, clean silhouettes", and
 * a room that is 42% ivory plaster by area is carried entirely by
 * falloff across a surface -- a thick ink line would flatten it.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.paper;

/* --------------------------- the envelope --------------------------- */

/**
 * Half the plan, in the spec's own metres: 12 x 8 m.
 *
 * Page 03's heading says 16 x 12. See PAPER_HALF_X in shared/rooms.ts
 * for why this is smaller and what page 03 and page 18 say about their
 * own plan being a zone map rather than a construction drawing. Every
 * furniture dimension on pages 05 and 06 is unchanged; what came out is
 * the bare floor between the zones.
 */
const IX = 6;
const IZ = 4;
/** Wall thickness. Not given; thin enough to read as a shop partition. */
const WT = 0.16;
/** Page 04 A06: a 3.2 m ivory plaster ceiling. */
const CEIL = 3.2;
/** Page 04 A02: the dusty blue lower panel, and its 4 cm trim. */
const DADO = 1.0;
const TRIM = 0.04;

/** Page 04 A01: three 1.5 x 2.45 m front windows, on the east glass. */
const WIN_W = 1.5;
const WIN_H = 2.45;
const WIN_SILL = 0.45;
const WIN_TOP = WIN_SILL + WIN_H;
/** Their centres down the east wall, evenly across its eight metres. */
const WIN_Z = [-2.7, -0.5, 1.7] as const;

/** Page 04 A04: the entry door, .95 x 2.1 m, in the south-west. */
const DOOR_X = -4.2;
const DOOR_W = 0.95;
const DOOR_H = 2.1;
/** Page 04 A08: the staff storage door, .85 x 2.1 m, behind the checkout. */
const STORE_X = -0.1;
const STORE_W = 0.85;

/**
 * Deterministic variation, per page 07: "Place using deterministic
 * seeded variations so layouts do not reshuffle on reconnect."
 *
 * A plain counter-driven hash rather than Math.random, so the thirty-six
 * notebooks lean at the same angles in every session and on every
 * client, and a player who reconnects finds the shelf they left.
 */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ---------------------------- the textures --------------------------- */

/**
 * Page 04 A03: 15 x 85 cm pale oak boards with a satin finish and thin
 * neutral joints.
 *
 * One tile is one board end-to-end, so the repeat below lays them at the
 * real size rather than at whatever looked right. The joint is the floor
 * token darkened, not a black line: page 04 asks for "thin neutral
 * joints" and page 02 forbids a colour that is not in the set.
 */
function floorTexture(): THREE.Texture {
  const S = 128;
  const t = canvasTex(S, (ctx) => {
    const base = `#${P.floor.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    // Lengthwise grain, per page 05's surface-detail note: fine, matte.
    // Stronger than the first pass, which drew it at three hundredths
    // of a stop and rendered as a plain beige sheet at playing height.
    const rnd = seeded(0x9a71);
    for (let i = 0; i < 300; i++) {
      const y = rnd() * S;
      ctx.fillStyle = rnd() > 0.5 ? shade(base, -0.075) : shade(base, 0.045);
      ctx.fillRect(rnd() * S, y, 10 + rnd() * 30, 1);
    }
    // The joints: one board is 85 x 15 cm, so eight courses across the
    // tile, staggered by a third of a board the way a floor is laid.
    ctx.fillStyle = shade(base, -0.17);
    for (let r = 0; r <= 8; r++) {
      const y = (r * S) / 8;
      ctx.fillRect(0, y, S, 2);
      const off = (r % 3) * (S / 3);
      ctx.fillRect((off + S / 3) % S, y, 2, S / 8);
      ctx.fillRect((off + (2 * S) / 3) % S, y, 2, S / 8);
    }
    // A soft per-board tint, so no two boards are the same value: the
    // thing that actually makes a floor read as boards rather than as
    // a sheet with lines ruled on it.
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = shade(base, (rnd() - 0.5) * 0.07);
        ctx.globalAlpha = 0.55;
        ctx.fillRect((c * S) / 3 + 1, (r * S) / 8 + 2, S / 3 - 2, S / 8 - 3);
        ctx.globalAlpha = 1;
      }
    }
  });
  // 12 m of floor at 0.85 m a board is a shade over fourteen courses.
  t.repeat.set(12 / 0.85 / 8, 8 / 0.85 / 8);
  return t;
}

/**
 * Ivory plaster, for the wall above the dado. Page 14 warns twice about
 * blowout on paper, so the only thing in here is a very slight tooth --
 * enough that a flat wall is not a flat fill, and no more.
 */
function plasterTexture(): THREE.Texture {
  const S = 64;
  const t = canvasTex(S, (ctx) => {
    const base = `#${P.wall.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    const rnd = seeded(0x51c3);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = rnd() > 0.5 ? shade(base, -0.018) : shade(base, 0.014);
      ctx.fillRect(rnd() * S, rnd() * S, 1, 1);
    }
  });
  t.repeat.set(6, 2);
  return t;
}

/**
 * Page 04 A05: a pale pegboard panel with 2.5 cm hole spacing.
 *
 * The holes are drawn rather than modelled -- there are several hundred
 * across the two boards, and each one is two millimetres of a surface
 * nobody gets closer than a metre to.
 */
function pegboardTexture(): THREE.Texture {
  const S = 64;
  const t = canvasTex(S, (ctx) => {
    const base = `#${P.paper.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = shade(base, -0.16);
    for (let y = 4; y < S; y += 8) {
      for (let x = 4; x < S; x += 8) ctx.fillRect(x, y, 2, 2);
    }
  });
  // 2.5 cm spacing: eight holes to a tile means a tile is 20 cm.
  t.repeat.set(6, 8.5);
  return t;
}

/**
 * The street beyond the glass: cream shopfronts and pale grey pavement,
 * per pages 01 and 04.
 *
 * Drawn rather than modelled because page 03 says to "Mask exterior
 * behind the actual window, opening or railing" -- it is a backdrop seen
 * through three 1.5 m openings, and nobody walks in it. Page 04 adds
 * "no readable faces or ads", so there is no lettering anywhere on it.
 */
function streetTexture(): THREE.Texture {
  const S = 256;
  const t = canvasTex(S, (ctx) => {
    const sky = `#${P.sky.toString(16).padStart(6, '0')}`;
    const cream = `#${P.wall.toString(16).padStart(6, '0')}`;
    // A flat overcast sky down to the roofline.
    ctx.fillStyle = shade(sky, 0.05);
    ctx.fillRect(0, 0, S, S);
    // Cream shopfronts opposite, their windows the cool token so they
    // read as glass rather than as holes.
    const rnd = seeded(0x2f08);
    let x = 0;
    while (x < S) {
      const w = 34 + Math.floor(rnd() * 28);
      const top = 26 + Math.floor(rnd() * 30);
      ctx.fillStyle = rnd() > 0.5 ? cream : shade(cream, -0.06);
      ctx.fillRect(x, top, w, S - top);
      ctx.fillStyle = shade(`#${P.cool.toString(16).padStart(6, '0')}`, -0.04);
      for (let wy = top + 14; wy < S - 96; wy += 30) {
        for (let wx = x + 7; wx < x + w - 12; wx += 20) ctx.fillRect(wx, wy, 12, 16);
      }
      // A shallow shopfront awning in the muted mauve, for a little
      // colour at the top of the window without a sign on it.
      ctx.fillStyle = mute(`#${P.textile2.toString(16).padStart(6, '0')}`, 0.5, -0.05);
      ctx.fillRect(x, S - 104, w, 7);
      x += w + 2;
    }
    // Pale grey pavement, and the road beyond the kerb.
    ctx.fillStyle = mute(`#${P.panel.toString(16).padStart(6, '0')}`, 0.18, 0.2);
    ctx.fillRect(0, S - 92, S, 92);
    ctx.fillStyle = shade(mute(`#${P.panel.toString(16).padStart(6, '0')}`, 0.12, 0.1), -0.05);
    ctx.fillRect(0, S - 92, S, 3);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * Page 07 P01: the covers of the thirty-six notebooks, so a rack of them
 * is not thirty-six flat blocks.
 *
 * One tile is one cover: a band of the cover colour, a paper edge and a
 * plain label panel. Page 07 forbids "random clutter, text or branded
 * imagery", so the label is a blank rectangle rather than writing.
 */
function coverTexture(color: number): THREE.Texture {
  const S = 32;
  const t = canvasTex(S, (ctx) => {
    const base = `#${color.toString(16).padStart(6, '0')}`;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    // The paper edge, 2-4 mm of it, per page 07.
    ctx.fillStyle = `#${P.paper.toString(16).padStart(6, '0')}`;
    ctx.fillRect(S - 3, 0, 3, S);
    // A blank label, inset, in the same paper.
    ctx.fillStyle = shade(`#${P.paper.toString(16).padStart(6, '0')}`, -0.02);
    ctx.fillRect(6, 9, S - 16, 13);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ------------------------- furniture factories ----------------------- */

/**
 * Page 05 F04: the study chair, .46 x .5 x .84 m, a butter yellow pad on
 * an oak frame. Fourteen of them -- four at the letter desks, six at the
 * craft table, four at the quiet desks -- so it is a factory rather than
 * fourteen hand-placed sets of boxes.
 *
 * Built facing +Z and turned by its yaw, which matches the avatar: a
 * sitter faces (sin ry, cos ry), so the back of the chair is the far
 * side from that and sits at local -Z.
 */
function studyChair(): THREE.Group {
  const g = new THREE.Group();
  const leg = 0.045;
  // Four legs, splayed very slightly, stopping under the seat board.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(b(leg, 0.39, leg, P.wood2, sx * 0.19, 0.195, sz * 0.21));
    }
  }
  // Side rails, so the legs are a frame rather than four sticks.
  for (const sz of [-1, 1]) {
    g.add(b(0.42, 0.03, 0.035, P.wood2, 0, 0.345, sz * 0.21));
  }
  for (const sx of [-1, 1]) {
    g.add(b(0.035, 0.03, 0.4, P.wood2, sx * 0.19, 0.345, 0));
  }
  // The seat board, and page 05's butter yellow pad on top of it. The
  // pad's top face is at 0.45, which is SEAT_STUDY in shared/rooms.ts.
  g.add(b(0.46, 0.035, 0.5, P.wood2, 0, 0.4075, 0));
  const pad = b(0.43, 0.025, 0.47, P.textile, 0, 0.4375, 0);
  g.add(pad);
  // Two uprights and a shaped back slat, per "rounded front, oak frame".
  // Slimmer than the first build, where a 4.2 cm upright and a 14 cm
  // top rail made fourteen chairs read as the heaviest thing in a shop
  // full of paper.
  for (const sx of [-1, 1]) {
    g.add(b(0.032, 0.41, 0.032, P.wood2, sx * 0.195, 0.645, -0.228));
  }
  g.add(b(0.42, 0.1, 0.024, P.wood2, 0, 0.8, -0.228));
  g.add(b(0.42, 0.06, 0.022, P.wood2, 0, 0.62, -0.226));
  return g;
}

/**
 * A desk with a rounded front and one shallow drawer: page 05 F03 at
 * .95 x .6 x .75 and page 06 F09 at 1.15 x .52 x .75 are the same
 * carpentry at two sizes, so they share a factory.
 *
 * The "rounded front" is a chamfer strip rather than a curve -- the room
 * is built from boxes and a real fillet here would cost more triangles
 * than the whole rack of notebooks.
 */
function writingDesk(w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const h = 0.75;
  const topT = 0.04;
  // The top, with a thin chamfer along the front edge.
  g.add(b(w, topT, d, P.wood2, 0, h - topT / 2, 0));
  g.add(b(w - 0.03, 0.018, 0.05, shade(hexOf(P.wood2), -0.05), 0, h - topT - 0.009, d / 2 - 0.02));
  // Four legs, inset from the corners.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(b(0.05, h - topT, 0.05, P.wood, sx * (w / 2 - 0.06), (h - topT) / 2, sz * (d / 2 - 0.06)));
    }
  }
  // A modesty rail at the back, and the shallow stationery drawer.
  g.add(b(w - 0.14, 0.14, 0.025, P.wood, 0, 0.5, -(d / 2 - 0.055)));
  g.add(b(w * 0.58, 0.085, d - 0.14, P.wood2, 0, h - topT - 0.055, 0.01));
  g.add(b(w * 0.2, 0.022, 0.022, P.metal, 0, h - topT - 0.055, d / 2 - 0.075));
  return g;
}

/** The kraft token the rolled paper in the entry baskets is drawn in. */
const KRAFT = (): string => mute(hexOf(P.wood2), 0.7, 0.05);

/** A palette token as the CSS hex the shade/mute helpers want. */
function hexOf(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/**
 * Page 08 P09: a task lamp, .34 m tall, a cream enamel cone on an oak
 * foot. Eight of them, over the letter desks and the quiet desks.
 *
 * The cone is returned alongside the group so the caller can put it in
 * `lampShades` -- the camera fades a shade it gets close enough to be
 * blinded by, and a cream cone with a light inside it is exactly that.
 */
function taskLamp(): { group: THREE.Group; shade: THREE.Mesh } {
  const g = new THREE.Group();
  g.add(b(0.1, 0.018, 0.1, P.wood, 0, 0.009, 0));
  g.add(b(0.022, 0.2, 0.022, P.metal, 0, 0.118, 0));
  // The elbow and the arm, so it reads as an adjustable lamp.
  g.add(b(0.022, 0.022, 0.1, P.metal, 0, 0.222, 0.04));
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.1, 10, 1, true),
    matte({ color: P.paper, side: THREE.DoubleSide })
  );
  /*
   * No rotation. A ConeGeometry is already a lampshade: its apex is at
   * the top and its open base at the bottom. Turning it over made a
   * funnel standing on its point with the opening facing the ceiling,
   * which is what the shop's eight task lamps were until now.
   */
  cone.position.set(0, 0.268, 0.085);
  g.add(cone);
  return { group: g, shade: cone };
}

/* ------------------------------ the room ----------------------------- */

export function buildPaper(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const shell: THREE.Object3D[] = [];
  const glaze: THREE.Mesh[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Meshes that must not cast: glass, backdrops, unlit markers. */
  const flat: THREE.Object3D[] = [];

  /* ---------------------------- the floor --------------------------- */

  // A03: pale oak boards, satin. The texture is drawn in the floor token
  // and the material colour is white, because three multiplies map by
  // colour and passing the token twice squares it.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(IX * 2, IZ * 2),
    surface({ color: 0xffffff, map: floorTexture(), roughness: 0.62 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  shell.push(floor);

  // A skirting round the room, so the boards meet the plaster at a line
  // rather than vanishing into it.
  for (const sx of [-1, 1]) {
    const sk = b(0.03, 0.1, IZ * 2, P.wood2, sx * (IX - 0.015), 0.05, 0);
    group.add(sk);
    shell.push(sk);
  }
  for (const sz of [-1, 1]) {
    const sk = b(IX * 2, 0.1, 0.03, P.wood2, 0, 0.05, sz * (IZ - 0.015));
    group.add(sk);
    shell.push(sk);
  }

  /* ---------------------------- the walls --------------------------- */

  const plaster = plasterTexture();
  /** Ivory above, dusty blue below, with the 4 cm trim between. */
  const panelled = (
    w: number,
    x: number,
    z: number,
    ry: number,
    dado: boolean
  ): void => {
    const upper = new THREE.Mesh(
      new THREE.BoxGeometry(w, CEIL - (dado ? DADO : 0), WT),
      surface({ color: 0xffffff, map: plaster, roughness: 0.9 })
    );
    upper.position.set(x, (CEIL + (dado ? DADO : 0)) / 2, z);
    upper.rotation.y = ry;
    group.add(upper);
    shell.push(upper);
    if (!dado) return;
    // A02: the 1.0 m dusty blue lower panel, and its simple trim.
    const low = b(w, DADO, WT, P.panel, x, DADO / 2, z);
    low.rotation.y = ry;
    group.add(low);
    shell.push(low);
    const cap = b(w, TRIM, WT + 0.05, shade(hexOf(P.panel), -0.07), x, DADO + TRIM / 2, z);
    cap.rotation.y = ry;
    group.add(cap);
    shell.push(cap);
  };

  // North and west are the two panelled walls -- see the header note on
  // why two and which two. They are also the two solid walls, so they
  // are single runs with nothing cut out of them.
  panelled(IX * 2, 0, -(IZ + WT / 2), 0, true);
  panelled(IZ * 2, -(IX + WT / 2), 0, Math.PI / 2, true);

  /*
   * The south wall: the shopfront, with page 04's A04 door cut out of
   * it in the south-west. Three runs -- west of the door, the head over
   * it, and the long run east of it -- rather than one wall with a hole,
   * because a hole in a box is geometry this room does not need.
   */
  {
    const dw = DOOR_W;
    const z = IZ + WT / 2;
    const westEnd = -IX;
    const dL = DOOR_X - dw / 2;
    const dR = DOOR_X + dw / 2;
    panelled(dL - westEnd, (westEnd + dL) / 2, z, 0, false);
    panelled(IX - dR, (dR + IX) / 2, z, 0, false);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(dw, CEIL - DOOR_H, WT),
      surface({ color: 0xffffff, map: plaster, roughness: 0.9 })
    );
    head.position.set(DOOR_X, (CEIL + DOOR_H) / 2, z);
    group.add(head);
    shell.push(head);
    // A04: .95 x 2.1 m light oak, glazed upper two-thirds, bell above.
    const frameT = 0.06;
    for (const sx of [-1, 1]) {
      const jamb = b(frameT, DOOR_H, WT + 0.02, P.wood2, DOOR_X + sx * (dw / 2 - frameT / 2), DOOR_H / 2, z);
      group.add(jamb);
      shell.push(jamb);
    }
    const rail = b(dw - frameT * 2, 0.07, WT + 0.02, P.wood2, DOOR_X, DOOR_H * 0.34, z);
    group.add(rail);
    shell.push(rail);
    const panelLow = b(dw - frameT * 2, DOOR_H * 0.34 - 0.07, WT, P.wood2, DOOR_X, (DOOR_H * 0.34 - 0.07) / 2, z);
    group.add(panelLow);
    shell.push(panelLow);
    const doorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(dw - frameT * 2, DOOR_H * 0.62),
      matte({ color: P.cool, transparent: true, opacity: 0.26, side: THREE.DoubleSide })
    );
    doorGlass.position.set(DOOR_X, DOOR_H * 0.66, z - WT / 2 - 0.005);
    doorGlass.rotation.y = Math.PI;
    group.add(doorGlass);
    glaze.push(doorGlass);
    flat.push(doorGlass);
    // The small bell above the door, on its leaf spring.
    group.add(b(0.016, 0.07, 0.016, P.metal, DOOR_X + 0.3, DOOR_H + 0.08, z - WT / 2 - 0.04));
    const bell = b(0.055, 0.05, 0.055, shade(hexOf(P.metal), 0.08), DOOR_X + 0.3, DOOR_H + 0.03, z - WT / 2 - 0.04);
    group.add(bell);
    // A07: the shopfront board, 1.65 x .38 m, powder blue with dark ink
    // lettering and a paper motif. Outside, over the door.
    const board = b(1.65, 0.38, 0.05, P.panel, DOOR_X, DOOR_H + 0.42, z + WT / 2 + 0.02);
    group.add(board);
    shell.push(board);
    const ink = hexOf(P.shadow);
    const letters: Piece[] = [];
    // Dark ink lettering, drawn as a run of strokes: page 04 asks for
    // lettering and page 07 forbids readable branded text, so this is
    // the shape of a shop name rather than a word.
    for (let i = 0; i < 11; i++) {
      letters.push({
        w: 0.055,
        h: 0.11,
        d: 0.02,
        x: DOOR_X - 0.52 + i * 0.105,
        y: DOOR_H + 0.46,
        z: z + WT / 2 + 0.05,
      });
    }
    scatter(group, ink, letters);
    // The paper motif: three stepped sheets at the end of the board.
    scatter(group, P.paper, [
      { w: 0.1, h: 0.13, d: 0.015, x: DOOR_X + 0.62, y: DOOR_H + 0.44, z: z + WT / 2 + 0.05, rz: 0.12 },
      { w: 0.1, h: 0.13, d: 0.015, x: DOOR_X + 0.68, y: DOOR_H + 0.46, z: z + WT / 2 + 0.045, rz: -0.08 },
    ]);
  }

  /*
   * The east wall: the glass. A01's three 1.5 x 2.45 m windows, with a
   * pier between each pair and a spandrel over and under every opening.
   */
  {
    const x = IX + WT / 2;
    const edges: number[] = [-IZ];
    for (const cz of WIN_Z) {
      edges.push(cz - WIN_W / 2, cz + WIN_W / 2);
    }
    edges.push(IZ);
    // The piers between openings, full height.
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i]!;
      const bEdge = edges[i + 1]!;
      if (bEdge - a < 0.01) continue;
      panelled(bEdge - a, x, (a + bEdge) / 2, Math.PI / 2, false);
    }
    for (const cz of WIN_Z) {
      // Spandrel under the sill and the head over the opening.
      const sill = b(WT, WIN_SILL, WIN_W, P.wall, x, WIN_SILL / 2, cz);
      group.add(sill);
      shell.push(sill);
      const head = b(WT, CEIL - WIN_TOP, WIN_W, P.wall, x, (CEIL + WIN_TOP) / 2, cz);
      group.add(head);
      shell.push(head);
      // A01: pale blue painted frames.
      const fr = 0.07;
      for (const sy of [-1, 1]) {
        const h = b(WT + 0.03, fr, WIN_W, P.panel, x, sy > 0 ? WIN_TOP - fr / 2 : WIN_SILL + fr / 2, cz);
        group.add(h);
        shell.push(h);
      }
      for (const sz of [-1, 1]) {
        const v = b(WT + 0.03, WIN_H, fr, P.panel, x, WIN_SILL + WIN_H / 2, cz + sz * (WIN_W / 2 - fr / 2));
        group.add(v);
        shell.push(v);
      }
      // One glazing bar across, so a 2.45 m pane is not one sheet.
      const bar = b(WT + 0.02, 0.045, WIN_W - fr * 2, P.panel, x, WIN_SILL + WIN_H * 0.62, cz);
      group.add(bar);
      shell.push(bar);
      // The sill board inside, deep enough for page 08's P10 plants.
      const board = b(0.22, 0.045, WIN_W, P.wood2, IX - 0.11, WIN_SILL + 0.022, cz);
      group.add(board);
      shell.push(board);
      // A01: clear glazing. It lives in `glaze` rather than `shell`
      // because the camera drives a shell piece by writing opacity
      // directly, which would force the pane solid whenever its wall is
      // not fading -- see the note on RoomBuild.glaze.
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(WIN_W - fr * 2, WIN_H - fr * 2),
        matte({ color: P.cool, transparent: true, opacity: 0.17, side: THREE.DoubleSide })
      );
      pane.position.set(IX + 0.01, WIN_SILL + WIN_H / 2, cz);
      pane.rotation.y = -Math.PI / 2;
      group.add(pane);
      glaze.push(pane);
      flat.push(pane);
      // A01: a cream roller blind, partly raised. Partly, per the spec:
      // the roll is full and the cloth hangs over the top fifth.
      const roll = b(0.07, 0.07, WIN_W - fr * 2, P.paper, IX - 0.1, WIN_TOP - 0.1, cz);
      group.add(roll);
      shell.push(roll);
      const cloth = b(0.012, WIN_H * 0.2, WIN_W - fr * 2, P.paper, IX - 0.1, WIN_TOP - 0.13 - WIN_H * 0.1, cz);
      group.add(cloth);
      shell.push(cloth);
      const batten = b(0.02, 0.025, WIN_W - fr * 2, P.wood2, IX - 0.1, WIN_TOP - 0.13 - WIN_H * 0.2, cz);
      group.add(batten);
      shell.push(batten);
    }
  }

  /* --------------------------- the ceiling -------------------------- */

  // A06: 3.2 m ivory plaster, a linear track with diffusers and two
  // round pendants. The slab is shell and fades when the lens rises
  // over the roof; the track and the pendants are not, so a camera
  // looking down into the shop still sees its lights hanging in it.
  {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(IX * 2 + WT * 2, 0.12, IZ * 2 + WT * 2),
      surface({ color: 0xffffff, map: plaster, roughness: 0.95 })
    );
    slab.position.set(0, CEIL + 0.06, 0);
    group.add(slab);
    shell.push(slab);
  }

  /*
   * A timber joist grid under the plaster.
   *
   * The ceiling and the ivory band above the dado are both pale, both
   * flat and both lit by the same soft ambient, so the top third of
   * every frame resolved as one featureless wash -- the whole upper
   * room with nothing in it. Reference 2's shop has an exposed slatted
   * timber ceiling doing exactly this job.
   *
   * Not in `shell`. The track and the pendants are not either, and for
   * the same reason: when the lens rises over the roof the plaster
   * fades and what should be left is the structure and the lights
   * hanging in an open room, not an empty rectangle.
   */
  {
    for (let i = 0; i < 8; i++) {
      const jz = -(IZ - 0.7) + i * ((IZ * 2 - 1.4) / 7);
      group.add(b(IX * 2 - 0.1, 0.13, 0.085, P.wood, 0, CEIL - 0.08, jz));
    }
    // Two runners the other way, so it reads as a grid rather than as
    // a row of stripes.
    for (const rx of [-2.6, 2.6]) {
      group.add(b(0.085, 0.1, IZ * 2 - 0.2, shade(hexOf(P.wood), -0.04), rx, CEIL - 0.17, 0));
    }
  }

  /* ----------------------- 01 the paper wall ------------------------ */

  /*
   * F01: three paper racks, 1.35 x .4 x 2.15 m, slanted A4/A5 slots, on
   * the north wall with a blue divider. Page 03 puts the zone at the
   * west end of the north wall; these are its three bays.
   *
   * The racks go in `shell`, grouped with the north wall, because the
   * camera fades a wall and everything mounted on it together -- a wall
   * that dissolves and leaves three two-metre racks of paper floating
   * in the air is worse than a wall that does not fade at all.
   */
  const rackX = [-5.2, -3.8, -2.4];
  {
    /*
     * A paper rack is not a bookcase.
     *
     * The first build made it one: an oak carcass with flat shelves,
     * two of its six slots filled, and the slant so shallow that from
     * the floor every tier read as a dark empty shelf. A real
     * stationery rack is a pale carcass carrying five slanted tiers,
     * every tier full, with the product face angled out at the
     * customer and a label strip along each front edge.
     *
     * So: the carcass is the paper token rather than oak, which is
     * what the reference shops do -- the fixture is quiet and the
     * goods are the colour -- and the dark in this corner comes from
     * the plinth and the label strips instead of from shelf shadow.
     */
    const rnd = seeded(0x4d21);
    // P01: covers blue, butter, mauve and ivory, per page 07, each on
    // its own drawn cover so a rack of them is not a row of blocks.
    const coverMats = [P.panel, P.textile, P.textile2, P.paper].map((c) =>
      matte({ color: 0xffffff, map: coverTexture(c) })
    );
    const faceGeo = new THREE.BoxGeometry(0.21, 0.02, 0.28);
    /** Five tiers a rack, which is where the 36 notebooks of P01 live. */
    const TIERS = 5;
    /*
     * 48 degrees off the horizontal.
     *
     * The first pass used 21, which is a shelf with a tilt on it: from
     * standing height the product lay face-up and the rack read as five
     * trays of flat card. A real slanted paper rack turns the face
     * towards the customer, and at this angle a cover reads as a cover
     * from anywhere on the floor. The board is shallower to match, so
     * five tiers still fit under the 2.15 m carcass.
     */
    const SLANT = 0.84;
    for (const cx of rackX) {
      const zBack = -(IZ - 0.2);
      // Carcass: two ends, a back and a top, in the pale token.
      for (const sx of [-1, 1]) {
        const side = b(0.035, 2.15, 0.4, P.wall, cx + sx * 0.6575, 1.075, zBack);
        group.add(side);
        shell.push(side);
      }
      const back = b(1.35, 2.15, 0.03, shade(hexOf(P.wall), -0.05), cx, 1.075, zBack - 0.185);
      group.add(back);
      shell.push(back);
      const top = b(1.35, 0.045, 0.42, P.wall, cx, 2.128, zBack);
      group.add(top);
      shell.push(top);
      // The plinth is the dark anchor at the foot of the whole wall.
      const plinth = b(1.37, 0.14, 0.4, P.shadow, cx, 0.07, zBack);
      group.add(plinth);
      shell.push(plinth);

      for (let t = 0; t < TIERS; t++) {
        const y = 0.3 + t * 0.37;
        /*
         * One tier as a turned group, so the board, its lip, its label
         * strip and everything standing on it share one slant. Placing
         * each piece at its own rotated position is what left the paper
         * buried behind the lip last time.
         */
        const tier = new THREE.Group();
        tier.position.set(cx, y, zBack + 0.02);
        tier.rotation.x = SLANT;

        tier.add(b(1.28, 0.025, 0.3, P.wall, 0, 0, 0));
        // The front lip, and the label strip along it: the one piece of
        // dark ink at eye level on this wall, and the detail that makes
        // a fixture read as retail rather than as joinery.
        tier.add(b(1.28, 0.05, 0.022, mute(hexOf(P.shadow), 0.6, 0.06), 0, 0.026, 0.15));
        const labels: Piece[] = [];
        for (let i = 0; i < 5; i++) {
          labels.push({ w: 0.17, h: 0.024, d: 0.005, x: -0.51 + i * 0.255, y: 0.04, z: 0.163 });
        }
        scatter(tier, P.paper, labels);

        // Two vertical dividers, splitting the tier into three bays.
        // The old build had one full-height board that read as a blue
        // triangle cutting across every shelf.
        // Short upright fins, not the full-depth plates the first build
        // had: at 0.34 deep they read as blue flaps lying on the shelf.
        for (const dx of [-0.213, 0.213]) {
          tier.add(b(0.014, 0.07, 0.16, P.panel, dx, 0.047, 0.03));
        }

        // Five faces of paper or notebook per tier, lying on the slant
        // with the cover out. Fifteen bays a rack, three racks: the
        // thirty-six notebooks of P01 plus sheet stock behind them.
        for (let i = 0; i < 5; i++) {
          const face = new THREE.Mesh(faceGeo, coverMats[Math.floor(rnd() * 4)]!);
          face.position.set(-0.51 + i * 0.255, 0.024, 0.0);
          face.rotation.y = (rnd() - 0.5) * 0.06;
          tier.add(face);
          shell.push(face);
        }
        // And a stack of loose sheets filling the back of the tier, so
        // the slot is full rather than five cards on an empty board.
        const stock: Piece[] = [];
        for (let i = 0; i < 5; i++) {
          stock.push({ w: 0.2, h: 0.03, d: 0.09, x: -0.51 + i * 0.255, y: 0.03, z: -0.1 });
        }
        scatter(tier, t % 2 === 0 ? P.paper : shade(hexOf(P.paper), -0.05), stock);

        group.add(tier);
        for (const child of tier.children) shell.push(child);
      }

      /*
       * A short striped valance over each bay.
       *
       * Straight off the reference shops, where a scalloped awning over
       * a display is the one thing that stops a wall of product reading
       * as a warehouse shelf. Two tokens only -- powder blue and paper
       * -- so it adds no colour the contract does not already hold.
       */
      const stripes: Piece[] = [];
      for (let i = 0; i < 9; i++) {
        stripes.push({ w: 0.15, h: 0.17, d: 0.03, x: cx - 0.6 + i * 0.15, y: 2.26, z: zBack + 0.19 });
      }
      scatter(group, P.panel, stripes.filter((_, i) => i % 2 === 0));
      scatter(group, P.paper, stripes.filter((_, i) => i % 2 === 1));
      const pelmet = b(1.39, 0.06, 0.08, P.panel, cx, 2.36, zBack + 0.19);
      group.add(pelmet);
      shell.push(pelmet);

      colliderAt(colliders, cx, 1.075, zBack - 0.02, 1.35, 2.15, 0.44);
    }
  }

  /* ------------------- 02 the checkout and wrap ---------------------- */

  {
    // Far enough off the north wall to leave a staff side behind it:
    // the counter's back face lands at -3.225 and the storage door is
    // at -4, so Emi has 0.775 m to stand in, which is a shop counter.
    const cz = -2.9;
    const cx0 = -0.1;
    // F02: checkout desk, 2.2 x .65 x .92 m. Drawer for tape and bags on
    // the left, wrapping mat on the right, register left, per page 05.
    const h = 0.92;
    group.add(b(2.2, 0.06, 0.65, P.wood2, cx0, h - 0.03, cz));
    group.add(b(2.12, h - 0.06, 0.58, P.panel, cx0, (h - 0.06) / 2, cz));
    // Two sunk panels and a rail, so 2.2 m of counter front is joinery
    // rather than one flat sheet of blue.
    for (const px of [-0.52, 0.52]) {
      group.add(b(0.84, 0.5, 0.02, shade(hexOf(P.panel), -0.06), cx0 + px, 0.42, cz + 0.3));
      group.add(b(0.76, 0.42, 0.025, shade(hexOf(P.panel), 0.04), cx0 + px, 0.42, cz + 0.306));
    }
    group.add(b(2.12, 0.05, 0.03, P.wood, cx0, 0.73, cz + 0.3));
    group.add(b(2.16, 0.1, 0.62, P.wood, cx0, 0.05, cz));
    // Two drawers on the left, with brushed metal pulls.
    for (let i = 0; i < 2; i++) {
      group.add(b(0.62, 0.21, 0.03, shade(hexOf(P.panel), -0.07), cx0 - 0.58, 0.68 - i * 0.24, cz + 0.3));
      group.add(b(0.2, 0.022, 0.025, P.metal, cx0 - 0.58, 0.68 - i * 0.24, cz + 0.325));
    }
    // The wrapping mat on the right, in the secondary textile.
    group.add(b(0.78, 0.012, 0.48, P.textile2, cx0 + 0.72, h + 0.006, cz));
    // The register: a simple cased till, left, per page 05.
    group.add(b(0.34, 0.16, 0.3, P.shadow, cx0 - 0.62, h + 0.08, cz - 0.04));
    group.add(b(0.3, 0.02, 0.2, shade(hexOf(P.cool), -0.1), cx0 - 0.62, h + 0.165, cz - 0.08));
    colliderAt(colliders, cx0, h / 2, cz, 2.2, h, 0.65);

    // P08: the wrapping station -- a kraft roll, a spool of cotton
    // twine, blunt scissors, a tape dispenser and a stack of paper bags.
    group.add(b(0.1, 0.1, 0.72, P.wood2, cx0 + 0.72, h + 0.062, cz - 0.22));
    group.add(b(0.07, 0.07, 0.09, P.paper, cx0 + 0.4, h + 0.05, cz + 0.16));
    scatter(group, P.metal, [
      { w: 0.02, h: 0.012, d: 0.12, x: cx0 + 0.98, y: h + 0.018, z: cz + 0.14, ry: 0.3 },
      { w: 0.02, h: 0.012, d: 0.12, x: cx0 + 1.0, y: h + 0.018, z: cz + 0.14, ry: 0.5 },
    ]);
    group.add(b(0.14, 0.08, 0.1, P.shadow, cx0 - 0.98, h + 0.04, cz - 0.1));
    group.add(b(0.13, 0.013, 0.1, shade(hexOf(P.paper), -0.03), cx0 - 0.98, h + 0.086, cz - 0.1));
    scatter(group, P.wood2, [
      { w: 0.24, h: 0.015, d: 0.17, x: cx0 - 0.22, y: h + 0.008, z: cz + 0.16 },
      { w: 0.24, h: 0.015, d: 0.17, x: cx0 - 0.22, y: h + 0.023, z: cz + 0.16 },
      { w: 0.24, h: 0.015, d: 0.17, x: cx0 - 0.22, y: h + 0.038, z: cz + 0.16 },
    ]);

    // A08: the staff storage door, flush oak, behind the checkout.
    const zb = -(IZ - WT / 2 - 0.001);
    const door = b(STORE_W, 2.1, 0.05, P.wood2, STORE_X, 1.05, zb);
    group.add(door);
    shell.push(door);
    const handle = b(0.025, 0.14, 0.03, P.metal, STORE_X + STORE_W / 2 - 0.1, 1.05, zb + 0.04);
    group.add(handle);
    shell.push(handle);
  }

  /*
   * F12: two display cabinets, 1.1 x .35 x 1.75 m, glass doors with
   * notebooks and ink bottles. Page 06 puts them on the "north sides";
   * the north wall east of the checkout is the run that is free, so
   * they stand there, flanking the letter-desk end.
   */
  for (const cx of [2.6, 3.9]) {
    const zb = -(IZ - 0.175);
    for (const sx of [-1, 1]) {
      const side = b(0.04, 1.75, 0.35, P.wood2, cx + sx * 0.53, 0.875, zb);
      group.add(side);
      shell.push(side);
    }
    const back = b(1.1, 1.75, 0.03, P.panel, cx, 0.875, zb - 0.16);
    group.add(back);
    shell.push(back);
    const top = b(1.16, 0.05, 0.39, P.wood2, cx, 1.775, zb);
    group.add(top);
    shell.push(top);
    const base = b(1.16, 0.14, 0.39, P.wood, cx, 0.07, zb);
    group.add(base);
    shell.push(base);
    for (let s = 0; s < 3; s++) {
      const sh = b(1.02, 0.022, 0.32, P.wood2, cx, 0.45 + s * 0.42, zb);
      group.add(sh);
      shell.push(sh);
    }
    /*
     * And something in them. Page 06 says the cabinets hold "notebooks
     * and ink bottles"; the first build put the eight P05 bottles on
     * one shelf and left the other three empty, so a 1.75 m glass case
     * read as an empty vitrine from every angle in the room.
     */
    const stacks: Piece[] = [];
    const spines: Piece[] = [];
    const boxed: Piece[] = [];
    const crnd = seeded(0x2a40 + Math.round(cx * 10));
    for (let sh = 0; sh < 3; sh++) {
      const sy = 0.45 + sh * 0.42;
      if (sh === 1) continue; // the ink shelf, filled by P05 below
      for (let i = 0; i < 4; i++) {
        const gx = cx - 0.39 + i * 0.26;
        if (sh === 0) {
          // Flat stacks of notebooks, three or four high.
          for (let k = 0; k < 3 + Math.floor(crnd() * 2); k++) {
            stacks.push({ w: 0.2, h: 0.022, d: 0.14, x: gx, y: sy + 0.035 + k * 0.023, z: zb });
          }
        } else {
          // Standing spines on the top shelf.
          spines.push({ w: 0.035, h: 0.26, d: 0.17, x: gx - 0.03, y: sy + 0.14, z: zb });
          spines.push({ w: 0.035, h: 0.24, d: 0.17, x: gx + 0.03, y: sy + 0.13, z: zb });
          boxed.push({ w: 0.08, h: 0.06, d: 0.1, x: gx + 0.1, y: sy + 0.04, z: zb });
        }
      }
    }
    scatter(group, shade(hexOf(P.paper), -0.04), stacks);
    scatter(group, P.textile2, spines.filter((_, i) => i % 2 === 0));
    scatter(group, P.panel, spines.filter((_, i) => i % 2 === 1));
    scatter(group, P.textile, boxed);

    // Glass doors: restrained alpha, a visible rim, per page 05.
    for (const sx of [-1, 1]) {
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.5, 1.5),
        matte({ color: P.cool, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
      );
      pane.position.set(cx + sx * 0.26, 0.93, zb + 0.178);
      // No `glazeSide`: the cabinet stands against the north wall and
      // is itself in `shell`, so the north panel's box already encloses
      // this pane and containment hands it over. Naming a side is for
      // glazing that stands outside every panel box, which is the
      // street and nothing else in this room.
      group.add(pane);
      glaze.push(pane);
      flat.push(pane);
      const rim = b(0.52, 0.022, 0.022, P.metal, cx + sx * 0.26, 0.18, zb + 0.178);
      group.add(rim);
      shell.push(rim);
    }
    colliderAt(colliders, cx, 0.875, zb, 1.16, 1.75, 0.39);
  }

  /* --------------------- 03 the letter desks ------------------------- */

  // F03 x4 and F04 x4, against the east glass, every seat facing out.
  // P09: four of the eight task lamps are here, per page 08.
  const letterZ = [-3.3, -2.3, -1.3, -0.3];
  for (const cz of letterZ) {
    const desk = writingDesk(0.95, 0.6);
    // Turned a quarter, so its width runs along the wall it stands on.
    desk.rotation.y = Math.PI / 2;
    desk.position.set(IX - 0.33, 0, cz);
    group.add(desk);
    colliderAt(colliders, IX - 0.33, 0.375, cz, 0.62, 0.75, 0.95);
    const chair = studyChair();
    chair.rotation.y = Math.PI / 2;
    chair.position.set(4.85, 0, cz);
    group.add(chair);
    const lamp = taskLamp();
    lamp.group.rotation.y = Math.PI / 2;
    lamp.group.position.set(IX - 0.52, 0.75, cz + 0.33);
    group.add(lamp.group);
    lampShades.push(lamp.shade);
  }

  /* --------------------- 04 the journal lounge ----------------------- */

  {
    // F06 x2: journal armchairs, .76 x .8 x .9 m, dusty mauve woven
    // cloth with piped edges. Turned in towards the low table.
    const cx = -4.9;
    for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      // Plinth and four short oak feet.
      for (const fx of [-1, 1]) {
        for (const fz of [-1, 1]) {
          g.add(b(0.06, 0.1, 0.06, P.wood2, fx * 0.3, 0.05, fz * 0.32));
        }
      }
      g.add(b(0.76, 0.28, 0.8, P.textile2, 0, 0.24, 0));
      // The cushion: its top face is at 0.42, which is SEAT_JOURNAL.
      g.add(b(0.62, 0.04, 0.66, shade(hexOf(P.textile2), 0.05), 0, 0.4, 0));
      // Back and two arms, with the piped edge page 05 asks for.
      g.add(b(0.76, 0.52, 0.16, P.textile2, 0, 0.64, -0.32));
      g.add(b(0.72, 0.035, 0.035, shade(hexOf(P.textile2), -0.1), 0, 0.895, -0.32));
      for (const ax of [-1, 1]) {
        g.add(b(0.14, 0.26, 0.74, P.textile2, ax * 0.31, 0.51, 0.02));
        g.add(b(0.14, 0.035, 0.7, shade(hexOf(P.textile2), -0.1), ax * 0.31, 0.655, 0.02));
      }
      // Facing the table at the middle: the north chair looks south.
      g.rotation.y = sz < 0 ? 0 : Math.PI;
      g.position.set(cx, 0, sz * 0.95);
      group.add(g);
      colliderAt(colliders, cx, 0.45, sz * 0.95, 0.76, 0.9, 0.8);
    }
    // F10: the low journal table, .9 x .5 x .45 m, rounded corners,
    // between the chairs.
    group.add(b(0.9, 0.04, 0.5, P.wood2, cx, 0.43, 0));
    group.add(b(0.84, 0.03, 0.44, shade(hexOf(P.wood2), -0.06), cx, 0.4, 0));
    for (const fx of [-1, 1]) {
      for (const fz of [-1, 1]) {
        group.add(b(0.05, 0.41, 0.05, P.wood, cx + fx * 0.39, 0.205, fz * 0.19));
      }
    }
    colliderAt(colliders, cx, 0.225, 0, 0.9, 0.45, 0.5);
    // P06: twenty-four postcards in stepped racks and twelve envelopes,
    // cream and powder blue. The lounge is where they are read, so the
    // stepped rack stands on the low table.
    const cards: Piece[] = [];
    for (let s = 0; s < 3; s++) {
      for (let i = 0; i < 4; i++) {
        cards.push({
          w: 0.1,
          h: 0.14,
          d: 0.012,
          x: cx - 0.3 + i * 0.2,
          y: 0.52 + s * 0.015,
          z: -0.08 + s * 0.07,
          rz: 0,
        });
      }
    }
    scatter(group, P.paper, cards, { ink: P.shadow, inkWidth: 0.004 });
    const blueCards: Piece[] = [];
    for (let s = 0; s < 3; s++) {
      for (let i = 0; i < 4; i++) {
        blueCards.push({
          w: 0.1,
          h: 0.14,
          d: 0.012,
          x: cx - 0.3 + i * 0.2,
          y: 0.52 + s * 0.015,
          z: -0.06 + s * 0.07,
        });
      }
    }
    scatter(group, P.panel, blueCards);
    // The stepped rack itself. The back two rows of cards stand 1.5 and
    // 3 cm up, and with nothing under them they stood on air.
    for (let s = 1; s < 3; s++) {
      group.add(b(0.72, s * 0.015, 0.07, P.wood, cx, 0.45 + (s * 0.015) / 2, -0.07 + s * 0.07));
    }
    const envelopes: Piece[] = [];
    for (let i = 0; i < 12; i++) {
      envelopes.push({
        w: 0.13,
        h: 0.009,
        d: 0.09,
        x: cx + 0.26 + (i % 2) * 0.02,
        y: 0.452 + Math.floor(i / 2) * 0.01,
        // Clear of the front row of the rack, at the table's south-east end.
        z: 0.17,
        ry: (i % 3) * 0.04,
      });
    }
    scatter(group, P.paper, envelopes);
  }

  /* ---------------------- 05 the craft table ------------------------- */

  {
    // F05: 3.1 x 1.2 x .75 m, six seats, a central removable tool tray,
    // light matte top. The middle of the shop and its public table.
    const cx = 0;
    group.add(b(3.1, 0.05, 1.2, P.wood2, cx, 0.725, 0));
    group.add(b(2.98, 0.025, 1.1, shade(hexOf(P.paper), -0.03), cx, 0.697, 0));
    /*
     * Trestle ends rather than four legs, so six chairs fit under it.
     *
     * In the dark structural token a 0.9 m solid end read as a block
     * of masonry holding up a plank -- the heaviest object in a shop
     * made of paper. It is the furniture timber now, and open: two
     * uprights and a foot rather than one slab.
     */
    for (const fx of [-1, 1]) {
      for (const uz of [-0.36, 0.36]) {
        group.add(b(0.075, 0.64, 0.09, P.wood2, cx + fx * 1.4, 0.35, uz));
      }
      group.add(b(0.09, 0.07, 0.94, P.wood, cx + fx * 1.4, 0.035, 0));
      group.add(b(0.075, 0.07, 0.78, P.wood2, cx + fx * 1.4, 0.63, 0));
    }
    group.add(b(2.66, 0.055, 0.075, P.wood2, cx, 0.3, 0));
    // The removable tool tray down the centre line.
    group.add(b(1.5, 0.055, 0.22, P.wood, cx, 0.778, 0));
    group.add(b(1.42, 0.03, 0.16, shade(hexOf(P.wood), 0.06), cx, 0.79, 0));
    colliderAt(colliders, cx, 0.375, 0, 3.1, 0.75, 1.2);

    // P03: twenty-four washi rolls, 15 mm wide, 35 mm across, in three
    // trays. The trays sit in the craft table's tool tray.
    for (let t = 0; t < 3; t++) {
      const tx = cx - 0.5 + t * 0.5;
      group.add(b(0.4, 0.035, 0.17, P.wood2, tx, 0.81, 0));
      const rolls: Piece[] = [];
      const rnd = seeded(0x77a1 + t);
      for (let i = 0; i < 8; i++) {
        rolls.push({
          w: 0.035,
          h: 0.035,
          d: 0.015,
          x: tx - 0.16 + (i % 4) * 0.105,
          y: 0.845,
          z: -0.04 + Math.floor(i / 4) * 0.08,
          ry: rnd() * 0.4,
        });
      }
      // Stripes, dots and floral, per page 07: three trays, three of the
      // palette's textile tokens, rather than three invented colours.
      scatter(group, [P.textile2, P.textile, P.panel][t]!, rolls);
    }

    // Six F04 chairs, three a side, facing the table.
    for (const sz of [-1, 1]) {
      for (const sx of [-1.05, 0, 1.05]) {
        const chair = studyChair();
        chair.rotation.y = sz < 0 ? 0 : Math.PI;
        chair.position.set(sx, 0, sz * 1.05);
        group.add(chair);
      }
    }
  }

  /* ---------------------- 06 the pen testing ------------------------- */

  {
    // F07: pen-test counter, 1.65 x .55 x .75 m, east wall, with a
    // replaceable paper pad. F08: two stools, .43 cube, blue round
    // cushion on four oak legs.
    const cz = 1.6;
    const cx = IX - 0.275;
    group.add(b(0.55, 0.05, 1.65, P.wood2, cx, 0.725, cz));
    group.add(b(0.5, 0.6, 0.08, P.panel, cx, 0.4, cz - 0.78));
    group.add(b(0.5, 0.6, 0.08, P.panel, cx, 0.4, cz + 0.78));
    group.add(b(0.46, 0.05, 1.5, P.wood, cx, 0.12, cz));
    // The replaceable paper pad, and the dark ink test scribbles on it.
    group.add(b(0.3, 0.014, 1.2, P.paper, cx - 0.06, 0.757, cz));
    const marks: Piece[] = [];
    const rnd = seeded(0x3312);
    for (let i = 0; i < 26; i++) {
      marks.push({
        w: 0.004,
        h: 0.002,
        d: 0.03 + rnd() * 0.06,
        x: cx - 0.16 + rnd() * 0.2,
        y: 0.765,
        z: cz - 0.55 + rnd() * 1.1,
        ry: (rnd() - 0.5) * 1.2,
      });
    }
    scatter(group, P.shadow, marks);
    colliderAt(colliders, cx, 0.375, cz, 0.55, 0.75, 1.65);

    // P02: twelve fountain pens, 14 cm bodies, brass and silver nibs,
    // caps closed on display. Six on the counter, six in the cabinet
    // zone of the pegboard shelf.
    const pens: Piece[] = [];
    const nibs: Piece[] = [];
    for (let i = 0; i < 12; i++) {
      const px = i < 6 ? cx + 0.14 : cx + 0.1;
      const pz = cz - 0.62 + (i % 6) * 0.25;
      const y = i < 6 ? 0.76 : 0.9;
      pens.push({ w: 0.014, h: 0.014, d: 0.1, x: px, y, z: pz });
      nibs.push({ w: 0.012, h: 0.012, d: 0.04, x: px, y, z: pz + 0.07 });
    }
    scatter(group, P.shadow, pens);
    scatter(group, P.metal, nibs);
    // A narrow display shelf for the upper six, under the pegboard.
    group.add(b(0.18, 0.025, 1.3, P.wood2, cx + 0.1, 0.885, cz));

    for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      for (const lx of [-1, 1]) {
        for (const lz of [-1, 1]) {
          g.add(b(0.035, 0.4, 0.035, P.wood2, lx * 0.17, 0.2, lz * 0.17));
        }
      }
      g.add(b(0.4, 0.028, 0.4, P.wood2, 0, 0.414, 0));
      // The round blue cushion: its top is at 0.46, which is SEAT_STOOL.
      const cushion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.215, 0.205, 0.032, 14),
        matte({ color: P.panel })
      );
      cushion.position.set(0, 0.444, 0);
      g.add(cushion);
      g.add(b(0.36, 0.022, 0.036, P.wood2, 0, 0.3, 0.17));
      g.position.set(4.95, 0, cz + sz * 0.4);
      group.add(g);
    }

    /*
     * A05: the first of the two pegboards, 1.2 x 1.7 m, with twelve of
     * page 08's P11 hooks on it.
     *
     * Page 04 puts a pegboard "behind pen and paper fixtures". The
     * obvious place is the wall over this counter, and in the tightened
     * plan that wall is the middle shop window -- a pegboard screwed
     * across the glass is not what the spec is asking for. So it takes
     * the free run of north wall east of the display cabinets, which is
     * the same corner of the shop and still directly behind the pens
     * and the ink the cabinets hold.
     *
     * Shell, so it fades with the north wall it hangs on.
     */
    const pegX = 5.2;
    const pegZ = -(IZ - 0.015);
    const peg = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.7, 0.03),
      matte({ color: 0xffffff, map: pegboardTexture() })
    );
    peg.position.set(pegX, 1.55, pegZ);
    group.add(peg);
    shell.push(peg);
    const hooks: Piece[] = [];
    const tools: Piece[] = [];
    for (let i = 0; i < 12; i++) {
      const hy = 1.0 + Math.floor(i / 4) * 0.42;
      const hx = pegX - 0.42 + (i % 4) * 0.28;
      hooks.push({ w: 0.012, h: 0.012, d: 0.05, x: hx, y: hy, z: pegZ + 0.05 });
      // Scissors, ruler packs and stamp sets hanging off them.
      tools.push({
        w: 0.07 + (i % 3) * 0.02,
        h: 0.16,
        d: 0.02,
        x: hx,
        y: hy - 0.09,
        z: pegZ + 0.07,
      });
    }
    const hookMesh = new THREE.Group();
    scatter(hookMesh, P.shadow, hooks);
    scatter(hookMesh, P.metal, tools);
    group.add(hookMesh);
    for (const child of hookMesh.children) shell.push(child);
  }

  /* -------------------- 07 the entry seasonal rack ------------------- */

  {
    // F11: the sticker spinner, .46 m base, 1.5 m high, four faces, a
    // friction hinge. Page 06 puts it in the entry rack zone.
    const cx = -4.6;
    const cz = 2.9;
    group.add(b(0.46, 0.06, 0.46, P.wood, cx, 0.03, cz));
    group.add(b(0.07, 1.44, 0.07, P.metal, cx, 0.75, cz));
    const spinner = new THREE.Group();
    for (let f = 0; f < 4; f++) {
      const face = new THREE.Group();
      face.add(b(0.42, 1.0, 0.02, P.panel, 0, 0, 0.012));
      // P04: twenty A6 sticker sheets, five to a face, original tiny
      // fruit, plants and shapes -- no licensed characters, per page 07.
      const sheets: Piece[] = [];
      const motifs: Piece[] = [];
      const rnd = seeded(0x8810 + f);
      for (let i = 0; i < 5; i++) {
        const sy = 0.38 - i * 0.19;
        sheets.push({ w: 0.3, h: 0.16, d: 0.008, x: 0, y: sy, z: 0.026 });
        for (let k = 0; k < 4; k++) {
          motifs.push({
            w: 0.022 + rnd() * 0.012,
            h: 0.022 + rnd() * 0.012,
            d: 0.004,
            x: -0.1 + k * 0.068,
            y: sy + (rnd() - 0.5) * 0.05,
            z: 0.031,
            rz: rnd() * 0.6,
          });
        }
      }
      scatter(face, P.paper, sheets);
      scatter(face, [P.leaf, P.textile2, P.accent, P.textile][f]!, motifs);
      face.rotation.y = (f * Math.PI) / 2;
      spinner.add(face);
    }
    spinner.position.set(cx, 0.98, cz);
    group.add(spinner);
    colliderAt(colliders, cx, 0.75, cz, 0.5, 1.5, 0.5);

    // P12: the seasonal display -- one sign, six small gift sets, three
    // paper garlands and a tiny calendar with original graphics.
    group.add(b(0.7, 0.03, 0.4, P.wood2, cx + 1.3, 0.5, cz - 0.3));
    for (const fx of [-1, 1]) {
      group.add(b(0.05, 0.48, 0.05, P.wood, cx + 1.3 + fx * 0.3, 0.24, cz - 0.3));
    }
    const gifts: Piece[] = [];
    const ribbons: Piece[] = [];
    for (let i = 0; i < 6; i++) {
      const gx = cx + 1.06 + (i % 3) * 0.24;
      const gz = cz - 0.4 + Math.floor(i / 3) * 0.2;
      gifts.push({ w: 0.17, h: 0.1, d: 0.14, x: gx, y: 0.565, z: gz });
      ribbons.push({ w: 0.03, h: 0.105, d: 0.145, x: gx, y: 0.566, z: gz });
    }
    scatter(group, P.paper, gifts);
    scatter(group, P.textile2, ribbons);
    // The sign, on the wall above the rack.
    const sign = b(0.6, 0.3, 0.03, P.panel, cx + 1.3, 1.3, -(0) + (IZ - 0.02));
    sign.position.set(cx + 1.3, 1.3, IZ - WT / 2 - 0.02);
    group.add(sign);
    shell.push(sign);
    const calendar = b(0.16, 0.2, 0.02, P.paper, cx + 2.1, 1.3, IZ - WT / 2 - 0.02);
    group.add(calendar);
    shell.push(calendar);

    // A05: the second pegboard, on the west wall behind the entry rack.
    const peg = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.7, 1.2),
      matte({ color: 0xffffff, map: pegboardTexture() })
    );
    peg.position.set(-(IX - 0.02), 1.65, -2.4);
    group.add(peg);
    shell.push(peg);
    const hooks: Piece[] = [];
    const packs: Piece[] = [];
    for (let i = 0; i < 12; i++) {
      const hy = 1.1 + Math.floor(i / 4) * 0.42;
      const hz = -2.82 + (i % 4) * 0.28;
      hooks.push({ w: 0.05, h: 0.012, d: 0.012, x: -(IX - 0.07), y: hy, z: hz });
      packs.push({ w: 0.02, h: 0.15, d: 0.08, x: -(IX - 0.09), y: hy - 0.085, z: hz });
    }
    const pegGroup = new THREE.Group();
    scatter(pegGroup, P.shadow, hooks);
    scatter(pegGroup, P.wood2, packs);
    group.add(pegGroup);
    for (const child of pegGroup.children) shell.push(child);
  }

  /* -------------------- 08 the quiet writing desks ------------------- */

  // F09 x4 and F04 x4 along the south wall, each with one of the eight
  // P09 task lamps. Page 06: slim drawer, dedicated lamp, approach from
  // the north, which is why the chairs are on the room side.
  const quietX = [-2.2, -0.75, 0.7, 2.15];
  for (const cx of quietX) {
    const desk = writingDesk(1.15, 0.52);
    desk.position.set(cx, 0, IZ - 0.26);
    group.add(desk);
    colliderAt(colliders, cx, 0.375, IZ - 0.26, 1.15, 0.75, 0.52);
    const chair = studyChair();
    chair.position.set(cx, 0, 2.94);
    group.add(chair);
    const lamp = taskLamp();
    lamp.group.rotation.y = Math.PI;
    lamp.group.position.set(cx + 0.42, 0.75, IZ - 0.36);
    group.add(lamp.group);
    lampShades.push(lamp.shade);
    // A divider between desks, so four desks in a row read as four
    // places rather than one bench. It stands in the 0.3 m gap between
    // two desks, so it stands on the floor and against the wall: as a
    // panel from 0.75 to 1.05 it touched neither desk and hung in the air.
    if (cx !== quietX[quietX.length - 1]) {
      group.add(b(0.025, 1.05, 0.5, P.paper, cx + 0.725, 0.525, IZ - 0.25));
      group.add(b(0.06, 0.03, 0.5, P.wood, cx + 0.725, 0.015, IZ - 0.25));
    }
  }

  /* ------------------------- P07: the desk kits ---------------------- */

  /*
   * Eighteen sets -- one per usable seat -- of an open grid notebook, a
   * ruler, a pencil, an eraser and a pen rest, per page 08.
   *
   * Page 07 caps decorative dressing: "At least 60% of usable desk area
   * stays clear" and nothing may cover the seat marker or the player's
   * notebook. So each kit is pushed to the far edge of its own place,
   * and the near two-thirds of every desk is left empty.
   */
  {
    const books: Piece[] = [];
    const rules: Piece[] = [];
    const pencils: Piece[] = [];
    const erasers: Piece[] = [];
    const rests: Piece[] = [];
    /**
     * One kit, laid out along a seat's facing direction.
     *
     * `x, z` is a point on the surface the kit lies on, not the chair:
     * anchored at the chair, the craft table's kits hung in the air over
     * the seats and the lounge's lay on the cushions. `top` is that
     * surface's height, and each piece sits on it by its own thickness,
     * so nothing hovers a centimetre up as it did with one shared y.
     */
    const kit = (x: number, top: number, z: number, ry: number): void => {
      const sin = Math.sin(ry);
      const cos = Math.cos(ry);
      // "Forward" is away from the sitter, so the kit sits at the far
      // edge of the surface and the near half stays clear.
      const fx = (f: number, s: number): number => x + sin * f + cos * s;
      const fz = (f: number, s: number): number => z + cos * f - sin * s;
      books.push({ w: 0.21, h: 0.018, d: 0.15, x: fx(0.2, -0.05), y: top + 0.009, z: fz(0.2, -0.05), ry });
      rules.push({ w: 0.015, h: 0.006, d: 0.19, x: fx(0.21, 0.14), y: top + 0.003, z: fz(0.21, 0.14), ry });
      pencils.push({ w: 0.009, h: 0.009, d: 0.13, x: fx(0.16, 0.11), y: top + 0.0045, z: fz(0.16, 0.11), ry });
      erasers.push({ w: 0.035, h: 0.014, d: 0.022, x: fx(0.13, 0.17), y: top + 0.007, z: fz(0.13, 0.17), ry });
      rests.push({ w: 0.06, h: 0.016, d: 0.03, x: fx(0.26, 0.06), y: top + 0.008, z: fz(0.26, 0.06), ry });
    };
    // Letter desks: 0.6 deep against the east glass, top at 0.75.
    for (const cz of letterZ) kit(IX - 0.33, 0.75, cz, Math.PI / 2);
    // Quiet desks: 0.52 deep from the south wall. Anchored 0.1 short of
    // the desk's centre so the far edge of the kit stops at the wall
    // rather than 1.5 cm through it.
    for (const cx of quietX) kit(cx, 0.75, IZ - 0.36, 0);
    // Craft table: 1.2 deep, the tool tray down its middle. Each kit lies
    // in its own half, between the tray and the sitter's edge.
    for (const sz of [-1, 1]) {
      for (const sx of [-1.05, 0, 1.05]) {
        kit(sx, 0.75, sz * 0.5, sz < 0 ? 0 : Math.PI);
      }
    }
    // Pen-test counter: on its paper pad (top 0.764), which starts 0.06
    // in from the counter's front edge at x = IX - 0.55.
    for (const sz of [-1, 1]) kit(IX - 0.5, 0.764, 1.6 + sz * 0.4, Math.PI / 2);
    // Journal lounge: on the low table (top 0.45), one either side of the
    // postcard rack down its middle.
    kit(-4.9, 0.45, -0.365, 0);
    kit(-4.9, 0.45, 0.365, Math.PI);
    scatter(group, P.paper, books, { ink: P.shadow, inkWidth: 0.003 });
    scatter(group, P.wood2, rules);
    scatter(group, P.accent, pencils);
    scatter(group, P.textile2, erasers);
    scatter(group, P.wood, rests);
  }

  /* --------------------------- P05: the ink -------------------------- */

  // Eight square 30 ml glass bottles with closed caps and colour swatch
  // labels, in the display cabinets and on the pen counter.
  {
    const bottles: Piece[] = [];
    const caps: Piece[] = [];
    const swatches: Piece[] = [];
    for (let i = 0; i < 8; i++) {
      const inCab = i < 6;
      const x = inCab ? (i < 3 ? 2.6 : 3.9) : IX - 0.3;
      const z = inCab ? -(IZ - 0.175) : 1.6 + (i - 6) * 0.3 - 0.6;
      const off = inCab ? (i % 3) * 0.3 - 0.3 : 0;
      const y = inCab ? 1.3 : 0.77;
      bottles.push({ w: 0.055, h: 0.055, d: 0.055, x: x + off, y: y + 0.028, z });
      caps.push({ w: 0.03, h: 0.016, d: 0.03, x: x + off, y: y + 0.064, z });
      swatches.push({ w: 0.04, h: 0.02, d: 0.004, x: x + off, y: y + 0.03, z: z + 0.029 });
    }
    scatter(group, P.accent, bottles);
    scatter(group, P.shadow, caps);
    scatter(group, P.paper, swatches);
  }

  /* ----------------------- P10: the window decor --------------------- */

  // Two trailing pothos and one ceramic vase of dried flowers, on the
  // window sills. Page 08: "never obscure street view", so they sit at
  // the ends of their sills and stay under the glazing bar.
  {
    const leaves: Piece[] = [];
    const rnd = seeded(0x6f2a);
    for (let p = 0; p < 2; p++) {
      const cz = WIN_Z[p]! + WIN_W / 2 - 0.22;
      group.add(b(0.15, 0.14, 0.15, P.wood2, IX - 0.12, WIN_SILL + 0.115, cz));
      for (let i = 0; i < 16; i++) {
        // Trailing: the vine hangs down the inside face of the sill.
        const t = i / 16;
        leaves.push({
          w: 0.07,
          h: 0.012,
          d: 0.05,
          x: IX - 0.13 - rnd() * 0.06,
          // A 0.5 m trail dropped the vine to within 0.14 m of the
          // boards, where it read as something spilled rather than as
          // a plant on a sill.
          y: WIN_SILL + 0.19 - t * 0.26,
          z: cz + (rnd() - 0.5) * 0.18,
          ry: rnd() * 1.4,
          rz: (rnd() - 0.5) * 0.5,
        });
      }
    }
    scatter(group, P.leaf, leaves);
    // The ceramic vase with dried flowers, on the third sill.
    const vz = WIN_Z[2]! - WIN_W / 2 + 0.2;
    group.add(b(0.12, 0.2, 0.12, P.paper, IX - 0.12, WIN_SILL + 0.12, vz));
    const stems: Piece[] = [];
    for (let i = 0; i < 7; i++) {
      stems.push({
        w: 0.008,
        h: 0.3,
        d: 0.008,
        x: IX - 0.12 + (rnd() - 0.5) * 0.06,
        y: WIN_SILL + 0.36,
        z: vz + (rnd() - 0.5) * 0.06,
        rz: (rnd() - 0.5) * 0.3,
      });
    }
    scatter(group, mute(hexOf(P.textile2), 0.4, -0.05), stems);
  }

  /* --------------------------- the exterior -------------------------- */

  /*
   * Page 01 and page 04: cream shopfronts, pale grey pavement, a bicycle
   * against a rail, a small street tree, passing pedestrians without
   * readable faces or ads.
   *
   * Everything out here is tagged `glazeSide: 'e'`, so when the camera
   * flies out east and the glass wall fades, the street fades with it.
   * Left solid it would be squarely between the lens and the room the
   * faded wall just revealed -- the greenhouse's garden had exactly this
   * bug.
   */
  const outdoor: THREE.Mesh[] = [];
  const pedestrians: { mesh: THREE.Group; speed: number; phase: number }[] = [];
  const treeTiers: { mesh: THREE.Mesh; phase: number }[] = [];
  {
    /**
     * One box out on the street.
     *
     * Not `b()`, which hands back a mesh on the shared one-colour
     * material cache: turning that material transparent so the street
     * can fade would turn every object in the shop that happens to be
     * the same colour transparent with it. Each of these owns its
     * material instead.
     *
     * `renderOrder` is -1 for the reason the greenhouse's backdrops are:
     * a transparent mesh standing outside the room sorts by distance,
     * and at the wrong angle the pavement draws over the furniture it
     * is supposed to be behind. Drawing the street first puts it where
     * it belongs in every frame.
     */
    const ob = (
      w: number,
      h: number,
      d: number,
      color: THREE.ColorRepresentation,
      x: number,
      y: number,
      z: number
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        matte({ color, transparent: true })
      );
      mesh.position.set(x, y, z);
      mesh.userData['glazeSide'] = 'e';
      mesh.renderOrder = -1;
      group.add(mesh);
      glaze.push(mesh);
      outdoor.push(mesh);
      return mesh;
    };

    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 13),
      matte({ color: 0xffffff, map: streetTexture(), transparent: true, opacity: 1 })
    );
    backdrop.position.set(IX + 7.5, 5.0, 0);
    backdrop.rotation.y = -Math.PI / 2;
    backdrop.userData['glazeSide'] = 'e';
    backdrop.renderOrder = -2;
    group.add(backdrop);
    glaze.push(backdrop);
    flat.push(backdrop);
    outdoor.push(backdrop);

    // The pavement and its kerb, running the length of the glass.
    ob(7.4, 0.1, 12, mute(hexOf(P.panel), 0.16, 0.18), IX + 3.7, -0.05, 0);
    ob(0.2, 0.14, 12, mute(hexOf(P.panel), 0.1, 0.1), IX + 7.3, 0.02, 0);

    // A small street tree, with the sway page 12's AN01 asks for.
    const tx = IX + 2.6;
    const tz = -2.0;
    ob(0.26, 2.6, 0.26, P.wood, tx, 1.3, tz);
    for (let i = 0; i < 3; i++) {
      const tier = ob(
        2.2 - i * 0.45,
        0.6,
        2.2 - i * 0.45,
        shade(hexOf(P.leaf), i * 0.03),
        tx,
        2.7 + i * 0.52,
        tz
      );
      treeTiers.push({ mesh: tier, phase: i * 1.7 });
    }

    // The rail, and the bicycle leaning against it.
    ob(0.07, 0.9, 2.4, P.metal, IX + 5.6, 0.45, 1.8);
    for (const wz of [-0.55, 0.55]) {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.33, 0.035, 6, 14),
        matte({ color: P.shadow, transparent: true })
      );
      wheel.position.set(IX + 5.3, 0.33, 1.8 + wz);
      wheel.rotation.y = Math.PI / 2;
      wheel.userData['glazeSide'] = 'e';
      wheel.renderOrder = -1;
      group.add(wheel);
      glaze.push(wheel);
      outdoor.push(wheel);
    }
    ob(0.05, 0.05, 1.0, P.accent, IX + 5.3, 0.6, 1.8);
    ob(0.05, 0.3, 0.05, P.accent, IX + 5.3, 0.8, 1.38);

    /*
     * AN01: walkers cross every 45-95 s. Page 04 forbids readable faces
     * and ads, so a pedestrian is a coat and a head in the muted tokens
     * -- a silhouette at eight metres through glass, which is all it is
     * ever seen as.
     *
     * The mesh is parented to a group so the walk can move one object
     * rather than two, and the group is not itself glazing: only the
     * meshes under it fade.
     */
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const coat = [P.accent, P.wood, P.textile2][i]!;
      for (const [w, h, d, color, y] of [
        [0.42, 0.95, 0.3, mute(hexOf(coat), 0.5, -0.04), 0.95],
        [0.26, 0.26, 0.26, mute(hexOf(P.wood2), 0.4, 0.02), 1.56],
      ] as [number, number, number, string, number][]) {
        const part = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          matte({ color, transparent: true })
        );
        part.position.set(0, y, 0);
        part.userData['glazeSide'] = 'e';
        part.renderOrder = -1;
        g.add(part);
        glaze.push(part);
        outdoor.push(part);
      }
      g.position.set(IX + 4.4, 0, -11 + i * 7);
      group.add(g);
      pedestrians.push({ mesh: g, speed: 0.72 + i * 0.11, phase: i * 21 });
    }
  }

  /* ---------------------------- the light ---------------------------- */

  /*
   * Page 14's fixture table, less the ones a directional light already
   * covers. The overcast window and the ceiling diffusers are the
   * theme's key and ambient in shared/rooms.ts, because they are the
   * room as a whole; what is left here is the local pools.
   *
   * Six point lights, not the eighteen the table implies. Page 14 lists
   * 8 task lamps, 2 pendants and 2 display strips, and a point light is
   * the expensive thing in this renderer -- eighteen of them in a room
   * this size is a frame-rate problem for a lighting difference nobody
   * can see. So each cluster of lamps gets one pool at its centre at the
   * level page 14 gives, every lamp keeps its own emissive cone so it
   * still reads as lit, and none of them casts a shadow: page 14 asks
   * for "no hard shadows" and one soft daylight direction, which is
   * exactly what the key light already does.
   */
  const pool = (x: number, y: number, z: number, color: number, level: number, dist: number): void => {
    const light = new THREE.PointLight(color, level * 2.6, dist, 2);
    light.position.set(x, y, z);
    light.castShadow = false;
    group.add(light);
    lights.push(light);
  };
  // Checkout pendants: 2, #FFE0AD at .42, a warm small pool.
  for (const px of [-0.8, 0.6]) {
    pool(px, 2.3, -2.9, P.warm, 0.42, 3.4);
    const cord = b(0.014, 0.85, 0.014, P.shadow, px, 2.75, -2.9);
    group.add(cord);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      matte({ color: P.paper, side: THREE.DoubleSide })
    );
    // The upper half of a sphere is a dome over the bulb. Turned over
    // it is a soup bowl catching the light, which is the same mistake
    // the task-lamp cone was making.
    dome.position.set(px, 2.3, -2.9);
    group.add(dome);
    lampShades.push(dome);
  }
  // Task lamps: 8 at .48 over 1.1 m, grouped into the two runs they
  // actually form -- four letter desks and four quiet desks.
  pool(IX - 0.7, 1.15, -1.8, P.warm, 0.48, 4.2);
  pool(0, 1.15, IZ - 0.7, P.warm, 0.48, 4.2);
  // Display strip: 2, hidden under the shelf lip, evenly lighting the
  // notebooks in the two cabinets.
  pool(3.25, 1.5, -(IZ - 0.45), P.paper, 0.22, 2.8);
  // And one over the craft table, which is the room's middle and page
  // 14's broad neutral ceiling light at its one busiest surface.
  pool(0, 2.6, 0, P.paper, 0.3, 4.6);

  // A06: the linear track with four diffusers, and the two pendants
  // above. Geometry only -- the light they stand for is the theme's
  // ambient, per the note above.
  {
    const track = b(0.09, 0.06, 6.4, P.metal, 3.2, CEIL - 0.03, -0.2);
    group.add(track);
    for (let i = 0; i < 2; i++) {
      const diff = b(0.34, 0.05, 0.9, P.paper, 3.2, CEIL - 0.08, -2.2 + i * 2.8);
      group.add(diff);
      lampShades.push(diff);
    }
    const track2 = b(7.6, 0.06, 0.09, P.metal, -1.4, CEIL - 0.03, 1.1);
    group.add(track2);
    for (let i = 0; i < 2; i++) {
      const diff = b(0.9, 0.05, 0.34, P.paper, -3.4 + i * 4.0, CEIL - 0.08, 1.1);
      group.add(diff);
      lampShades.push(diff);
    }
  }

  /* ------------------- density and tonal anchors --------------------- */

  /*
   * What a real stationery shop has that a furniture list does not.
   *
   * Page 07 inventories the goods but not the shop. The reference
   * interiors are all the same two things: a pale, quiet fixture set
   * carrying dense, colourful product, and a handful of genuinely dark
   * elements -- track, plinths, a floor runner, label strips, framed
   * art -- holding the pale room together. Page 02 allows 4% dark ink
   * and the first build spent almost none of it, which is why every
   * surface sat in one narrow band of cream.
   *
   * Nothing here invents a colour. Every piece names a token, and the
   * variety comes from shade() and mute() on tokens the contract
   * already holds.
   */
  {
    const rnd = seeded(0x1b7e);

    // A dark runner down the shop's main route. Reference 2 does this
    // with grey carpet against pale boards, and it is the single
    // biggest tonal anchor available in a room whose walls and floor
    // are both pale.
    group.add(b(2.6, 0.014, 5.2, mute(hexOf(P.shadow), 0.3, 0.2), -1.9, 0.008, 0.6));
    group.add(b(2.72, 0.008, 5.32, mute(hexOf(P.shadow), 0.18, 0.12), -1.9, 0.004, 0.6));

    /*
     * An island display between the entry and the craft table: a
     * stepped three-tier gondola, the fixture every reference shop is
     * built around. It is what a customer meets first, and it is what
     * makes the middle of a shop floor read as a shop and not a gap.
     */
    /*
     * East of the door's own aisle.
     *
     * At -3.5 the island sat squarely on the line a player walks north
     * from the entry door at x = -4.2, so the first thing the room did
     * was block its own entrance. The door's aisle is now clear from
     * the threshold to the paper wall: the armchairs stop at -4.52 and
     * the baskets at -5.07 on one side, the island starts at -3.75 on
     * the other.
     */
    const ix0 = -3.0;
    const iz0 = 1.6;
    group.add(b(1.5, 0.62, 0.9, P.wall, ix0, 0.31, iz0));
    group.add(b(1.54, 0.12, 0.94, P.shadow, ix0, 0.06, iz0));
    const goods: Piece[] = [];
    const lids: Piece[] = [];
    const tags: Piece[] = [];
    for (let t = 0; t < 3; t++) {
      const sy = 0.62 + t * 0.17;
      const sz = iz0 + 0.3 - t * 0.26;
      group.add(b(1.5, 0.04, 0.42 - t * 0.04, P.wall, ix0, sy, sz));
      // Rows of small boxed goods: the dense, many-coloured product the
      // references are stacked with, in palette tokens at their own
      // lightnesses so a row reads as variety and not as new colours.
      for (let i = 0; i < 7; i++) {
        const gx = ix0 - 0.62 + i * 0.21;
        goods.push({ w: 0.16, h: 0.13, d: 0.12, x: gx, y: sy + 0.085, z: sz });
        lids.push({ w: 0.166, h: 0.02, d: 0.126, x: gx, y: sy + 0.158, z: sz });
        tags.push({ w: 0.1, h: 0.05, d: 0.005, x: gx, y: sy + 0.05, z: sz + 0.066 });
      }
    }
    const boxTokens = [P.panel, P.textile, P.textile2, P.accent];
    for (let k = 0; k < 4; k++) {
      scatter(group, shade(hexOf(boxTokens[k]!), 0.04), goods.filter((_, i) => i % 4 === k));
    }
    scatter(group, P.paper, lids);
    scatter(group, P.paper, tags);
    colliderAt(colliders, ix0, 0.48, iz0, 1.5, 0.96, 0.9);

    /*
     * Pen cups. Every reference counter has one, and a cup of upright
     * pens is the cheapest density in the room: one merged mesh for
     * every barrel and one for every cap.
     */
    const barrels: Piece[] = [];
    const caps: Piece[] = [];
    for (const [px, py, pz] of [
      [0.85, 0.92, -2.9],
      [IX - 0.33, 0.75, 0.9],
      [ix0 + 0.58, 1.0, iz0 - 0.22],
    ] as [number, number, number][]) {
      group.add(b(0.13, 0.12, 0.13, P.wood, px, py + 0.06, pz));
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const r = 0.015 + rnd() * 0.03;
        const bx = px + Math.cos(a) * r;
        const bz = pz + Math.sin(a) * r;
        barrels.push({ w: 0.011, h: 0.2, d: 0.011, x: bx, y: py + 0.17, z: bz, rz: (rnd() - 0.5) * 0.14 });
        caps.push({ w: 0.013, h: 0.05, d: 0.013, x: bx, y: py + 0.28, z: bz });
      }
    }
    scatter(group, P.shadow, barrels);
    scatter(group, P.accent, caps);

    /*
     * Framed prints on the west wall over the journal lounge, from
     * reference 6, where a grid of framed art is what turns a blank
     * wall into a shop. Dark frames: more of page 02's ink, at the one
     * height the eye is already at.
     */
    const frames: Piece[] = [];
    const mounts: Piece[] = [];
    const artTokens = [P.cool, P.textile2, P.leaf, P.textile];
    const frameGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const fy = 1.5 + (i % 2) * 0.62;
      const fz = -1.5 + Math.floor(i / 2) * 1.3;
      frames.push({ w: 0.04, h: 0.56, d: 0.44, x: -(IX - 0.04), y: fy, z: fz });
      mounts.push({ w: 0.02, h: 0.48, d: 0.36, x: -(IX - 0.07), y: fy, z: fz });
      scatter(frameGroup, mute(hexOf(artTokens[i]!), 0.65, -0.03), [
        { w: 0.012, h: 0.34, d: 0.25, x: -(IX - 0.088), y: fy, z: fz },
      ]);
    }
    scatter(frameGroup, P.shadow, frames);
    scatter(frameGroup, P.paper, mounts);
    group.add(frameGroup);
    for (const child of frameGroup.children) shell.push(child);

    /*
     * A wall clock over the checkout. Reference 7 has two; a shop with
     * a clock on the wall reads as a place that opens and closes.
     */
    const clockZ = -(IZ - 0.03);
    for (const [r, d, color] of [
      [0.17, 0.05, P.shadow],
      [0.145, 0.056, P.paper],
    ] as [number, number, number][]) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, d, 16),
        matte({ color })
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(1.95, 2.5, clockZ + (r < 0.16 ? 0.006 : 0));
      group.add(disc);
      shell.push(disc);
    }
    const handGroup = new THREE.Group();
    scatter(handGroup, P.shadow, [
      { w: 0.016, h: 0.1, d: 0.012, x: 1.95, y: 2.545, z: clockZ + 0.04 },
      { w: 0.075, h: 0.015, d: 0.012, x: 1.983, y: 2.5, z: clockZ + 0.04 },
    ]);
    group.add(handGroup);
    for (const child of handGroup.children) shell.push(child);

    /*
     * Two floor baskets of rolled paper by the entry, and a row of
     * tote bags on the west wall: reference 4 and reference 6. Neither
     * is on an asset list and both are in every actual shop.
     */
    for (const [bx, bz] of [[-5.3, -0.2], [-5.3, 0.6]] as [number, number][]) {
      group.add(b(0.44, 0.3, 0.44, mute(hexOf(P.wood), 0.5, 0.06), bx, 0.15, bz));
      group.add(b(0.47, 0.04, 0.47, P.wood, bx, 0.3, bz));
      const rolls: Piece[] = [];
      for (let i = 0; i < 6; i++) {
        rolls.push({
          w: 0.07, h: 0.34, d: 0.07,
          x: bx - 0.11 + (i % 3) * 0.11,
          y: 0.34,
          z: bz - 0.06 + Math.floor(i / 3) * 0.11,
          rz: (rnd() - 0.5) * 0.16,
        });
      }
      scatter(group, KRAFT(), rolls);
      colliderAt(colliders, bx, 0.25, bz, 0.47, 0.5, 0.47);
    }
    const toteGroup = new THREE.Group();
    const totes: Piece[] = [];
    const straps: Piece[] = [];
    for (let i = 0; i < 4; i++) {
      const tz = 1.3 + i * 0.44;
      totes.push({ w: 0.03, h: 0.38, d: 0.32, x: -(IX - 0.1), y: 1.48, z: tz });
      straps.push({ w: 0.025, h: 0.18, d: 0.03, x: -(IX - 0.1), y: 1.74, z: tz });
    }
    scatter(toteGroup, shade(hexOf(P.paper), -0.07), totes);
    scatter(toteGroup, P.wood2, straps);
    group.add(toteGroup);
    for (const child of toteGroup.children) shell.push(child);
  }

  /* -------------------------- P12: the garlands ---------------------- */

  // Three paper garlands, with page 13's AN09 sway: 1.5 degrees at 6 s,
  // each on its own phase.
  const garlands: { mesh: THREE.Group; phase: number }[] = [];
  {
    const spans: [number, number, number, number][] = [
      [-5.5, -2.2, -3.4, 2.62],
      [-1.9, 1.5, 3.3, 2.55],
      [2.5, 5.4, 2.4, 2.58],
    ];
    for (let s = 0; s < spans.length; s++) {
      const [x0, x1, z, y] = spans[s]!;
      const g = new THREE.Group();
      const flags: Piece[] = [];
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = x0 + (x1 - x0) * t;
        // A catenary, roughly: the string dips in the middle.
        const sag = Math.sin(t * Math.PI) * 0.18;
        flags.push({
          w: 0.11,
          h: 0.14,
          d: 0.006,
          x,
          y: -sag - 0.08,
          z: 0,
          rz: (t - 0.5) * 0.5,
        });
      }
      scatter(g, [P.textile, P.textile2, P.panel][s]!, flags);
      const cord: Piece[] = [];
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
        cord.push({
          w: (x1 - x0) / n + 0.01,
          h: 0.008,
          d: 0.008,
          x,
          y: -Math.sin((t + 0.5 / n) * Math.PI) * 0.18,
          z: 0,
        });
      }
      scatter(g, P.wood, cord);
      g.position.set(0, y, z);
      group.add(g);
      garlands.push({ mesh: g, phase: s * 2.1 });
    }
  }

  /* ----------------------------- the air ----------------------------- */

  const motes = makeDust(28, { x: 11, y: 2.6, z: 7.2 }, P.textile, 0.04, 0.17);
  group.add(motes);
  flat.push(motes);

  /* ---------------------- into the game's units ---------------------- */

  /**
   * Everything above is drawn in the spec's metres. The shop is set down
   * in the game larger than that -- see PAPER_SCALE for why -- and the
   * seats in shared/rooms.ts are already written in the scaled units, so
   * this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(PAPER_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(PAPER_SCALE);
    c.max.multiplyScalar(PAPER_SCALE);
  }

  // And a point light's reach is a distance in metres rather than a
  // transform: scaling moved the lamps apart but left each one lighting
  // the same small sphere. The intensity goes up with it, because that
  // is the same falloff curve read at the new radius.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= PAPER_SCALE;
    pl.intensity *= Math.pow(PAPER_SCALE, pl.decay);
  }

  /* ------------------------------ seats ------------------------------ */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(
    root,
    new Set<THREE.Object3D>([motes, ...flat, ...outdoor, ...seats.map((s) => s.marker)])
  );

  /* ----------------------------- the loop ---------------------------- */

  /**
   * Everything that moves, on one clock.
   *
   * Page 12's continuous-motion contract: elapsed seconds rather than
   * frame count, a phase per instance so nothing loops in lockstep, and
   * nothing that stops because the player is idle. Only the three
   * continuous AN items are here -- AN01's street and AN09's garlands.
   * AN04, AN05, AN06, AN07 and AN10 are event-driven and belong to the
   * gameplay pass, and AN02 and AN03 are the optional rainy preset,
   * which page 01 says explicitly must not run in the default clear
   * overcast.
   */
  const tick = (t: number, dt: number): void => {
    // AN01: tree leaves sway 1-2 degrees over 5 s. 1.5 degrees is
    // 0.026 rad; each tier runs on its own phase so the canopy is not
    // one rigid block rocking.
    for (const tier of treeTiers) {
      tier.mesh.rotation.z = Math.sin((t / 5) * Math.PI * 2 + tier.phase) * 0.026;
    }
    // AN01: walkers cross at a steady pace, every 45-95 s. They are
    // recycled off the end of the pavement rather than spawned, so the
    // object count never grows -- page 18 checks for exactly that over
    // a thirty-minute session.
    for (const p of pedestrians) {
      const span = 24;
      const u = (((t + p.phase) * p.speed) % span) - span / 2;
      p.mesh.position.z = u;
      // Facing the way they are going, and a slight bob as they walk.
      p.mesh.rotation.y = 0;
      p.mesh.position.y = Math.abs(Math.sin(t * p.speed * 3.4 + p.phase)) * 0.025;
    }
    // AN09: garlands sway 1.5 degrees at 6 s, independent phase, no
    // strong wind indoors.
    for (const g of garlands) {
      g.mesh.rotation.z = Math.sin((t / 6) * Math.PI * 2 + g.phase) * 0.026;
    }
    // The motes drift rather than hang, which is the only thing in the
    // room that says the air is moving.
    motes.rotation.y += dt * 0.012;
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
    // Just under the 3.2 m ceiling slab, so the four walls group as
    // walls and only the slab groups as the roof. A line any lower would
    // sweep the ivory band above the dado into the ceiling group and the
    // shop would lose its top half the moment the lens looked up.
    ceilingY: (CEIL - 0.25) * PAPER_SCALE,
    tick,
  };
}
