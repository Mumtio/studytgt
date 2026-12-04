import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { LAYOUTS, TRAIN_PALETTE as P, TRAIN_SCALE } from '../shared/rooms';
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
 * The Slow Train.
 *
 * The fourth room, built from its environment spec: a 20 x 3.2 m coastal
 * carriage with a 2.6 m curved roof, six bays of two facing seats, and a
 * coastline that never stops going past the windows.
 *
 * Everything the spec inventories is here and nothing stands in for
 * anything else: eight architecture assets, ten pieces of furniture and
 * twelve kinds of prop, at the counts and the dimensions page 04 to 08
 * give. The asset IDs are kept in the comments so a piece on screen can
 * be traced back to the line of the spec that asked for it.
 *
 * Two numbers are this build's rather than the plan's. The plan is drawn
 * on a 20 x 7 grid, which over 3.2 m of width makes the aisle 0.46 m —
 * and page 03's own text asks for a metre. So the aisle is a metre and
 * the bays take the 1.1 m left either side. Everything else is metres
 * straight off the page.
 *
 * Unlike the park it is shaded rather than outlined: a cherry-and-brass
 * carriage drawn inside a thick dark line reads as a cartoon, not a train.
 * ------------------------------------------------------------------ */

const LAYOUT = LAYOUTS.train;

/* ----------------------------- the shell ---------------------------- */

/** Half the carriage: 20 m long, 3.2 m wide, inner faces. */
const IX = 10;
const IZ = 1.6;
/** Crown of the roof, and where the side wall stops and the curve starts. */
const CEIL = 2.6;
const WALL_TOP = 1.78;

/** ARCH-01: 1.5 x 0.95 m windows, sill at knee-of-the-table height. */
const WIN_W = 1.5;
const WIN_H = 0.95;
const SILL = 0.78;
const WIN_TOP = SILL + WIN_H;

/** ARCH-05: the two vestibule partitions, and their 1.0 m door openings. */
const VEST_X = 8;
const DOOR_W = 1.0;
const DOOR_H = 1.95;

/** The three bay centres, off the plan's zone centres at grid x 5, 10, 15. */
const BAYS = [-5, 0, 5] as const;
/** Centre line of a seated person, each side of the aisle. */
const BAY_Z = 1.2;
/** Half the gap between two facing seats. Matches shared/rooms.ts. */
const BAY_DX = 0.665;
/** Each bay's two windows, offset from the bay centre. */
const WIN_DX = 0.85;

/** F01: bay table, 0.75 across x 0.55 along x 0.74 high. */
const TABLE_TOP = 0.74;
const TABLE_Z = 1.085;
const TABLE_D = 0.75;
const TABLE_W = 0.55;

/**
 * The circle the roof is an arc of.
 *
 * Solved rather than eyeballed: the arc has to pass through the top of
 * both side walls and through the crown, which fixes its centre and its
 * radius exactly.
 */
const ROOF_YC = (IZ * IZ + WALL_TOP * WALL_TOP - CEIL * CEIL) / (2 * (WALL_TOP - CEIL));
const ROOF_R = CEIL - ROOF_YC;
const ROOF_A = Math.asin(IZ / ROOF_R);

/* ----------------------------- textures ----------------------------- */

/**
 * ARCH-03: longitudinal cherry-look vinyl, matte.
 *
 * The planks run the length of the carriage, which is the one thing that
 * tells you at a glance how long the room is. Drawn as bands across the
 * texture's V and then repeated far more in X than in Z, so a plank is a
 * long thin board rather than a square tile.
 */
function floorTexture(): THREE.Texture {
  const base = hex(P.floor);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const plank = s / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = shade(base, i % 2 ? 0.035 : -0.03);
      ctx.fillRect(0, i * plank, s, plank - 1);
      // The seam between boards, and a little grain along each one.
      ctx.fillStyle = shade(base, -0.14);
      ctx.fillRect(0, i * plank + plank - 1, s, 1);
      for (let g = 0; g < 9; g++) {
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.06);
        ctx.fillRect(Math.random() * s, i * plank + 2 + Math.random() * (plank - 5), 6, 1);
      }
    }
  });
}

/** ARCH-04 upper: cream laminate, with the faintest tooth in it. */
function laminateTexture(): THREE.Texture {
  const base = hex(P.wall);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.025 : -0.03);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1);
    }
  });
}

/**
 * ARCH-04 lower and F01: cherry veneer.
 *
 * Page 05 asks for "restrained grain; 1-2 px edge highlight" — so the
 * grain is a handful of long soft lines, not a wood pattern, and the
 * highlight is one row of pixels at the top rather than a bevel.
 */
function veneerTexture(color: number): THREE.Texture {
  const base = hex(color);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = shade(base, Math.random() > 0.55 ? 0.05 : -0.055);
      const y = Math.random() * s;
      ctx.fillRect(0, y, s, 1);
    }
    ctx.fillStyle = shade(base, 0.1);
    ctx.fillRect(0, 0, s, 1);
  });
}

/** F02: teal mohair. Woven, with a subtle seam and no sheen at all. */
function mohairTexture(): THREE.Texture {
  const base = hex(P.textile);
  return canvasTex(64, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      for (let x = 0; x < s; x += 2) {
        ctx.fillStyle = shade(base, (x + y) % 4 === 0 ? 0.045 : -0.035);
        ctx.fillRect(x, y, 2, 2);
      }
    }
  });
}

/** F07: the mesh of an overhead luggage rack, as a flat open weave. */
function meshTexture(): THREE.Texture {
  const base = hex(P.metal);
  return canvasTex(32, (ctx, s) => {
    ctx.fillStyle = shade(base, -0.4);
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = base;
    for (let i = 0; i < s; i += 8) {
      ctx.fillRect(i, 0, 2, s);
      ctx.fillRect(0, i, s, 2);
    }
  });
}

/**
 * The rain on the glass.
 *
 * Streaks of varying length and brightness on a transparent sheet, wrapped
 * so it can be scrolled downwards forever. The brightest few are what the
 * eye reads as water; the rest is the blur behind them.
 */
function rainTexture(): THREE.Texture {
  const t = canvasTex(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const len = 4 + Math.random() * 16;
      ctx.fillStyle = `rgba(226,240,247,${0.14 + Math.random() * 0.3})`;
      ctx.fillRect(x, y, 1, len);
    }
    // A few beads sitting still on the glass.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = 'rgba(236,246,250,0.4)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  t.magFilter = THREE.LinearFilter;
  return t;
}

/**
 * P10, far band: the sea under an overcast sky, with the lighthouse the
 * spec asks for standing off the horizon.
 */
function seaTexture(): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    // Sky, graded from the exterior token down to the haze at the horizon.
    const sky = ctx.createLinearGradient(0, 0, 0, s * 0.56);
    sky.addColorStop(0, shade(hex(P.sky), -0.06));
    sky.addColorStop(1, '#b6c7d2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s * 0.56);

    // Sea: darker than the sky, and duller, so the horizon reads as a line.
    const sea = ctx.createLinearGradient(0, s * 0.56, 0, s);
    sea.addColorStop(0, '#7e97a4');
    sea.addColorStop(1, '#5f7886');
    ctx.fillStyle = sea;
    ctx.fillRect(0, s * 0.56, s, s * 0.44);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(197,223,237,${0.08 + Math.random() * 0.14})`;
      ctx.fillRect(Math.random() * s, s * 0.58 + Math.random() * s * 0.4, 5 + Math.random() * 9, 1);
    }

    // Lantern Point, off to one side of the repeat.
    const lx = s * 0.72;
    const ly = s * 0.56;
    ctx.fillStyle = '#5d7280';
    ctx.fillRect(lx - 9, ly - 6, 18, 6);
    ctx.fillStyle = hex(P.paper);
    ctx.fillRect(lx - 3, ly - 26, 6, 20);
    ctx.fillStyle = hex(P.accent);
    ctx.fillRect(lx - 3, ly - 31, 6, 5);
    ctx.fillStyle = hex(P.warm);
    ctx.fillRect(lx - 2, ly - 30, 4, 3);
  });
}

/** P10, mid band: grassy slopes and sea haze, with pines on the ridge. */
function hillTexture(): THREE.Texture {
  return canvasTex(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const base = hex(P.leaf);
    // Two ridges, the far one hazed back towards the sea.
    const ridge = (yTop: number, amp: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, s);
      for (let x = 0; x <= s; x += 4) {
        const y = yTop + Math.sin(x * 0.028) * amp + Math.sin(x * 0.011) * amp * 0.8;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(s, s);
      ctx.closePath();
      ctx.fill();
    };
    ridge(s * 0.46, 16, shade(base, 0.16));
    ridge(s * 0.62, 11, base);

    // Occasional pines along the near ridge.
    for (let i = 0; i < 9; i++) {
      const x = 12 + i * 28 + Math.random() * 10;
      const y = s * 0.62 + Math.sin(x * 0.028) * 11 + Math.sin(x * 0.011) * 8.8;
      ctx.fillStyle = mute(hex(P.wood), 0.5, 0.04);
      ctx.fillRect(x - 1, y - 10, 2, 11);
      ctx.fillStyle = shade(base, -0.24);
      for (let r = 0; r < 3; r++) {
        const w = 11 - r * 3;
        ctx.fillRect(x - w / 2, y - 14 - r * 5, w, 5);
      }
    }
  });
}

/** P10, close band: the trackside fence and the grass running past it. */
function fenceTexture(): THREE.Texture {
  return canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    // Grass bank along the bottom.
    ctx.fillStyle = shade(hex(P.leaf), -0.1);
    ctx.fillRect(0, s * 0.62, s, s * 0.38);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = shade(hex(P.leaf), Math.random() > 0.5 ? 0.1 : -0.2);
      ctx.fillRect(Math.random() * s, s * 0.6 + Math.random() * s * 0.34, 1, 3 + Math.random() * 4);
    }
    // Post-and-rail fence. Weathered, not new: `shade` alone would lift a
    // dark brown straight to pink, so the saturation comes out with it.
    const wood = mute(hex(P.wood), 0.45, 0.14);
    ctx.fillStyle = wood;
    ctx.fillRect(0, s * 0.5, s, 3);
    ctx.fillRect(0, s * 0.62, s, 3);
    for (let x = 6; x < s; x += 22) ctx.fillRect(x, s * 0.44, 4, s * 0.26);
  });
}

/** Rain in the air outside, as a scrolling transparent sheet. */
function downpourTexture(): THREE.Texture {
  const t = canvasTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(214,232,241,${0.1 + Math.random() * 0.16})`;
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.fillRect(x, y, 1, 7 + Math.random() * 12);
    }
  });
  t.magFilter = THREE.LinearFilter;
  return t;
}

/* ------------------------------- room ------------------------------- */

export function buildTrain(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /** Floor, glass, blinds and the landscape: flat things that never cast. */
  const flat: THREE.Object3D[] = [];
  /** Shell panels the camera fades when it is looking through them. */
  const shell: THREE.Object3D[] = [];

  const lamp = theme.light.lantern;

  /**
   * A light's colour, made usable.
   *
   * A point light's colour multiplies its intensity, so a surface colour
   * handed to a lamp is a dim lamp rather than a dark one. This keeps the
   * hue the palette asked for and lifts only the brightness.
   */
  const tint = (color: number): THREE.Color => {
    const c = new THREE.Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s, Math.max(0.7, hsl.l));
  };

  /** Everything that scrolls: the landscape bands and the rain. */
  const scrolling: { tex: THREE.Texture; speed: number; axis: 'x' | 'y'; drift: number }[] = [];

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
   * colour — so passing the token again squares it, and #235C65 mohair
   * came out as black upholstery. The token is still taken as an argument
   * because it is what the piece is made of and the outline and the
   * fallback want to know, but it is not multiplied back in.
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
  const laminateTex = laminateTexture();
  const veneerTex = veneerTexture(P.wood);
  const furnitureTex = veneerTexture(P.wood2);
  const mohairTex = mohairTexture();
  const rackTex = meshTexture();

  /* --------------------------- ARCH-03 floor -------------------------- */

  {
    const t = floorTex.clone();
    t.needsUpdate = true;
    // One repeat is one 0.8 m board run, so the planks read at walking pace.
    t.repeat.set(1, 25);
    t.rotation = Math.PI / 2;
    t.center.set(0.5, 0.5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(IX * 2, IZ * 2),
      matte({ map: t, color: 0xffffff })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    group.add(floor);
    flat.push(floor);

    // A darker runner down the aisle, where a carriage floor actually wears.
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(IX * 2 - 0.1, 1.0),
      matte({ color: shade(hex(P.floor), -0.035) })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.y = 0.004;
    group.add(runner);
    flat.push(runner);
  }

  /* ------------------- ARCH-04 wall panels, ARCH-01 windows ----------- */

  /**
   * One side wall, built around its six window openings.
   *
   * The wall is not one panel with holes cut in it — it is the pieces that
   * are left once the holes are taken out: a continuous band below the
   * sill, a band above the window head, and a pier between each pair of
   * openings. That keeps every edge a real edge, which is what the outline
   * pass needs to draw the window reveals.
   */
  const sideWall = (side: 1 | -1): void => {
    const z = side * IZ;
    const openings: [number, number][] = [];
    for (const cx of BAYS) {
      openings.push([cx - WIN_DX - WIN_W / 2, cx - WIN_DX + WIN_W / 2]);
      openings.push([cx + WIN_DX - WIN_W / 2, cx + WIN_DX + WIN_W / 2]);
    }
    openings.sort((a, b2) => a[0] - b2[0]);

    // Below the sill: cherry veneer, the spec's lower panel.
    const lower = panel(
      IX * 2,
      SILL,
      0.09,
      veneerTex,
      P.wood,
      0,
      SILL / 2,
      z + side * 0.045,
      [20, 1]
    );
    group.add(lower);
    shell.push(lower);

    // Above the window head: cream laminate, up to where the roof curves.
    const upperH = WALL_TOP - WIN_TOP;
    const upper = panel(
      IX * 2,
      upperH,
      0.09,
      laminateTex,
      P.wall,
      0,
      WIN_TOP + upperH / 2,
      z + side * 0.045,
      [20, 1]
    );
    group.add(upper);
    shell.push(upper);

    // The piers between openings, and the two ends of the wall.
    let cursor = -IX;
    const piers: [number, number][] = [];
    for (const [a, b2] of openings) {
      if (a > cursor) piers.push([cursor, a]);
      cursor = b2;
    }
    if (cursor < IX) piers.push([cursor, IX]);
    for (const [a, b2] of piers) {
      const w = b2 - a;
      if (w < 0.01) continue;
      const pier = panel(
        w,
        WIN_H,
        0.09,
        laminateTex,
        P.wall,
        (a + b2) / 2,
        SILL + WIN_H / 2,
        z + side * 0.045,
        [Math.max(1, Math.round(w)), 1]
      );
      group.add(pier);
      shell.push(pier);
    }

    // The wall as one collider: the player never reaches a window reveal.
    add(0, 1.3, z + side * 0.1, IX * 2, 2.6, 0.2);

    // ARCH-04: the brushed brass luggage rail, running the whole length
    // just under the window head.
    const rail = b(IX * 2 - 0.2, 0.045, 0.045, P.metal, 0, WIN_TOP + 0.07, z - side * 0.07);
    group.add(rail);

    // The skirting the spec's trim colour asks for, where wall meets floor.
    group.add(b(IX * 2, 0.07, 0.03, P.shadow, 0, 0.035, z - side * 0.02));

    for (const cx of BAYS) {
      for (const dx of [-WIN_DX, WIN_DX]) {
        windowAt(cx + dx, side);
      }
    }
  };

  /**
   * ARCH-01: one window — brass trim, dark rubber seal, double glazing —
   * with the ARCH-06 blind and P06 curtain that belong to it.
   */
  const windowAt = (x: number, side: 1 | -1): void => {
    const z = side * IZ;
    const cy = SILL + WIN_H / 2;

    /**
     * Rubber seal first, then the brass trim inside it: the spec's two
     * frame colours, as two frames rather than one two-tone one.
     *
     * Four bars each, not a plate. A box the size of the opening does not
     * read as a frame — it bricks the window up, which is exactly what it
     * did: twelve brass panels where the coast should have been.
     */
    const frame = (
      fw: number,
      fh: number,
      fd: number,
      color: number,
      zoff: number,
      t: number
    ): void => {
      group.add(b(fw, t, fd, color, x, cy + fh / 2 - t / 2, z + side * zoff));
      group.add(b(fw, t, fd, color, x, cy - fh / 2 + t / 2, z + side * zoff));
      group.add(b(t, fh - t * 2, fd, color, x - fw / 2 + t / 2, cy, z + side * zoff));
      group.add(b(t, fh - t * 2, fd, color, x + fw / 2 - t / 2, cy, z + side * zoff));
    };
    frame(WIN_W + 0.12, WIN_H + 0.12, 0.07, P.shadow, 0.03, 0.055);
    frame(WIN_W + 0.05, WIN_H + 0.05, 0.05, P.metal, 0.015, 0.03);

    // Rounded corners, as four small blocks of seal tucked into the angles.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        group.add(
          b(
            0.1,
            0.1,
            0.055,
            P.shadow,
            x + sx * (WIN_W / 2 - 0.03),
            cy + sy * (WIN_H / 2 - 0.03),
            z + side * 0.012
          )
        );
      }
    }

    // Double glazing: two panes with air between them, the inner one
    // catching a little more of the room.
    for (const [offset, opacity] of [
      [0.012, 0.16],
      [0.05, 0.1],
    ] as const) {
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(WIN_W, WIN_H),
        new THREE.MeshBasicMaterial({
          color: P.cool,
          transparent: true,
          opacity,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      glass.position.set(x, cy, z + side * offset);
      group.add(glass);
      flat.push(glass);
    }

    // Rain running down the inside of the glass.
    {
      const tex = rainTexture();
      tex.repeat.set(1.6, 1.1);
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(WIN_W - 0.02, WIN_H - 0.02),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sheet.position.set(x, cy, z - side * 0.01);
      group.add(sheet);
      flat.push(sheet);
      scrolling.push({ tex, speed: 0.55 + Math.random() * 0.25, axis: 'y', drift: 0.012 });
    }

    // ARCH-06: the roller blind, top-mounted and open by default — so all
    // that shows is the roll and its brass bracket at the head.
    const roll = b(WIN_W - 0.04, 0.09, 0.09, P.paper, x, WIN_TOP - 0.02, z - side * 0.08);
    group.add(roll);
    flat.push(roll);
    group.add(b(0.05, 0.12, 0.12, P.metal, x - WIN_W / 2 + 0.03, WIN_TOP - 0.02, z - side * 0.08));
    group.add(b(0.05, 0.12, 0.12, P.metal, x + WIN_W / 2 - 0.03, WIN_TOP - 0.02, z - side * 0.08));

    // P06: short cream curtains, tied back to a brass hook each side.
    for (const sx of [-1, 1]) {
      const cxp = x + sx * (WIN_W / 2 - 0.08);
      const drape: Piece[] = [];
      for (let i = 0; i < 4; i++) {
        drape.push({
          w: 0.055,
          h: 0.46 - i * 0.03,
          d: 0.05,
          x: cxp + sx * i * 0.035,
          y: WIN_TOP - 0.28 + i * 0.015,
          z: z - side * 0.12,
          rz: sx * 0.05 * i,
        });
      }
      scatter(group, P.paper, drape);
      group.add(b(0.04, 0.04, 0.07, P.metal, cxp + sx * 0.1, WIN_TOP - 0.46, z - side * 0.11));
    }

    // F04: the window shelf, one light prop wide, with its timber lip.
    const shelf = b(0.75, 0.035, 0.12, P.wood2, x, SILL - 0.02, z - side * 0.07);
    group.add(shelf);
    group.add(b(0.75, 0.035, 0.02, P.metal, x, SILL + 0.005, z - side * 0.13));
  };

  sideWall(-1);
  sideWall(1);

  /* --------------------- ARCH-02 roof and ceiling --------------------- */

  {
    const STRIPS = 9;
    for (let i = 0; i < STRIPS; i++) {
      const t0 = -ROOF_A + ((2 * ROOF_A) / STRIPS) * i;
      const t1 = -ROOF_A + ((2 * ROOF_A) / STRIPS) * (i + 1);
      const mid = (t0 + t1) / 2;
      const chord = 2 * ROOF_R * Math.sin((t1 - t0) / 2);
      const strip = panel(
        IX * 2,
        0.07,
        chord + 0.004,
        laminateTex,
        P.wall,
        0,
        ROOF_YC + ROOF_R * Math.cos(mid),
        ROOF_R * Math.sin(mid),
        [20, 1]
      );
      // The box's depth axis laid along the arc's tangent at this angle.
      strip.rotation.x = mid;
      group.add(strip);
      shell.push(strip);

      // The seam between this panel and the next, in the spec's trim.
      if (i < STRIPS - 1) {
        const seam = b(
          IX * 2,
          0.02,
          0.03,
          P.shadow,
          0,
          ROOF_YC + ROOF_R * Math.cos(t1) - 0.02,
          ROOF_R * Math.sin(t1)
        );
        seam.rotation.x = t1;
        group.add(seam);
        shell.push(seam);
      }
    }

    // Vents down the crown, between the dome lights.
    for (const vx of [-6.6, -3.0, 3.0, 6.6]) {
      group.add(b(0.34, 0.03, 0.16, P.metal, vx, CEIL - 0.055, 0));
      const slats: Piece[] = [];
      for (let i = 0; i < 4; i++) {
        slats.push({ w: 0.3, h: 0.012, d: 0.016, x: vx, y: CEIL - 0.07, z: -0.055 + i * 0.037 });
      }
      scatter(group, P.shadow, slats);
    }

    /**
     * Six recessed dome lights down the crown.
     *
     * The spec gives them at 0.32 against the reading lamps' 0.60, so they
     * are the room's wash and the lamps are what you read by. Each dome is
     * its own light rather than one big one: page 13 asks for localised
     * masks and falloff, and six soft pools down a 20 m tube is the whole
     * look of the carriage at dusk.
     */
    for (let i = 0; i < 6; i++) {
      const x = -7.5 + i * 3;
      group.add(b(0.46, 0.05, 0.3, P.metal, x, CEIL - 0.045, 0));
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: tint(P.warm) })
      );
      dome.position.set(x, CEIL - 0.06, 0);
      dome.scale.set(1, 0.5, 0.75);
      group.add(dome);
      lampShades.push(dome);

      const light = new THREE.PointLight(tint(P.warm), 0.32 * 1.9, 5.6, 1.45);
      light.position.set(x, CEIL - 0.2, 0);
      group.add(light);
      lights.push(light);
    }
  }

  /* --------------------------- ARCH-05 ends --------------------------- */

  /** The outer end of the carriage, past each vestibule. */
  const endWall = (side: 1 | -1): void => {
    const x = side * IX;
    const wall = panel(0.1, CEIL, IZ * 2, laminateTex, P.wall, x + side * 0.05, CEIL / 2, 0, [1, 3]);
    group.add(wall);
    shell.push(wall);
    add(x + side * 0.15, 1.3, 0, 0.3, 2.6, IZ * 2);

    // The door out to the next carriage: a recessed panel, never opened.
    group.add(b(0.04, 1.95, 0.9, P.panel, x - side * 0.02, 0.98, 0));
    group.add(b(0.03, 1.95, 0.05, P.metal, x - side * 0.045, 0.98, -0.45));
    group.add(b(0.03, 1.95, 0.05, P.metal, x - side * 0.045, 0.98, 0.45));
    // Its window, and a hand grip beside it.
    const port = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.5),
      new THREE.MeshBasicMaterial({ color: P.cool, transparent: true, opacity: 0.22 })
    );
    port.rotation.y = side * Math.PI * 0.5;
    port.position.set(x - side * 0.05, 1.5, 0);
    group.add(port);
    flat.push(port);
    group.add(b(0.05, 0.5, 0.05, P.metal, x - side * 0.1, 1.2, side * 0.62));
  };

  /**
   * ARCH-05: the partition between the saloon and a vestibule, with its
   * 1.0 m sliding door standing open.
   */
  const partition = (side: 1 | -1): void => {
    const x = side * VEST_X;
    // Either side of the doorway.
    for (const sz of [-1, 1]) {
      const inner = DOOR_W / 2;
      const w = IZ - inner;
      const wall = panel(
        0.09,
        CEIL - 0.3,
        w,
        laminateTex,
        P.wall,
        x,
        (CEIL - 0.3) / 2,
        sz * (inner + w / 2),
        [1, 3]
      );
      group.add(wall);
      shell.push(wall);
      add(x, 1.2, sz * (inner + w / 2), 0.2, 2.4, w);
      // Cherry below the sill line, to carry the saloon's panelling through.
      group.add(b(0.11, SILL, w - 0.02, P.wood, x, SILL / 2, sz * (inner + w / 2)));
    }

    // The head of the doorway, and the door itself slid back into the wall.
    group.add(b(0.09, CEIL - 0.3 - DOOR_H, DOOR_W, P.wall, x, DOOR_H + (CEIL - 0.3 - DOOR_H) / 2, 0));
    group.add(b(0.03, DOOR_H, 0.95, P.panel, x - side * 0.07, DOOR_H / 2, IZ - 0.52));
    group.add(b(0.05, 0.06, DOOR_W + 0.1, P.metal, x, DOOR_H + 0.05, 0));
    // The grip beside the door, where everybody steadies themselves.
    group.add(b(0.05, 0.62, 0.05, P.metal, x - side * 0.09, 1.25, -DOOR_W / 2 - 0.12));

    // P08: the exit sign over the doorway.
    group.add(b(0.03, 0.14, 0.4, P.accent, x - side * 0.06, DOOR_H + 0.14, 0));
    scatter(
      group,
      P.paper,
      [
        { w: 0.012, h: 0.07, d: 0.07, x: x - side * 0.08, y: DOOR_H + 0.14, z: -0.1 },
        { w: 0.012, h: 0.04, d: 0.2, x: x - side * 0.08, y: DOOR_H + 0.14, z: 0.08 },
      ]
    );
  };

  /**
   * A bulkhead lamp in each vestibule.
   *
   * The six dome lights are spaced down the saloon and stop at x +/-7.5,
   * which left both vestibules — the way in, and the whole service end —
   * lit by nothing but spill through a 1 m doorway. Not in the spec's
   * light list because page 13 only costs the saloon; a dark entrance is
   * still a defect.
   */
  for (const side of [-1, 1] as const) {
    const vx = side * 9;
    group.add(b(0.3, 0.05, 0.22, P.metal, vx, CEIL - 0.3, 0));
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: tint(P.warm) })
    );
    glass.position.set(vx, CEIL - 0.31, 0);
    glass.scale.set(1, 0.5, 0.8);
    group.add(glass);
    lampShades.push(glass);
    const light = new THREE.PointLight(tint(P.warm), 0.42, 4.6, 1.4);
    light.position.set(vx, CEIL - 0.45, 0);
    group.add(light);
    lights.push(light);
  }

  endWall(-1);
  endWall(1);
  partition(-1);
  partition(1);

  /* ---------------------------- the bays ------------------------------ */

  /**
   * One bay: table, two facing seats, footrest, lamps and everything that
   * lives on the table. Built once and called six times, because a train
   * is the one room where every bay really is the same bay.
   */
  const buildBay = (cx: number, side: 1 | -1, tag: string, index: number): void => {
    const z = side * BAY_Z;
    const tz = side * TABLE_Z;

    /* F01 bay table */
    {
      const top = panel(
        TABLE_W,
        0.04,
        TABLE_D,
        furnitureTex,
        P.wood2,
        cx,
        TABLE_TOP,
        tz,
        [1, 1]
      );
      group.add(top);
      // The rounded edge the spec asks for, as a lip a shade darker.
      group.add(b(TABLE_W + 0.03, 0.025, TABLE_D + 0.03, shade(hex(P.wood2), -0.12), cx, TABLE_TOP - 0.03, tz));
      // Fixed bracket into the wall below the window, not a leg to the floor.
      group.add(b(0.07, 0.3, 0.07, P.metal, cx, TABLE_TOP - 0.2, side * (IZ - 0.16)));
      group.add(b(0.05, 0.05, 0.5, P.metal, cx, TABLE_TOP - 0.06, side * (IZ - 0.36)));
      add(cx, 0.5, tz, TABLE_W, 0.78, TABLE_D);

      // P09: two recessed cup-holder rings, one per study anchor.
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.043, 0.008, 6, 14),
          m(P.metal)
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(cx + sx * 0.17, TABLE_TOP + 0.022, tz + side * 0.26);
        group.add(ring);
      }
    }

    /* F03 footrest: a brass tube under the table with a grip strip on it */
    group.add(b(0.5, 0.045, 0.045, P.metal, cx, 0.16, tz));
    group.add(b(0.5, 0.012, 0.05, P.shadow, cx, 0.185, tz));
    for (const sx of [-1, 1]) {
      group.add(b(0.04, 0.16, 0.04, P.metal, cx + sx * 0.24, 0.08, tz));
    }

    /* F02 facing seats */
    for (const [i, sx] of [-1, 1].entries()) {
      const sxx = cx + sx * BAY_DX;
      // Base: fixed, dark, so the seat does not float over the floor.
      group.add(b(0.5, 0.1, 0.46, P.shadow, sxx, 0.05, z));
      group.add(b(0.44, 0.33, 0.4, P.metal, sxx, 0.26, z));

      // Cushion, in the spec's teal mohair.
      const cushion = panel(0.58, 0.14, 0.52, mohairTex, P.textile, sxx, 0.4, z, [2, 2]);
      group.add(cushion);
      // Back, raked a little, with the seam page 05 asks for.
      const back = panel(0.1, 0.52, 0.52, mohairTex, P.textile, sxx + sx * 0.24, 0.73, z, [1, 2]);
      back.rotation.z = sx * 0.07;
      group.add(back);
      group.add(b(0.105, 0.012, 0.5, P.shadow, sxx + sx * 0.245, 0.73, z));
      // Cream headrest, the one light thing at eye level in the bay.
      group.add(b(0.11, 0.17, 0.46, P.textile2, sxx + sx * 0.235, 1.07, z));
      // Armrests towards the aisle only: the window side has the shelf.
      group.add(b(0.46, 0.06, 0.07, P.wood2, sxx, 0.6, z - side * 0.28));

      add(sxx, 0.5, z, 0.58, 1.0, 0.52);

      /* P01 seat tag: cream label with a brass rim, on the back's top edge */
      const tagId = `${tag}${i + 1}`;
      group.add(b(0.012, 0.075, 0.17, P.metal, sxx + sx * 0.3, 1.2, z));
      const tag3 = b(0.014, 0.055, 0.15, P.paper, sxx + sx * 0.307, 1.2, z);
      tag3.userData['seatTag'] = tagId;
      group.add(tag3);

      /* F08 reading lamp: wall-mounted swivel head over the shoulder */
      const lz = side * (IZ - 0.06);
      group.add(b(0.09, 0.09, 0.05, P.metal, sxx, 1.46, lz));
      const arm = b(0.045, 0.045, 0.25, P.metal, sxx, 1.46, side * (IZ - 0.17));
      group.add(arm);
      const head = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.11, 10, 1, true),
        surface({ color: P.metal, side: THREE.DoubleSide })
      );
      head.rotation.x = side * 0.5;
      head.position.set(sxx, 1.42, side * (IZ - 0.3));
      group.add(head);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshBasicMaterial({ color: tint(P.warm) })
      );
      bulb.position.set(sxx, 1.37, side * (IZ - 0.3));
      group.add(bulb);
      lampShades.push(head);
    }

    /**
     * One warm light per bay rather than one per lamp.
     *
     * Twelve reading lamps are twelve brass heads you can see, but twelve
     * point lights down a 20 m carriage is a shader cost the 30 fps mobile
     * target on page 15 will not take. The pair in a bay is half a metre
     * apart and pools into one light anyway, so the bay gets one at the
     * spec's 0.60, hung between them.
     */
    const bayLight = new THREE.PointLight(tint(P.warm), lamp * 1.15, 3.1, 1.7);
    bayLight.position.set(cx, 1.33, side * (IZ - 0.42));
    group.add(bayLight);
    lights.push(bayLight);

    /* F07 / ARCH-07 luggage rack, north side only, over each bay's windows */
    if (side === -1) {
      for (const dx of [-WIN_DX, WIN_DX]) {
        const rx = cx + dx;
        const rack = panel(1.5, 0.025, 0.32, rackTex, P.metal, rx, 1.97, -IZ + 0.22, [6, 2]);
        group.add(rack);
        // Brackets and the lip that stops a case sliding off.
        group.add(b(0.04, 0.2, 0.3, P.metal, rx - 0.72, 2.07, -IZ + 0.22));
        group.add(b(0.04, 0.2, 0.3, P.metal, rx + 0.72, 2.07, -IZ + 0.22));
        group.add(b(1.5, 0.05, 0.025, P.metal, rx, 2.0, -IZ + 0.37));
      }
    }

    /* P03 study kits: an open notebook, a pencil and a closed book per anchor */
    for (const sx of [-1, 1]) {
      const ax = cx + sx * 0.17;
      const az = tz - side * 0.12;
      // Non-slip base, then the two leaves of an open notebook.
      group.add(b(0.3, 0.008, 0.21, P.shadow, ax, TABLE_TOP + 0.024, az));
      for (const lx of [-1, 1]) {
        const leaf = b(0.14, 0.012, 0.2, P.paper, ax + lx * 0.075, TABLE_TOP + 0.034, az);
        leaf.rotation.z = -lx * 0.05;
        group.add(leaf);
      }
      group.add(b(0.012, 0.016, 0.2, P.wood, ax, TABLE_TOP + 0.04, az));
      // Ruled lines, so a notebook at zoom is a notebook and not a card.
      const rules: Piece[] = [];
      for (let r = 0; r < 4; r++) {
        rules.push({
          w: 0.1,
          h: 0.002,
          d: 0.004,
          x: ax + sx * 0.075,
          y: TABLE_TOP + 0.041,
          z: az - 0.06 + r * 0.035,
        });
      }
      scatter(group, P.shadow, rules);
      // The pencil, and a closed book squared up beside it.
      const pencil = b(0.015, 0.012, 0.15, P.accent, ax + sx * 0.13, TABLE_TOP + 0.03, az + 0.02);
      pencil.rotation.y = 0.2;
      group.add(pencil);
      group.add(b(0.13, 0.035, 0.19, [P.panel, P.textile, P.wood][index % 3]!, ax - sx * 0.02, TABLE_TOP + 0.04, az - side * 0.22));
      group.add(b(0.115, 0.016, 0.175, P.paper, ax - sx * 0.02, TABLE_TOP + 0.046, az - side * 0.22));
    }

    /* P04 ticket: cream, with the teal stripe and a route code */
    const ticket = b(0.105, 0.004, 0.058, P.paper, cx - 0.02, TABLE_TOP + 0.024, tz - side * 0.3);
    ticket.rotation.y = 0.28;
    group.add(ticket);
    const stripe = b(0.105, 0.005, 0.014, P.textile, cx - 0.02, TABLE_TOP + 0.026, tz - side * 0.285);
    stripe.rotation.y = 0.28;
    group.add(stripe);
  };

  BAYS.forEach((cx, i) => buildBay(cx, -1, ['A', 'B', 'C'][i]!, i));
  BAYS.forEach((cx, i) => buildBay(cx, 1, ['D', 'E', 'F'][i]!, i + 3));

  /* ------------------------ vestibule A: entry ------------------------ */

  {
    const vx = -(VEST_X + IX) / 2;

    // Rubber floor, because a vestibule is where the weather comes in.
    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(IX - VEST_X - 0.1, IZ * 2 - 0.1),
      matte({ color: shade(hex(P.shadow), 0.1) })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(vx, 0.006, 0);
    group.add(mat);
    flat.push(mat);

    // P05: the route map, framed on the partition where you board.
    const map = b(0.05, 0.62, 0.86, P.wood, -VEST_X - 0.06, 1.42, 0.78);
    group.add(map);
    group.add(b(0.03, 0.54, 0.78, P.paper, -VEST_X - 0.1, 1.42, 0.78));
    // The line itself, in the spec's teal, with three stops along it.
    const route: Piece[] = [{ w: 0.012, h: 0.02, d: 0.6, x: -VEST_X - 0.12, y: 1.42, z: 0.78 }];
    scatter(group, P.textile, route);
    for (let i = 0; i < 3; i++) {
      group.add(b(0.014, 0.05, 0.05, P.accent, -VEST_X - 0.125, 1.42, 0.52 + i * 0.26));
    }

    // F10: a waste bin against the A wall.
    group.add(b(0.22, 0.3, 0.22, P.shadow, -9.3, 0.15, -1.3));
    group.add(b(0.24, 0.03, 0.24, P.metal, -9.3, 0.31, -1.3));
    add(-9.3, 0.15, -1.3, 0.24, 0.3, 0.24);

    // P08: the handhold icon by the door, and a grab pole to reach for.
    group.add(b(0.03, 0.16, 0.16, P.accent, -VEST_X - 0.06, 1.62, -0.9));
    group.add(b(0.06, 2.2, 0.06, P.metal, -9.1, 1.1, 0.95));
  }

  /* ------------------- vestibule B: service and staff ----------------- */

  {
    const vx = (VEST_X + IX) / 2;

    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(IX - VEST_X - 0.1, IZ * 2 - 0.1),
      matte({ color: shade(hex(P.shadow), 0.1) })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(vx, 0.006, 0);
    group.add(mat);
    flat.push(mat);

    /* ARCH-08 / F05 service cabinet: 1.0 x 0.48 x 1.0, built in at the wall */
    const cx = 8.9;
    const cz = -IZ + 0.24;
    const body = panel(1.0, 1.0, 0.48, veneerTex, P.wood, cx, 0.5, cz, [2, 2]);
    group.add(body);
    group.add(b(1.04, 0.04, 0.52, P.wood2, cx, 1.02, cz));
    // The tray edge along the worktop, so nothing slides off at a bend.
    group.add(b(1.04, 0.045, 0.02, P.metal, cx, 1.06, cz + 0.25));
    add(cx, 0.5, cz, 1.0, 1.0, 0.48);

    // Two lockable drawers with secure handles, and the insulated recess.
    for (let i = 0; i < 2; i++) {
      const dy = 0.72 - i * 0.3;
      group.add(b(0.44, 0.26, 0.02, shade(hex(P.wood), 0.07), cx - 0.26, dy, cz + 0.25));
      group.add(b(0.18, 0.03, 0.03, P.metal, cx - 0.26, dy, cz + 0.27));
      group.add(b(0.03, 0.03, 0.03, P.metal, cx - 0.12, dy, cz + 0.27));
    }
    group.add(b(0.4, 0.5, 0.04, P.shadow, cx + 0.26, 0.6, cz + 0.24));

    /**
      * P07 thermos: three brushed flasks with cream caps.
      *
      * Standing on the worktop behind the tray edge, not down in the
      * insulated recess. In the recess they were inside the cabinet body
      * and invisible from every angle in the carriage, which is a prop
      * that may as well not exist.
      */
    for (let i = 0; i < 3; i++) {
      const fx = cx + 0.08 + i * 0.14;
      const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10), m(P.metal));
      flask.position.set(fx, 1.17, cz);
      group.add(flask);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.05, 10), m(P.paper));
      cap.position.set(fx, 1.325, cz);
      group.add(cap);
    }

    /* F10 waste bin, under the cabinet */
    group.add(b(0.22, 0.3, 0.22, P.shadow, cx - 0.36, 0.15, cz + 0.42));
    group.add(b(0.24, 0.03, 0.24, P.metal, cx - 0.36, 0.31, cz + 0.42));

    /* F09 trolley: 0.38 x 0.55 x 0.9, parked clear of the aisle */
    {
      const tx = 9.3;
      const tz = 0.95;
      group.add(panel(0.55, 0.06, 0.38, furnitureTex, P.wood2, tx, 0.88, tz, [1, 1]));
      group.add(b(0.57, 0.035, 0.4, P.metal, tx, 0.92, tz));
      group.add(panel(0.5, 0.05, 0.34, furnitureTex, P.wood2, tx, 0.5, tz, [1, 1]));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          group.add(b(0.04, 0.84, 0.04, P.metal, tx + sx * 0.24, 0.44, tz + sz * 0.16));
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), m(P.shadow));
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(tx + sx * 0.24, 0.035, tz + sz * 0.16);
          group.add(wheel);
        }
      }
      group.add(b(0.04, 0.12, 0.42, P.metal, tx - 0.26, 1.0, tz));
      add(tx, 0.45, tz, 0.57, 0.92, 0.4);
    }

    /* F06 staff perch: 0.4 x 0.4 x 0.7, folded down against the partition */
    {
      const px = VEST_X + 0.32;
      const pz = 1.22;
      group.add(b(0.4, 0.06, 0.4, P.textile, px, 0.67, pz));
      group.add(b(0.06, 0.64, 0.06, P.metal, px - 0.16, 0.34, pz));
      group.add(b(0.06, 0.64, 0.06, P.metal, px + 0.16, 0.34, pz));
      add(px, 0.35, pz, 0.4, 0.7, 0.4);
    }

    /* P12 clock: one small analog face, on the partition at B */
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14), m(P.metal));
    clock.rotation.z = Math.PI / 2;
    clock.position.set(VEST_X + 0.07, 1.78, -0.7);
    group.add(clock);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.04, 14), m(P.paper));
    face.rotation.z = Math.PI / 2;
    face.position.set(VEST_X + 0.082, 1.78, -0.7);
    group.add(face);
    scatter(
      group,
      P.shadow,
      [
        { w: 0.012, h: 0.055, d: 0.008, x: VEST_X + 0.1, y: 1.8, z: -0.7 },
        { w: 0.012, h: 0.008, d: 0.038, x: VEST_X + 0.1, y: 1.78, z: -0.68 },
      ]
    );

    // The grab pole, and the handhold icon that goes with it.
    group.add(b(0.06, 2.2, 0.06, P.metal, 9.45, 1.1, -0.55));
    group.add(b(0.03, 0.16, 0.16, P.accent, VEST_X + 0.06, 1.62, 0.9));
  }

  /* ------------------------- P02 luggage ------------------------------ */

  /**
   * Six cases on the north racks, in the spec's rust, tan and teal. These
   * three are named on page 07 beside the asset rather than in the locked
   * sixteen, so they are the palette's accent, secondary textile and main
   * textile — the closest existing role for each, as page 02 requires.
   */
  {
    const caseColors = [P.accent, P.textile2, P.textile];
    BAYS.forEach((cx, bay) => {
      for (const [i, dx] of [-WIN_DX, WIN_DX].entries()) {
        const rx = cx + dx + (i ? 0.2 : -0.2);
        const color = caseColors[(bay + i) % 3]!;
        const w = 0.42 + (i ? 0.08 : 0);
        group.add(b(w, 0.24, 0.3, color, rx, 2.11, -IZ + 0.22));
        // Leather straps over the case, and the strap that secures it down.
        scatter(
          group,
          P.wood,
          [
            { w: 0.03, h: 0.25, d: 0.31, x: rx - w * 0.22, y: 2.11, z: -IZ + 0.22 },
            { w: 0.03, h: 0.25, d: 0.31, x: rx + w * 0.22, y: 2.11, z: -IZ + 0.22 },
          ]
        );
        group.add(b(w + 0.04, 0.025, 0.025, P.metal, rx, 2.235, -IZ + 0.1));
        group.add(b(0.07, 0.04, 0.03, P.metal, rx, 2.0, -IZ + 0.07));
      }
    });
  }

  /* --------------------- P11 journals, and the food ------------------- */

  /**
   * Set dressing, placed from a fixed list rather than at random.
   *
   * Page 07 asks for a seeded arrangement so a returning player sees the
   * same carriage, and page 09 allows one drink and one snack per seat.
   * These are the ones that are there before anybody sits down.
   */
  {
    type Dressing = { bay: number; side: 1 | -1; slot: -1 | 1; kind: string };
    const dressing: Dressing[] = [
      { bay: 0, side: -1, slot: -1, kind: 'milktea' },
      { bay: 1, side: -1, slot: 1, kind: 'coffee' },
      { bay: 2, side: -1, slot: -1, kind: 'croissant' },
      { bay: 0, side: 1, slot: 1, kind: 'journal' },
      { bay: 1, side: 1, slot: -1, kind: 'lemontea' },
      { bay: 2, side: 1, slot: 1, kind: 'muffin' },
      { bay: 1, side: -1, slot: -1, kind: 'journal' },
      { bay: 2, side: 1, slot: -1, kind: 'journal' },
    ];

    for (const d of dressing) {
      const cx = BAYS[d.bay]! + d.slot * 0.17;
      const tz = d.side * TABLE_Z + d.side * 0.26;
      const y = TABLE_TOP + 0.02;

      if (d.kind === 'journal') {
        // P11: brown cover, pale cream page edges, elastic across it.
        group.add(b(0.16, 0.045, 0.22, P.wood, cx, y + 0.022, tz - d.side * 0.46));
        group.add(b(0.145, 0.03, 0.205, P.paper, cx, y + 0.024, tz - d.side * 0.46));
        group.add(b(0.016, 0.05, 0.225, P.shadow, cx + 0.05, y + 0.024, tz - d.side * 0.46));
        continue;
      }

      // Drinks sit in the cup-holder ring; snacks sit on a cream dish.
      const drink: Record<string, [number, number]> = {
        // Food and liquid HEXes off page 09, used only on the item itself.
        milktea: [0xb68b64, 0xfff2d7],
        coffee: [0x49302a, 0x235c65],
        lemontea: [0xd6b36a, 0xb69a65],
      };
      const snack: Record<string, [number, number]> = {
        croissant: [0xc88d48, 0xfff2d7],
        muffin: [0xa86560, 0x5d5277],
      };

      const cup = drink[d.kind];
      if (cup) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.11, 10), m(cup[1]!));
        body.position.set(cx, y + 0.055, tz);
        group.add(body);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.016, 10), m(P.paper));
        lid.position.set(cx, y + 0.118, tz);
        group.add(lid);
        // The liquid, visible at the vent, and the steam off a hot one.
        group.add(b(0.014, 0.008, 0.014, cup[0]!, cx + 0.016, y + 0.125, tz));
        if (d.kind !== 'lemontea') {
          const steam: Piece[] = [];
          for (let i = 0; i < 3; i++) {
            steam.push({ w: 0.012, h: 0.03, d: 0.012, x: cx + 0.016, y: y + 0.16 + i * 0.045, z: tz });
          }
          scatter(group, P.paper, steam);
        }
        continue;
      }

      const food = snack[d.kind];
      if (!food) continue;
      // Dish base #FFF2D7 with the dark edge page 09 gives it.
      group.add(b(0.17, 0.012, 0.13, P.paper, cx, y + 0.006, tz));
      group.add(b(0.18, 0.006, 0.14, P.shadow, cx, y + 0.001, tz));
      if (d.kind === 'croissant') {
        const horn: Piece[] = [
          { w: 0.1, h: 0.045, d: 0.05, x: cx, y: y + 0.035, z: tz },
          { w: 0.04, h: 0.035, d: 0.04, x: cx - 0.055, y: y + 0.03, z: tz + 0.015, ry: 0.5 },
          { w: 0.04, h: 0.035, d: 0.04, x: cx + 0.055, y: y + 0.03, z: tz + 0.015, ry: -0.5 },
        ];
        scatter(group, food[0]!, horn);
      } else {
        const muffin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.06, 10), m(food[0]!));
        muffin.position.set(cx, y + 0.04, tz);
        group.add(muffin);
        scatter(group, food[1]!, [
          { w: 0.012, h: 0.012, d: 0.012, x: cx - 0.02, y: y + 0.068, z: tz },
          { w: 0.012, h: 0.012, d: 0.012, x: cx + 0.018, y: y + 0.066, z: tz + 0.012 },
        ]);
      }
    }
  }

  /* ------------------ P10 the coast, in three bands ------------------- */

  /**
   * The signature effect: the landscape never stops moving.
   *
   * Three bands per side at three distances, each scrolled at its own
   * speed — the fence rips past, the hills drift, the sea barely moves.
   * That difference is the whole illusion; a single moving backdrop reads
   * as a sliding picture, not as travelling.
   *
   * They are unlit on purpose. They are outdoors, under their own overcast
   * sky, and running them through the carriage's warm lamps would tint the
   * sea — which page 13 explicitly forbids.
   */
  {
    const band = (
      tex: THREE.Texture,
      z: number,
      y: number,
      w: number,
      h: number,
      repeat: number,
      speed: number
    ): void => {
      tex.repeat.set(repeat, 1);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      mesh.position.set(0, y, z);
      group.add(mesh);
      flat.push(mesh);
      scrolling.push({ tex, speed, axis: 'x', drift: 0 });
    };

    for (const side of [-1, 1] as const) {
      band(seaTexture(), side * 26, 5.0, 150, 22, 2, 0.012);
      band(hillTexture(), side * 11, 2.2, 90, 11, 3, 0.05);
      band(fenceTexture(), side * 3.4, 0.75, 46, 3.4, 10, 0.34);

      // Rain between the fence and the glass, falling and streaming past.
      const rain = downpourTexture();
      rain.repeat.set(9, 2);
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(44, 4.4),
        new THREE.MeshBasicMaterial({
          map: rain,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sheet.position.set(0, 1.5, side * 2.4);
      group.add(sheet);
      flat.push(sheet);
      scrolling.push({ tex: rain, speed: 0.9, axis: 'y', drift: 0.3 });
    }
  }

  /* --------------------------- the air -------------------------------- */

  const motes = makeDust(44, { x: 19, y: 2.0, z: 2.8 }, P.textile2, 0.05, 0.26);
  group.add(motes);

  /* ---------------------- into the game's units ----------------------- */

  /**
   * Everything above is drawn in the spec's metres. The carriage is set
   * down in the game larger than that — see TRAIN_SCALE for why — and the
   * seats in shared/rooms.ts are already written in the scaled units, so
   * this is where the two meet.
   */
  const root = new THREE.Group();
  group.scale.setScalar(TRAIN_SCALE);
  root.add(group);

  // Two things do not come along with a parent's scale and have to be
  // taken by hand. Colliders are plain world-space boxes that never pass
  // through a transform at all.
  for (const c of colliders) {
    c.min.multiplyScalar(TRAIN_SCALE);
    c.max.multiplyScalar(TRAIN_SCALE);
  }

  // And a point light's reach is a distance in metres, not a transform:
  // scaling moved the lamps apart but left each one lighting the same
  // small sphere, so the carriage went dark between them. The intensity
  // goes up with it, because that is the same falloff curve read at the
  // new radius — anything less and widening the lamps would dim them.
  for (const light of lights) {
    const pl = light as THREE.PointLight;
    pl.distance *= TRAIN_SCALE;
    pl.intensity *= Math.pow(TRAIN_SCALE, pl.decay);
  }

  /* ------------------------------ seats ------------------------------- */

  const seats = placeSeats(root, colliders, LAYOUT, theme.accent);

  applyShadows(root, new Set<THREE.Object3D>([motes, ...flat, ...seats.map((s) => s.marker)]));

  /**
   * The carriage is steady; everything outside it is not.
   *
   * `% 1` rather than letting the offset grow, because a session that runs
   * for an hour would otherwise lose float precision and the bands would
   * start to judder — which the 30-minute endurance check on page 16 is
   * there to catch.
   */
  const tick = (_t: number, dt: number): void => {
    for (const s of scrolling) {
      if (s.axis === 'x') {
        s.tex.offset.x = (s.tex.offset.x + dt * s.speed) % 1;
      } else {
        // Upwards, not down: a fragment samples `uv + offset`, so a
        // feature of the texture sits at uv.y = v - offset.y and raising
        // the offset walks it down the sheet. Subtracting ran the rain
        // and the beads up the window.
        s.tex.offset.y = (s.tex.offset.y + dt * s.speed) % 1;
        if (s.drift) s.tex.offset.x = (s.tex.offset.x + dt * s.drift) % 1;
      }
    }
  };

  return { group: root, colliders, seats, lampShades, lights, dust: motes, shell, tick };
}
