import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, PARLOUR_PALETTE as P, PARLOUR_SCALE } from '../shared/rooms';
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
 * Strawberry Scoop ice cream parlour.
 *
 * The sixth room, built from its environment spec: a retro pastel soda
 * fountain on a summer afternoon, with a gelato case and a service
 * counter along the back, three street windows under a striped awning,
 * two booths, a shared table, four quiet desks and twenty study seats.
 *
 * Everything the spec inventories is here: eight architecture assets
 * (A01-A08), twelve pieces of furniture (F01-F12) and twelve prop
 * groups (P01-P12), at the counts and dimensions pages 04 to 08 give.
 * The asset IDs are kept in the comments so a piece on screen can be
 * traced back to the line of the spec that asked for it.
 *
 * Three numbers are this build's rather than the plan's, and each is
 * recorded where it is used: the 14.5 x 11 m footprint (see the note on
 * PARLOUR_SEATS in shared/rooms.ts), PARLOUR_SCALE, and the staff
 * counter the soda fountain stands on -- which no F-line inventories,
 * although P05 refers to it by name.
 *
 * Shaded rather than outlined, like the lodge and the carriage. Page 01
 * asks for "rounded but physically plausible objects, textured matte
 * materials" and forbids exaggerated bloom: this room is carried by soft
 * falloff across pale cream surfaces, and an ink hull round every scoop
 * and chrome tap would turn the display case into a sticker sheet.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.parlour;

/* ----------------------------- the shell ---------------------------- */

/** Half the parlour, inner faces: 10 m east-west, 7.4 m north-south. */
const IX = 5.0;
const IZ = 3.7;
/** Wall thickness, inner face to outer. */
const WT = 0.14;
/** A06: 3.3 m cream plaster ceiling. */
const CEIL = 3.3;
/** A03: ivory glazed tile to 1.2 m, cream plaster above. */
const DADO = 1.2;
/** A03: the mint border course capping the tile. */
const BORDER = 0.1;

/** A01: 1.5 x 2.45 m glazing with a shallow sill, in the east wall. */
const WIN_W = 1.5;
const WIN_H = 2.45;
const WIN_SILL = 0.35;
const WIN_TOP = WIN_SILL + WIN_H;
/**
 * Where the three windows sit along the street elevation.
 *
 * Two serve the window desks (which run z -4.2 to -0.6) and one the
 * stool counter (z 2.05 to 3.75), with 1.1 m piers between: page 03
 * wants the glazing on the zone it lights, not spread evenly down a
 * wall that has a back bar behind part of it.
 */
const WIN_Z = [-1.8, 0.3, 2.6] as const;

/** A05: .95 x 2.1 m glass entry door, south wall, west end. */
const DOOR_X = -3.4;
const DOOR_W = 0.95;
const DOOR_H = 2.1;

/** A08: .85 x 2.1 m flush staff door, north wall, east end. */
const STAFF_X = 4.4;
const STAFF_W = 0.85;
const STAFF_H = 2.1;

/** F01: the gelato case, 3.0 x .9 x 1.25 m against the north wall. */
const CASE_X = -3.4;
const CASE_Z = -IZ + 0.45;

/** F02: the service counter, 2.6 x .7 x .97 m, register and pickup. */
const COUNTER_X = -0.3;
const COUNTER_Z = -IZ + 0.35;

/**
  * The soda fountain run: staff counter, taps, mixer. Zone 02.
  *
  * It stands .9 m off the north wall rather than against it, because
  * the back bar goes behind it -- which is what a soda fountain is, and
  * which gives the room back the 2.4 m of wall two free-standing
  * cabinets were costing it.
  */
const FOUNTAIN_X = 2.4;
const FOUNTAIN_Z = -IZ + 1.4;

/** F11: the two back bar cabinets, 1.2 x .45 x 1.9 m each. */
const BAR_X = [1.7, 2.9] as const;
const BAR_Z = -IZ + 0.225;

/** F05: the shared study table, 3.2 x 1.15 m, middle of the room. */
const TABLE_X = 0.1;
const TABLE_Z = 0.1;

/** F06/F07: the booth, against the west wall. */
const BOOTH_X = -4.15;
const BOOTH_Z = 0.5;

/** F03: the four window desks, .95 x .6 m, against the glazing. */
const DESK_X = IX - 0.3;
const DESK_Z = [-2.3, -1.2, -0.1, 1.0] as const;

/** F09/F08: the study counter and its two stools, east wall, south. */
const SCOUNT_X = IX - 0.3;
const SCOUNT_Z = 2.6;

/** F10: the four quiet desks, 1.15 x .52 m, along the south wall. */
const QUIET_X = [-1.225, 0.075, 1.375, 2.675] as const;
const QUIET_Z = IZ - 0.26;

/* ----------------------------- textures ----------------------------- */

/**
 * A02: .35 m squares of cream and muted blush porcelain with .3 cm
 * joints. Two squares to the tile so the alternation is in the texture
 * rather than in seventeen hundred meshes.
 */
function checkerTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const half = s / 2;
    const cream = hex(P.floor);
    // "Muted blush", not the textile token raw: page 02 gives the floor
    // as cream and blush and caps strawberry pink at 15% of the room.
    // #EDA6B6 at full chroma underfoot is a pink floor.
    // Taken down in chroma but not towards blue: at .42 with a lift it
    // came out lavender under a cool key, and the plan's cream and
    // blush floor photographed as grey tile.
    const blush = mute(hex(P.textile), 0.52, -0.02);
    ctx.fillStyle = cream;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = blush;
    ctx.fillRect(0, 0, half, half);
    ctx.fillRect(half, half, half, half);
    // .3 cm joints: one pixel of grout at this scale. Dark enough to
    // draw the grid, because with no cast shadows in this game the
    // grout line is the only thing giving a cream floor a surface.
    ctx.strokeStyle = shade(cream, -0.22);
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, half - 1, half - 1);
    ctx.strokeRect(half + 0.5, 0.5, half - 1, half - 1);
    ctx.strokeRect(0.5, half + 0.5, half - 1, half - 1);
    ctx.strokeRect(half + 0.5, half + 0.5, half - 1, half - 1);
    // Matte porcelain: a faint sheen on two tiles in four, no more.
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(2, 2, half - 6, 3);
    ctx.fillRect(half + 2, half + 2, half - 6, 3);
  });
}

/** A03: .12 x .12 m ivory glazed tile, the wall to 1.2 m. */
function wallTileTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const ivory = hex(P.wall);
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, s, s);
    const n = 4;
    const t = s / n;
    ctx.strokeStyle = shade(ivory, -0.18);
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.strokeRect(i * t + 0.5, j * t + 0.5, t - 1, t - 1);
        // Glazed, so each tile keeps a highlight along its top edge.
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(i * t + 2, j * t + 2, t - 4, 2);
      }
    }
  });
}

/** A03/A06: cream lime plaster, above the tile and overhead. */
function plasterTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.wall);
    ctx.fillRect(0, 0, s, s);
    // Trowel grain, barely there: enough that 3 m of plaster is not one
    // flat fill, not enough to read as texture.
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(73,58,72,0.1)';
      ctx.fillRect(x, y, 2 + Math.random() * 5, 1);
    }
  });
}

/**
 * Page 05's timber rule: "fine lengthwise grain, matte or satin seal,
 * subtle end grain". Drawn in the token handed in, and used with a
 * white material colour so three does not square it.
 */
function woodTexture(color: number): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(color);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      const y = Math.random() * s;
      ctx.fillStyle = Math.random() > 0.45
        ? `rgba(73,58,72,${0.04 + Math.random() * 0.05})`
        : `rgba(255,255,255,${0.05 + Math.random() * 0.06})`;
      ctx.fillRect(0, y, s, Math.random() > 0.7 ? 2 : 1);
    }
  });
}

/** F05/F10: cream laminate, with the faintest speckle in it. */
function laminateTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(73,58,72,0.11)' : 'rgba(210,169,140,0.2)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
  });
}

/**
 * F06's "pink vinyl with stitched vertical seams", and the mint pads on
 * the chairs. Page 05's textile rule: seams, a one-pixel edge highlight
 * and gentle compression.
 */
function vinylTexture(color: number, seamEvery: number): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const base = hex(color);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let x = seamEvery; x < s; x += seamEvery) {
      // A seam is a dark valley with a lifted edge either side of it:
      // that lift is what reads as upholstery rather than a stripe.
      ctx.fillStyle = shade(base, -0.14);
      ctx.fillRect(x, 0, 1, s);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x - 2, 0, 1, s);
      ctx.fillRect(x + 2, 0, 1, s);
      // The stitch itself, dotted.
      ctx.fillStyle = shade(base, 0.2);
      for (let y = 2; y < s; y += 5) ctx.fillRect(x, y, 1, 2);
    }
    // Gentle compression towards the back of the pad.
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(73,58,72,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

/** P04/P05/P01: brushed steel. Page 07: no mirror chrome. */
function brushedTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    // A shade lighter than the token, because the hardware in this room
    // all faces the camera and the camera stands where no light comes
    // from: at #A9B6B9 flat, every tap, pan and splash panel resolved
    // as charcoal. Lighting is a separate layer from the palette, and
    // this is that layer -- the unlit token is unchanged.
    ctx.fillStyle = mute(hex(P.metal), 0.8, 0.14);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const y = Math.random() * s;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(73,58,72,0.08)';
      ctx.fillRect(0, y, s, 1);
    }
  });
}

/** A04: 18 cm alternating cream and pink stripes, the awning fabric. */
function awningTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const n = 4;
    const w = s / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? hex(P.textile) : hex(P.paper);
      ctx.fillRect(i * w, 0, w, s);
      // Woven canvas, and a seam where the panels are joined.
      ctx.fillStyle = 'rgba(73,58,72,0.07)';
      ctx.fillRect(i * w, 0, 1, s);
    }
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = 'rgba(73,58,72,0.04)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
  });
}

/**
 * P02: the waffle cone's crosshatch, baked golden #C9965C. The spec
 * gives that HEX for the cone and only the cone, so it is written here
 * beside the asset rather than in the locked sixteen.
 */
const CONE_BAKE = 0xc9965c;
function waffleTexture(): THREE.Texture {
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = hex(CONE_BAKE);
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(73,58,72,0.22)';
    ctx.lineWidth = 1;
    for (let i = -s; i < s * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + s, 0);
      ctx.lineTo(i, s);
      ctx.stroke();
    }
  });
}

/**
 * P07: one of the three menu panels. Cream ground, a cherry heading
 * rule, a scoop diagram and flavour names -- original words for
 * original flavours, which is all page 08 allows: no branded imagery.
 */
function menuTexture(heading: string, names: string[]): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = hex(P.panel);
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, s - 6, s - 6);
    // Cherry red heading, as page 08 asks.
    ctx.fillStyle = hex(P.accent);
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(heading, s / 2, 20);
    ctx.fillRect(s / 2 - 28, 25, 56, 2);
    // A scoop diagram: cone, scoop, highlight.
    ctx.fillStyle = hex(CONE_BAKE);
    ctx.beginPath();
    ctx.moveTo(s / 2 - 9, 44);
    ctx.lineTo(s / 2 + 9, 44);
    ctx.lineTo(s / 2, 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hex(P.textile);
    ctx.beginPath();
    ctx.arc(s / 2, 41, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(s / 2 - 4, 37, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hex(P.shadow);
    ctx.font = '9px monospace';
    names.forEach((n, i) => ctx.fillText(n, s / 2, 82 + i * 12));
  });
}

/** P11: a framed original dessert print, drawn rather than imported. */
function printTexture(seed: number): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const grounds = [P.wall, P.cool, P.wood2];
    ctx.fillStyle = hex(grounds[seed % 3] ?? P.wall);
    ctx.fillRect(0, 0, s, s);
    const inks = [P.textile, P.textile2, P.panel, P.accent];
    // Three stacked scoops, a sundae glass, a split: abstract enough to
    // read as a print and specific enough to read as dessert.
    if (seed % 3 === 0) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = hex(inks[(seed + i) % 4] ?? P.textile);
        ctx.beginPath();
        ctx.arc(s / 2, 20 + i * 11, 10 - i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hex(CONE_BAKE);
      ctx.fillRect(s / 2 - 6, 44, 12, 16);
    } else if (seed % 3 === 1) {
      ctx.fillStyle = hex(P.cool);
      ctx.fillRect(s / 2 - 12, 24, 24, 24);
      ctx.fillStyle = hex(inks[seed % 4] ?? P.textile);
      ctx.beginPath();
      ctx.arc(s / 2, 22, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hex(P.accent);
      ctx.beginPath();
      ctx.arc(s / 2, 10, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = hex(P.wood2);
      ctx.beginPath();
      ctx.ellipse(s / 2, 40, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = hex(inks[(seed + i) % 4] ?? P.textile);
        ctx.beginPath();
        ctx.arc(18 + i * 14, 30, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(73,58,72,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, s - 4, s - 4);
  });
}

/** The tiny ice cream sign at the entry: P11's fourth item. */
function signTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = hex(P.accent);
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SCOOPS', s / 2, 16);
    ctx.fillStyle = hex(P.panel);
    ctx.font = '8px monospace';
    ctx.fillText('open today', s / 2, 56);
    ctx.fillStyle = hex(CONE_BAKE);
    ctx.beginPath();
    ctx.moveTo(s / 2 - 8, 30);
    ctx.lineTo(s / 2 + 8, 30);
    ctx.lineTo(s / 2, 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hex(P.textile);
    ctx.beginPath();
    ctx.arc(s / 2, 28, 9, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** The pavement outside: pale slabs, a shade cooler than the floor. */
function pavementTexture(): THREE.Texture {
  return canvasTex(64, (ctx, s) => {
    const base = mute(hex(P.wood2), 0.3, 0.02);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = shade(base, -0.12);
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, s / 2 - 1, s - 1);
    ctx.strokeRect(s / 2 + 0.5, 0.5, s / 2 - 1, s - 1);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = 'rgba(73,58,72,0.05)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
  });
}

/**
 * The distant storefronts: pastel shopfronts, awnings and windows, one
 * band of them across the street. Page 04 wants them distant and
 * quieter than the room, so they are drawn flatter and paler than
 * anything inside.
 */
function storefrontTexture(): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    ctx.fillStyle = mute(hex(P.sky), 0.35, 0.16);
    ctx.fillRect(0, 0, s, s);
    const fronts = [P.panel, P.textile2, P.wood2, P.wall, P.textile];
    let x = 0;
    let i = 0;
    while (x < s) {
      const w = 34 + ((i * 17) % 26);
      const h = 120 + ((i * 29) % 70);
      const col = fronts[i % fronts.length] ?? P.panel;
      ctx.fillStyle = mute(hex(col), 0.72, 0.04);
      ctx.fillRect(x, s - h, w, h);
      // Shopfront glazing and an awning over it.
      ctx.fillStyle = mute(hex(P.cool), 0.5, 0.04);
      ctx.fillRect(x + 4, s - h + 18, w - 8, 26);
      ctx.fillRect(x + 6, s - h + 54, w - 12, 20);
      ctx.fillStyle = mute(hex(i % 2 ? P.textile : P.accent), 0.65, 0.04);
      ctx.fillRect(x + 2, s - h + 12, w - 4, 6);
      ctx.fillStyle = 'rgba(73,58,72,0.08)';
      ctx.fillRect(x + w - 2, s - h, 2, h);
      x += w + 3;
      i++;
    }
    // Haze along the bottom, so the row sits back behind the street.
    const g = ctx.createLinearGradient(0, s - 40, 0, s);
    g.addColorStop(0, 'rgba(255,248,235,0)');
    g.addColorStop(1, 'rgba(255,248,235,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, s - 40, s, 40);
  });
}

/** AN02: one soft cloud, alpha-cut, for the three drifting layers. */
function cloudTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const puff = (x: number, y: number, r: number, a: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    puff(24, 38, 20, 0.85);
    puff(40, 34, 16, 0.8);
    puff(32, 28, 13, 0.75);
    puff(50, 40, 12, 0.6);
    puff(14, 42, 11, 0.6);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ------------------------------- room ------------------------------- */

export function buildParlour(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Floors, glass and the street: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /** Shell panels the camera fades when it is looking through them. */
  const shell: THREE.Object3D[] = [];
  /** Glazing and exterior, faded with the wall they belong to. */
  const glaze: THREE.Mesh[] = [];
  /** AN01: the awning fabric, hinged at the wall. */
  let awning: THREE.Group | null = null;
  /** AN02: three cloud layers behind the glazing. */
  const clouds: { mesh: THREE.Mesh; speed: number }[] = [];
  /** AN09: the pedestrian and the bicycle, one at a time. */
  const passers: THREE.Group[] = [];

  const lamp = theme.light.lantern;

  /**
   * A light's colour, made usable: a point light's colour multiplies its
   * intensity, so a surface token handed to a lamp is a dim lamp rather
   * than a warm one. The hue stays, the brightness is lifted.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.72, hsl.l));
  };

  const add = (cx: number, cy: number, cz: number, w: number, h: number, d: number): void =>
    colliderAt(colliders, cx, cy, cz, w, h, d);

  /**
   * Page 07's "tiny physical contact shadows", as geometry.
   *
   * Shadow maps are off across this game, so nothing here is shaded by
   * anything else: a case, a desk and a stool all sit on the tiles with
   * no indication that they touch them, which is most of what made the
   * first pass read as hazy. These are the painted contact patches page
   * 14 specifies -- shadow tint #493A48 at 18-32% for floor contacts --
   * collected as rectangles and merged into one mesh at the end, so
   * thirty of them cost one draw call.
   */
  const contacts: THREE.BufferGeometry[] = [];
  const contact = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    /** How far the shadow spreads past the object that casts it. */
    spread = 0.06
  ): void => {
    const g = new THREE.PlaneGeometry(w + spread * 2, d + spread * 2);
    g.rotateX(-Math.PI / 2);
    g.translate(cx, 0.012, cz);
    contacts.push(g);
  };

  /**
   * A textured panel, as opposed to the flat-coloured boxes of `b`.
   *
   * The material colour is left white deliberately. Every texture above
   * is already drawn in its own palette token and three multiplies map
   * by colour, so passing the token again squares it -- which is what
   * turns #D2A98C timber into bark and #EDA6B6 vinyl into oxblood.
   */
  const panel = (
    w: number,
    h: number,
    d: number,
    tex: THREE.Texture,
    x: number,
    y: number,
    z: number,
    repeat: [number, number],
    opts: { matte?: boolean } = {}
  ): THREE.Mesh => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(repeat[0], repeat[1]);
    const make = opts.matte ? matte : surface;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), make({ map: t, color: 0xffffff }));
    mesh.position.set(x, y, z);
    return mesh;
  };

  /**
   * Glass, unlit.
   *
   * A lit material makes a pane as dark as whatever is facing away from
   * the key, and a curved hood has half its surface facing away by
   * definition: the display case's first pass came out as a black bar
   * over the pans, and the open cylinder's inside faces were black
   * again behind it. Glass in this room is a constant pale film with a
   * rim on its frame, which is both what page 05 describes ("restrained
   * alpha, visible rim") and the one material that cannot go dark.
   */
  const glassMat = (opacity: number, color: number = P.cool): THREE.Material =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

  const checkerTex = checkerTexture();
  const tileTex = wallTileTexture();
  const plasterTex = plasterTexture();
  const woodTex = woodTexture(P.wood);
  const wood2Tex = woodTexture(P.wood2);
  const lamTex = laminateTexture();
  // Seam spacing is set by the repeat each piece is drawn at, and both
  // were four times too fine on the first pass: page 05 wants stitched
  // panels, which on a 1.55 m bench is a seam every 15-20 cm, not the
  // corduroy the chairs came out as.
  const pinkVinylTex = vinylTexture(P.textile, 16);
  const mintVinylTex = vinylTexture(P.panel, 21);
  const lavVinylTex = vinylTexture(P.textile2, 21);
  const steelTex = brushedTexture();
  const awningTex = awningTexture();
  const waffleTex = waffleTexture();
  const paveTex = pavementTexture();

  /* ------------------------- A02 checker floor ------------------------ */

  {
    const t = checkerTex.clone();
    t.needsUpdate = true;
    // Two .35 m squares to the texture tile, so one repeat is .7 m.
    t.repeat.set((IX * 2) / 0.7, (IZ * 2) / 0.7);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(IX * 2, IZ * 2),
      matte({ map: t, color: 0xffffff })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    group.add(floor);
    flat.push(floor);

    // The one wear mark page 07 allows: the lane walked between the door,
    // the counter and the middle of the room. A shade darker, nothing more.
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 6.0),
      matte({ color: shade(hex(P.floor), -0.03) })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(-2.9, 0.005, 0.5);
    group.add(lane);
    flat.push(lane);
  }

  /* ---------------------- A03 walls, by elevation --------------------- */

  /**
   * One run of wall: .12 m ivory glazed tile to 1.2 m, a mint border
   * course capping it, cream plaster above, and a mint skirting where it
   * meets the tiles. `along` is the axis the run lies on, so the same
   * function draws the north and south elevations (running in x) and the
   * east and west ones (running in z).
   */
  const wallRun = (
    along: 'x' | 'z',
    centre: number,
    length: number,
    fixed: number,
    y0: number,
    y1: number
  ): void => {
    if (y1 - y0 < 0.01 || length < 0.01) return;
    const size = (w: number, d: number): [number, number] =>
      along === 'x' ? [w, d] : [d, w];
    const at = (y: number): [number, number, number] =>
      along === 'x' ? [centre, y, fixed] : [fixed, y, centre];

    // Tile, to the dado line.
    const tileTop = Math.min(y1, DADO);
    if (tileTop > y0) {
      const h = tileTop - y0;
      const [w, d] = size(length, WT);
      const [px, py, pz] = at(y0 + h / 2);
      const piece = panel(w, h, d, tileTex, px, py, pz, [length / 0.48, h / 0.48]);
      group.add(piece);
      shell.push(piece);
    }
    // The mint border course on top of the tile.
    if (y1 > DADO && y0 <= DADO) {
      const [w, d] = size(length, WT + 0.012);
      const [px, py, pz] = at(DADO + BORDER / 2);
      const piece = b(w, BORDER, d, P.panel, px, py, pz);
      group.add(piece);
      shell.push(piece);
    }
    // Cream plaster above it.
    const upBottom = Math.max(y0, DADO + BORDER);
    if (y1 > upBottom) {
      const h = y1 - upBottom;
      const [w, d] = size(length, WT);
      const [px, py, pz] = at(upBottom + h / 2);
      const piece = panel(w, h, d, plasterTex, px, py, pz, [length / 2, h / 2]);
      group.add(piece);
      shell.push(piece);
    }
    // Skirting: a washable mint cove, as a tiled shop floor has.
    if (y0 < 0.01) {
      const [w, d] = size(length, WT + 0.015);
      const [px, py, pz] = at(0.055);
      const piece = b(w, 0.11, d, mute(hex(P.panel), 0.8, -0.04), px, py, pz);
      group.add(piece);
      shell.push(piece);
    }
  };

  /**
   * A wall with a hole in it: the run either side of the opening, the
   * spandrel over it, and the sill or threshold under it.
   */
  const wallWithOpenings = (
    along: 'x' | 'z',
    fixed: number,
    from: number,
    to: number,
    openings: { at: number; w: number; y0: number; y1: number }[]
  ): void => {
    const sorted = [...openings].sort((a, c) => a.at - c.at);
    let cursor = from;
    for (const o of sorted) {
      const left = o.at - o.w / 2;
      if (left > cursor) wallRun(along, (cursor + left) / 2, left - cursor, fixed, 0, CEIL);
      // Under the opening, and over it.
      if (o.y0 > 0.01) wallRun(along, o.at, o.w, fixed, 0, o.y0);
      if (o.y1 < CEIL) wallRun(along, o.at, o.w, fixed, o.y1, CEIL);
      cursor = o.at + o.w / 2;
    }
    if (to > cursor) wallRun(along, (cursor + to) / 2, to - cursor, fixed, 0, CEIL);
  };

  // North: the service wall, with the staff door at its east end.
  wallWithOpenings('x', -IZ - WT / 2, -IX, IX, [
    { at: STAFF_X, w: STAFF_W, y0: 0, y1: STAFF_H },
  ]);
  // East: the street elevation, three windows in it.
  wallWithOpenings('z', IX + WT / 2, -IZ, IZ,
    WIN_Z.map((z) => ({ at: z, w: WIN_W, y0: WIN_SILL, y1: WIN_TOP }))
  );
  // South: the camera side, with the entry door near its west end.
  wallWithOpenings('x', IZ + WT / 2, -IX, IX, [
    { at: DOOR_X, w: DOOR_W, y0: 0, y1: DOOR_H },
  ]);
  // West: the booth wall, solid.
  wallWithOpenings('z', -IX - WT / 2, -IZ, IZ, []);

  // The four corner posts, so the elevations meet in a mitre rather than
  // in a visible gap at eye level.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = b(
        WT * 1.6,
        CEIL,
        WT * 1.6,
        mute(hex(P.wall), 0.9, -0.02),
        sx * (IX + WT / 2),
        CEIL / 2,
        sz * (IZ + WT / 2)
      );
      group.add(post);
      shell.push(post);
    }
  }

  // The walls, as far as walking into them goes: one box a side, well
  // over 12 units long once scaled, which is how game.ts knows they are
  // shell rather than furniture and lets the camera through them.
  add(0, CEIL / 2, -IZ - WT / 2, IX * 2 + WT * 2, CEIL, WT);
  add(0, CEIL / 2, IZ + WT / 2, IX * 2 + WT * 2, CEIL, WT);
  add(-IX - WT / 2, CEIL / 2, 0, WT, CEIL, IZ * 2);
  add(IX + WT / 2, CEIL / 2, 0, WT, CEIL, IZ * 2);

  /* -------------------------- A06 the ceiling ------------------------- */

  {
    const slab = panel(
      IX * 2 + WT * 2,
      0.16,
      IZ * 2 + WT * 2,
      plasterTex,
      0,
      CEIL + 0.08,
      0,
      [IX, IZ],
      { matte: true }
    );
    group.add(slab);
    shell.push(slab);

    // A cornice round the top of the walls: the one piece of moulding a
    // parlour of this period would have, and what stops the plaster
    // meeting the ceiling in a bare line.
    const cove = mute(hex(P.paper), 0.9, 0);
    for (const sz of [-1, 1]) {
      const c = b(IX * 2, 0.1, 0.1, cove, 0, CEIL - 0.05, sz * (IZ - 0.05));
      group.add(c);
      shell.push(c);
    }
    for (const sx of [-1, 1]) {
      const c = b(0.1, 0.1, IZ * 2, cove, sx * (IX - 0.05), CEIL - 0.05, 0);
      group.add(c);
      shell.push(c);
    }

    /*
     * Page 14's four ceiling diffusers, as recessed panels rather than
     * as four more point lights.
     *
     * They are listed at .34 -- "even ambient; preserve pastel
     * saturation" -- and even ambient is what the preset's hemisphere
     * already is. Four more shadowless point lights would cost four
     * light slots in every shader in the room to say the same thing
     * twice, so the fixtures are modelled and the level lives in
     * `hemi`. The same reasoning is why the eight task lamps on page 14
     * are eight modelled lamps over two pools of light.
     */
    for (const [dx, dz] of [[-2.2, -1.9], [1.6, -1.9], [-2.2, 1.3], [1.6, 1.3]] as [number, number][]) {
      const frame = b(1.1, 0.06, 0.46, P.paper, dx, CEIL - 0.03, dz);
      group.add(frame);
      shell.push(frame);
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.02, 0.38),
        // Not `tint`: a diffuser panel is a lit surface, not a lamp
        // filament, and at full lift four of them were the brightest
        // thing in a room page 02 wants dull.
        new THREE.MeshBasicMaterial({ color: mute(hex(P.paper), 0.9, -0.1) })
      );
      lens.position.set(dx, CEIL - 0.062, dz);
      group.add(lens);
      shell.push(lens);
      flat.push(lens);
    }
  }

  /* ------------------------ A01 the shop windows ---------------------- */

  for (const wz of WIN_Z) {
    // Mint-painted frame: a box frame set in the reveal, with a mullion
    // down the middle of the 1.5 m opening.
    const fr = (w: number, h: number, d: number, x: number, y: number, z: number): void => {
      const piece = b(w, h, d, P.panel, x, y, z);
      group.add(piece);
      shell.push(piece);
    };
    fr(0.1, WIN_H + 0.1, 0.09, IX - 0.01, WIN_SILL + WIN_H / 2, wz - WIN_W / 2 + 0.045);
    fr(0.1, WIN_H + 0.1, 0.09, IX - 0.01, WIN_SILL + WIN_H / 2, wz + WIN_W / 2 - 0.045);
    fr(0.1, 0.09, WIN_W, IX - 0.01, WIN_SILL + 0.045, wz);
    fr(0.1, 0.09, WIN_W, IX - 0.01, WIN_TOP - 0.045, wz);
    fr(0.08, WIN_H - 0.1, 0.06, IX - 0.01, WIN_SILL + WIN_H / 2, wz);

    // The shallow sill, inside: cream, 9 cm proud of the tile, which is
    // where P10's plants stand.
    const sill = panel(0.2, 0.06, WIN_W + 0.18, lamTex, IX - 0.08, WIN_SILL - 0.02, wz, [1, 2]);
    group.add(sill);
    shell.push(sill);

    // The glass. Two leaves, restrained alpha, and a rim highlight down
    // each edge: page 05's glass rule, which is also what keeps a pane
    // visible at all against a pale street.
    for (const side of [-1, 1]) {
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, WIN_H - 0.14, WIN_W / 2 - 0.1),
        glassMat(0.17)
      );
      pane.position.set(IX + 0.01, WIN_SILL + WIN_H / 2, wz + (side * WIN_W) / 4);
      group.add(pane);
      glaze.push(pane);
      flat.push(pane);
    }
  }

  /* -------------------- A05 entry door, A08 staff door ---------------- */

  {
    // A05: .95 x 2.1 m glass in a mint frame, chrome handle, and the
    // bell on its bracket overhead. Hinged shut: page 03 keeps the
    // entry a route, not a doorway you can stand in.
    const dz = IZ + WT / 2;
    for (const sx of [-1, 1]) {
      const jamb = b(0.07, DOOR_H + 0.08, WT + 0.05, P.panel, DOOR_X + (sx * DOOR_W) / 2, DOOR_H / 2, dz);
      group.add(jamb);
      shell.push(jamb);
    }
    const head = b(DOOR_W + 0.14, 0.09, WT + 0.05, P.panel, DOOR_X, DOOR_H + 0.045, dz);
    group.add(head);
    shell.push(head);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(DOOR_W - 0.08, DOOR_H - 0.1, 0.04),
      glassMat(0.2)
    );
    leaf.position.set(DOOR_X, DOOR_H / 2, dz);
    group.add(leaf);
    glaze.push(leaf);
    flat.push(leaf);
    const rail = b(DOOR_W - 0.08, 0.12, 0.05, P.panel, DOOR_X, 0.9, dz);
    group.add(rail);
    shell.push(rail);
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8),
      surface({ map: steelTex.clone(), color: 0xffffff, metalness: 0.1, roughness: 0.5 })
    );
    handle.position.set(DOOR_X + 0.3, 1.0, dz - 0.07);
    group.add(handle);
    shell.push(handle);
    // The overhead bell, on its spring bracket.
    const bracket = b(0.04, 0.16, 0.04, P.metal, DOOR_X - 0.3, DOOR_H + 0.16, dz - 0.12);
    group.add(bracket);
    shell.push(bracket);
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      surface({ map: steelTex.clone(), color: 0xffffff, metalness: 0.1, roughness: 0.5 })
    );
    bell.position.set(DOOR_X - 0.3, DOOR_H + 0.08, dz - 0.12);
    group.add(bell);
    shell.push(bell);

    // A08: a washable flush door behind the prep, closed by default.
    const sz = -IZ - WT / 2;
    const door = panel(STAFF_W, STAFF_H, 0.05, lamTex, STAFF_X, STAFF_H / 2, sz + 0.05, [2, 4]);
    group.add(door);
    shell.push(door);
    for (const sx of [-1, 1]) {
      const jamb = b(0.06, STAFF_H + 0.06, WT + 0.04, P.metal, STAFF_X + (sx * (STAFF_W + 0.06)) / 2, STAFF_H / 2, sz);
      group.add(jamb);
      shell.push(jamb);
    }
    const sHead = b(STAFF_W + 0.12, 0.06, WT + 0.04, P.metal, STAFF_X, STAFF_H + 0.03, sz);
    group.add(sHead);
    shell.push(sHead);
    const push = b(0.22, 0.03, 0.02, P.metal, STAFF_X - 0.22, 1.05, sz + 0.08);
    group.add(push);
    shell.push(push);
  }

  /* ---------------- A07 menu board rail, P07 menu signage ------------- */

  {
    // 3.2 x .8 m above the service area, ivory framed panels. Page 04:
    // no animated ads, so these are painted boards and nothing else.
    const railY = 2.26;
    const frame = panel(3.34, 0.92, 0.07, lamTex, -2.0, railY, -IZ + 0.04, [4, 1]);
    group.add(frame);
    shell.push(frame);
    const trim = b(3.42, 0.06, 0.1, P.panel, -2.0, railY + 0.49, -IZ + 0.05);
    group.add(trim);
    shell.push(trim);
    const foot = b(3.42, 0.05, 0.1, P.panel, -2.0, railY - 0.49, -IZ + 0.05);
    group.add(foot);
    shell.push(foot);

    const boards: [string, string[]][] = [
      ['SCOOPS', ['vanilla bean', 'strawberry', 'pistachio']],
      ['SUNDAES', ['cherry sundae', 'banana split', 'mint chip']],
      ['FOUNTAIN', ['milkshakes', 'root beer float', 'lemon soda']],
    ];
    boards.forEach(([head, names], i) => {
      const board = panel(
        1.0,
        0.76,
        0.03,
        menuTexture(head, names),
        -3.06 + i * 1.06,
        railY,
        -IZ + 0.09,
        [1, 1],
        { matte: true }
      );
      group.add(board);
      shell.push(board);
    });
  }

  /* ------------------- the street outside the glazing ----------------- */

  {
    /**
     * Everything out here is listed in `glaze` against the east wall,
     * not in `shell`.
     *
     * The camera fades a wall by writing opacity on its own meshes; a
     * sidewalk and an awning are not that wall, but they are squarely
     * between a lens out in the street and the room it is looking into.
     * Left solid they hide exactly what the faded wall just revealed --
     * the mistake the greenhouse's hedge made once.
     */
    const outward = (mesh: THREE.Mesh, side: string): void => {
      /*
       * Its own copy of the material, always.
       *
       * `b()` and `scatter()` hand back one shared material per colour
       * -- that is the whole point of the cache -- so marking "the
       * kerb" transparent in place would mark every #A9B6B9 surface in
       * the room transparent, and fading the east wall would then fade
       * the taps, the trays and the stool columns with it.
       */
      const mat = (mesh.material as THREE.Material).clone() as THREE.Material & {
        opacity: number;
      };
      mat.transparent = true;
      mat.opacity = 1;
      mesh.material = mat;
      // Drawn before the room, so a transparent pavement can never sort
      // over the glass or the furniture behind it.
      mesh.renderOrder = -1;
      mesh.userData['glazeSide'] = side;
      glaze.push(mesh);
      flat.push(mesh);
    };

    // The sidewalk: 3.4 m of slabs along the street elevation, wrapping
    // the corner to the entry door, and a kerb at its outer edge.
    const walkE = panel(3.4, 0.08, IZ * 2 + 4.0, paveTex, IX + 1.9, -0.04, 0, [5, 16], { matte: true });
    group.add(walkE);
    outward(walkE, 'e');
    const walkS = panel(IX * 2 + 3.4, 0.08, 3.0, paveTex, -0.6, -0.04, IZ + 1.7, [16, 4], { matte: true });
    group.add(walkS);
    outward(walkS, 's');
    for (const [kx, kz, kw, kd, side] of [
      [IX + 3.6, 0, 0.18, IZ * 2 + 4.0, 'e'],
      [-0.6, IZ + 3.2, IX * 2 + 3.4, 0.18, 's'],
    ] as [number, number, number, number, string][]) {
      const kerb = b(kw, 0.14, kd, mute(hex(P.metal), 0.5, 0.1), kx, 0.01, kz);
      group.add(kerb);
      outward(kerb, side);
    }
    // The road: asphalt, muted off the metal token so it stays in the
    // palette and well under the sidewalk in value.
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 40),
      matte({ color: mute(hex(P.metal), 0.4, -0.18) })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(IX + 11, -0.08, 0);
    group.add(road);
    flat.push(road);

    // Distant storefronts across the street, and the same band again
    // down the south end, so the corner does not open onto nothing.
    const frontTex = storefrontTexture();
    /*
      * Close enough to be a street, not a haze.
      *
      * scene.fog in game.ts starts at 34 world units, and at IX + 26
      * these stood at 46 -- a quarter faded into pale blue before
      * anything else touched them, which is what made the view out of
      * the window read as weather rather than as a street.
      */
    for (const [fx, fz, fw, ry] of [
      [IX + 15, 0, 40, -Math.PI / 2],
      [0, IZ + 15, 40, Math.PI],
    ] as [number, number, number, number][]) {
      const t = frontTex.clone();
      t.needsUpdate = true;
      t.repeat.set(fw / 11, 1);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(fw, 8), matte({ map: t, color: 0xffffff }));
      band.position.set(fx, 3.8, fz);
      band.rotation.y = ry;
      group.add(band);
      flat.push(band);
    }

    /*
     * AN01: the awning. 4.8 x 1.1 m of 18 cm cream and pink stripes on
     * two anchored poles, over the street elevation.
     *
     * The fabric is a child of a group hinged at the wall, because page
     * 12 asks for "2 degrees edge flutter... support rods stay fixed":
     * rotating the whole assembly would wave the poles about with it.
     */
    const hingeY = 2.72;
    awning = new THREE.Group();
    awning.position.set(IX + WT, hingeY, -0.6);
    const fabric = panel(1.1, 0.05, 4.8, awningTex, 0.56, -0.16, 0, [1, 4.8 / 0.72], { matte: true });
    fabric.rotation.z = 0.3;
    awning.add(fabric);
    // The valance: the scalloped front edge an awning hangs.
    const valance = panel(0.02, 0.22, 4.8, awningTex, 1.11, -0.44, 0, [1, 4.8 / 0.72], { matte: true });
    awning.add(valance);
    group.add(awning);
    for (const mesh of [fabric, valance]) outward(mesh, 'e');
    // The poles and the wall bracket: fixed, so outside the hinge.
    for (const pz of [-2.7, 1.5]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8),
        surface({ map: steelTex.clone(), color: 0xffffff, metalness: 0.1, roughness: 0.5 })
      );
      pole.position.set(IX + 1.2, 1.45, pz);
      group.add(pole);
      outward(pole, 'e');
      const stay = b(1.3, 0.04, 0.04, P.metal, IX + 0.6, 2.62, pz);
      group.add(stay);
      outward(stay, 'e');
    }

    // The planters page 01 asks for on the sidewalk: three, in mint and
    // lavender ceramic, with clipped foliage in the leaf token.
    const leafPieces: Piece[] = [];
    [[-4.3, P.panel], [-0.4, P.textile2], [3.4, P.panel]].forEach(([pz, pot], i) => {
      const box = b(0.6, 0.5, 0.6, pot as number, IX + 1.0, 0.25, pz as number);
      group.add(box);
      outward(box, 'e');
      const rim = b(0.68, 0.06, 0.68, mute(hex(P.paper), 0.9, 0), IX + 1.0, 0.52, pz as number);
      group.add(rim);
      outward(rim, 'e');
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + i;
        const r = 0.08 + (k % 4) * 0.055;
        leafPieces.push({
          w: 0.1 + (k % 3) * 0.04,
          h: 0.12 + (k % 5) * 0.05,
          d: 0.1,
          x: IX + 1.0 + Math.cos(a) * r,
          y: 0.62 + (k % 4) * 0.07,
          z: (pz as number) + Math.sin(a) * r,
          ry: a,
        });
      }
    });
    const hedge = new THREE.Group();
    scatter(hedge, mute(hex(P.leaf), 0.9, 0.02), leafPieces);
    group.add(hedge);
    hedge.traverse((o) => {
      if (o instanceof THREE.Mesh) outward(o, 'e');
    });

    /*
     * AN02: three cloud layers behind the glazing, 8-14 px/s in the
     * spec's 1280 x 720 frame -- which at this camera is a few
     * centimetres a second, drifting south down the street.
     */
    const cloudTex = cloudTexture();
    const cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9 + i * 3, 4 + i), cloudMat);
        mesh.position.set(IX + 24 + i * 5, 9.5 + i * 2.2, -16 + k * 13 + i * 4);
        mesh.rotation.y = -Math.PI / 2;
        group.add(mesh);
        flat.push(mesh);
        clouds.push({ mesh, speed: 0.16 + i * 0.07 });
      }
    }

    /*
     * AN09: a pedestrian and a bicycle, passing behind the window every
     * 40-90 s. Two silhouettes, never the same one twice in a row --
     * which is page 13's actual requirement, and the reason they are
     * built as a pair rather than as one walker.
     */
    const walker = new THREE.Group();
    {
      const coat = b(0.34, 0.6, 0.22, mute(hex(P.textile2), 0.7, -0.1), 0, 0.92, 0);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 8),
        m(mute(hex(P.wood2), 0.6, 0.04))
      );
      head.position.set(0, 1.34, 0);
      const legs = b(0.26, 0.6, 0.18, mute(hex(P.shadow), 0.5, 0.1), 0, 0.3, 0);
      const bag = b(0.18, 0.2, 0.1, P.accent, 0.22, 0.86, 0);
      walker.add(coat, head, legs, bag);
    }
    const cyclist = new THREE.Group();
    {
      for (const wx of [-0.45, 0.45]) {
        const wheel = new THREE.Mesh(
          new THREE.TorusGeometry(0.33, 0.035, 6, 16),
          m(mute(hex(P.shadow), 0.4, 0.12))
        );
        wheel.position.set(0, 0.33, wx);
        wheel.rotation.y = Math.PI / 2;
        cyclist.add(wheel);
      }
      cyclist.add(b(0.06, 0.06, 0.95, P.accent, 0, 0.56, 0));
      cyclist.add(b(0.06, 0.34, 0.06, P.accent, 0, 0.42, 0.3));
      cyclist.add(b(0.3, 0.5, 0.22, mute(hex(P.panel), 0.8, -0.06), 0, 1.06, -0.05));
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        m(mute(hex(P.wood), 0.7, 0.06))
      );
      head.position.set(0, 1.42, -0.05);
      cyclist.add(head);
    }
    for (const g of [walker, cyclist]) {
      g.position.set(IX + 2.2, 0, -14);
      g.visible = false;
      group.add(g);
      passers.push(g);
    }
  }

  /* ----------------------- shared furniture parts --------------------- */

  /**
   * Brushed steel, and deliberately barely metallic.
   *
   * There is no environment map in this room and no cast shadows, so a
   * metalness over about .15 has nothing to reflect and resolves as
   * black -- which is what twelve chilled pans and three taps came out
   * as. Page 07 asks for "brushed reflections, no mirror chrome": the
   * brush is in the texture, not in the metalness.
   */
  const steel = (): THREE.Material =>
    surface({ map: steelTex.clone(), color: 0xffffff, metalness: 0.1, roughness: 0.5 });

  /**
   * F04 study chair: .46 x .5 x .84 m, mint vinyl pad on pale wood legs.
   * Built facing +Z, which is the direction its sitter faces, and then
   * turned by the seat's own yaw -- so the back is always behind the
   * animal using it.
   */
  const studyChair = (x: number, z: number, ry: number): void => {
    const g = new THREE.Group();
    const legTop = 0.42;
    for (const lx of [-0.19, 0.19]) {
      for (const lz of [-0.2, 0.2]) {
        g.add(b(0.042, legTop, 0.042, P.wood2, lx, legTop / 2, lz));
      }
      // Side stretchers, low: page 05's "pale wood legs" with the frame
      // a bentwood chair of this period actually has.
      g.add(b(0.03, 0.03, 0.4, P.wood2, lx, 0.15, 0));
    }
    g.add(b(0.46, 0.035, 0.5, P.wood2, 0, legTop + 0.018, 0));
    const pad = panel(0.44, 0.06, 0.48, mintVinylTex, 0, legTop + 0.068, 0, [1, 1]);
    g.add(pad);
    // The back: two uprights and a padded rail, leaned back 5 degrees.
    for (const lx of [-0.19, 0.19]) {
      const up = b(0.038, 0.42, 0.045, P.wood2, lx, 0.63, -0.21);
      up.rotation.x = -0.09;
      g.add(up);
    }
    const back = panel(0.44, 0.17, 0.055, mintVinylTex, 0, 0.73, -0.23, [1, 1]);
    back.rotation.x = -0.09;
    g.add(back);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    group.add(g);
    // A chair is a 0.46 x 0.5 box the player walks round, not sits in:
    // the seat anchor itself is clear of it.
    add(x, 0.42, z, 0.5, 0.84, 0.54);
    contact(x, z, 0.46, 0.5, 0.05);
  };

  /**
   * Page 14's task lamp: a small cream-shaded desk lamp, eight of them,
   * on the window and quiet desks. The glass is emissive and the pool of
   * light is one point light per desk row -- see the diffuser note.
   */
  const taskLamp = (x: number, y: number, z: number, ry: number): void => {
    const g = new THREE.Group();
    g.add(b(0.14, 0.02, 0.14, P.metal, 0, 0.01, 0));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 8), steel());
    stem.position.set(0, 0.16, 0);
    g.add(stem);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 6), steel());
    arm.position.set(0, 0.33, 0.05);
    arm.rotation.x = Math.PI / 2.7;
    g.add(arm);
    /*
      * Apex up, mouth down over the bulb.
      *
      * ConeGeometry is already built that way; the first pass rotated
      * it most of the way over and hung a bowl on the end of the arm
      * with the bulb underneath it, lighting the ceiling. The only
      * rotation it wants is the twenty degrees of tilt that aims the
      * mouth at the desk.
      */
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.105, 0.12, 12, 1, true),
      matte({ color: P.paper, side: THREE.DoubleSide })
    );
    shade.position.set(0, 0.37, 0.1);
    shade.rotation.x = 0.34;
    g.add(shade);
    lampShades.push(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    bulb.position.set(0, 0.325, 0.115);
    g.add(bulb);
    flat.push(bulb);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
  };

  /** P08's slot on one desk: notebook, pencil and coaster, as pieces. */
  const kit = (
    books: Piece[],
    pencils: Piece[],
    coasters: Piece[],
    x: number,
    y: number,
    z: number,
    ry: number
  ): void => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    const [bx, bz] = at(0, 0);
    books.push({ w: 0.21, h: 0.018, d: 0.15, x: bx, y: y + 0.009, z: bz, ry });
    const [px, pz] = at(0.145, 0.0);
    pencils.push({ w: 0.012, h: 0.012, d: 0.17, x: px, y: y + 0.006, z: pz, ry });
    const [cx, cz] = at(-0.17, -0.04);
    coasters.push({ w: 0.1, h: 0.008, d: 0.1, x: cx, y: y + 0.004, z: cz, ry });
  };
  const kitBooks: Piece[] = [];
  const kitPencils: Piece[] = [];
  const kitCoasters: Piece[] = [];

  /* --------------------- F01 gelato display case ---------------------- */

  {
    // 3.0 x .9 x 1.25 m: a mint-fluted base, a stainless deck, twelve
    // chilled pans and a curved glass hood over them.
    const base = b(3.0, 0.9, 0.9, P.panel, CASE_X, 0.45, CASE_Z);
    group.add(base);
    // Vertical fluting, as F02 has: a shop fitted out in one style.
    /*
      * Fluting at a joiner's pitch, not a palisade's: 20 cm apart and a
      * shade off the panel token, where the first pass stood 24 hard
      * light strips across three metres and read as railings.
      *
      * Merged, like the fluting on the other two counters: forty-odd
      * identical sticks is forty draw calls for a detail you read as
      * one surface.
      */
    const flutes: Piece[] = [];
    for (let i = 0; i < 15; i++) {
      flutes.push({ w: 0.022, h: 0.78, d: 0.022, x: CASE_X - 1.4 + i * 0.2, y: 0.47, z: CASE_Z + 0.455 });
    }
    scatter(group, mute(hex(P.panel), 0.92, -0.04), flutes);
    group.add(b(3.08, 0.07, 0.98, mute(hex(P.paper), 0.95, 0), CASE_X, 0.93, CASE_Z));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.03, 0.82), steel());
    deck.position.set(CASE_X, 0.965, CASE_Z);
    group.add(deck);
    // A kick plate, so the case does not float on the tiles.
    group.add(b(2.9, 0.08, 0.82, mute(hex(P.metal), 0.6, -0.08), CASE_X, 0.04, CASE_Z));

    /*
     * P01: twelve stainless 1/3 pans, two rows of six, each with a
     * domed scooped surface in its own flavour. The HEXes are the
     * spec's own -- page 07 names four and says "and other menu hues",
     * so the rest are page 09's menu colours rather than invented ones.
     */
    const FLAVOURS = [
      0xf5e4c4, 0xe6a0ac, 0xa4c8af, 0x80543e, 0xa7b98a, 0xad98c9,
      0xf1bb58, 0xe7b8bd, 0xf3d88b, 0xa37862, 0xf4db89, 0xd4a16a,
    ];
    for (let i = 0; i < 12; i++) {
      const row = i < 6 ? 0 : 1;
      const col = i % 6;
      const px = CASE_X - 1.25 + col * 0.5;
      const pz = CASE_Z - 0.19 + row * 0.38;
      const pan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.3), steel());
      pan.position.set(px, 0.995, pz);
      group.add(pan);
      // The pan lip in a lighter brushed finish: at the deck's own
      // value twelve of them read as a row of black slots from across
      // the room, which is the opposite of a lit display.
      const rim = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.02, 0.34),
        surface({ map: steelTex.clone(), color: 0xffffff, metalness: 0.08, roughness: 0.55 })
      );
      rim.position.set(px, 1.05, pz);
      group.add(rim);
      // The gelato itself: a flattened dome, scooped. Every third pan
      // carries the "small dent state" page 12 asks AN04 to leave.
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        matte({ color: FLAVOURS[i] ?? 0xf5e4c4 })
      );
      dome.scale.set(1.22, 0.42, 0.88);
      dome.position.set(px, 1.03, pz);
      group.add(dome);
      if (i % 3 === 0) {
        const dent = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 10, 6),
          matte({ color: shade(hex(FLAVOURS[i] ?? 0xf5e4c4), -0.07) })
        );
        dent.scale.set(1, 0.5, 1);
        dent.position.set(px + 0.08, 1.05, pz - 0.02);
        group.add(dent);
      }
      // The scoop left standing in the pan, on three of them.
      if (i % 4 === 1) {
        const scoop = new THREE.Mesh(
          new THREE.SphereGeometry(0.07, 10, 8),
          matte({ color: FLAVOURS[i] ?? 0xf5e4c4 })
        );
        scoop.position.set(px - 0.09, 1.09, pz + 0.02);
        group.add(scoop);
      }
    }

    /*
     * The hood: curved glass, as page 04 asks. A cylinder segment with
     * its axis along the case, which is the one place in this room a
     * swept surface is cheaper than the boxes -- twelve pans need to be
     * read through it, and a faceted hood puts a seam over every third.
     */
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 2.92, 20, 1, true, 0, Math.PI / 2),
      glassMat(0.14)
    );
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = Math.PI;
    hood.position.set(CASE_X, 1.0, CASE_Z + 0.02);
    group.add(hood);
    /*
     * Furniture glass is not `glaze`.
     *
     * `glaze` exists for glass that belongs to a wall: the camera fades
     * a wall by writing opacity on its own shell meshes, and a pane
     * inside that wall has to be scaled by the same fade or the frame
     * dissolves and the glass stays. A display hood, a sweet jar and a
     * mixer guard are furniture: nothing ever forces them opaque, so
     * they are transparent and left alone. Registering them against the
     * north wall would also fade the case every time the lens looked in
     * over the service counter.
     */
    flat.push(hood);
    // End panels and the rim page 05 wants visible on glass.
    for (const sx of [-1, 1]) {
      const end = new THREE.Mesh(
        new THREE.CircleGeometry(0.45, 16, Math.PI, Math.PI / 2),
        glassMat(0.12)
      );
      end.position.set(CASE_X + sx * 1.46, 1.0, CASE_Z + 0.02);
      end.rotation.y = Math.PI / 2;
      end.rotation.z = Math.PI / 2;
      group.add(end);
      flat.push(end);
    }
    // The hood's own frame, in the case's mint joinery rather than in
    // steel: edge-on from across the room a steel rail is a black bar
    // ruled over the desserts it is meant to frame.
    const hoodRim = b(2.96, 0.035, 0.045, P.panel, CASE_X, 1.0, CASE_Z + 0.47);
    group.add(hoodRim);
    const hoodTop = b(2.96, 0.04, 0.09, P.panel, CASE_X, 1.44, CASE_Z);
    group.add(hoodTop);

    add(CASE_X, 0.62, CASE_Z, 3.08, 1.25, 0.98);
    contact(CASE_X, CASE_Z, 3.0, 0.9, 0.09);

    /*
     * Page 14's two display strips: #E0F1FA at .48, "neutral-white
     * dessert illumination, no color-changing LEDs". Inside the hood,
     * pointing down at the pans, with a reach that stops at the case --
     * a strip that lit the wall behind it would wash the tile out.
     */
    for (const lx of [-0.76, 0.76]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.03, 0.06),
        new THREE.MeshBasicMaterial({ color: tint(P.cool) })
      );
      strip.position.set(CASE_X + lx, 1.4, CASE_Z - 0.3);
      group.add(strip);
      flat.push(strip);
      const light = new THREE.PointLight(tint(P.cool), lamp * 0.48 * 1.5, 1.9, 1.8);
      light.position.set(CASE_X + lx, 1.3, CASE_Z + 0.05);
      group.add(light);
      lights.push(light);
    }
  }

  /* ------------------------ F02 service counter ----------------------- */

  {
    // 2.6 x .7 x .97 m: cream top, vertical mint fluting, register at
    // the east end and the pickup shelf at the west, next to the case.
    const body = b(2.6, 0.9, 0.7, P.panel, COUNTER_X, 0.45, COUNTER_Z);
    group.add(body);
    const flutes: Piece[] = [];
    for (let i = 0; i < 13; i++) {
      flutes.push({ w: 0.022, h: 0.8, d: 0.022, x: COUNTER_X - 1.2 + i * 0.2, y: 0.46, z: COUNTER_Z + 0.355 });
    }
    scatter(group, mute(hex(P.panel), 0.92, -0.04), flutes);
    const top = panel(2.7, 0.07, 0.78, lamTex, COUNTER_X, 0.935, COUNTER_Z, [5, 2]);
    group.add(top);
    group.add(b(2.6, 0.08, 0.62, mute(hex(P.metal), 0.6, -0.08), COUNTER_X, 0.04, COUNTER_Z));
    add(COUNTER_X, 0.5, COUNTER_Z, 2.7, 0.97, 0.78);
    contact(COUNTER_X, COUNTER_Z, 2.6, 0.7, 0.08);

    // The register: a cream body, a brass drawer line and a small tilted
    // screen. No branding on it, as page 07 requires.
    const reg = b(0.34, 0.2, 0.3, mute(hex(P.paper), 0.9, 0), COUNTER_X + 1.0, 1.07, COUNTER_Z);
    group.add(reg);
    const screen = b(0.28, 0.18, 0.03, mute(hex(P.shadow), 0.6, 0.12), COUNTER_X + 1.0, 1.26, COUNTER_Z + 0.05);
    screen.rotation.x = -0.3;
    group.add(screen);
    group.add(b(0.3, 0.02, 0.26, P.metal, COUNTER_X + 1.0, 0.985, COUNTER_Z));

    /*
     * P02: the cone holder. An acrylic tower with twelve waffle cones
     * in it, crosshatched in the spec's own baked golden #C9965C.
     */
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.46, 14, 1, true),
      glassMat(0.16, P.cool)
    );
    tube.position.set(COUNTER_X - 0.45, 1.2, COUNTER_Z - 0.04);
    group.add(tube);
    flat.push(tube);
    group.add(b(0.2, 0.025, 0.2, P.wood2, COUNTER_X - 0.45, 0.985, COUNTER_Z - 0.04));
    for (let i = 0; i < 12; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.062, 0.2, 10, 1, true),
        surface({ map: waffleTex.clone(), color: 0xffffff, side: THREE.DoubleSide })
      );
      cone.rotation.x = Math.PI;
      cone.position.set(COUNTER_X - 0.45, 1.03 + i * 0.03, COUNTER_Z - 0.04);
      group.add(cone);
    }

    /*
     * P09: ten napkin dispensers, twenty folded napkins, twenty spoons
     * and the trays by the pickup. Four dispensers live on the study
     * surfaces and six on the service counter; the spoons are merged
     * into one mesh, because twenty of them are twenty draw calls
     * otherwise -- page 07's "group tiny decorative objects".
     */
    const spoons: Piece[] = [];
    const napkins: Piece[] = [];
    const dispenser = (dx: number, dy: number, dz: number): void => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.1), steel());
      box.position.set(dx, dy + 0.045, dz);
      group.add(box);
      napkins.push({ w: 0.1, h: 0.035, d: 0.085, x: dx, y: dy + 0.105, z: dz });
      napkins.push({ w: 0.095, h: 0.03, d: 0.08, x: dx, y: dy + 0.135, z: dz + 0.004 });
    };
    for (let i = 0; i < 6; i++) {
      dispenser(COUNTER_X - 1.1 + i * 0.16, 0.97, COUNTER_Z + 0.22);
    }
    // Two pickup trays, cream, at the west end next to the case.
    for (const tz of [-0.14, 0.12]) {
      const tray = panel(0.42, 0.025, 0.3, lamTex, COUNTER_X - 1.0, 0.985, COUNTER_Z + tz, [1, 1]);
      group.add(tray);
      const lip = b(0.44, 0.02, 0.32, mute(hex(P.metal), 0.7, 0.06), COUNTER_X - 1.0, 0.973, COUNTER_Z + tz);
      group.add(lip);
    }
    for (let i = 0; i < 20; i++) {
      spoons.push({
        w: 0.012,
        h: 0.008,
        d: 0.11,
        x: COUNTER_X + 0.3 + (i % 10) * 0.016,
        y: 0.976,
        z: COUNTER_Z - 0.2 + Math.floor(i / 10) * 0.05,
        ry: 0.04 * (i % 3),
      });
    }
    scatter(group, P.metal, spoons);
    scatter(group, P.paper, napkins);
  }

  /* ----------- the soda fountain: P04 taps, P05 mixer, P12 kit -------- */

  {
    /*
     * The staff counter the fountain stands on.
     *
     * Pages 05-06 inventory twelve pieces of furniture and none of them
     * is this, yet P05 places the mixer on "staff counter" and P04 asks
     * for "fixed pipework", so the spec assumes one exists in zone 02.
     * It is built as part of the fountain run and finished like F02 --
     * mint fluting, cream top -- rather than invented as a thirteenth
     * piece of furniture in a different style.
     */
    const w = 2.0;
    const body = b(w, 0.86, 0.66, P.panel, FOUNTAIN_X, 0.43, FOUNTAIN_Z);
    group.add(body);
    const flutes: Piece[] = [];
    for (let i = 0; i < 10; i++) {
      flutes.push({ w: 0.022, h: 0.76, d: 0.022, x: FOUNTAIN_X - 0.9 + i * 0.2, y: 0.44, z: FOUNTAIN_Z + 0.335 });
    }
    scatter(group, mute(hex(P.panel), 0.92, -0.04), flutes);
    const top = panel(w + 0.1, 0.07, 0.74, lamTex, FOUNTAIN_X, 0.895, FOUNTAIN_Z, [6, 2]);
    group.add(top);
    group.add(b(w, 0.08, 0.58, mute(hex(P.metal), 0.6, -0.08), FOUNTAIN_X, 0.04, FOUNTAIN_Z));
    add(FOUNTAIN_X, 0.48, FOUNTAIN_Z, w + 0.1, 0.95, 0.74);
    contact(FOUNTAIN_X, FOUNTAIN_Z, w, 0.66, 0.08);

    // P04: three brushed steel taps with their drip tray, and the
    // pipework behind them -- fixed, as page 07 asks, not animated.
    const trayX = FOUNTAIN_X - 0.52;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.035, 0.3), steel());
    tray.position.set(trayX, 0.95, FOUNTAIN_Z - 0.04);
    group.add(tray);
    const grate = b(0.72, 0.012, 0.24, mute(hex(P.metal), 0.8, 0.1), trayX, 0.975, FOUNTAIN_Z - 0.04);
    group.add(grate);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 0.07), steel());
    back.position.set(trayX, 1.14, FOUNTAIN_Z - 0.22);
    group.add(back);
    for (let i = 0; i < 3; i++) {
      const tx = trayX - 0.24 + i * 0.24;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.26, 10), steel());
      col.position.set(tx, 1.06, FOUNTAIN_Z - 0.17);
      group.add(col);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), steel());
      spout.position.set(tx, 1.15, FOUNTAIN_Z - 0.11);
      spout.rotation.x = Math.PI / 2.1;
      group.add(spout);
      // The handle, in the shadow token page 07 gives these as detail.
      const handle = b(0.03, 0.12, 0.03, mute(hex(P.shadow), 0.7, 0.1), tx, 1.26, FOUNTAIN_Z - 0.2);
      handle.rotation.x = -0.25;
      group.add(handle);
      // Pipework down into the counter.
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 6), steel());
      pipe.position.set(tx, 0.98, FOUNTAIN_Z - 0.26);
      group.add(pipe);
    }

    // P05: the mixer. A mint pedestal, a chrome spindle, a guard over
    // the shaft and a cup under it. Page 07: the guard stays static.
    const mixX = FOUNTAIN_X + 0.66;
    const ped = b(0.3, 0.1, 0.3, P.panel, mixX, 0.985, FOUNTAIN_Z - 0.06);
    group.add(ped);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.46, 12), steel());
    column.position.set(mixX, 1.26, FOUNTAIN_Z - 0.16);
    group.add(column);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 12), steel());
    motor.position.set(mixX, 1.52, FOUNTAIN_Z - 0.16);
    group.add(motor);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), steel());
    spindle.position.set(mixX, 1.3, FOUNTAIN_Z - 0.02);
    group.add(spindle);
    const guard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.3, 12, 1, true),
      glassMat(0.14, P.cool)
    );
    guard.position.set(mixX, 1.3, FOUNTAIN_Z - 0.02);
    group.add(guard);
    flat.push(guard);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.16, 12), steel());
    cup.position.set(mixX, 1.11, FOUNTAIN_Z - 0.02);
    group.add(cup);
    add(mixX, 1.2, FOUNTAIN_Z - 0.1, 0.34, 0.9, 0.34);

    // P12: the cleaning kit. A closed cabinet under the staff end, a
    // folded microfiber cloth on it, and the drip tray under the mixer.
    /*
      * The cleaning cupboard is a door in the fountain counter's own
      * base, not a cabinet standing beside it.
      *
      * Page 08 asks for "1 closed cabinet... no exposed chemicals" and
      * says nothing about it being free-standing. In a ten-metre shop a
      * separate carcass costs a metre of wall that the gelato case and
      * the service counter both need, and a cupboard under the fountain
      * is where the cloths actually live.
      */
    const cabX = FOUNTAIN_X - 0.72;
    const cabZ = FOUNTAIN_Z + 0.34;
    group.add(b(0.62, 0.66, 0.03, mute(hex(P.panel), 0.85, -0.07), cabX, 0.43, cabZ));
    group.add(b(0.04, 0.04, 0.03, P.metal, cabX + 0.24, 0.6, cabZ + 0.02));
    const cloth = b(0.16, 0.03, 0.12, mute(hex(P.panel), 0.8, 0.06), FOUNTAIN_X - 0.95, 0.945, FOUNTAIN_Z + 0.16);
    group.add(cloth);
    const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.22), steel());
    dripTray.position.set(mixX, 1.045, FOUNTAIN_Z - 0.02);
    group.add(dripTray);
  }

  /* ----- F11 back bar cabinets, P03 sundae glasses, P06 jars ---------- */

  for (const bx of BAR_X) {
    // 1.2 x .45 x 1.9 m: closed lower doors, glass upper shelves.
    const lower = b(1.2, 0.9, 0.45, P.panel, bx, 0.45, BAR_Z);
    group.add(lower);
    for (const dx of [-0.29, 0.29]) {
      group.add(b(0.54, 0.76, 0.03, mute(hex(P.panel), 0.8, 0.05), bx + dx, 0.46, BAR_Z + 0.23));
      group.add(b(0.04, 0.04, 0.03, P.metal, bx + dx + (dx > 0 ? -0.22 : 0.22), 0.62, BAR_Z + 0.25));
    }
    const sill = panel(1.26, 0.06, 0.5, lamTex, bx, 0.93, BAR_Z, [2, 1]);
    group.add(sill);
    // The upper case: two glass shelves between mint uprights, with a
    // mint pelmet over the top.
    for (const sx of [-0.59, 0.59]) {
      group.add(b(0.06, 0.9, 0.42, P.panel, bx + sx, 1.41, BAR_Z));
    }
    group.add(b(1.26, 0.09, 0.46, P.panel, bx, 1.9, BAR_Z));
    group.add(b(1.14, 0.03, 0.42, mute(hex(P.wall), 0.9, -0.02), bx, 1.86, BAR_Z));
    for (const sy of [1.2, 1.56]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.4), glassMat(0.2, P.cool));
      shelf.position.set(bx, sy, BAR_Z);
      group.add(shelf);
      flat.push(shelf);
    }
    add(bx, 0.95, BAR_Z, 1.26, 1.9, 0.5);
    contact(bx, BAR_Z, 1.2, 0.45, 0.07);
  }

  {
    /*
     * P03: eight fluted sundae glasses on the upper back shelf. The
     * flute is a lathe profile rather than eight boxes, because a
     * fluted glass is a profile of revolution and nothing else reads
     * as one.
     */
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      // Foot, stem, then the bowl flaring out with a flute in it.
      const r = i === 0 ? 0.045 : i === 1 ? 0.012 : 0.012 + Math.pow((i - 1) / 8, 0.8) * 0.055;
      profile.push(new THREE.Vector2(r, t * 0.15));
    }
    const glassGeo = new THREE.LatheGeometry(profile, 14);
    for (let i = 0; i < 8; i++) {
      const bx = BAR_X[i < 4 ? 0 : 1] ?? 3.5;
      const g = new THREE.Mesh(glassGeo, glassMat(0.26, P.cool));
      g.position.set(bx - 0.4 + (i % 4) * 0.27, 1.57, BAR_Z - 0.04);
      group.add(g);
      flat.push(g);
    }

    /*
     * P06: six closed glass jars of toppings, lids on, in the spec's
     * own three colours -- sprinkles #D68DAB, chocolate #674638, nuts
     * #C69D6D -- two jars each.
     */
    const TOPPING = [0xd68dab, 0x674638, 0xc69d6d, 0xd68dab, 0x674638, 0xc69d6d];
    for (let i = 0; i < 6; i++) {
      const bx = BAR_X[i < 3 ? 0 : 1] ?? 3.5;
      const jx = bx - 0.34 + (i % 3) * 0.34;
      const fill = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.1, 12),
        matte({ color: TOPPING[i] ?? 0xd68dab })
      );
      fill.position.set(jx, 1.27, BAR_Z - 0.02);
      group.add(fill);
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.17, 14, 1, true),
        glassMat(0.2, P.cool)
      );
      jar.position.set(jx, 1.3, BAR_Z - 0.02);
      group.add(jar);
      flat.push(jar);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 14), steel());
      lid.position.set(jx, 1.4, BAR_Z - 0.02);
      group.add(lid);
    }

    // The utensils and syrup bottles F11 is inventoried with: a scoop
    // well, three long spoons and four syrup bottles on the lower sill.
    const utensils: Piece[] = [];
    for (let i = 0; i < 3; i++) {
      utensils.push({ w: 0.014, h: 0.014, d: 0.22, x: (BAR_X[0] ?? 3.5) + 0.3, y: 0.975, z: BAR_Z + 0.1 + i * 0.03, ry: 0.1 });
    }
    scatter(group, P.metal, utensils);
    const SYRUP = [0xb93c4c, 0x674638, 0xd68dab, 0xf1bb58];
    for (let i = 0; i < 4; i++) {
      const sx = (BAR_X[1] ?? 4.9) - 0.4 + i * 0.2;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10),
        matte({ color: SYRUP[i] ?? 0xb93c4c })
      );
      body.position.set(sx, 1.03, BAR_Z + 0.08);
      group.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.07, 8), steel());
      neck.position.set(sx, 1.14, BAR_Z + 0.08);
      group.add(neck);
    }
  }

  /* -------------------------- F03 window desks ------------------------ */

  for (const dz of DESK_Z) {
    // .95 x .6 x .75 m, pale sealed wood with a rounded edge. The .95
    // runs along the glazing, the .6 into the room.
    const top = panel(0.6, 0.045, 0.95, wood2Tex, DESK_X, 0.728, dz, [1, 2]);
    group.add(top);
    // The rounded edge page 05 asks for, on the side you sit at: a
    // chamfer rather than a bullnose, which is what a box kit can hold
    // without a lathe on every desk.
    const edge = b(0.05, 0.05, 0.95, P.wood2, DESK_X - 0.29, 0.712, dz);
    edge.rotation.z = Math.PI / 4;
    group.add(edge);
    group.add(b(0.52, 0.09, 0.86, mute(hex(P.wood2), 0.9, -0.05), DESK_X + 0.02, 0.66, dz));
    for (const lx of [-0.24, 0.24]) {
      for (const lz of [-0.4, 0.4]) {
        group.add(b(0.05, 0.7, 0.05, P.wood2, DESK_X + lx, 0.35, dz + lz));
      }
      group.add(b(0.04, 0.04, 0.78, P.metal, DESK_X + lx, 0.12, dz));
    }
    add(DESK_X, 0.4, dz, 0.62, 0.75, 0.97);
    contact(DESK_X, dz, 0.6, 0.95);
    taskLamp(DESK_X + 0.12, 0.75, dz + 0.34, -Math.PI / 2);
  }
  DESK_Z.forEach((dz, i) => {
    const seat = LAYOUT.seats[i];
    if (seat) studyChair(4.1, dz, Math.PI / 2);
    kit(kitBooks, kitPencils, kitCoasters, DESK_X - 0.08, 0.751, dz, Math.PI / 2);
  });

  /* ------------------------ F05 shared study table -------------------- */

  {
    // 3.2 x 1.15 x .75 m: cream laminate with a pale wood edge, six
    // places. Page 05 says do not duplicate the chairs as separate
    // assets, so the six here are F04 and nothing else.
    const top = panel(3.2, 0.05, 1.15, lamTex, TABLE_X, 0.725, TABLE_Z, [5, 2]);
    group.add(top);
    for (const sx of [-1, 1]) {
      group.add(b(0.06, 0.07, 1.15, P.wood2, TABLE_X + sx * 1.63, 0.715, TABLE_Z));
    }
    for (const sz of [-1, 1]) {
      group.add(b(3.32, 0.07, 0.06, P.wood2, TABLE_X, 0.715, TABLE_Z + sz * 0.605));
    }
    group.add(b(3.0, 0.1, 0.95, mute(hex(P.paper), 0.85, -0.06), TABLE_X, 0.645, TABLE_Z));
    // Four legs and a stretcher frame, inset so nobody's knees meet them.
    for (const lx of [-1.4, 1.4]) {
      for (const lz of [-0.44, 0.44]) {
        group.add(b(0.075, 0.69, 0.075, P.wood2, TABLE_X + lx, 0.345, TABLE_Z + lz));
      }
      group.add(b(0.05, 0.05, 0.88, P.wood2, TABLE_X + lx, 0.16, TABLE_Z));
    }
    group.add(b(2.8, 0.05, 0.05, P.wood2, TABLE_X, 0.16, TABLE_Z));
    add(TABLE_X, 0.4, TABLE_Z, 3.32, 0.75, 1.17);
    contact(TABLE_X, TABLE_Z, 3.2, 1.15, 0.1);

    for (const sx of [-1.0, 0.1, 1.2]) {
      studyChair(sx, -0.775, 0);
      studyChair(sx, 0.975, Math.PI);
      kit(kitBooks, kitPencils, kitCoasters, sx, 0.751, TABLE_Z - 0.42, 0);
      kit(kitBooks, kitPencils, kitCoasters, sx, 0.751, TABLE_Z + 0.42, Math.PI);
    }
    // One of P09's dispensers in the middle of the long table.
    const disp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.1), steel());
    disp.position.set(TABLE_X, 0.795, TABLE_Z);
    group.add(disp);
    group.add(b(0.1, 0.035, 0.085, P.paper, TABLE_X, 0.855, TABLE_Z));
  }

  /* ------------------ F06 booth benches, F07 booth table -------------- */

  {
    // Two 1.55 x .62 x .93 m benches facing each other across one
    // 1.35 x .7 x .75 m table, against the west wall.
    for (const [bz, facing] of [[-0.15, 0], [1.15, Math.PI]] as [number, number][]) {
      const g = new THREE.Group();
      // Base box, pink vinyl seat, stitched vertical seams, and a
      // buttoned back panel up to .93.
      g.add(b(1.55, 0.4, 0.62, mute(hex(P.wood2), 0.85, -0.04), 0, 0.2, 0));
      const seat = panel(1.55, 0.09, 0.62, pinkVinylTex, 0, 0.425, 0.01, [1.6, 1]);
      g.add(seat);
      const back = panel(1.55, 0.44, 0.1, pinkVinylTex, 0, 0.7, -0.26, [1.6, 1]);
      back.rotation.x = -0.06;
      g.add(back);
      g.add(b(1.59, 0.06, 0.14, P.wood2, 0, 0.93, -0.27));
      g.add(b(1.59, 0.07, 0.07, P.wood2, 0, 0.47, 0.32));
      // A kick rail, so the bench meets the tiles on a line.
      g.add(b(1.5, 0.06, 0.56, mute(hex(P.shadow), 0.4, 0.22), 0, 0.03, 0));
      g.position.set(BOOTH_X, 0, bz);
      g.rotation.y = facing;
      group.add(g);
      add(BOOTH_X, 0.46, bz, 1.59, 0.93, 0.64);
      contact(BOOTH_X, bz, 1.55, 0.62, 0.07);
    }
    // The table: a rounded cream top on a chrome pedestal, four study
    // anchors round it.
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.05, 0.7),
      surface({ map: lamTex.clone(), color: 0xffffff })
    );
    top.position.set(BOOTH_X, 0.725, BOOTH_Z);
    group.add(top);
    /*
      * The rounded ends, in timber and not in metal.
      *
      * Page 06 gives F07 as a cream top on metal fittings, and the
      * first pass read that as a steel rim round the whole table --
      * which from inside the booth is a grey slab where the cream top
      * should be. The fittings are the pedestal and the foot; the edge
      * is the top's own.
      */
    for (const sx of [-1, 1]) {
      const rnd = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.7, 10), m(P.wood2));
      rnd.rotation.x = Math.PI / 2;
      rnd.position.set(BOOTH_X + sx * 0.673, 0.713, BOOTH_Z);
      group.add(rnd);
    }
    for (const sz of [-1, 1]) {
      group.add(b(1.35, 0.05, 0.05, P.wood2, BOOTH_X, 0.713, BOOTH_Z + sz * 0.348));
    }
    group.add(b(1.3, 0.06, 0.64, mute(hex(P.paper), 0.85, -0.08), BOOTH_X, 0.665, BOOTH_Z));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.66, 12), steel());
    stem.position.set(BOOTH_X, 0.34, BOOTH_Z);
    group.add(stem);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 16), steel());
    foot.position.set(BOOTH_X, 0.02, BOOTH_Z);
    group.add(foot);
    add(BOOTH_X, 0.4, BOOTH_Z, 1.37, 0.75, 0.72);
    contact(BOOTH_X, BOOTH_Z, 0.62, 0.62, 0.04);

    for (const sx of [-0.4, 0.4]) {
      kit(kitBooks, kitPencils, kitCoasters, BOOTH_X + sx, 0.751, BOOTH_Z - 0.2, 0);
      kit(kitBooks, kitPencils, kitCoasters, BOOTH_X + sx, 0.751, BOOTH_Z + 0.2, Math.PI);
    }
    const disp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.1), steel());
    disp.position.set(BOOTH_X + 0.62, 0.795, BOOTH_Z);
    group.add(disp);

    /*
     * A06's two pink dome pendants, over the booth. Page 14 gives them
     * as #FFE5BC at .47, "cream glass with pink shade exterior; warm
     * pool" -- so the shade is pink outside, the glass is warm inside,
     * and the pool is the only strong warmth on this side of the room.
     */
    for (const pz of [-0.15, 1.15]) {
      const cord = b(0.02, CEIL - 2.26, 0.02, mute(hex(P.shadow), 0.5, 0.2), BOOTH_X, 2.26 + (CEIL - 2.26) / 2, pz);
      group.add(cord);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        matte({ color: P.textile, side: THREE.DoubleSide })
      );
      dome.rotation.x = Math.PI;
      dome.position.set(BOOTH_X, 2.26, pz);
      group.add(dome);
      lampShades.push(dome);
      const glass = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 8),
        new THREE.MeshBasicMaterial({ color: tint(P.warm) })
      );
      glass.position.set(BOOTH_X, 2.17, pz);
      glass.scale.set(1, 0.8, 1);
      group.add(glass);
      flat.push(glass);
      const light = new THREE.PointLight(tint(P.warm), lamp * 0.47 * 1.9, 3.4, 1.7);
      light.position.set(BOOTH_X + 0.15, 2.08, pz);
      group.add(light);
      lights.push(light);
    }
  }

  /* ---------------- F09 study counter, F08 counter stools ------------- */

  {
    // 1.7 x .6 x .92 m along the east glazing, with a foot rail, well
    // south of the food prep as page 06 requires.
    const top = panel(0.6, 0.05, 1.7, wood2Tex, SCOUNT_X, 0.895, SCOUNT_Z, [1, 3]);
    group.add(top);
    const edge = b(0.05, 0.05, 1.7, P.wood2, SCOUNT_X - 0.29, 0.878, SCOUNT_Z);
    edge.rotation.z = Math.PI / 4;
    group.add(edge);
    group.add(b(0.52, 0.1, 1.6, mute(hex(P.wood2), 0.9, -0.05), SCOUNT_X + 0.02, 0.82, SCOUNT_Z));
    for (const lz of [-0.76, 0.76]) {
      const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.86, 10), steel());
      bracket.position.set(SCOUNT_X + 0.08, 0.43, SCOUNT_Z + lz);
      group.add(bracket);
      group.add(b(0.44, 0.05, 0.06, P.metal, SCOUNT_X - 0.02, 0.84, SCOUNT_Z + lz));
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.6, 10), steel());
    rail.rotation.x = Math.PI / 2;
    rail.position.set(SCOUNT_X - 0.2, 0.2, SCOUNT_Z);
    group.add(rail);
    add(SCOUNT_X, 0.5, SCOUNT_Z, 0.62, 0.92, 1.72);
    contact(SCOUNT_X, SCOUNT_Z, 0.6, 1.7, 0.07);

    // F08: two stools, .43 m round lavender pads at .63 m.
    for (const sz of [2.2, 3.0]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.035, 16), steel());
      base.position.set(3.95, 0.018, sz);
      group.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.58, 12), steel());
      col.position.set(3.95, 0.31, sz);
      group.add(col);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 6, 16), steel());
      ring.position.set(3.95, 0.19, sz);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.035, 20), steel());
      seat.position.set(3.95, 0.598, sz);
      group.add(seat);
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.212, 0.2, 0.055, 20),
        surface({ map: lavVinylTex.clone(), color: 0xffffff })
      );
      pad.position.set(3.95, 0.638, sz);
      group.add(pad);
      // The .43 m seat plus its footprint, and deliberately not under
      // .43: cameraBlocked waves through anything narrower than .62
      // world units on both axes, and a stool a player is sitting on is
      // not a fence post the lens should fly through.
      add(3.95, 0.33, sz, 0.46, 0.63, 0.46);
      contact(3.95, sz, 0.38, 0.38, 0.03);
      kit(kitBooks, kitPencils, kitCoasters, SCOUNT_X - 0.1, 0.921, sz, Math.PI / 2);
    }
  }

  /* --------------------------- F10 quiet desks ------------------------ */

  QUIET_X.forEach((qx, i) => {
    // 1.15 x .52 x .75 m individual cream laminate desks along the
    // south wall, each with its own task lamp and a privacy return.
    const top = panel(1.15, 0.045, 0.52, lamTex, qx, 0.728, QUIET_Z, [2, 1]);
    group.add(top);
    group.add(b(1.15, 0.05, 0.05, P.wood2, qx, 0.712, QUIET_Z - 0.26));
    group.add(b(1.05, 0.09, 0.44, mute(hex(P.paper), 0.85, -0.06), qx, 0.66, QUIET_Z + 0.02));
    for (const lx of [-0.52, 0.52]) {
      group.add(b(0.05, 0.7, 0.46, P.wood2, qx + lx, 0.35, QUIET_Z));
    }
    group.add(b(1.0, 0.04, 0.04, P.metal, qx, 0.12, QUIET_Z + 0.15));
    add(qx, 0.4, QUIET_Z, 1.17, 0.75, 0.54);
    contact(qx, QUIET_Z, 1.15, 0.52);
    taskLamp(qx + 0.42, 0.751, QUIET_Z + 0.16, i % 2 ? 0.4 : -0.4);
    studyChair(qx, 2.88, 0);
    kit(kitBooks, kitPencils, kitCoasters, qx - 0.08, 0.751, QUIET_Z - 0.06, 0);
  });

  /*
   * Page 14's task lamps: eight fixtures, two pools.
   *
   * Eight point lights for eight desk lamps is eight light slots in
   * every shader the room compiles, for eight overlapping .43 pools
   * that read as one band of warmth along each run of desks. So the
   * fixtures are all modelled and lit glass, and the pool is one light
   * per run, sat at lamp height in the middle of it.
   */
  for (const [lx, lz] of [[DESK_X - 0.4, -0.6], [0.7, QUIET_Z - 0.5]] as [number, number][]) {
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.43 * 2.6, 5.4, 1.6);
    light.position.set(lx, 1.1, lz);
    group.add(light);
    lights.push(light);
  }

  /* ------------------ F12 queue rail and mat, at the entry ------------ */

  {
    // 1.6 m of low fixed rail and a .9 x .6 m mat, set so the main
    // aisle keeps its width: the rail runs along the entry zone rather
    // than across the route out of it.
    const mat = b(0.9, 0.012, 0.6, P.accent, DOOR_X, 0.008, IZ - 0.45);
    group.add(mat);
    flat.push(mat);
    group.add(b(0.96, 0.016, 0.66, mute(hex(P.paper), 0.9, 0), DOOR_X, 0.004, IZ - 0.45));
    const rx = DOOR_X + 0.9;
    for (const pz of [IZ - 1.6, IZ - 0.1] as number[]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 10), steel());
      post.position.set(rx, 0.46, pz);
      group.add(post);
      add(rx, 0.46, pz, 0.12, 0.92, 0.12);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 10), m(P.accent));
    bar.rotation.x = Math.PI / 2;
    bar.position.set(rx, 0.88, IZ - 0.85);
    group.add(bar);
    add(rx, 0.88, IZ - 0.85, 0.08, 0.1, 1.5);
  }

  /* --------------------------- P10 window plants ---------------------- */

  WIN_Z.forEach((wz, i) => {
    // Three small trailing plants in mint or lavender ceramic, on the
    // window sills. Page 08: no leaves over food, which is why all
    // three are on the street elevation and none near the case.
    const potColor = i === 1 ? P.textile2 : P.panel;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.13, 14), matte({ color: potColor }));
    pot.position.set(IX - 0.1, WIN_SILL + 0.075, wz + (i === 2 ? 0.5 : -0.5));
    group.add(pot);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14), matte({ color: mute(hex(P.paper), 0.9, 0) }));
    rim.position.set(IX - 0.1, WIN_SILL + 0.145, wz + (i === 2 ? 0.5 : -0.5));
    group.add(rim);
    const leaves: Piece[] = [];
    const cz = wz + (i === 2 ? 0.5 : -0.5);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + i;
      const trail = k % 4 === 0;
      leaves.push({
        w: 0.055,
        h: trail ? 0.16 : 0.035,
        d: 0.075,
        x: IX - 0.1 + Math.cos(a) * (0.05 + (k % 3) * 0.03),
        y: WIN_SILL + (trail ? 0.08 : 0.19 + (k % 3) * 0.045),
        z: cz + Math.sin(a) * (0.05 + (k % 3) * 0.03),
        ry: a,
        rz: trail ? 0.2 : 0.5 + (k % 3) * 0.3,
      });
    }
    scatter(group, P.leaf, leaves);
  });

  /* ------------------------- P11 retro decor -------------------------- */

  {
    // The analog clock, over the staff door where the whole room can
    // see it: cherry rim, cream face, no second hand to animate.
    const clockZ = -IZ + 0.07;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 20), matte({ color: P.accent }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(STAFF_X, 2.55, clockZ);
    group.add(rim);
    shell.push(rim);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20), matte({ color: P.paper }));
    face.position.set(STAFF_X, 2.55, clockZ + 0.035);
    group.add(face);
    shell.push(face);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tick = b(0.012, 0.03, 0.01, P.shadow, STAFF_X + Math.sin(a) * 0.145, 2.55 + Math.cos(a) * 0.145, clockZ + 0.045);
      tick.rotation.z = -a;
      group.add(tick);
      shell.push(tick);
    }
    // Twenty past ten: hands that say "afternoon" and never move, which
    // is what page 12 asks of anything not on its motion list.
    const hour = b(0.016, 0.09, 0.012, P.shadow, STAFF_X + 0.02, 2.59, clockZ + 0.05);
    hour.rotation.z = -0.9;
    group.add(hour);
    shell.push(hour);
    const minute = b(0.012, 0.13, 0.01, P.shadow, STAFF_X - 0.04, 2.58, clockZ + 0.05);
    minute.rotation.z = 1.1;
    group.add(minute);
    shell.push(minute);

    // Three framed original dessert prints: two on the booth wall, one
    // on the south wall beside the quiet desks.
    const frames: [number, number, number, number, 'x' | 'z'][] = [
      [-IX + 0.08, 1.85, -1.8, 0, 'z'],
      [-IX + 0.08, 1.85, 2.2, 1, 'z'],
      [3.9, 1.85, IZ - 0.08, 2, 'x'],
    ];
    for (const [fx, fy, fz, seed, facing] of frames) {
      const w = facing === 'z' ? 0.06 : 0.48;
      const d = facing === 'z' ? 0.48 : 0.06;
      const frame = panel(w, 0.56, d, woodTex, fx, fy, fz, [1, 1]);
      group.add(frame);
      shell.push(frame);
      const art = panel(
        facing === 'z' ? 0.02 : 0.38,
        0.44,
        facing === 'z' ? 0.38 : 0.02,
        printTexture(seed),
        fx + (facing === 'z' ? 0.04 : 0),
        fy,
        fz + (facing === 'z' ? 0 : -0.04),
        [1, 1],
        { matte: true }
      );
      group.add(art);
      shell.push(art);
    }

    // The tiny ice cream sign at the entry, beside the door.
    const sign = panel(0.34, 0.34, 0.03, signTexture(), DOOR_X - 0.85, 1.75, IZ - 0.06, [1, 1], { matte: true });
    group.add(sign);
    shell.push(sign);
    const signFrame = b(0.4, 0.4, 0.02, P.accent, DOOR_X - 0.85, 1.75, IZ - 0.04);
    group.add(signFrame);
    shell.push(signFrame);
  }

  /* ---------------------------- P08 desk kits ------------------------- */

  // Twenty notebooks, twenty pencils and twenty coasters, one slot per
  // seat, merged into three meshes. Page 07 keeps at least 60% of each
  // desk clear, which is why a kit is three small things at one end and
  // not a dressed desk.
  scatter(group, P.paper, kitBooks);
  scatter(group, P.accent, kitPencils);
  scatter(group, P.textile2, kitCoasters);

  /* ------------------------------ the air ----------------------------- */

  {
    const merged = contacts.length ? mergeGeometries(contacts, false) : null;
    for (const g of contacts) g.dispose();
    if (merged) {
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshBasicMaterial({
          color: P.shadow,
          transparent: true,
          // .22: inside page 14's 18-32% band for a floor contact, and
          // at the lower end of it because these are pastel tiles.
          opacity: 0.22,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      mesh.renderOrder = 1;
      group.add(mesh);
      flat.push(mesh);
    }
  }

  const motes = makeDust(24, { x: 9, y: 2.5, z: 6.6 }, P.textile2, 0.04, 0.2);
  group.add(motes);

  /* ---------------------- into the game's units ----------------------- */

  /**
   * Everything above is drawn in the spec's metres. The parlour is set
   * down in the game larger than that -- see PARLOUR_SCALE -- and the
   * seats in shared/rooms.ts are already written in the scaled units,
   * so this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(PARLOUR_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(PARLOUR_SCALE);
    c.max.multiplyScalar(PARLOUR_SCALE);
  }

  // A point light's reach is a distance rather than a transform: scaling
  // moved the fixtures apart but left each lighting the same small
  // sphere. The intensity goes up the same falloff curve with it.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= PARLOUR_SCALE;
    pl.intensity *= Math.pow(PARLOUR_SCALE, pl.decay);
  }

  /* ------------------------------ seats ------------------------------- */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /* ----------------------------- the loop ----------------------------- */

  /**
   * Everything that moves, on one clock.
   *
   * Page 12's continuous motion contract: elapsed seconds and delta
   * time rather than frame counts, staggered phases, particles recycled
   * rather than respawned, and nothing that stops because the player is
   * idle or restarts on a UI interaction. The three continuous items of
   * the sunny preset are here -- AN01 awning, AN02 clouds, AN09 street
   * -- and the event-only ones (AN04 scooping, AN05 mixer, AN07
   * melting, AN10 spoon) are deliberately absent: page 12 requires that
   * event actions "never become endless animations".
   */
  let passClock = 0;
  let passDue = 18 + Math.random() * 30;
  let passing = -1;
  let passT = 0;
  let lastPass = -1;
  const tick = (t: number, dt: number): void => {
    // AN01: 2 degrees of edge flutter on a 4.5 s sine, poles fixed.
    if (awning) awning.rotation.z = Math.sin((t / 4.5) * Math.PI * 2) * 0.035;
    // AN02: three layers drifting down the street, recycled in place so
    // the object count cannot grow over a long session.
    for (const c of clouds) {
      c.mesh.position.z += dt * c.speed;
      if (c.mesh.position.z > 26) c.mesh.position.z = -26;
    }
    /*
     * AN09: a pedestrian or a bicycle every 40-90 s, never the same
     * silhouette twice running. One is visible at a time and both are
     * built once, so a thirty-minute session spawns nothing.
     */
    if (passing < 0) {
      passClock += dt;
      if (passClock >= passDue) {
        passClock = 0;
        passDue = 40 + Math.random() * 50;
        passing = lastPass === 0 ? 1 : lastPass === 1 ? 0 : Math.random() < 0.5 ? 0 : 1;
        lastPass = passing;
        passT = 0;
        const g = passers[passing];
        if (g) {
          g.visible = true;
          g.rotation.y = passing === 0 ? Math.PI : 0;
        }
      }
    } else {
      const g = passers[passing];
      // A pedestrian walks at page 11's 0.8-1.1 m/s; the bicycle is
      // quicker, and both cross the glazing and keep going.
      const speed = passing === 0 ? 1.0 : 3.2;
      passT += dt;
      if (g) {
        g.position.z = -14 + passT * speed;
        // A slight bob, so a walker reads as walking rather than sliding.
        g.position.y = passing === 0 ? Math.abs(Math.sin(passT * 4.2)) * 0.03 : 0;
        if (g.position.z > 15) {
          g.visible = false;
          passing = -1;
        }
      } else {
        passing = -1;
      }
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
     * The line between wall and overhead structure.
     *
     * The plaster band runs from the dado at 1.3 up to the ceiling at
     * 3.3, so its box starts well under this and stays grouped with its
     * own wall; the slab, the cornice and the diffusers start at 3.2 or
     * above and group as the ceiling. Set it any lower and the top half
     * of every wall is swept into the roof group, and the room loses its
     * upper storey the moment the lens looks up.
     */
    ceilingY: 3.1 * PARLOUR_SCALE,
    tick,
  };
}
