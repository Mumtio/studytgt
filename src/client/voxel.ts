import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Layout, Seat } from '../shared/rooms';
import { shadingMode, surface } from './mats';

/* ------------------------------------------------------------------ *
 * The pieces every room is made of.
 *
 * Both rooms — the library indoors and the park outside — are boxes of
 * colour with procedurally drawn pixel textures on them, and both need
 * the same seat-marker and standing-spot logic. That shared half lives
 * here so neither room owns it.
 * ------------------------------------------------------------------ */

export const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

export function shade(color: string, amt: number): string {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, amt);
  return `#${c.getHexString()}`;
}

/**
 * The same hue with the saturation taken out of it.
 *
 * `shade` only moves lightness, so darkening a highlight colour leaves it
 * every bit as saturated as it was. Upholstery, paint and anything else
 * covering a lot of surface wants the room's colour at a fraction of its
 * strength, which is this.
 */
export function mute(color: string, satScale: number, lightAmt = 0): string {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s * satScale, Math.max(0, Math.min(1, hsl.l + lightAmt)));
  return `#${c.getHexString()}`;
}

/** Set from the renderer before any room is built. */
let maxAniso = 1;
export function setTextureAnisotropy(n: number): void {
  maxAniso = Math.max(1, Math.min(16, Math.floor(n)));
}

/**
 * A texture drawn into a canvas at load. NearestFilter keeps the pixels
 * square close up; mipmaps and anisotropy stop the distant ground shimmering,
 * which was the flicker.
 */
export function canvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): THREE.Texture {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = maxAniso;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * One shared material per colour, for the thousands of blocks a room is.
 *
 * Keyed by shading mode as well as colour: the library is lit with a physical
 * material and the park with a toon one, and a cache that ignored that would
 * hand the second room the first room's materials.
 */
const matCache = new Map<string, THREE.Material>();
/** The cached ones, so tearing a room down does not dispose them. */
const sharedMats = new Set<THREE.Material>();
export function m(color: THREE.ColorRepresentation): THREE.Material {
  const k = `${shadingMode()}:${String(color)}`;
  let v = matCache.get(k);
  if (!v) {
    v = surface({ color });
    matCache.set(k, v);
    sharedMats.add(v);
  }
  return v;
}

export const unitBox = new THREE.BoxGeometry(1, 1, 1);

/** A coloured box: the unit every piece of furniture is built out of. */
export function b(
  w: number,
  h: number,
  d: number,
  color: THREE.ColorRepresentation,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const mesh = new THREE.Mesh(unitBox, m(color));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * The pink pad drawn on a free seat: a soft square with a bright rim, so it
 * reads as a marker rather than a stain on the cushion.
 */
let seatPad: THREE.Texture | null = null;
function seatPadTexture(): THREE.Texture {
  if (seatPad) return seatPad;
  const S = 32;
  const t = canvasTex(S, (ctx) => {
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(3, 3, S - 6, S - 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, S - 4, 3);
    ctx.fillRect(2, S - 5, S - 4, 3);
    ctx.fillRect(2, 2, 3, S - 4);
    ctx.fillRect(S - 5, 2, 3, S - 4);
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  seatPad = t;
  return t;
}

export type SeatProp = {
  id: string;
  /** Where the avatar's feet go. */
  x: number;
  z: number;
  ry: number;
  /** Height the avatar sits at. */
  seatY: number;
  /**
   * Where you stand to use this seat, and where standing up puts you back.
   * It is a step behind the chair and guaranteed clear of the furniture, so
   * getting out of a seat can never drop you inside a table.
   */
  standX: number;
  standZ: number;
  marker: THREE.Mesh;
};

export type RoomBuild = {
  group: THREE.Group;
  colliders: THREE.Box3[];
  seats: SeatProp[];
  /** Shades that fade when the camera is close enough to be blinded by them. */
  lampShades: THREE.Mesh[];
  /** Lanterns and lamps, dimmed or switched off by the time-of-day preset. */
  lights: THREE.Light[];
  dust: THREE.Points;
  /**
   * Walls, ceiling and everything pinned to them.
   *
   * The camera hides whichever of these is between it and the player, so an
   * indoor room can be looked into from outside. An outdoor room has none
   * and leaves this out.
   */
  shell?: THREE.Object3D[];
  /**
   * The height, in world units, above which a shell piece is overhead
   * structure rather than a wall.
   *
   * The camera groups the shell by which side of the room it is on so it can
   * fade the side it is looking through, and anything above this line is
   * grouped as the ceiling instead. The default of 2.2 suits a room whose
   * walls are one piece from floor to plate. A room with a dado -- the lodge
   * splits its walls at the wainscot -- needs its own line, or the upper
   * band of every wall is swept into the ceiling group and the room loses
   * its top half the moment the lens looks up.
   */
  ceilingY?: number;
  /**
   * Transparent members that fade with the wall they belong to.
   *
   * `shell` cannot hold them. The camera drives a shell piece by writing
   * `material.opacity` and `depthWrite` directly, which forces a mesh to
   * be fully opaque whenever its panel is not fading -- correct for a
   * brick wall, fatal for glass, and it is what once rendered the
   * greenhouse's sixteen metres of glazing as a solid green sheet.
   *
   * So a glazed room lists its panes, its rain and its condensation here
   * instead. Each is matched to the shell panel whose box encloses it and
   * then scaled by that panel's fade, keeping its own authored opacity:
   * a pane at 0.2 fades 0.2 -> 0, never 1 -> 0. Without this the frame of
   * a glass wall dissolves and the glass stays, so looking in from
   * outside still means looking through tint, two layers of rain and a
   * bead sheet -- which reads as the wall never having faded at all.
   *
   * A room that leaves this out is untouched by any of it.
   */
  glaze?: THREE.Mesh[];
  /**
   * Anything in the room that animates itself, called once a frame.
   *
   * Only the train has one — the coast going past, and rain on the glass —
   * and a room without one costs nothing, which is why it is optional
   * rather than an empty function every room has to carry.
   */
  tick?: (t: number, dt: number) => void;
};

/** Matches the player radius in game.ts. */
export const SEAT_CLEARANCE = 0.46;

/**
 * The top of each kind of seat, which is where a sitter's weight goes. These
 * are measured off the furniture, not guessed: a value even a few centimetres
 * low sinks the animal into the cushion. A seat may override its own.
 */
export const SEAT_HEIGHT: Record<string, number> = {
  desk: 0.66,
  chair: 0.66,
  bench: 0.69,
  armchair: 0.7,
  stool: 0.65,
  cushion: 0.2,
  // The train's bays, in that carriage's own scaled metres.
  booth: 0.705,
};

export function colliderAt(
  colliders: THREE.Box3[],
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number
): void {
  colliders.push(
    new THREE.Box3(
      new THREE.Vector3(cx - w / 2, cy - h / 2, cz - d / 2),
      new THREE.Vector3(cx + w / 2, cy + h / 2, cz + d / 2)
    )
  );
}

/**
 * Places the pink square in front of every seat.
 *
 * It marks where you *stand*, not the chair: you walk onto it, press E, and
 * standing up returns you to it. Every collider has to exist by the time this
 * runs, which is what lets it promise the spot is clear.
 */
export function placeSeats(
  group: THREE.Group,
  colliders: THREE.Box3[],
  layout: Layout,
  /** Kept for callers; seat markers are pink in every room now. */
  _accent: number,
  opts: { offsetOf?: (seat: Seat) => { x: number; z: number } } = {}
): SeatProp[] {
  const clearOf = (x: number, z: number): boolean => {
    if (Math.abs(x) > layout.bounds.x || Math.abs(z) > layout.bounds.z) return false;
    for (const box of colliders) {
      if (box.max.y < 0.35) continue;
      const cx = Math.max(box.min.x, Math.min(box.max.x, x));
      const cz = Math.max(box.min.z, Math.min(box.max.z, z));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < SEAT_CLEARANCE * SEAT_CLEARANCE) return false;
    }
    return true;
  };

  const standSpot = (x: number, z: number, ry: number): { x: number; z: number } => {
    // Normally you approach a chair from behind and sit down. A sofa or a
    // window bench has its back to a wall, though, so if behind is blocked
    // the approach is from the front instead.
    const sin = Math.sin(ry);
    const cos = Math.cos(ry);
    const sx = x - sin * 1.3;
    const sz = z - cos * 1.3;
    if (clearOf(sx, sz)) return { x: sx, z: sz };
    const fx = x + sin * 1.6;
    const fz = z + cos * 1.6;
    if (clearOf(fx, fz)) return { x: fx, z: fz };
    // Still nothing: find anywhere clear next to the chair itself.
    //
    // Centred on the seat rather than on the blocked spot behind it, which
    // is the difference between "stand beside this chair" and "stand two
    // metres further into the wall the chair is already against". The
    // train's bays are the case that needs it: a seat has a window behind
    // it and a table in front, so the only approach is sideways from the
    // aisle, as it is in a real carriage.
    for (let r = 0.4; r <= 3.6; r += 0.2) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const tx = x + Math.cos(a) * r;
        const tz = z + Math.sin(a) * r;
        if (clearOf(tx, tz)) return { x: tx, z: tz };
      }
    }
    // Nothing within reach is clear, so fall back to open ground rather than
    // handing back a spot inside a bookcase.
    return { ...layout.fallback };
  };

  const seats: SeatProp[] = [];
  const markerGeo = new THREE.PlaneGeometry(0.6, 0.6);
  const beaconGeo = new THREE.OctahedronGeometry(0.1, 0);
  const markerTex = seatPadTexture();
  for (const seat of layout.seats) {
    // On the cushion, not on the floor nearby.
    //
    // It used to mark the standing spot, which is where you walk to, and
    // that is defensible but it is not what anyone reads it as: a glowing
    // square a metre to the left of a chair does not say "this chair is
    // free". Pink, on the seat, with a beacon hanging over it, because a
    // flat pad on a seat is edge-on from standing height and invisible.
    const mat = new THREE.MeshBasicMaterial({
      map: markerTex,
      color: 0xff5fa2,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const marker = new THREE.Mesh(markerGeo, mat);
    marker.rotation.x = -Math.PI / 2;
    const off = opts.offsetOf?.(seat) ?? { x: 0, z: 0 };
    const px = seat.x + off.x;
    const pz = seat.z + off.z;
    const stand = standSpot(px, pz, seat.ry);
    const seatY = seat.seatY ?? SEAT_HEIGHT[seat.kind] ?? 0.6;
    marker.position.set(px, seatY + 0.04, pz);
    marker.rotation.z = -seat.ry;
    // A child, so hiding or greying the marker takes the beacon with it. In
    // the pad's own axes, after the flat rotation, local +z is world up.
    const beacon = new THREE.Mesh(beaconGeo, mat);
    beacon.position.set(0, 0, 0.62);
    marker.add(beacon);
    group.add(marker);
    seats.push({
      id: seat.id,
      x: px,
      z: pz,
      ry: seat.ry,
      seatY,
      standX: stand.x,
      standZ: stand.z,
      marker,
    });
  }
  return seats;
}

/** Motes in the air: dust indoors, pollen and fireflies outside. */
export function makeDust(
  count: number,
  spread: { x: number; y: number; z: number },
  color: number,
  size: number,
  opacity: number
): THREE.Points {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread.x;
    pos[i * 3 + 1] = 0.6 + Math.random() * spread.y;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
}

/** One piece of scattered detail: a box, optionally turned on the spot. */
export type Piece = {
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
  ry?: number;
  rz?: number;
};

/**
 * Many small things as one mesh.
 *
 * Grass tufts, pebbles, fallen petals, mushrooms: the detail that makes a
 * lawn read as a lawn rather than a green floor. There can be hundreds, and
 * hundreds of meshes would be hundreds of draw calls, so they are merged into
 * one. Its own dark edge is merged in alongside, because the shared outline
 * pass grows a whole mesh about its centre — right for one chair, useless for
 * forty tufts spread over the park.
 */
/**
 * The material every outline is drawn with.
 *
 * `polygonOffset` is the whole trick. The hull sits a centimetre outside the
 * shape, which at a third of the screen's resolution is less than a pixel at
 * any distance: the two surfaces land on the same depth value and the edge
 * comes out as a dotted, flickering line instead of a line. Pushing the hull
 * away from the camera in depth — without moving it in space — lets the real
 * surface win everywhere they overlap, so what is left is a clean rim.
 */
export function inkMaterial(color: THREE.ColorRepresentation): THREE.Material {
  return new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 2.5,
    polygonOffsetUnits: 4,
  });
}

export function scatter(
  parent: THREE.Group,
  color: THREE.ColorRepresentation,
  pieces: Piece[],
  opts: { ink?: number; inkWidth?: number } = {}
): void {
  if (!pieces.length) return;
  const width = opts.inkWidth ?? 0.03;
  const fills: THREE.BufferGeometry[] = [];
  const inks: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const quat = new THREE.Quaternion();

  for (const p of pieces) {
    euler.set(0, p.ry ?? 0, p.rz ?? 0);
    quat.setFromEuler(euler);
    mat4.compose(pos.set(p.x, p.y, p.z), quat, one);
    const fill = new THREE.BoxGeometry(p.w, p.h, p.d);
    fill.applyMatrix4(mat4);
    fills.push(fill.toNonIndexed());
    fill.dispose();
    if (opts.ink === undefined) continue;
    // The inverted hull of a box is just a bigger box.
    const ink = new THREE.BoxGeometry(p.w + width * 2, p.h + width * 2, p.d + width * 2);
    ink.applyMatrix4(mat4);
    inks.push(ink.toNonIndexed());
    ink.dispose();
  }

  const body = mergeGeometries(fills, false);
  for (const g of fills) g.dispose();
  if (body) {
    const mesh = new THREE.Mesh(body, m(color));
    mesh.userData['noOutline'] = true;
    parent.add(mesh);
  }
  if (!inks.length) return;
  const edge = mergeGeometries(inks, false);
  for (const g of inks) g.dispose();
  if (!edge) return;
  const mesh = new THREE.Mesh(edge, inkMaterial(opts.ink ?? 0x3b3036));
  mesh.userData['noOutline'] = true;
  mesh.renderOrder = -1;
  parent.add(mesh);
}

/**
 * Shadows are what stop furniture looking like stickers on the floor. The
 * motes, the seat markers and the glass must not take part: they are
 * transparent or unlit, and casting from them just makes dark smears.
 */
export function applyShadows(group: THREE.Group, noCast: Set<THREE.Object3D>): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material as THREE.Material;
    if (mat instanceof THREE.MeshBasicMaterial) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }
    obj.castShadow = !noCast.has(obj);
    obj.receiveShadow = true;
  });
}

/**
 * Draws a dark edge around every solid in the room.
 *
 * This is the inverted-hull trick: a copy of each shape, grown a few
 * centimetres, drawn inside-out so only the part sticking out past the real
 * shape is visible. That rim is the outline. It is what gives the park its
 * illustrated look — flat colour inside a dark line — rather than the purely
 * shaded blocks the library uses.
 *
 * Every copy is merged into one geometry, so the whole room's outlines cost
 * a single draw call. One per object would have cost a thousand.
 */
export function buildOutlines(
  group: THREE.Group,
  opts: { color: number; width?: number; minSize?: number }
): THREE.Mesh | null {
  const width = opts.width ?? 0.035;
  const minSize = opts.minSize ?? 0.2;
  group.updateMatrixWorld(true);

  const parts: THREE.BufferGeometry[] = [];
  const size = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const box = new THREE.Box3();

  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    // Unlit things are not solids: seat markers, motes, the sky.
    const mat = obj.material as THREE.Material;
    if (mat instanceof THREE.MeshBasicMaterial) return;
    // Glass and water: a hard line around something you can see through
    // reads as a mistake rather than a drawing.
    if (mat.transparent) return;
    if (obj.userData['noOutline']) return;
    const geo = obj.geometry as THREE.BufferGeometry;
    if (!geo.getAttribute('position')) return;

    geo.computeBoundingBox();
    const local = geo.boundingBox!;
    local.getSize(size);
    // World size, so a plank gets the same line weight as a tree.
    const sx = size.x * obj.scale.x;
    const sy = size.y * obj.scale.y;
    const sz = size.z * obj.scale.z;
    const biggest = Math.max(sx, sy, sz);
    if (biggest < minSize) return;
    // Ground planes and water: a frame round the lawn helps nobody.
    if (biggest > 12) return;

    const copy = geo.clone();
    // Grow about the shape's own centre, by the same distance on every axis,
    // so thin boxes do not end up with hairline outlines.
    local.getCenter(centre);
    const pos = copy.getAttribute('position') as THREE.BufferAttribute;
    const grow = (extent: number, scale: number): number =>
      extent < 1e-4 ? 1 : (extent + (width * 2) / Math.max(0.0001, scale)) / extent;
    const gx = grow(size.x, Math.abs(obj.scale.x));
    const gy = grow(size.y, Math.abs(obj.scale.y));
    const gz = grow(size.z, Math.abs(obj.scale.z));
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        centre.x + (pos.getX(i) - centre.x) * gx,
        centre.y + (pos.getY(i) - centre.y) * gy,
        centre.z + (pos.getZ(i) - centre.z) * gz
      );
    }
    copy.applyMatrix4(obj.matrixWorld);
    // Only position survives the merge: the hull is flat colour, so normals
    // and uvs are dead weight on a geometry this size.
    const slim = new THREE.BufferGeometry();
    slim.setAttribute('position', copy.getAttribute('position'));
    if (copy.index) slim.setIndex(copy.index);
    // Everything merged has to agree on indexing, and three warns if asked
    // to un-index something already flat.
    parts.push(slim.index ? slim.toNonIndexed() : slim);
    copy.dispose();
  });

  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) return null;

  box.setFromBufferAttribute(merged.getAttribute('position') as THREE.BufferAttribute);
  const mesh = new THREE.Mesh(merged, inkMaterial(opts.color));
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // It wraps the whole room, so frustum culling it as one object would make
  // every outline vanish the moment the room's centre left the view.
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

/**
 * Gives a room's GPU memory back.
 *
 * Rooms are swapped at runtime — the splash screen cycles through all of
 * them — and removing a group from the scene does not free anything. What is
 * left behind is the per-room half: every drawn canvas texture, every
 * material holding one, the merged outline and detail geometry. The shared
 * unit box and the cached one-colour materials are not this room's to free.
 */
export function disposeRoom(room: RoomBuild): void {
  room.group.traverse((obj) => {
    const geo = (obj as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (geo && geo !== unitBox) geo.dispose();
    const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const one of Array.isArray(mat) ? mat : [mat]) {
      if (sharedMats.has(one)) continue;
      const map = (one as THREE.MeshStandardMaterial).map;
      if (map) map.dispose();
      one.dispose();
    }
  });
}
