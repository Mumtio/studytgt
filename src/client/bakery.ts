import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { BAKERY_PALETTE as P, LAYOUTS } from '../shared/rooms';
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
  type Piece,
  type RoomBuild,
} from './voxel';

/* ------------------------------------------------------------------ *
 * Buttercup Bakery.
 *
 * The third room, and the second indoor one. Built from its environment
 * spec: a 24 x 18 tile plan, nine lettered zones, eighteen seats and a
 * palette of twelve colours.
 *
 * Drawn the park's way rather than the library's — flat bands of colour
 * inside a thin dark line — because that is the look the whole game has
 * moved to. The plan is the spec's; the heights are this game's, since
 * the avatars and their sitting pose were built against the library's
 * furniture.
 *
 * It is one long sightline from the door: you come in at the south wall
 * and the counter, the ovens and the window bar are all in front of
 * you, with the quiet seating down either side. Everything the spec
 * calls circulation is two tiles or wider, the aisle across the middle
 * of the room is never built on, and the kitchen is sealed off the
 * public floor by the pass counter and the screen rather than by a
 * sign asking you not to go in.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.bakery;

/**
 * The tile plan's walls: 24 x 18 tiles at 1.15, which is the room this was
 * first built as. Only the kitchen is still drawn against them.
 */
const PX = 13.8;
const PZ = 10.35;

/**
 * Inner faces of the four walls, and the ceiling.
 *
 * The plan's room was 27.6 x 20.7 with a 4.6 ceiling, which is a hall: you
 * could not hear yourself across it and two people at the same table were
 * two metres apart. The furniture is unchanged — this is the same room with
 * the air taken out from between its zones.
 */
const IX = 10.0;
const IZ = 7.7;
const CEIL = 3.8;

/** The service line: where the counter sits, and where the staff screen is. */
const COUNTER_Z = -1.9;
const SCREEN_X = 4.5;

/* ----------------------------- textures ----------------------------- */

/**
 * The floor: cream grout with squares of vanilla and blush laid in it.
 *
 * Two tiles per repeat, and the repeat is set so one drawn tile is one
 * tile of the plan. A checker is the one pattern that tells you how far
 * away something is in a room whose floor has no other landmarks.
 */
function floorTexture(): THREE.Texture {
  const grout = hex(P.grout);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, s, s);
    const half = s / 2;
    const fill = [hex(P.vanilla), hex(P.blush)];
    for (let gx = 0; gx < 2; gx++) {
      for (let gy = 0; gy < 2; gy++) {
        const tone = fill[(gx + gy) % 2]!;
        ctx.fillStyle = tone;
        ctx.fillRect(gx * half + 3, gy * half + 3, half - 6, half - 6);
        // A few flecks per tile, so a wide floor is not four flat squares.
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = shade(tone, Math.random() > 0.5 ? 0.04 : -0.05);
          ctx.fillRect(
            gx * half + 5 + Math.random() * (half - 12),
            gy * half + 5 + Math.random() * (half - 12),
            2,
            2
          );
        }
      }
    }
  });
}

/** Painted plaster: vanilla, with the faintest brush grain in it. */
function plasterTexture(): THREE.Texture {
  const base = hex(P.vanilla);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.03 : -0.04);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1);
    }
  });
}

/** Mint brick tiles, for the splashback behind the ovens. */
function splashTexture(): THREE.Texture {
  const base = hex(P.mint);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = shade(base, -0.12);
    ctx.fillRect(0, 0, s, s);
    const rows = 4;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? h : 0;
      for (let c = -1; c < 2; c++) {
        ctx.fillStyle = shade(base, (Math.random() - 0.5) * 0.06);
        ctx.fillRect(c * (h * 2) + off + 1, r * h + 1, h * 2 - 2, h - 2);
      }
    }
  });
}

/**
 * What is out of the window.
 *
 * Nothing you can walk to, so it is a painted backdrop: the theme's own
 * sky, a street of roofs across the bottom, a tree, and whatever the
 * weather is doing. Drawn unlit, which is what makes a window read as
 * the brightest thing in an indoor room.
 */
function viewTexture(theme: Theme): THREE.Texture {
  const high = theme.sky[0] ?? P.glass;
  const mid = theme.sky[1] ?? high;
  const low = theme.sky[2] ?? mid;
  return canvasTex(128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, hex(high));
    g.addColorStop(0.55, hex(mid));
    g.addColorStop(1, hex(low));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    if (theme.outside === 'night') {
      ctx.fillStyle = '#fff6d8';
      for (let i = 0; i < 40; i++) {
        ctx.fillRect(Math.random() * s, Math.random() * s * 0.6, 1, 1);
      }
      ctx.fillStyle = '#ffeec4';
      ctx.fillRect(s * 0.72, s * 0.14, 9, 9);
    }

    // A street's worth of roofs, in two depths so there is a distance.
    const far = shade(hex(P.cocoa), 0.3);
    const near = hex(P.cocoa);
    for (let i = 0; i < 7; i++) {
      const w = 14 + Math.random() * 16;
      const x = i * 19 - 6;
      const top = s * 0.58 + Math.random() * 14;
      ctx.fillStyle = far;
      ctx.fillRect(x, top, w, s - top);
      ctx.fillStyle = shade(far, -0.06);
      ctx.fillRect(x, top, w, 3);
    }
    for (let i = 0; i < 5; i++) {
      const w = 20 + Math.random() * 18;
      const x = i * 27 - 10;
      const top = s * 0.74 + Math.random() * 10;
      ctx.fillStyle = near;
      ctx.fillRect(x, top, w, s - top);
      // Lit windows in the near roofs after dark, dark panes by day.
      ctx.fillStyle = theme.outside === 'night' ? '#ffdf9c' : shade(near, -0.12);
      for (let k = 0; k < 2; k++) {
        ctx.fillRect(x + 5 + k * 11, top + 7, 5, 6);
      }
    }
    // One thing growing, in every view.
    ctx.fillStyle = hex(P.sage);
    ctx.fillRect(s * 0.1, s * 0.46, 26, 26);
    ctx.fillRect(s * 0.14, s * 0.4, 16, 12);

    if (theme.outside === 'rain') {
      // Only the wet haze goes in the backdrop. The rain itself is two
      // scrolling layers in front of it, which is the next function.
      ctx.fillStyle = 'rgba(214,226,232,0.22)';
      ctx.fillRect(0, 0, s, s);
    }
    if (theme.outside === 'snow') {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 70; i++) {
        ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
      }
    }
  });
}

/**
 * Rain, as two tiling sheets of streaks.
 *
 * Drawn on transparent canvases and scrolled downwards: the far sheet runs
 * fast behind the glass and the near one crawls down the front of it, and
 * the difference between the two is what the eye reads as "on the window"
 * rather than "in front of the window". The streaks are wrapped vertically
 * — a streak cut off at the bottom of the canvas is continued at the top —
 * so scrolling the texture never shows a seam.
 */
function rainTexture(near: boolean): THREE.Texture {
  const s = 128;
  const n = near ? 22 : 70;
  return canvasTex(s, (ctx) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const len = near ? 10 + Math.random() * 26 : 6 + Math.random() * 12;
      const w = near ? (Math.random() > 0.6 ? 2 : 1) : 1;
      ctx.fillStyle = near
        ? `rgba(236,246,252,${0.3 + Math.random() * 0.45})`
        : `rgba(226,240,248,${0.25 + Math.random() * 0.4})`;
      ctx.fillRect(x, y, w, len);
      if (y + len > s) ctx.fillRect(x, y - s, w, len);
      // The near sheet is drops as well as runs: a bead at the head of some
      // of them, which is what a window actually looks like.
      if (near && Math.random() > 0.55) {
        ctx.fillRect(x - 1, y + len - 2, w + 2, 3);
      }
    }
  });
}

/* ------------------------------- room ------------------------------- */

export function buildBakery(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Floor, ceiling, glass and backdrops: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /** Walls and ceiling: the camera hides whichever of these is in its way. */
  const shell: THREE.Object3D[] = [];

  const night = theme.light.time === 'night';
  const lamp = theme.light.lantern;
  const rainy = theme.outside === 'rain';
  /** The spec's ink, used thin: a line to separate shapes, not to draw them. */
  const ink = night ? P.inkNight : P.ink;
  const INK_W = 0.015;

  /**
   * A light's colour, made usable.
   *
   * A point light's colour multiplies its intensity, so a dark colour is not
   * a dark lamp — it is a dim one, and a palette picked by looking at
   * surfaces can easily hand a light something near black. This keeps the
   * hue and the saturation the palette asked for and lifts the brightness to
   * where a lamp can still light a room. Surfaces are left exactly as
   * picked; this is only for the four colours that are light itself.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.68, hsl.l));
  };

  /** The scrolling rain sheets, advanced by `tick` once a frame. */
  const rainSheets: { tex: THREE.Texture; speed: number; drift: number }[] = [];

  /**
   * Where pieces go, and how far they move on the way.
   *
   * Everything in this room is drawn where it finally stands, with one
   * exception. The kitchen is staff-only, nothing in it is sat at, and its
   * own aisles were already a working metre wide, so it was not re-spaced
   * piece by piece: it is still drawn against the tile plan's north-west
   * corner and carried bodily into the new one. While it is being drawn,
   * `into` is its group and `off` is how far that group carries it — the
   * colliders are world-space boxes, so they are offset by hand.
   */
  let into: THREE.Group = group;
  let off = { x: 0, z: 0 };

  const add = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ): void => colliderAt(colliders, cx + off.x, cy, cz + off.z, w, h, d);

  /**
   * Lamps. Emissive geometry is what you see; only a few are real lights.
   *
   * A forward renderer compiles the light count into every shader, so the
   * fifteen lamps in here as fifteen point lights would cost more than the
   * rest of the frame on a phone. `hero` marks the ones that actually light
   * the room — about one per zone — under the same cap of ten the park uses.
   */
  let realLights = 0;
  const MAX_LIGHTS = 10;

  const pendant = (
    x: number,
    z: number,
    opts: {
      drop?: number;
      shade?: number;
      radius?: number;
      hero?: boolean;
      intensity?: number;
    } = {}
  ): void => {
    const drop = opts.drop ?? 1.5;
    const y = CEIL - drop;
    const r = opts.radius ?? 0.4;
    into.add(b(0.05, drop, 0.05, P.cocoa, x, CEIL - drop / 2, z));
    into.add(b(0.16, 0.08, 0.16, P.cocoa, x, y + 0.12, z));

    const shadeMesh = new THREE.Mesh(
      new THREE.ConeGeometry(r, r * 0.9, 9, 1, true),
      matte({ color: opts.shade ?? P.rose, side: THREE.DoubleSide, transparent: true })
    );
    shadeMesh.position.set(x, y - r * 0.2, z);
    shadeMesh.rotation.x = Math.PI;
    into.add(shadeMesh);
    lampShades.push(shadeMesh);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.34, 9, 7),
      new THREE.MeshBasicMaterial({
        color: P.bulb,
        toneMapped: false,
        transparent: true,
        opacity: 0.35 + lamp * 0.65,
      })
    );
    bulb.position.set(x, y - r * 0.5, z);
    into.add(bulb);
    flat.push(bulb);

    if (opts.hero && realLights < MAX_LIGHTS) {
      realLights += 1;
      const pl = new THREE.PointLight(
        tint(night ? P.lampNight : P.lampDay),
        (opts.intensity ?? 26) * (0.45 + lamp),
        14,
        1.7
      );
      pl.position.set(x, y - 0.5, z);
      into.add(pl);
      lights.push(pl);
    }
  };

  /* ------------------------------ shell ------------------------------ */

  const floorTex = floorTexture();
  floorTex.repeat.set(9, 7);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(IX * 2, IZ * 2),
    surface({ map: floorTex, roughness: 0.78 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  into.add(floor);
  flat.push(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(IX * 2, IZ * 2),
    surface({ color: shade(hex(P.vanilla), 0.02), roughness: 0.9 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEIL;
  into.add(ceiling);
  flat.push(ceiling);
  shell.push(ceiling);

  // Beams across the width, which is what gives a flat ceiling a direction.
  for (let i = 0; i < 6; i++) {
    const beam = b(IX * 2, 0.26, 0.3, P.cocoa, 0, CEIL - 0.14, -IZ + 1.8 + i * ((IZ * 2 - 3.6) / 5));
    into.add(beam);
    shell.push(beam);
  }

  const plaster = plasterTexture();
  plaster.repeat.set(4.5, 1.1);
  const wallMat = surface({ map: plaster, color: P.vanilla, roughness: 0.92 });

  /** One wall: plaster, a sage wainscot, a butter rail, a dark skirting. */
  const wall = (x: number, z: number, w: number, d: number): void => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, CEIL + 0.6, d), wallMat);
    body.position.set(x, (CEIL + 0.6) / 2 - 0.3, z);
    body.receiveShadow = true;
    into.add(body);
    shell.push(body);

    // The panelling goes on the face that looks into the room, which is the
    // one nearer the middle.
    const along = w > d;
    const iw = along ? w - 0.6 : 0.12;
    const id = along ? 0.12 : d - 0.6;
    const ox = along ? x : x + (x > 0 ? -1 : 1) * (w / 2 + 0.06);
    const oz = along ? z + (z > 0 ? -1 : 1) * (d / 2 + 0.06) : z;
    for (const trim of [
      b(iw, 1.0, id, P.sage, ox, 0.5, oz),
      b(iw + 0.06, 0.09, id + 0.06, P.butter, ox, 1.03, oz),
      b(iw + 0.04, 0.16, id + 0.04, P.cocoa, ox, 0.08, oz),
    ]) {
      into.add(trim);
      shell.push(trim);
    }
  };

  wall(0, -IZ - 0.25, IX * 2 + 1.0, 0.5);
  wall(0, IZ + 0.25, IX * 2 + 1.0, 0.5);
  wall(-IX - 0.25, 0, 0.5, IZ * 2 + 1.0);
  wall(IX + 0.25, 0, 0.5, IZ * 2 + 1.0);
  add(0, 2, -IZ - 0.25, IX * 2 + 1.0, 4, 0.5);
  add(0, 2, IZ + 0.25, IX * 2 + 1.0, 4, 0.5);
  add(-IX - 0.25, 2, 0, 0.5, 4, IZ * 2 + 1.0);
  add(IX + 0.25, 2, 0, 0.5, 4, IZ * 2 + 1.0);

  /* ----------------------------- windows ---------------------------- */

  const viewMat = new THREE.MeshBasicMaterial({ map: viewTexture(theme), toneMapped: false });
  const glassMat = new THREE.MeshBasicMaterial({
    color: P.glass,
    transparent: true,
    opacity: night ? 0.3 : 0.16,
    depthWrite: false,
  });
  const frameTone = shade(hex(P.vanilla), 0.06);

  /**
   * Hangs the two rain sheets over a pane of glass this size.
   *
   * Each pane gets its own pair of textures rather than sharing one, so the
   * streaks stay the same width on a wide window and a narrow door: the
   * repeat is set from the pane, not from the texture.
   */
  const rainOn = (g: THREE.Group, w: number, h: number, facing: number): void => {
    if (!rainy) return;
    for (const near of [false, true]) {
      const tex = rainTexture(near);
      tex.repeat.set(Math.max(1, w / (near ? 1.5 : 1.1)), Math.max(1, h / (near ? 1.5 : 1.1)));
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: near ? 0.5 : 0.7,
          depthWrite: false,
          toneMapped: false,
        })
      );
      // Behind the glass for the far sheet, in front of it for the near one.
      sheet.position.z = facing * (near ? 0.08 : 0.03);
      if (facing < 0) sheet.rotation.y = Math.PI;
      g.add(sheet);
      flat.push(sheet);
      rainSheets.push({
        tex,
        speed: near ? 0.55 : 2.4,
        drift: near ? 0.004 : 0.02,
      });
    }
  };

  /**
   * A window, as a hole that is really a picture.
   *
   * The walls are solid boxes, so the glass is laid on the inside face with
   * the backdrop just behind it and a frame around it. From anywhere in the
   * room that reads as a window, and you cannot get your eye close enough
   * to the wall for it not to.
   */
  const windowAt = (
    side: 'n' | 's' | 'e' | 'w',
    along: number,
    y: number,
    w: number,
    h: number
  ): void => {
    const g = new THREE.Group();
    g.position.set(
      side === 'e' ? IX - 0.02 : side === 'w' ? -IX + 0.02 : along,
      y,
      side === 'n' ? -IZ + 0.02 : side === 's' ? IZ - 0.02 : along
    );
    g.rotation.y =
      side === 'n' ? 0 : side === 's' ? Math.PI : side === 'e' ? -Math.PI / 2 : Math.PI / 2;

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), viewMat);
    pane.position.z = 0.01;
    g.add(pane);
    flat.push(pane);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    glass.position.z = 0.06;
    g.add(glass);
    flat.push(glass);

    // Frame, muntins and a sill. A cream frame, not white: white against
    // vanilla plaster disappears, and the spec wants the windows to read.
    g.add(b(w + 0.3, 0.14, 0.12, frameTone, 0, h / 2 + 0.07, 0.06));
    g.add(b(w + 0.3, 0.14, 0.12, frameTone, 0, -h / 2 - 0.07, 0.06));
    g.add(b(0.14, h + 0.28, 0.12, frameTone, -w / 2 - 0.07, 0, 0.06));
    g.add(b(0.14, h + 0.28, 0.12, frameTone, w / 2 + 0.07, 0, 0.06));
    g.add(b(0.07, h, 0.07, frameTone, 0, 0, 0.07));
    g.add(b(w, 0.07, 0.07, frameTone, 0, 0, 0.07));
    rainOn(g, w, h, 1);
    g.add(b(w + 0.5, 0.12, 0.3, P.butter, 0, -h / 2 - 0.19, 0.12));
    // A pot on the sill of the bigger windows.
    if (w > 2.2) {
      g.add(b(0.3, 0.26, 0.24, P.rose, -w / 2 + 0.45, -h / 2 + 0.06, 0.14));
      g.add(b(0.34, 0.2, 0.2, P.sage, -w / 2 + 0.45, -h / 2 + 0.28, 0.14));
    }
    into.add(g);
  };

  // North: three tall windows over the window bar, which is why the spec
  // calls zone D the best seat in the room.
  windowAt('n', 5.4, 2.45, 1.5, 1.8);
  windowAt('n', 7.2, 2.45, 1.5, 1.8);
  windowAt('n', 9.0, 2.45, 1.5, 1.8);
  // West over the two-tops, east over the nook, and one beside the door.
  windowAt('w', 1.7, 2.4, 2.2, 1.8);
  windowAt('e', -5.6, 2.4, 2.0, 1.7);
  windowAt('e', 1.2, 2.4, 2.0, 1.7);
  windowAt('s', 5.6, 2.4, 2.2, 1.7);

  /* ---------------------------- the door ---------------------------- */

  // In the south wall, on the entry tile, shut: this is the room you are
  // already in. The bell is above it and the mat is inside.
  {
    const dx = -0.575;
    const g = new THREE.Group();
    g.position.set(dx, 0, IZ - 0.04);
    g.add(b(1.9, 0.16, 0.16, P.crust, 0, 2.5, 0));
    g.add(b(0.18, 2.5, 0.16, P.crust, -0.86, 1.25, 0));
    g.add(b(0.18, 2.5, 0.16, P.crust, 0.86, 1.25, 0));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), viewMat);
    pane.position.set(0, 1.45, -0.04);
    pane.rotation.y = Math.PI;
    g.add(pane);
    flat.push(pane);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.9), glassMat);
    glass.position.set(0, 1.45, -0.09);
    glass.rotation.y = Math.PI;
    g.add(glass);
    flat.push(glass);
    // The door's pane is 1.45 up inside its own group, so the sheets are
    // parented to a holder at that height rather than to the group.
    const wet = new THREE.Group();
    wet.position.y = 1.45;
    g.add(wet);
    rainOn(wet, 1.4, 1.9, -1);
    g.add(b(1.5, 0.1, 0.1, P.crust, 0, 2.38, -0.1));
    g.add(b(1.5, 0.1, 0.1, P.crust, 0, 1.48, -0.1));
    g.add(b(1.5, 0.5, 0.12, P.crust, 0, 0.3, -0.1));
    g.add(b(0.1, 0.3, 0.1, P.butter, 0.6, 1.0, -0.14));
    g.add(b(0.14, 0.16, 0.14, P.butter, -0.5, 2.3, -0.16));
    g.add(b(0.5, 0.26, 0.04, P.blush, 0.2, 2.18, -0.16));
    into.add(g);

    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.0),
      matte({
        color: P.rose,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(dx, 0.02, IZ - 0.9);
    into.add(mat);
    flat.push(mat);
  }

  /* -------------------------- the fittings --------------------------- */

  /** A bentwood chair: the spec's seating for zones E, F and G. */
  const chair = (x: number, z: number, ry: number, cushion: number = P.blush): void => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.add(b(0.7, 0.1, 0.7, P.oak, 0, 0.6, 0));
    g.add(b(0.64, 0.06, 0.64, cushion, 0, 0.67, 0));
    g.add(b(0.08, 0.82, 0.08, P.oak, -0.3, 1.0, -0.31));
    g.add(b(0.08, 0.82, 0.08, P.oak, 0.3, 1.0, -0.31));
    g.add(b(0.68, 0.1, 0.09, P.oak, 0, 1.36, -0.31));
    g.add(b(0.6, 0.08, 0.08, P.cocoa, 0, 1.08, -0.3));
    for (const [lx, lz] of [
      [-0.29, -0.29],
      [0.29, -0.29],
      [-0.29, 0.29],
      [0.29, 0.29],
    ] as const) {
      g.add(b(0.09, 0.6, 0.09, P.cocoa, lx, 0.3, lz));
    }
    into.add(g);
    add(x, 0.4, z, 0.8, 0.9, 0.8);
  };

  /** A bar stool for the window counter: round seat, three legs, a ring. */
  const stool = (x: number, z: number): void => {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10), m(P.oak));
    seat.position.set(x, 0.62, z);
    into.add(seat);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10), m(P.rose));
    pad.position.set(x, 0.69, z);
    into.add(pad);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      into.add(
        b(0.08, 0.62, 0.08, P.cocoa, x + Math.cos(a) * 0.24, 0.31, z + Math.sin(a) * 0.24)
      );
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 5, 10), m(P.cocoa));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.24, z);
    into.add(ring);
    add(x, 0.4, z, 0.76, 0.8, 0.76);
  };

  /** A potted plant. The spec puts one in every zone, so there is one. */
  const plant = (x: number, z: number, scale = 1): void => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.44, 8), m(P.crust));
    pot.position.y = 0.22;
    g.add(pot);
    g.add(b(0.74, 0.1, 0.74, P.rose, 0, 0.45, 0));
    const greens = [P.sage, P.leaf2, P.leaf3];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + i * 0.7;
      const r = 0.14 + (i % 3) * 0.1;
      const leaf = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.2 + (i % 4) * 0.045, 0),
        m(greens[i % greens.length]!)
      );
      leaf.position.set(Math.cos(a) * r, 0.6 + (i % 4) * 0.16, Math.sin(a) * r);
      leaf.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      g.add(leaf);
    }
    into.add(g);
    add(x, 0.4, z, 0.8 * scale, 1.1 * scale, 0.8 * scale);
  };

  /** Loaves, buns and cakes: the small round things the shop is full of. */
  const bakes = (
    into: Piece[],
    x: number,
    y: number,
    z: number,
    n: number,
    span: number
  ): void => {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      into.push({
        w: 0.26 + (i % 3) * 0.05,
        h: 0.16,
        d: 0.2 + (i % 2) * 0.05,
        x: x + t * span,
        y,
        z,
        ry: i * 0.6,
      });
    }
  };

  /* --------------------- zone A: kitchen and prep -------------------- */

  {
    // Drawn against the plan, placed against the room: the whole kitchen
    // slides east and south by exactly what the two walls behind it moved,
    // so the oven stays flush with the north wall and the tray rack with
    // the west one.
    const kitchen = new THREE.Group();
    kitchen.position.set(PX - IX, 0, PZ - IZ);
    group.add(kitchen);
    into = kitchen;
    off = { x: PX - IX, z: PZ - IZ };

    const splash = splashTexture();
    splash.repeat.set(8, 1.2);
    const tiles = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.5),
      surface({ map: splash, roughness: 0.6 })
    );
    tiles.position.set(-10.2, 1.85, -PZ + 0.03);
    into.add(tiles);
    flat.push(tiles);

    // The oven: a brick arch, a steel door, and a fire you can see in it.
    into.add(b(3.0, 2.3, 1.7, P.crust, -12.2, 1.15, -9.4));
    into.add(b(3.2, 0.24, 1.9, P.cocoa, -12.2, 2.4, -9.4));
    into.add(b(1.9, 1.2, 0.3, P.cocoa, -12.2, 1.0, -8.46));
    into.add(b(1.5, 0.9, 0.16, P.steelDark, -12.2, 1.0, -8.38));
    const fire = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.7),
      new THREE.MeshBasicMaterial({
        color: P.ember,
        toneMapped: false,
        transparent: true,
        opacity: night ? 0.35 : 0.9,
      })
    );
    fire.position.set(-12.2, 1.0, -8.29);
    into.add(fire);
    flat.push(fire);
    into.add(b(0.7, 1.3, 0.7, P.cocoa, -12.2, 3.15, -9.4));
    add(-12.2, 1.2, -9.4, 3.2, 2.4, 1.8);
    if (realLights < MAX_LIGHTS) {
      realLights += 1;
      const glow = new THREE.PointLight(tint(P.ovenGlow), night ? 6 : 16, 7, 2);
      glow.position.set(-12.2, 1.1, -8.1);
      into.add(glow);
      lights.push(glow);
    }

    // The range, with a pot on it and a rail of pans over it.
    into.add(b(2.0, 0.95, 1.1, P.steel, -9.3, 0.48, -9.7));
    into.add(b(2.1, 0.12, 1.2, P.steelLight, -9.3, 1.0, -9.7));
    for (let i = 0; i < 4; i++) {
      into.add(
        b(
          0.34,
          0.05,
          0.34,
          P.cocoa,
          -9.85 + (i % 2) * 1.1,
          1.08,
          -10.0 + Math.floor(i / 2) * 0.6
        )
      );
    }
    into.add(b(0.6, 0.38, 0.6, P.rose, -9.85, 1.28, -10.0));
    into.add(b(0.66, 0.06, 0.66, shade(hex(P.rose), -0.12), -9.85, 1.5, -10.0));
    add(-9.3, 0.6, -9.7, 2.2, 1.2, 1.2);
    into.add(b(2.4, 0.07, 0.07, P.cocoa, -9.3, 2.5, -9.5));
    for (let i = 0; i < 4; i++) {
      into.add(b(0.4, 0.4, 0.09, P.steel, -10.2 + i * 0.62, 2.26, -9.5));
    }

    // The prep table: a steel top, dough on it, a rolling pin, a bowl.
    into.add(b(3.4, 0.12, 1.2, P.steelLight, -10.0, 0.98, -6.4));
    into.add(b(3.2, 0.7, 1.0, shade(hex(P.vanilla), -0.08), -10.0, 0.6, -6.4));
    for (const lx of [-11.5, -8.5]) {
      into.add(b(0.12, 0.92, 0.12, P.steel, lx, 0.46, -6.0));
      into.add(b(0.12, 0.92, 0.12, P.steel, lx, 0.46, -6.8));
    }
    add(-10.0, 0.6, -6.4, 3.5, 1.1, 1.3);
    const dough: Piece[] = [];
    bakes(dough, -10.6, 1.12, -6.5, 5, 1.6);
    scatter(into, P.vanilla, dough, { ink, inkWidth: 0.012 });
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), m(P.oak));
    pin.rotation.z = Math.PI / 2;
    pin.position.set(-8.9, 1.09, -6.2);
    into.add(pin);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.26, 10), m(P.mint));
    bowl.position.set(-8.8, 1.17, -6.7);
    into.add(bowl);
    // Flour on the table and on the floor: this is the messy end.
    const flour: Piece[] = [];
    for (let i = 0; i < 46; i++) {
      flour.push({
        w: 0.06 + Math.random() * 0.1,
        h: 0.012,
        d: 0.06 + Math.random() * 0.1,
        x: -12.4 + Math.random() * 4.6,
        y: Math.random() > 0.5 ? 1.05 : 0.02,
        z: -7.6 + Math.random() * 1.8,
      });
    }
    scatter(into, P.flour, flour);

    // The rack of trays, the sacks, the fridge and the sink.
    into.add(b(1.1, 2.2, 0.9, P.cocoa, -13.2, 1.1, -5.6));
    for (let i = 0; i < 4; i++) {
      into.add(b(1.0, 0.07, 0.8, P.steelLight, -13.2, 0.6 + i * 0.5, -5.6));
      const tray: Piece[] = [];
      bakes(tray, -13.2, 0.72 + i * 0.5, -5.6, 3, 0.6);
      scatter(into, i % 2 ? P.crust : P.butter, tray, { ink, inkWidth: 0.012 });
    }
    add(-13.2, 1.1, -5.6, 1.2, 2.2, 1.0);
    scatter(
      into,
      shade(hex(P.vanilla), -0.06),
      [
        { w: 0.7, h: 0.8, d: 0.6, x: -13.2, y: 0.4, z: -7.4, ry: 0.3 },
        { w: 0.66, h: 0.7, d: 0.6, x: -12.6, y: 0.35, z: -7.0, ry: -0.2 },
      ],
      { ink, inkWidth: 0.014 }
    );
    add(-12.9, 0.4, -7.2, 1.6, 0.8, 1.2);
    into.add(b(1.3, 2.0, 0.95, shade(hex(P.mint), -0.04), -7.3, 1.0, -9.8));
    into.add(b(0.1, 0.9, 0.08, P.steel, -6.75, 1.3, -9.3));
    add(-7.3, 1.0, -9.8, 1.4, 2.0, 1.0);
    into.add(b(1.5, 0.95, 1.0, P.steel, -7.2, 0.48, -6.2));
    into.add(b(1.6, 0.1, 1.1, P.steelLight, -7.2, 1.0, -6.2));
    into.add(b(1.0, 0.06, 0.7, P.steelDark, -7.2, 1.02, -6.2));
    into.add(b(0.08, 0.5, 0.08, P.steelLight, -7.2, 1.25, -6.6));
    into.add(b(0.08, 0.08, 0.3, P.steelLight, -7.2, 1.48, -6.48));
    add(-7.2, 0.6, -6.2, 1.7, 1.2, 1.1);

    // The pass counter that closes the kitchen off, with a half door in it
    // and an end panel tying it into the display counter.
    into.add(b(4.6, 1.05, 0.7, P.oak, -11.5, 0.52, -4.55));
    into.add(b(4.7, 0.1, 0.8, P.butter, -11.5, 1.08, -4.55));
    add(-11.5, 0.6, -4.55, 4.7, 1.1, 0.8);
    into.add(b(2.6, 0.95, 0.5, P.sage, -7.9, 0.47, -4.55));
    into.add(b(2.7, 0.09, 0.6, P.butter, -7.9, 0.98, -4.55));
    into.add(b(0.2, 0.2, 0.2, P.butter, -6.8, 0.72, -4.3));
    add(-7.9, 0.55, -4.55, 2.7, 1.0, 0.6);
    into.add(b(0.9, 1.15, 0.7, P.oak, -6.2, 0.57, -4.6));
    add(-6.2, 0.6, -4.6, 1.0, 1.2, 0.8);

    pendant(-10.0, -6.4, { drop: 1.4, shade: P.steel, radius: 0.34, hero: true, intensity: 22 });
    pendant(-12.2, -6.6, { drop: 1.6, shade: P.steel, radius: 0.3 });

    into = group;
    off = { x: 0, z: 0 };
  }

  /* ------------- zones B and C: the counter, the till, water --------- */

  {
    // The display counter: an oak body, a butter top, a glass case of cakes
    // on it, and the till at the end nearest the door.
    // Six and a half metres of counter, not nine: the case is still a case
    // of cakes, but the till is now at the end of the same reach.
    const cx = 0.85;
    const cw = 6.5;
    into.add(b(cw, 1.1, 1.1, P.oak, cx, 0.55, COUNTER_Z));
    into.add(b(cw + 0.2, 0.12, 1.26, P.butter, cx, 1.16, COUNTER_Z));
    into.add(b(cw - 0.4, 0.5, 0.08, P.blush, cx, 0.62, COUNTER_Z + 0.56));
    for (let i = 0; i < 6; i++) {
      into.add(
        b(0.1, 1.0, 0.1, P.cocoa, cx - cw / 2 + 0.3 + i * ((cw - 0.6) / 5), 0.5, COUNTER_Z + 0.52)
      );
    }
    add(cx, 0.65, COUNTER_Z, cw + 0.3, 1.3, 1.3);

    // The case: three shelves of cakes behind glass. The glass is a basic
    // material, so it takes no outline and casts nothing.
    const caseW = 4.2;
    const caseX = cx - 1.0;
    into.add(b(caseW, 0.08, 1.1, shade(hex(P.butter), 0.06), caseX, 1.26, COUNTER_Z));
    for (const sy of [1.42, 1.78]) {
      into.add(b(caseW - 0.3, 0.06, 0.9, shade(hex(P.vanilla), 0.04), caseX, sy, COUNTER_Z));
    }
    const cakes: Piece[] = [];
    bakes(cakes, caseX, 1.36, COUNTER_Z - 0.2, 7, caseW - 1.0);
    bakes(cakes, caseX, 1.52, COUNTER_Z + 0.1, 6, caseW - 1.2);
    bakes(cakes, caseX, 1.88, COUNTER_Z - 0.1, 6, caseW - 1.2);
    scatter(into, P.crust, cakes, { ink, inkWidth: 0.012 });
    const berries: Piece[] = [];
    bakes(berries, caseX, 1.5, COUNTER_Z - 0.22, 4, caseW - 1.6);
    scatter(into, P.rose, berries, { ink, inkWidth: 0.012 });
    const caseGlass = new THREE.Mesh(
      new THREE.BoxGeometry(caseW, 0.84, 1.1),
      new THREE.MeshBasicMaterial({
        color: P.glass,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    caseGlass.position.set(caseX, 1.72, COUNTER_Z);
    into.add(caseGlass);
    flat.push(caseGlass);
    into.add(b(caseW + 0.12, 0.08, 1.2, P.cocoa, caseX, 2.16, COUNTER_Z));
    add(caseX, 1.7, COUNTER_Z, caseW, 1.0, 1.1);

    // The till, a tip jar and a cake stand, at the end you reach first.
    into.add(b(0.8, 0.5, 0.6, shade(hex(P.cocoa), 0.05), 3.0, 1.46, COUNTER_Z - 0.05));
    into.add(b(0.66, 0.1, 0.44, P.mint, 3.0, 1.74, COUNTER_Z - 0.05));
    into.add(b(0.5, 0.26, 0.1, P.vanilla, 3.0, 1.38, COUNTER_Z + 0.3));
    into.add(b(0.3, 0.34, 0.3, P.butter, 3.9, 1.39, COUNTER_Z - 0.1));
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), m(P.mint));
    stand.position.set(1.8, 1.25, COUNTER_Z + 0.1);
    into.add(stand);
    into.add(b(0.5, 0.22, 0.5, P.rose, 1.8, 1.39, COUNTER_Z + 0.1));

    // Behind the counter: the back bench, the machine, shelves of bread and
    // jars. Staff only, and the whole reason the counter has a back to it.
    into.add(b(7.0, 1.0, 0.8, shade(hex(P.oak), -0.05), 0.85, 0.5, -7.1));
    into.add(b(7.2, 0.1, 0.95, P.butter, 0.85, 1.05, -7.1));
    add(0.85, 0.6, -7.1, 7.2, 1.2, 1.0);
    for (const sy of [1.75, 2.35, 2.95]) {
      into.add(b(6.6, 0.1, 0.5, P.oak, 0.85, sy, -7.4));
      const jars: Piece[] = [];
      bakes(jars, 0.85, sy + 0.17, -7.4, 7, 5.6);
      scatter(into, sy > 2.2 ? P.mint : P.butter, jars, { ink, inkWidth: 0.012 });
    }
    const loaves: Piece[] = [];
    bakes(loaves, -0.6, 1.2, -7.0, 5, 2.6);
    scatter(into, P.crust, loaves, { ink, inkWidth: 0.014 });
    // The espresso machine, which is where the steam comes from.
    into.add(b(1.4, 0.75, 0.85, P.steelLight, 3.4, 1.47, -6.9));
    into.add(b(1.2, 0.14, 0.75, P.steelDark, 3.4, 1.9, -6.9));
    into.add(b(0.16, 0.3, 0.16, P.steelDark, 3.4, 1.1, -6.5));
    into.add(b(0.5, 0.06, 0.4, P.steelDark, 3.4, 1.2, -6.5));
    into.add(b(0.26, 0.26, 0.26, P.vanilla, 3.4, 1.34, -6.5));
    into.add(b(0.4, 0.44, 0.4, P.cocoa, 4.2, 1.32, -6.9));

    // The staff screen: wood below, glass above. It closes the serving side
    // off from the window bar, which leaves the public floor as one loop.
    into.add(b(0.3, 1.1, 5.2, P.oak, SCREEN_X, 0.55, -5.1));
    into.add(b(0.36, 0.1, 5.3, P.butter, SCREEN_X, 1.14, -5.1));
    const screenGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.8, 5.2),
      new THREE.MeshBasicMaterial({
        color: P.glass,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    screenGlass.position.set(SCREEN_X, 1.6, -5.1);
    into.add(screenGlass);
    flat.push(screenGlass);
    add(SCREEN_X, 1.0, -5.1, 0.4, 2.0, 5.3);

    // The menu, chalked on the wall above the counter.
    into.add(b(4.2, 1.5, 0.12, P.cocoa, 0.85, 2.75, -IZ + 0.12));
    into.add(b(3.94, 1.26, 0.06, P.chalkboard, 0.85, 2.75, -IZ + 0.19));
    const chalk: Piece[] = [];
    for (let r = 0; r < 5; r++) {
      const w = 1.2 + Math.random() * 1.4;
      chalk.push({ w, h: 0.07, d: 0.03, x: -0.95 + w / 2, y: 3.2 - r * 0.26, z: -IZ + 0.23 });
      chalk.push({ w: 0.4, h: 0.07, d: 0.03, x: 2.4, y: 3.2 - r * 0.26, z: -IZ + 0.23 });
    }
    scatter(into, P.chalk, chalk);

    // Zone C: the pickup and water island, at the far end of the service
    // line, so collecting an order never crosses the queue. In the plan it
    // stood out in the room; in a room this size that would have left two
    // pinch points instead of one clear route, so it is the end of the
    // counter now, with the whole east side of the floor open past it.
    const px = 6.4;
    into.add(b(2.4, 1.0, 1.1, P.oak, px, 0.5, COUNTER_Z));
    into.add(b(2.6, 0.12, 1.26, P.butter, px, 1.06, COUNTER_Z));
    add(px, 0.6, COUNTER_Z, 2.6, 1.2, 1.3);
    into.add(b(0.6, 0.7, 0.6, P.mint, px - 1.0, 1.47, COUNTER_Z - 0.1));
    into.add(b(0.14, 0.12, 0.2, P.steelDark, px - 1.0, 1.26, COUNTER_Z + 0.25));
    for (let i = 0; i < 3; i++) {
      into.add(b(0.24, 0.5, 0.24, P.vanilla, px - 0.1 + i * 0.32, 1.37, COUNTER_Z - 0.2));
    }
    into.add(b(0.3, 0.34, 0.3, P.rose, px + 0.8, 1.29, COUNTER_Z + 0.2));
    into.add(b(0.8, 0.16, 0.6, P.cocoa, px + 1.0, 1.2, COUNTER_Z - 0.15));
    // In the slot between the counter and the island, which is the one
    // place on the service line nobody has to walk through.
    plant(4.8, COUNTER_Z + 0.1, 0.85);

    pendant(-1.4, COUNTER_Z + 0.4, { drop: 1.2, shade: P.rose, radius: 0.44, hero: true });
    pendant(0.85, COUNTER_Z + 0.4, { drop: 1.2, shade: P.rose, radius: 0.44 });
    pendant(3.1, COUNTER_Z + 0.4, { drop: 1.2, shade: P.rose, radius: 0.44 });
  }

  /* ------------------ zone D: the window study bar ------------------- */

  {
    // Five metres of bar for four stools, which is a stool every 1.2: the
    // plan had them 2.3 apart, which is two people at two different bars.
    const x0 = 4.9;
    const x1 = 9.8;
    const w = x1 - x0;
    const mid = (x0 + x1) / 2;
    const zTop = -6.9;
    into.add(b(w, 0.14, 1.55, P.oak, mid, 1.0, zTop));
    into.add(b(w - 0.2, 0.1, 1.3, shade(hex(P.butter), -0.04), mid, 0.9, zTop));
    // Brackets back to the wall, not legs in front of the stools.
    for (let i = 0; i < 4; i++) {
      into.add(b(0.14, 0.86, 0.5, P.cocoa, x0 + 0.9 + i * ((w - 1.8) / 3), 0.5, zTop - 0.5));
    }
    into.add(b(w, 0.07, 0.07, P.butter, mid, 0.2, zTop + 0.6));
    add(mid, 0.6, zTop, w, 1.2, 1.6);
    // A row of mats, a jar of flowers, two little pots.
    const mats: Piece[] = [];
    for (let i = 0; i < 4; i++) {
      mats.push({ w: 0.6, h: 0.02, d: 0.44, x: 5.55 + i * 1.2, y: 1.08, z: zTop + 0.3 });
    }
    scatter(into, P.blush, mats);
    into.add(b(0.26, 0.3, 0.26, P.mint, 7.35, 1.22, zTop - 0.4));
    into.add(b(0.3, 0.26, 0.3, P.rose, 7.35, 1.45, zTop - 0.4));
    for (const sx of [5.3, 9.4]) {
      into.add(b(0.24, 0.26, 0.24, P.butter, sx, 1.2, zTop - 0.45));
    }

    for (const seat of LAYOUT.seats) {
      if (seat.id.startsWith('D')) stool(seat.x, seat.z);
    }

    pendant(5.9, zTop + 0.2, { drop: 1.3, shade: P.butter, radius: 0.36, hero: true, intensity: 20 });
    pendant(7.35, zTop + 0.2, { drop: 1.3, shade: P.butter, radius: 0.36 });
    pendant(8.8, zTop + 0.2, { drop: 1.3, shade: P.butter, radius: 0.36 });
  }

  /* --------------------- zone E: the two-tops ----------------------- */

  {
    // A metre of floor behind the window chairs, not half a metre: the
    // only way to the two of them is along the wall, and a route you
    // cannot walk is a seat nobody can sit in.
    const tx = -7.0;
    for (const tz of [0.7, 2.7]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.14, 14), m(P.oak));
      top.position.set(tx, 1.0, tz);
      into.add(top);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.05, 14), m(P.butter));
      rim.position.set(tx, 0.92, tz);
      into.add(rim);
      into.add(b(0.18, 0.9, 0.18, P.cocoa, tx, 0.47, tz));
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.5, 0.1, 10), m(P.cocoa));
      foot.position.set(tx, 0.05, tz);
      into.add(foot);
      // The collider is the pedestal and the knee room, not the whole top:
      // a round table on one foot lets you stand under its overhang, and
      // the walk between the two of them needs that half metre.
      add(tx, 0.6, tz, 1.3, 1.1, 1.3);
      // A jar with one flower in it, and a bowl of sugar.
      into.add(b(0.16, 0.26, 0.16, P.mint, tx - 0.2, 1.2, tz));
      into.add(b(0.06, 0.3, 0.06, P.sage, tx - 0.2, 1.46, tz));
      into.add(b(0.16, 0.16, 0.16, P.rose, tx - 0.2, 1.62, tz));
      into.add(b(0.22, 0.14, 0.22, P.butter, tx + 0.3, 1.14, tz + 0.2));
    }
    for (const seat of LAYOUT.seats) {
      if (seat.id.startsWith('E')) chair(seat.x, seat.z, seat.ry);
    }
    pendant(tx, 1.7, { drop: 1.5, shade: P.blush, radius: 0.38, hero: true, intensity: 20 });
  }

  /* ------------------- zone F: the communal table ------------------- */

  {
    const tx = -0.575;
    const tz = 2.3;
    // A table you can pass something across: 1.6 deep, not 2.1, and 4.8
    // long for its six chairs rather than 6.4.
    into.add(b(4.8, 0.2, 1.6, P.oak, tx, 1.0, tz));
    into.add(b(4.4, 0.14, 1.3, shade(hex(P.oak), -0.07), tx, 0.86, tz));
    for (const lx of [tx - 2.0, tx + 2.0]) {
      into.add(b(0.24, 0.9, 0.24, P.cocoa, lx, 0.45, tz - 0.5));
      into.add(b(0.24, 0.9, 0.24, P.cocoa, lx, 0.45, tz + 0.5));
      into.add(b(0.3, 0.14, 1.3, P.cocoa, lx, 0.1, tz));
    }
    into.add(b(4.0, 0.1, 0.18, P.cocoa, tx, 0.78, tz));
    add(tx, 0.6, tz, 4.9, 1.2, 1.7);

    // A runner down the middle, and the things people leave on a long
    // table: a tray of buns, a jug, two jars, somebody's book.
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.8),
      matte({
        color: P.blush,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(tx, 1.11, tz);
    into.add(runner);
    flat.push(runner);
    const buns: Piece[] = [];
    bakes(buns, tx - 1.2, 1.2, tz, 4, 1.2);
    scatter(into, P.crust, buns, { ink, inkWidth: 0.012 });
    into.add(b(0.8, 0.06, 0.56, P.mint, tx - 1.2, 1.13, tz));
    into.add(b(0.34, 0.4, 0.34, P.mint, tx + 0.3, 1.3, tz));
    into.add(b(0.24, 0.28, 0.24, P.butter, tx + 1.0, 1.24, tz - 0.25));
    into.add(b(0.5, 0.1, 0.66, P.rose, tx + 1.6, 1.15, tz + 0.15));
    into.add(b(0.46, 0.04, 0.6, P.vanilla, tx + 1.6, 1.22, tz + 0.15));

    for (const seat of LAYOUT.seats) {
      if (seat.id.startsWith('F')) chair(seat.x, seat.z, seat.ry, P.mint);
    }
    pendant(tx - 1.4, tz, { drop: 1.2, shade: P.blush, radius: 0.46, hero: true, intensity: 26 });
    pendant(tx + 1.4, tz, { drop: 1.2, shade: P.blush, radius: 0.46 });
  }

  /* --------------------- zone G: the quiet nook --------------------- */

  {
    const zDesk = 1.5;
    // A screen along the back of the desks, which is what makes the nook a
    // nook: you face something of your own rather than the room.
    into.add(b(4.3, 1.45, 0.16, P.sage, 7.9, 0.72, zDesk - 0.75));
    into.add(b(4.4, 0.1, 0.24, P.butter, 7.9, 1.48, zDesk - 0.75));
    add(7.9, 0.75, zDesk - 0.75, 4.4, 1.5, 0.3);

    for (const seat of LAYOUT.seats) {
      if (!seat.id.startsWith('G')) continue;
      const dx = seat.x;
      into.add(b(1.9, 0.14, 1.0, P.oak, dx, 1.0, zDesk));
      into.add(b(1.7, 0.1, 0.8, shade(hex(P.oak), -0.07), dx, 0.9, zDesk));
      for (const lx of [dx - 0.8, dx + 0.8]) {
        into.add(b(0.12, 0.9, 0.12, P.cocoa, lx, 0.45, zDesk - 0.36));
        into.add(b(0.12, 0.9, 0.12, P.cocoa, lx, 0.45, zDesk + 0.36));
      }
      add(dx, 0.6, zDesk, 2.0, 1.2, 1.1);
      // A lamp on the desk, a pot of pens, a cup.
      into.add(b(0.2, 0.06, 0.2, P.cocoa, dx - 0.6, 1.1, zDesk - 0.2));
      into.add(b(0.06, 0.44, 0.06, P.cocoa, dx - 0.6, 1.33, zDesk - 0.2));
      const hood = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.2, 8, 1, true),
        matte({ color: P.rose, side: THREE.DoubleSide, transparent: true })
      );
      hood.position.set(dx - 0.6, 1.57, zDesk - 0.2);
      hood.rotation.x = Math.PI;
      into.add(hood);
      lampShades.push(hood);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 6),
        new THREE.MeshBasicMaterial({
          color: P.bulb,
          toneMapped: false,
          transparent: true,
          opacity: 0.4 + lamp * 0.6,
        })
      );
      bulb.position.set(dx - 0.6, 1.5, zDesk - 0.2);
      into.add(bulb);
      flat.push(bulb);
      into.add(b(0.16, 0.22, 0.16, P.mint, dx + 0.5, 1.18, zDesk - 0.2));
      into.add(b(0.22, 0.16, 0.22, P.vanilla, dx + 0.2, 1.15, zDesk + 0.2));
      chair(seat.x, seat.z, seat.ry, P.sage);
      if (realLights < MAX_LIGHTS) {
        realLights += 1;
        const pl = new THREE.PointLight(tint(P.lampWarm), 9 * (0.5 + lamp), 6, 1.8);
        pl.position.set(dx - 0.6, 1.5, zDesk - 0.1);
        into.add(pl);
        lights.push(pl);
      }
    }

    // A clock on the east wall, so the nook has something to look up at.
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 14), m(P.vanilla));
    face.rotation.z = Math.PI / 2;
    face.position.set(IX - 0.1, 2.8, 2.4);
    into.add(face);
    into.add(b(0.06, 0.26, 0.05, P.cocoa, IX - 0.17, 2.9, 2.4));
    into.add(b(0.06, 0.05, 0.2, P.cocoa, IX - 0.17, 2.8, 2.48));
    plant(9.2, 5.0, 1.1);
  }

  /* ---------------- zone H: the books and the lounge ---------------- */

  {
    const hz = 6.8;
    // The bench, back to the south wall, cushions along it. Three metres of
    // it for two people, who now sit within talking distance.
    into.add(b(3.0, 0.56, 1.0, P.oak, -6.8, 0.3, hz));
    into.add(b(2.8, 0.16, 0.9, P.rose, -6.8, 0.62, hz));
    into.add(b(3.0, 1.0, 0.22, P.oak, -6.8, 1.0, hz + 0.55));
    for (const sx of [-7.5, -6.1]) {
      into.add(b(0.8, 0.26, 0.26, P.blush, sx, 0.86, hz + 0.38));
    }
    add(-6.8, 0.5, hz + 0.1, 3.1, 1.2, 1.3);

    // The coffee table in front of it, set far enough back that you can
    // stand between the two and sit down.
    into.add(b(1.8, 0.14, 0.7, P.oak, -6.8, 0.5, 4.5));
    for (const [lx, lz] of [
      [-0.7, -0.22],
      [0.7, -0.22],
      [-0.7, 0.22],
      [0.7, 0.22],
    ] as const) {
      into.add(b(0.12, 0.44, 0.12, P.cocoa, -6.8 + lx, 0.22, 4.5 + lz));
    }
    add(-6.8, 0.3, 4.5, 1.9, 0.6, 0.8);
    scatter(
      into,
      P.mint,
      [
        { w: 0.5, h: 0.1, d: 0.64, x: -7.2, y: 0.62, z: 4.5, ry: 0.2 },
        { w: 0.46, h: 0.09, d: 0.6, x: -7.2, y: 0.71, z: 4.5, ry: -0.1 },
        { w: 0.3, h: 0.3, d: 0.3, x: -6.4, y: 0.72, z: 4.5 },
      ],
      { ink, inkWidth: 0.014 }
    );

    // The shelf of books, on the west wall where the bench can see it.
    into.add(b(0.7, 2.6, 3.4, P.cocoa, -9.65, 1.3, 5.6));
    for (let i = 0; i < 4; i++) {
      into.add(b(0.6, 0.1, 3.2, P.oak, -9.6, 0.6 + i * 0.62, 5.6));
      const books: Piece[] = [];
      for (let k = 0; k < 9; k++) {
        books.push({
          w: 0.42,
          h: 0.3 + (k % 3) * 0.08,
          d: 0.14 + (k % 2) * 0.06,
          x: -9.6,
          y: 0.8 + i * 0.62 + (k % 3) * 0.04,
          z: 4.2 + k * 0.33,
          rz: k % 4 === 3 ? 0.35 : 0,
        });
      }
      scatter(into, [P.rose, P.mint, P.butter, P.sage][i % 4]!, books, { ink, inkWidth: 0.012 });
    }
    add(-9.65, 1.3, 5.6, 0.8, 2.6, 3.5);

    // A rug under the corner, and a floor lamp in the angle of it.
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 3.2),
      matte({
        color: P.blush,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-7.0, 0.015, 5.9);
    into.add(rug);
    flat.push(rug);
    into.add(b(0.4, 0.08, 0.4, P.cocoa, -4.9, 0.04, 4.4));
    into.add(b(0.08, 1.9, 0.08, P.cocoa, -4.9, 0.98, 4.4));
    const hood = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.42, 9, 1, true),
      matte({ color: P.butter, side: THREE.DoubleSide, transparent: true })
    );
    hood.position.set(-4.9, 2.0, 4.4);
    hood.rotation.x = Math.PI;
    into.add(hood);
    lampShades.push(hood);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 6),
      new THREE.MeshBasicMaterial({
        color: P.bulb,
        toneMapped: false,
        transparent: true,
        opacity: 0.4 + lamp * 0.6,
      })
    );
    bulb.position.set(-4.9, 1.92, 4.4);
    into.add(bulb);
    flat.push(bulb);
    add(-4.9, 0.5, 4.4, 0.5, 1.0, 0.5);
    if (realLights < MAX_LIGHTS) {
      realLights += 1;
      const pl = new THREE.PointLight(tint(P.lampWarm), 16 * (0.5 + lamp), 9, 1.8);
      pl.position.set(-4.9, 1.9, 4.4);
      into.add(pl);
      lights.push(pl);
    }
  }

  /* --------------- zone I: the coats, the plants, the walls --------- */

  {
    const dx = -0.575;
    // Coat hooks on a rail, with an apron and a scarf left on them.
    into.add(b(2.2, 0.16, 0.14, P.oak, dx - 3.0, 1.9, IZ - 0.12));
    for (let i = 0; i < 4; i++) {
      into.add(b(0.08, 0.2, 0.2, P.cocoa, dx - 3.9 + i * 0.6, 1.76, IZ - 0.2));
    }
    into.add(b(0.5, 0.9, 0.18, P.rose, dx - 3.9, 1.3, IZ - 0.26));
    into.add(b(0.36, 1.0, 0.16, P.mint, dx - 2.7, 1.26, IZ - 0.26));
    const brolly = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 9), m(P.cocoa));
    brolly.position.set(dx - 4.4, 0.3, IZ - 0.5);
    into.add(brolly);
    for (let i = 0; i < 3; i++) {
      into.add(
        b(
          0.07,
          0.9,
          0.07,
          [P.rose, P.mint, P.butter][i]!,
          dx - 4.45 + i * 0.08,
          0.8,
          IZ - 0.5 + (i - 1) * 0.06
        )
      );
    }
    add(dx - 4.4, 0.4, IZ - 0.5, 0.6, 0.8, 0.6);

    plant(dx - 1.9, IZ - 0.8, 1.15);
    plant(dx + 1.9, IZ - 0.8, 1.0);

    // The A-frame chalkboard by the door, and prints along the south wall.
    into.add(b(0.9, 1.1, 0.1, P.cocoa, dx + 3.2, 0.62, IZ - 1.1));
    into.add(b(0.78, 0.9, 0.04, P.chalkboard, dx + 3.2, 0.66, IZ - 1.17));
    const sign: Piece[] = [];
    for (let r = 0; r < 4; r++) {
      sign.push({ w: 0.5 - r * 0.06, h: 0.06, d: 0.02, x: dx + 3.2, y: 0.95 - r * 0.18, z: IZ - 1.2 });
    }
    scatter(into, P.chalk, sign);
    add(dx + 3.2, 0.5, IZ - 1.1, 0.9, 1.0, 0.5);

    const prints = [P.butter, P.blush, P.mint];
    [
      [-6.6, 1.1, 0.9],
      [-5.2, 0.8, 1.0],
      // Clear of the south window, which is at 5.6.
      [dx + 8.6, 1.0, 0.8],
    ].forEach(([fx, fw, fh], i) => {
      into.add(b(fw! + 0.14, fh! + 0.14, 0.08, P.cocoa, fx!, 2.5, IZ - 0.14));
      into.add(b(fw!, fh!, 0.04, prints[i % prints.length]!, fx!, 2.5, IZ - 0.18));
    });

    // Dried flowers hung over the west window, because every bakery has them.
    const dried: Piece[] = [];
    for (let i = 0; i < 14; i++) {
      dried.push({
        w: 0.06,
        h: 0.35 + Math.random() * 0.3,
        d: 0.06,
        x: -IX + 0.2,
        y: 3.25,
        z: 0.1 + i * 0.14,
        rz: (Math.random() - 0.5) * 0.5,
      });
    }
    scatter(into, P.sage, dried, { ink, inkWidth: 0.01 });
  }

  /* ------------------------------ seats ----------------------------- */

  const seats = placeSeats(group, colliders, LAYOUT, theme.accent);

  /* ------------------------- flour in the air ----------------------- */

  const motes = makeDust(
    70,
    { x: 19, y: 2.6, z: 14.6 },
    night ? P.motesNight : P.motes,
    0.07,
    night ? 0.5 : 0.34
  );
  group.add(motes);

  applyShadows(group, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  // Last, so it wraps the finished room: one merged inside-out copy of every
  // solid, a centimetre bigger, in the spec's ink.
  const edges = buildOutlines(group, { color: ink, width: INK_W, minSize: 0.42 });
  if (edges) group.add(edges);

  /**
   * The one thing in this room that moves on its own.
   *
   * Only built for the rainy hour, so the other four pay nothing for it:
   * the texture offsets are scrolled down, with a slow sway across, and the
   * wrap keeps it seamless. `% 1` rather than clamping, because an offset
   * that grows forever loses precision after a long session.
   */
  const tick = rainSheets.length
    ? (t: number, dt: number): void => {
        for (const sheet of rainSheets) {
          sheet.tex.offset.y = (sheet.tex.offset.y - dt * sheet.speed) % 1;
          sheet.tex.offset.x = Math.sin(t * 0.37) * sheet.drift;
        }
      }
    : undefined;

  return { group, colliders, seats, lampShades, lights, dust: motes, shell, ...(tick ? { tick } : {}) };
}
