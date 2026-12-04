import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, OBS_PALETTE as P } from '../shared/rooms';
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

/* ------------------------------------------------------------------ *
 * The Underwater Observatory.
 *
 * The sixth room, built from its environment spec: a sealed marine
 * research visitor lounge about 8 m below the surface on a shallow reef.
 * Three framed acrylic panels on the north and west walls, two small side
 * panels on the east, eighteen study seats, and a reef outside that goes
 * on whether anybody is studying or not.
 *
 * Everything the spec inventories is here: eight architecture assets
 * (A01-A08), twelve pieces of furniture (F01-F12) and twelve prop groups
 * (P01-P12), at the counts and the dimensions pages 04 to 08 give. The
 * asset IDs are in the comments, so a thing on screen can be traced back
 * to the line of the spec that asked for it.
 *
 * Three numbers are this build's rather than the plan's, and each is
 * recorded where it is used: the 12 x 9 m footprint (page 03 draws
 * 16 x 12 and calls it a conceptual zone map; the reasoning for packing
 * it down is in shared/rooms.ts), the 2.9 m ceiling that follows from it,
 * and the two small side panels on the east wall, which page 06 requires
 * for F07 -- "face small side panel" -- but page 04 never inventories,
 * because A01's three main panels are all spoken for by the panoramic
 * desks and the viewing lounge.
 *
 * Like the carriage and the lodge, and unlike the park, it is shaded
 * rather than outlined. The whole room is one quiet blue; what separates
 * a pale composite wall from a blue-grey floor from a dark steel frame is
 * falloff across a surface, and an ink line around every box would
 * flatten all three into the same cartoon.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.observatory;

/* ----------------------------- the shell ---------------------------- */

/** Half the gallery: 12 m east-west, 9 m north-south, inner faces. */
const IX = 6;
const IZ = 4.5;
/** Wall and ceiling thickness. */
const WT = 0.12;
/**
 * A05 ceiling.
 *
 * Page 04 asks for 3.2 m. This room is packed down from the plan's
 * 16 x 12 m to 12 x 9, and a 3.2 m ceiling over a 108 m2 floor reads as a
 * corridor stood on end -- the brief for the room is compact, closed and
 * cosy. 2.7 still clears A01's 2.35 m panel on its 0.18 m sill, with the
 * steel frame's top member landing just under the ceiling line -- which
 * reads as a full-height window, and is what a gallery built to look out
 * of would do anyway. 2.7 m is an ordinary domestic ceiling, and that is
 * most of what makes a room feel closed rather than municipal.
 */
const CEIL = 2.7;
/** A03: the 1.0 m lower blue panel, above which the wall is pale composite. */
const DADO = 1.0;

/** A01: one main view panel, as page 04 dimensions it. */
const PANE_W = 1.65;
const PANE_H = 2.35;
/** A08: the sill the panels stand on. */
const SILL = 0.18;
/** The two north panels, by the x of their centres. */
const NORTH_PANES = [2.4, 4.5];
/** The one west panel, by the z of its centre. */
const WEST_PANE = -0.3;
/**
 * The two small side panels on the east wall, at the F07 desks.
 *
 * Not an A01 panel: page 06 calls them "small side panel" and page 04
 * never lists them, so they are sized as a porthole-ish aperture that
 * starts just above a 0.75 m desk top rather than at the sill.
 */
const SIDE_PANE_W = 0.9;
const SIDE_PANE_H = 1.1;
const SIDE_SILL = 0.85;
const SIDE_PANES = [0.5, 1.8];

/** The dark steel the gallery is clad in outside. */
const HULL = 0x1b3346;

/** A06: the dry entry door pair, by the x of the pair's centre. */
const DOOR_X = -4.3;

/* ------------------------------ textures ----------------------------- */

/**
 * Every texture below is drawn in the palette's own tokens and is then
 * used on a material whose colour is left white. Three multiplies map by
 * colour, so handing the token to the material as well squares it, and
 * #35576B rubber tile comes out as pitch.
 */

/** A04: .5 x .5 m blue-grey nonslip rubber tile, subtle fleck, sealed edges. */
function tileTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    const cell = s / 4;
    ctx.fillStyle = hex(P.floor);
    ctx.fillRect(0, 0, s, s);
    // The fleck: nonslip rubber, not stone. Tiny, low contrast, dense.
    for (let i = 0; i < 900; i++) {
      const up = i % 3 === 0;
      ctx.fillStyle = up ? shade(hex(P.floor), 0.1) : shade(hex(P.floor), -0.07);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
    // Sealed edges: a recessed joint line, darker on one side and caught
    // by the light on the other, so the grid reads as a joint and not a
    // drawn-on square.
    for (let i = 0; i <= 4; i++) {
      const at = i * cell;
      ctx.fillStyle = shade(hex(P.floor), -0.16);
      ctx.fillRect(at - 1, 0, 2, s);
      ctx.fillRect(0, at - 1, s, 2);
      ctx.fillStyle = shade(hex(P.floor), 0.07);
      ctx.fillRect(at + 1, 0, 1, s);
      ctx.fillRect(0, at + 1, s, 1);
    }
  });
}

/** P02: three framed original reef diagrams, 30 x 42 cm, matte paper. */
function reefDiagram(which: number): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    const ink = hex(P.shadow);
    // A labelled water column: surface, mid water, reef, seabed.
    const bands = [0.0, 0.34, 0.62, 0.84];
    for (let i = 0; i < bands.length; i++) {
      const y = 14 + bands[i]! * (s - 30);
      ctx.fillStyle = mute(hex(P.panel), 0.5, 0.2 - i * 0.06);
      ctx.fillRect(12, y, s - 24, (s - 30) * 0.26);
      ctx.fillStyle = ink;
      ctx.fillRect(12, y, s - 24, 1);
      // The label rule and its tick, drawn as a line rather than letters:
      // page 07 forbids random text, and at this size type is mush.
      ctx.fillRect(16, y + 6, 10 + ((i + which) % 3) * 8, 1);
    }
    if (which === 0) {
      // Fish anatomy: a body, a tail and three leader lines.
      ctx.fillStyle = mute(hex(P.sky), 0.7, 0.18);
      ctx.fillRect(40, 54, 34, 13);
      ctx.fillRect(30, 57, 12, 7);
      ctx.fillStyle = ink;
      for (let i = 0; i < 3; i++) ctx.fillRect(74, 56 + i * 5, 24, 1);
    } else if (which === 1) {
      // Reef profile: a stepped sandstone section.
      ctx.fillStyle = mute(hex(P.leaf), 0.6, -0.04);
      for (let i = 0; i < 5; i++) ctx.fillRect(24 + i * 16, 74 - i * 7, 16, 28 + i * 7);
    } else {
      // Eelgrass bed: rooted blades, all leaning one way.
      ctx.fillStyle = mute(hex(P.leaf), 0.8, 0);
      for (let i = 0; i < 9; i++) ctx.fillRect(22 + i * 9, 60 + (i % 3) * 4, 2, 40);
    }
    // Matte frame mount.
    ctx.strokeStyle = shade(hex(P.paper), -0.12);
    ctx.lineWidth = 2;
    ctx.strokeRect(7, 7, s - 14, s - 14);
  });
}

/** P05: a numbered species guide beside each main panel, line icons only. */
function paneLabel(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hex(P.panel);
    ctx.fillRect(0, 0, s, 9);
    for (let i = 0; i < 5; i++) {
      const y = 15 + i * 10;
      // The number block, the icon, and the rule that stands for its name.
      ctx.fillStyle = hex(P.panel);
      ctx.fillRect(6, y, 6, 6);
      ctx.fillStyle = mute(hex(P.sky), 0.7, 0.2);
      ctx.fillRect(16, y + 1, 9, 4);
      ctx.fillStyle = shade(hex(P.paper), -0.3);
      ctx.fillRect(29, y + 2, 26 - (i % 3) * 6, 1);
    }
  });
}

/** P07: the wall temperature display, a fictional ambient room value. */
function instrumentFace(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.shadow);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = mute(hex(P.cool), 0.8, -0.1);
    ctx.fillRect(5, 5, s - 10, 22);
    // A seven-segment-ish reading, drawn as bars: no text, no branding.
    ctx.fillStyle = hex(P.shadow);
    const digits = [1, 8, 4];
    for (let d = 0; d < 3; d++) {
      const x = 9 + d * 13;
      for (let i = 0; i < 3; i++) {
        if ((digits[d]! >> i) & 1) ctx.fillRect(x, 9 + i * 7, 8, 2);
      }
      ctx.fillRect(x, 9, 2, 16);
    }
    // A flat trace under it, not a moving graph.
    ctx.fillStyle = mute(hex(P.cool), 0.6, -0.2);
    for (let i = 0; i < 26; i++) ctx.fillRect(6 + i * 2, 42 + ((i * 7) % 5), 2, 2);
  });
}

/** F02: the reception map, and the tablet beside it. */
function receptionMap(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = mute(hex(P.sky), 0.55, 0.28);
    ctx.fillRect(4, 4, s - 8, s - 8);
    // The gallery plan: the shell, and blocks where the zones are.
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(8, 10, s - 16, s - 24);
    ctx.fillStyle = mute(hex(P.panel), 0.7, 0.1);
    ctx.fillRect(11, 13, 16, 9);
    ctx.fillRect(30, 13, 11, 9);
    ctx.fillRect(44, 13, 12, 13);
    ctx.fillStyle = mute(hex(P.textile), 0.6, -0.05);
    ctx.fillRect(11, 26, 12, 12);
    ctx.fillStyle = mute(hex(P.accent), 0.6, -0.05);
    ctx.fillRect(26, 30, 18, 7);
    ctx.fillRect(16, 42, 24, 6);
  });
}

/** P03: the open notebook on every desk kit. */
function notebookPage(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = shade(hex(P.paper), -0.1);
    ctx.fillRect(s / 2 - 1, 0, 2, s);
    ctx.fillStyle = mute(hex(P.panel), 0.4, 0.45);
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(5, 8 + i * 6, s / 2 - 10, 1);
      ctx.fillRect(s / 2 + 5, 8 + i * 6, s / 2 - 10, 1);
    }
  });
}

/**
 * P09/P11: the seabed. Sand with the shell grit and the darker hollows a
 * reef floor has, so the caustics have something to move over.
 */
function sandTexture(): THREE.Texture {
  /*
   * Page 08 names #AAA995 for the sand the eelgrass is rooted in. That is
   * the colour of dry sand; under 8 m of water it is the colour of a
   * beach towel, and page 02 wants this room dull. This is that token
   * with the warmth taken out of it and the lightness pulled down, which
   * is what the water does to it before it reaches the eye.
   */
  const SAND = mute('#aaa995', 0.42, -0.2);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = SAND;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const r = 3 + Math.random() * 9;
      ctx.fillStyle = shade(SAND, Math.random() < 0.5 ? -0.08 : 0.05);
      ctx.fillRect(Math.random() * s, Math.random() * s, r, r * 0.6);
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = Math.random() < 0.3 ? shade(SAND, 0.22) : shade(SAND, -0.16);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
  });
}

/**
 * AN03: the caustic sheet.
 *
 * Projected light patterns, as an additive layer laid over the seabed and
 * scrolled in the tick rather than as a light. A real projector would be a
 * shadow-casting spotlight per panel for a pattern nobody can see the
 * shape of at this distance, and page 17 caps the render budget.
 */
function causticTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, s, s);
    // Overlapping soft cells: the web a wave surface throws down.
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 7 + Math.random() * 16;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(190,232,240,0.55)');
      g.addColorStop(0.45, 'rgba(150,205,220,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
}

/* ------------------------------ the build ---------------------------- */

export function buildObservatory(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Floors, glass, the seabed and the open water: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /** Shell panels the camera fades when it is looking through them. */
  const shell: THREE.Object3D[] = [];
  /** The acrylic itself, faded proportionally with the wall it is set into. */
  const glaze: THREE.Mesh[] = [];

  /** AN01: the loose school, and AN02: the four that patrol alone. */
  type Fish = { x: number; y: number; z: number; yaw: number; speed: number; phase: number };
  const school: Fish[] = [];
  const loners: Fish[] = [];
  let schoolBody: THREE.InstancedMesh | null = null;
  let schoolTail: THREE.InstancedMesh | null = null;
  let lonerBody: THREE.InstancedMesh | null = null;
  let lonerTail: THREE.InstancedMesh | null = null;
  /** AN05: the eelgrass clumps, each swaying on its own phase. */
  const grass: { mesh: THREE.Object3D; phase: number; amp: number }[] = [];
  /** AN03: the caustic sheet, scrolled rather than projected. */
  let caustics: { mat: THREE.MeshBasicMaterial; map: THREE.Texture } | null = null;
  /** AN04: the suspended particles outside, drifting with the current. */
  let motes: THREE.Points | null = null;
  /** AN07: the turtle, one pass every four to eight minutes. */
  let turtle: { mesh: THREE.Group; flippers: THREE.Object3D[]; t: number; wait: number } | null = null;
  /** AN06: the surface light, 4-8% over 8-14 s. */
  let surfaceGlow: THREE.Mesh | null = null;
  /** The reflection spill on the window-adjacent walls, at page 14's 0.10. */
  const spills: { mat: THREE.MeshBasicMaterial; map: THREE.Texture }[] = [];

  const lamp = theme.light.lantern;
  /*
   * METAL #A7C0C8 is a pale blue-grey, and at this exposure a handrail,
   * eight desk frames and four lamp stems in it were the brightest
   * surfaces in every frame -- brighter than the pale wall they were
   * meant to sit against, and page 02 budgets hardware at 10% of the
   * room, not the top of its value hierarchy. This is the same token
   * with its lightness pulled down; the bright one is kept for the small
   * bright things (bolt covers, shelf edge strips) where it belongs.
   */
  const METAL = mute(hex(P.metal), 0.8, -0.26);

  const add = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ): void => colliderAt(colliders, cx, cy, cz, w, h, d);

  /**
   * A textured panel, as opposed to the flat-coloured boxes of `b`.
   *
   * The material's colour is left white on purpose: every texture above is
   * already drawn in its own palette token, and three multiplies map by
   * colour, so passing the token again squares it. The token is still
   * taken as an argument because it is what the piece is made of.
   */
  const panel = (
    w: number,
    h: number,
    d: number,
    map: THREE.Texture,
    x: number,
    y: number,
    z: number,
    opts: { matte?: boolean } = {}
  ): THREE.Mesh => {
    const mk = opts.matte ? matte : surface;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      mk({ color: 0xffffff, map })
    );
    mesh.position.set(x, y, z);
    return mesh;
  };

  /** A light's hue kept and its brightness lifted, so a lamp is warm, not dim. */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.74, hsl.l));
  };

  /* --------------------------- A04 deck floor -------------------------- */

  const tile = tileTexture();
  tile.repeat.set(IX * 2 * 2, IZ * 2 * 2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(IX * 2, IZ * 2),
    surface({ color: 0xffffff, map: tile, roughness: 0.92, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  flat.push(floor);
  group.add(floor);

  // The teal runner down the centre aisle. The theme's rug role: there are
  // no loose rugs on sealed rubber tile, and page 03 wants the centre aisle
  // reading as the route to the panels.
  /*
   * Muted hard.
   *
   * theme.rug is TEXTILE #66C7C2 straight, and 1.4 x 8.4 m of it was by
   * some distance the brightest, most saturated thing in every frame --
   * a neon stripe down a room page 02 budgets at 15% muted teal. This is
   * the same token with most of the chroma taken out and the lightness
   * pulled under the floor's, so it reads as a worn runner on tile.
   */
  const runner = b(1.4, 0.012, IZ * 2 - 0.6, mute(hex(theme.rug), 0.3, -0.26), -0.9, 0.007, 0.2);
  (runner.material as THREE.Material & { opacity: number }).transparent = false;
  flat.push(runner);
  group.add(runner);

  /* ------------------------ A03 walls, A01 panels ---------------------- */

  /**
   * One run of wall, split at the dado and cut around its apertures.
   *
   * `fixed` is the wall's own axis position, `horiz` whether the run goes
   * along x. Apertures are given as [centre, width, sillY, height] in the
   * run's own axis, and the solid left either side of them is what gets
   * built. Everything produced here goes into `shell`, so the camera fades
   * a whole wall at once rather than leaving its header floating.
   */
  const wallRun = (
    horiz: boolean,
    fixed: number,
    from: number,
    to: number,
    apertures: [number, number, number, number][]
  ): void => {
    const piece = (a0: number, a1: number, y0: number, y1: number): void => {
      if (a1 - a0 < 0.001 || y1 - y0 < 0.001) return;
      const mid = (a0 + a1) / 2;
      const len = a1 - a0;
      // The dado: blue composite below 1.0 m, pale above it.
      const bands: [number, number, number][] = [];
      if (y0 < DADO) bands.push([y0, Math.min(y1, DADO), P.panel]);
      if (y1 > DADO) bands.push([Math.max(y0, DADO), y1, P.wall]);
      for (const [b0, b1, color] of bands) {
        const mesh = horiz
          ? b(len, b1 - b0, WT, color, mid, (b0 + b1) / 2, fixed)
          : b(WT, b1 - b0, len, color, fixed, (b0 + b1) / 2, mid);
        shell.push(mesh);
        group.add(mesh);
      }
      /*
       * The outer skin, cut by the same apertures as the wall it clads.
       *
       * It used to be one solid box around the whole gallery, which from
       * inside was invisible (its faces point away) but from outside
       * covered every panel -- so the one camera angle the fade exists
       * for looked at a sealed steel crate. Built here instead, it gets
       * the apertures for free and fades with its own wall.
       */
      const skin = horiz
        ? b(len, y1 - y0, 0.09, HULL, mid, (y0 + y1) / 2, fixed + (fixed < 0 ? -0.1 : 0.1))
        : b(0.09, y1 - y0, len, HULL, fixed + (fixed < 0 ? -0.1 : 0.1), (y0 + y1) / 2, mid);
      shell.push(skin);
      group.add(skin);
    };
    const sorted = [...apertures].sort((a, c) => a[0] - c[0]);
    let cursor = from;
    for (const [at, w, sy, h] of sorted) {
      const a0 = at - w / 2;
      const a1 = at + w / 2;
      piece(cursor, a0, 0, CEIL);
      // Under the sill and over the head of the aperture.
      piece(a0, a1, 0, sy);
      piece(a0, a1, sy + h, CEIL);
      cursor = a1;
    }
    piece(cursor, to, 0, CEIL);
  };

  const NW = -IX - WT / 2;
  const SW = IZ + WT / 2;
  wallRun(true, -IZ - WT / 2, NW, IX + WT / 2, NORTH_PANES.map(
    (x) => [x, PANE_W, SILL, PANE_H] as [number, number, number, number]
  ));
  wallRun(true, SW, NW, IX + WT / 2, []);
  wallRun(false, -IX - WT / 2, -IZ - WT / 2, SW, [
    [WEST_PANE, PANE_W, SILL, PANE_H],
  ]);
  wallRun(false, IX + WT / 2, -IZ - WT / 2, SW, SIDE_PANES.map(
    (z) => [z, SIDE_PANE_W, SIDE_SILL, SIDE_PANE_H] as [number, number, number, number]
  ));

  // The shell is a sealed box, so the walls collide as one piece per side
  // rather than per segment.
  add(0, CEIL / 2, -IZ - WT / 2, IX * 2 + WT * 2, CEIL, WT);
  add(0, CEIL / 2, SW, IX * 2 + WT * 2, CEIL, WT);
  add(-IX - WT / 2, CEIL / 2, 0, WT, CEIL, IZ * 2);
  add(IX + WT / 2, CEIL / 2, 0, WT, CEIL, IZ * 2);

  /**
   * A03's sealed rounded joints, as geometry rather than as a texture.
   *
   * A shared texture on boxes of eight different sizes puts the seams at
   * eight different spacings, because a box's UVs run 0-1 per face however
   * big the face is. Thin proud strips at a fixed 1.2 m pitch line up all
   * the way round the room, and merged they are one draw call.
   */
  const joints: Piece[] = [];
  for (let x = -IX + 1.2; x < IX - 0.1; x += 1.2) {
    joints.push({ w: 0.035, h: CEIL - DADO - 0.08, d: 0.02, x, y: (CEIL + DADO) / 2, z: -IZ + 0.01 });
    joints.push({ w: 0.035, h: CEIL - DADO - 0.08, d: 0.02, x, y: (CEIL + DADO) / 2, z: IZ - 0.01 });
  }
  for (let z = -IZ + 1.2; z < IZ - 0.1; z += 1.2) {
    joints.push({ w: 0.02, h: CEIL - DADO - 0.08, d: 0.035, x: -IX + 0.01, y: (CEIL + DADO) / 2, z });
    joints.push({ w: 0.02, h: CEIL - DADO - 0.08, d: 0.035, x: IX - 0.01, y: (CEIL + DADO) / 2, z });
  }
  const jointGroup = new THREE.Group();
  scatter(jointGroup, shade(hex(P.wall), -0.1), joints);
  group.add(jointGroup);
  jointGroup.children.forEach((c) => shell.push(c));

  // The capping rail along the top of the dado, all four walls.
  for (const [w, h, d, x, y, z] of [
    [IX * 2, 0.05, 0.05, 0, DADO, -IZ + 0.025],
    [IX * 2, 0.05, 0.05, 0, DADO, IZ - 0.025],
    [0.05, 0.05, IZ * 2, -IX + 0.025, DADO, 0],
    [0.05, 0.05, IZ * 2, IX - 0.025, DADO, 0],
  ] as [number, number, number, number, number, number][]) {
    const cap = b(w, h, d, P.metal, x, y, z);
    shell.push(cap);
    group.add(cap);
  }

  /* ---------------- A01/A02 the main panels and their frames ------------ */

  /**
   * One framed panel: the acrylic, the thick dark steel frame around it,
   * and A02's wide gasket band with twelve evenly spaced bolt covers.
   *
   * The acrylic goes in `glaze` and everything else in `shell`. The camera
   * drives a shell piece by writing opacity directly, which forces a mesh
   * fully opaque whenever its wall is not fading -- right for steel, fatal
   * for a 16%-opacity pane.
   */
  const framedPane = (
    horiz: boolean,
    fixed: number,
    at: number,
    w: number,
    sy: number,
    h: number,
    inward: number
  ): void => {
    const FR = 0.12;
    const cy = sy + h / 2;
    const put = (fw: number, fh: number, fa: number, fy: number, color: number, off: number): void => {
      const mesh = horiz
        ? b(fw, fh, 0.1, color, fa, fy, fixed + off)
        : b(0.1, fh, fw, color, fixed + off, fy, fa);
      shell.push(mesh);
      group.add(mesh);
    };
    /*
     * Four members, never a slab.
     *
     * The gasket started as one box the size of the aperture plus its
     * band, which is a solid dark rectangle sitting exactly where the
     * window is -- so every pane in the room rendered as a black panel
     * and the reef behind it was never visible at all. A band round an
     * opening is four pieces with a hole in the middle, the same as the
     * frame it beds.
     */
    const band = (color: number, off: number, grow: number, th: number): void => {
      const outerW = w + grow * 2;
      put(outerW, th, at, sy + h + grow - th / 2, color, off);
      put(outerW, th, at, sy - grow + th / 2, color, off);
      for (const a of [at - w / 2 - grow + th / 2, at + w / 2 + grow - th / 2]) {
        const mesh = horiz
          ? b(th, h + grow * 2 - th * 2, 0.1, color, a, cy, fixed + off)
          : b(0.1, h + grow * 2 - th * 2, th, color, fixed + off, cy, a);
        shell.push(mesh);
        group.add(mesh);
      }
    };
    // A02: the wide dark gasket band, proud of the wall and outside the
    // frame it beds.
    band(P.shadow, inward * 0.03, FR + 0.05, 0.1);
    // A01: the thick steel frame, four members around the aperture.
    band(P.wood, inward * 0.06, FR, FR);
    const sideA = at - w / 2 - FR / 2;
    const sideB = at + w / 2 + FR / 2;
    // A02: twelve evenly spaced bolt covers per frame, three a side.
    const bolts: Piece[] = [];
    for (let i = 0; i < 3; i++) {
      const fa = at - w / 2 + (w * (i + 1)) / 4;
      const fy = sy + (h * (i + 1)) / 4;
      const push = (ba: number, by: number): void => {
        bolts.push(
          horiz
            ? { w: 0.055, h: 0.055, d: 0.04, x: ba, y: by, z: fixed + inward * 0.1 }
            : { w: 0.04, h: 0.055, d: 0.055, x: fixed + inward * 0.1, y: by, z: ba }
        );
      };
      push(fa, sy - FR / 2);
      push(fa, sy + h + FR / 2);
      push(sideA, fy);
      push(sideB, fy);
    }
    const boltGroup = new THREE.Group();
    scatter(boltGroup, P.metal, bolts);
    group.add(boltGroup);
    boltGroup.children.forEach((c) => shell.push(c));

    // The acrylic. Restrained alpha with a visible rim, as page 05 asks:
    // thick engineered acrylic is not a window, it has a bluish body to it.
    const paneMat = new THREE.MeshPhysicalMaterial({
      color: P.cool,
      transparent: true,
      opacity: 0.16,
      roughness: 0.06,
      metalness: 0,
      transmission: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pane = horiz
      ? new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), paneMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.06, h, w), paneMat);
    pane.position.set(
      horiz ? at : fixed,
      cy,
      horiz ? fixed : at
    );
    pane.renderOrder = 2;
    glaze.push(pane);
    flat.push(pane);
    group.add(pane);
  };

  for (const x of NORTH_PANES) framedPane(true, -IZ, x, PANE_W, SILL, PANE_H, 1);
  framedPane(false, -IX, WEST_PANE, PANE_W, SILL, PANE_H, 1);
  for (const z of SIDE_PANES) framedPane(false, IX, z, SIDE_PANE_W, SIDE_SILL, SIDE_PANE_H, -1);

  /* ----------------------- A08 handrail and sill ----------------------- */

  /**
   * Three rails, one per A01 panel: .95 m high, the .18 m sill separate
   * from it, and the desk edge separate from both, exactly as page 04 is
   * careful to say.
   */
  const railAt = (horiz: boolean, fixed: number, at: number, w: number, inward: number): void => {
    const off = fixed + inward * 0.1;
    const post = (a: number): void => {
      const mesh = horiz
        ? b(0.05, 0.95, 0.05, METAL, a, 0.475, off)
        : b(0.05, 0.95, 0.05, METAL, off, 0.475, a);
      group.add(mesh);
    };
    post(at - w / 2 + 0.1);
    post(at + w / 2 - 0.1);
    post(at);
    const top = horiz
      ? b(w, 0.055, 0.055, METAL, at, 0.95, off)
      : b(0.055, 0.055, w, METAL, off, 0.95, at);
    group.add(top);
    const mid = horiz
      ? b(w, 0.03, 0.03, METAL, at, 0.6, off)
      : b(0.03, 0.03, w, METAL, off, 0.6, at);
    group.add(mid);
    // The sill itself, at page 04's .18 m.
    // WOOD2 muted: a pale timber sill read as a lit strip against the
    // water behind it, which put the brightest line in the frame along
    // the bottom of every window.
    const sillColor = mute(hex(P.wood2), 0.8, -0.2);
    const sill = horiz
      ? b(w + 0.3, SILL, 0.16, sillColor, at, SILL / 2, fixed + inward * 0.08)
      : b(0.16, SILL, w + 0.3, sillColor, fixed + inward * 0.08, SILL / 2, at);
    group.add(sill);
    add(
      horiz ? at : off,
      0.5,
      horiz ? off : at,
      horiz ? w : 0.16,
      1.0,
      horiz ? 0.16 : w
    );
  };
  for (const x of NORTH_PANES) railAt(true, -IZ, x, PANE_W + 0.2, 1);
  railAt(false, -IX, WEST_PANE, PANE_W + 0.2, 1);

  /* --------------------------- A05 the ceiling ------------------------- */

  /*
   * The ceiling carries a little emission of its own.
   *
   * Its underside faces the floor, so the only thing reaching it is the
   * hemisphere's ground colour -- blue-grey rubber tile -- and a pale
   * #E0F0EE panel lit from below by that resolved as wet concrete over
   * the whole top of every frame. Page 04 calls these "white curved
   * panels" with recessed LED channels in them, and page 14 gives the
   * diffusers 0.35: a diffuser ceiling is a surface that emits, so this
   * is the fitting behaving like the fitting rather than a cheat.
   */
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(IX * 2 + WT * 2, WT, IZ * 2 + WT * 2),
    surface({ color: P.wall, emissive: P.paper, emissiveIntensity: 0.14 })
  );
  ceiling.position.set(0, CEIL + WT / 2, 0);
  shell.push(ceiling);
  group.add(ceiling);

  /**
   * Four recessed LED channels and the ventilation slots between them.
   *
   * These are the "ceiling diffusers" of page 14, at level .35 -- and that
   * level is in the theme's ambient and hemisphere rather than in four
   * more point lights. Four broad neutral sources in a 12 x 9 m room buys
   * a flat wash the hemisphere already gives for nothing, and page 17 caps
   * the render budget. What is here is the fitting you can see.
   */
  for (const z of [-3.0, -1.0, 1.0, 3.0]) {
    const housing = b(IX * 2 - 1.2, 0.07, 0.3, shade(hex(P.wall), -0.08), 0, CEIL - 0.035, z);
    shell.push(housing);
    group.add(housing);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(IX * 2 - 1.5, 0.02, 0.16),
      matte({
        color: 0xffffff,
        emissive: P.paper,
        emissiveIntensity: 0.55 + lamp * 0.25,
      })
    );
    led.position.set(0, CEIL - 0.075, z);
    shell.push(led);
    flat.push(led);
    group.add(led);
  }
  // A05's ventilation slots: AN09 says the grille is fixed and nothing in
  // it moves, so it is geometry and not an animation.
  const vents: Piece[] = [];
  for (const z of [-2.0, 2.0]) {
    for (let i = 0; i < 7; i++) {
      vents.push({ w: 0.5, h: 0.02, d: 0.035, x: -4.2 + i * 1.4, y: CEIL - 0.02, z });
    }
  }
  const ventGroup = new THREE.Group();
  scatter(ventGroup, P.metal, vents);
  group.add(ventGroup);
  ventGroup.children.forEach((c) => shell.push(c));

  /* --------------------- A07 service partition and door ----------------- */

  // Page 04's opaque 2.5 m panel behind reception, with the secure
  // maintenance door in it. It is a face on the north wall rather than a
  // free-standing screen: there is no public floor behind reception to
  // screen off, and the plan gives the service bay no footprint.
  const part = b(2.5, CEIL, 0.06, P.panel, -1.4, CEIL / 2, -IZ + 0.03);
  shell.push(part);
  group.add(part);
  const partTrim = b(2.56, 0.06, 0.08, P.shadow, -1.4, CEIL - 0.03, -IZ + 0.04);
  shell.push(partTrim);
  group.add(partTrim);
  const maint = b(0.9, 2.05, 0.05, shade(hex(P.panel), 0.08), -0.75, 1.025, -IZ + 0.065);
  shell.push(maint);
  group.add(maint);
  const maintHandle = b(0.05, 0.22, 0.05, P.metal, -0.4, 1.0, -IZ + 0.1);
  shell.push(maintHandle);
  group.add(maintHandle);

  /* ----------------------- A06 the dry entry doors ---------------------- */

  // Two .95 x 2.1 m vestibule doors with blue frames. Fictional access
  // only: page 16 forbids simulating an airlock, so they are a surface,
  // not a mechanism.
  const doorFrame = b(2.1, 2.3, 0.07, P.panel, DOOR_X, 1.15, IZ - 0.035);
  shell.push(doorFrame);
  group.add(doorFrame);
  for (const side of [-1, 1]) {
    // Lifted, not darkened. Two door leaves a shade under PANEL face
    // away from the only daylight direction in the room and rendered as
    // black rectangles in the one corner a player walks in through.
    const leaf = b(0.95, 2.1, 0.05, shade(hex(P.panel), 0.07), DOOR_X + side * 0.49, 1.05, IZ - 0.075);
    shell.push(leaf);
    group.add(leaf);
    // A vision light in each leaf, and the push bar.
    const lite = b(0.42, 0.6, 0.03, P.cool, DOOR_X + side * 0.49, 1.55, IZ - 0.1);
    (lite.material as THREE.Material).transparent = true;
    (lite.material as THREE.Material & { opacity: number }).opacity = 0.45;
    shell.push(lite);
    flat.push(lite);
    group.add(lite);
    const bar = b(0.06, 0.06, 0.05, P.metal, DOOR_X + side * 0.08, 1.02, IZ - 0.11);
    shell.push(bar);
    group.add(bar);
    // A kick plate, which is also the only thing breaking up 2.1 m of leaf.
    const kick = b(0.9, 0.22, 0.03, METAL, DOOR_X + side * 0.49, 0.14, IZ - 0.1);
    shell.push(kick);
    group.add(kick);
  }

  /* ------------------------ F01 marine reference shelf ------------------ */

  /** 1.4 x .35 x 1.8 m sealed composite, five shelves. Page 05, qty 2. */
  const shelfUnit = (cx: number): void => {
    const cz = -IZ + 0.175;
    const H = 1.8;
    group.add(b(1.4, 0.05, 0.35, P.wood, cx, H - 0.025, cz));
    group.add(b(1.4, 0.05, 0.35, P.wood, cx, 0.06, cz));
    group.add(b(0.05, H, 0.35, P.wood, cx - 0.675, H / 2, cz));
    group.add(b(0.05, H, 0.35, P.wood, cx + 0.675, H / 2, cz));
    group.add(b(1.35, H - 0.1, 0.03, shade(hex(P.wood), -0.1), cx, H / 2, cz - 0.16));
    // Five shelf boards, and the brushed metal edge strip on each.
    const shelfY: number[] = [];
    for (let i = 0; i < 5; i++) {
      const y = 0.22 + i * 0.355;
      shelfY.push(y);
      group.add(b(1.3, 0.035, 0.33, P.wood2, cx, y, cz));
      group.add(b(1.3, 0.012, 0.02, P.metal, cx, y + 0.024, cz + 0.165));
    }
    // Four plinth feet rather than a floating carcass.
    for (const sx of [-0.6, 0.6]) {
      for (const sz of [-0.13, 0.13]) {
        group.add(b(0.07, 0.09, 0.07, P.metal, cx + sx, 0.045, cz + sz));
      }
    }
    add(cx, 0.9, cz, 1.4, 1.8, 0.35);

    // P01: twenty spine groups per unit, forty in all, in the muted blue,
    // cream and coral page 07 names. Merged: forty groups is four hundred
    // spines and four hundred meshes would be four hundred draw calls.
    const spines: Record<string, Piece[]> = {};
    const COVERS = [
      mute(hex(P.panel), 0.75, 0.0),
      mute(hex(P.panel), 0.6, -0.1),
      shade(hex(P.paper), -0.06),
      mute(hex(P.paper), 0.4, -0.14),
      mute(hex(P.accent), 0.7, -0.06),
      mute(hex(P.wood2), 0.8, -0.05),
    ];
    // Page 07: "deterministic seeded variations so layouts do not
    // reshuffle on reconnect". Seeded off the unit's own x, and kept a
    // positive integer -- a negative seed gives a negative remainder in
    // JS, which indexes the cover list off the end and hands three a
    // colour of `undefined`.
    let seed = Math.abs(Math.round(cx * 977)) + 101;
    const rnd = (): number => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let s = 0; s < 4; s++) {
      const y = shelfY[s]!;
      let x = cx - 0.6;
      // Four groups per shelf across the first four shelves: 2 units x 4
      // shelves x 5 groups is the forty page 07 counts.
      for (let g = 0; g < 5 && x < cx + 0.58; g++) {
        const color = COVERS[Math.floor(rnd() * COVERS.length)]!;
        const list = (spines[color] ??= []);
        const n = 3 + Math.floor(rnd() * 4);
        for (let i = 0; i < n && x < cx + 0.6; i++) {
          const w = 0.022 + rnd() * 0.018;
          const h = 0.19 + rnd() * 0.075;
          list.push({ w, h, d: 0.2 + rnd() * 0.05, x: x + w / 2, y: y + 0.018 + h / 2, z: cz - 0.02 });
          x += w + 0.004;
        }
        x += 0.035;
      }
    }
    for (const [color, pieces] of Object.entries(spines)) {
      const g = new THREE.Group();
      scatter(g, color, pieces);
      group.add(g);
    }
  };
  shelfUnit(-5.3);
  shelfUnit(-3.85);

  // P06: five dry shell replicas in a small display case on the second
  // unit. No live animals inside, as page 07 insists.
  const caseX = -3.85;
  const caseZ = -IZ + 0.175;
  group.add(b(0.58, 0.03, 0.26, P.wood, caseX, 1.815, caseZ));
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.2, 0.24),
    matte({ color: P.cool, transparent: true, opacity: 0.18, depthWrite: false })
  );
  glassCase.position.set(caseX, 1.93, caseZ);
  flat.push(glassCase);
  group.add(glassCase);
  const shells: Piece[] = [];
  for (let i = 0; i < 5; i++) {
    const x = caseX - 0.2 + i * 0.1;
    shells.push({ w: 0.055, h: 0.03, d: 0.05, x, y: 1.85, z: caseZ, ry: i * 0.7 });
    shells.push({ w: 0.035, h: 0.025, d: 0.032, x, y: 1.875, z: caseZ - 0.008, ry: i * 0.7 });
  }
  const shellGroup = new THREE.Group();
  scatter(shellGroup, mute(hex(P.paper), 0.5, -0.04), shells);
  group.add(shellGroup);
  group.add(b(0.58, 0.035, 0.03, P.metal, caseX, 2.045, caseZ));

  /* --------------------------- F02 reception desk ----------------------- */

  const RX = -1.4;
  const RZ = -3.9;
  // 2.2 x .65 x .9 m, pale composite top over a teal front.
  group.add(b(2.2, 0.05, 0.65, P.wall, RX, 0.875, RZ));
  group.add(b(2.16, 0.78, 0.06, P.panel, RX, 0.46, RZ - 0.295));
  group.add(b(2.16, 0.78, 0.06, P.panel, RX, 0.46, RZ + 0.295));
  group.add(b(0.06, 0.78, 0.6, shade(hex(P.panel), -0.1), RX - 1.07, 0.46, RZ));
  group.add(b(0.06, 0.78, 0.6, shade(hex(P.panel), -0.1), RX + 1.07, 0.46, RZ));
  group.add(b(2.0, 0.04, 0.5, shade(hex(P.panel), -0.16), RX, 0.4, RZ));
  // The transaction lip, raised on the visitor side.
  group.add(b(2.3, 0.04, 0.14, P.wood2, RX, 0.9, RZ + 0.33));
  add(RX, 0.45, RZ, 2.3, 0.9, 0.72);
  // The registration tablet, on its stand, and the map beside it.
  group.add(b(0.1, 0.09, 0.14, P.metal, RX - 0.55, 0.945, RZ - 0.04));
  const tablet = panel(0.26, 0.19, 0.02, receptionMap(), RX - 0.55, 1.03, RZ - 0.02, { matte: true });
  tablet.rotation.x = -0.32;
  group.add(tablet);
  const deskMap = panel(0.42, 0.3, 0.012, receptionMap(), RX + 0.42, 0.904, RZ, { matte: true });
  deskMap.rotation.x = -Math.PI / 2;
  group.add(deskMap);

  // Page 14's two reception strips: #8ED9E5 at .22, steady, no RGB. Under
  // the lip and over the partition, and emissive rather than two lights.
  for (const [w, x, y, z] of [
    [2.1, RX, 0.885, RZ + 0.37],
    [2.3, -1.4, 2.2, -IZ + 0.07],
  ] as [number, number, number, number][]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.025, 0.03),
      matte({ color: 0xffffff, emissive: P.cool, emissiveIntensity: 0.22 + lamp * 0.1 })
    );
    strip.position.set(x, y, z);
    flat.push(strip);
    group.add(strip);
  }

  // P08: six closed sea-glass bottles in a tray. No loose liquid near
  // equipment, which page 08 is explicit about.
  group.add(b(0.34, 0.035, 0.22, P.metal, RX + 0.95, 0.917, RZ));
  const bottles: Piece[] = [];
  for (let i = 0; i < 6; i++) {
    const x = RX + 0.85 + (i % 3) * 0.1;
    const z = RZ - 0.05 + Math.floor(i / 3) * 0.1;
    bottles.push({ w: 0.062, h: 0.17, d: 0.062, x, y: 1.02, z });
  }
  const bottleGroup = new THREE.Group();
  scatter(bottleGroup, mute(hex(P.cool), 0.75, -0.08), bottles);
  group.add(bottleGroup);
  const caps: Piece[] = bottles.map((p) => ({ ...p, h: 0.028, y: p.y + 0.1, w: 0.05, d: 0.05 }));
  const capGroup = new THREE.Group();
  scatter(capGroup, P.metal, caps);
  group.add(capGroup);

  /* ------------------------ F03/F07/F08 the desks ----------------------- */

  /** P03: an open notebook, a pencil and a coaster. Eighteen sets. */
  const kitPaper: Piece[] = [];
  const kitDark: Piece[] = [];
  const kitTeal: Piece[] = [];
  const notebooks: THREE.Mesh[] = [];
  const noteTex = notebookPage();
  const deskKit = (x: number, y: number, z: number, ry: number): void => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    const [nx, nz] = at(0, 0.02);
    const nb = panel(0.3, 0.012, 0.21, noteTex, nx, y + 0.012, nz, { matte: true });
    nb.rotation.y = ry;
    notebooks.push(nb);
    group.add(nb);
    const [px, pz] = at(0.2, 0.01);
    kitDark.push({ w: 0.012, h: 0.012, d: 0.16, x: px, y: y + 0.012, z: pz, ry });
    const [cx2, cz2] = at(-0.26, 0.0);
    kitTeal.push({ w: 0.095, h: 0.008, d: 0.095, x: cx2, y: y + 0.01, z: cz2, ry });
    const [sx, sz] = at(0.0, -0.14);
    kitPaper.push({ w: 0.16, h: 0.035, d: 0.11, x: sx, y: y + 0.023, z: sz, ry });
  };

  /** P04: a low curved task lamp with a frosted shade and a warm bulb. */
  const taskLamp = (x: number, y: number, z: number, ry: number): void => {
    group.add(b(0.13, 0.02, 0.13, METAL, x, y + 0.01, z));
    const stem = b(0.028, 0.3, 0.028, METAL, x, y + 0.16, z);
    group.add(stem);
    const armLen = 0.24;
    const arm = b(0.025, 0.025, armLen, METAL, x + Math.sin(ry) * armLen * 0.5, y + 0.305, z + Math.cos(ry) * armLen * 0.5);
    arm.rotation.y = ry;
    arm.rotation.x = 0.28;
    group.add(arm);
    const hx = x + Math.sin(ry) * armLen;
    const hz = z + Math.cos(ry) * armLen;
    const shadeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.08, 0.16),
      matte({
        color: mute(hex(P.paper), 0.4, 0),
        emissive: P.warm,
        emissiveIntensity: 0.3 * lamp,
        transparent: true,
        opacity: 1,
      })
    );
    shadeMesh.position.set(hx, y + 0.27, hz);
    shadeMesh.rotation.y = ry;
    lampShades.push(shadeMesh);
    group.add(shadeMesh);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.02, 0.1),
      matte({ color: 0xffffff, emissive: P.warm, emissiveIntensity: 0.9 * lamp })
    );
    bulb.position.set(hx, y + 0.228, hz);
    flat.push(bulb);
    group.add(bulb);
  };

  /** F03 panoramic desk: .95 x .6 x .75 m, blue-grey top, anchored legs. */
  const panoDesk = (x: number): void => {
    const z = -4.0;
    group.add(b(0.95, 0.045, 0.6, P.wood2, x, 0.7275, z));
    group.add(b(0.9, 0.05, 0.5, shade(hex(P.wood2), -0.14), x, 0.69, z));
    // Anchored legs: a plate into the deck rather than a loose foot.
    for (const sx of [-0.4, 0.4]) {
      group.add(b(0.05, 0.69, 0.05, METAL, x + sx, 0.345, z - 0.22));
      group.add(b(0.05, 0.69, 0.05, METAL, x + sx, 0.345, z + 0.22));
      group.add(b(0.12, 0.016, 0.5, METAL, x + sx, 0.008, z));
    }
    group.add(b(0.86, 0.1, 0.03, shade(hex(P.wood2), -0.2), x, 0.4, z - 0.27));
    add(x, 0.37, z, 0.95, 0.75, 0.6);
  };

  /** F07 side-view desk: .95 x .65 x .75 m, facing the small east panel. */
  const sideDesk = (z: number): void => {
    const x = 5.675;
    group.add(b(0.65, 0.045, 0.95, P.wood2, x, 0.7275, z));
    group.add(b(0.55, 0.05, 0.9, shade(hex(P.wood2), -0.14), x, 0.69, z));
    for (const sz of [-0.4, 0.4]) {
      group.add(b(0.05, 0.69, 0.05, METAL, x - 0.24, 0.345, z + sz));
      group.add(b(0.05, 0.69, 0.05, METAL, x + 0.24, 0.345, z + sz));
    }
    group.add(b(0.03, 0.1, 0.86, shade(hex(P.wood2), -0.2), x + 0.29, 0.4, z));
    add(x, 0.37, z, 0.65, 0.75, 0.95);
  };

  /** F08 quiet desk: 1.15 x .52 x .75 m, rounded ivory, low divider. */
  const quietDesk = (x: number): void => {
    const z = 4.24;
    group.add(b(1.15, 0.045, 0.52, P.wall, x, 0.7275, z));
    group.add(b(1.1, 0.05, 0.44, shade(hex(P.wall), -0.1), x, 0.69, z));
    for (const sx of [-0.5, 0.5]) {
      group.add(b(0.045, 0.69, 0.045, METAL, x + sx, 0.345, z - 0.18));
      group.add(b(0.045, 0.69, 0.045, METAL, x + sx, 0.345, z + 0.18));
      group.add(b(0.06, 0.03, 0.44, METAL, x + sx, 0.33, z));
    }
    // The low divider between desks, on the west side of each but the first.
    if (x > -1.0) {
      group.add(b(0.04, 0.4, 0.46, mute(hex(P.panel), 0.5, 0.1), x - 0.7, 0.95, z));
    }
    add(x, 0.37, z, 1.15, 0.75, 0.52);
  };

  /** F04 study chair: .46 x .5 x .85 m, curved composite back, teal pad. */
  /*
   * The frame colour is WOOD #24475C lifted, not WOOD itself.
   *
   * Fourteen chairs in the raw token read as fourteen black cut-outs:
   * #24475C is darker than the floor it stands on, so under one soft
   * daylight direction the whole seating plan vanished into the deck.
   * This is the same token with the lightness raised until the stave
   * edges catch, which is a lighting correction and not a recolour --
   * the base token is still what the chair is made of.
   */
  const CHAIR_FRAME = shade(hex(P.wood), 0.16);
  const studyChair = (x: number, z: number, ry: number): void => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    const seatMesh = b(0.46, 0.05, 0.46, CHAIR_FRAME, x, 0.425, z);
    seatMesh.rotation.y = ry;
    group.add(seatMesh);
    const pad = b(0.4, 0.035, 0.4, P.textile, x, 0.465, z);
    pad.rotation.y = ry;
    group.add(pad);
    // The curved back: three staves leaning away from the sitter.
    const [bx, bz] = at(0, -0.21);
    for (let i = -1; i <= 1; i++) {
      const [sx, sz] = at(i * 0.15, -0.2 - Math.abs(i) * 0.025);
      const stave = b(0.1, 0.36, 0.035, CHAIR_FRAME, sx, 0.63, sz);
      stave.rotation.y = ry;
      stave.rotation.x = -0.12;
      group.add(stave);
    }
    const rail = b(0.44, 0.055, 0.05, shade(hex(P.wood), 0.24), bx, 0.825, bz - 0.04 * c);
    rail.rotation.y = ry;
    group.add(rail);
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] as [number, number][]) {
      const [lx, lz] = at(dx, dz);
      group.add(b(0.04, 0.4, 0.04, CHAIR_FRAME, lx, 0.2, lz));
    }
    const [sxa, sza] = at(0, 0);
    add(sxa, 0.42, sza, 0.5, 0.85, 0.5);
  };

  // 03 Panoramic desks: four desks, four chairs, four task lamps.
  for (const s of LAYOUT.seats.filter((q) => q.id.startsWith('pan'))) {
    panoDesk(s.x);
    studyChair(s.x, s.z, s.ry);
    taskLamp(s.x + 0.33, 0.75, -4.2, Math.PI);
    deskKit(s.x - 0.05, 0.75, -3.95, Math.PI);
  }
  // 06 Side viewing desks: the chair is included in the asset, so it is
  // built here rather than counted against F04's fourteen.
  for (const s of LAYOUT.seats.filter((q) => q.id.startsWith('side'))) {
    sideDesk(s.z);
    studyChair(s.x, s.z, s.ry);
    deskKit(5.6, 0.75, s.z, Math.PI / 2);
  }
  // 08 Quiet desks: four desks, four chairs, four task lamps.
  for (const s of LAYOUT.seats.filter((q) => q.id.startsWith('quiet'))) {
    quietDesk(s.x);
    studyChair(s.x, s.z, s.ry);
    taskLamp(s.x + 0.44, 0.75, 4.36, 0);
    deskKit(s.x - 0.08, 0.75, 4.18, 0);
  }

  /* --------------------- F05 the shared study table --------------------- */

  const TX = -0.9;
  const TZ = 0.3;
  // 3.2 x 1.15 x .75 m, rounded matte ivory over a blue frame.
  group.add(b(3.2, 0.05, 1.15, P.wall, TX, 0.725, TZ));
  group.add(b(3.12, 0.06, 1.07, shade(hex(P.wall), -0.09), TX, 0.665, TZ));
  group.add(b(3.0, 0.14, 0.1, P.panel, TX, 0.6, TZ - 0.5));
  group.add(b(3.0, 0.14, 0.1, P.panel, TX, 0.6, TZ + 0.5));
  for (const sx of [-1.42, 1.42]) {
    group.add(b(0.08, 0.66, 0.9, P.panel, TX + sx, 0.33, TZ));
    group.add(b(0.14, 0.03, 1.0, METAL, TX + sx, 0.015, TZ));
  }
  // Concealed cables: a closed raceway under the centre of the top, with
  // six study anchors through it, one per seat.
  group.add(b(2.9, 0.09, 0.22, shade(hex(P.panel), -0.18), TX, 0.615, TZ));
  for (const s of LAYOUT.seats.filter((q) => q.id.startsWith('share'))) {
    const az = TZ + (s.z < TZ ? -0.36 : 0.36);
    group.add(b(0.1, 0.012, 0.1, P.metal, s.x, 0.756, az));
    deskKit(s.x, 0.75, s.z < TZ ? TZ - 0.12 : TZ + 0.12, s.ry);
    studyChair(s.x, s.z, s.ry);
  }
  add(TX, 0.37, TZ, 3.2, 0.75, 1.15);

  /* ------------------- F06/F09 the viewing lounge ----------------------- */

  /** F06: .8 x .8 x .9 m coral woven armchair, wide arms, low profile. */
  const armchair = (x: number, z: number, ry: number): void => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    const base = b(0.8, 0.26, 0.8, P.wood, x, 0.13, z);
    base.rotation.y = ry;
    group.add(base);
    const cushion = b(0.68, 0.14, 0.68, P.textile2, x, 0.35, z);
    cushion.rotation.y = ry;
    group.add(cushion);
    const [bx, bz] = at(0, -0.3);
    const back = b(0.8, 0.62, 0.2, P.textile2, bx, 0.59, bz);
    back.rotation.y = ry;
    back.rotation.x = -0.1;
    group.add(back);
    // Wide arms, which is what page 05 calls out about this chair.
    for (const side of [-1, 1]) {
      const [ax, az] = at(side * 0.33, 0.03);
      const arm = b(0.14, 0.2, 0.68, P.textile2, ax, 0.48, az);
      arm.rotation.y = ry;
      group.add(arm);
      const [tx, tz] = at(side * 0.33, 0.03);
      const cap = b(0.17, 0.03, 0.7, P.wood, tx, 0.59, tz);
      cap.rotation.y = ry;
      group.add(cap);
    }
    // The seam highlight page 05 asks for, one line along the cushion.
    const seam = b(0.66, 0.012, 0.012, shade(hex(P.textile2), 0.12), x, 0.422, z);
    seam.rotation.y = ry;
    group.add(seam);
    add(x, 0.45, z, 0.84, 0.9, 0.84);
  };
  armchair(-5.2, -1.2, -Math.PI / 2);
  armchair(-5.2, 0.6, -Math.PI / 2);

  // F09: .85 x .5 x .45 m rounded teal composite table, nonslip feet.
  const LTX = -5.35;
  group.add(b(0.5, 0.04, 0.85, P.panel, LTX, 0.43, -0.3));
  group.add(b(0.44, 0.06, 0.79, shade(hex(P.panel), -0.12), LTX, 0.385, -0.3));
  group.add(b(0.3, 0.03, 0.65, shade(hex(P.panel), -0.2), LTX, 0.2, -0.3));
  for (const dz of [-0.33, 0.33]) {
    for (const dx of [-0.17, 0.17]) {
      group.add(b(0.05, 0.37, 0.05, P.wood, LTX + dx, 0.185, -0.3 + dz));
      group.add(b(0.07, 0.015, 0.07, shade(hex(P.shadow), 0.1), LTX + dx, 0.007, -0.3 + dz));
    }
  }
  add(LTX, 0.22, -0.3, 0.5, 0.45, 0.85);

  /* ------------------- F10/F11/F12 the remaining furniture -------------- */

  // F10: .6 x .4 x 1.0 m information stand, tilted panel, entry side.
  const ISX = -3.0;
  const ISZ = 3.6;
  group.add(b(0.5, 0.025, 0.34, P.wood, ISX, 0.0125, ISZ));
  group.add(b(0.09, 0.78, 0.09, P.wood, ISX, 0.39, ISZ));
  const standFace = panel(0.6, 0.42, 0.03, reefDiagram(1), ISX, 0.92, ISZ, { matte: true });
  standFace.rotation.x = -0.38;
  group.add(standFace);
  group.add(b(0.64, 0.04, 0.06, P.metal, ISX, 0.72, ISZ + 0.08));
  add(ISX, 0.5, ISZ, 0.6, 1.0, 0.4);

  /** F11: 1.2 x .45 x 1.8 m closed blue-grey cabinet, ventilation slot. */
  const cabinet = (x: number, z: number, ry: number): void => {
    const body = b(1.2, 1.8, 0.45, P.floor, x, 0.9, z);
    body.rotation.y = ry;
    group.add(body);
    const face = b(1.14, 1.7, 0.03, shade(hex(P.floor), 0.06), x, 0.9, z);
    face.rotation.y = ry;
    face.position.x += Math.cos(ry) * -0.23;
    face.position.z += Math.sin(ry) * 0.23;
    group.add(face);
    const slots: Piece[] = [];
    for (let i = 0; i < 6; i++) {
      slots.push({
        w: 0.8,
        h: 0.02,
        d: 0.03,
        x: x + Math.cos(ry) * -0.245,
        y: 1.3 + i * 0.07,
        z: z + Math.sin(ry) * 0.245,
        ry,
      });
    }
    const g = new THREE.Group();
    scatter(g, P.metal, slots);
    group.add(g);
    const handle = b(0.04, 0.3, 0.04, P.metal, x + Math.cos(ry) * -0.25 + Math.sin(ry) * 0.42, 0.95, z + Math.sin(ry) * 0.25 + Math.cos(ry) * 0.42);
    group.add(handle);
    add(x, 0.9, z, ry === 0 ? 1.2 : 0.45, 1.8, ry === 0 ? 0.45 : 1.2);
  };
  // Both in the south-east staff corner, which is the only floor the plan
  // leaves unallocated and the only place a "staff zone only" cabinet can
  // stand without sitting in a study zone.
  cabinet(5.775, 3.2, Math.PI / 2);
  cabinet(4.9, 4.275, 0);

  // F12: 1.5 x .4 x .95 m rounded open cubbies near the entry.
  const CBX = -5.8;
  const CBZ = 3.4;
  group.add(b(0.4, 0.05, 1.5, P.wood, CBX, 0.925, CBZ));
  group.add(b(0.4, 0.05, 1.5, P.wood, CBX, 0.06, CBZ));
  group.add(b(0.4, 0.95, 0.05, P.wood, CBX, 0.475, CBZ - 0.725));
  group.add(b(0.4, 0.95, 0.05, P.wood, CBX, 0.475, CBZ + 0.725));
  group.add(b(0.38, 0.05, 1.4, P.wood2, CBX, 0.5, CBZ));
  for (const dz of [-0.24, 0.24]) {
    group.add(b(0.38, 0.88, 0.04, P.wood2, CBX, 0.5, CBZ + dz));
  }
  group.add(b(0.05, 0.9, 1.5, P.panel, CBX - 0.175, 0.5, CBZ));
  // Hooks under the top shelf, where a coat actually goes.
  const hooks: Piece[] = [];
  for (let i = 0; i < 5; i++) hooks.push({ w: 0.03, h: 0.07, d: 0.03, x: CBX + 0.12, y: 0.86, z: CBZ - 0.6 + i * 0.3 });
  const hookGroup = new THREE.Group();
  scatter(hookGroup, P.metal, hooks);
  group.add(hookGroup);
  add(CBX, 0.48, CBZ, 0.4, 0.95, 1.5);

  /* ------------------------ P02/P05/P07 on the walls -------------------- */

  /**
   * Everything pinned to a wall is shell, not furniture.
   *
   * The camera fades a whole panel at once; a wall that dissolves and
   * leaves its framed diagram and its species guide hanging in the water
   * is worse than a wall that never faded.
   */
  const onWall = (mesh: THREE.Mesh): void => {
    shell.push(mesh);
    group.add(mesh);
  };

  // P02: three framed 30 x 42 cm reef diagrams on matte paper.
  const frameIt = (
    tex: THREE.Texture,
    x: number,
    y: number,
    z: number,
    ry: number
  ): void => {
    const frame = b(0.34, 0.46, 0.025, P.wood, x, y, z);
    frame.rotation.y = ry;
    onWall(frame);
    const face = panel(0.3, 0.42, 0.012, tex, x, y, z, { matte: true });
    face.rotation.y = ry;
    face.position.x += Math.sin(ry + Math.PI / 2) * 0.016;
    face.position.z += Math.cos(ry + Math.PI / 2) * 0.016;
    onWall(face);
  };
  frameIt(reefDiagram(0), -2.9, 1.65, -IZ + 0.02, 0);
  frameIt(reefDiagram(1), -IX + 0.02, 1.65, -2.6, Math.PI / 2);
  frameIt(reefDiagram(2), -1.9, 1.65, IZ - 0.02, Math.PI);

  // P05: a numbered species guide beside each of the three main panels.
  const guideTex = paneLabel();
  const guide = (x: number, y: number, z: number, ry: number): void => {
    const back = b(0.24, 0.3, 0.02, P.metal, x, y, z);
    back.rotation.y = ry;
    onWall(back);
    const face = panel(0.21, 0.27, 0.012, guideTex, x, y, z, { matte: true });
    face.rotation.y = ry;
    face.position.x += Math.sin(ry + Math.PI / 2) * 0.014;
    face.position.z += Math.cos(ry + Math.PI / 2) * 0.014;
    onWall(face);
  };
  guide(NORTH_PANES[0]! - 1.05, 1.5, -IZ + 0.02, 0);
  guide(NORTH_PANES[1]! + 1.05, 1.5, -IZ + 0.02, 0);
  guide(-IX + 0.02, 1.5, WEST_PANE + 1.1, Math.PI / 2);

  // P07: the wall temperature display, non-interactive background.
  const instBack = b(0.03, 0.3, 0.42, P.shadow, IX - 0.015, 1.6, 2.6);
  onWall(instBack);
  const instFace = panel(0.02, 0.26, 0.38, instrumentFace(), IX - 0.035, 1.6, 2.6, { matte: true });
  onWall(instFace);

  /**
   * Page 14's "exterior reflection spill", #8ED9E5 at .10: a soft 2-4%
   * motion on the wall next to a panel, and explicitly not a full-room
   * moving pattern. One additive quad per glazed wall, scrolled with the
   * caustics, at a tenth of their strength.
   */
  const spillAt = (w: number, h: number, x: number, y: number, z: number, ry: number, side: string): void => {
    const map = causticTexture();
    map.repeat.set(1.1, 0.8);
    const mat = new THREE.MeshBasicMaterial({
      map,
      color: P.cool,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.renderOrder = 1;
    spills.push({ mat, map });
    flat.push(mesh);
    /*
     * Glaze, never shell.
     *
     * The camera drives a shell piece by writing material.opacity and
     * depthWrite directly, which forces it fully opaque and depth-writing
     * whenever its wall is not fading. On an additive quad that meant a
     * 5% reflection became a 100% one that also occluded the acrylic
     * behind it -- every window in the room rendered as a lit screen with
     * the reef hidden behind it. In glaze it keeps its authored 0.05 and
     * is only scaled down as its wall fades.
     */
    mesh.userData['glazeSide'] = side;
    glaze.push(mesh);
    group.add(mesh);
  };
  // Page 14 calls this one optional and caps it at 2-4% of soft motion on
  // the window-adjacent wall, "not full-room moving patterns". So it is a
  // narrow band of wall beside each main panel, and nothing else.
  for (const x of NORTH_PANES) spillAt(1.0, 0.8, x + 1.25, 1.75, -IZ + 0.03, 0, 'n');
  spillAt(1.0, 0.8, -IX + 0.03, 1.75, WEST_PANE - 1.3, Math.PI / 2, 'w');

  /* ------------------------------ lighting ------------------------------ */

  /**
   * Four point lights for eight task lamps.
   *
   * Page 14 asks for eight warm reading pools at .55 against a neutral
   * exterior. Eight shadow-free point lights in a 12 x 9 m room is eight
   * more forward-rendered lights on every single material in it, and page
   * 17 caps the render budget on a representative device. One light over
   * each pair of lamps sits between them, covers both pools with a 2.6 m
   * radius, and is what the pair would throw anyway: the lamps themselves
   * are all eight, each with its own emissive shade and bulb.
   */
  if (lamp > 0.02) {
    for (const [x, z] of [
      [2.3, -4.1],
      [4.5, -4.1],
      [-0.4, 4.3],
      [2.4, 4.3],
    ] as [number, number][]) {
      // 0.55 is page 14's level; the multiplier turns a normalised
      // level into a three.js intensity at this exposure, and the radius
      // is the "reading pool" the page asks for. This is the only warm
      // light in an entirely cool room, and at 2.1 it was not reaching
      // the desk it stood on.
      const pl = new THREE.PointLight(tint(P.warm), 0.55 * 3.4 * lamp, 3.2, 2);
      pl.position.set(x, 1.12, z);
      lights.push(pl);
      group.add(pl);
    }
  }

  /* ------------------------------ exterior ------------------------------ */

  /**
   * Everything outside the shell.
   *
   * It is added to the room group so it is torn down with it, and each
   * cluster names the wall it stands behind so that when the camera goes
   * out through that wall, the reef in front of the lens fades with it --
   * otherwise a faded wall reveals a rock.
   */
  const outside = new THREE.Group();
  group.add(outside);
  /*
   * The sand is 2.8 m under the deck, not 1.15.
   *
   * At a metre down the seabed came up to the sill, so every panel looked
   * out at the ground and the reef read as rubble on a shelf. Dropping it
   * puts the horizon of sand below the sill and leaves open water across
   * the middle of each pane, which is what the panels are for.
   */
  const SEABED = -2.8;

  // The seabed: sand out to the limit of visibility, which the water's
  // own fog closes long before the edge.
  const sand = sandTexture();
  sand.repeat.set(16, 16);
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 76),
    surface({ color: 0xffffff, map: sand, roughness: 1, metalness: 0 })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = SEABED;
  flat.push(bed);
  outside.add(bed);

  // AN03: the caustic sheet over it.
  {
    const map = causticTexture();
    map.repeat.set(9, 9);
    const mat = new THREE.MeshBasicMaterial({
      map,
      color: P.cool,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), mat);
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.y = SEABED + 0.012;
    caustics = { mat, map };
    flat.push(sheet);
    outside.add(sheet);
  }

  /*
   * The plinth the gallery stands on, from the deck down to the sand.
   *
   * The shell's own outer skin is built with the walls, so that a camera
   * outside sees a clad pod with windows in it rather than a crate. This
   * is only what carries it: a stepped concrete footing, dark enough to
   * sit under the steel without competing with it.
   */
  // Its top is 2 cm UNDER the deck, not above it. At +0.05 the footing
  // capped the floor and the whole interior stood on a flat navy slab
  // with no tile on it.
  const FOOT_TOP = -0.02;
  const foot = b(IX * 2 + 0.7, FOOT_TOP - SEABED, IZ * 2 + 0.7, P.shadow, 0, (SEABED + FOOT_TOP) / 2, 0);
  outside.add(foot);
  const footStep = b(IX * 2 + 1.9, 0.5, IZ * 2 + 1.9, shade(hex(P.shadow), 0.05), 0, SEABED + 0.25, 0);
  outside.add(footStep);

  // AN06: the surface, 8 m up. A pale sheet that varies slowly rather than
  // a light that strobes.
  {
    const mat = new THREE.MeshBasicMaterial({
      color: P.cool,
      transparent: true,
      // 0.08, not 0.2. A horizontal plane above the camera fills the
      // whole upper half of every frame however far away it is, so at
      // 0.2 each window looked out at pale grey haze instead of at
      // water. This is the surface being brighter than the water under
      // it, which is all page 14 asks of it.
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    surfaceGlow = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), mat);
    surfaceGlow.rotation.x = -Math.PI / 2;
    surfaceGlow.position.y = 8.6;
    flat.push(surfaceGlow);
    outside.add(surfaceGlow);
  }

  /**
   * P09: eight grouped reef rocks, with the low coral patches and the
   * algae page 08 names, placed where the three main panels look.
   *
   * Merged into one mesh per colour: a reef is a lot of boxes and a reef
   * is also never touched again.
   */
  /**
   * Bucketed by the wall each cluster stands outside.
   *
   * A reef that named one wall was wrong three times out of four: when
   * the lens goes out through the west panel it is the west rocks in the
   * way, not the north ones. Merged per side, so it is still four draw
   * calls a material and each merge fades with its own wall.
   */
  const sideOf = (x: number, z: number): string =>
    Math.abs(x) / IX > Math.abs(z) / IZ ? (x > 0 ? 'e' : 'w') : z > 0 ? 's' : 'n';
  const rockPieces: Record<string, Piece[]> = {};
  const coralPieces: Record<string, Piece[]> = {};
  const algaePieces: Record<string, Piece[]> = {};
  /*
   * Where the panels actually look.
   *
   * The first pass put the reef 8-11 m out, which behind the water's fog
   * was a faint grey smudge: every panel was a rectangle of empty blue.
   * These sit 2-5 m beyond the glass, two groups across the north pair
   * and two off the west panel, with the rest spread round the back so
   * the pod is not standing on bare sand.
   */
  /*
   * Eight groups, in two tiers, and neither of them against the glass.
   *
   * The first pass put a 2 m bank 1.4 m off the west panel, which filled
   * that pane edge to edge and rendered it as a black rectangle: the one
   * window in the viewing lounge looked out at the inside of a rock.
   *
   * So the near tier is low -- it tops out about 1.6 m below the sill,
   * which is what a gallery raised over a reef would actually see when
   * it looks down -- and the tall pinnacles that give a pane something
   * at eye level stand 6-11 m out, where they read as reef rather than
   * as an obstruction. The two tiers together are page 08's eight.
   */
  const ROCKS: [number, number, number][] = [
    // Near, low: the foreground of the north and west panes.
    [2.0, -7.2, 1.0],
    [5.2, -7.6, 1.1],
    [-8.8, -0.6, 1.1],
    // The pinnacles, which is what you actually look at.
    // Tall enough to clear the sills. A rock whose top is 2 m under the
    // window is a rock nobody in the room can see: these rise past
    // deck level, which is what puts something at eye height in a pane.
    [3.2, -11.6, 4.2],
    [7.0, -12.6, 3.6],
    [-12.4, -1.4, 4.2],
    // One off the east side panels, which looked out at bare water.
    [11.6, 1.2, 4.2],
    // And one round the back, so the pod is not standing on clean sand.
    [8.6, 6.6, 1.2],
  ];
  let rs = 1337;
  const rr = (): number => {
    rs = (rs * 9301 + 49297) % 233280;
    return rs / 233280;
  };
  for (const [rx, rz, scaleR] of ROCKS) {
    const n = 4 + Math.floor(rr() * 3);
    for (let i = 0; i < n; i++) {
      const w = (0.5 + rr() * 1.0) * scaleR;
      const h = (0.35 + rr() * 0.8) * scaleR;
      const d = (0.5 + rr() * 1.0) * scaleR;
      // 1.1, not 1.5: at 1.5 a scale-2 group spread 3 m, which from
      // inside is the difference between a rock and a wall of rock.
      const px = rx + (rr() - 0.5) * 1.1 * scaleR;
      const pz = rz + (rr() - 0.5) * 1.1 * scaleR;
      const side = sideOf(rx, rz);
      (rockPieces[side] ??= []).push({ w, h, d, x: px, y: SEABED + h / 2 - 0.1, z: pz, ry: rr() * 1.4 });
      if (rr() < 0.6) {
        (coralPieces[side] ??= []).push({
          w: 0.18 + rr() * 0.2,
          h: 0.1 + rr() * 0.14,
          d: 0.18 + rr() * 0.2,
          x: px + (rr() - 0.5) * w,
          y: SEABED + h - 0.08,
          z: pz + (rr() - 0.5) * d,
          ry: rr(),
        });
      }
      if (rr() < 0.5) {
        (algaePieces[side] ??= []).push({
          w: w * 0.8,
          h: 0.06,
          d: d * 0.8,
          x: px,
          y: SEABED + h - 0.12,
          z: pz,
          ry: rr(),
        });
      }
    }
  }
  /** Everything outside that has to fade with a wall, and which wall. */
  const outsideBySide: [THREE.Object3D, string][] = [];
  for (const [bucket, color] of [
    [rockPieces, mute('#687d83', 0.7, -0.05)],
    [coralPieces, mute('#c68b82', 0.65, -0.08)],
    [algaePieces, mute(hex(P.leaf), 0.8, -0.06)],
  ] as [Record<string, Piece[]>, string][]) {
    for (const [side, pieces] of Object.entries(bucket)) {
      const g = new THREE.Group();
      scatter(g, color, pieces);
      outside.add(g);
      outsideBySide.push([g, side]);
    }
  }

  /**
   * P11/AN05: eight eelgrass clumps, rooted in the sand, 4-7 degrees of
   * tip sway over 4-7 s with every clump on its own phase.
   *
   * One merged mesh per clump rather than per blade: eight objects to
   * rotate instead of sixty, and eight draw calls instead of sixty.
   */
  /*
   * Rooted on the banks, not on the floor of the hollow.
   *
   * The sand is 2.8 m below the deck and a blade is at most 1.35 m, so
   * eelgrass planted on the flat topped out a metre and a half under the
   * sill and was invisible from every seat in the room. These sit on the
   * three near banks and on the rise behind them, which is where it ends
   * up at eye level through the glass. The y is the height above the
   * seabed each clump is planted at.
   */
  const GRASS: [number, number, number][] = [
    [1.7, -6.8, 0.8],
    [4.6, -7.2, 0.9],
    [-8.4, -0.9, 0.9],
    [-7.2, 2.4, 0.0],
    [0.2, -8.6, 0.0],
    [7.4, -4.2, 0.0],
    [-7.0, -3.8, 0.0],
    [6.6, 4.0, 0.0],
  ];
  for (let g = 0; g < GRASS.length; g++) {
    const [gx, gz, gy] = GRASS[g]!;
    const blades: Piece[] = [];
    const dark: Piece[] = [];
    const n = 7 + Math.floor(rr() * 4);
    for (let i = 0; i < n; i++) {
      const h = 0.6 + rr() * 0.75;
      const px = (rr() - 0.5) * 0.8;
      const pz = (rr() - 0.5) * 0.8;
      const piece: Piece = { w: 0.055, h, d: 0.02, x: px, y: h / 2, z: pz, rz: (rr() - 0.5) * 0.3, ry: rr() * 1.6 };
      if (i % 3 === 0) dark.push(piece);
      else blades.push(piece);
    }
    const clump = new THREE.Group();
    scatter(clump, '#508c82', blades);
    scatter(clump, '#3e7777', dark);
    clump.position.set(gx, SEABED + gy - 0.05, gz);
    outside.add(clump);
    outsideBySide.push([clump, sideOf(gx, gz)]);
    grass.push({ mesh: clump, phase: rr() * Math.PI * 2, amp: 0.052 + rr() * 0.035 });
  }

  /**
   * P10/AN01/AN02: twelve small schooling fish and four solitary reef fish.
   *
   * Instanced: two meshes a species, body and tail, so sixteen fish are
   * four draw calls and the per-frame work is sixteen matrix writes.
   */
  /**
   * A fish, as one merged geometry: a tapered body, a head, a dorsal fin
   * and a pectoral, built around the origin and pointing down +X.
   *
   * The first pass was a single box per fish, and through the glass that
   * is exactly what it read as -- a shoal of pale cubes drifting past
   * the panels. Page 08 asks for "natural fin shapes", and a silhouette
   * is most of what makes something at four metres read as an animal.
   */
  const fishBodyGeometry = (size: number): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    const put = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number
    ): void => {
      const g = new THREE.BoxGeometry(w * size, h * size, d * size);
      g.translate(x * size, y * size, z * size);
      parts.push(g.toNonIndexed());
      g.dispose();
    };
    // Deepest at the shoulder, tapering to the wrist of the tail.
    put(0.62, 0.46, 0.26, 0.04, 0, 0);
    put(0.3, 0.32, 0.19, 0.46, -0.02, 0);
    put(0.18, 0.2, 0.12, 0.64, -0.03, 0);
    put(0.34, 0.26, 0.14, -0.4, 0.01, 0);
    // Dorsal, and a pair of pectorals held out from the shoulder.
    put(0.3, 0.16, 0.05, 0.02, 0.28, 0);
    put(0.14, 0.05, 0.16, 0.22, -0.08, 0.17);
    put(0.14, 0.05, 0.16, 0.22, -0.08, -0.17);
    const merged = mergeGeometries(parts, false)!;
    for (const g of parts) g.dispose();
    return merged;
  };

  /** The caudal fin: a tall thin fan behind the wrist, on its own pivot. */
  const fishTailGeometry = (size: number): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    for (const [w, h, x] of [
      [0.1, 0.3, -0.03],
      [0.16, 0.46, -0.14],
      [0.1, 0.56, -0.24],
    ] as [number, number, number][]) {
      const g = new THREE.BoxGeometry(w * size, h * size, 0.04 * size);
      g.translate(x * size, 0, 0);
      parts.push(g.toNonIndexed());
      g.dispose();
    }
    const merged = mergeGeometries(parts, false)!;
    for (const g of parts) g.dispose();
    return merged;
  };

  const fishGroupOf = (
    n: number,
    bodyColor: THREE.ColorRepresentation,
    tailColor: THREE.ColorRepresentation,
    size: number
  ): [THREE.InstancedMesh, THREE.InstancedMesh] => {
    const bodyMesh = new THREE.InstancedMesh(
      fishBodyGeometry(size),
      surface({ color: bodyColor, roughness: 0.62 }),
      n
    );
    const tailMesh = new THREE.InstancedMesh(
      fishTailGeometry(size),
      surface({ color: tailColor, roughness: 0.62 }),
      n
    );
    bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bodyMesh.frustumCulled = false;
    tailMesh.frustumCulled = false;
    flat.push(bodyMesh, tailMesh);
    outside.add(bodyMesh, tailMesh);
    return [bodyMesh, tailMesh];
  };
  // Page 08's #8ED9E5 and #E1B781 are the colours these fish are; this
  // is what 3-5 m of water leaves of them. They are also small: at 0.17
  // the school was a row of fridges going past the window.
  [schoolBody, schoolTail] = fishGroupOf(12, mute('#8ed9e5', 0.6, -0.22), '#314d60', 0.3);
  [lonerBody, lonerTail] = fishGroupOf(4, mute('#e1b781', 0.55, -0.2), '#b98d58', 0.42);
  for (let i = 0; i < 12; i++) {
    // Spacing .25-.5 m, as AN01 asks, so the school reads as a school.
    school.push({
      x: 2.2 + (i % 4) * 0.42,
      y: 0.7 + Math.floor(i / 4) * 0.38,
      z: -6.4 + (i % 3) * 0.34,
      yaw: 0.6,
      speed: 0.2 + rr() * 0.25,
      phase: rr() * Math.PI * 2,
    });
  }
  for (let i = 0; i < 4; i++) {
    loners.push({
      x: [-7.6, 8.0, 3.4, -6.9][i]!,
      y: 0.2 + rr() * 0.8,
      z: [-1.0, 2.2, -6.9, 3.2][i]!,
      yaw: rr() * Math.PI * 2,
      speed: 0.12 + rr() * 0.13,
      phase: rr() * Math.PI * 2,
    });
  }

  /** P12/AN07: one distant green sea turtle, silhouette only. */
  {
    const t = new THREE.Group();
    const shellTop = b(0.9, 0.3, 0.72, '#788d70', 0, 0, 0);
    t.add(shellTop);
    t.add(b(0.78, 0.1, 0.6, '#405a50', 0, -0.17, 0));
    // The scute lines page 08 names, drawn as grooves in the carapace.
    const scutes: Piece[] = [];
    for (let i = -1; i <= 1; i++) scutes.push({ w: 0.86, h: 0.03, d: 0.025, x: 0, y: 0.15, z: i * 0.2 });
    for (let i = -1; i <= 1; i++) scutes.push({ w: 0.025, h: 0.03, d: 0.68, x: i * 0.24, y: 0.15, z: 0 });
    const sg = new THREE.Group();
    scatter(sg, '#405a50', scutes);
    t.add(sg);
    t.add(b(0.22, 0.17, 0.3, '#788d70', 0, -0.03, 0.47));
    const flippers: THREE.Object3D[] = [];
    for (const [fx, fz, sgn] of [[-0.52, 0.2, -1], [0.52, 0.2, 1], [-0.44, -0.3, -1], [0.44, -0.3, 1]] as [number, number, number][]) {
      const pivot = new THREE.Group();
      pivot.position.set(fx, -0.05, fz);
      const fl = b(0.46, 0.055, 0.2, '#6b8065', sgn * 0.22, 0, 0);
      pivot.add(fl);
      t.add(pivot);
      flippers.push(pivot);
    }
    t.visible = false;
    flat.push(t);
    outside.add(t);
    turtle = { mesh: t, flippers, t: 0, wait: 40 };
  }

  /**
   * AN04: the suspended particles. 50, low alpha, 1-5 px/s with the
   * current, recycled when they leave the mask. One Points object.
   */
  {
    const n = 50;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = SEABED + Math.random() * 6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    motes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: P.cool,
        size: 0.05,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      })
    );
    flat.push(motes);
    outside.add(motes);
  }

  /**
   * The exterior fades with the wall it stands behind.
   *
   * When the lens goes out through the north wall, the north wall fades --
   * and a rock that did not fade with it is now the thing in the way. Each
   * cluster names its wall with `glazeSide`, which is the mechanism the
   * conservatory's garden already uses for exactly this.
   */
  for (const [obj, side] of outsideBySide) {
    obj.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.userData['glazeSide'] = side;
      o.material = (o.material as THREE.Material).clone();
      (o.material as THREE.Material).transparent = true;
      glaze.push(o);
    });
  }

  /* ------------------------------ the dust ----------------------------- */

  // Indoors. Page 02 forbids indoor bubbles, so these are the motes in a
  // dry, ventilated room, not anything rising.
  const dust = makeDust(34, { x: IX * 1.8, y: CEIL - 0.9, z: IZ * 1.8 }, P.cool, 0.028, 0.16);
  flat.push(dust);
  group.add(dust);

  /* ------------------------------- seats ------------------------------- */

  const seats = placeSeats(group, colliders, LAYOUT, theme.accent);

  /* ------------------------------ shadows ------------------------------ */

  const noCast = new Set<THREE.Object3D>(flat);
  applyShadows(group, noCast);
  // Nothing outside casts into the room: the only shadow direction page 14
  // allows is the one soft daylight from above, and sixteen fish and a
  // hundred rock boxes in the shadow map buys nothing a player can see.
  outside.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = false;
  });
  bed.receiveShadow = false;

  /* ------------------------------- motion ------------------------------ */

  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpP = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  /** Keeps a fish inside the band of water the panels can see. */
  const swim = (f: Fish, dt: number, t: number, turnRate: number): void => {
    f.x += Math.sin(f.yaw) * f.speed * dt;
    f.z += Math.cos(f.yaw) * f.speed * dt;
    f.y += Math.sin(t * 0.6 + f.phase) * 0.06 * dt;
    // Turn gradually, never snap: AN01 says gradually and AN02 says gently.
    f.yaw += Math.sin(t * 0.21 + f.phase) * turnRate * dt;
    /*
     * Kept in the band of water the panels can see, by steering and never
     * by teleporting: a fish that reappears somewhere else is a fish
     * nobody believes. The keep-out is the shell's own box rather than a
     * radius -- a radius big enough to clear the corners of a 12 x 9 m
     * room pushed every fish 8 m out, where the water's fog ate them.
     */
    const inside = Math.abs(f.x) < IX + 1.1 && Math.abs(f.z) < IZ + 1.1;
    const far = Math.abs(f.x) > IX + 7 || Math.abs(f.z) > IZ + 7;
    if (inside) f.yaw += (Math.atan2(f.x, f.z) - f.yaw > 0 ? 1 : -1) * 1.6 * dt;
    else if (far) f.yaw += (Math.atan2(-f.x, -f.z) - f.yaw > 0 ? 1 : -1) * 1.1 * dt;
    f.y = Math.max(SEABED + 0.35, Math.min(2.4, f.y));
  };

  const writeFish = (
    list: Fish[],
    bodyMesh: THREE.InstancedMesh | null,
    tailMesh: THREE.InstancedMesh | null,
    tailHz: number,
    t: number,
    back: number
  ): void => {
    if (!bodyMesh || !tailMesh) return;
    for (let i = 0; i < list.length; i++) {
      const f = list[i]!;
      tmpE.set(0, f.yaw + Math.PI / 2, 0);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpP.set(f.x, f.y, f.z), tmpQ, one);
      bodyMesh.setMatrixAt(i, tmpM);
      // The tail beats at AN01's 1.5-2.5 Hz, about the fish's own back end.
      const beat = Math.sin(t * Math.PI * 2 * tailHz + f.phase) * 0.5;
      tmpE.set(0, f.yaw + Math.PI / 2 + beat, 0);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(
        tmpP.set(f.x - Math.sin(f.yaw) * back, f.y, f.z - Math.cos(f.yaw) * back),
        tmpQ,
        one
      );
      tailMesh.setMatrixAt(i, tmpM);
    }
    bodyMesh.instanceMatrix.needsUpdate = true;
    tailMesh.instanceMatrix.needsUpdate = true;
  };

  const tick = (t: number, dt: number): void => {
    // Page 12: clamp a large delta. A tab that has been hidden for a minute
    // must not teleport the whole reef on its first frame back.
    const d = Math.min(dt, 0.1);

    // AN01: the school, .2-.45 m/s, turning gradually.
    for (const f of school) swim(f, d, t, 0.55);
    writeFish(school, schoolBody, schoolTail, 2.0, t, 0.17);
    // AN02: the four that patrol, .12-.25 m/s, with pauses.
    for (const f of loners) {
      const pausing = Math.sin(t * 0.17 + f.phase) > 0.78;
      const keep = f.speed;
      if (pausing) f.speed *= 0.12;
      swim(f, d, t, 0.3);
      f.speed = keep;
    }
    writeFish(loners, lonerBody, lonerTail, 1.4, t, 0.24);

    // AN05: eelgrass, 4-7 degrees over 4-7 s, phase-offset per clump.
    for (const g of grass) {
      g.mesh.rotation.z = Math.sin(t * 1.05 + g.phase) * g.amp;
      g.mesh.rotation.x = Math.cos(t * 0.86 + g.phase * 1.3) * g.amp * 0.7;
    }

    // AN03: the caustics drift, and modulate 8-15% in brightness.
    if (caustics) {
      caustics.map.offset.x = (t * 0.012) % 1;
      caustics.map.offset.y = (t * 0.008) % 1;
      caustics.mat.opacity = 0.14 * (1 + Math.sin(t * 0.52) * 0.13);
    }
    for (const s of spills) {
      s.map.offset.x = (t * 0.009) % 1;
      s.map.offset.y = (t * 0.006) % 1;
      s.mat.opacity = 0.1 * (1 + Math.sin(t * 0.47 + 1.1) * 0.03);
    }

    // AN06: the surface, 4-8% over 8-14 s. No strobe, no exposure jump.
    if (surfaceGlow) {
      (surfaceGlow.material as THREE.MeshBasicMaterial).opacity =
        0.08 * (1 + Math.sin((t / 11) * Math.PI * 2) * 0.06);
    }

    // AN04: the particles, drifting with the current and recycled at the
    // edge of the mask rather than respawned where they were.
    if (motes) {
      const a = motes.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i) + d * 0.055;
        const y = a.getY(i) + Math.sin(t * 0.3 + i) * d * 0.02;
        if (x > 15) x = -15;
        a.setX(i, x);
        a.setY(i, y);
      }
      a.needsUpdate = true;
    }

    // AN07: one turtle every four to eight minutes, crossing at .3-.5 m/s
    // and leaving behind the reef mask.
    if (turtle) {
      turtle.wait -= d;
      if (turtle.wait <= 0 && !turtle.mesh.visible) {
        turtle.mesh.visible = true;
        turtle.t = 0;
      }
      if (turtle.mesh.visible) {
        turtle.t += d;
        const travel = turtle.t * 0.4;
        turtle.mesh.position.set(-16 + travel, 1.6, -12.5);
        turtle.mesh.rotation.y = Math.PI / 2 + Math.sin(turtle.t * 0.2) * 0.1;
        // AN07's 1.6 s flipper cycle.
        for (let i = 0; i < turtle.flippers.length; i++) {
          turtle.flippers[i]!.rotation.z =
            Math.sin((turtle.t / 1.6) * Math.PI * 2 + (i % 2) * Math.PI) * 0.35;
        }
        if (travel > 32) {
          turtle.mesh.visible = false;
          turtle.wait = 240 + Math.random() * 240;
        }
      }
    }
  };

  return {
    group,
    colliders,
    seats,
    lampShades,
    lights,
    dust,
    shell,
    glaze,
    // Under the ceiling housings at 2.9 - 0.07 and well clear of the dado
    // capping at 1.0, so the pale upper wall fades with its own wall and
    // the ceiling fades on its own.
    ceilingY: 2.42,
    tick,
  };
}
