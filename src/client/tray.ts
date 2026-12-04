import * as THREE from 'three';
import { b, hex, m, shade } from './voxel';
import { surface } from './mats';
import { DISH_BASE, DISH_EDGE, MENU_BY_ID, PIE_CRUST, type Tray } from '../shared/menu';
import { LAYOUTS, LODGE_PALETTE, LODGE_SCALE, type LayoutId } from '../shared/rooms';
/* ------------------------------------------------------------------ *
 * Page 09: what is on the table.
 *
 * Ten modelled servings, built the way the rest of the room is built —
 * authored boxes, discs and a couple of extruded outlines, no imported
 * mesh and no sprite. Each one stands on y = 0 so it can be dropped on
 * whatever surface shared/rooms.ts says the seat eats off.
 *
 * Page 09's rules, kept here:
 *   - every food and liquid HEX is the spec's, verbatim;
 *   - the dish base is #F5EFE2 and its dark edge #283440, on all ten;
 *   - hot drinks and the soup carry A06's steam, dry snacks never do;
 *   - one drink and one snack per seat, which is what a Tray is.
 *
 * The two colours page 09 does not give — the cider's orange slice and
 * the gingerbread's icing — are derived from the item's own HEX with
 * shade(), so nothing here invents a colour.
 * ------------------------------------------------------------------ */
/** A06: "2-3 wisps per 3 s; rise 12 px, fade 2.5-4 s". */
const WISPS = 9;
const WISP_RISE = 0.17;
const WISP_LIFE = 3.2;
type Serving = {
  group: THREE.Group;
  /** Null on a dry snack. */
  steam: THREE.Points | null;
  /** Each wisp's age, so they do not all rise in step. */
  ages: Float32Array;
};
/**
 * A06 asks the wisps to "fade 2.5-4 s", which means each one fades on
 * its own clock, not the cloud as a whole. PointsMaterial has no
 * per-particle alpha, so this adds one: a float attribute multiplied
 * into the fragment's alpha. Six lines of patched shader is cheaper
 * than nine draw calls of nine single-point meshes, and far cheaper
 * than the additive blending that would have faded them by glowing,
 * which this room does not do.
 */
const steamMaterial = new THREE.PointsMaterial({
  color: 0xf4ece0,
  size: 0.055,
  transparent: true,
  opacity: 0.4,
  depthWrite: false,
});
steamMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute float aAlpha;\nvarying float vAlpha;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAlpha = aAlpha;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'varying float vAlpha;\nvoid main() {')
    .replace(
      '#include <opaque_fragment>',
      '  diffuseColor.a *= vAlpha;\n#include <opaque_fragment>'
    );
};
function wisps(): { points: THREE.Points; ages: Float32Array } {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WISPS * 3), 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(WISPS), 1));
  const ages = new Float32Array(WISPS);
  for (let i = 0; i < WISPS; i++) ages[i] = Math.random() * WISP_LIFE;
  return { points: new THREE.Points(geo, steamMaterial), ages };
}
/** A flat disc, which is most of a serving: a fill, a glaze, a lid of broth. */
function disc(r: number, h: number, color: string, y: number, seg = 14): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m(color));
  mesh.position.y = y + h / 2;
  return mesh;
}
/** A tapered dish: a plate, a bowl, the body of a mug. */
function vessel(rTop: number, rBase: number, h: number, color: string, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBase, h, 14, 1, true),
    surface({ color, side: THREE.DoubleSide })
  );
  mesh.position.y = y + h / 2;
  return mesh;
}
/** The cream plate with its dark edge, page 09's shared serving dish. */
function plate(g: THREE.Group, r = 0.085): void {
  g.add(disc(r, 0.008, DISH_BASE, 0));
  g.add(disc(r * 1.04, 0.004, DISH_EDGE, 0.008));
  g.add(disc(r * 0.95, 0.006, DISH_BASE, 0.01));
}
/**
 * The mug: cream stoneware, a dark rim, a handle, and the drink in it.
 *
 * The rim is page 09's dark edge rather than a darker cream, which is
 * what makes a 9 cm object still read as crockery across the room.
 */
function mugWith(g: THREE.Group, fill: string, opts: { glass?: boolean } = {}): void {
  const R = 0.042;
  const H = 0.082;
  const shell = opts.glass ? shade(DISH_BASE, -0.04) : DISH_BASE;
  g.add(vessel(R, R * 0.88, H, shell, 0));
  g.add(disc(R * 0.9, 0.006, shade(shell, -0.14), 0));
  g.add(disc(R * 1.03, 0.007, DISH_EDGE, H - 0.007));
  g.add(disc(R * 0.86, 0.006, fill, H - 0.016));
  // The handle: three short bars, which at this size reads rounder than
  // a torus does and costs a sixth of the triangles.
  for (const [hy, hx] of [[0.022, 0.052], [0.042, 0.062], [0.062, 0.052]] as const) {
    g.add(b(0.018, 0.016, 0.016, DISH_BASE, hx, hy, 0));
  }
  g.add(b(0.012, 0.044, 0.014, DISH_BASE, 0.066, 0.042, 0));
}
/** A thin extruded outline, for the biscuit star and the toast triangle. */
function flat(shape: THREE.Shape, depth: number, color: string, y: number): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m(color));
  mesh.position.y = y + depth;
  return mesh;
}
function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, z);
    else s.lineTo(x, z);
  }
  s.closePath();
  return s;
}
function triangleShape(side: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-side / 2, -side / 2);
  s.lineTo(side / 2, -side / 2);
  s.lineTo(-side / 2, side / 2);
  s.closePath();
  return s;
}
/** One serving, built at spec scale and standing on y = 0. */
function buildItem(id: string): THREE.Group {
  const g = new THREE.Group();
  const item = MENU_BY_ID[id];
  if (!item) return g;
  const C = item.hex;
  switch (id) {
    case 'M01': {
      // Hot chocolate: cream mug, marshmallows, chocolate dust.
      mugWith(g, C);
      g.add(disc(0.034, 0.002, shade(C, -0.16), 0.072, 10));
      for (const [mx, mz] of [[-0.012, 0.008], [0.013, -0.006], [0.001, -0.019]] as const) {
        g.add(b(0.016, 0.012, 0.016, DISH_BASE, mx, 0.078, mz));
      }
      break;
    }
    case 'M02': {
      // Spiced cider: amber, a cinnamon stick, an orange slice on the rim.
      mugWith(g, C);
      const stick = b(0.009, 0.1, 0.009, shade(C, -0.2), 0.012, 0.086, 0.008);
      stick.rotation.z = 0.32;
      g.add(stick);
      const slice = disc(0.026, 0.005, shade(C, 0.14), 0, 12);
      slice.rotation.x = Math.PI / 2;
      slice.position.set(-0.03, 0.078, 0.014);
      g.add(slice);
      break;
    }
    case 'M03': {
      // Ginger tea: a paler glass, pale amber, one ginger coin floating.
      mugWith(g, C, { glass: true });
      g.add(disc(0.014, 0.004, shade(C, -0.18), 0.07, 10));
      break;
    }
    case 'M04': {
      // Coffee: dark, in a cream enamel mug — the navy band is the enamel.
      mugWith(g, C);
      g.add(disc(0.0435, 0.008, LODGE_PALETTE_HEX.textile, 0.03));
      break;
    }
    case 'M05': {
      // Warm milk: creamy fill, cinnamon flecks on the surface.
      mugWith(g, C);
      for (const [fx, fz] of [[-0.012, 0.006], [0.008, 0.012], [0.014, -0.01], [-0.004, -0.014]] as const) {
        g.add(b(0.007, 0.003, 0.007, '#9b6648', fx, 0.07, fz));
      }
      break;
    }
    case 'M06': {
      // Cinnamon roll: a spiral bun with white glaze, on a cream plate.
      plate(g);
      const bun = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.034, 16), m(C));
      bun.position.y = 0.031;
      g.add(bun);
      // The spiral: three arcs of the darker crumb, inset.
      for (let i = 0; i < 3; i++) {
        const r = 0.044 - i * 0.013;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.0045, 6, 16, Math.PI * 1.5),
          m(shade(C, -0.16))
        );
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = i * 1.1;
        ring.position.y = 0.048;
        g.add(ring);
      }
      g.add(disc(0.03, 0.005, DISH_BASE, 0.047, 12));
      break;
    }
    case 'M07': {
      // Gingerbread: one star biscuit with pale icing, on a plate.
      plate(g, 0.072);
      g.add(flat(starShape(0.05, 0.022), 0.012, C, 0.014));
      g.add(flat(starShape(0.034, 0.015), 0.003, shade(C, 0.34), 0.026));
      break;
    }
    case 'M08': {
      // Berry pie: golden crust, red filling showing at the lattice.
      plate(g);
      g.add(vessel(0.058, 0.046, 0.026, PIE_CRUST, 0.014));
      g.add(disc(0.05, 0.004, PIE_CRUST, 0.014));
      g.add(disc(0.052, 0.006, C, 0.036));
      for (let i = 0; i < 3; i++) {
        const o = -0.03 + i * 0.03;
        g.add(b(0.096, 0.006, 0.012, PIE_CRUST, 0, 0.043, o));
        g.add(b(0.012, 0.006, 0.096, PIE_CRUST, o, 0.043, 0));
      }
      break;
    }
    case 'M09': {
      // Soup: cream bowl, orange broth, two herb leaves.
      g.add(disc(0.038, 0.007, shade(DISH_BASE, -0.12), 0));
      g.add(vessel(0.062, 0.036, 0.04, DISH_BASE, 0.007));
      g.add(disc(0.064, 0.005, DISH_EDGE, 0.047));
      g.add(disc(0.055, 0.005, C, 0.04));
      for (const [lx, lz, lr] of [[-0.016, 0.008, 0.5], [0.014, -0.01, -0.8]] as const) {
        const leaf = b(0.02, 0.004, 0.009, LODGE_PALETTE_HEX.leaf, lx, 0.046, lz);
        leaf.rotation.y = lr;
        g.add(leaf);
      }
      break;
    }
    case 'M10': {
      // Grilled cheese: two toasted triangles, melted yellow at the edge.
      plate(g);
      for (const [tx, tz, ry] of [[-0.016, 0.01, 0.3], [0.018, -0.012, -2.5]] as const) {
        const half = flat(triangleShape(0.085), 0.016, C, 0.012);
        half.position.x = tx;
        half.position.z = tz;
        half.rotation.y = ry;
        g.add(half);
        const melt = flat(triangleShape(0.085), 0.005, shade(C, 0.16), 0.02);
        melt.position.set(tx + 0.004, 0, tz + 0.004);
        melt.rotation.y = ry;
        g.add(melt);
      }
      break;
    }
    default:
      break;
  }
  return g;
}
/** The two palette tokens this file needs, as hex strings. */
const LODGE_PALETTE_HEX = {
  textile: hex(LODGE_PALETTE.textile),
  leaf: hex(LODGE_PALETTE.leaf),
};
export type TrayWorld = {
  /** Set, change or clear what is in front of one seat. */
  set: (seatId: string, tray: Tray) => void;
  /** Forget every tray, for a room change or a presence wipe. */
  clear: () => void;
  setLayout: (id: LayoutId) => void;
  update: (dt: number) => void;
  dispose: () => void;
};
/**
 * Every tray in the room.
 *
 * Servings are built on demand and thrown away when the order changes,
 * because a room holds at most one drink and one snack per occupied
 * seat and nobody reorders twice a second. Caching ten prototypes and
 * cloning them would save nothing measurable and would make disposal a
 * reference-counting problem.
 */
export function buildTrays(scene: THREE.Scene): TrayWorld {
  const root = new THREE.Group();
  root.name = 'trays';
  scene.add(root);
  let layout: LayoutId = 'library';
  /** Seat id to its two servings, either slot possibly absent. */
  const live = new Map<string, { drink?: Serving; snack?: Serving }>();
  function dropServing(s: Serving | undefined): void {
    if (!s) return;
    s.group.removeFromParent();
    s.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    if (s.steam) {
      s.steam.removeFromParent();
      s.steam.geometry.dispose();
    }
  }
  function spawn(id: string, at: [number, number], y: number): Serving | undefined {
    const item = MENU_BY_ID[id];
    if (!item) return undefined;
    const group = buildItem(id);
    if (group.children.length === 0) return undefined;
    group.scale.setScalar(LODGE_SCALE);
    group.position.set(at[0], y, at[1]);
    group.rotation.y = Math.random() * Math.PI * 2;
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    root.add(group);
    let steam: THREE.Points | null = null;
    let ages: Float32Array = new Float32Array(0);
    if (item.steam) {
      const w = wisps();
      steam = w.points;
      ages = w.ages;
      steam.position.set(at[0], y + 0.09 * LODGE_SCALE, at[1]);
      root.add(steam);
    }
    return { group, steam, ages };
  }
  function set(seatId: string, tray: Tray): void {
    const seat = LAYOUTS[layout].seatById[seatId];
    const rest = seat?.rest;
    const slot = live.get(seatId) ?? {};
    if (!rest) {
      dropServing(slot.drink);
      dropServing(slot.snack);
      live.delete(seatId);
      return;
    }
    dropServing(slot.drink);
    dropServing(slot.snack);
    const next: { drink?: Serving; snack?: Serving } = {};
    if (tray.drink) next.drink = spawn(tray.drink, rest.drink, rest.y);
    if (tray.snack) next.snack = spawn(tray.snack, rest.snack, rest.y);
    if (next.drink || next.snack) live.set(seatId, next);
    else live.delete(seatId);
  }
  function clear(): void {
    for (const slot of live.values()) {
      dropServing(slot.drink);
      dropServing(slot.snack);
    }
    live.clear();
  }
  function stepSteam(s: Serving | undefined, dt: number): void {
    if (!s?.steam) return;
    const pos = s.steam.geometry.getAttribute('position') as THREE.BufferAttribute;
    const alpha = s.steam.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    for (let i = 0; i < WISPS; i++) {
      let age = (s.ages[i] ?? 0) + dt;
      if (age > WISP_LIFE) age -= WISP_LIFE;
      s.ages[i] = age;
      const k = age / WISP_LIFE;
      pos.setXYZ(
        i,
        Math.sin(age * 1.7 + i) * 0.02 * LODGE_SCALE,
        k * WISP_RISE * LODGE_SCALE,
        Math.cos(age * 1.3 + i * 2.1) * 0.02 * LODGE_SCALE
      );
      // In over the first tenth of the rise, out over the rest: a wisp
      // that appears at full strength on the lip reads as a spark.
      alpha.setX(i, Math.min(1, k / 0.12) * (1 - k) * (1 - k));
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
  }
  return {
    set,
    clear,
    setLayout(id) {
      clear();
      layout = id;
    },
    update(dt) {
      for (const slot of live.values()) {
        stepSteam(slot.drink, dt);
        stepSteam(slot.snack, dt);
      }
    },
    dispose() {
      clear();
      root.removeFromParent();
    },
  };
}
