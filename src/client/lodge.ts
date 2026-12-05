import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, LODGE_PALETTE as P, LODGE_SCALE } from '../shared/rooms';
import { matte, surface } from './mats';
import {
  applyShadows,
  b,
  canvasTex,
  colliderAt,
  hex,
  m,
  makeDust,
  placeSeats,
  scatter,
  mute,
  shade,
  type Piece,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * Snowfall Lodge.
 *
 * The fifth room, built from its environment spec: a 16 x 12 m alpine
 * reading lodge with a 4.8 m ridge, a stone hearth on the north wall,
 * two east picture windows, twenty seats and snow that never stops
 * falling outside the glass.
 *
 * Everything the spec inventories is here: eight architecture assets,
 * twelve pieces of furniture and twelve kinds of prop, at the counts and
 * the dimensions pages 04 to 08 give. The asset IDs are kept in the
 * comments so a piece on screen can be traced back to the line of the
 * spec that asked for it.
 *
 * Two numbers are this build's rather than the plan's, and both are
 * recorded where they are used: the eave height, which page 03 never
 * states (it fixes only the 4.8 m ridge), and LODGE_SCALE, which is in
 * shared/rooms.ts with its reasoning.
 *
 * Like the carriage and unlike the park it is shaded rather than
 * outlined. Stacked slate and oiled spruce inside a thick ink line read
 * as a cartoon cabin; this room wants falloff across a surface, which is
 * also what lets a single hearth carry the whole west end.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.lodge;

/* ----------------------------- the shell ---------------------------- */

/** Half the lodge: 16 m east-west, 12 m north-south, inner faces. */
const IX = 8;
const IZ = 6;
/** Wall and roof thickness. */
const WT = 0.14;

/**
 * Ridge and eave.
 *
 * Page 03 gives the 4.8 m ridge and says nothing about the eave, so the
 * eave is this build's: 3.05 m. It is set by the windows rather than
 * chosen — ARCH-01 asks for 2 m of glass, and with the sill clear of the
 * 0.75 m window desks that puts the head at 2.8 m, which an eave any
 * lower would cut through. Over the 6 m half-span it leaves the roof at
 * 16 degrees and a gable deep enough to read as one from inside.
 */
const RIDGE = 4.8;
const EAVE = 3.05;
/** Where the roof plane sits above the floor, as a function of z. */
const roofY = (z: number): number => RIDGE - ((RIDGE - EAVE) * Math.abs(z)) / IZ;
/** The pitch of one slope, and the length of its rafter run. */
const PITCH = Math.atan((RIDGE - EAVE) / IZ);
const SLOPE_LEN = Math.hypot(IZ, RIDGE - EAVE);

/** ARCH-03: the timber boards stop here and the cream upper section begins. */
const WAINSCOT = 1.62;

/** ARCH-01: 2.4 x 2.0 m picture windows in the east wall, with deep reveals. */
const WIN_W = 2.4;
const WIN_H = 2.0;
const WIN_SILL = 0.8;
const WIN_TOP = WIN_SILL + WIN_H;
/**
 * One serves the window desks, one the middle of the room.
 *
 * The second is at -0.5 rather than -0.3 so its south edge keeps 0.2 m
 * of wall before the reading alcove's north cheek at z = 1.0. At -0.3
 * the two met with 2 cm between them, which is a window opening and a
 * partition sharing an edge.
 */
const WIN_Z = [-3.9, -0.5] as const;

/** The one small north window, over the cocoa station. */
const NWIN_W = 1.3;
const NWIN_H = 0.95;
const NWIN_SILL = 1.46;
/**
 * East of the cocoa station rather than over it. Over the counter the
 * window's sill at 1.46 m landed behind the station's own shelf at 1.62,
 * which is a window with a plank across it. Here it lights the
 * north-east corner, where the window desks are, from a second side.
 */
const NWIN_X = 4.6;

/** ARCH-02: the stone chimney, centred on the hearth zone's west half. */
const HEARTH_X = -5.5;
const CHIMNEY_W = 2.4;
/** Page 04: "hearth 0.55 m projection" — the stone apron into the room. */
const APRON = 0.55;
/** Page 03: "0.9 m hearth buffer". Nothing but stone inside this line. */
const FIRE_BUFFER = 0.9;
/** The firebox opening in the breast. */
const FIRE_W = 1.34;
const FIRE_H = 0.95;
const FIRE_BASE = 0.26;

/** ARCH-06: the mudroom door in the south wall, and its 1.2 m clear exit. */
const DOOR_X = -6.2;
const DOOR_W = 1.2;
const DOOR_H = 2.05;

/** ARCH-07: the reading alcove, a 1.3 m niche off the east wall. */
const ALCOVE_Z0 = 1.0;
const ALCOVE_Z1 = 3.0;
const ALCOVE_DEPTH = 1.3;
const ALCOVE_X = IX - WT / 2 - ALCOVE_DEPTH;

/**
 * ARCH-04: four exposed beams, 0.22 x 0.28 in section, spanning
 * north-south.
 *
 * Not at the even -6, -2, 2, 6 the 16 m span suggests: the chimney
 * breast occupies x -6.7 to -4.3 from the floor to the roof, and a beam
 * at -6 ran through the middle of it. They are pulled out to the walls
 * instead, which clears the stone and still reads as evenly spaced
 * overhead.
 */
const BEAM_X = [-7, -2.4, 2.4, 7] as const;

/* ----------------------------- textures ----------------------------- */

/**
 * ARCH-05: wide 22 cm spruce planks, matte oil finish.
 *
 * Four boards to the tile, with the seam and a little grain on each. The
 * tile is repeated so that one board is 0.22 m across in world units,
 * which is what makes a 16 m floor read as a floor and not as a pattern.
 */
function floorTexture(): THREE.Texture {
  const base = hex(P.floor);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const plank = s / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = shade(base, i % 2 ? 0.03 : -0.025);
      ctx.fillRect(0, i * plank, s, plank - 1);
      ctx.fillStyle = shade(base, -0.13);
      ctx.fillRect(0, i * plank + plank - 1, s, 1);
      // Oiled spruce: long soft grain, and the odd dark knot.
      for (let g = 0; g < 10; g++) {
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.04 : -0.055);
        ctx.fillRect(Math.random() * s, i * plank + 2 + Math.random() * (plank - 5), 7, 1);
      }
      if (Math.random() > 0.68) {
        ctx.fillStyle = shade(base, -0.085);
        ctx.fillRect(Math.random() * (s - 3), i * plank + plank / 2 - 1, 2, 2);
      }
    }
  });
}

/**
 * ARCH-03 lower: horizontal spruce boards, grain following the length,
 * with the visible knots page 04 asks for.
 */
function boardTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const board = s / 5;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = shade(base, i % 2 ? 0.028 : -0.022);
      ctx.fillRect(0, i * board, s, board - 1);
      // The shadow line in the lap between two boards.
      ctx.fillStyle = shade(base, -0.15);
      ctx.fillRect(0, i * board + board - 1, s, 1);
      for (let g = 0; g < 7; g++) {
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.035 : -0.045);
        ctx.fillRect(Math.random() * s, i * board + 1 + Math.random() * (board - 3), 9, 1);
      }
      // A knot: a dark eye with a ring round it.
      if (Math.random() > 0.55) {
        const kx = Math.random() * (s - 6) + 3;
        const ky = i * board + board / 2;
        ctx.fillStyle = shade(base, -0.2);
        ctx.fillRect(kx - 2, ky - 2, 4, 4);
        ctx.fillStyle = shade(base, -0.1);
        ctx.fillRect(kx - 3, ky - 3, 6, 1);
        ctx.fillRect(kx - 3, ky + 2, 6, 1);
      }
    }
  });
}

/** ARCH-03 upper: cream lime plaster between the boards and the roof. */
function creamTexture(): THREE.Texture {
  const base = hex(P.wall);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.02 : -0.028);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1);
    }
  });
}

/**
 * ARCH-02: stacked irregular slate, mortar #B3B8BA.
 *
 * Drawn as courses of blocks of varying width with a mortar gap between
 * them, the courses offset so no two joints line up. The irregularity is
 * the whole point: even courses of even blocks read as brick.
 */
/**
 * F10: the cocoa counter's worktop, as one honed slab.
 *
 * It used to borrow the chimney's slate. slateTexture draws courses with
 * mortar between them, which is what a 2.4 m stack is, and nothing like a
 * 0.7 m worktop: tiled [3, 1] across the top face the courses stretched
 * into eight long bars with gaps, and close up the counter read as a floor
 * grille rather than as stone. A slab has grain and no joints.
 */
function honedTexture(): THREE.Texture {
  const base = shade(hex(P.panel), -0.46);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.045);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
    // A little long grain, well under the contrast of a mortar course.
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = shade(base, 0.035);
      ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 6, 1);
    }
  });
}

function slateTexture(): THREE.Texture {
  const mortar = hex(P.panel);
  const stone = mute(hex(P.metal), 0.55, -0.04);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, s, s);
    const rows = 7;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      let x = -Math.random() * 20;
      while (x < s) {
        const w = 14 + Math.random() * 22;
        const inset = 1.5;
        ctx.fillStyle = shade(stone, (Math.random() - 0.5) * 0.14);
        ctx.fillRect(x + inset, r * h + inset, w - inset * 2, h - inset * 2);
        // A lit top edge and a dark underside: slate is flat and layered.
        ctx.fillStyle = shade(stone, 0.07);
        ctx.fillRect(x + inset, r * h + inset, w - inset * 2, 1);
        ctx.fillStyle = shade(stone, -0.12);
        ctx.fillRect(x + inset, r * h + h - inset - 1, w - inset * 2, 1);
        x += w;
      }
    }
  });
}

/**
 * F02 / F05: navy wool. Woven, with a visible seam and no sheen at all —
 * page 05 is explicit that the upholstery must not go glossy.
 */
function woolTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      for (let x = 0; x < s; x += 2) {
        ctx.fillStyle = shade(base, (x + y) % 4 === 0 ? 0.035 : -0.03);
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // The seam.
    ctx.fillStyle = shade(base, -0.1);
    ctx.fillRect(0, s / 2, s, 1);
  });
}

/** P02: the knit loop pattern of a wool throw, in cream or cranberry. */
function knitTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const odd = ((x / 4 + y / 4) & 1) === 1;
        ctx.fillStyle = shade(base, odd ? 0.05 : -0.05);
        ctx.fillRect(x, y, 3, 3);
        ctx.fillStyle = shade(base, odd ? -0.06 : 0.04);
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
    }
  });
}

/**
 * F12: 2.5 x 1.8 m navy and cream geometric wool rug.
 *
 * Alpine, so the geometry is chevrons and bands rather than a medallion,
 * and the cream is the room's paper token so the rug sits in the same
 * family as the blankets and the mugs.
 */
function rugTexture(): THREE.Texture {
  const navy = hex(P.textile);
  const cream = hex(P.paper);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = navy;
    ctx.fillRect(0, 0, s, s);
    // Cream border, inset.
    ctx.fillStyle = cream;
    ctx.fillRect(6, 6, s - 12, 3);
    ctx.fillRect(6, s - 9, s - 12, 3);
    ctx.fillRect(6, 6, 3, s - 12);
    ctx.fillRect(s - 9, 6, 3, s - 12);
    // Chevron bands down the middle.
    for (let band = 0; band < 3; band++) {
      const y0 = 26 + band * 28;
      ctx.fillStyle = band === 1 ? mute(hex(P.accent), 0.7, 0) : cream;
      for (let x = 14; x < s - 14; x += 10) {
        for (let k = 0; k < 5; k++) {
          ctx.fillRect(x + k, y0 + k, 2, 2);
          ctx.fillRect(x + 9 - k, y0 + k, 2, 2);
        }
      }
    }
    // Woven noise, so it is cloth and not vinyl.
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 1);
    }
  });
}

/** P06: coir. A dense mat of short fibres, in the floor's own brown. */
function coirTexture(): THREE.Texture {
  const base = mute(hex(P.floor), 0.6, -0.06);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.06 : -0.07);
      const x = Math.random() * s;
      const y = Math.random() * s;
      if (Math.random() > 0.5) ctx.fillRect(x, y, 3, 1);
      else ctx.fillRect(x, y, 1, 3);
    }
  });
}

/** P08: a shelf of mixed spines, in the three colours page 08 names. */
function spineTexture(): THREE.Texture {
  const spines = [hex(P.paper), hex(P.textile), hex(P.accent)];
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = hex(P.shadow);
    ctx.fillRect(0, 0, s, s);
    let x = 0;
    while (x < s) {
      const w = 3 + Math.floor(Math.random() * 5);
      const h = s * (0.72 + Math.random() * 0.26);
      const c = spines[Math.floor(Math.random() * spines.length)]!;
      ctx.fillStyle = shade(c, (Math.random() - 0.5) * 0.12);
      ctx.fillRect(x, s - h, w - 1, h);
      // The band near the head of the spine, where the title goes.
      ctx.fillStyle = shade(c, -0.16);
      ctx.fillRect(x, s - h + 5, w - 1, 1);
      ctx.fillRect(x, s - h + 9, w - 1, 1);
      x += w;
    }
  });
}

/**
 * A08 / P10, far band: pale mountains under a soft blue twilight.
 *
 * Two ridges of rock and snow, hazed back towards the sky token, with the
 * dusk gradient behind them. Unlit, because it is twenty metres outside
 * in its own weather.
 */
function mountainTexture(): THREE.Texture {
  return canvasTex(512, (ctx, s) => {
    const sky = ctx.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, shade(hex(P.sky), -0.16));
    sky.addColorStop(0.55, hex(P.sky));
    sky.addColorStop(1, shade(hex(P.cool), -0.03));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s);

    /**
     * One ridge line, drawn twice: the snow silhouette, then the rock
     * pushed down by the depth of the snow.
     *
     * The first version capped each column with its own little rectangle,
     * which at 256 across made every peak a flight of stairs -- the shot
     * read as a grey city skyline rather than a mountain. Two polygons off
     * one point list give a cap that follows the slope exactly, and the
     * cap depth breathes so snow lies deeper in the hollows than on the
     * windward faces.
     */
    const ridge = (
      yTop: number,
      amp: number,
      body: string,
      cap: string,
      snow: number,
      seed: number
    ): void => {
      const pts: number[] = [];
      const STEP = 2;
      for (let x = 0; x <= s; x += STEP) {
        const u = x / s;
        // Sharp peaks, not rolling hills: a folded triangle wave under two
        // slow sines, so the skyline has summits and cols rather than a
        // single even sway.
        const fold = Math.abs(((u * 3.1 + seed) % 1) - 0.5) * 2;
        pts.push(
          yTop -
            (1 - fold) * amp * 0.85 +
            Math.sin(x * 0.0061 + seed * 5) * amp * 0.55 +
            Math.sin(x * 0.019 + seed * 2) * amp * 0.22
        );
      }
      const fill = (off: (i: number) => number, colour: string): void => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, s);
        pts.forEach((y, i) => ctx.lineTo(i * STEP, y + off(i)));
        ctx.lineTo(s, s);
        ctx.closePath();
        ctx.fill();
      };
      fill(() => 0, cap);
      fill((i) => snow * (0.6 + 0.4 * Math.sin(i * 0.05 + seed)), body);
    };

    // Three bands, each hazed harder towards the sky token the further out
    // it is. Twenty kilometres of dusk air is the only thing separating
    // these from the slate on the chimney, and it has to do all the work.
    ridge(s * 0.44, 46, mute(hex(P.shadow), 0.3, 0.4), mute(hex(P.cool), 0.35, 0.08), 7, 0.0);
    ridge(s * 0.55, 38, mute(hex(P.shadow), 0.35, 0.3), mute(hex(P.cool), 0.4, 0.04), 11, 0.37);
    ridge(s * 0.7, 26, mute(hex(P.shadow), 0.42, 0.21), mute(hex(P.cool), 0.45, -0.01), 9, 0.81);
  });
}

/**
 * P10, mid band: snow-covered pines on the near ridge, with the ground
 * they stand in. Transparent above the treeline so the mountains show.
 */
function pineTexture(): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const snow = mute(hex(P.cool), 0.5, 0.0);
    // The snow field the trees stand in.
    ctx.fillStyle = snow;
    ctx.fillRect(0, s * 0.74, s, s * 0.26);
    ctx.fillStyle = shade(snow, -0.05);
    for (let i = 0; i < 40; i++) {
      ctx.fillRect(Math.random() * s, s * 0.74 + Math.random() * s * 0.24, 10 + Math.random() * 20, 2);
    }
    // Pines: a dark trunk, three or four tiers, snow sitting on each tier.
    const dark = mute(hex(P.leaf), 0.8, -0.1);
    for (let i = 0; i < 26; i++) {
      const x = 4 + i * 10 + (Math.random() - 0.5) * 7;
      const foot = s * 0.76 + (Math.random() - 0.5) * 10;
      const h = 34 + Math.random() * 30;
      ctx.fillStyle = mute(hex(P.wood), 0.6, -0.06);
      ctx.fillRect(x - 1, foot - h * 0.2, 3, h * 0.2);
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const w = (12 + Math.random() * 4) * (1 - t * 0.21);
        const ty = foot - h * 0.2 - t * (h * 0.21);
        ctx.fillStyle = shade(dark, t * 0.015);
        ctx.fillRect(x - w / 2, ty - h * 0.24, w, h * 0.25);
        // "Snow remains attached" — a cap on the upper face of each tier.
        ctx.fillStyle = mute(hex(P.cool), 0.35, 0.02);
        ctx.fillRect(x - w / 2, ty - h * 0.24, w, 2.5);
      }
    }
  });
}

/**
 * P11 / the exterior boundary: the snow field itself, with the distant
 * path page 04 asks for trodden across it.
 */
function snowGroundTexture(): THREE.Texture {
  const snow = mute(hex(P.cool), 0.45, 0.01);
  return canvasTex(256, (ctx, s) => {
    ctx.fillStyle = snow;
    ctx.fillRect(0, 0, s, s);
    // Drifts: long soft shadows in the hollows.
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = shade(snow, Math.random() > 0.5 ? 0.03 : -0.045);
      ctx.fillRect(Math.random() * s, Math.random() * s, 16 + Math.random() * 40, 2 + Math.random() * 3);
    }
    // The path: a trodden band, greyer and flatter than the drifts.
    ctx.fillStyle = mute(hex(P.panel), 0.5, 0.08);
    for (let y = 0; y < s; y += 2) {
      const x = s * 0.5 + Math.sin(y * 0.03) * 26 + Math.sin(y * 0.011) * 14;
      ctx.fillRect(x - 11, y, 22, 2);
    }
    for (let i = 0; i < 70; i++) {
      const y = Math.random() * s;
      const x = s * 0.5 + Math.sin(y * 0.03) * 26 + Math.sin(y * 0.011) * 14;
      ctx.fillStyle = shade(mute(hex(P.panel), 0.5, 0.08), -0.06);
      ctx.fillRect(x - 8 + Math.random() * 16, y, 3, 2);
    }
  });
}

/**
 * A01: one soft flake, so the snow is round rather than square.
 *
 * Drawn as concentric discs rather than with a radial gradient. Every
 * other texture in this room is drawn a pixel at a time, and the one
 * gradient was also the one thing the room could not be built without a
 * browser for — the acceptance test builds the lodge against a canvas
 * stub, and `createRadialGradient` is not in it.
 */
function flakeTexture(): THREE.Texture {
  const t = canvasTex(16, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const c = s / 2;
    for (let r = c; r >= 1; r -= 1) {
      const a = Math.pow(1 - (r - 1) / c, 1.7) * 0.5;
      ctx.fillStyle = `rgba(244,250,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * A09: window condensation — a frosted edge gradient, clear in the middle.
 *
 * Page 12 asks for 8-12% at the edge and a clear central view, varying
 * slowly. The variation is done by fading the sheet's opacity, not by
 * redrawing the texture.
 */
function frostTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    // Square bands rather than a radial gradient: a pane is a rectangle,
    // so frost creeping in from its edges is a frame, not a circle. Each
    // band covers its own ring, so the alpha is the band's own and the
    // middle of the window stays clear, as page 12 requires.
    const c = s / 2;
    const BANDS = 24;
    for (let i = 0; i < BANDS; i++) {
      const o = c * (0.3 + (0.7 * i) / BANDS);
      const q = c * (0.3 + (0.7 * (i + 1)) / BANDS);
      ctx.fillStyle = `rgba(226,240,250,${Math.pow(i / (BANDS - 1), 1.8).toFixed(3)})`;
      ctx.fillRect(c - q, c - q, q * 2, q - o);
      ctx.fillRect(c - q, c + o, q * 2, q - o);
      ctx.fillRect(c - q, c - o, q - o, o * 2);
      ctx.fillRect(c + o, c - o, q - o, o * 2);
    }
    // Crystals creeping in from the corners.
    for (let i = 0; i < 150; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const edge = Math.max(Math.abs(x - s / 2), Math.abs(y - s / 2)) / (s / 2);
      if (edge < 0.52) continue;
      ctx.fillStyle = `rgba(240,248,254,${0.1 + Math.random() * 0.3 * edge})`;
      ctx.fillRect(x, y, 1 + Math.random() * 3, 1);
    }
  });
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ------------------------------- room ------------------------------- */

export function buildLodge(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Floors, glass, snow and the landscape: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /** Shell panels the camera fades when it is looking through them. */
  const shell: THREE.Object3D[] = [];
  /** A09: the frosted edge on each pane, each breathing on its own clock. */
  const frosts: { mat: THREE.MeshBasicMaterial; period: number; phase: number }[] = [];
  /** A02: the flame shapes, reshuffled on their own 12 fps clock. */
  const flames: { core: THREE.Mesh; tip: THREE.Mesh; phase: number }[] = [];
  /** A02: the embers inside the guard, and A03: the light they throw. */
  let ember: { points: THREE.Points; base: number; x: number; z: number } | null = null;
  let fire: THREE.PointLight | null = null;
  /** A01: the two snow layers, each over its own patch of outside. */
  const snowfall: { points: THREE.Points; fall: number; drift: number; top: number; floor: number }[] = [];
  /** A04: the pine ridge, swaying 1-3 degrees on a long period. */
  const branches: { mesh: THREE.Object3D; phase: number; amp: number }[] = [];
  /** A05: where the kettle stands, for the steam the gameplay pass adds. */
  let kettleAt: [number, number, number] = [0, 1, 0];

  const lamp = theme.light.lantern;

  /**
   * A light's colour, made usable.
   *
   * A point light's colour multiplies its intensity, so a surface colour
   * handed to a lamp is a dim lamp rather than a warm one. This keeps the
   * hue the palette asked for and lifts only the brightness.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.72, hsl.l));
  };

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
   * The material's colour is left white on purpose. Every texture above is
   * already drawn in its own palette token, and three multiplies map by
   * colour — so passing the token again squares it, and #344C68 wool came
   * out as black upholstery. The token is still taken as an argument
   * because it is what the piece is made of, but it is not multiplied in.
   */
  const panel = (
    w: number,
    h: number,
    d: number,
    tex: THREE.Texture,
    _color: number,
    x: number,
    y: number,
    z: number,
    repeat: [number, number]
  ): THREE.Mesh => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(repeat[0], repeat[1]);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      surface({ map: t, color: 0xffffff })
    );
    mesh.position.set(x, y, z);
    return mesh;
  };

  const floorTex = floorTexture();
  const boardTex = boardTexture(P.wood2);
  const darkBoardTex = boardTexture(P.wood);
  const creamTex = creamTexture();
  const slateTex = slateTexture();
  const honedTex = honedTexture();
  const navyTex = woolTexture(P.textile);
  const cranberryTex = woolTexture(P.accent);
  const rugTex = rugTexture();
  const coirTex = coirTexture();
  const spineTex = spineTexture();

  /* -------------------------- ARCH-05 floor --------------------------- */

  {
    const t = floorTex.clone();
    t.needsUpdate = true;
    // Four boards to the tile at 0.22 m a board: 16 m of floor is 18.2
    // repeats across, and the boards run east-west with the long axis.
    t.repeat.set(IX * 2 * 0.28, (IZ * 2) / (0.22 * 4));
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(IX * 2, IZ * 2),
      matte({ map: t, color: 0xffffff })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    group.add(floor);
    flat.push(floor);

    // Page 04: "no snow or puddles beyond entry mat". So the only thing
    // on the boards is the traffic lane worn between the door, the table
    // and the windows — a shade darker, nothing more.
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, IZ * 2 - 1.2),
      matte({ color: shade(hex(P.floor), -0.03) })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(-3, 0.005, 0.2);
    group.add(lane);
    flat.push(lane);
    const lane2 = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 1.4),
      matte({ color: shade(hex(P.floor), -0.03) })
    );
    lane2.rotation.x = -Math.PI / 2;
    lane2.position.set(1.4, 0.005, 3.1);
    group.add(lane2);
    flat.push(lane2);
  }

  /* --------------------- ARCH-03 walls, by elevation ------------------ */

  /**
   * One run of wall, as the spec builds it: horizontal spruce boards up
   * to the wainscot line, cream lime plaster above, a dark skirting where
   * it meets the floor and a timber capping rail on the join.
   *
   * `along` is the axis the run lies on, so the same function draws the
   * north and south elevations (running in x) and the east and west ones
   * (running in z).
   */
  const wallRun = (
    along: 'x' | 'z',
    /** Centre of the run on its own axis, and how long it is. */
    centre: number,
    length: number,
    /** The fixed coordinate: z for a north/south wall, x for east/west. */
    fixed: number,
    /** Which way the room is from the wall: -1 or +1 on the fixed axis. */
    inward: 1 | -1,
    /** Bottom and top of this piece of wall. */
    y0: number,
    y1: number,
    opts: { skirting?: boolean; rail?: boolean } = {}
  ): void => {
    const h = y1 - y0;
    if (h < 0.01 || length < 0.01) return;
    const size = (w: number, d: number): [number, number] =>
      along === 'x' ? [w, d] : [d, w];

    // Boards below the wainscot line.
    const lowTop = Math.min(y1, WAINSCOT);
    if (lowTop > y0) {
      const lh = lowTop - y0;
      const [w, d] = size(length, WT);
      const piece = panel(
        w,
        lh,
        d,
        boardTex,
        P.wood2,
        along === 'x' ? centre : fixed,
        y0 + lh / 2,
        along === 'x' ? fixed : centre,
        [Math.max(1, length / 2.2), Math.max(1, lh / 1.1)]
      );
      group.add(piece);
      shell.push(piece);
    }
    // Cream plaster above it.
    const upBottom = Math.max(y0, WAINSCOT);
    if (y1 > upBottom) {
      const uh = y1 - upBottom;
      const [w, d] = size(length, WT);
      const piece = panel(
        w,
        uh,
        d,
        creamTex,
        P.wall,
        along === 'x' ? centre : fixed,
        upBottom + uh / 2,
        along === 'x' ? fixed : centre,
        [Math.max(1, length / 2), Math.max(1, uh / 2)]
      );
      group.add(piece);
      shell.push(piece);
    }
    // The capping rail on the join, and the skirting at the floor.
    /*
     * Both of these stand proud of the wall, which is the whole point of a
     * skirting board -- and `inward` is the direction the room is in, so
     * the offset is PLUS inward, not minus.
     *
     * With minus, a 0.18-deep skirting centred 0.02 back from the middle of
     * a 0.14 wall finished exactly on the wall's inner face. Two coplanar
     * surfaces, so the depth buffer picked one per pixel per frame and the
     * junction flickered as a dashed black line the length of every wall.
     * Dark enough, in the shadow token, to read as a hole in the room.
     */
    if (opts.rail !== false && y0 < WAINSCOT && y1 > WAINSCOT) {
      const [w, d] = size(length, WT + 0.08);
      group.add(
        b(
          w,
          0.07,
          d,
          P.wood,
          along === 'x' ? centre : fixed + inward * 0.03,
          WAINSCOT + 0.035,
          along === 'x' ? fixed + inward * 0.03 : centre
        )
      );
    }
    if (opts.skirting !== false && y0 < 0.02) {
      const [w, d] = size(length, WT + 0.08);
      group.add(
        b(
          w,
          0.11,
          d,
          // Dark timber, not the shadow token. Shadow is #283440, a near
          // black navy, and a 23 m line of it where the floor meets the
          // wall reads as a gap rather than as joinery.
          shade(hex(P.wood), -0.05),
          along === 'x' ? centre : fixed + inward * 0.03,
          0.055,
          along === 'x' ? fixed + inward * 0.03 : centre
        )
      );
    }
  };

  /**
   * The pieces of a wall left over once its openings are taken out.
   *
   * A wall with a hole in it is not one panel with a hole — it is a band
   * under the sill, a band over the head, and a pier between each pair of
   * openings. That keeps every edge a real edge, which is what gives the
   * picture windows their deep reveals.
   */
  const pierce = (
    along: 'x' | 'z',
    from: number,
    to: number,
    fixed: number,
    inward: 1 | -1,
    top: number | ((at: number) => number),
    openings: { a: number; b: number; sill: number; head: number }[]
  ): void => {
    const topAt = (at: number): number => (typeof top === 'number' ? top : top(at));
    const sorted = [...openings].sort((p, q) => p.a - q.a);
    let cursor = from;
    for (const o of sorted) {
      if (o.a > cursor) {
        // Full-height pier between the last opening and this one. A sloping
        // top is cut into 0.4 m steps; on a gable wall the triangle above
        // the eave is a separate extruded piece, so these never slope.
        wallRun(along, (cursor + o.a) / 2, o.a - cursor, fixed, inward, 0, topAt((cursor + o.a) / 2));
      }
      const w = o.b - o.a;
      const c = (o.a + o.b) / 2;
      if (o.sill > 0) wallRun(along, c, w, fixed, inward, 0, o.sill);
      const head = topAt(c);
      if (head > o.head) wallRun(along, c, w, fixed, inward, o.head, head, { skirting: false });
      cursor = o.b;
    }
    if (cursor < to) {
      wallRun(along, (cursor + to) / 2, to - cursor, fixed, inward, 0, topAt((cursor + to) / 2));
    }
  };

  /* ------------------- ARCH-01 windows, ARCH-03 walls ----------------- */

  /**
   * ARCH-01: one picture window — deep timber reveal, double glazing, a
   * sill inside and the P11 snow lip and icicles outside.
   *
   * `axis` is the wall it is in: 'e' for the east gable, 'n' for the
   * small north window. Everything else is the same recipe at a
   * different size, which is what makes them read as one window family.
   */
  const windowAt = (
    axis: 'e' | 'n',
    at: number,
    w: number,
    h: number,
    sill: number
  ): void => {
    const east = axis === 'e';
    const fixed = east ? IX : -IZ;
    /** Which way is out. */
    const out = east ? 1 : -1;
    const cy = sill + h / 2;
    const pos = (along: number, y: number, depth: number): [number, number, number] =>
      east ? [fixed + out * depth, y, along] : [along, y, fixed + out * depth];
    const span = (along: number, cross: number, depth: number): [number, number, number] =>
      east ? [depth, cross, along] : [along, cross, depth];

    /** The deep reveal: four timber linings round the opening. */
    const REVEAL = 0.3;
    const lining = (
      alongC: number,
      yC: number,
      alongW: number,
      yH: number
    ): void => {
      const [sw, sh, sd] = span(alongW, yH, REVEAL + WT);
      const [px, py, pz] = pos(alongC, yC, -out * (REVEAL - WT) / 2);
      group.add(b(sw, sh, sd, P.wood2, px, py, pz));
    };
    lining(at, sill - 0.04, w + 0.3, 0.08);
    lining(at, sill + h + 0.05, w + 0.3, 0.1);
    lining(at - w / 2 - 0.07, cy, 0.14, h + 0.1);
    lining(at + w / 2 + 0.07, cy, 0.14, h + 0.1);

    // The dark outer casing the trim colour asks for, flush with the wall.
    const casing = (
      alongC: number,
      yC: number,
      alongW: number,
      yH: number
    ): void => {
      const [sw, sh, sd] = span(alongW, yH, 0.07);
      const [px, py, pz] = pos(alongC, yC, out * 0.05);
      group.add(b(sw, sh, sd, P.shadow, px, py, pz));
    };
    casing(at, sill - 0.09, w + 0.4, 0.1);
    casing(at, sill + h + 0.11, w + 0.4, 0.12);
    casing(at - w / 2 - 0.13, cy + 0.02, 0.1, h + 0.34);
    casing(at + w / 2 + 0.13, cy + 0.02, 0.1, h + 0.34);

    // Double glazing: two panes with air between, the inner one catching
    // a little more of the room than the outer.
    for (const [depth, opacity] of [
      [-out * 0.02, 0.15],
      [out * 0.05, 0.1],
    ] as const) {
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          color: P.cool,
          transparent: true,
          opacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const [px, py, pz] = pos(at, cy, depth);
      glass.position.set(px, py, pz);
      if (east) glass.rotation.y = Math.PI / 2;
      group.add(glass);
      flat.push(glass);
    }

    // A09: the frosted edge, on the inside face. Its opacity drifts.
    {
      const tex = frostTexture();
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.02, h - 0.02),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const [px, py, pz] = pos(at, cy, -out * 0.035);
      sheet.position.set(px, py, pz);
      if (east) sheet.rotation.y = Math.PI / 2;
      group.add(sheet);
      flat.push(sheet);
      frosts.push({
        mat: sheet.material as THREE.MeshBasicMaterial,
        // Page 12: 8-12%, varying over 20-40 s. Each window gets its own
        // period and phase, so they do not breathe in unison.
        period: 20 + Math.random() * 20,
        phase: Math.random() * 6.28,
      });
    }

    // Glazing bars: one mullion, one transom, in the window's own timber.
    {
      const [mw, mh, md] = span(0.07, h, 0.06);
      const [mx, my, mz] = pos(at, cy, -out * 0.01);
      group.add(b(mw, mh, md, P.wood2, mx, my, mz));
      const [tw, th, td] = span(w, 0.07, 0.06);
      const [tx, ty, tz] = pos(at, sill + h * 0.62, -out * 0.01);
      group.add(b(tw, th, td, P.wood2, tx, ty, tz));
    }

    // The inside sill: a timber shelf a prop can stand on.
    {
      const [sw, sh, sd] = span(w + 0.3, 0.05, 0.26);
      const [sx, sy, sz] = pos(at, sill - 0.03, -out * 0.17);
      group.add(b(sw, sh, sd, P.wood, sx, sy, sz));
    }

    /**
     * P11: the snowy sill, outside only.
     *
     * Page 08 is explicit — "exterior snow lip, icicles only outside; no
     * interior icicles or snowdrifts" — so every piece below sits beyond
     * the glass, and nothing drawn here crosses back into the room.
     */
    {
      const [lw, lh, ld] = span(w + 0.36, 0.1, 0.4);
      const [lx, ly, lz] = pos(at, sill - 0.02, out * 0.24);
      group.add(b(lw, lh, ld, mute(hex(P.cool), 0.4, 0.02), lx, ly, lz));
      // A drift piled against the glass, deeper at the corners.
      const drift: Piece[] = [];
      for (let i = 0; i < 7; i++) {
        const o = (i / 6 - 0.5) * (w + 0.2);
        const edge = Math.abs(i / 6 - 0.5) * 2;
        const [dw, dh, dd] = span(w / 6, 0.05 + edge * 0.09, 0.3);
        const [dx, dy, dz] = pos(at + o, sill + 0.04 + edge * 0.04, out * 0.2);
        drift.push({ w: dw, h: dh, d: dd, x: dx, y: dy, z: dz });
      }
      scatter(group, mute(hex(P.paper), 0.3, 0.0), drift);
      // Icicles off the head of the opening, longest in the middle.
      const spikes: Piece[] = [];
      for (let i = 0; i < 9; i++) {
        const o = (i / 8 - 0.5) * (w + 0.1);
        const len = 0.1 + Math.abs(Math.sin(i * 2.1)) * 0.26;
        const [sw2, sh2, sd2] = span(0.045, len, 0.045);
        const [sx2, sy2, sz2] = pos(at + o, sill + h + 0.14 - len / 2, out * 0.14);
        spikes.push({ w: sw2, h: sh2, d: sd2, x: sx2, y: sy2, z: sz2 });
      }
      scatter(group, mute(hex(P.cool), 0.6, 0.06), spikes);
    }
  };

  /** North elevation: the chimney breast, the small window, boards between. */
  pierce('x', -IX, IX, -IZ, 1, EAVE, [
    // The chimney is stone from floor to roof, so the timber wall stops
    // either side of it and the slate carries the elevation across.
    { a: HEARTH_X - CHIMNEY_W / 2, b: HEARTH_X + CHIMNEY_W / 2, sill: 0, head: EAVE },
    { a: NWIN_X - NWIN_W / 2, b: NWIN_X + NWIN_W / 2, sill: NWIN_SILL, head: NWIN_SILL + NWIN_H },
  ]);
  add(0, EAVE / 2, -IZ - 0.12, IX * 2, EAVE, 0.3);

  /** South elevation: the mudroom's double door, boards everywhere else. */
  pierce('x', -IX, IX, IZ, -1, EAVE, [
    { a: DOOR_X - DOOR_W / 2, b: DOOR_X + DOOR_W / 2, sill: 0, head: DOOR_H },
  ]);
  add(0, EAVE / 2, IZ + 0.12, IX * 2, EAVE, 0.3);

  /** East elevation: the two picture windows, up to the eave line. */
  pierce(
    'z',
    -IZ,
    IZ,
    IX,
    -1,
    EAVE,
    WIN_Z.map((cz) => ({
      a: cz - WIN_W / 2,
      b: cz + WIN_W / 2,
      sill: WIN_SILL,
      head: WIN_TOP,
    }))
  );
  // The stretch between the alcove's two cheeks is built like the rest of
  // the elevation and then upholstered over, which is what a padded niche
  // in a timber wall actually is.
  add(IX + 0.12, EAVE / 2, 0, 0.3, EAVE, IZ * 2);

  /** West elevation: solid, with the bookshelves and the coats on it. */
  pierce('z', -IZ, IZ, -IX, 1, EAVE, []);
  add(-IX - 0.12, EAVE / 2, 0, 0.3, EAVE, IZ * 2);

  for (const cz of WIN_Z) windowAt('e', cz, WIN_W, WIN_H, WIN_SILL);
  windowAt('n', NWIN_X, NWIN_W, NWIN_H, NWIN_SILL);

  /* ------------------- ARCH-04 roof, gables and beams ----------------- */

  /**
   * The gable above the eave, in the same horizontal boards as the wall
   * below it, each course cut to the triangle.
   *
   * Courses rather than one extruded triangle because the lodge is clad
   * in boards and a smooth sloping panel at the top of a boarded wall
   * reads as a different building. Eight courses of 0.22 m, which is the
   * same board the floor is laid in.
   */
  const gable = (side: 1 | -1): void => {
    const x = side * IX;
    const COURSE = 0.22;
    const n = Math.ceil((RIDGE - EAVE) / COURSE);
    for (let i = 0; i < n; i++) {
      const y0 = EAVE + i * COURSE;
      const y1 = Math.min(RIDGE, y0 + COURSE);
      // The triangle narrows with height; take the wider (lower) edge so
      // the courses overlap rather than leave slots of daylight.
      const half = (IZ * (RIDGE - y0)) / (RIDGE - EAVE);
      if (half < 0.05) continue;
      const piece = panel(
        WT,
        y1 - y0,
        half * 2,
        boardTex,
        P.wood2,
        x,
        (y0 + y1) / 2,
        0,
        [1, Math.max(1, half)]
      );
      group.add(piece);
      shell.push(piece);
    }
    // The barge board down each rake, and the apex finial a lodge gable has.
    for (const sz of [-1, 1] as const) {
      const rake = b(
        WT + 0.09,
        0.17,
        Math.hypot(IZ, RIDGE - EAVE),
        P.wood,
        x,
        (EAVE + RIDGE) / 2,
        (sz * IZ) / 2
      );
      rake.rotation.x = sz * -Math.atan((RIDGE - EAVE) / IZ);
      group.add(rake);
      shell.push(rake);
    }
    group.add(b(0.18, 0.4, 0.18, P.wood, x, RIDGE - 0.1, 0));
  };
  gable(-1);
  gable(1);

  /**
   * The roof: two planked slopes meeting at the ridge, with the eave
   * overhang a snow roof needs to throw the melt clear of the walls.
   */
  {
    const OVER = 0.55;
    for (const side of [-1, 1] as const) {
      const depth = SLOPE_LEN + OVER;
      const slab = panel(
        IX * 2 + 0.5,
        0.11,
        depth,
        boardTex,
        P.wood2,
        0,
        (RIDGE + EAVE) / 2 - (OVER / 2) * Math.sin(PITCH),
        side * ((IZ / 2) + (OVER / 2) * Math.cos(PITCH)),
        [IX * 2, Math.max(1, depth / 1.6)]
      );
      slab.rotation.x = side * PITCH;
      group.add(slab);
      shell.push(slab);

      // Rafters on the underside, every 2 m. The ceiling is boarded, so
      // these are what give it the depth a flat soffit does not have.
      for (let i = 0; i < 9; i++) {
        const rx = -IX + 0.6 + i * ((IX * 2 - 1.2) / 8);
        // Offset along the roof's own normal by half the deck plus half
        // the rafter, so it sits under the boards rather than in them.
        const raf = b(
          0.1,
          0.14,
          SLOPE_LEN,
          P.wood,
          rx,
          (RIDGE + EAVE) / 2 - 0.125 * Math.cos(PITCH),
          side * (IZ / 2 - 0.125 * Math.sin(PITCH))
        );
        raf.rotation.x = side * PITCH;
        group.add(raf);
        shell.push(raf);
      }
    }

    // The ridge beam the two slopes land on.
    const ridgeBeam = b(IX * 2, 0.26, 0.3, P.wood, 0, RIDGE - 0.2, 0);
    group.add(ridgeBeam);
    shell.push(ridgeBeam);
  }

  /**
   * ARCH-04: the four exposed beams, 0.22 x 0.28 in section, spanning the
   * 12 m north to south at the eave line, with a king post from each up
   * to the ridge. Pale timber, as page 04 asks.
   */
  for (const bx of BEAM_X) {
    const beam = b(0.22, 0.28, IZ * 2, P.wood2, bx, EAVE - 0.14, 0);
    group.add(beam);
    shell.push(beam);
    // The iron strap over the beam at each wall plate, and the king post.
    for (const sz of [-1, 1] as const) {
      group.add(b(0.26, 0.1, 0.1, P.metal, bx, EAVE - 0.14, sz * (IZ - 0.25)));
    }
    const post = b(0.17, RIDGE - EAVE - 0.06, 0.17, P.wood2, bx, (EAVE + RIDGE) / 2 - 0.1, 0);
    group.add(post);
    shell.push(post);
    // Braces off the king post, which is what makes a truss read as a truss.
    for (const sz of [-1, 1] as const) {
      const brace = b(0.12, 0.1, 1.5, P.wood2, bx, EAVE + 0.44, sz * 0.72);
      brace.rotation.x = sz * -0.82;
      group.add(brace);
    }
  }

  /* -------------- ARCH-02 chimney, ARCH-08 guard, A02 fire ------------ */

  /** Inner face of the north wall, and the front of the breast. */
  const WALL_N = -IZ + WT / 2;
  const BREAST_Z = WALL_N + APRON;
  /** The stone apron on the floor, and where the fire buffer ends. */
  const APRON_Z = WALL_N + APRON * 2;
  const BUFFER_Z = APRON_Z + FIRE_BUFFER;

  {
    const cx = HEARTH_X;
    const half = CHIMNEY_W / 2;
    const stone = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      rep: [number, number]
    ): void => {
      const piece = panel(w, h, d, slateTex, P.panel, x, y, z, rep);
      group.add(piece);
      shell.push(piece);
    };

    // The two piers either side of the firebox, the band under it and the
    // mass above the lintel, all in the one stacked slate.
    const pierW = half - FIRE_W / 2;
    for (const sx of [-1, 1] as const) {
      stone(
        pierW,
        FIRE_BASE + FIRE_H,
        APRON,
        cx + sx * (FIRE_W / 2 + pierW / 2),
        (FIRE_BASE + FIRE_H) / 2,
        WALL_N + APRON / 2,
        [1, 2]
      );
    }
    stone(FIRE_W, FIRE_BASE, APRON, cx, FIRE_BASE / 2, WALL_N + APRON / 2, [1, 1]);
    stone(
      CHIMNEY_W,
      EAVE - (FIRE_BASE + FIRE_H),
      APRON,
      cx,
      (FIRE_BASE + FIRE_H + EAVE) / 2,
      WALL_N + APRON / 2,
      [2, 2]
    );
    // The back of the firebox, and the flue mass carrying on up the wall.
    stone(CHIMNEY_W, EAVE, WT, cx, EAVE / 2, WALL_N - WT / 2, [2, 3]);

    // The stack: narrower above the eave, out through the roof, with the
    // flashing collar and a snow cap on top.
    stone(1.5, 2.9, 1.0, cx, EAVE + 1.4, WALL_N + 0.42, [1, 2]);
    group.add(b(1.9, 0.09, 1.34, P.metal, cx, roofY(WALL_N + 0.42) + 0.14, WALL_N + 0.42));
    group.add(b(1.72, 0.14, 1.2, P.shadow, cx, EAVE + 2.88, WALL_N + 0.42));
    group.add(
      b(1.78, 0.14, 1.26, mute(hex(P.paper), 0.3, 0.0), cx, EAVE + 2.99, WALL_N + 0.42)
    );

    // ARCH-08: the solid stone apron, flush with the boards so nobody
    // trips on it, and wide enough that nothing dropped lands on timber.
    const apron = panel(
      CHIMNEY_W + 0.4,
      0.06,
      APRON * 2,
      slateTex,
      P.panel,
      cx,
      0.03,
      WALL_N + APRON,
      [2, 1]
    );
    group.add(apron);
    flat.push(apron);
    group.add(b(CHIMNEY_W + 0.46, 0.08, 0.07, P.shadow, cx, 0.04, APRON_Z));

    // The timber lintel over the opening and the mantel shelf above it.
    group.add(b(FIRE_W + 0.3, 0.17, APRON + 0.04, P.wood, cx, FIRE_BASE + FIRE_H + 0.085, WALL_N + APRON / 2));
    group.add(b(FIRE_W + 0.34, 0.03, APRON + 0.06, P.metal, cx, FIRE_BASE + FIRE_H + 0.17, WALL_N + APRON / 2));
    group.add(b(CHIMNEY_W + 0.16, 0.14, APRON + 0.22, P.wood, cx, 1.52, WALL_N + APRON / 2 + 0.06));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.12, 0.26, 0.2, P.wood, cx + sx * (half - 0.14), 1.32, BREAST_Z + 0.02));
    }

    // Inside the firebox: soot-dark walls and an iron grate on the base.
    group.add(b(FIRE_W, FIRE_H, 0.05, P.shadow, cx, FIRE_BASE + FIRE_H / 2, WALL_N + 0.03));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.05, FIRE_H, APRON, P.shadow, cx + sx * FIRE_W / 2, FIRE_BASE + FIRE_H / 2, WALL_N + APRON / 2));
    }
    group.add(b(FIRE_W, 0.04, APRON, P.shadow, cx, FIRE_BASE + FIRE_H - 0.02, WALL_N + APRON / 2));
    const grate: Piece[] = [];
    for (let i = 0; i < 7; i++) {
      grate.push({ w: 0.04, h: 0.04, d: 0.42, x: cx - 0.36 + i * 0.12, y: FIRE_BASE + 0.08, z: WALL_N + 0.28 });
    }
    for (const sx of [-1, 1] as const) {
      grate.push({ w: 0.05, h: 0.14, d: 0.05, x: cx + sx * 0.4, y: FIRE_BASE + 0.05, z: WALL_N + 0.12 });
      grate.push({ w: 0.05, h: 0.14, d: 0.05, x: cx + sx * 0.4, y: FIRE_BASE + 0.05, z: WALL_N + 0.44 });
    }
    scatter(group, P.shadow, grate);

    /* P01: three split logs on the grate, bark #674A38 and cut ends #C09B72 */
    for (let i = 0; i < 3; i++) {
      const lx = cx - 0.22 + i * 0.22;
      const ly = FIRE_BASE + 0.17 + (i === 1 ? 0.12 : 0);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.6, 8), m(P.wood));
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i - 1) * 0.18;
      log.position.set(lx, ly, WALL_N + 0.28 + (i === 1 ? -0.04 : 0.04));
      group.add(log);
      for (const sx of [-1, 1] as const) {
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.02, 8), m(P.wood2));
        end.rotation.z = Math.PI / 2;
        end.position.set(lx + sx * 0.3 * Math.cos((i - 1) * 0.18), ly, WALL_N + 0.28);
        group.add(end);
      }
    }

    /**
     * A02: the fire itself.
     *
     * Seven flame shapes with an orange core and cream tips, reshuffled
     * twelve times a second between 0.85 and 1.1 scale — the 10-14 fps
     * page 11 asks for, done on a clock rather than per frame so it
     * looks the same at 30 fps on a phone as at 60 on a desktop.
     *
     * The colours are the palette's warm and paper tokens. The spec's
     * own rule is to take the closest existing role rather than invent a
     * shade, and fire is light emission, which is what WARM is for.
     */
    const flameMat = new THREE.MeshBasicMaterial({ color: tint(P.warm) });
    const tipMat = new THREE.MeshBasicMaterial({ color: P.paper, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 7; i++) {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.11), flameMat);
      core.position.set(cx - 0.3 + i * 0.1, FIRE_BASE + 0.26, WALL_N + 0.28);
      group.add(core);
      flat.push(core);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), tipMat);
      tip.position.set(core.position.x, core.position.y + 0.16, core.position.z);
      group.add(tip);
      flat.push(tip);
      flames.push({ core, tip, phase: Math.random() * 6.28 });
    }

    // Embers: 3-6 a second, inside the guard and no further.
    const EMBERS = 18;
    const emberPos = new Float32Array(EMBERS * 3);
    for (let i = 0; i < EMBERS; i++) {
      emberPos[i * 3] = cx + (Math.random() - 0.5) * 0.7;
      emberPos[i * 3 + 1] = FIRE_BASE + Math.random() * 0.8;
      emberPos[i * 3 + 2] = WALL_N + 0.2 + Math.random() * 0.2;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const embers = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        color: tint(P.warm),
        size: 0.035,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    group.add(embers);
    flat.push(embers);
    ember = { points: embers, base: FIRE_BASE, x: cx, z: WALL_N + 0.3 };

    /**
     * ARCH-08: the hearth guard, a dark iron mesh standing in front of
     * the grate. It is also the thing that keeps a seat out of the fire:
     * nothing is placed between it and the stone.
     */
    // Standing clear of the breast, not buried in it: the room is at
    // z > BREAST_Z, so the guard goes in front of that face.
    const GUARD_Z = BREAST_Z + 0.06;
    const mesh: Piece[] = [];
    for (let i = 0; i <= 14; i++) {
      mesh.push({ w: 0.016, h: 0.74, d: 0.016, x: cx - 0.6 + i * (1.2 / 14), y: FIRE_BASE + 0.38, z: GUARD_Z });
    }
    for (let i = 0; i <= 7; i++) {
      mesh.push({ w: 1.22, h: 0.014, d: 0.014, x: cx, y: FIRE_BASE + 0.03 + i * (0.72 / 7), z: GUARD_Z });
    }
    scatter(group, P.shadow, mesh);
    group.add(b(1.3, 0.05, 0.05, P.metal, cx, FIRE_BASE + 0.77, GUARD_Z));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.05, 0.78, 0.05, P.metal, cx + sx * 0.63, FIRE_BASE + 0.39, GUARD_Z));
      group.add(b(0.05, 0.04, 0.2, P.metal, cx + sx * 0.63, FIRE_BASE + 0.02, GUARD_Z + 0.06));
    }

    // The breast is solid: one collider, the width of the stone.
    add(cx, 1.5, WALL_N + APRON / 2, CHIMNEY_W, 3.0, APRON + WT);
    // And the guard, so nobody walks into the fire.
    add(cx, 0.4, GUARD_Z, 1.34, 0.8, 0.12);

    /**
     * A03: the fire's own light.
     *
     * Page 13 gives the hearth at 0.70 over a 2 m radius. One light, not
     * a rig: page 02 forbids "fireplace glow over the entire scene", and
     * a single warm point with a short reach is exactly the localised
     * mask page 13 asks for.
     */
    const fireLight = new THREE.PointLight(tint(P.warm), 0.7 * 2.4, 5.6, 1.55);
    fireLight.position.set(cx, FIRE_BASE + 0.5, WALL_N + 0.45);
    group.add(fireLight);
    lights.push(fireLight);
    fire = fireLight;
  }

  /* ----------------------- ARCH-06 mudroom entry ---------------------- */

  {
    const z = IZ - WT / 2;
    // The lining of the opening, and the storm porch outside it.
    group.add(b(DOOR_W + 0.26, 0.14, 0.34, P.wood, DOOR_X, DOOR_H + 0.07, z));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.13, DOOR_H + 0.14, 0.34, P.wood, DOOR_X + sx * (DOOR_W / 2 + 0.065), DOOR_H / 2, z));
    }
    group.add(b(DOOR_W + 0.7, 0.16, 0.8, P.wood, DOOR_X, DOOR_H + 0.3, z + 0.3));
    group.add(b(DOOR_W + 0.74, 0.1, 0.86, mute(hex(P.paper), 0.3, 0.0), DOOR_X, DOOR_H + 0.4, z + 0.3));

    /**
     * The double inner door: two 0.6 m leaves, the west one standing a
     * little ajar so the room reads as somewhere you can leave. Page 04
     * asks for 1.2 m of clear exit, which is the pair of them open.
     */
    /**
     * Each leaf is hinged at its own jamb and extends towards the other,
     * so the pair are the same mesh turned through pi rather than one
     * mirrored with a negative scale — which inverts its normals and
     * renders the whole leaf dark.
     *
     * Everything on it is symmetric about the leaf's thickness for the
     * same reason: a handle on one face only would be on the outside of
     * one door and the inside of the other.
     */
    for (const sx of [-1, 1] as const) {
      const leaf = new THREE.Group();
      const lw = DOOR_W / 2 - 0.02;
      leaf.add(b(lw, DOOR_H - 0.06, 0.07, P.wood, lw / 2, (DOOR_H - 0.06) / 2, 0));
      // Three plank boards and the ledge-and-brace of a cabin door.
      for (let k = 0; k < 3; k++) {
        leaf.add(
          b(0.02, DOOR_H - 0.1, 0.082, shade(hex(P.wood), -0.08), (k + 1) * (lw / 4) + lw / 8, DOOR_H / 2, 0)
        );
      }
      leaf.add(b(lw - 0.06, 0.09, 0.085, P.wood2, lw / 2, 0.36, 0));
      leaf.add(b(lw - 0.06, 0.09, 0.085, P.wood2, lw / 2, DOOR_H - 0.42, 0));
      const brace = b(lw - 0.1, 0.07, 0.085, P.wood2, lw / 2, (DOOR_H - 0.06) / 2, 0);
      brace.rotation.z = 0.95;
      leaf.add(brace);
      // A pull on the leading edge, readable from either side.
      leaf.add(b(0.05, 0.3, 0.14, P.metal, lw - 0.08, 1.0, 0));
      // Strap hinges on the jamb edge.
      for (const hy of [0.4, DOOR_H - 0.45]) {
        leaf.add(b(0.3, 0.07, 0.09, P.metal, 0.17, hy, 0));
        leaf.add(b(0.07, 0.12, 0.1, P.metal, 0.03, hy, 0));
      }
      leaf.position.set(DOOR_X + sx * DOOR_W / 2, 0, z);
      // Hinged west leaf, built towards +x, so the east one is the same
      // leaf turned round. The west one stands ajar; the east is shut
      // against the weather, which is what a mudroom is for.
      leaf.rotation.y = sx < 0 ? 0.62 : Math.PI;
      group.add(leaf);
    }

    /* P06: the coir mat, the boot tray, and four pairs of boots in it */
    const matTex = coirTex.clone();
    matTex.needsUpdate = true;
    matTex.repeat.set(3, 2);
    const coir = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.1),
      matte({ map: matTex, color: 0xffffff })
    );
    coir.rotation.x = -Math.PI / 2;
    coir.position.set(DOOR_X, 0.008, z - 0.75);
    group.add(coir);
    flat.push(coir);
    group.add(b(1.74, 0.02, 1.14, P.shadow, DOOR_X, 0.004, z - 0.75));

    const trayX = DOOR_X + 1.2;
    const trayZ = z - 0.85;
    group.add(b(1.1, 0.05, 0.5, P.metal, trayX, 0.025, trayZ));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.04, 0.09, 0.5, P.metal, trayX + sx * 0.53, 0.05, trayZ));
    }
    for (const sz of [-1, 1] as const) {
      group.add(b(1.1, 0.09, 0.04, P.metal, trayX, 0.05, trayZ + sz * 0.23));
    }
    // "Wet specks only within tray": a damp patch on the steel, nowhere else.
    group.add(b(0.9, 0.012, 0.34, shade(hex(P.metal), -0.1), trayX, 0.052, trayZ));
    const bootColors = [P.wood, P.shadow, P.textile, P.wood] as const;
    for (let pair = 0; pair < 4; pair++) {
      for (const sz of [-1, 1] as const) {
        const bx = trayX - 0.42 + pair * 0.28;
        const bz = trayZ + sz * 0.1;
        const col = bootColors[pair]!;
        group.add(b(0.11, 0.26, 0.13, col, bx, 0.17, bz));
        group.add(b(0.12, 0.08, 0.22, col, bx, 0.09, bz - 0.04));
        group.add(b(0.13, 0.03, 0.24, P.shadow, bx, 0.055, bz - 0.04));
      }
    }

    /* P07: six pegs on a rail; three coats, two scarves and a pair of mittens */
    const railX = -IX + WT / 2;
    group.add(b(0.07, 0.11, 2.2, P.wood, railX + 0.04, 1.62, 4.6));
    const coats: { z: number; color: number; len: number }[] = [
      { z: 3.78, color: P.textile, len: 0.82 },
      { z: 4.42, color: P.accent, len: 0.74 },
      { z: 5.4, color: P.wood, len: 0.88 },
    ];
    for (let i = 0; i < 6; i++) {
      const pz = 3.7 + i * 0.4;
      group.add(b(0.14, 0.05, 0.05, P.metal, railX + 0.11, 1.56, pz));
      group.add(b(0.05, 0.06, 0.05, P.metal, railX + 0.17, 1.53, pz));
    }
    for (const coat of coats) {
      // Shoulders, body and two sleeves: a coat, not a rectangle.
      group.add(b(0.1, 0.12, 0.34, coat.color, railX + 0.2, 1.48, coat.z));
      group.add(b(0.13, coat.len, 0.4, coat.color, railX + 0.22, 1.42 - coat.len / 2, coat.z));
      for (const sz of [-1, 1] as const) {
        const sleeve = b(0.1, coat.len * 0.72, 0.12, shade(hex(coat.color), -0.05), railX + 0.24, 1.36 - coat.len * 0.36, coat.z + sz * 0.17);
        sleeve.rotation.x = sz * 0.07;
        group.add(sleeve);
      }
      group.add(b(0.14, 0.05, 0.42, shade(hex(coat.color), -0.1), railX + 0.22, 1.36, coat.z));
    }
    // Two scarves hung over the rail, and a pair of mittens on a peg.
    for (const [sz, col] of [[4.9, P.paper], [3.4, P.textile2]] as const) {
      const drape: Piece[] = [];
      for (let i = 0; i < 5; i++) {
        drape.push({ w: 0.08, h: 0.22, d: 0.11, x: railX + 0.16 + i * 0.012, y: 1.4 - i * 0.18, z: sz, rz: 0.04 * i });
      }
      scatter(group, col, drape);
    }
    for (const sz of [-1, 1] as const) {
      group.add(b(0.07, 0.14, 0.09, P.accent, railX + 0.19, 1.38, 5.86 + sz * 0.07));
      group.add(b(0.07, 0.05, 0.05, P.accent, railX + 0.19, 1.3, 5.86 + sz * 0.07));
    }

    /* F11: the mudroom bench, 1.4 x .42 x .48, with the slatted rack under */
    const benchX = -4.2;
    const benchZ = IZ - WT / 2 - 0.25;
    group.add(panel(1.4, 0.07, 0.42, boardTex, P.wood2, benchX, 0.455, benchZ, [2, 1]));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.09, 0.42, 0.38, P.wood, benchX + sx * 0.62, 0.21, benchZ));
      group.add(b(0.09, 0.07, 0.42, P.shadow, benchX + sx * 0.62, 0.015, benchZ));
    }
    group.add(b(1.26, 0.06, 0.09, P.wood, benchX, 0.34, benchZ - 0.15));
    const slats: Piece[] = [];
    for (let i = 0; i < 4; i++) {
      slats.push({ w: 1.24, h: 0.03, d: 0.07, x: benchX, y: 0.18, z: benchZ - 0.14 + i * 0.1 });
    }
    scatter(group, P.wood2, slats);
    add(benchX, 0.24, benchZ, 1.4, 0.48, 0.42);
  }

  /* ----------------------- ARCH-07 reading alcove --------------------- */

  {
    const back = IX - WT / 2;
    const HEAD = 2.2;
    // The two cheeks of the niche, and the head beam across them.
    for (const cz of [ALCOVE_Z0, ALCOVE_Z1]) {
      const cheek = panel(ALCOVE_DEPTH, HEAD, 0.16, boardTex, P.wood2, ALCOVE_X + ALCOVE_DEPTH / 2, HEAD / 2, cz, [2, 3]);
      group.add(cheek);
      add(ALCOVE_X + ALCOVE_DEPTH / 2, HEAD / 2, cz, ALCOVE_DEPTH, HEAD, 0.2);
    }
    group.add(b(ALCOVE_DEPTH, 0.2, ALCOVE_Z1 - ALCOVE_Z0 + 0.16, P.wood, ALCOVE_X + ALCOVE_DEPTH / 2, HEAD + 0.1, (ALCOVE_Z0 + ALCOVE_Z1) / 2));
    // The lintel face, in the trim colour, so the niche has a dark edge.
    group.add(b(0.07, 0.2, ALCOVE_Z1 - ALCOVE_Z0 + 0.16, P.shadow, ALCOVE_X + 0.02, HEAD + 0.1, (ALCOVE_Z0 + ALCOVE_Z1) / 2));

    // Page 04: "navy upholstered back". The whole east face of the niche,
    // buttoned, so it reads as upholstery and not as a painted wall.
    const uph = panel(0.1, 1.5, ALCOVE_Z1 - ALCOVE_Z0 - 0.16, navyTex, P.textile, back - 0.05, 0.95, (ALCOVE_Z0 + ALCOVE_Z1) / 2, [1, 3]);
    group.add(uph);
    const buttons: Piece[] = [];
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 4; k++) {
        buttons.push({ w: 0.03, h: 0.05, d: 0.05, x: back - 0.11, y: 0.5 + i * 0.4, z: ALCOVE_Z0 + 0.34 + k * 0.44 });
      }
    }
    scatter(group, shade(hex(P.textile), -0.1), buttons);
    // The boarded wall above the upholstery, up to the head.
    group.add(panel(WT, HEAD - 1.7, ALCOVE_Z1 - ALCOVE_Z0, boardTex, P.wood2, back, 1.7 + (HEAD - 1.7) / 2, (ALCOVE_Z0 + ALCOVE_Z1) / 2, [1, 1]));

    /* F08: two alcove seats, .65 x .65 x .92, each with shelf and lap desk */
    for (const sz of [1.6, 2.4]) {
      const sx = back - 0.48;
      // Plinth, cushion, and the sprung back against the upholstery.
      // Plinth, then the timber deck, then the cushion on top of it. The
      // deck used to be added last at y 0.52, which put a 5 cm timber slab
      // over the upholstery and left the seat's real top surface at 0.545
      // while shared/rooms.ts sat the player at 0.45 -- a tenth of a metre
      // inside the bench. It is a lip around the cushion now, as a built-in
      // bench has, and SEAT_ALCOVE matches what it builds.
      group.add(b(0.62, 0.34, 0.6, P.wood, sx, 0.17, sz));
      group.add(b(0.7, 0.05, 0.66, P.wood2, sx, 0.365, sz));
      group.add(panel(0.66, 0.12, 0.62, navyTex, P.textile, sx, 0.45, sz, [2, 1]));
      group.add(panel(0.12, 0.42, 0.6, navyTex, P.textile, sx + 0.3, 0.73, sz, [1, 2]));
      // Shallower than the bench, so the approach from the room is clear
      // right up to the cushion instead of stopping a third of a metre out.
      add(sx + 0.08, 0.4, sz, 0.5, 0.8, 0.64);

      // The individual lap desk: a hinged timber leaf on a swing arm.
      const dx = sx - 0.46;
      group.add(panel(0.42, 0.04, 0.5, boardTex, P.wood2, dx, 0.74, sz, [1, 1]));
      group.add(b(0.44, 0.02, 0.03, P.metal, dx, 0.765, sz - 0.24));
      group.add(b(0.06, 0.26, 0.06, P.metal, dx + 0.19, 0.6, sz));
      group.add(b(0.3, 0.05, 0.05, P.metal, dx + 0.05, 0.49, sz));

      // The integrated shelf over the shoulder, with two books on it.
      group.add(b(0.34, 0.04, 0.6, P.wood2, back - 0.22, 1.56, sz));
      group.add(b(0.04, 0.16, 0.6, P.wood, back - 0.38, 1.62, sz));
      const shelfBooks = panel(0.2, 0.22, 0.3, spineTex, P.paper, back - 0.24, 1.69, sz - 0.1, [1, 1]);
      shelfBooks.rotation.y = 0.1;
      group.add(shelfBooks);
    }
  }

  /* --------------------------- the furniture -------------------------- */

  /**
   * Places a group in the room, built facing +Z in its own axes.
   *
   * Every seat in shared/rooms.ts gives the yaw its sitter faces, and
   * (sin ry, cos ry) is that direction, which is exactly what a group
   * rotated by ry does to its own local +Z. So each piece of furniture is
   * modelled once facing forwards and then turned.
   */
  const place = (x: number, z: number, ry: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    group.add(g);
    return g;
  };

  /**
   * F02 / F04 / F09: the chair family.
   *
   * One build with three sets of numbers, because page 05 and page 06
   * describe one chair three times — .48 wide every time, a navy wool
   * seat every time, and only the depth, the height and the cushion
   * changing. Four tapered legs, a seat frame, a woven cushion and a
   * timber back with the visible seams the spec asks for.
   */
  const chair = (
    x: number,
    z: number,
    ry: number,
    opts: { depth: number; height: number; cushion?: number }
  ): void => {
    const g = place(x, z, ry);
    const W = 0.48;
    const D = opts.depth;
    const SEAT = 0.45;
    const legT = 0.05;
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const lx = sx * (W / 2 - legT / 2 - 0.01);
        const lz = sz * (D / 2 - legT / 2 - 0.01);
        g.add(b(legT, SEAT - 0.06, legT, P.wood, lx, (SEAT - 0.06) / 2, lz));
        // A pad under each foot: the contact shadow page 05 insists on.
        g.add(b(legT + 0.02, 0.012, legT + 0.02, P.shadow, lx, 0.006, lz));
      }
      // Side rails and a stretcher, so the frame holds together visually.
      g.add(b(0.035, 0.05, D - 0.12, P.wood, sx * (W / 2 - 0.03), SEAT - 0.12, 0));
      g.add(b(0.03, 0.03, D - 0.14, P.wood, sx * (W / 2 - 0.04), 0.14, 0));
    }
    g.add(b(W - 0.06, 0.05, 0.04, P.wood, 0, SEAT - 0.12, D / 2 - 0.04));
    g.add(b(W - 0.06, 0.05, 0.04, P.wood, 0, SEAT - 0.12, -D / 2 + 0.04));
    // The seat: a timber base and the wool cushion on it.
    g.add(b(W, 0.04, D, P.wood2, 0, SEAT - 0.08, 0));
    g.add(panel(W - 0.02, 0.09, D - 0.02, navyTex, P.textile, 0, SEAT - 0.015, 0, [1, 1]));
    if (opts.cushion !== undefined) {
      // The cranberry cushion pages 05 and 06 add on two of the three.
      g.add(panel(W - 0.08, 0.06, D - 0.1, cranberryTex, opts.cushion, 0, SEAT + 0.055, 0, [1, 1]));
      g.add(b(W - 0.1, 0.012, D - 0.12, shade(hex(opts.cushion), -0.12), 0, SEAT + 0.085, 0));
    }
    // Timber back: two uprights and three slats, with the seam line.
    const backH = opts.height - SEAT;
    for (const sx of [-1, 1] as const) {
      const upright = b(0.055, backH + 0.1, 0.055, P.wood, sx * (W / 2 - 0.04), SEAT + backH / 2 - 0.02, -D / 2 + 0.04);
      upright.rotation.x = 0.07;
      g.add(upright);
    }
    for (let i = 0; i < 3; i++) {
      const sy = SEAT + 0.12 + i * (backH / 3.2);
      const slat = b(W - 0.1, 0.07, 0.035, P.wood2, 0, sy, -D / 2 + 0.04 + (sy - SEAT) * 0.07);
      slat.rotation.x = 0.07;
      g.add(slat);
      g.add(b(W - 0.12, 0.012, 0.04, shade(hex(P.wood2), -0.13), 0, sy - 0.035, -D / 2 + 0.045 + (sy - SEAT) * 0.07));
    }
    add(x, 0.35, z, W + 0.06, 0.7, D + 0.06);
  };

  /**
   * F01 / F03 / F09: the desk and table family.
   *
   * Satin timber or wood veneer with restrained grain and the 1-2 px
   * edge highlight page 05 asks for — done here as a lighter lip around
   * the top rather than as a bevel, which at this texel density is what
   * a one-pixel highlight actually is.
   */
  const slabTop = (
    g: THREE.Group,
    w: number,
    d: number,
    h: number,
    color: number,
    tex: THREE.Texture
  ): void => {
    g.add(panel(w, 0.05, d, tex, color, 0, h - 0.025, 0, [Math.max(1, w / 1.4), Math.max(1, d / 1.4)]));
    g.add(b(w + 0.02, 0.012, d + 0.02, shade(hex(color), 0.07), 0, h - 0.004, 0));
    g.add(b(w - 0.01, 0.022, d - 0.01, shade(hex(color), -0.11), 0, h - 0.06, 0));
  };

  /* F01: the long study table, 3.3 x 1.05 x .75, six chairs, clear knees */
  {
    const TX = 0.5;
    const TZ = 0;
    const g = place(TX, TZ, 0);
    slabTop(g, 3.3, 1.05, 0.75, P.wood2, boardTex);
    // Trestle ends rather than four corner legs, which is what keeps the
    // knee room page 05 asks for clear at all six places.
    // At 1.38 the trestles clipped the chairs at the ends of the table;
    // 1.45 clears them and still keeps the feet under the top.
    for (const sx of [-1, 1] as const) {
      const ex = sx * 1.45;
      g.add(b(0.1, 0.66, 0.78, P.wood, ex, 0.33, 0));
      g.add(b(0.16, 0.07, 0.94, P.wood, ex, 0.035, 0));
      g.add(b(0.2, 0.02, 0.98, P.shadow, ex, 0.006, 0));
      g.add(b(0.22, 0.07, 0.86, P.wood, ex, 0.65, 0));
      // The iron strap over each trestle, in the spec's fittings colour.
      g.add(b(0.13, 0.26, 0.05, P.metal, ex, 0.5, 0.42));
      g.add(b(0.13, 0.26, 0.05, P.metal, ex, 0.5, -0.42));
    }
    // The stretcher between them, and its wedged tenons.
    g.add(b(2.64, 0.1, 0.12, P.wood, 0, 0.3, 0));
    for (const sx of [-1, 1] as const) g.add(b(0.07, 0.17, 0.17, P.wood2, sx * 1.35, 0.3, 0));
    add(TX, 0.45, TZ, 3.3, 0.78, 1.05);

    for (const sx of [-0.6, 0.5, 1.6]) {
      chair(sx, -0.95, Math.PI * 0, { depth: 0.52, height: 0.9 });
      chair(sx, 0.95, Math.PI, { depth: 0.52, height: 0.9 });
    }
  }

  /* F03 / F04: four window desks under the north picture window */
  {
    for (const [i, dz] of [-5.4, -4.4, -3.4, -2.4].entries()) {
      // 0.33 off the wall, not 0.30: the top's 1-2 px edge lip is modelled
      // 0.01 proud all round, so at 0.30 the back of the lip finished
      // exactly on the wall's inner face and the junction z-fought in a
      // dashed line the length of the run.
      const dx = IX - WT / 2 - 0.33;
      const g = place(dx, dz, Math.PI / 2);
      // Modelled facing +Z, so the slab's 1.0 m runs along its local x and
      // comes out along world z once the group is turned. With ry = pi/2
      // local +z is world +x, which here is the wall: the sitter is at
      // local -z. The leg and the bracket were the wrong way round, which
      // put a steel bracket hanging off the front edge in full view and
      // the one leg up against the skirting where it held nothing.
      slabTop(g, 1.0, 0.6, 0.75, P.wood2, boardTex);
      g.add(b(0.08, 0.7, 0.08, P.wood, -0.42, 0.35, -0.22));
      g.add(b(0.08, 0.02, 0.1, P.shadow, -0.42, 0.006, -0.22));
      g.add(b(0.06, 0.26, 0.3, P.metal, 0.3, 0.6, 0.2));
      g.add(b(0.9, 0.04, 0.06, P.wood, 0, 0.6, -0.26));
      // A shallow pencil drawer at one end of the slab. Across the
      // middle it was exactly where the sitter's knees go: page 05 asks
      // for clear knee room and a drawer at 0.61-0.71 under a 0.75 desk
      // is the one thing that takes it away.
      g.add(b(0.34, 0.09, 0.44, shade(hex(P.wood2), -0.06), -0.3, 0.665, 0));
      g.add(b(0.16, 0.022, 0.022, P.metal, -0.3, 0.665, 0.21));
      add(dx, 0.45, dz, 0.64, 0.78, 1.0);

      chair(6.95, dz, Math.PI / 2, { depth: 0.5, height: 0.85, cushion: P.accent });
      windowDeskProps(i, dx, dz);
    }
  }

  /* F09: four quiet desks along the south wall, with low dividers */
  {
    const dz = IZ - WT / 2 - 0.3;
    for (const [i, dx] of [-0.6, 1.1, 2.8, 4.5].entries()) {
      const g = place(dx, dz, Math.PI);
      slabTop(g, 1.0, 0.6, 0.75, P.wood2, boardTex);
      for (const sx of [-1, 1] as const) {
        g.add(b(0.07, 0.7, 0.07, P.wood, sx * 0.42, 0.35, 0.22));
        g.add(b(0.07, 0.7, 0.07, P.wood, sx * 0.42, 0.35, -0.22));
        g.add(b(0.09, 0.02, 0.09, P.shadow, sx * 0.42, 0.006, 0.22));
        g.add(b(0.09, 0.02, 0.09, P.shadow, sx * 0.42, 0.006, -0.22));
        g.add(b(0.06, 0.05, 0.5, P.wood, sx * 0.42, 0.2, 0));
      }
      g.add(b(0.9, 0.05, 0.06, P.wood, 0, 0.2, 0.2));
      // F09's low divider, as a three-sided carrel: a felted back panel
      // and two short cheeks. A back panel on its own against a wall
      // divides nothing, which is what the word in page 06 is for.
      g.add(panel(1.0, 0.34, 0.05, navyTex, P.textile, 0, 0.92, -0.26, [2, 1]));
      g.add(b(1.02, 0.03, 0.07, P.wood2, 0, 1.1, -0.26));
      for (const sx of [-1, 1] as const) {
        g.add(panel(0.05, 0.28, 0.34, navyTex, P.textile, sx * 0.47, 0.89, -0.1, [1, 1]));
        g.add(b(0.07, 0.03, 0.36, P.wood2, sx * 0.47, 1.04, -0.1));
      }
      add(dx, 0.45, dz, 1.0, 0.78, 0.64);

      chair(dx, 4.95, 0, { depth: 0.52, height: 0.85, cushion: P.accent });
      quietDeskProps(i, dx, dz);
    }
  }

  /* F05: the lounge sofa, 1.9 x .85 x .85, deep navy with a cream blanket */
  {
    const SX = -5.5;
    const SZ = 1.6;
    const g = place(SX, SZ, Math.PI);
    g.add(b(1.9, 0.26, 0.85, P.wood, 0, 0.13, 0));
    for (const sx of [-1, 1] as const) {
      g.add(b(0.12, 0.1, 0.1, P.wood, sx * 0.84, 0.03, 0.34));
      g.add(b(0.12, 0.1, 0.1, P.wood, sx * 0.84, 0.03, -0.34));
      g.add(b(0.16, 0.02, 0.12, P.shadow, sx * 0.84, 0.006, 0.34));
      g.add(b(0.16, 0.02, 0.12, P.shadow, sx * 0.84, 0.006, -0.34));
      // Arms: timber frame with a wool roll over the top.
      g.add(b(0.16, 0.36, 0.8, P.wood, sx * 0.87, 0.42, 0));
      g.add(panel(0.2, 0.14, 0.82, navyTex, P.textile, sx * 0.87, 0.64, 0, [1, 2]));
    }
    // Two seat cushions, compressed a little where people sit.
    for (const sx of [-1, 1] as const) {
      g.add(panel(0.84, 0.17, 0.74, navyTex, P.textile, sx * 0.43, 0.34, 0.02, [2, 2]));
      g.add(b(0.8, 0.014, 0.7, shade(hex(P.textile), -0.1), sx * 0.43, 0.43, 0.02));
    }
    // The back, raked, with its own seam.
    const back = panel(1.78, 0.52, 0.16, navyTex, P.textile, 0, 0.66, -0.33, [3, 1]);
    back.rotation.x = -0.1;
    g.add(back);
    g.add(b(1.8, 0.012, 0.18, shade(hex(P.textile), -0.1), 0, 0.68, -0.35));
    add(SX, 0.45, SZ, 1.96, 0.9, 0.86);
  }

  /* F06: two cranberry armchairs, turned in towards the fire */
  for (const [ax, az, ary] of [[-6.9, -0.5, 2.9], [-3.95, -0.5, -2.84]] as const) {
    const g = place(ax, az, ary);
    g.add(b(0.82, 0.22, 0.82, P.wood, 0, 0.11, 0));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.08, 0.1, 0.08, P.wood, sx * 0.33, 0.04, sz * 0.33));
        g.add(b(0.11, 0.02, 0.11, P.shadow, sx * 0.33, 0.006, sz * 0.33));
      }
      // Rounded arms: a block with the corners taken off by two chamfers.
      g.add(panel(0.15, 0.3, 0.76, cranberryTex, P.accent, sx * 0.33, 0.38, 0, [1, 2]));
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.76, 10), m(P.accent));
      roll.rotation.x = Math.PI / 2;
      roll.position.set(sx * 0.33, 0.53, 0);
      g.add(roll);
    }
    g.add(panel(0.62, 0.18, 0.7, cranberryTex, P.accent, 0, 0.35, 0.02, [1, 1]));
    g.add(b(0.58, 0.014, 0.66, shade(hex(P.accent), -0.12), 0, 0.44, 0.02));
    const back = panel(0.78, 0.5, 0.17, cranberryTex, P.accent, 0, 0.68, -0.31, [1, 1]);
    back.rotation.x = -0.12;
    g.add(back);
    // A rounded crown on the back, which is what stops it reading as a box.
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.78, 10), m(P.accent));
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0, 0.92, -0.28);
    g.add(crown);
    add(ax, 0.45, az, 0.88, 0.9, 0.88);
  }

  /* F07: the lounge table, 1.1 x .65 x .48, thick timber with soft corners */
  {
    const LX = -5.5;
    const LZ = 0.6;
    const g = place(LX, LZ, 0);
    g.add(panel(1.1, 0.09, 0.65, darkBoardTex, P.wood, 0, 0.435, 0, [2, 1]));
    // "corner radius 5 cm": four corner blocks set in, reading as a round.
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        g.add(b(0.1, 0.1, 0.1, shade(hex(P.wood), 0.04), sx * 0.5, 0.435, sz * 0.275));
        g.add(b(0.07, 0.4, 0.07, P.wood, sx * 0.46, 0.195, sz * 0.24));
        g.add(b(0.1, 0.02, 0.1, P.shadow, sx * 0.46, 0.006, sz * 0.24));
      }
      g.add(b(0.05, 0.05, 0.42, P.wood, sx * 0.46, 0.14, 0));
    }
    g.add(b(0.86, 0.05, 0.05, P.wood, 0, 0.14, 0));
    // The slatted magazine shelf under the top.
    const shelf: Piece[] = [];
    for (let i = 0; i < 5; i++) {
      shelf.push({ w: 0.92, h: 0.025, d: 0.07, x: 0, y: 0.22, z: -0.22 + i * 0.11 });
    }
    scatter(g, P.wood2, shelf);
    add(LX, 0.25, LZ, 1.1, 0.5, 0.65);
  }

  /* F10: the cocoa counter, 2.1 x .7 x .92, stone top on timber cupboards */
  {
    const CX = 0.0;
    const CZ = -IZ + WT / 2 + 0.36;
    const g = place(CX, CZ, Math.PI);
    g.add(panel(2.1, 0.74, 0.68, darkBoardTex, P.wood, 0, 0.4, 0, [3, 1]));
    g.add(b(2.14, 0.08, 0.04, P.shadow, 0, 0.035, 0.33));
    // Stone top with a nosing, and the upstand against the wall.
    // Repeat sized to the slab, so a grain mark is a couple of centimetres
    // rather than a quarter of the worktop.
    g.add(panel(2.18, 0.08, 0.74, honedTex, P.panel, 0, 0.88, 0, [4, 2]));
    g.add(b(2.2, 0.02, 0.76, shade(hex(P.panel), 0.06), 0, 0.925, 0));
    g.add(panel(2.18, 0.16, 0.06, honedTex, P.panel, 0, 1.0, -0.35, [4, 1]));
    // Four cupboard doors with the spec's metal handles, and a drawer bank.
    for (let i = 0; i < 3; i++) {
      const dx = -0.68 + i * 0.68;
      g.add(b(0.62, 0.62, 0.03, shade(hex(P.wood), 0.05), dx, 0.42, 0.355));
      g.add(b(0.54, 0.54, 0.02, shade(hex(P.wood), -0.04), dx, 0.42, 0.368));
      g.add(b(0.16, 0.03, 0.04, P.metal, dx, 0.42, 0.385));
    }
    add(CX, 0.46, CZ, 2.1, 0.92, 0.7);
    cocoaStationProps(CX, CZ);
  }

  /* F12: two wool rugs, 2.5 x 1.8, navy and cream geometric */
  // The lounge rug under the seating group, and the hearth rug pushed
  // back until its near edge clears the fire buffer — page 06 asks for
  // exactly that, and BUFFER_Z is where the buffer ends.
  for (const [rx, rz, ry] of [[-5.5, 0.7, 0], [-5.5, BUFFER_Z + 0.98, 0]] as const) {
    const t = rugTex.clone();
    t.needsUpdate = true;
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.8),
      matte({ map: t, color: 0xffffff })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.rotation.z = ry;
    rug.position.set(rx, 0.012, rz);
    group.add(rug);
    flat.push(rug);
    // The fringe at each end, and the soft shadow the pile throws.
    const fringe: Piece[] = [];
    for (let i = 0; i < 26; i++) {
      const fx = rx - 1.2 + i * 0.096;
      fringe.push({ w: 0.04, h: 0.012, d: 0.09, x: fx, y: 0.012, z: rz - 0.94 });
      fringe.push({ w: 0.04, h: 0.012, d: 0.09, x: fx, y: 0.012, z: rz + 0.94 });
    }
    scatter(group, P.paper, fringe);
    group.add(b(2.56, 0.004, 1.86, P.shadow, rx, 0.004, rz));
  }

  /* ------------------------- P12 study kit ---------------------------- */

  /**
   * P12: one notebook, one pen and one wool felt coaster per seat.
   *
   * Page 08 asks for twenty anchors and page 07 for at least 55% of each
   * desk left usable, so the kit sits to one side of the working area
   * rather than in the middle of it, and nothing is stacked on top.
   *
   * Declared as a function rather than a const because the furniture
   * above calls it: a `function` in this scope is hoisted, and by the
   * time anything runs, `panel` and the textures exist.
   */
  function studyKit(
    g: THREE.Group,
    x: number,
    y: number,
    z: number,
    cover: number,
    opts: { open?: boolean; laptop?: boolean } = {}
  ): void {
    if (opts.open) {
      // Two leaves and the ruled lines, so an open book at zoom is a book.
      for (const lx of [-1, 1] as const) {
        const leaf = b(0.13, 0.012, 0.19, P.paper, x + lx * 0.07, y + 0.012, z);
        leaf.rotation.z = -lx * 0.05;
        g.add(leaf);
      }
      g.add(b(0.014, 0.018, 0.19, cover, x, y + 0.016, z));
      const rules: Piece[] = [];
      for (let r = 0; r < 4; r++) {
        rules.push({ w: 0.1, h: 0.002, d: 0.004, x: x + 0.07, y: y + 0.019, z: z - 0.055 + r * 0.033 });
      }
      scatter(g, P.shadow, rules);
    } else {
      g.add(b(0.16, 0.028, 0.21, cover, x, y + 0.014, z));
      g.add(b(0.145, 0.016, 0.195, P.paper, x, y + 0.018, z));
      g.add(b(0.016, 0.032, 0.215, P.accent, x + 0.055, y + 0.016, z));
    }
    const pen = b(0.012, 0.012, 0.13, P.shadow, x + 0.115, y + 0.008, z + 0.02);
    pen.rotation.y = 0.26;
    g.add(pen);
    g.add(b(0.012, 0.014, 0.02, P.metal, x + 0.118, y + 0.009, z + 0.078));
    // The wool felt coaster, and nothing on it until somebody orders.
    g.add(b(0.11, 0.008, 0.11, P.textile2, x - 0.17, y + 0.004, z - 0.02));
    g.add(b(0.115, 0.003, 0.115, shade(hex(P.textile2), -0.14), x - 0.17, y + 0.001, z - 0.02));
    if (opts.laptop) {
      // Page 08 calls the laptop optional; one, on the long table, so the
      // room has a screen in it without turning into an office.
      g.add(b(0.3, 0.015, 0.22, P.metal, x, y + 0.008, z));
      const lid = b(0.3, 0.2, 0.014, P.metal, x, y + 0.11, z - 0.11);
      lid.rotation.x = -0.22;
      g.add(lid);
      const screen = b(0.27, 0.17, 0.006, mute(hex(P.cool), 0.5, -0.1), x, y + 0.112, z - 0.1);
      screen.rotation.x = -0.22;
      g.add(screen);
    }
  }

  /** P04 / P12 on a window desk: kit, a mug on its coaster, a small lamp. */
  function windowDeskProps(i: number, dx: number, dz: number): void {
    const g = place(dx, dz, Math.PI / 2);
    studyKit(g, 0.06, 0.75, -0.02, [P.textile, P.accent, P.wood, P.textile][i]!, { open: i === 1 });
    // The lamp anchor page 05 gives each window seat: a low brass hood.
    g.add(b(0.1, 0.02, 0.1, P.metal, -0.4, 0.76, -0.2));
    g.add(b(0.03, 0.26, 0.03, P.metal, -0.4, 0.89, -0.2));
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.1, 10, 1, true),
      surface({ color: P.metal, side: THREE.DoubleSide })
    );
    hood.rotation.x = Math.PI;
    hood.position.set(-0.4, 1.0, -0.2);
    g.add(hood);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 8, 6),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    bulb.position.set(-0.4, 0.96, -0.2);
    g.add(bulb);
    lampShades.push(hood);
    // P04: cream stoneware with a navy rim, on two of the four desks.
    if (i % 2 === 0) mug(g, -0.17, 0.754, -0.02, false);
  }

  /** P12 on a quiet desk, plus the shared lamp hood page 13 budgets for. */
  function quietDeskProps(i: number, dx: number, dz: number): void {
    const g = place(dx, dz, Math.PI);
    studyKit(g, -0.04, 0.75, 0.02, [P.accent, P.textile, P.textile, P.wood][i]!, {
      open: i === 2,
      laptop: i === 0,
    });
    g.add(b(0.09, 0.02, 0.09, P.metal, 0.38, 0.76, -0.18));
    g.add(b(0.028, 0.3, 0.028, P.metal, 0.38, 0.91, -0.18));
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.1, 10, 1, true),
      surface({ color: P.metal, side: THREE.DoubleSide })
    );
    hood.rotation.x = Math.PI;
    hood.position.set(0.38, 1.04, -0.18);
    g.add(hood);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    bulb.position.set(0.38, 1.0, -0.18);
    g.add(bulb);
    lampShades.push(hood);
    if (i === 1 || i === 3) mug(g, 0.19, 0.754, 0.02, i === 3);
  }

  /**
   * P04: a mug.
   *
   * Twelve cream stoneware with a navy rim, four red enamel camping mugs
   * — page 07 — and the handle visible on every one of them, which is
   * what a cylinder with a torus on the side is for.
   */
  function mug(g: THREE.Group, x: number, y: number, z: number, enamel: boolean): void {
    const body = enamel ? P.accent : P.paper;
    const rim = enamel ? P.paper : P.textile;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.095, 12), m(body));
    cup.position.set(x, y + 0.048, z);
    g.add(cup);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0435, 0.0435, 0.014, 12), m(rim));
    band.position.set(x, y + 0.09, z);
    g.add(band);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.008, 6, 12, Math.PI * 1.25), m(body));
    handle.rotation.y = Math.PI / 2;
    handle.rotation.z = -0.4;
    handle.position.set(x + 0.05, y + 0.05, z);
    g.add(handle);
    // The contact shadow, because page 07 asks for one wherever a prop
    // touches a surface, and a floating mug is the example it gives.
    g.add(b(0.095, 0.003, 0.095, P.shadow, x, y + 0.001, z));
  }

  /** P04 / P05: the cocoa station's working surface. */
  function cocoaStationProps(cx: number, cz: number): void {
    const g = place(cx, cz, Math.PI);
    const TOP = 0.92;
    /**
     * P05: the enamel cream kettle with its charcoal handle, resting on
     * the station. A02 does not light it; page 11 only emits steam while
     * a drink is being made, so it is cold until the gameplay pass.
     */
    const bodyK = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.17, 14), m(P.paper));
    bodyK.position.set(-0.62, TOP + 0.085, 0);
    g.add(bodyK);
    g.add(b(0.21, 0.02, 0.21, P.shadow, -0.62, TOP + 0.003, 0));
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.1, 0.05, 14), m(P.paper));
    shoulder.position.set(-0.62, TOP + 0.195, 0);
    g.add(shoulder);
    g.add(b(0.075, 0.03, 0.075, P.shadow, -0.62, TOP + 0.232, 0));
    const handleK = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.013, 6, 14, Math.PI), m(P.shadow));
    handleK.rotation.y = Math.PI / 2;
    handleK.position.set(-0.62, TOP + 0.235, 0);
    g.add(handleK);
    const spout = b(0.05, 0.05, 0.16, P.paper, -0.62, TOP + 0.13, 0.14);
    spout.rotation.x = -0.5;
    g.add(spout);
    // The group is turned through pi, so the kettle's local -0.62 lands here.
    kettleAt = [cx + 0.62, TOP + 0.3, cz];

    // P04: the mugs, stacked and in a row, as a staff station keeps them.
    for (let i = 0; i < 5; i++) mug(g, -0.2 + i * 0.13, TOP, -0.18, false);
    for (let i = 0; i < 3; i++) mug(g, 0.52 + i * 0.13, TOP, -0.18, true);
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.09, 12), m(P.paper));
      cup.position.set(0.18, TOP + 0.045 + i * 0.085, 0.14);
      g.add(cup);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0435, 0.0435, 0.012, 12), m(P.textile));
      band.position.set(0.18, TOP + 0.086 + i * 0.085, 0.14);
      g.add(band);
    }
    g.add(b(0.1, 0.003, 0.1, P.shadow, 0.18, TOP + 0.001, 0.14));

    // A cocoa tin, a jar and a jug: a counter somebody actually works at.
    const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 12), m(P.accent));
    tin.position.set(0.86, TOP + 0.075, 0.02);
    g.add(tin);
    g.add(b(0.115, 0.018, 0.115, P.metal, 0.86, TOP + 0.158, 0.02));
    g.add(b(0.115, 0.003, 0.115, P.shadow, 0.86, TOP + 0.001, 0.02));
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.13, 12), m(P.wood2));
    jar.position.set(-0.86, TOP + 0.065, 0.1);
    g.add(jar);
    g.add(b(0.1, 0.016, 0.1, P.wood, -0.86, TOP + 0.138, 0.1));
    // A folded cloth over the rail, and the spoon rest beside the kettle.
    g.add(b(0.26, 0.03, 0.17, P.textile2, -0.36, TOP + 0.015, 0.2));
    g.add(b(0.24, 0.02, 0.15, shade(hex(P.textile2), -0.1), -0.36, TOP + 0.035, 0.2));
    const spoon = b(0.02, 0.01, 0.13, P.metal, 0.4, TOP + 0.007, 0.16);
    spoon.rotation.y = 0.5;
    g.add(spoon);
  }

  /* ------------------------ P01-P10 set dressing ---------------------- */

  /**
   * Page 07 asks for a fixed seeded arrangement, so a returning player
   * walks into the same room. Nothing below is random at build time: the
   * positions are written out, and the only `Math.random` in the room is
   * in the textures and the snow, neither of which anybody can read as a
   * change of layout.
   */

  /* P01: twelve split logs in an iron basket, beside the hearth */
  {
    const bx = -3.35;
    const bz = -IZ + WT / 2 + 0.52;
    const ribs: Piece[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ribs.push({
        w: 0.03,
        h: 0.44,
        d: 0.03,
        x: bx + Math.cos(a) * 0.3,
        y: 0.22,
        z: bz + Math.sin(a) * 0.3,
      });
    }
    scatter(group, P.shadow, ribs);
    for (const ry of [0.42, 0.3]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.016, 6, 18), m(P.shadow));
      hoop.rotation.x = Math.PI / 2;
      hoop.position.set(bx, ry, bz);
      group.add(hoop);
    }
    group.add(b(0.62, 0.025, 0.62, P.metal, bx, 0.012, bz));
    group.add(b(0.66, 0.004, 0.66, P.shadow, bx, 0.003, bz));
    // Twelve logs: nine stacked in the basket, three cut ends outwards.
    const stack: [number, number, number, number][] = [
      [-0.16, 0.12, -0.1, 0.1], [0.02, 0.12, -0.12, -0.2], [0.17, 0.13, -0.02, 0.35],
      [-0.12, 0.12, 0.12, -0.1], [0.08, 0.13, 0.15, 0.22], [-0.02, 0.26, -0.02, 0.5],
      [0.14, 0.27, 0.12, -0.4], [-0.15, 0.27, 0.08, 0.15], [0.0, 0.4, 0.05, -0.15],
      [0.16, 0.4, -0.1, 0.6], [-0.14, 0.41, -0.06, -0.5], [0.02, 0.52, 0.06, 0.2],
    ];
    for (const [ox, oy, oz, rot] of stack) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.42, 7), m(P.wood));
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rot;
      log.position.set(bx + ox, oy, bz + oz);
      group.add(log);
      // Cut ends, in the pale timber page 07 names.
      for (const sx of [-1, 1] as const) {
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.018, 7), m(P.wood2));
        end.rotation.z = Math.PI / 2;
        end.rotation.y = rot;
        end.position.set(
          bx + ox + sx * 0.21 * Math.cos(rot),
          oy,
          bz + oz - sx * 0.21 * Math.sin(rot)
        );
        group.add(end);
      }
    }
    add(bx, 0.3, bz, 0.66, 0.6, 0.66);
  }

  /**
   * P02: four wool throws, cream and cranberry, in the knit loop page 07
   * describes, each with the draped end it asks for rather than lying
   * flat like a towel.
   */
  const throwOver = (
    x: number,
    y: number,
    z: number,
    ry: number,
    w: number,
    color: number,
    drop: number,
    /**
     * How deep the folded top is, across the edge it hangs over.
     *
     * It used to be 0.42 for all four, which is a seat cushion's depth
     * and nothing else's. On the sofa's arm — 0.2 m across — that put a
     * slab standing 0.11 proud on both sides, hanging in the air over
     * the seat with nothing under it. The depth is the surface's now.
     */
    d = 0.42
  ): void => {
    const g = place(x, z, ry);
    const tex = knitTexture(color);
    const top = panel(w, 0.05, d, tex, color, 0, y, 0, [3, 1]);
    g.add(top);
    // The end hanging over the edge, falling in three softening steps.
    // The steps start at the top's own edge, so the fall begins where the
    // fabric actually ends rather than somewhere out in front of it.
    for (let i = 0; i < 3; i++) {
      const t = (i + 1) / 3;
      g.add(
        panel(
          w - i * 0.04,
          drop / 3,
          0.06,
          tex,
          color,
          0,
          y - drop * (t - 1 / 6),
          d / 2 + i * 0.012,
          [3, 1]
        )
      );
    }
    g.add(b(w + 0.02, 0.012, d + 0.02, shade(hex(color), -0.13), 0, y + 0.03, 0));
  };
  // Two of page 07's four, for the reason given above the alcove
  // cushions: the mudroom bench and the alcove seat, and nothing draped
  // over the lounge furniture.
  /*
   * Off the armchairs entirely: over the sofa's near arm, and folded on
   * the mudroom bench.
   *
   * Page 07 asks for four throws, not for four particular chairs. Both of
   * these used to sit on an armchair seat at y 0.49, within four
   * centimetres of the cushion already there, so each chair read as a pile
   * of loose boxes. Draping them over the chair back instead was worse:
   * throwOver builds a flat top with three steps falling off one edge,
   * which needs a horizontal edge to fall over, and on a raked chair back
   * it stood up like a plank. An arm and a bench both have the edge it
   * wants, and an armchair keeps its cushion to itself.
   */
  throwOver(-4.2, 0.52, IZ - WT / 2 - 0.25, 0, 0.5, P.paper, 0.26);
  throwOver(7.32, 0.53, 2.4, -Math.PI / 2, 0.52, P.accent, 0.3);

  /**
   * P03: fourteen cushions — eight navy, four cranberry, two cream, the
   * count page 07 gives. Woven, and compressed a little where one is
   * leaning into a corner.
   */
  const woolByColour = new Map<number, THREE.Texture>([
    [P.textile, navyTex],
    [P.accent, cranberryTex],
  ]);
  const woolFor = (color: number): THREE.Texture => {
    let t = woolByColour.get(color);
    if (!t) {
      t = woolTexture(color);
      woolByColour.set(color, t);
    }
    return t;
  };
  const cushion = (
    x: number,
    y: number,
    z: number,
    ry: number,
    color: number,
    size: number,
    lean: number
  ): void => {
    const g = place(x, z, ry);
    const tex = woolFor(color);
    const pad = panel(size, size * 0.78, 0.13, tex, color, 0, y, 0, [1, 1]);
    pad.rotation.x = lean;
    g.add(pad);
    g.add(b(size - 0.04, 0.012, 0.14, shade(hex(color), -0.12), 0, y + size * 0.36, 0));
    g.add(b(size - 0.04, 0.012, 0.14, shade(hex(color), -0.12), 0, y - size * 0.36, 0));
  };
  /*
   * The lounge seating carries none.
   *
   * Page 07 inventories fourteen scatter cushions and four throws, and
   * seven of the cushions and two of the throws used to sit on the sofa
   * and the two armchairs. At this texel density a leaning 0.36 x 0.28 x
   * 0.13 pad does not read as wool: it reads as a crate, and three of
   * them on one sofa read as a stack of crates somebody left on the
   * furniture. The sofa and the armchairs are upholstered pieces with
   * their own seat and back cushions already modelled, and they look
   * like sofas without anything loose on top.
   *
   * So the count is deliberately short of page 07 here, on the user's
   * instruction. The seven that remain are the ones that are seating
   * rather than decoration: four in the alcove, where the bench has no
   * back of its own, and three on the hearth rug, where they are what
   * you sit on.
   */
  // The alcove: navy against the back, cranberry in the corner.
  cushion(7.72, 0.62, 1.6, -Math.PI / 2, P.textile, 0.32, -0.5);
  cushion(7.72, 0.62, 2.4, -Math.PI / 2, P.textile, 0.32, -0.5);
  cushion(7.6, 0.58, 1.38, -Math.PI / 2 + 0.6, P.accent, 0.28, -0.48);
  cushion(7.6, 0.58, 2.62, -Math.PI / 2 - 0.6, P.accent, 0.28, -0.48);
  // Two floor cushions on the hearth rug, outside the fire buffer.
  cushion(-6.2, 0.1, -2.7, 0.4, P.textile, 0.46, Math.PI / 2 - 0.08);
  cushion(-4.85, 0.1, -3.2, -0.5, P.textile, 0.44, Math.PI / 2 - 0.08);
  cushion(-5.55, 0.1, -2.5, 0.1, P.accent, 0.42, Math.PI / 2 - 0.06);

  /**
   * P08: twenty-four spines on two low shelves, plus four open books.
   *
   * The spines are drawn into one texture rather than modelled as
   * twenty-four boxes — at the distance a shelf is read from, a merged
   * strip of drawn spines carries more variation than two dozen cubes
   * would, and costs one draw call instead of twenty-four.
   */
  const lowShelf = (x: number, z: number, ry: number, len: number): void => {
    const g = place(x, z, ry);
    g.add(panel(len, 0.05, 0.34, darkBoardTex, P.wood, 0, 0.82, 0, [2, 1]));
    g.add(panel(len, 0.05, 0.34, darkBoardTex, P.wood, 0, 0.44, 0, [2, 1]));
    g.add(b(len + 0.04, 0.05, 0.36, P.wood, 0, 0.02, 0));
    g.add(b(len + 0.06, 0.012, 0.38, P.shadow, 0, 0.005, 0));
    for (const sx of [-1, 1] as const) {
      g.add(b(0.05, 0.84, 0.34, P.wood, sx * (len / 2 + 0.02), 0.42, 0));
    }
    g.add(b(len, 0.05, 0.04, P.wood, 0, 0.6, -0.16));
    // Two rows of spines, each leaning a little differently.
    for (const [sy, rep] of [[0.63, 1], [0.25, 1]] as const) {
      const row = panel(len - 0.1, 0.3, 0.22, spineTex, P.paper, 0, sy, 0.02, [rep * 3, 1]);
      g.add(row);
      g.add(b(len - 0.12, 0.02, 0.24, P.shadow, 0, sy - 0.15, 0.02));
    }
    add(x, 0.45, z, ry === 0 || Math.abs(ry) === Math.PI ? len : 0.38, 0.9, ry === 0 || Math.abs(ry) === Math.PI ? 0.38 : len);
  };
  lowShelf(-IX + WT / 2 + 0.2, 1.9, Math.PI / 2, 1.8);
  lowShelf(IX - WT / 2 - 0.2, 4.5, -Math.PI / 2, 1.8);

  // The four open books: two on the long table, one on the lounge table,
  // one on the alcove's lap desk.
  {
    const g = place(0.5, 0, 0);
    studyKit(g, -0.95, 0.75, -0.26, P.textile, { open: true });
    studyKit(g, 0.9, 0.75, 0.26, P.accent, { open: true });
    studyKit(g, 0.1, 0.75, -0.26, P.wood, { laptop: true });
    studyKit(g, -0.3, 0.75, 0.26, P.textile, {});
    studyKit(g, 1.08, 0.75, -0.26, P.paper, {});
    studyKit(g, -1.0, 0.75, 0.26, P.accent, {});
    mug(g, 0.5, 0.754, -0.3, true);
    mug(g, -0.55, 0.754, 0.3, false);
  }
  {
    const g = place(-5.5, 0.6, 0);
    studyKit(g, -0.22, 0.48, 0.0, P.paper, { open: true });
    mug(g, 0.3, 0.484, -0.08, false);
    // A stack of three on the far corner.
    //
    // West corner, not east: page 09's tray gets four points on this
    // table, one each for the sofa's room-side seat and both armchairs,
    // and the east corner is the sofa seat's. A book stack and a plate
    // of pie in the same 12 cm is two objects inside each other.
    for (let i = 0; i < 3; i++) {
      g.add(b(0.19 - i * 0.012, 0.032, 0.25 - i * 0.012, [P.textile, P.accent, P.wood][i]!, -0.43, 0.5 + i * 0.033, 0.25));
    }
  }
  {
    const g = place(6.99, 1.6, -Math.PI / 2);
    studyKit(g, 0, 0.76, 0, P.textile, { open: true });
  }

  /**
   * P09: three frosted glass lanterns with an enclosed LED candle.
   *
   * Page 08 is firm that there is no exposed flame beyond the hearth, so
   * these are closed boxes of frosted glass with a warm core and a lid.
   * Two carry a light; the third sits in the alcove, which already has
   * its own reading lamp, and would be a fourth point light for nothing.
   */
  const lantern = (x: number, y: number, z: number, lit: boolean): void => {
    group.add(b(0.17, 0.03, 0.17, P.metal, x, y + 0.015, z));
    group.add(b(0.19, 0.004, 0.19, P.shadow, x, y + 0.002, z));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        group.add(b(0.016, 0.24, 0.016, P.metal, x + sx * 0.065, y + 0.15, z + sz * 0.065));
      }
    }
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.22, 0.12),
      new THREE.MeshBasicMaterial({
        color: lit ? tint(P.warm) : P.cool,
        transparent: true,
        opacity: lit ? 0.72 : 0.3,
        depthWrite: false,
      })
    );
    glass.position.set(x, y + 0.15, z);
    group.add(glass);
    flat.push(glass);
    lampShades.push(glass);
    // The candle inside it, and the vented lid and ring handle on top.
    group.add(b(0.05, 0.1, 0.05, lit ? P.warm : P.paper, x, y + 0.1, z));
    group.add(b(0.2, 0.035, 0.2, P.metal, x, y + 0.28, z));
    group.add(b(0.14, 0.03, 0.14, P.metal, x, y + 0.31, z));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 12), m(P.metal));
    ring.position.set(x, y + 0.35, z);
    group.add(ring);
    if (!lit) return;
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.34, 3.4, 1.6);
    light.position.set(x, y + 0.16, z);
    group.add(light);
    lights.push(light);
  };
  lantern(-5.78, 0.48, 0.42, true);
  lantern(-5.5 + 0.9, 1.59, -IZ + WT / 2 + 0.34, true);
  lantern(-3.6, 0.48, IZ - WT / 2 - 0.3, false);

  /**
   * P10: two mountain prints and one carved wooden snowflake. Muted, no
   * logos — page 08 — so the prints are the same pale ridges as the
   * exterior, drawn small and framed in the room's own timber.
   */
  const print = (x: number, y: number, z: number, ry: number, w: number, h: number): void => {
    const g = place(x, z, ry);
    g.add(b(w + 0.09, h + 0.09, 0.05, P.wood, 0, y, 0));
    g.add(b(w + 0.03, h + 0.03, 0.03, P.shadow, 0, y, -0.02));
    const art = panel(w, h, 0.02, mountainTexture(), P.sky, 0, y, -0.03, [1, 1]);
    g.add(art);
    g.add(b(w, 0.012, 0.03, shade(hex(P.wood), 0.08), 0, y + h / 2, -0.032));
  };
  print(-IX + WT / 2 + 0.04, 1.95, -2.4, Math.PI / 2, 0.86, 0.62);
  print(IX - WT / 2 - 0.04, 1.8, 4.5, -Math.PI / 2, 0.74, 0.54);
  {
    // The carved snowflake, over the mantel: six arms with a barb on each.
    const sx = HEARTH_X;
    const sy = 2.1;
    const sz = BREAST_Z + 0.04;
    const arms: Piece[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      arms.push({ w: 0.56, h: 0.07, d: 0.045, x: sx, y: sy, z: sz, rz: a });
      for (const s2 of [-1, 1] as const) {
        arms.push({
          w: 0.17,
          h: 0.05,
          d: 0.04,
          x: sx + Math.cos(a) * 0.18 * s2,
          y: sy + Math.sin(a) * 0.18 * s2,
          z: sz,
          rz: a + s2 * 0.9,
        });
      }
    }
    scatter(group, P.wood2, arms);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), m(P.wood));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(sx, sy, sz + 0.015);
    group.add(hub);
  }

  /* ------------------- the exterior boundary and A01 ------------------ */

  /**
   * Page 04: "Snow-covered pines and ridge, pale mountains, soft blue
   * twilight, snow on sill and distant path."
   *
   * Four layers, nearest first: modelled pines just outside the glass, a
   * drawn pine ridge, the mountains, and the snow field they all stand
   * in. Everything here is unlit. It is outdoors in its own dusk, and
   * running it through the hearth's warm point light would put firelight
   * on a mountain two kilometres away — which is the one thing page 02
   * forbids by name.
   */
  {
    // The snow field, a little below the lodge floor so the drifts read
    // as being outside and under the sill rather than level with it.
    const groundTex = snowGroundTexture();
    groundTex.repeat.set(5, 5);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(190, 190),
      new THREE.MeshBasicMaterial({ map: groundTex })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.24;
    ground.renderOrder = -30;
    group.add(ground);
    flat.push(ground);

    /**
     * The two drawn bands, as open cylinders round the lodge.
     *
     * A cylinder rather than four flat backdrops: the camera is allowed
     * outside the shell, and four planes meet at four corners you can
     * see the join of. A ring has no corners and costs the same.
     */
    /*
     * renderOrder, and the mountains opaque, because of how three sorts.
     *
     * A shell panel that is mid-fade is transparent with depthWrite off,
     * so it leaves the opaque queue and is sorted back to front by its
     * bounding-sphere centre. These rings are centred on the room, so
     * their centre is a couple of metres from the lens while the south
     * wall's is eleven -- three sorts the ring as the nearer object and
     * draws it last, straight over the wall. The room then has a hole in
     * it for as long as the fade lasts, which is how a lit interior came
     * to show mountains through a solid wall every second or third run.
     *
     * The mountain ring has no alpha, so it belongs in the opaque queue
     * anyway. The pine ring needs its alpha above the treeline and stays
     * transparent, but a negative renderOrder keeps it behind anything of
     * the room's that is fading.
     */
    const band = (
      tex: THREE.Texture,
      radius: number,
      height: number,
      y: number,
      repeat: number,
      cutout: boolean,
      order: number
    ): void => {
      tex.repeat.set(repeat, 1);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 40, 1, true),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: cutout,
          side: THREE.BackSide,
          depthWrite: !cutout,
        })
      );
      mesh.position.y = y;
      mesh.renderOrder = order;
      group.add(mesh);
      flat.push(mesh);
    };
    // Radius, height and centre are one proportion: the ring has to put
    // its ridge line a little above a seated eye and its summits inside
    // the 27 degrees a picture window admits, or the mountains are
    // geometry nobody ever sees. 62 did exactly that, and sat deep enough
    // in the fog to be erased as well.
    band(mountainTexture(), 36, 31.5, 7.6, 2, false, -20);
    band(pineTexture(), 29, 18, 4.2, 7, true, -10);

    /**
     * A04: the pines you can actually see out of the windows, modelled
     * rather than drawn, because page 11 asks for tips that sway 1-3
     * degrees over 5-8 s and a texture cannot do that.
     *
     * Eight of them, kept clear of the two east openings' sight lines so
     * they frame the view rather than block it.
     */
    const pine = (px: number, pz: number, h: number, seed: number): void => {
      const g = new THREE.Group();
      g.position.set(px, -0.2, pz);
      // Turned off the grid, so eight trees from one factory do not line
      // up their corners with each other and with the lodge.
      g.rotation.y = seed * 0.71;
      group.add(g);
      const dark = mute(hex(P.leaf), 0.72, 0.015);
      const lit = mute(hex(P.leaf), 0.6, 0.08);
      const snow = mute(hex(P.paper), 0.22, 0);
      /*
       * Six equal boxes, each capped edge to edge with pale snow, stacked
       * into a striped tower -- through a picture window the first pass of
       * these read as an office block, not a conifer. What fixes it is the
       * taper and the banding, in that order: eleven tiers on a power
       * curve so the skirt narrows all the way up, overlapping rather than
       * stacking, and snow only on every other tier and inset from the
       * edge, so the eye reads needles under snow instead of a layer cake.
       */
      const TIERS = 11;
      const baseW = h * 0.36;
      g.add(b(0.26, h * 0.3, 0.26, mute(hex(P.wood), 0.6, -0.06), 0, h * 0.15, 0));
      for (let i = 0; i < TIERS; i++) {
        const t = i / (TIERS - 1);
        const w = baseW * Math.pow(1 - t, 0.62) + 0.2;
        const th = h * 0.085;
        const tier = new THREE.Group();
        tier.position.y = h * 0.2 + t * h * 0.68;
        g.add(tier);
        tier.add(b(w, th, w, i % 2 ? dark : lit, 0, 0, 0));
        if (i % 2 === 0 && w > 0.75) {
          tier.add(b(w * 0.9, h * 0.016, w * 0.9, snow, 0, th * 0.52, 0));
        }
        if (i >= TIERS - 4) {
          branches.push({ mesh: tier, phase: seed + i, amp: 0.009 + (i - TIERS + 4) * 0.006 });
        }
      }
      // The leader, and the drift banked against the foot of the trunk.
      g.add(b(0.24, h * 0.11, 0.24, dark, 0, h * 0.93, 0));
      g.add(b(0.28, h * 0.02, 0.28, snow, 0, h * 0.99, 0));
      g.add(b(1.3, 0.28, 1.3, mute(hex(P.cool), 0.4, 0.02), 0, 0.09, 0));
    };
    /*
     * East of the glass they stand well back and off both window axes
     * (page 04's openings are centred on z -3.9 and -0.5, 2.4 m wide).
     * At twelve metres out a nine-metre tree fills the whole opening and
     * the mountains behind it are never seen; at twenty-plus it frames
     * the view, which is what page 04 asks the pines to do.
     */
    pine(21.5, -9.4, 8.4, 1);
    pine(23.5, -3.6, 9.4, 2);
    pine(19.8, 3.2, 7.4, 3);
    pine(25.0, 8.2, 9.0, 4);
    // North and west, where there is only the one small clerestory.
    pine(-3.2, -13.4, 7.8, 5);
    pine(3.6, -15.2, 8.8, 6);
    pine(9.4, -12.6, 6.8, 7);
    pine(-11.4, -11.6, 7.4, 8);

    /**
     * A01: continuous two-layer snow, far and near.
     *
     * Generated in polar coordinates from a radius that clears the
     * lodge's own corners, so no flake is ever inside the room — page 11
     * is explicit that weather belongs outside the glass, and page 16
     * checks for exactly that.
     */
    const flake = flakeTexture();
    const layer = (count: number, size: number, fall: number, drift: number, top: number): void => {
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 10.6 + Math.random() * 25;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = Math.random() * top;
        pos[i * 3 + 2] = Math.sin(a) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const points = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          map: flake,
          color: 0xf2f8fd,
          size,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          sizeAttenuation: true,
        })
      );
      group.add(points);
      flat.push(points);
      snowfall.push({ points, fall, drift, top, floor: -0.2 });
    };
    // Far: small and slow. Near: larger and quicker, which is the whole
    // reason there are two — one layer of snow reads as a screen effect.
    layer(760, 0.1, 0.65, 0.16, 15);
    layer(420, 0.2, 1.55, 0.34, 15);
  }

  /* ------------------------------ lighting ---------------------------- */

  /**
   * Page 13's four values, as eleven lights.
   *
   * Cool window light, ceiling ambient and the dusk exterior are the
   * preset's business and live in shared/rooms.ts; what is here is the
   * practical lighting: the hearth at 0.70 with a 2 m reach, and the
   * desk lamps at 0.58 over 0.7 m pools.
   *
   * There is one lamp per pair of desks rather than one per desk. Eight
   * brass hoods are eight things you can see, but eight point lights in
   * a room this size is a shader cost the 30 fps mobile target on page
   * 15 will not take, and two desks 1 m apart pool into one light
   * anyway. Eleven is the whole room's budget, and every one of them is
   * a localised mask over something the player reads by.
   */
  const deskLamp = (x: number, y: number, z: number): void => {
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.58 * 1.7, 2.6, 1.7);
    light.position.set(x, y, z);
    group.add(light);
    lights.push(light);
  };
  deskLamp(IX - 1.0, 1.0, -4.9);
  deskLamp(IX - 1.0, 1.0, -2.9);
  deskLamp(-0.6 + 0.85, 1.05, IZ - 0.8);
  deskLamp(2.8 + 0.85, 1.05, IZ - 0.8);

  /* The alcove's own reading lamp, on a swan neck off the head beam */
  {
    const ax = ALCOVE_X + 0.3;
    const az = (ALCOVE_Z0 + ALCOVE_Z1) / 2;
    group.add(b(0.08, 0.3, 0.08, P.metal, ax, 2.05, az));
    group.add(b(0.5, 0.06, 0.06, P.metal, ax + 0.22, 1.9, az));
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.16, 12, 1, true),
      surface({ color: P.metal, side: THREE.DoubleSide })
    );
    hood.rotation.x = Math.PI;
    hood.position.set(ax + 0.44, 1.82, az);
    group.add(hood);
    lampShades.push(hood);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    bulb.position.set(ax + 0.44, 1.76, az);
    group.add(bulb);
    deskLamp(ax + 0.44, 1.7, az);
  }

  /* The cocoa station's strip, under the shelf over the counter */
  {
    const cz = -IZ + WT / 2 + 0.2;
    group.add(b(2.0, 0.07, 0.3, P.wood, 0, 1.62, cz));
    group.add(b(2.04, 0.03, 0.34, P.wood2, 0, 1.67, cz));
    for (const sx of [-1, 1] as const) {
      group.add(b(0.06, 0.52, 0.26, P.wood, sx * 0.95, 1.36, cz));
    }
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.05, 0.1),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    strip.position.set(0, 1.56, cz + 0.08);
    group.add(strip);
    lampShades.push(strip);
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.5 * 1.7, 3.0, 1.6);
    light.position.set(0, 1.44, cz + 0.2);
    group.add(light);
    lights.push(light);
  }

  /**
   * Two pendants over the long study table, hung off the tie beams.
   *
   * Six seats is the most of any zone and the middle of the room is the
   * furthest point from both the hearth and the windows, so without
   * these the table is the one place in the lodge you could not read.
   */
  // The batten they actually hang from, spanning the two middle beams.
  // Without it the rods stopped in mid-air: the beams are at x -2.4 and
  // 2.4 and the table they light is between them.
  group.add(b(BEAM_X[2]! - BEAM_X[1]!, 0.1, 0.13, P.wood2, 0, EAVE - 0.2, 0));
  for (const px of [-0.6, 1.6]) {
    const beam = EAVE - 0.26;
    group.add(b(0.03, beam - 1.72, 0.03, P.metal, px, (beam + 1.72) / 2, 0));
    group.add(b(0.14, 0.05, 0.14, P.metal, px, beam - 0.02, 0));
    const shade3 = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.2, 14, 1, true),
      surface({ color: P.metal, side: THREE.DoubleSide })
    );
    shade3.rotation.x = Math.PI;
    shade3.position.set(px, 1.72, 0);
    group.add(shade3);
    lampShades.push(shade3);
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    glass.position.set(px, 1.65, 0);
    glass.scale.set(1, 0.8, 1);
    group.add(glass);
    // 0.34, not the desk lamps' 0.58: this one sits a hand's width under a
    // shelf and a hand's width off a cream wall, and at lamp strength it
    // burned a white hole in the plaster behind it.
    const light = new THREE.PointLight(tint(P.warm), lamp * 0.34 * 1.8, 3.0, 1.7);
    light.position.set(px, 1.5, 0.1);
    group.add(light);
    lights.push(light);
  }

  /* --------------------------- the air -------------------------------- */

  const motes = makeDust(40, { x: 15, y: 2.4, z: 11 }, P.textile2, 0.045, 0.22);
  group.add(motes);

  /* ---------------------- into the game's units ----------------------- */

  /**
   * Everything above is drawn in the spec's metres. The lodge is set
   * down in the game larger than that — see LODGE_SCALE for why — and
   * the seats in shared/rooms.ts are already written in the scaled
   * units, so this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(LODGE_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(LODGE_SCALE);
    c.max.multiplyScalar(LODGE_SCALE);
  }

  // And a point light's reach is a distance in metres rather than a
  // transform: scaling moved the lamps apart but left each one lighting
  // the same small sphere. The intensity goes up with it, because that
  // is the same falloff curve read at the new radius.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= LODGE_SCALE;
    pl.intensity *= Math.pow(LODGE_SCALE, pl.decay);
  }

  /* ------------------------------ seats ------------------------------- */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /* ----------------------------- the loop ----------------------------- */

  /**
   * Everything that moves, on one clock.
   *
   * Page 11's continuous motion contract: delta time rather than frame
   * count, staggered phases, and nothing that stops because the player
   * is idle. The flame runs on its own 12 fps accumulator so it looks
   * the same on a 30 fps phone as on a 60 fps desktop, and the snow is
   * recycled in place rather than respawned, so the particle count
   * cannot grow over the 30-minute endurance check on page 16.
   */
  let flameClock = 0;
  const tick = (t: number, dt: number): void => {
    // A02: 10-14 flame shapes a second, 0.85-1.1 scale.
    flameClock += dt;
    if (flameClock > 1 / 12) {
      flameClock = 0;
      for (const f of flames) {
        const s = 0.85 + Math.random() * 0.25;
        f.core.scale.set(0.8 + Math.random() * 0.5, s, 0.8 + Math.random() * 0.4);
        f.core.position.y = FIRE_BASE + 0.24 + s * 0.05;
        f.tip.scale.set(0.7 + Math.random() * 0.6, 0.7 + Math.random() * 0.7, 0.8);
        f.tip.position.y = f.core.position.y + 0.14 * s;
      }
    }
    // A03: 2-4% irregular warmth on the hearth, and nowhere else.
    if (fire) {
      fire.intensity =
        0.7 * 2.4 * Math.pow(LODGE_SCALE, 1.55) *
        (1 + Math.sin(t * 7.3) * 0.016 + Math.sin(t * 2.9) * 0.014 + Math.sin(t * 17.1) * 0.008);
    }
    // Embers: up through the guard, and recycled at the top of it.
    if (ember) {
      const a = ember.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) + dt * (0.3 + (i % 5) * 0.06);
        let x = a.getX(i) + Math.sin(t * 2 + i) * dt * 0.05;
        if (y > ember.base + 0.95) {
          y = ember.base + 0.05;
          x = ember.x + (Math.random() - 0.5) * 0.7;
        }
        a.setX(i, x);
        a.setY(i, y);
      }
      a.needsUpdate = true;
    }
    // A01: the snow, falling and drifting, recycled at the ground.
    for (const s of snowfall) {
      const a = s.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        const y = a.getY(i) - dt * s.fall;
        if (y < s.floor) {
          // New column, not the old one drifted sideways: the drift would
          // otherwise walk every flake in one direction forever.
          const ang = Math.random() * Math.PI * 2;
          const r = 10.6 + Math.random() * 25;
          a.setX(i, Math.cos(ang) * r);
          a.setY(i, s.top);
          a.setZ(i, Math.sin(ang) * r);
          continue;
        }
        a.setY(i, y);
        a.setX(i, a.getX(i) + Math.sin(t * 0.4 + i * 0.07) * dt * s.drift);
      }
      a.needsUpdate = true;
    }
    // A04: pine tips, 1-3 degrees over 5-8 s, every tier on its own phase.
    for (const br of branches) {
      br.mesh.rotation.z = Math.sin(t * 0.9 + br.phase) * br.amp;
      br.mesh.rotation.x = Math.cos(t * 0.72 + br.phase * 1.4) * br.amp * 0.7;
    }
    // A09: the frosted edge, 8-12%, drifting over 20-40 s per window.
    for (const f of frosts) {
      f.mat.opacity = 0.08 + (0.5 + 0.5 * Math.sin((t / f.period) * Math.PI * 2 + f.phase)) * 0.04;
    }
  };

  // Referenced so the kettle's anchor is not dropped by the bundler
  // before the gameplay pass needs it; A05's steam is that pass's.
  root.userData['kettle'] = kettleAt;

  return {
    group: root,
    colliders,
    seats,
    lampShades,
    lights,
    dust: motes,
    shell,
    // Under the tie beams (their underside is at EAVE - 0.28, so 4.02 world)
    // and well clear of the wainscot capping at 2.35, so the cream upper
    // wall fades with its own wall and the roof fades on its own.
    ceilingY: (EAVE - 0.45) * LODGE_SCALE,
    tick,
  };
}
