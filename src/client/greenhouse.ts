import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { GREENHOUSE_PALETTE as P, GREENHOUSE_SCALE, LAYOUTS } from '../shared/rooms';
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
 * Fern & Bloom Greenhouse.
 *
 * The fifth room, built from its environment spec: a 16 x 12 m
 * conservatory under a gabled glass roof, with sixteen study seats
 * arranged around a circulating fountain, and spring rain on the glass
 * from the moment you walk in until the moment you leave.
 *
 * Everything the spec inventories is here and nothing stands in for
 * anything else: eight architecture assets (page 04), twelve pieces of
 * furniture at the counts and dimensions of pages 05-06, and twelve
 * kinds of prop from pages 07-08. The asset IDs are kept in the
 * comments so a thing on screen can be traced back to the line of the
 * spec that asked for it.
 *
 * Every length below is the spec's own metre. The whole group is scaled
 * by GREENHOUSE_SCALE at the end — see shared/rooms.ts for why — so the
 * proportions on screen are exactly page 05's and only the unit changes.
 *
 * ONE number here is this build's rather than the plan's. Page 04 asks
 * for a "gabled 35 degree roof" and page 03 for a 16 x 12 m plan with
 * the ridge at 5.0 m and the eaves at 3.0 m. Those cannot both be true:
 * 2.0 m of rise over a 6 m half-span is 18.4 degrees, and a true 35
 * degrees over the same span would put the ridge at 7.2 m. The envelope
 * wins, because the floor plan, the glazing modules, the camera cutaway
 * and every sightline in the room are measured against it, while the
 * angle is only a description of the slope between two heights the plan
 * already fixes. So the roof is a gable from 3.0 m at the eaves to
 * 5.0 m at the ridge, and the ridge runs along the long axis.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.greenhouse;

/**
 * The two atmospheres page 13 defines.
 *
 * SPRING RAIN is the default and the one page 01 opens on. CLEAR
 * MORNING is the other half of the same state machine, not a second
 * room: the shell, the furniture and the planting are identical, and
 * what changes is the rain, the vents, the sky, the butterflies and
 * how hard the task lamps are working.
 *
 * Page 13's constraint is the important one: "Never combine clear blue
 * sky with heavy roof rain." Everything weather-dependent is held in
 * one of two lists and switched together, so the two can never drift
 * apart into a sunny room with rain on the roof.
 */
export type Weather = 'rain' | 'clear';

/** Swaps a built conservatory between its two atmospheres. */
export function setGreenhouseWeather(room: RoomBuild, mode: Weather): void {
  const fn = room.group.userData['setWeather'] as ((w: Weather) => void) | undefined;
  fn?.(mode);
}

/** Which atmosphere a built conservatory is showing. */
export function greenhouseWeather(room: RoomBuild): Weather {
  return (room.group.userData['weather'] as Weather | undefined) ?? 'rain';
}

/**
 * The screenshot harness and the preview server ask for an atmosphere
 * with `?weather=clear`, so both can be photographed and compared. A
 * real post never carries the parameter and always opens on the
 * spec's default.
 */
function requestedWeather(): Weather {
  if (typeof location === 'undefined') return 'rain';
  try {
    return new URLSearchParams(location.search).get('weather') === 'clear' ? 'clear' : 'rain';
  } catch {
    return 'rain';
  }
}

/* ---------------------------- the envelope -------------------------- */

/** Half the conservatory, inner faces: 16 m by 12 m. */
const IX = 8;
const IZ = 6;
/** ARCH-01: eaves and ridge. The ridge runs along x, over z = 0. */
const EAVE = 3.0;
const RIDGE = 5.0;
/** ARCH-02: 0.55 m solid plinth under 1.25 m glazing modules. */
const PLINTH = 0.55;
const MODULE = 1.25;
/** ARCH-01: 1.2 m roof pane modules between slim metal ribs. */
const PANE = 1.2;
/** ARCH-04: raised beds, 0.45 m tall and 0.6 m deep. */
const BED_H = 0.45;
const BED_D = 0.6;
/** ARCH-06: fountain basin, 2.1 m across and 0.52 m high, at the middle. */
const FOUNT_R = 1.05;
const FOUNT_H = 0.52;
/** ARCH-07: the south-west double door, 1.6 m of clear opening. */
const DOOR_W = 1.6;
const DOOR_H = 2.1;
const DOOR_X = -6;

/** ARCH-04: cedar-lined bed soil, named on page 04 beside the asset. */
const SOIL = 0x59473b;
/** P01: fern tips, named on page 07 beside the asset. */
const FERN_TIP = 0x8bb778;
/** P04: the yellow heart of a cream daisy, named on page 07. */
const DAISY_EYE = 0xd8ae53;
/** P08: fountain pebbles, named on page 08. */
const PEBBLE = 0x88998b;

/** The pitch of one roof slope, in radians. Signed by which side it is. */
const SLOPE = Math.atan2(RIDGE - EAVE, IZ);
/** Length of one rafter, eave to ridge. */
const RAFTER = Math.hypot(IZ, RIDGE - EAVE);

/* ----------------------------- textures ----------------------------- */

/**
 * ARCH-03: 60 x 60 cm limestone paving with 5 mm seams.
 *
 * Four tiles across a 64 px texture, so one repeat is 2.4 m and a tile
 * is sixteen pixels — big enough to carry its own mottle. The seam is a
 * single darker row, which at 5 mm against a 600 mm tile is almost
 * exactly right.
 */
function limestoneTexture(): THREE.Texture {
  const base = hex(P.floor);
  return canvasTex(64, (ctx, s) => {
    const tile = s / 4;
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        // Each tile cut from a slightly different block.
        ctx.fillStyle = shade(base, (((tx * 7 + ty * 13) % 5) - 2) * 0.012);
        ctx.fillRect(tx * tile, ty * tile, tile, tile);
        // Mottle: limestone is not a flat colour anywhere.
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.02 : -0.025);
          ctx.fillRect(
            tx * tile + Math.random() * (tile - 3),
            ty * tile + Math.random() * (tile - 3),
            1 + Math.random() * 3,
            1 + Math.random() * 2
          );
        }
      }
    }
    ctx.fillStyle = shade(base, -0.1);
    for (let i = 0; i <= 4; i++) {
      ctx.fillRect(0, i * tile - 1, s, 1);
      ctx.fillRect(i * tile - 1, 0, 1, s);
    }
  });
}

/**
 * ARCH-02: the low plinth the glazing stands on.
 *
 * Page 03 calls it a "low brick plinth" and page 04 gives ARCH-02 the
 * base and trim #E6EFE3 / #263E36. Both are true of a limewashed brick
 * plinth, which is what this is: brick coursing, painted the envelope
 * colour, with the joints picked out in the trim. Reading page 04's
 * token as decorative and leaving the plinth bare brick is what made
 * the first build read as a dark Victorian cage instead of a bright
 * conservatory, which page 02's forbidden directions rule out by name.
 */
function plinthTexture(): THREE.Texture {
  const base = hex(P.wall);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = mute(hex(P.shadow), 0.35, 0.44);
    ctx.fillRect(0, 0, s, s);
    const h = s / 8;
    for (let r = 0; r < 8; r++) {
      const off = r % 2 ? h : 0;
      for (let c = -1; c < 4; c++) {
        ctx.fillStyle = shade(base, (((r * 5 + c * 3) % 4) - 1.5) * 0.018);
        ctx.fillRect(c * h * 2 + off + 1, r * h + 1, h * 2 - 2, h - 2);
      }
    }
  });
}

/**
 * F01, F03, F05: pale timber, satin, with the restrained grain and the
 * one-pixel edge highlight pages 05 and 06 ask for.
 */
function timberTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.55 ? 0.04 : -0.05);
      ctx.fillRect(0, Math.random() * s, s, 1);
    }
    // Two knots, because a board with none reads as laminate.
    for (let i = 0; i < 2; i++) {
      const kx = Math.random() * s;
      const ky = Math.random() * s;
      ctx.fillStyle = shade(base, -0.09);
      ctx.fillRect(kx, ky, 3, 2);
    }
    ctx.fillStyle = shade(base, 0.09);
    ctx.fillRect(0, 0, s, 1);
  });
}

/**
 * F02, F10: matte sealed sage wood — "visible long grain; round corners
 * and slightly darker end grain", page 05.
 */
function sageWoodTexture(): THREE.Texture {
  const base = hex(P.wood);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.035 : -0.04);
      const y = Math.random() * s;
      ctx.fillRect(0, y, s, 1);
    }
    // The darker end grain, as a band at each end of the run.
    ctx.fillStyle = shade(base, -0.07);
    ctx.fillRect(0, 0, 2, s);
    ctx.fillRect(s - 2, 0, 2, s);
  });
}

/**
 * F04, F07: woven rattan — "woven or upholstered surface; subtle seam,
 * compressed seat, no glossy sheen", page 05.
 */
function rattanTexture(color: number | string): THREE.Texture {
  const base = typeof color === 'number' ? hex(color) : color;
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = shade(base, -0.06);
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const over = ((x / 4 + y / 4) % 2) === 0;
        ctx.fillStyle = shade(base, over ? 0.055 : -0.02);
        if (over) ctx.fillRect(x, y + 1, 4, 2);
        else ctx.fillRect(x + 1, y, 2, 4);
      }
    }
  });
}

/**
 * F06, P10: cream cushion linen — "matte ceramic, paper or textile per
 * object; warm off-white, not pure white", page 05.
 */
function linenTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      for (let x = 0; x < s; x += 2) {
        ctx.fillStyle = shade(base, (x + y) % 4 === 0 ? 0.028 : -0.024);
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // The seam page 08 asks to be visible on a cushion.
    ctx.fillStyle = shade(base, -0.08);
    ctx.fillRect(0, s / 2 - 1, s, 1);
  });
}

/**
 * ARCH-04: the cedar boarding of a raised bed. Page 04 gives it the
 * base #B58E63, so it is timber-faced, not masonry.
 */
function cedarTexture(): THREE.Texture {
  const base = hex(P.wood2);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const board = s / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = shade(base, (((i * 3) % 3) - 1) * 0.03);
      ctx.fillRect(0, i * board, s, board - 1);
      for (let g = 0; g < 7; g++) {
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.035 : -0.045);
        ctx.fillRect(Math.random() * s, i * board + 2 + Math.random() * (board - 5), 7, 1);
      }
      // The shadow gap between boards, which is what makes it read as
      // boarding rather than as a painted panel.
      ctx.fillStyle = mute(hex(P.shadow), 0.4, 0.14);
      ctx.fillRect(0, i * board + board - 1, s, 1);
    }
  });
}

/** ARCH-04: the soil in a raised bed, with grit and a little bark. */
function soilTexture(): THREE.Texture {
  const base = hex(SOIL);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.05);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1);
    }
  });
}

/** ARCH-08: the cream retractable shade mesh over the tea station. */
function shadeClothTexture(): THREE.Texture {
  const base = hex(P.paper);
  const t = canvasTex(32, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = `${base}c0`;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = shade(base, -0.12);
    for (let i = 0; i < s; i += 4) {
      ctx.fillRect(i, 0, 1, s);
      ctx.fillRect(0, i, s, 1);
    }
  });
  return t;
}

/**
 * A01: rain on the glass — two layers of falling streaks at a 5 degree
 * slant, which is what page 11 asks for.
 *
 * Drawn once and used on both the roof and the walls; the two layers
 * come from two sheets scrolled at different speeds, not from two
 * textures, so the repeat never lines up with itself.
 */
function rainGlassTexture(density: number): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const slant = Math.tan((5 * Math.PI) / 180);
    for (let i = 0; i < density; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const len = 14 + Math.random() * 46;
      // Water on glass is mostly *darker* than the sky behind it, with
      // only the odd lit edge. Drawing every streak pale was why the
      // first build had rain the camera could not see: pale on pale.
      ctx.strokeStyle =
        i % 4 === 0
          ? `rgba(240,250,252,${0.3 + Math.random() * 0.35})`
          : `rgba(46,72,64,${0.16 + Math.random() * 0.3})`;
      // Two to three pixels, not one. A one-pixel streak on a texture
      // minified across a sixteen-metre roof is averaged away by the
      // mipmap chain before it ever reaches a fragment, which is why
      // the first build had rain in the scene and none on the screen.
      ctx.lineWidth = 2 + Math.round(Math.random());
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + slant * len, y + len);
      ctx.stroke();
    }
  });
  noMips(t);
  return t;
}

/**
 * Keeps a thin-feature texture thin.
 *
 * Rain streaks and droplet beads are a few pixels wide on purpose, and
 * a mipmap chain exists precisely to average detail that small out of
 * existence. A little shimmer on moving water is the right trade.
 */
function noMips(t: THREE.Texture): void {
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
}

/** A02: beads sitting on the glass, before they run off down the slope. */
function rainBeadTexture(): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const r = 2.2 + Math.random() * 3.0;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(244,252,254,${0.34 + Math.random() * 0.3})`
          : `rgba(52,80,72,${0.16 + Math.random() * 0.22})`;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  noMips(t);
  return t;
}

/** A03: the fountain's surface — slow concentric ripple, never a mirror. */
function waterTexture(): THREE.Texture {
  const base = mute(hex(P.sky), 1.1, 0.02);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = `rgba(205,235,240,${0.1 + (i % 3) * 0.05})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, 3 + i * 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = `rgba(205,235,240,${0.08 + Math.random() * 0.1})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 3 + Math.random() * 5, 1);
    }
  });
}

/**
 * The exterior, near band: page 04's garden beds and wet gravel path.
 *
 * Deliberately cooler and less saturated than anything inside the
 * glass, which page 04 requires in as many words.
 */
function gardenTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    const leaf = mute(hex(P.leaf), 0.62, 0.0);
    const gravel = mute(hex(P.floor), 0.44, -0.1);
    ctx.fillStyle = gravel;
    ctx.fillRect(0, 0, s, s);
    // Wet gravel: darker, with standing sheen along the path.
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = shade(gravel, Math.random() > 0.5 ? 0.05 : -0.07);
      ctx.fillRect(Math.random() * s, Math.random() * s * 0.55, 2, 1);
    }
    // Planting bank behind the path.
    ctx.fillStyle = leaf;
    ctx.fillRect(0, s * 0.42, s, s * 0.58);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = shade(leaf, Math.random() > 0.5 ? 0.07 : -0.1);
      const x = Math.random() * s;
      const y = s * 0.4 + Math.random() * s * 0.5;
      ctx.fillRect(x, y, 1, 3 + Math.random() * 6);
    }
    // A few pale blooms, well desaturated — the garden is not the room.
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = mute(hex(P.accent), 0.4, 0.06);
      ctx.fillRect(Math.random() * s, s * 0.45 + Math.random() * s * 0.4, 2, 2);
    }
  });
}

/** The exterior, mid band: page 01's blurred hedges. */
function hedgeTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const base = mute(hex(P.leaf), 0.52, -0.03);
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(0, s);
    for (let x = 0; x <= s; x += 4) {
      ctx.lineTo(x, s * 0.34 + Math.sin(x * 0.07) * 4 + Math.sin(x * 0.021) * 7);
    }
    ctx.lineTo(s, s);
    ctx.closePath();
    ctx.fill();
    // Blurred, so the detail is soft blotches rather than leaves.
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.06);
      ctx.fillRect(Math.random() * s, s * 0.36 + Math.random() * s * 0.6, 4, 3);
    }
  });
}

/** The exterior, far band: page 01's distant tree canopy, hazed back. */
function canopyTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const far = mute(hex(P.leaf), 0.36, 0.06);
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * s + Math.random() * 6;
      const r = 9 + Math.random() * 13;
      const y = s * 0.62 - Math.random() * 10;
      ctx.fillStyle = shade(far, Math.random() > 0.5 ? 0.05 : -0.05);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mute(hex(P.shadow), 0.25, 0.4);
      ctx.fillRect(x - 1, y + r * 0.5, 2, s - y - r * 0.5);
    }
  });
}

/** Rain in the air outside the glass, as a scrolling transparent sheet. */
function downpourTexture(): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(228,242,246,${0.12 + Math.random() * 0.16})`
          : `rgba(70,96,90,${0.1 + Math.random() * 0.16})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 16 + Math.random() * 28);
    }
  });
  noMips(t);
  return t;
}

function overcastTexture(mode: 'rain' | 'clear'): THREE.Texture {
  const wet = mode === 'rain';
  return canvasTex(512, (ctx, s) => {
    // Page 13's clear morning is a *morning*, not a blue summer noon:
    // page 02 forbids overexposed white light and the exterior has to
    // stay cooler and duller than the planting inside. So both skies
    // are overcast; the clear one is simply higher and thinner.
    const base = wet ? mute(hex(P.sky), 0.55, 0.16) : mute(hex(P.cool), 0.5, 0.12);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    /**
     * Cloud is built from many weak overlapping blobs rather than a few
     * strong ones. Two dozen hard ellipses at a tenth of a stop apiece
     * read as oil on water, which is what the first version looked
     * like through the roof; two hundred at a fortieth read as cloud.
     */
    for (let layer = 0; layer < 4; layer++) {
      const amt = (layer % 2 ? 1 : -1) * (wet ? 0.028 : 0.022);
      const n = wet ? 90 : 60;
      for (let i = 0; i < n; i++) {
        const r = 26 + Math.random() * 90;
        ctx.fillStyle = shade(base, amt * (0.5 + Math.random()));
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * s,
          Math.random() * s,
          r,
          r * (0.34 + Math.random() * 0.34),
          Math.random() * 0.7,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
    // One brighter break where the sun is trying to get through. It is
    // the only thing that stops an overcast sky reading as a grey card,
    // and it is soft-edged for the same reason the cloud is.
    for (let i = 0; i < 3; i++) {
      const glow = ctx.createRadialGradient(
        s * 0.68,
        s * 0.32,
        6,
        s * 0.68,
        s * 0.32,
        s * (0.26 + i * 0.12)
      );
      glow.addColorStop(0, shade(base, wet ? 0.05 : 0.075));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);
    }
  });
}


/* ------------------------- the texture kit -------------------------- */

type Kit = {
  limestone: THREE.Texture;
  plinth: THREE.Texture;
  /** F01, F03, F05: pale timber. */
  timber: THREE.Texture;
  /** F02, F10, and every sage frame. */
  sage: THREE.Texture;
  /** F04: woven rattan in the main textile. */
  rattan: THREE.Texture;
  /** F07: wicker, in the secondary textile. */
  wicker: THREE.Texture;
  /** F06, P10: cream cushions. */
  cream: THREE.Texture;
  /** P10: sage cushions. */
  cushion: THREE.Texture;
  /** ARCH-04: cedar bed boarding. */
  cedar: THREE.Texture;
  /** F12: woven coir. */
  coir: THREE.Texture;
  soil: THREE.Texture;
  cloth: THREE.Texture;
};

/**
 * A textured box, as opposed to the flat-coloured ones `b` makes.
 *
 * The material colour is left white on purpose. Every texture above is
 * drawn in its own palette token already, and three multiplies the map
 * by the colour — so passing the token back in squares it and a #426B57
 * sage frame comes out near black. This is the rule page 02's colour
 * contract depends on: the token is in the texture, once.
 */
function tp(
  w: number,
  h: number,
  d: number,
  tex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  repeat: [number, number] = [1, 1]
): THREE.Mesh {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(repeat[0], repeat[1]);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    surface({ map: t, color: 0xffffff })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

/** A deterministic stream, so a returning player sees the same room. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------- furniture ----------------------------- */
/*
 * One factory per inventoried asset, each built facing +Z with its
 * width along X and its depth along Z, each with its own origin on the
 * floor. The room positions and turns them; nothing below knows where
 * it ends up, which is what lets a chair be checked on its own.
 */

/**
 * F01 Shared table, x1.
 * 3.3 x 1.0 x 0.75 m; pale timber, rounded corners, six prop anchors.
 */
function sharedTable(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.75;
  const top = tp(3.3, 0.055, 1.0, kit.timber, 0, H - 0.0275, 0, [5, 2]);
  g.add(top);
  // Page 05's "1-2 px edge highlight", as a lighter lip proud of the top
  // rather than a bevel, and the rounded corners as four inset blocks.
  g.add(b(3.34, 0.012, 1.04, shade(hex(P.wood2), 0.08), 0, H - 0.004, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(b(0.1, 0.05, 0.1, shade(hex(P.wood2), 0.03), sx * 1.6, H - 0.03, sz * 0.45));
    }
  }
  // Apron under the top, set back so it reads as a shadow line.
  g.add(b(3.18, 0.07, 0.88, shade(hex(P.wood2), -0.07), 0, H - 0.09, 0));
  // Four legs with sage metal feet and corner brackets: page 05's
  // "base / fittings #B58E63 / #31564C".
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * 1.52;
      const lz = sz * 0.4;
      g.add(tp(0.075, H - 0.14, 0.075, kit.timber, lx, (H - 0.14) / 2 + 0.02, lz, [1, 3]));
      g.add(b(0.085, 0.025, 0.085, P.metal, lx, 0.012, lz));
      g.add(b(0.07, 0.07, 0.03, P.metal, lx, H - 0.16, lz - sz * 0.04));
    }
  }
  // Stretcher down the length, which is what stops it racking.
  g.add(b(2.9, 0.05, 0.05, shade(hex(P.wood2), -0.05), 0, 0.2, 0));
  for (const sz of [-1, 1]) {
    g.add(b(0.05, 0.05, 0.72, shade(hex(P.wood2), -0.05), 0, 0.2, sz * 0.0));
  }
  return g;
}

/**
 * F02 Shared chair, x6.
 * 0.48 x 0.5 x 0.86 m; curved sage frame, woven seat, three per side.
 */
function sharedChair(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const SEAT = 0.45;
  // Woven seat pad, compressed in the middle the way page 05 asks.
  g.add(tp(0.44, 0.045, 0.46, kit.rattan, 0, SEAT - 0.022, 0, [3, 3]));
  g.add(b(0.4, 0.02, 0.42, mute(hex(P.textile), 0.85, -0.03), 0, SEAT - 0.05, 0));
  // Seat frame rails.
  for (const sz of [-1, 1]) {
    g.add(tp(0.46, 0.04, 0.04, kit.sage, 0, SEAT - 0.05, sz * 0.23, [3, 1]));
  }
  for (const sx of [-1, 1]) {
    g.add(tp(0.04, 0.04, 0.46, kit.sage, sx * 0.22, SEAT - 0.05, 0, [1, 3]));
  }
  // Four legs, very slightly splayed, with sage metal ferrules.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = tp(0.038, SEAT - 0.06, 0.038, kit.sage, sx * 0.2, (SEAT - 0.06) / 2 + 0.01, sz * 0.21, [1, 3]);
      leg.rotation.z = -sx * 0.045;
      leg.rotation.x = sz * 0.035;
      g.add(leg);
      g.add(b(0.044, 0.018, 0.044, P.metal, sx * 0.21, 0.009, sz * 0.215));
    }
  }
  // The curved back: two uprights raked back, three slats across them,
  // each one lifted and tipped a little more than the last.
  for (const sx of [-1, 1]) {
    const post = tp(0.04, 0.42, 0.04, kit.sage, sx * 0.21, SEAT + 0.19, -0.24, [1, 3]);
    post.rotation.x = 0.1;
    g.add(post);
  }
  for (let i = 0; i < 3; i++) {
    const slat = tp(0.42, 0.055, 0.022, kit.sage, 0, SEAT + 0.1 + i * 0.13, -0.245 - i * 0.014, [3, 1]);
    slat.rotation.x = 0.1 + i * 0.02;
    g.add(slat);
  }
  return g;
}

/**
 * F03 Window desk, x4.
 * 1.0 x 0.60 x 0.75 m; pale top, sage legs, one notebook and lamp each.
 */
function windowDesk(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.75;
  g.add(tp(1.0, 0.045, 0.6, kit.timber, 0, H - 0.0225, 0, [2, 1]));
  g.add(b(1.02, 0.01, 0.62, shade(hex(P.wood2), 0.08), 0, H - 0.003, 0));
  g.add(b(0.94, 0.06, 0.52, shade(hex(P.wood2), -0.07), 0, H - 0.075, 0));
  // Sage legs, page 05, with a modesty rail between the back pair.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * 0.44;
      const lz = sz * 0.24;
      g.add(tp(0.05, H - 0.11, 0.05, kit.sage, lx, (H - 0.11) / 2 + 0.01, lz, [1, 3]));
      g.add(b(0.058, 0.02, 0.058, P.metal, lx, 0.01, lz));
    }
  }
  g.add(tp(0.9, 0.16, 0.025, kit.timber, 0, 0.5, -0.25, [4, 1]));
  // An under-shelf for a bag, and the brass cable notch in the back lip.
  g.add(tp(0.86, 0.025, 0.4, kit.timber, 0, 0.3, 0.02, [2, 1]));
  g.add(b(0.14, 0.03, 0.04, P.metal, 0.3, H + 0.012, -0.27));
  return g;
}

/**
 * F04 Window chair, x4.
 * 0.48 x 0.52 x 0.85 m; woven rattan, sage cushion.
 */
function windowChair(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const SEAT = 0.44;
  // Rattan shell, then the cushion compressed into it.
  g.add(tp(0.46, 0.06, 0.48, kit.rattan, 0, SEAT - 0.05, 0, [4, 4]));
  g.add(tp(0.4, 0.05, 0.42, kit.cushion, 0, SEAT - 0.005, 0.01, [2, 2]));
  // Wrapped rattan back, raked, with the sage frame showing at the edges.
  /**
   * Page 06 gives F04 the base and fittings #729D82 / #31564C, and no
   * structural wood at all. Its frame is cane in the main textile, a
   * shade down from the weave, with the ferrules in sage iron.
   */
  const cane = mute(hex(P.textile), 0.72, -0.07);
  // Open weave in that frame, not a solid slab: the back is 0.03 m of
  // cane with daylight behind it, so it reads as a woven chair rather
  // than as a painted board.
  const back = tp(0.4, 0.34, 0.03, kit.rattan, 0, SEAT + 0.21, -0.222, [4, 4]);
  back.rotation.x = 0.13;
  g.add(back);
  for (const sz of [-1, 1]) {
    const edge = b(0.42, 0.035, 0.035, cane, 0, SEAT + 0.21 + sz * 0.175, -0.222 - sz * 0.023);
    edge.rotation.x = 0.13;
    g.add(edge);
  }
  for (const sx of [-1, 1]) {
    const post = b(0.035, 0.42, 0.035, cane, sx * 0.225, SEAT + 0.19, -0.225);
    post.rotation.x = 0.13;
    g.add(post);
  }
  g.add(b(0.46, 0.035, 0.035, cane, 0, SEAT + 0.39, -0.275));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = b(0.036, SEAT - 0.08, 0.036, cane, sx * 0.19, (SEAT - 0.08) / 2 + 0.01, sz * 0.2);
      leg.rotation.z = -sx * 0.05;
      g.add(leg);
      g.add(b(0.042, 0.018, 0.042, P.metal, sx * 0.2, 0.009, sz * 0.2));
    }
  }
  return g;
}

/**
 * F05 Quiet bench desk, x2.
 * 1.5 x 0.65 x 0.75 m; two seats each, timber top, planter separation.
 */
function benchDesk(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.75;
  g.add(tp(1.5, 0.05, 0.65, kit.timber, 0, H - 0.025, 0, [3, 1]));
  g.add(b(1.53, 0.01, 0.68, shade(hex(P.wood2), 0.08), 0, H - 0.003, 0));
  g.add(b(1.42, 0.06, 0.56, shade(hex(P.wood2), -0.07), 0, H - 0.08, 0));
  for (const sx of [-1, 1]) {
    // A solid end panel rather than legs, which is what makes the pair
    // of seats feel screened from the room.
    g.add(tp(0.05, H - 0.12, 0.6, kit.timber, sx * 0.7, (H - 0.12) / 2 + 0.01, 0, [1, 4]));
    g.add(b(0.055, 0.012, 0.62, shade(hex(P.wood2), -0.12), sx * 0.73, H - 0.13, 0));
    g.add(b(0.07, 0.022, 0.64, P.metal, sx * 0.7, 0.011, 0));
  }
  g.add(b(1.3, 0.035, 0.035, P.metal, 0, 0.22, 0.18));
  // The divider between the two places, which is also where the pens go.
  g.add(tp(0.035, 0.22, 0.56, kit.timber, 0, H + 0.11, 0.02, [1, 1]));
  return g;
}

/**
 * F06 Quiet bench, x2.
 * 1.4 x 0.48 x 0.9 m; two seats each, cream cushion, no bench overlap.
 */
function quietBench(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const SEAT = 0.45;
  // Page 06 gives F06 the base and fittings #FFF4DB / #31564C: a
  // painted cream bench on sage iron legs, not a sage bench. The
  // cushion is two pads rather than one so the two places read apart.
  g.add(tp(1.4, 0.07, 0.48, kit.cream, 0, SEAT - 0.06, 0, [6, 2]));
  for (const sx of [-1, 1]) {
    g.add(tp(0.64, 0.055, 0.44, kit.cream, sx * 0.36, SEAT + 0.005, 0, [2, 2]));
    g.add(b(0.6, 0.012, 0.4, shade(hex(P.paper), -0.07), sx * 0.36, SEAT - 0.025, 0));
  }
  // Slatted back, raked, cream over a sage top rail.
  for (let i = 0; i < 3; i++) {
    const slat = tp(1.4, 0.09, 0.025, kit.cream, 0, SEAT + 0.08 + i * 0.14, -0.22 - i * 0.015, [6, 1]);
    slat.rotation.x = 0.11;
    g.add(slat);
  }
  const rail = b(1.44, 0.045, 0.035, P.metal, 0, SEAT + 0.385, -0.265);
  rail.rotation.x = 0.11;
  g.add(rail);
  for (const sx of [-1, 1]) {
    const post = b(0.045, 0.46, 0.045, P.metal, sx * 0.67, SEAT + 0.2, -0.225);
    post.rotation.x = 0.11;
    g.add(post);
    g.add(b(0.06, 0.022, 0.5, P.metal, sx * 0.63, 0.011, 0));
    // A sage iron end frame, which is what the bench actually stands on.
    g.add(b(0.045, SEAT - 0.1, 0.045, P.metal, sx * 0.63, (SEAT - 0.1) / 2 + 0.015, -0.18));
    g.add(b(0.045, SEAT - 0.1, 0.045, P.metal, sx * 0.63, (SEAT - 0.1) / 2 + 0.015, 0.18));
    g.add(b(0.04, 0.04, 0.4, P.metal, sx * 0.63, 0.14, 0));
  }
  return g;
}

/**
 * F07 Flower nook chair, x2.
 * 0.72 x 0.72 x 0.85 m; wicker with a coral lumbar pillow.
 */
function nookChair(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const SEAT = 0.42;
  /**
   * A wicker tub chair sits close to the floor. The first version put
   * the basket on four 0.36 m posts and it read as a crate on stilts:
   * the whole character of this chair is a low woven body you drop
   * into, so the body comes down to 0.1 m and the feet are stubs.
   */
  const BASE = 0.1;
  // The woven body, as a ring of staves, open at the front.
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * 0.2 + (i / 12) * Math.PI * 1.6;
    const r = 0.33;
    const stave = tp(0.085, 0.52, 0.055, kit.wicker, Math.cos(a) * r, BASE + 0.26, Math.sin(a) * r, [2, 4]);
    stave.rotation.y = -a + Math.PI / 2;
    stave.rotation.x = -0.05;
    g.add(stave);
  }
  // The solid woven skirt below the seat, so you cannot see through it.
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.31, SEAT - BASE, 14, 1, true),
    surface({ map: kit.wicker.clone(), color: 0xffffff })
  );
  (skirt.material as THREE.MeshStandardMaterial).map!.repeat.set(7, 2);
  (skirt.material as THREE.MeshStandardMaterial).map!.needsUpdate = true;
  skirt.position.y = BASE + (SEAT - BASE) / 2;
  g.add(skirt);
  // Rim round the top of the staves, seat deck, sage cushion.
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.345, 0.028, 6, 22),
    m(mute(hex(P.textile2), 0.85, -0.1))
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = BASE + 0.53;
  g.add(rim);
  g.add(tp(0.58, 0.05, 0.58, kit.wicker, 0, SEAT - 0.04, 0, [3, 3]));
  g.add(tp(0.54, 0.075, 0.54, kit.cushion, 0, SEAT + 0.02, 0.015, [2, 2]));
  g.add(b(0.5, 0.012, 0.5, shade(hex(P.textile), -0.07), 0, SEAT - 0.022, 0.015));
  // The coral lumbar pillow page 06 names, tipped against the back and
  // sitting inside the staves rather than through them.
  const pillow = b(0.3, 0.17, 0.085, P.accent, 0, SEAT + 0.14, -0.23);
  pillow.rotation.x = -0.2;
  g.add(pillow);
  g.add(b(0.26, 0.015, 0.075, shade(hex(P.accent), -0.1), 0, SEAT + 0.055, -0.245));
  // Four stub feet, in sage: page 06's fittings colour.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(b(0.055, BASE, 0.055, P.metal, sx * 0.21, BASE / 2, sz * 0.21));
    }
  }
  return g;
}

/**
 * F08 Side table, x1.
 * 0.5 m diameter; glazed ceramic top, centred between the nook chairs.
 */
function sideTable(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.5;
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 0.04, 20),
    // Glazed ceramic: the one place in the room with any sheen at all.
    surface({ color: P.paper, roughness: 0.3, metalness: 0.02 })
  );
  top.position.y = H;
  g.add(top);
  g.add(b(0.46, 0.012, 0.46, shade(hex(P.paper), -0.1), 0, H - 0.026, 0));
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, H - 0.06, 10), m(P.metal));
  stem.position.y = (H - 0.06) / 2 + 0.03;
  g.add(stem);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 14), m(P.metal));
  foot.position.y = 0.015;
  g.add(foot);
  void kit;
  return g;
}

/**
 * F09 Potting bench, x1. Staff only.
 * 1.8 x 0.65 x 0.9 m; galvanized tray, tools and seed drawers.
 */
function pottingBench(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.9;
  g.add(tp(1.8, 0.055, 0.65, kit.timber, 0, H - 0.028, 0, [4, 1]));
  // The galvanised tray sunk into the left half, with its raised lip.
  g.add(b(0.8, 0.04, 0.5, mute(hex(P.metal), 0.35, 0.3), -0.44, H - 0.012, 0));
  for (const sx of [-1, 1]) {
    g.add(b(0.03, 0.055, 0.52, mute(hex(P.metal), 0.3, 0.38), -0.44 + sx * 0.41, H + 0.012, 0));
  }
  for (const sz of [-1, 1]) {
    g.add(b(0.84, 0.055, 0.03, mute(hex(P.metal), 0.3, 0.38), -0.44, H + 0.012, sz * 0.26));
  }
  // Three seed drawers under the right half, with brass pulls.
  g.add(tp(0.56, 0.6, 0.6, kit.timber, 0.5, H - 0.36, 0.01, [2, 2]));
  for (let i = 0; i < 3; i++) {
    g.add(tp(0.5, 0.17, 0.02, kit.timber, 0.5, H - 0.17 - i * 0.2, 0.32, [2, 1]));
    g.add(b(0.52, 0.012, 0.03, shade(hex(P.wood2), -0.12), 0.5, H - 0.27 - i * 0.2, 0.325));
    g.add(b(0.16, 0.025, 0.035, P.metal, 0.5, H - 0.17 - i * 0.2, 0.335));
  }
  // Open slatted shelf under the tray, for empty pots.
  for (let i = 0; i < 4; i++) {
    g.add(tp(0.82, 0.02, 0.1, kit.timber, -0.44, 0.26, -0.21 + i * 0.14, [2, 1]));
  }
  // Frame, in the same pale timber as the top: page 06 gives F09 the
  // base #B58E63 throughout, with only the fittings in sage.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(tp(0.06, H - 0.06, 0.06, kit.timber, sx * 0.85, (H - 0.06) / 2, sz * 0.27, [1, 4]));
      g.add(b(0.07, 0.022, 0.07, P.metal, sx * 0.85, 0.011, sz * 0.27));
    }
  }
  // Peg rail above the bench, where the tools hang.
  g.add(tp(1.76, 0.05, 0.04, kit.timber, 0, H + 0.52, -0.3, [6, 1]));
  for (const sx of [-1, 1]) {
    g.add(tp(0.05, 0.56, 0.05, kit.timber, sx * 0.85, H + 0.26, -0.3, [1, 3]));
  }
  for (let i = 0; i < 5; i++) {
    g.add(b(0.022, 0.022, 0.08, P.metal, -0.7 + i * 0.35, H + 0.47, -0.26));
  }
  return g;
}

/**
 * F10 Tea counter, x1. Staff only.
 * 2.0 x 0.65 x 0.92 m; sage cabinet, pale stone top.
 */
function teaCounter(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  const H = 0.92;
  // Pale stone top with a lip, over a sage sealed-wood cabinet.
  g.add(tp(2.04, 0.06, 0.69, kit.limestone, 0, H - 0.03, 0, [2, 1]));
  g.add(b(2.06, 0.012, 0.71, shade(hex(P.floor), 0.06), 0, H + 0.004, 0));
  g.add(tp(2.0, H - 0.12, 0.65, kit.sage, 0, (H - 0.12) / 2 + 0.06, 0, [8, 3]));
  // Four doors with brass pulls, and the plinth recess under them.
  for (let i = 0; i < 4; i++) {
    const dx = -0.75 + i * 0.5;
    g.add(tp(0.46, 0.56, 0.02, kit.sage, dx, H - 0.38, 0.335, [2, 2]));
    g.add(b(0.48, 0.02, 0.025, P.metal, dx, H - 0.09, 0.338));
    g.add(b(0.03, 0.12, 0.03, P.metal, dx + 0.18, H - 0.3, 0.352));
  }
  g.add(b(1.9, 0.06, 0.6, shade(hex(P.wood), -0.1), 0, 0.03, -0.02));
  // An open shelf at the end, where the cups live.
  g.add(tp(0.4, 0.025, 0.6, kit.timber, 0.78, H - 0.3, -0.02, [1, 1]));
  g.add(tp(0.4, 0.025, 0.6, kit.timber, 0.78, H - 0.56, -0.02, [1, 1]));
  return g;
}

/**
 * F11 Plant stand, x6.
 * 0.35 x 0.35 m footprint, heights 0.45-0.85 m; brushed or painted
 * metal, narrow highlight, no mirror chrome.
 */
function plantStand(h: number): THREE.Group {
  const g = new THREE.Group();
  const metal = mute(hex(P.metal), 0.8, 0.04);
  g.add(b(0.35, 0.025, 0.35, metal, 0, h - 0.012, 0));
  g.add(b(0.33, 0.012, 0.33, shade(metal, 0.09), 0, h + 0.003, 0));
  // Three splayed legs with a ring brace, which is what a plant stand
  // looks like and a box on a stick does not.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = b(0.022, h, 0.022, metal, Math.cos(a) * 0.1, h / 2, Math.sin(a) * 0.1);
    leg.rotation.z = -Math.cos(a) * 0.14;
    leg.rotation.x = Math.sin(a) * 0.14;
    g.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.009, 5, 14), m(metal));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = h * 0.32;
  g.add(ring);
  return g;
}

/**
 * F12 Entry mat, x1.
 * 1.6 x 0.85 m; woven coir with drainage underneath.
 */
function entryMat(kit: Kit): THREE.Group {
  const g = new THREE.Group();
  // The grate first, then the mat sitting a centimetre proud of it.
  g.add(b(1.68, 0.03, 0.93, P.metal, 0, 0.015, 0));
  for (let i = 0; i < 9; i++) {
    g.add(b(1.6, 0.012, 0.03, shade(hex(P.shadow), 0.06), 0, 0.034, -0.38 + i * 0.095));
  }
  const mat = tp(1.6, 0.035, 0.85, kit.coir, 0, 0.05, 0, [9, 5]);
  g.add(mat);
  g.add(b(1.64, 0.012, 0.89, mute(hex(P.wood2), 0.5, -0.14), 0, 0.038, 0));
  return g;
}

/* ------------------------------ planting ---------------------------- */
/*
 * The green half of the room, page 07. Foliage is hundreds of small
 * boxes, so it is collected into `Piece` lists and merged: one draw call
 * for every frond in the conservatory instead of one per frond.
 */

/**
 * P01 Fern clusters, x12.
 * 16-24 arching fronds each; mid green #397B52, tips #8BB778; varying
 * heights.
 */
function fernPieces(
  x: number,
  y: number,
  z: number,
  height: number,
  seed: number,
  mid: Piece[],
  tip: Piece[]
): void {
  const r = rng(seed);
  const fronds = 16 + Math.floor(r() * 7);
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + r() * 0.3;
    const len = height * (0.86 + r() * 0.42);
    const segs = 7;
    /**
     * A frond climbs out of the crown, peaks at about two thirds of its
     * length and then arches over and droops.
     *
     * The first curve peaked at 0.17 of the frond's length, so twelve
     * "ferns" came out as flat green mats on the soil — and zone 02 of
     * the plan is a fern *wall*. These coefficients put the peak at
     * 0.70 of the length and bring the tip back down to 0.40, which is
     * the silhouette that reads as Nephrolepis from across a room.
     */
    for (let i = 0; i < segs; i++) {
      const t = (i + 1) / segs;
      const reach = len * 0.6 * t;
      const lift = len * (2.3 * t - 1.9 * t * t);
      const w = Math.max(0.014, height * 0.2 * (1 - t * 0.62));
      const piece: Piece = {
        w,
        h: Math.max(0.012, height * 0.07 * (1 - t * 0.45)),
        d: Math.max(0.014, height * 0.12 * (1 - t * 0.5)),
        x: x + Math.cos(a) * reach,
        y: y + lift,
        z: z + Math.sin(a) * reach,
        ry: -a,
        // Tilted along the tangent of that curve, so a frond reads as
        // one arching stem rather than as a stack of flat leaves.
        rz: 1.0 - t * 2.4,
      };
      (t > 0.72 ? tip : mid).push(piece);
    }
  }
  // The crown itself, so the fronds do not all spring out of nothing.
  mid.push({ w: height * 0.22, h: height * 0.12, d: height * 0.22, x, y: y + height * 0.05, z });
}

/**
 * P02 Monstera, x3.
 * Broad split leaves, dark #397B52 with a lighter #729D82 vein; back
 * corners only.
 */
function monstera(x: number, y: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const dark = hex(P.leaf);
  const vein = hex(P.textile);
  // Terracotta pot.
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.13, 0.26, 10),
    m(mute(hex(P.wood2), 0.75, -0.05))
  );
  pot.position.set(x, y + 0.13, z);
  g.add(pot);
  g.add(b(0.38, 0.03, 0.38, mute(hex(P.wood2), 0.6, 0.04), x, y + 0.255, z));
  g.add(b(0.3, 0.04, 0.3, SOIL, x, y + 0.24, z));

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const h = 0.42 + r() * 0.5;
    const lean = 0.18 + r() * 0.2;
    const lx = x + Math.cos(a) * lean;
    const lz = z + Math.sin(a) * lean;
    // Petiole.
    const stem = b(0.022, h, 0.022, mute(vein, 0.9, -0.08), (x + lx) / 2, y + 0.24 + h / 2, (z + lz) / 2);
    stem.rotation.z = -Math.cos(a) * 0.3;
    stem.rotation.x = Math.sin(a) * 0.3;
    g.add(stem);
    // The leaf: three fins with gaps between them, which is what makes
    // a monstera read as split rather than as a green paddle.
    const leaf = new THREE.Group();
    const span = 0.3 + r() * 0.12;
    for (let k = -1; k <= 1; k++) {
      const fin = b(span * 0.3, 0.016, span * (1 - Math.abs(k) * 0.26), dark, k * span * 0.33, 0, 0);
      leaf.add(fin);
    }
    leaf.add(b(span * 0.06, 0.02, span * 1.02, vein, 0, 0.004, 0));
    leaf.position.set(lx, y + 0.24 + h, lz);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.3 - r() * 0.5;
    g.add(leaf);
  }
  return g;
}

/**
 * P03 Hanging vines, x8.
 * 30-60 cm trailing stems, anchored above walkways; no collision.
 */
function hangingVine(x: number, y: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  // Three brass wires up to the rib, and the planter they carry.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.add(b(0.012, 0.5, 0.012, P.metal, x + Math.cos(a) * 0.1, y + 0.25, z + Math.sin(a) * 0.1));
  }
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.12, 0.17, 10),
    m(mute(hex(P.wood2), 0.7, -0.02))
  );
  pot.position.set(x, y - 0.08, z);
  g.add(pot);
  g.add(b(0.28, 0.025, 0.28, SOIL, x, y - 0.005, z));

  const stems: Piece[] = [];
  const tips: Piece[] = [];
  for (let s = 0; s < 7; s++) {
    const a = (s / 7) * Math.PI * 2 + r() * 0.4;
    const len = 0.3 + r() * 0.3;
    const segs = 7;
    let sx = x + Math.cos(a) * 0.1;
    let sz = z + Math.sin(a) * 0.1;
    for (let i = 0; i < segs; i++) {
      const t = (i + 1) / segs;
      sx += Math.cos(a) * 0.016 * (1 - t);
      sz += Math.sin(a) * 0.016 * (1 - t);
      const piece: Piece = {
        w: 0.045 - t * 0.016,
        h: len / segs,
        d: 0.04 - t * 0.014,
        x: sx,
        y: y - 0.14 - (len / segs) * (i + 0.5),
        z: sz,
        ry: -a,
        rz: 0.1 * Math.sin(i * 1.7),
      };
      (t > 0.72 ? tips : stems).push(piece);
    }
  }
  scatter(g, P.leaf, stems);
  scatter(g, FERN_TIP, tips);
  return g;
}

/**
 * P04 Flowers.
 * 6 pots of pink cosmos #D66E74; 4 cream daisies #FFF4DB with yellow
 * centres #D8AE53.
 */
function flowerPot(
  x: number,
  y: number,
  z: number,
  kind: 'cosmos' | 'daisy',
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.085, 0.17, 10),
    m(mute(hex(P.wood2), 0.8, -0.02))
  );
  pot.position.set(x, y + 0.085, z);
  g.add(pot);
  g.add(b(0.24, 0.022, 0.24, mute(hex(P.wood2), 0.65, 0.05), x, y + 0.165, z));
  g.add(b(0.18, 0.03, 0.18, SOIL, x, y + 0.158, z));

  const foliage: Piece[] = [];
  const blooms: Piece[] = [];
  const eyes: Piece[] = [];
  const count = kind === 'cosmos' ? 9 : 7;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.5;
    const h = (kind === 'cosmos' ? 0.26 : 0.17) + r() * 0.12;
    const lean = 0.04 + r() * 0.05;
    const hx = x + Math.cos(a) * lean;
    const hz = z + Math.sin(a) * lean;
    // Stem, as three short segments so it can bend.
    for (let k = 0; k < 3; k++) {
      foliage.push({
        w: 0.012,
        h: h / 3,
        d: 0.012,
        x: x + Math.cos(a) * lean * ((k + 1) / 3),
        y: y + 0.17 + (h / 3) * (k + 0.5),
        z: z + Math.sin(a) * lean * ((k + 1) / 3),
      });
      foliage.push({
        w: 0.05,
        h: 0.008,
        d: 0.02,
        x: x + Math.cos(a) * (lean + 0.03),
        y: y + 0.19 + (h / 3) * k,
        z: z + Math.sin(a) * (lean + 0.03),
        ry: -a + k,
      });
    }
    // The flower: five petals around a centre, flat to the sky.
    const petals = 5;
    for (let p = 0; p < petals; p++) {
      const pa = (p / petals) * Math.PI * 2 + a;
      blooms.push({
        w: kind === 'cosmos' ? 0.05 : 0.04,
        h: 0.009,
        d: 0.022,
        x: hx + Math.cos(pa) * 0.026,
        y: y + 0.17 + h,
        z: hz + Math.sin(pa) * 0.026,
        ry: -pa,
      });
    }
    eyes.push({ w: 0.022, h: 0.012, d: 0.022, x: hx, y: y + 0.175 + h, z: hz });
  }
  scatter(g, mute(hex(P.leaf), 0.9, 0.03), foliage);
  scatter(g, kind === 'cosmos' ? P.accent : P.paper, blooms);
  scatter(g, kind === 'cosmos' ? shade(hex(P.accent), -0.14) : DAISY_EYE, eyes);
  return g;
}

/**
 * P05 Succulents, x8.
 * Mini pots, rosettes in sage #729D82, terracotta #B58E63 pots; never
 * on a usable desk anchor.
 */
function succulent(x: number, y: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.045, 0.07, 8),
    m(mute(hex(P.wood2), 0.85, -0.04))
  );
  pot.position.set(x, y + 0.035, z);
  g.add(pot);
  g.add(b(0.125, 0.012, 0.125, mute(hex(P.wood2), 0.7, 0.04), x, y + 0.072, z));
  const rosette: Piece[] = [];
  for (let ring = 0; ring < 3; ring++) {
    const n = 7 - ring * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.6 + r() * 0.2;
      const rad = 0.038 - ring * 0.011;
      rosette.push({
        w: 0.03 - ring * 0.006,
        h: 0.012,
        d: 0.05 - ring * 0.012,
        x: x + Math.cos(a) * rad,
        y: y + 0.08 + ring * 0.016,
        z: z + Math.sin(a) * rad,
        ry: -a,
        rz: 0.5 - ring * 0.16,
      });
    }
  }
  scatter(g, ring0Color(r()), rosette);
  return g;
}

/** Sage, with just enough variation that eight pots are not one pot. */
function ring0Color(t: number): string {
  return mute(hex(P.textile), 0.9 + t * 0.2, -0.04 + t * 0.08);
}

/**
 * P06 Plant labels, x24.
 * Tiny cream stakes with a species icon; the inspect tooltip the spec
 * leaves optional is gameplay, and arrives with it.
 */
function plantLabel(x: number, y: number, z: number, ry: number): THREE.Group {
  const g = new THREE.Group();
  g.add(b(0.008, 0.1, 0.008, mute(hex(P.paper), 0.4, -0.2), x, y + 0.05, z));
  const card = b(0.07, 0.045, 0.005, P.paper, x, y + 0.115, z);
  card.rotation.y = ry;
  g.add(card);
  const icon = b(0.02, 0.018, 0.007, P.leaf, x, y + 0.115, z);
  icon.rotation.y = ry;
  g.add(icon);
  return g;
}

/* ------------------------- small objects ---------------------------- */

/** P07 Watering tools: a galvanised can, body and spout and handle. */
function wateringCan(x: number, y: number, z: number, ry: number): THREE.Group {
  const g = new THREE.Group();
  const metal = mute(hex(P.metal), 0.3, 0.34);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.17, 10), m(metal));
  body.position.set(0, 0.085, 0);
  g.add(body);
  g.add(b(0.17, 0.016, 0.17, shade(metal, 0.08), 0, 0.172, 0));
  // Spout, rising from the base and leaning out, with its rose on the end.
  const spout = b(0.028, 0.22, 0.028, metal, 0.13, 0.11, 0);
  spout.rotation.z = -0.52;
  g.add(spout);
  g.add(b(0.055, 0.03, 0.055, shade(metal, -0.08), 0.2, 0.19, 0));
  // Handle over the top, as three bars rather than a torus.
  g.add(b(0.016, 0.1, 0.016, metal, -0.06, 0.2, 0));
  g.add(b(0.016, 0.1, 0.016, metal, 0.04, 0.21, 0));
  g.add(b(0.12, 0.016, 0.016, metal, -0.01, 0.25, 0));
  g.position.set(x, y, z);
  g.rotation.y = ry;
  return g;
}

/** P07: the mister, the trowel, the gloves and the seed tray. */
function pottingTools(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const metal = mute(hex(P.metal), 0.35, 0.3);
  // Brass mister with a glass body and a pump head.
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.038, 0.1, 9),
    surface({ color: P.cool, transparent: true, opacity: 0.45, roughness: 0.25 })
  );
  glass.position.set(x, y + 0.05, z);
  g.add(glass);
  g.add(b(0.03, 0.055, 0.03, P.metal, x, y + 0.12, z));
  g.add(b(0.06, 0.018, 0.022, P.metal, x + 0.02, y + 0.145, z));
  // Trowel: blade, ferrule, timber handle.
  const blade = b(0.055, 0.012, 0.11, metal, x + 0.2, y + 0.012, z - 0.04);
  blade.rotation.y = 0.5;
  g.add(blade);
  g.add(b(0.022, 0.016, 0.05, shade(metal, -0.1), x + 0.24, y + 0.014, z + 0.03));
  const handle = b(0.032, 0.03, 0.1, P.wood2, x + 0.27, y + 0.016, z + 0.07);
  handle.rotation.y = 0.5;
  g.add(handle);
  // Gloves, one folded over the other.
  g.add(b(0.1, 0.03, 0.15, P.textile2, x - 0.26, y + 0.016, z));
  g.add(b(0.09, 0.028, 0.13, shade(hex(P.textile2), -0.05), x - 0.28, y + 0.042, z + 0.02));
  for (const dx of [-0.03, 0, 0.03]) {
    g.add(b(0.022, 0.02, 0.05, shade(hex(P.textile2), -0.03), x - 0.28 + dx, y + 0.05, z - 0.07));
  }
  // Seed tray: a shallow box of cells, half of them sown.
  g.add(b(0.3, 0.045, 0.2, shade(hex(P.shadow), 0.12), x - 0.02, y + 0.022, z + 0.2));
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 2; k++) {
      const cx = x - 0.13 + i * 0.073;
      const cz = z + 0.15 + k * 0.095;
      g.add(b(0.06, 0.03, 0.08, SOIL, cx, y + 0.038, cz));
      if ((i + k) % 2 === 0) g.add(b(0.02, 0.035, 0.02, FERN_TIP, cx, y + 0.06, cz));
    }
  }
  return g;
}

/**
 * P09 Study kits: one notebook, one pen and sometimes a laptop at every
 * seat anchor, plus the leaf-print bookmark page 08 asks for.
 *
 * Page 07's placement policy is the constraint here: at least 55% of
 * each desk stays usable and nothing covers the notebook or the seat
 * marker, so the kit sits to one side of the anchor rather than on it.
 */
function studyKit(
  x: number,
  y: number,
  z: number,
  ry: number,
  laptop: boolean,
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const kit = new THREE.Group();
  // Notebook: a board cover, cream page block, and a leaf-print marker
  // sticking out of it.
  kit.add(b(0.21, 0.016, 0.28, mute(hex(P.wood), 0.7, 0.06), 0, 0.008, 0));
  kit.add(b(0.195, 0.014, 0.265, P.paper, 0, 0.022, 0.004));
  kit.add(b(0.2, 0.004, 0.27, shade(hex(P.paper), 0.04), 0, 0.03, 0.004));
  kit.add(b(0.02, 0.006, 0.1, P.leaf, 0.06, 0.032, 0.17));
  for (let i = 0; i < 4; i++) {
    kit.add(b(0.12, 0.002, 0.004, mute(hex(P.shadow), 0.3, 0.42), -0.01, 0.033, -0.06 + i * 0.04));
  }
  // Pen, resting in the gutter at a slight angle.
  const pen = b(0.012, 0.012, 0.14, P.metal, 0.13, 0.038, -0.02);
  pen.rotation.y = 0.22 + r() * 0.2;
  kit.add(pen);
  kit.add(b(0.014, 0.014, 0.03, P.accent, 0.142, 0.038, 0.045));

  if (laptop) {
    const l = new THREE.Group();
    l.add(b(0.34, 0.016, 0.24, mute(hex(P.panel), 0.5, -0.1), 0, 0.008, 0));
    l.add(b(0.3, 0.004, 0.19, shade(hex(P.panel), -0.2), 0, 0.018, -0.01));
    const lid = b(0.34, 0.22, 0.014, mute(hex(P.panel), 0.5, -0.1), 0, 0.12, -0.13);
    lid.rotation.x = -0.28;
    l.add(lid);
    const screen = b(0.3, 0.185, 0.004, mute(hex(P.cool), 0.5, -0.02), 0, 0.12, -0.12);
    screen.rotation.x = -0.28;
    l.add(screen);
    l.position.set(-0.3, 0, -0.02);
    l.rotation.y = 0.18;
    kit.add(l);
  }
  kit.rotation.y = ry;
  kit.position.set(x, y, z);
  g.add(kit);
  return g;
}

/** P11 Tea utensils: a ceramic cup, on its coaster, with steam if hot. */
function teaCup(
  x: number,
  y: number,
  z: number,
  liquid: number,
  steam: boolean
): THREE.Group {
  const g = new THREE.Group();
  // Page 09: cups sit on coasters, dish base #FFF4DB, dark edge #263E36.
  g.add(b(0.1, 0.008, 0.1, P.shadow, x, y + 0.002, z));
  g.add(b(0.092, 0.008, 0.092, P.paper, x, y + 0.008, z));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.065, 10), m(P.paper));
  cup.position.set(x, y + 0.045, z);
  g.add(cup);
  // A level fill surface, which page 07 asks for on anything with liquid.
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 10), m(liquid));
  fill.position.set(x, y + 0.07, z);
  g.add(fill);
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 5, 10), m(P.paper));
  ear.position.set(x + 0.042, y + 0.046, z);
  g.add(ear);
  if (steam) {
    const wisps: Piece[] = [];
    for (let i = 0; i < 3; i++) {
      wisps.push({ w: 0.01, h: 0.024, d: 0.01, x: x + (i - 1) * 0.008, y: y + 0.1 + i * 0.03, z });
    }
    scatter(g, P.paper, wisps);
  }
  return g;
}

/** P11: a glass carafe, a teapot, the tray and the napkin stack. */
function teaService(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  // Tray with a dark edge, as page 09 specifies for every serving dish.
  g.add(b(0.52, 0.012, 0.3, P.shadow, x, y + 0.004, z));
  g.add(b(0.5, 0.014, 0.28, P.paper, x, y + 0.014, z));
  // Teapot: body, lid, knob, spout, handle.
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), m(P.paper));
  pot.scale.set(1, 0.82, 1);
  pot.position.set(x - 0.14, y + 0.08, z);
  g.add(pot);
  g.add(b(0.08, 0.012, 0.08, shade(hex(P.paper), -0.06), x - 0.14, y + 0.14, z));
  g.add(b(0.026, 0.026, 0.026, P.textile, x - 0.14, y + 0.154, z));
  const spout = b(0.022, 0.08, 0.022, P.paper, x - 0.21, y + 0.1, z);
  spout.rotation.z = 0.7;
  g.add(spout);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 5, 10), m(P.paper));
  grip.position.set(x - 0.07, y + 0.085, z);
  g.add(grip);
  // Glass carafe, with a visible level and a restrained alpha fill.
  const carafe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.048, 0.17, 10),
    surface({ color: P.cool, transparent: true, opacity: 0.32, roughness: 0.2 })
  );
  carafe.position.set(x + 0.07, y + 0.1, z);
  g.add(carafe);
  const level = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.1, 10),
    surface({ color: 0xdadda8, transparent: true, opacity: 0.6 })
  );
  level.position.set(x + 0.07, y + 0.07, z);
  g.add(level);
  g.add(b(0.04, 0.012, 0.04, P.paper, x + 0.07, y + 0.19, z));
  // Folded napkins.
  for (let i = 0; i < 3; i++) {
    g.add(b(0.1, 0.008, 0.08, shade(hex(P.paper), -0.02 * i), x + 0.18, y + 0.025 + i * 0.008, z));
  }
  return g;
}

/**
 * P12 Insects, x2.
 * Cream and coral wings, clear preset only. Built here so the clear
 * atmosphere has the asset waiting for it; nothing calls it in rain,
 * which page 11 forbids.
 */
function butterfly(): THREE.Group {
  const g = new THREE.Group();
  g.add(b(0.015, 0.012, 0.055, P.shadow, 0, 0, 0));
  for (const sx of [-1, 1]) {
    const wing = b(0.055, 0.004, 0.04, P.paper, sx * 0.035, 0.004, 0.006);
    wing.rotation.z = sx * 0.35;
    g.add(wing);
    const lower = b(0.04, 0.004, 0.03, P.accent, sx * 0.03, 0.001, -0.028);
    lower.rotation.z = sx * 0.3;
    g.add(lower);
  }
  return g;
}

/* -------------------------------- room ------------------------------ */

export function buildGreenhouse(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Glass, water, paving and the garden: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /**
   * Shell panels the camera fades when it is looking through them.
   *
   * Opaque members only — mullions, plinth, rafters, gutter. game.ts
   * groups these into five panels and drives `material.opacity` from
   * its own fade, which means anything already transparent that is put
   * in here gets its opacity overwritten with 1 and its depthWrite
   * turned on. That is what sealed the glass roof over: sixteen metres
   * of 20%-tinted glazing forced to solid, with the rain, the beads and
   * the sky all behind it. Glass goes in `flat` and nowhere else.
   */
  const shell: THREE.Object3D[] = [];
  /**
   * The transparent half of the envelope: tint, rain and beads.
   *
   * These cannot go in `shell` -- the camera would force them opaque, and
   * that is the bug that once drew the whole glass house as a solid green
   * wall. They go here instead and fade with whichever wall encloses
   * them, so looking in from outside actually looks *in*.
   */
  const glaze: THREE.Mesh[] = [];
  /** Rain sheets and the water surface: everything that scrolls. */
  const scrolling: { tex: THREE.Texture; sx: number; sy: number }[] = [];
  /** A04: foliage that sways, each clump on its own phase. */
  const foliage: { node: THREE.Object3D; phase: number; period: number; amp: number }[] = [];
  /** Everything that only exists in the rain, and everything that only
   * exists in the clear: the two halves of page 13's state machine. */
  const rainOnly: THREE.Object3D[] = [];
  const clearOnly: THREE.Object3D[] = [];
  /** A05: the operable upper vents, with where they are to swing to. */
  const vents: { node: THREE.Object3D; axis: 'x' | 'z'; side: 1 | -1; open: number }[] = [];

  // Page 01 makes SPRING RAIN the default; the clear morning is the
  // other state of the same room, never a second one.
  let weather: Weather = theme.outside === 'rain' ? requestedWeather() : 'clear';
  const lamp = theme.light.lantern;

  const add = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ): void => colliderAt(colliders, cx, cy, cz, w, h, d);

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
   * A point light's colour multiplies its intensity, so a surface token
   * handed to a lamp is a dim lamp rather than a warm one. This keeps
   * the hue page 13 asks for and lifts only the brightness.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.72, hsl.l));
  };

  /**
   * An unlit sheet: rain, glass, water, the garden outside.
   *
   * `opaque` matters more than it looks. A transparent material leaves
   * the opaque queue, and three then sorts what remains back to front
   * by each object's world origin -- not by what is actually in front
   * of what. game.ts's fadeShell() makes a mid-fade wall panel
   * transparent too, so a room-centred backdrop sheet and a half-faded
   * wall end up in the same sorted list, and whichever three decides is
   * nearer gets drawn last. The lodge hit exactly this: its backdrop
   * ring painted mountains straight over a solid wall, and because it
   * depended on the sort it appeared on some runs and not others.
   *
   * So any sheet whose texture fills its canvas is built opaque. It
   * then draws in the opaque pass, writes depth, and cannot be sorted
   * over anything. Only sheets that genuinely carry alpha stay
   * transparent, and those get an explicit renderOrder below.
   */
  const sheet = (
    w: number,
    h: number,
    tex: THREE.Texture | null,
    color: number,
    opacity: number,
    opaque = false
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        ...(tex ? { map: tex } : {}),
        color,
        ...(opaque
          ? { transparent: false, opacity: 1, depthWrite: true }
          : { transparent: true, opacity, depthWrite: false }),
        side: THREE.DoubleSide,
      })
    );
    flat.push(mesh);
    return mesh;
  };

  const kit: Kit = {
    limestone: limestoneTexture(),
    plinth: plinthTexture(),
    timber: timberTexture(P.wood2),
    sage: sageWoodTexture(),
    rattan: rattanTexture(P.textile),
    wicker: rattanTexture(P.textile2),
    cream: linenTexture(P.paper),
    cushion: linenTexture(P.textile),
    cedar: cedarTexture(),
    coir: rattanTexture(mute(hex(P.wood2), 0.62, -0.07)),
    soil: soilTexture(),
    cloth: shadeClothTexture(),
  };

  /* ---------------------- ARCH-03 stone paving ---------------------- */

  {
    const t = kit.limestone.clone();
    t.needsUpdate = true;
    // One repeat is four 0.6 m tiles, so a tile is a tile at walking pace.
    t.repeat.set((IX * 2) / 2.4, (IZ * 2) / 2.4);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(IX * 2, IZ * 2),
      matte({ map: t, color: 0xffffff })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    group.add(floor);
    flat.push(floor);

    /**
     * The border course and the ring round the fountain.
     *
     * Page 04 gives ARCH-03 as 60 cm limestone tiles with 5 mm seams,
     * and a run of them from wall to wall with nothing in it is twelve
     * metres of identical squares — which is what the first build's
     * floor was, and it read as a car park. A border course inside the
     * plinth and a ring of setts around the water is how limestone is
     * actually laid, it uses the same stone and the same seam, and it
     * gives the one big empty surface in the room something to do.
     */
    for (const [axis, side] of [
      ['x', -1],
      ['x', 1],
      ['z', -1],
      ['z', 1],
    ] as const) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(axis === 'x' ? IX * 2 : 1.2, axis === 'x' ? 1.2 : IZ * 2),
        matte({ color: shade(hex(P.floor), -0.055) })
      );
      strip.rotation.x = -Math.PI / 2;
      if (axis === 'x') strip.position.set(0, 0.004, side * (IZ - 0.6));
      else strip.position.set(side * (IX - 0.6), 0.004, 0);
      group.add(strip);
      flat.push(strip);
    }
    {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(FOUNT_R + 0.12, FOUNT_R + 1.0, 36),
        matte({ color: shade(hex(P.floor), -0.045) })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.005;
      group.add(ring);
      flat.push(ring);
      // Radial setts, which is what makes it read as laid rather than
      // as a stain on the floor.
      const setts: Piece[] = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        setts.push({
          w: 0.02,
          h: 0.008,
          d: 0.86,
          x: Math.cos(a) * (FOUNT_R + 0.56),
          y: 0.009,
          z: Math.sin(a) * (FOUNT_R + 0.56),
          ry: -a + Math.PI / 2,
        });
      }
      scatter(group, shade(hex(P.floor), -0.12), setts);
    }

    // Page 04: "matte with subtle wet edge only by the door". One damp
    // apron inside the threshold and nowhere else — a wet floor across
    // a conservatory reads as a leak.
    const wet = sheet(2.6, 2.0, null, 0x9fb0a8, 0.22);
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(DOOR_X, 0.006, IZ - 1.1);
    group.add(wet);
  }

  /* ----------------- ARCH-05 drainage channels ---------------------- */

  /**
   * A narrow grated channel along the walls, and two drains beside the
   * fountain. Page 04 is explicit that there is no pooled water on the
   * path, so these sit flush and are never an obstacle.
   */
  {
    const channel = (w: number, d: number, x: number, z: number): void => {
      group.add(b(w, 0.03, d, shade(hex(P.shadow), 0.1), x, 0.012, z));
      /**
       * The grate bars run across the channel, not along it.
       *
       * The first version sized a bar off the channel's long dimension
       * instead of its short one, so each of the hundred-odd bars in a
       * ten-metre run came out eight metres wide and the whole floor
       * was painted in dark stripes. The run length and the bar length
       * are different numbers and this is what the difference costs.
       */
      const along = w > d;
      const run = along ? w : d;
      const across = along ? d : w;
      const bars: Piece[] = [];
      const n = Math.floor(run / 0.09);
      for (let i = 0; i < n; i++) {
        const o = -(run / 2) + 0.045 + i * 0.09;
        bars.push({
          w: along ? 0.035 : across * 0.78,
          h: 0.012,
          d: along ? across * 0.78 : 0.035,
          x: along ? x + o : x,
          y: 0.028,
          z: along ? z : z + o,
        });
      }
      scatter(group, mute(hex(P.metal), 0.4, 0.14), bars);
    };
    channel(IX * 2 - 0.5, 0.14, 0, -IZ + 0.75);
    channel(IX * 2 - 0.5, 0.14, 0, IZ - 0.75);
    channel(0.14, IZ * 2 - 2.0, -IX + 0.75, 0);
    channel(0.14, IZ * 2 - 2.0, IX - 0.75, 0);
    // The two drains page 04 puts near the fountain.
    for (const dx of [-1.6, 1.6]) {
      group.add(b(0.3, 0.03, 0.3, shade(hex(P.shadow), 0.08), dx, 0.014, 0));
      const grid: Piece[] = [];
      for (let i = 0; i < 4; i++) {
        grid.push({ w: 0.26, h: 0.012, d: 0.028, x: dx, y: 0.03, z: -0.09 + i * 0.06 });
      }
      scatter(group, mute(hex(P.metal), 0.4, 0.14), grid);
    }
  }

  /* --------------- ARCH-02 glazed walls, A01/A05 on them ------------ */

  /**
   * Mullion stations along a wall.
   *
   * Page 04 asks for 1.25 m modules. 16 m and 12 m are not whole
   * multiples of 1.25, so the modules run outward from the centre line
   * and the bay that meets each corner post takes up the remainder —
   * 0.5 m on the long walls, 1.0 m on the short ones. That is how a
   * real glasshouse closes a run, and it keeps the glazing symmetrical
   * about the middle of each wall, which a run started from one corner
   * would not.
   */
  const stations = (half: number): number[] => {
    const out: number[] = [];
    for (let v = 0; v <= half - 0.4; v += MODULE) out.push(v);
    const mirror = out.filter((v) => v > 0).map((v) => -v);
    return [...mirror.reverse(), ...out, half, -half].sort((a, c) => a - c);
  };

  const GLASS_TOP = EAVE;

  /**
   * One glazed wall: brick plinth, sage iron mullions, a tinted pane in
   * every bay, the operable upper vent page 04 asks for, and the rain
   * running down the outside of all of it.
   *
   * `axis` is which world axis the wall runs along; `side` which end of
   * the other axis it sits at.
   */
  const glazedWall = (
    axis: 'x' | 'z',
    side: 1 | -1,
    /** A doorway in this wall, as a span along it, left unglazed. */
    opening?: [number, number]
  ): void => {
    const inOpening = (u: number): boolean =>
      !!opening && u > opening[0] - 0.04 && u < opening[1] + 0.04;
    const alongHalf = axis === 'x' ? IX : IZ;
    const atHalf = axis === 'x' ? IZ : IX;
    const at = side * atHalf;
    /** Puts a box on this wall: u along the wall, v up. */
    const onWall = (
      u: number,
      y: number,
      len: number,
      h: number,
      thick: number,
      color: THREE.ColorRepresentation,
      out = 0
    ): THREE.Mesh =>
      axis === 'x'
        ? b(len, h, thick, color, u, y, at + side * out)
        : b(thick, h, len, color, at + side * out, y, u);

    /** The solid runs of this wall: one, or two either side of a door. */
    const runs: [number, number][] = opening
      ? [
          [-alongHalf, opening[0]],
          [opening[1], alongHalf],
        ]
      : [[-alongHalf, alongHalf]];

    // The plinth the whole wall stands on, in brick, with its stone
    // coping and the skirting inside. It stops at a doorway: a 0.55 m
    // wall of brick across the only entrance is not an entrance.
    for (const [a, c] of runs) {
      const len = c - a;
      if (len < 0.05) continue;
      const mid = (a + c) / 2;
      const plinth =
        axis === 'x'
          ? tp(len, PLINTH, 0.18, kit.plinth, mid, PLINTH / 2, at + side * 0.09, [len, 1])
          : tp(0.18, PLINTH, len, kit.plinth, at + side * 0.09, PLINTH / 2, mid, [1, len]);
      group.add(plinth);
      shell.push(plinth);
      group.add(onWall(mid, PLINTH + 0.025, len, 0.05, 0.24, shade(hex(P.floor), 0.04), 0.09));
      group.add(onWall(mid, 0.03, len, 0.06, 0.04, P.shadow, -0.02));
    }

    const bays = stations(alongHalf);
    /**
     * Corner posts and mullions, in the envelope colour with the trim
     * showing as a line down the middle — page 04 gives ARCH-02 the
     * base and trim #E6EFE3 / #263E36, so the glazing bars are pale
     * joinery with a dark seam, not dark iron. The roof above them is
     * the dark member; that one is ARCH-01 and #31564C.
     *
     * The doorway's own jambs are built with the door, so none is
     * dropped into the opening here.
     */
    for (const u of bays) {
      if (inOpening(u)) continue;
      const post = onWall(u, (PLINTH + GLASS_TOP) / 2, 0.075, GLASS_TOP - PLINTH, 0.11, P.wall, 0.055);
      group.add(post);
      shell.push(post);
      group.add(onWall(u, (PLINTH + GLASS_TOP) / 2, 0.022, GLASS_TOP - PLINTH, 0.125, P.shadow, 0.055));
    }
    // Transom under the vent band, and the eaves beam over it. Both run
    // over a doorway: a door head is still part of the frame.
    const transom = onWall(0, GLASS_TOP - 0.52, alongHalf * 2, 0.075, 0.12, P.wall, 0.055);
    group.add(transom);
    shell.push(transom);
    group.add(onWall(0, GLASS_TOP - 0.56, alongHalf * 2, 0.02, 0.13, P.shadow, 0.055));
    const eaves = onWall(0, GLASS_TOP + 0.04, alongHalf * 2 + 0.2, 0.12, 0.26, P.wood, 0.03);
    group.add(eaves);
    shell.push(eaves);

    // Glass, one pane per bay, 20-35% tint per page 04. Two sheets: the
    // tint itself and the rain running down the outside of it.
    for (let i = 0; i < bays.length - 1; i++) {
      const u0 = bays[i]!;
      const u1 = bays[i + 1]!;
      const w = u1 - u0 - 0.07;
      if (w < 0.06) continue;
      const u = (u0 + u1) / 2;
      if (inOpening(u)) continue;
      const h = GLASS_TOP - 0.56 - PLINTH;
      const pane = sheet(w, h, null, P.panel, 0.2);
      const y = PLINTH + h / 2 + 0.03;
      if (axis === 'x') pane.position.set(u, y, at + side * 0.03);
      else {
        pane.rotation.y = Math.PI / 2;
        pane.position.set(at + side * 0.03, y, u);
      }
      group.add(pane);
      glaze.push(pane);

      /**
       * A05: the operable upper vent.
       *
       * Built as a group hinged along its own head, so opening it is a
       * rotation about the hinge and not a panel sliding through the
       * wall. Page 11 keeps it shut in rain and swings it 0-20 degrees
       * over two seconds in clear mode, which is what the tick below
       * eases it towards.
       */
      const leaf = new THREE.Group();
      const vent = sheet(w, 0.42, null, P.panel, 0.26);
      vent.position.set(0, -0.21, 0);
      leaf.add(vent);
      glaze.push(vent);
      // Its frame: two rails, two stiles, all hung off the same hinge.
      leaf.add(b(w, 0.05, 0.075, P.wall, 0, -0.02, 0.012));
      leaf.add(b(w, 0.05, 0.075, P.wall, 0, -0.4, 0.012));
      for (const sv of [-1, 1]) {
        leaf.add(b(0.05, 0.42, 0.075, P.wall, sv * (w / 2 - 0.025), -0.21, 0.012));
      }
      leaf.position.set(
        axis === 'x' ? u : at + side * 0.055,
        GLASS_TOP - 0.05,
        axis === 'x' ? at + side * 0.055 : u
      );
      if (axis === 'z') leaf.rotation.y = Math.PI / 2;
      group.add(leaf);
      vents.push({ node: leaf, axis, side, open: 0 });
      // The hinge it swings on, and the brass stay that holds it.
      group.add(onWall(u + w / 2 - 0.1, GLASS_TOP - 0.04, 0.05, 0.05, 0.08, P.metal, 0.1));
      group.add(onWall(u - w / 2 + 0.1, GLASS_TOP - 0.04, 0.05, 0.05, 0.08, P.metal, 0.1));
      group.add(onWall(u, GLASS_TOP - 0.49, w * 0.9, 0.05, 0.09, P.wall, 0.06));

      // A01: rain on the outside of the glass. Two layers at different
      // speeds, which is what page 11 asks for and what stops the
      // repeat ever lining up with itself.
      for (const [density, opacity, speed, out] of [
        [26, 0.85, 0.52, 0.1],
        [14, 0.6, 0.78, 0.15],
      ] as const) {
        const tex = rainGlassTexture(density);
        // One repeat every 2.4 m, so a streak stays a streak at the far
        // end of a sixteen-metre wall.
        tex.repeat.set(Math.max(0.6, w / 2.4), (h + 0.42) / 2.4);
        const rain = sheet(w, h + 0.42, tex, 0xffffff, opacity);
        const ry2 = PLINTH + (h + 0.42) / 2 + 0.03;
        if (axis === 'x') rain.position.set(u, ry2, at + side * out);
        else {
          rain.rotation.y = Math.PI / 2;
          rain.position.set(at + side * out, ry2, u);
        }
        group.add(rain);
        rainOnly.push(rain);
        glaze.push(rain);
        scrolling.push({ tex, sx: 0.02, sy: speed });
      }
    }

    // One collider for the whole wall — or two, either side of a
    // doorway, so the one way out of the room is actually open.
    for (const [a, c] of runs) {
      const len = c - a;
      if (len < 0.05) continue;
      const mid = (a + c) / 2;
      if (axis === 'x') add(mid, 1.5, at + side * 0.14, len, 3.0, 0.3);
      else add(at + side * 0.14, 1.5, mid, 0.3, 3.0, len);
    }
  };

  glazedWall('x', -1);
  glazedWall('x', 1);
  glazedWall('z', -1);
  // The south wall carries ARCH-07, so its glazing stops either side of
  // the 1.6 m clear opening.
  glazedWall('z', 1, [DOOR_X - DOOR_W / 2 - 0.08, DOOR_X + DOOR_W / 2 + 0.08]);

  /* ----------------- ARCH-07 the south-west double door -------------- */

  /**
   * 1.6 m clear opening; sage frames, brass handles; rubber threshold
   * and mat. Page 03 puts it in the south-west, which is where the
   * player walks in and the one piece of the shell they ever meet at
   * arm's length.
   */
  {
    const z = IZ;
    const jamb = DOOR_W / 2 + 0.08;
    for (const sx of [-1, 1]) {
      // Jamb: a sage post with a brass weather strip down its inner face.
      group.add(b(0.12, DOOR_H + 0.12, 0.2, P.wood, DOOR_X + sx * jamb, (DOOR_H + 0.12) / 2, z + 0.04));
      group.add(b(0.03, DOOR_H, 0.04, P.metal, DOOR_X + sx * (jamb - 0.07), DOOR_H / 2, z - 0.05));
    }
    // Head, and the glazed fanlight over it up to the eaves beam.
    group.add(b(DOOR_W + 0.28, 0.14, 0.2, P.wood, DOOR_X, DOOR_H + 0.07, z + 0.04));
    const fan = sheet(DOOR_W + 0.1, EAVE - DOOR_H - 0.2, null, P.panel, 0.26);
    fan.position.set(DOOR_X, DOOR_H + 0.14 + (EAVE - DOOR_H - 0.2) / 2, z + 0.03);
    group.add(fan);
    glaze.push(fan);
    group.add(b(0.05, EAVE - DOOR_H - 0.2, 0.09, P.metal, DOOR_X, DOOR_H + 0.14 + (EAVE - DOOR_H - 0.2) / 2, z + 0.055));

    // Rubber threshold, flush, so nobody trips over the way in.
    group.add(b(DOOR_W + 0.16, 0.025, 0.26, P.shadow, DOOR_X, 0.012, z - 0.02));

    // The two leaves, standing open against the jambs — this is a room
    // you walk into, and a shut door reads as a closed shop.
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group();
      const w = DOOR_W / 2 - 0.02;
      leaf.add(b(0.06, DOOR_H, w, P.wood, 0, DOOR_H / 2, -w / 2));
      // Glazing in the upper two thirds, timber panel below.
      const lite = sheet(w - 0.16, DOOR_H * 0.56, null, P.panel, 0.24);
      lite.rotation.y = Math.PI / 2;
      lite.position.set(0.001, DOOR_H * 0.64, -w / 2);
      leaf.add(lite);
      glaze.push(lite);
      leaf.add(b(0.07, 0.06, w - 0.08, P.wood, 0, DOOR_H * 0.34, -w / 2));
      leaf.add(b(0.07, DOOR_H * 0.3, w - 0.08, P.wood, 0, DOOR_H * 0.17, -w / 2));
      // Brass handle and kick plate, page 04.
      leaf.add(b(0.06, 0.16, 0.035, P.metal, 0, 1.05, -w + 0.12));
      leaf.add(b(0.075, 0.035, 0.035, P.metal, 0, 1.05, -w + 0.16));
      leaf.add(b(0.072, 0.1, w - 0.1, mute(hex(P.metal), 0.5, 0.1), 0, 0.1, -w / 2));
      leaf.position.set(DOOR_X + sx * jamb, 0, z + 0.02);
      // Swung back about 100 degrees, so the leaves sit along the wall.
      leaf.rotation.y = sx * -1.75 + (sx < 0 ? 0 : Math.PI);
      group.add(leaf);
    }
  }

  /* ------------------- ARCH-01 the gabled glass roof ----------------- */

  /**
   * A gable from 3.0 m at the eaves to 5.0 m at the ridge, ribs every
   * 1.2 m, a tinted pane in every module, and the rain running down the
   * outside of all of it.
   *
   * The whole roof goes into `shell`, which is what keeps page 03's
   * promise that roof bars are never drawn across an avatar: the camera
   * fades whichever panel it is looking through, so looking down into
   * the conservatory from above dissolves the glass rather than
   * striping the room.
   */
  {
    const ribs: number[] = [];
    for (let x = 0; x <= IX - 0.3; x += PANE) ribs.push(x);
    for (const x of [...ribs]) if (x > 0) ribs.push(-x);
    ribs.push(IX, -IX);
    ribs.sort((a, c) => a - c);

    for (const side of [-1, 1] as const) {
      const midZ = (side * IZ) / 2;
      const midY = (EAVE + RIDGE) / 2;

      // The glazing: one tinted sheet per slope, hung on the rafters.
      const glass = sheet(IX * 2, RAFTER, null, P.panel, 0.22);
      glass.rotation.x = side * (Math.PI / 2 - SLOPE) * -1 + (side < 0 ? Math.PI : 0);
      glass.rotation.set(-side * (Math.PI / 2 - SLOPE), 0, 0);
      glass.position.set(0, midY, midZ);
      group.add(glass);
      glaze.push(glass);

      // A01/A02: rain and beads on the outside, running downhill along
      // the slope towards the gutter — page 11's "downhill along roof
      // slope; 5-10 s lifetime, then enter gutter".
      {
        for (const [density, opacity, speed, lift] of [
          [26, 0.95, 0.3, 0.06],
          [15, 0.7, 0.46, 0.12],
        ] as const) {
          const tex = rainGlassTexture(density);
          tex.repeat.set((IX * 2) / 4.4, RAFTER / 4.4);
          const rain = sheet(IX * 2, RAFTER, tex, 0xffffff, opacity);
          rain.rotation.set(-side * (Math.PI / 2 - SLOPE), 0, 0);
          rain.position.set(0, midY + lift * Math.cos(SLOPE), midZ + side * lift * Math.sin(SLOPE));
          group.add(rain);
          rainOnly.push(rain);
          glaze.push(rain);
          scrolling.push({ tex, sx: 0, sy: side > 0 ? speed : -speed });
        }
        const beads = rainBeadTexture();
        beads.repeat.set((IX * 2) / 4.8, RAFTER / 4.8);
        const bead = sheet(IX * 2, RAFTER, beads, 0xffffff, 0.85);
        bead.rotation.set(-side * (Math.PI / 2 - SLOPE), 0, 0);
        bead.position.set(0, midY + 0.13 * Math.cos(SLOPE), midZ + side * 0.13 * Math.sin(SLOPE));
        group.add(bead);
        rainOnly.push(bead);
        glaze.push(bead);
        scrolling.push({ tex: beads, sx: 0, sy: side > 0 ? 0.11 : -0.11 });
      }

      // Slim metal ribs, one per pane module, each a rafter laid on the
      // slope from eave to ridge.
      for (const x of ribs) {
        const rib = b(0.05, 0.075, RAFTER, P.metal, x, midY, midZ);
        rib.rotation.x = -side * SLOPE;
        group.add(rib);
        shell.push(rib);
      }
      // Purlins across them, at two stations up the slope.
      for (const t of [0.34, 0.68]) {
        const purlin = b(
          IX * 2,
          0.04,
          0.04,
          P.metal,
          0,
          EAVE + (RIDGE - EAVE) * (1 - t),
          side * IZ * t
        );
        group.add(purlin);
        shell.push(purlin);
      }

      // The gutter at the eaves, and the downpipe page 01 asks for.
      const gutter = b(IX * 2 + 0.2, 0.14, 0.16, P.metal, 0, EAVE - 0.08, side * (IZ + 0.26));
      group.add(gutter);
      shell.push(gutter);
      for (const sx of [-1, 1]) {
        group.add(b(0.09, EAVE - 0.1, 0.09, P.metal, sx * (IX - 0.3), (EAVE - 0.1) / 2, side * (IZ + 0.26)));
      }
      // A02: the runoff itself, a thin bright sheet inside the gutter lip.
      {
        const runTex = rainGlassTexture(40);
        runTex.repeat.set(IX, 1);
        const run = sheet(IX * 2, 0.12, runTex, 0xffffff, 0.6);
        run.rotation.x = -Math.PI / 2.1;
        run.position.set(0, EAVE - 0.03, side * (IZ + 0.26));
        group.add(run);
        rainOnly.push(run);
        scrolling.push({ tex: runTex, sx: 0.7, sy: 0 });
      }
    }

    // Ridge capping, with the vent run along the crown closed for rain.
    group.add(b(IX * 2 + 0.2, 0.13, 0.26, P.wood, 0, RIDGE + 0.04, 0));
    group.add(b(IX * 2, 0.05, 0.1, P.metal, 0, RIDGE - 0.06, 0));
    for (let i = 0; i < 6; i++) {
      const vx = -6.6 + i * 2.64;
      group.add(b(0.9, 0.05, 0.3, P.metal, vx, RIDGE - 0.1, 0));
      group.add(b(0.05, 0.14, 0.05, P.metal, vx + 0.4, RIDGE - 0.2, 0.1));
    }

    // The two gable ends, glazed from the eaves up to the ridge.
    for (const sx of [-1, 1] as const) {
      const shape = new THREE.Shape();
      shape.moveTo(-IZ, 0);
      shape.lineTo(IZ, 0);
      shape.lineTo(0, RIDGE - EAVE);
      shape.closePath();
      const gable = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshBasicMaterial({
          color: P.panel,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      gable.rotation.y = sx * Math.PI * 0.5;
      gable.position.set(sx * IX, EAVE, 0);
      group.add(gable);
      flat.push(gable);
      // Its king post and two struts, in sage iron.
      group.add(b(0.08, RIDGE - EAVE, 0.08, P.metal, sx * IX, EAVE + (RIDGE - EAVE) / 2, 0));
      for (const sz of [-1, 1]) {
        // Laid along the slope, like the ribs: its long axis is the
        // box's depth and the tilt is the pitch. Built as a standing
        // box and tipped by the pitch it came out near-vertical, which
        // is what put those kinked diagonals across the gable.
        const strut = b(0.06, 0.09, RAFTER, P.metal, sx * IX, EAVE + (RIDGE - EAVE) / 2, (sz * IZ) / 2);
        strut.rotation.x = -sz * SLOPE;
        group.add(strut);
      }
      group.add(b(0.1, 0.1, IZ * 2, P.wood, sx * IX, EAVE + 0.05, 0));
    }
  }

  /* -------------------- ARCH-04 raised planting beds ----------------- */

  /**
   * 0.45 m tall, 0.6 m deep, cedar inner liner, soil #59473B. They run
   * the whole north wall — which is page 03's fern wall, with the
   * potting bench and the tea station standing in front of it — and
   * return down the north half of each side wall.
   *
   * Page 04's rule that foliage never clips seating is why they stop
   * short of the window desks and the shared table.
   */
  const beds: { x: number; z: number; w: number; d: number }[] = [
    { x: 0, z: -IZ + BED_D / 2, w: IX * 2, d: BED_D },
    { x: -IX + BED_D / 2, z: -4.3, w: BED_D, d: 3.4 },
    { x: IX - BED_D / 2, z: -4.3, w: BED_D, d: 3.4 },
  ];
  for (const bed of beds) {
    const along = bed.w > bed.d;
    // Cedar-boarded sides, soil, and a stone capping wide enough to
    // rest a cup or a seed tray on.
    const face = tp(
      bed.w,
      BED_H,
      bed.d,
      kit.cedar,
      bed.x,
      BED_H / 2,
      bed.z,
      [along ? bed.w : bed.d, 1]
    );
    group.add(face);
    group.add(b(bed.w + 0.06, 0.05, bed.d + 0.06, shade(hex(P.floor), 0.03), bed.x, BED_H + 0.02, bed.z));
    group.add(tp(bed.w - 0.1, 0.12, bed.d - 0.1, kit.timber, bed.x, BED_H - 0.03, bed.z, [along ? bed.w : 1, 1]));
    const soil = tp(bed.w - 0.16, 0.1, bed.d - 0.16, kit.soil, bed.x, BED_H - 0.06, bed.z, [
      along ? bed.w : bed.d,
      along ? bed.d : bed.w,
    ]);
    group.add(soil);
    add(bed.x, BED_H / 2, bed.z, bed.w, BED_H, bed.d);
  }

  /* --------------------- ARCH-06 the fountain ------------------------ */

  /**
   * 2.1 m across, 0.52 m high, shallow water, stone coping, a small
   * central spout. Page 01 makes it the one thing in the room that
   * never stops: it circulates in every atmosphere, rain or clear.
   */
  const ripples: THREE.Mesh[] = [];
  const droplets: { mesh: THREE.Mesh; t: number; a: number; speed: number }[] = [];
  let waterTex: THREE.Texture | null = null;
  {
    // Page 04 gives ARCH-06 the base #BFC9B5, so the drum is the same
    // limestone as the paving, laid in courses — not the plinth's brick.
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(FOUNT_R, FOUNT_R * 0.97, FOUNT_H - 0.06, 28, 1, true),
      surface({ map: kit.limestone.clone(), color: 0xffffff })
    );
    (basin.material as THREE.MeshStandardMaterial).map!.repeat.set(16, 1.1);
    (basin.material as THREE.MeshStandardMaterial).map!.needsUpdate = true;
    basin.position.y = (FOUNT_H - 0.06) / 2;
    group.add(basin);
    /**
     * The coping is a flat stone rim, not a roll.
     *
     * It was a fat torus to begin with, and because its tube reached
     * below the waterline it closed the basin over like a lid: a brick
     * drum with a pale cushion on top and no water in sight. A shallow
     * ring at the rim leaves the water visible from standing height,
     * which is the whole reason the fountain is in the middle of the
     * room.
     */
    const copingMat = surface({ color: shade(hex(P.floor), 0.05), roughness: 0.82 });
    // Its outer face: open-ended, so it is a band and not a plug. A
    // solid cylinder here is a lid, and that is exactly what the first
    // build was — a stone drum with the water sealed underneath it.
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(FOUNT_R + 0.05, FOUNT_R + 0.04, 0.1, 28, 1, true),
      copingMat
    );
    rim.position.y = FOUNT_H - 0.03;
    group.add(rim);
    // And its top: an annulus from the inner lip out to the rim.
    const coping = new THREE.Mesh(
      new THREE.RingGeometry(FOUNT_R - 0.13, FOUNT_R + 0.05, 28),
      copingMat
    );
    coping.rotation.x = -Math.PI / 2;
    coping.position.y = FOUNT_H + 0.02;
    group.add(coping);
    const lip = new THREE.Mesh(
      new THREE.CylinderGeometry(FOUNT_R - 0.13, FOUNT_R - 0.13, 0.06, 24, 1, true),
      m(shade(hex(P.floor), -0.06))
    );
    lip.position.y = FOUNT_H - 0.005;
    group.add(lip);
    // The wet inner face, dark where the water line has stained it.
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(FOUNT_R - 0.13, FOUNT_R - 0.17, FOUNT_H - 0.1, 24, 1, true),
      surface({ color: mute(hex(P.shadow), 0.3, 0.46), side: THREE.BackSide })
    );
    inner.position.y = (FOUNT_H - 0.1) / 2;
    group.add(inner);

    // The water: a level surface, which page 07 requires of anything
    // holding liquid, under a slow drifting ripple texture.
    waterTex = waterTexture();
    waterTex.repeat.set(2, 2);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(FOUNT_R - 0.125, 24),
      new THREE.MeshBasicMaterial({
        map: waterTex,
        color: 0xffffff,
        transparent: true,
        // Shallow water over pale pebbles: dark enough to read as
        // water from standing height, open enough that page 08's
        // pebbles and three submerged stones still show through it.
        opacity: 0.72,
        depthWrite: false,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = FOUNT_H - 0.035;
    group.add(water);
    flat.push(water);

    // P08: pebbles on the floor of the basin, and three submerged stones.
    const pebbles: Piece[] = [];
    const pr = rng(0x5eed1);
    for (let i = 0; i < 70; i++) {
      const a = pr() * Math.PI * 2;
      const r = Math.sqrt(pr()) * (FOUNT_R - 0.22);
      pebbles.push({
        w: 0.04 + pr() * 0.05,
        h: 0.03,
        d: 0.04 + pr() * 0.05,
        x: Math.cos(a) * r,
        y: FOUNT_H - 0.13,
        z: Math.sin(a) * r,
        ry: pr() * 3,
      });
    }
    scatter(group, mute(hex(PEBBLE), 0.8, 0.1), pebbles);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.7;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.11 + i * 0.02, 0),
        m(mute(hex(PEBBLE), 0.8, -0.08))
      );
      stone.position.set(Math.cos(a) * 0.5, FOUNT_H - 0.15, Math.sin(a) * 0.5);
      stone.scale.set(1, 0.7, 1);
      group.add(stone);
    }

    // The small central spout, on its stone pedestal.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.34, 12), m(P.floor));
    stem.position.y = FOUNT_H - 0.07;
    group.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.1, 0.09, 14), m(P.floor));
    bowl.position.y = FOUNT_H + 0.14;
    group.add(bowl);
    group.add(b(0.05, 0.14, 0.05, P.metal, 0, FOUNT_H + 0.25, 0));
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 8), m(P.metal));
    nozzle.position.y = FOUNT_H + 0.34;
    group.add(nozzle);

    // A03: 5-8 droplets a second on a curved fall, and a ring ripple
    // that takes 1.5 s to cross the basin.
    const dropGeo = new THREE.SphereGeometry(0.022, 6, 4);
    const dropMat = new THREE.MeshBasicMaterial({ color: P.cool, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      mesh.visible = false;
      group.add(mesh);
      flat.push(mesh);
      droplets.push({ mesh, t: i / 12, a: (i / 12) * Math.PI * 2, speed: 0.55 + (i % 3) * 0.04 });
    }
    const ringGeo = new THREE.RingGeometry(0.9, 1.0, 24);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: P.cool,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = FOUNT_H - 0.03;
      group.add(ring);
      flat.push(ring);
      ripples.push(ring);
    }

    // Page 03: keep 0.8 m clear around water. The collider is the basin
    // plus that margin, so nobody can stand in the fountain.
    add(0, FOUNT_H / 2, 0, FOUNT_R * 2 + 0.1, FOUNT_H, FOUNT_R * 2 + 0.1);
  }

  /* -------------------- ARCH-08 the shade cloth ---------------------- */

  /**
   * Cream retractable mesh above the tea station, parked during rain —
   * which is the default atmosphere, so what is built is the roll, its
   * track and its brackets, with only the short parked tail hanging out.
   */
  {
    const y = EAVE - 0.35;
    group.add(b(2.6, 0.07, 0.07, P.metal, 4.5, y, -5.1));
    group.add(b(2.6, 0.07, 0.07, P.metal, 4.5, y, -3.0));
    for (const sx of [-1, 1]) {
      group.add(b(0.08, 0.5, 0.08, P.metal, 4.5 + sx * 1.3, y + 0.25, -5.1));
    }
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.5, 10), m(P.paper));
    roll.rotation.z = Math.PI / 2;
    roll.position.set(4.5, y - 0.06, -5.1);
    group.add(roll);
    group.add(b(0.1, 0.16, 0.16, P.metal, 3.18, y - 0.06, -5.1));
    group.add(b(0.1, 0.16, 0.16, P.metal, 5.82, y - 0.06, -5.1));
    // The parked tail, with its weighted hem bar.
    const tail = tp(2.5, 0.02, 0.5, kit.cloth, 4.5, y - 0.16, -4.82, [8, 2]);
    (tail.material as THREE.MeshStandardMaterial).transparent = true;
    (tail.material as THREE.MeshStandardMaterial).opacity = 0.82;
    group.add(tail);
    group.add(b(2.54, 0.045, 0.045, P.metal, 4.5, y - 0.18, -4.58));
    // Page 04 gives it an "optional morning half shade", so the drawn
    // half exists and only shows when the rain has stopped.
    const drawn = tp(2.5, 0.02, 1.5, kit.cloth, 4.5, y - 0.16, -4.1, [8, 5]);
    (drawn.material as THREE.MeshStandardMaterial).transparent = true;
    (drawn.material as THREE.MeshStandardMaterial).opacity = 0.78;
    group.add(drawn);
    clearOnly.push(drawn);
    const hem = b(2.54, 0.045, 0.045, P.metal, 4.5, y - 0.18, -3.36);
    group.add(hem);
    clearOnly.push(hem);
  }

  /* ----------------------- 04 Window desks --------------------------- */

  /**
   * Four desks down the west glazing, each with its chair, its lamp and
   * its study kit. Page 03 puts the sitter facing the glass, which is
   * also what keeps the garden in frame for most of a focus block.
   */
  const DESK_X = -7.62;
  const DESK_Z = [-1.4, -0.2, 1.0, 2.2];

  /** The cream task lamp page 13 weights at 0.40 — one per window desk. */
  const deskLamp = (x: number, y: number, z: number, ry: number): THREE.Mesh => {
    const g = new THREE.Group();
    g.add(b(0.16, 0.022, 0.16, P.metal, 0, 0.011, 0));
    g.add(b(0.03, 0.34, 0.03, P.metal, 0, 0.17, 0));
    const arm = b(0.03, 0.03, 0.22, P.metal, 0, 0.33, 0.09);
    arm.rotation.x = 0.35;
    g.add(arm);
    const shade2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.13, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: tint(P.warm), side: THREE.DoubleSide })
    );
    shade2.position.set(0, 0.29, 0.19);
    shade2.rotation.x = Math.PI + 0.3;
    g.add(shade2);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
    lampShades.push(shade2);
    if (lamp > 0) {
      const light = new THREE.PointLight(tint(P.warm), 0.4 * 1.7 * lamp, 3.4, 1.5);
      light.position.set(x + Math.sin(ry) * 0.18, y + 0.28, z + Math.cos(ry) * 0.18);
      group.add(light);
      lights.push(light);
    }
    return shade2;
  };

  DESK_Z.forEach((z, i) => {
    // The desk's user side is its local +Z, so turning it a quarter turn
    // anticlockwise puts that side east, where the sitter is.
    place(windowDesk(kit), DESK_X, z, Math.PI / 2);
    add(DESK_X, 0.375, z, 0.62, 0.75, 1.02);
    // The chair faces its local +Z, so it turns the other way: the
    // sitter looks west, through the glass.
    place(windowChair(kit), -7.0, z, -Math.PI / 2);
    // A chair is furniture, not scenery: without this the player, the
    // residents and the camera all walked straight through it. Sized to
    // page 06's F04 and kept to seat height, so it stops a body at the
    // waist without reaching up into the view.
    add(-7.0, 0.3, z, 0.52, 0.6, 0.56);
    // The lamp goes at the far end of the desk, not the near one.
    //
    // The kit is turned a quarter turn with the desk, which swings the
    // laptop to z + 0.30 -- and the lamp used to stand at z + 0.34, so
    // its pole came up through the open lid and its shade sat inside
    // the screen. Moving it to the other end puts 0.64 m between them
    // and still leaves the shade leaning in over the work.
    deskLamp(DESK_X - 0.12, 0.75, z - 0.34, Math.PI / 2);
    group.add(studyKit(DESK_X + 0.04, 0.752, z, Math.PI / 2, true, 0x1100 + i));
  });

  /* ----------------------- 06 Shared table --------------------------- */

  {
    const TX = 5.2;
    const TZ = 0.5;
    // Built 3.3 m along its local X, turned so the long axis runs north
    // to south and everyone at it has the fountain in view.
    place(sharedTable(kit), TX, TZ, Math.PI / 2);
    add(TX, 0.375, TZ, 1.04, 0.75, 3.34);

    const rows: [number, number, number][] = [
      [4.35, Math.PI / 2, 1],
      [6.05, -Math.PI / 2, -1],
    ];
    let seat = 0;
    for (const [cx, ry, dir] of rows) {
      for (const cz of [-0.6, 0.5, 1.6]) {
        place(sharedChair(kit), cx, cz, ry);
        // F02 is 0.48 x 0.50 and stands a quarter turn to the table, so
        // its depth runs in x. Seat height only -- see the window desks.
        add(cx, 0.3, cz, 0.54, 0.6, 0.52);
        // The kit faces the sitter, set in from the table edge so page
        // 07's "at least 55% of each desk usable" still holds.
        group.add(
          studyKit(cx + dir * 0.5, 0.752, cz, ry + Math.PI, seat < 2 || seat === 3 || seat === 4, 0x2200 + seat)
        );
        seat += 1;
      }
    }
    // P11: one cup left out at the middle west place, the way a shared
    // table always has one.
    group.add(teaCup(4.98, 0.752, 0.84, 0xa3b65d, true));
    // A small plant in the middle of the run, which is where a shared
    // table always ends up with one.
    group.add(succulent(TX, 0.752, TZ - 1.05, 0x3101));
    group.add(succulent(TX, 0.752, TZ + 1.05, 0x3102));
  }

  /* ---------------------- 08 Quiet benches --------------------------- */

  /**
   * Two benches of two. Page 03 asks for an independent approach, which
   * is why they face the south glazing with their backs to the room:
   * you walk up behind a bench rather than across somebody's desk.
   */
  for (const [i, cx] of [-1.6, 1.6].entries()) {
    place(quietBench(kit), cx, 4.6, 0);
    add(cx, 0.3, 4.6, 1.42, 0.62, 0.5);
    // The desk faces back the other way, across the bench.
    place(benchDesk(kit), cx, 5.35, Math.PI);
    add(cx, 0.375, 5.35, 1.52, 0.75, 0.67);
    for (const [k, dx] of [-0.38, 0.38].entries()) {
      group.add(studyKit(cx + dx, 0.752, 5.2, Math.PI, false, 0x4400 + i * 2 + k));
    }
  }
  // The planter separation page 05 names, between the two bench desks.
  {
    const box = tp(0.6, 0.5, 0.62, kit.timber, 0, 0.25, 5.35, [2, 1]);
    group.add(box);
    group.add(b(0.66, 0.05, 0.68, shade(hex(P.wood2), 0.06), 0, 0.52, 5.35));
    group.add(b(0.52, 0.06, 0.54, SOIL, 0, 0.5, 5.35));
    /**
     * And what grows in it. Low trailing greenery, not one of page 07's
     * counted assets — the twelve fern clusters, three monstera and
     * eight hanging planters are all placed elsewhere, and a planter
     * with bare soil in it reads as a crate. This is bed planting, the
     * same as the spill along the raised beds.
     */
    {
      const trail: Piece[] = [];
      const tips: Piece[] = [];
      const tr = rng(0xb0a1);
      for (let i = 0; i < 26; i++) {
        const a = tr() * Math.PI * 2;
        const rad = tr() * 0.26;
        const drop = tr() > 0.6;
        const px = Math.cos(a) * rad;
        const pz = 5.35 + Math.sin(a) * rad * 0.9;
        const h = 0.07 + tr() * 0.16;
        (tr() > 0.5 ? trail : tips).push({
          w: 0.07,
          h,
          d: 0.06,
          x: px * (drop ? 1.25 : 1),
          y: 0.53 + (drop ? -0.06 : h / 2),
          z: drop ? 5.35 + (pz - 5.35) * 1.25 : pz,
          ry: -a,
          rz: drop ? 0.9 : 0.2,
        });
      }
      scatter(group, P.leaf, trail);
      scatter(group, FERN_TIP, tips);
    }
    add(0, 0.25, 5.35, 0.62, 0.5, 0.64);
  }

  /* ----------------------- 09 Flower nook ---------------------------- */

  {
    place(nookChair(kit), 5.25, 5.3, Math.PI);
    place(nookChair(kit), 6.95, 5.3, Math.PI);
    // F07 is the widest seat in the room at 0.72 square, and the two of
    // them flank the side table, which already had a collider of its own.
    add(5.25, 0.3, 5.3, 0.74, 0.6, 0.74);
    add(6.95, 0.3, 5.3, 0.74, 0.6, 0.74);
    place(sideTable(kit), 6.1, 5.3, 0);
    add(6.1, 0.25, 5.3, 0.52, 0.5, 0.52);
    // Page 08 gives every anchor a kit, and the nook's two share a
    // 0.5 m table: one notebook open, one closed under it, which is
    // what two people actually leave on a side table.
    group.add(studyKit(6.04, 0.522, 5.26, 0.15, false, 0x5501));
    group.add(studyKit(6.16, 0.558, 5.36, -0.55, false, 0x5502));
    group.add(teaCup(6.25, 0.522, 5.16, 0xd9c77f, true));
    // P10: the last two sage cushions of the fourteen, stacked on the
    // floor between the chairs the way a lounge corner collects them.
    for (const [i, lift] of [0.0, 0.085].entries()) {
      const pad = tp(0.34, 0.08, 0.34, kit.cushion, 6.1 + i * 0.04, 0.04 + lift, 4.78 + i * 0.03, [2, 2]);
      pad.rotation.y = i * 0.34;
      group.add(pad);
      // The piped seam page 08 asks to be visible on a cushion.
      const seam = b(0.355, 0.016, 0.355, shade(hex(P.textile), -0.09), 6.1 + i * 0.04, 0.04 + lift, 4.78 + i * 0.03);
      seam.rotation.y = i * 0.34;
      group.add(seam);
    }
  }

  /* -------------- 01 Potting bench and 03 Tea station ---------------- */

  {
    // F09, staff only, in front of the north bed.
    place(pottingBench(kit), -6.3, -4.6, 0);
    add(-6.3, 0.45, -4.6, 1.82, 0.9, 0.67);
    // P07: the watering kit, all of it on the staff bench as page 08 asks.
    group.add(wateringCan(-6.95, 0.903, -4.62, 0.4));
    // On the floor beside the bench, clear of its footprint: inside it,
    // the can was buried in the drawer stack.
    group.add(wateringCan(-4.95, 0.0, -3.85, -0.7));
    group.add(pottingTools(-6.2, 0.903, -4.56));
    group.add(succulent(-6.9, 0.903, -4.3, 0x6101));
    group.add(succulent(-5.72, 0.903, -4.34, 0x6102));

    // F10, the tea counter.
    /*
     * Pulled 0.2 m off the north bed.
     *
     * Clover works in the gap behind this counter, and at z -4.6 that
     * gap was 0.465 m -- narrower than the animal standing in it, so
     * she clipped through the counter from every angle. Moving the
     * counter forward opens it to 0.665 m, which fits her with room to
     * stand. The walkway in front loses 0.2 m of a 2.4 m aisle.
     */
    place(teaCounter(kit), 4.5, -4.4, 0);
    add(4.5, 0.46, -4.4, 2.02, 0.92, 0.67);
    // P11: the service, the cups and the carafes.
    group.add(teaService(3.95, 0.923, -4.6));
    group.add(teaService(5.05, 0.923, -4.6));
    for (const [i, cx] of [3.62, 4.52, 4.76, 5.56].entries()) {
      group.add(teaCup(cx, 0.923, -4.35 + (i % 2) * 0.1, i % 2 ? 0xd9c77f : 0xa3b65d, i % 2 === 0));
    }
    group.add(teaCup(5.28, 0.633, -4.72, 0xb74d62, false));
    group.add(teaCup(5.28, 0.633, -4.5, 0xdadda8, false));
    for (const [i, cz] of [-4.78, -4.5].entries()) {
      const carafe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.048, 0.17, 10),
        surface({ color: P.cool, transparent: true, opacity: 0.32, roughness: 0.2 })
      );
      carafe.position.set(5.28, 0.458, cz);
      group.add(carafe);
      flat.push(carafe);
      group.add(b(0.08, 0.1, 0.08, i ? 0xdadda8 : 0xa3b65d, 5.28, 0.43, cz));
    }
    group.add(succulent(3.78, 0.923, -4.86, 0x6103));
    group.add(succulent(5.3, 0.923, -4.86, 0x6104));
  }

  /* --------------------- F11 the six plant stands -------------------- */

  /**
   * Page 06: heights 0.45-0.85 m and "no tall stands at foreground".
   * The foreground is the south, camera side, so the tall ones stand at
   * the back and only the low ones come forward.
   */
  const STANDS: [number, number, number][] = [
    [-7.4, -2.9, 0.85],
    [-3.3, -3.7, 0.78],
    [2.95, -3.1, 0.8],
    [7.2, -3.1, 0.62],
    [-7.4, 3.5, 0.55],
    [3.3, 3.7, 0.48],
  ];
  for (const [sx, sz, sh] of STANDS) {
    place(plantStand(sh), sx, sz, 0);
    add(sx, sh / 2, sz, 0.38, sh, 0.38);
  }

  /* --------------------------- F12 entry mat ------------------------- */

  place(entryMat(kit), DOOR_X, 5.35, 0);

  /* ----------------------- P01 the twelve ferns ---------------------- */

  /**
   * Zone 02 is the fern wall, so six of the twelve stand along the
   * north bed; two more at each end of the side beds, and the last two
   * on plant stands. Each fern is its own merged pair of meshes so it
   * can sway on its own phase, which is what page 11 means by "never
   * shake in unison".
   */
  // Heights run 0.6-1.25 m and the clumps overlap on purpose. Page 03
  // calls zone 02 a *wall* of ferns; a row of tidy 0.5 m tufts spaced
  // along a bed is a window box, and that is what the first build had.
  const FERNS: [number, number, number, number][] = [
    [-3.6, 0.45, -5.62, 1.12],
    [-2.5, 0.45, -5.52, 0.86],
    [-1.3, 0.45, -5.64, 1.24],
    [-0.1, 0.45, -5.5, 0.92],
    [1.1, 0.45, -5.6, 1.16],
    [-4.7, 0.45, -5.54, 0.8],
    [-7.68, 0.45, -5.2, 1.0],
    [-7.68, 0.45, -3.4, 0.74],
    [7.68, 0.45, -5.2, 0.96],
    [7.68, 0.45, -3.5, 0.78],
    [-7.4, 0.85, -2.9, 0.6],
    [-3.3, 0.78, -3.7, 0.64],
  ];
  FERNS.forEach(([fx, fy, fz, fh], i) => {
    const node = new THREE.Group();
    const mid: Piece[] = [];
    const tip: Piece[] = [];
    fernPieces(0, 0, 0, fh, 0x7e00 + i * 37, mid, tip);
    scatter(node, P.leaf, mid);
    scatter(node, FERN_TIP, tip);
    node.position.set(fx, fy, fz);
    group.add(node);
    foliage.push({ node, phase: (i * 2.3) % 6.28, period: 6 + (i % 6), amp: 0.017 + (i % 3) * 0.013 });
  });

  /* --------------------------- P02 monstera -------------------------- */

  for (const [i, spot] of ([
    [-3.9, 0.45, -5.5],
    [1.95, 0.45, -5.5],
    [6.9, 0, -5.2],
  ] as [number, number, number][]).entries()) {
    const node = monstera(0, 0, 0, 0x9100 + i * 53);
    node.position.set(spot[0], spot[1], spot[2]);
    group.add(node);
    foliage.push({ node, phase: 1.4 + i * 1.9, period: 8 + i, amp: 0.014 + i * 0.006 });
  }
  add(6.9, 0.5, -5.2, 0.6, 1.0, 0.6);

  /* ------------------------ P03 hanging vines ------------------------ */

  /**
   * Eight planters on brass wires off the purlins, over the walkways
   * and never over a seat: page 07 gives them no collision, so they
   * hang where a head would otherwise pass and simply are not there.
   */
  const VINES: [number, number][] = [
    [-5.7, -1.0],
    [-5.7, 1.6],
    [-5.7, 4.1],
    [-2.3, -3.4],
    [0, 3.6],
    [3.2, -2.1],
    [3.3, 3.1],
    [6.6, -1.7],
  ];
  VINES.forEach(([vx, vz], i) => {
    const node = hangingVine(0, 0, 0, 0xa200 + i * 41);
    node.position.set(vx, 2.45 + (i % 3) * 0.12, vz);
    group.add(node);
    foliage.push({ node, phase: i * 0.8, period: 7 + (i % 5), amp: 0.02 + (i % 4) * 0.008 });
  });

  /* --------------------------- P04 flowers --------------------------- */

  const COSMOS: [number, number, number][] = [
    [7.55, 0, 4.1],
    [7.55, 0, 5.9],
    [4.3, 0, 5.75],
    [-4.8, 0, 5.6],
    [-4.2, 0, 4.5],
    [2.9, 0.45, -5.6],
  ];
  const DAISIES: [number, number, number][] = [
    [4.32, 0, 4.3],
    [-5.6, 0, 4.3],
    [-2.6, 0.45, -5.6],
    [7.2, 0, -3.75],
  ];
  COSMOS.forEach(([fx, fy, fz], i) => group.add(flowerPot(fx, fy, fz, 'cosmos', 0xb300 + i * 29)));
  DAISIES.forEach(([fx, fy, fz], i) => group.add(flowerPot(fx, fy, fz, 'daisy', 0xc400 + i * 31)));

  /* ------------------------- P05 succulents -------------------------- */

  // Four are on the counters and the shared table above; the last four
  // sit on the bed coping and the two low plant stands, which page 07
  // allows and a usable desk anchor does not.
  group.add(succulent(-7.7, 0.5, -2.75, 0xd501));
  group.add(succulent(7.7, 0.5, -2.75, 0xd502));
  group.add(succulent(-7.4, 0.555, 3.5, 0xd503));
  group.add(succulent(3.3, 0.485, 3.7, 0xd504));

  /* ------------------------ P06 plant labels ------------------------- */

  /**
   * Twenty-four cream stakes, one beside each planting. The species
   * icon is on the card; the inspect tooltip page 07 leaves optional is
   * gameplay and arrives with it.
   */
  {
    const labels: [number, number, number, number][] = [];
    for (const [fx, fy, fz] of FERNS) labels.push([fx + 0.26, fy, fz + 0.2, 0.2]);
    for (const [fx, fy, fz] of COSMOS) labels.push([fx + 0.17, fy, fz + 0.1, -0.3]);
    for (const [fx, fy, fz] of DAISIES) labels.push([fx + 0.17, fy, fz + 0.1, 0.35]);
    labels.push([-3.6, 0.45, -5.2, 0.1]);
    labels.push([2.2, 0.45, -5.2, -0.15]);
    for (const [lx, ly, lz, lry] of labels.slice(0, 24)) group.add(plantLabel(lx, ly, lz, lry));
  }

  /* ----------------------- the exterior boundary --------------------- */

  /**
   * Page 04's exterior, in three bands at three distances: garden beds
   * and the wet gravel path up close, blurred hedges behind them, and
   * a distant tree canopy behind that. Layering them is what gives the
   * glass something to be transparent *to*; a single backdrop reads as
   * a photograph taped to the window.
   *
   * They are unlit on purpose. They are outdoors, under their own
   * overcast sky, and running them through the room's warm task lamps
   * would tint the garden — which page 13 forbids in as many words.
   */
  {
    const band = (
      tex: THREE.Texture,
      dist: number,
      y: number,
      w: number,
      h: number,
      repeat: number,
      order: number,
      opaque: boolean
    ): void => {
      tex.repeat.set(repeat, 1);
      for (const [axis, side] of [
        ['z', -1],
        ['z', 1],
        ['x', -1],
        ['x', 1],
      ] as const) {
        const t = tex.clone();
        t.needsUpdate = true;
        t.repeat.set(repeat, 1);
        const mesh = sheet(w, h, t, 0xffffff, 1, opaque);
        mesh.renderOrder = order;
        if (axis === 'z') mesh.position.set(0, y, side * (IZ + dist));
        else {
          mesh.rotation.y = Math.PI / 2;
          mesh.position.set(side * (IX + dist), y, 0);
        }
        // Outside the south wall is in front of the south wall, from a
        // camera that has gone out there. Fade with it.
        mesh.userData['glazeSide'] =
          axis === 'z' ? (side > 0 ? 's' : 'n') : side > 0 ? 'e' : 'w';
        glaze.push(mesh);
        group.add(mesh);
      }
    };
    /**
     * The distances matter as much as the art. game.ts fogs from 34 to
     * 86 world units, and the first build put the tree canopy at 48 —
     * so the whole far band resolved to flat fog colour and the view
     * through the glass was a blank wall of nothing. All three bands
     * now sit inside the near fog plane, where they are still legibly
     * a garden, and the fog only softens their far ends.
     */
    /**
     * The cloud ceiling, above the ridge.
     *
     * The roof is the biggest window in the room and it looks at the
     * sky, so the sky has to be something. This drifts slowly, which
     * is also page 11's layering rule: weather lives outside the glass.
     */
    for (const mode of ['rain', 'clear'] as const) {
      const tex = overcastTexture(mode);
      tex.repeat.set(1, 1);
      // Opaque: overcastTexture fills its canvas, and this sheet's
      // origin is the room centre, so as a transparent mesh it was the
      // single most likely thing to be sorted over a fading wall.
      const cloud = sheet(74, 58, tex, 0xffffff, 1, true);
      cloud.rotation.x = Math.PI / 2;
      cloud.position.set(0, RIDGE + (mode === 'rain' ? 9.5 : 10.0), 0);
      group.add(cloud);
      (mode === 'rain' ? rainOnly : clearOnly).push(cloud);
      scrolling.push({ tex, sx: mode === 'rain' ? 0.004 : 0.0018, sy: 0.002 });
    }
    /**
     * Drawn far to near, with the order stated rather than left to the
     * sort. canopyTexture and hedgeTexture both clearRect first, so
     * they carry alpha and have to stay in the transparent queue --
     * they get a renderOrder low enough that they can never land on
     * top of the room. gardenTexture fills its canvas, so it is built
     * opaque and sorts itself by depth like any solid wall.
     */
    band(canopyTexture(), 13, 5.6, 64, 15, 2, -30, false);
    band(hedgeTexture(), 6.5, 2.3, 44, 7.4, 3, -20, false);
    // Transparent, not opaque. It has no alpha of its own, but a sheet
    // that cannot fade is a sheet that hides the room from anyone
    // standing outside it, and renderOrder -- not opacity -- is what
    // keeps it out of the sort race with a fading wall.
    band(gardenTexture(), 1.9, 0.9, 40, 2.9, 6, -25, false);

    // The rain in the air between the hedge and the glass, which is
    // where page 11 says weather belongs: outside, never indoors.
    {
      for (const [axis, side] of [
        ['z', -1],
        ['z', 1],
        ['x', -1],
        ['x', 1],
      ] as const) {
        const tex = downpourTexture();
        tex.repeat.set(9, 2.4);
        const mesh = sheet(38, 7.5, tex, 0xffffff, 0.55);
        // Outside the glass, so behind every in-room transparent layer.
        mesh.renderOrder = -10;
        if (axis === 'z') mesh.position.set(0, 2.6, side * (IZ + 1.1));
        else {
          mesh.rotation.y = Math.PI / 2;
          mesh.position.set(side * (IX + 1.1), 2.6, 0);
        }
        mesh.userData['glazeSide'] =
          axis === 'z' ? (side > 0 ? 's' : 'n') : side > 0 ? 'e' : 'w';
        glaze.push(mesh);
        group.add(mesh);
        rainOnly.push(mesh);
        scrolling.push({ tex, sx: 0.06, sy: 1.15 });
      }
    }
  }

  /* ------------------------- lights and air -------------------------- */

  /**
   * Page 13's lighting values, as the few localised sources it allows:
   * the four cream task lamps at 0.40 (built with the desks above), two
   * pendants over the shared table, and the fountain's cool reflection
   * at 0.15. The diffuse sky at 0.65 is not a light in here at all —
   * it is the hemisphere in this room's preset, because under an
   * overcast sky through a glass roof there is no sun, only a bright
   * ceiling. "No hard beams during rain" is that same decision.
   */
  {
    for (const pz of [-0.45, 1.45]) {
      const cord = b(0.02, 1.05, 0.02, P.metal, 5.2, 2.52, pz);
      group.add(cord);
      const shade2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: tint(P.warm), side: THREE.DoubleSide })
      );
      shade2.position.set(5.2, 1.94, pz);
      shade2.rotation.x = Math.PI;
      group.add(shade2);
      lampShades.push(shade2);
      group.add(b(0.26, 0.03, 0.26, P.metal, 5.2, 2.05, pz));
      if (lamp > 0) {
        const light = new THREE.PointLight(tint(P.warm), 0.4 * 2.1 * lamp, 4.6, 1.5);
        light.position.set(5.2, 1.8, pz);
        group.add(light);
        lights.push(light);
      }
    }
    // The fountain's cool reflection, page 13's 0.15, bounced back up
    // off the water onto the plants around it.
    const cool = new THREE.PointLight(tint(P.cool), 0.15 * 2.4, 5.0, 1.4);
    cool.position.set(0, 0.85, 0);
    group.add(cool);
    lights.push(cool);
  }

  // Spores and seed-fluff in the air, not dust: this is a glasshouse.
  const motes = makeDust(52, { x: 15, y: 2.4, z: 11 }, P.paper, 0.055, 0.2);
  group.add(motes);

  /**
   * P12 Insects: two butterflies, clear preset only, and page 13's
   * "soft diagonal light from upper right with 0.25 opacity" — the one
   * piece of lighting the spec gives clear mode that rain does not get.
   */
  const flyers: { node: THREE.Group; phase: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const node = butterfly();
    group.add(node);
    clearOnly.push(node);
    flyers.push({ node, phase: i * 3.1 });
  }
  {
    // Four shafts coming down off the upper right, as thin unlit
    // wedges. Kept to 0.25 because page 02 rules out overexposed white
    // lighting and a sunbeam is the easiest way to break that rule.
    for (let i = 0; i < 5; i++) {
      // Thin, low-contrast and stopping at the floor. Tall wide wedges
      // across the whole roof read as a pale overlay rather than as
      // light, and page 02 forbids overexposed white lighting.
      const shaft = sheet(0.5, 4.6, null, P.warm, 0.085);
      shaft.position.set(4.6 - i * 2.3, 1.75, -2.4 + i * 1.35);
      shaft.rotation.set(-0.5, 0.62, 0.22);
      group.add(shaft);
      clearOnly.push(shaft);
      const core = sheet(0.14, 4.6, null, P.warm, 0.075);
      core.position.set(4.6 - i * 2.3, 1.75, -2.38 + i * 1.35);
      core.rotation.set(-0.5, 0.62, 0.22);
      group.add(core);
      clearOnly.push(core);
    }
  }

  /**
   * The switch itself.
   *
   * Everything weather-dependent is in one of two lists, so the two
   * atmospheres cannot drift apart — which is the whole of page 13's
   * "never combine clear blue sky with heavy roof rain", enforced by
   * construction rather than by remembering. The vents are the one
   * thing that moves rather than appears: page 11 swings them 0-20
   * degrees over two seconds, so they are given a target here and
   * eased towards it in the frame loop.
   */
  const applyWeather = (mode: Weather): void => {
    weather = mode;
    const wet = mode === 'rain';
    for (const o of rainOnly) o.visible = wet;
    for (const o of clearOnly) o.visible = !wet;
    for (const v of vents) v.open = wet ? 0 : (20 * Math.PI) / 180;
    // Page 13 gives the task lamps 0.40 under a rain sky. On a clear
    // morning there is daylight to read by and they come back to a
    // little over half that, rather than switching off: a conservatory
    // with its lamps out at ten in the morning reads as closed.
    for (const l of lights) {
      const base = l.userData['baseIntensity'] as number;
      l.intensity = base * (wet ? 1 : 0.55);
    }
  };

  /* --------------------- into the game's units ----------------------- */

  /**
   * Everything above is drawn in the spec's metres. The conservatory is
   * set down in the game larger than that — see GREENHOUSE_SCALE for
   * why — and the seats in shared/rooms.ts are already written in the
   * scaled units, so this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(GREENHOUSE_SCALE);
  root.add(group);

  // Colliders are plain world-space boxes that never pass through a
  // transform, so they are scaled by hand.
  for (const c of colliders) {
    c.min.multiplyScalar(GREENHOUSE_SCALE);
    c.max.multiplyScalar(GREENHOUSE_SCALE);
  }
  // And a point light's reach is a distance in metres rather than a
  // transform: scaling moved the lamps apart but left each one lighting
  // the same small sphere. The intensity rises with the radius because
  // that is the same falloff curve read further out.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= GREENHOUSE_SCALE;
    pl.intensity *= Math.pow(GREENHOUSE_SCALE, pl.decay);
    // Remembered here, after scaling, so the weather switch scales the
    // lamps from the value the preset actually asked for.
    pl.userData['baseIntensity'] = pl.intensity;
  }

  root.userData['setWeather'] = (mode: Weather): void => {
    applyWeather(mode);
    root.userData['weather'] = mode;
  };
  root.userData['weather'] = weather;
  applyWeather(weather);

  /* ------------------------------ seats ------------------------------ */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /* ---------------------------- the loop ----------------------------- */

  /**
   * Page 11's continuous motion contract: rain, fountain and leaves run
   * from scene entry until the player leaves, on delta time, with every
   * offset wrapped so a thirty-minute session cannot walk them off into
   * numbers too coarse to hold a fraction — which is exactly what
   * page 16's loop-endurance check is there to catch.
   */
  const NOZZLE_Y = FOUNT_H + 0.38;
  const tick = (t: number, dt: number): void => {
    for (const s of scrolling) {
      if (s.sx) s.tex.offset.x = (s.tex.offset.x + dt * s.sx) % 1;
      if (s.sy) s.tex.offset.y = (s.tex.offset.y + dt * s.sy) % 1;
    }
    if (waterTex) {
      waterTex.offset.x = (waterTex.offset.x + dt * 0.013) % 1;
      waterTex.offset.y = (waterTex.offset.y + dt * 0.009) % 1;
    }

    // A03: droplets on a curved fall from the spout, and a ring ripple
    // crossing the basin every 1.5 s.
    for (const d of droplets) {
      d.t += dt * d.speed;
      if (d.t >= 1) d.t -= 1;
      const p = d.t;
      const r = 0.52 * p;
      d.mesh.visible = true;
      d.mesh.position.set(
        Math.cos(d.a) * r,
        NOZZLE_Y + 0.25 * p - 0.73 * p * p,
        Math.sin(d.a) * r
      );
    }
    ripples.forEach((ring, i) => {
      const p = ((t / 1.5 + i / ripples.length) % 1 + 1) % 1;
      const s = 0.12 + p * 0.78;
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - p) * (1 - p);
    });

    // A04: 1-3 degrees of sway on an indoor draft, 6-11 s loops, every
    // clump on its own phase.
    for (const f of foliage) {
      const a = Math.sin((t / f.period) * Math.PI * 2 + f.phase) * f.amp;
      f.node.rotation.z = a;
      f.node.rotation.x = a * 0.5;
    }

    // A05: the vents easing to their target over about two seconds.
    for (const v of vents) {
      const now = v.axis === 'x' ? -v.side * v.node.rotation.x : v.side * v.node.rotation.z;
      const next = now + (v.open - now) * Math.min(1, dt * 1.6);
      if (v.axis === 'x') v.node.rotation.x = -v.side * next;
      else v.node.rotation.z = v.side * next;
    }

    // A06: the two butterflies, on curved paths, in clear mode only.
    if (weather === 'clear')
    for (const [i, fly] of flyers.entries()) {
      const p = t * 0.17 + fly.phase;
      fly.node.position.set(
        Math.sin(p) * 3.4 + (i ? 4.4 : -4.2),
        1.25 + Math.sin(p * 1.7) * 0.32,
        Math.cos(p * 0.8) * 2.4 + 3.4
      );
      fly.node.rotation.y = -p;
      // 8 fps wing motion, as page 12 asks: a flap, not a blur.
      const flap = Math.sin(Math.floor(t * 8) * 1.9) * 0.5;
      fly.node.children[1]!.rotation.z = 0.35 + flap;
      fly.node.children[3]!.rotation.z = -0.35 - flap;
    }
  };

  return { group: root, colliders, seats, lampShades, lights, dust: motes, shell, glaze, tick };
}
