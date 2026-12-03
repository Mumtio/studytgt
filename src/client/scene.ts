import * as THREE from 'three';
import type { Theme } from '../shared/rooms';
import { LAYOUTS } from '../shared/rooms';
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
  shade,
  unitBox,
  type RoomBuild,
} from './voxel';

export { disposeRoom, setTextureAnisotropy } from './voxel';
export type { RoomBuild, SeatProp } from './voxel';

const SEATS = LAYOUTS.library.seats;

function woodTexture(theme: Theme): THREE.Texture {
  const base = hex(theme.floor);
  return canvasTex(192, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const plank = s / 4;
    for (let i = 0; i < 4; i++) {
      const y0 = i * plank;
      ctx.fillStyle = shade(base, (i % 2 === 0 ? 1 : -1) * 0.05);
      ctx.fillRect(0, y0, s, plank);

      // long grain, drawn as broken streaks so it reads as timber up close
      for (let k = 0; k < 26; k++) {
        const gy = y0 + 3 + Math.random() * (plank - 6);
        const gx = Math.random() * s;
        const gw = 10 + Math.random() * 46;
        ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.075 : -0.085);
        ctx.fillRect(gx, gy, gw, 1 + (Math.random() > 0.8 ? 1 : 0));
      }
      // the odd knot
      if (Math.random() > 0.45) {
        const kx = Math.random() * s;
        const ky = y0 + plank * 0.5;
        ctx.fillStyle = shade(base, -0.17);
        ctx.fillRect(kx, ky - 2, 5, 4);
        ctx.fillStyle = shade(base, -0.25);
        ctx.fillRect(kx + 1, ky - 1, 3, 2);
      }
      // bevelled edges: a dark seam with a lit lip under it
      ctx.fillStyle = shade(base, -0.3);
      ctx.fillRect(0, y0, s, 2);
      ctx.fillStyle = shade(base, 0.12);
      ctx.fillRect(0, y0 + 2, s, 1);
      // staggered board ends
      const ex = ((i % 2) * s) / 2 + s / 4;
      ctx.fillStyle = shade(base, -0.28);
      ctx.fillRect(ex, y0, 2, plank);
      ctx.fillStyle = shade(base, 0.1);
      ctx.fillRect(ex + 2, y0, 1, plank);
    }
  });
}

function carpetTexture(theme: Theme): THREE.Texture {
  const base = hex(theme.rug);
  return canvasTex(96, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Woven thread, drawn as crossing single-pixel warp and weft. An earlier
    // version alternated 2x2 blocks, which is literally a chessboard and read
    // as one the moment the camera got close.
    for (let y = 0; y < s; y += 2) {
      ctx.fillStyle = shade(base, -0.045);
      ctx.fillRect(0, y, s, 1);
    }
    for (let x = 0; x < s; x += 2) {
      ctx.fillStyle = shade(base, 0.04);
      ctx.fillRect(x, 0, 1, s);
    }
    // Pile is never one flat colour: large soft patches, then individual
    // fibres catching the light.
    for (let k = 0; k < 22; k++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.022 : -0.024);
      const bw = 4 + Math.random() * 12;
      ctx.fillRect(Math.random() * s, Math.random() * s, bw, 2 + Math.random() * 6);
    }
    for (let k = 0; k < 220; k++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.05 : -0.045);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
  });
}

function wallTexture(theme: Theme): THREE.Texture {
  const base = hex(theme.wall);
  return canvasTex(128, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // Plaster tooth only. An earlier version ruled vertical lines down the
    // wall for wallpaper, but with a real key light on it the whole room
    // striped like a barcode, so the wall is now pure noise.
    for (let k = 0; k < 900; k++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.028 : -0.03);
      ctx.fillRect(Math.random() * s, Math.random() * s, 1, 1);
    }
    for (let k = 0; k < 120; k++) {
      ctx.fillStyle = shade(base, Math.random() > 0.5 ? 0.02 : -0.022);
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
}

function booksTexture(): THREE.Texture {
  const spines = [
    '#b5453f', '#3f6fa8', '#d99a3c', '#4f8a4a', '#8a4f8f',
    '#c76a3a', '#3f7f8a', '#a83f6a', '#7a5a3a', '#54557f',
  ];
  return canvasTex(192, (ctx, s) => {
    ctx.fillStyle = '#231a20';
    ctx.fillRect(0, 0, s, s);
    let x = 0;
    while (x < s) {
      const w = 6 + Math.floor(Math.random() * 12);
      const h = s * (0.6 + Math.random() * 0.34);
      const col = spines[Math.floor(Math.random() * spines.length)]!;
      const top = s - h;
      ctx.fillStyle = col;
      ctx.fillRect(x, top, w, h);
      // rounded top, lit edge, shaded edge: the three strokes that make a spine
      ctx.fillStyle = shade(col, 0.22);
      ctx.fillRect(x, top, w, 2);
      ctx.fillRect(x, top, 2, h);
      ctx.fillStyle = shade(col, -0.2);
      ctx.fillRect(x + w - 2, top, 2, h);
      // gold banding where a title would be
      if (w > 8) {
        ctx.fillStyle = Math.random() > 0.5 ? '#e8cf8a' : shade(col, 0.3);
        ctx.fillRect(x + 2, top + 9, w - 5, 2);
        ctx.fillRect(x + 2, top + 15, Math.max(2, w - 8), 1);
        ctx.fillRect(x + 2, top + h - 12, w - 5, 2);
      }
      x += w + 1 + Math.floor(Math.random() * 2);
    }
  });
}

/** The view through the glass: a banded sky plus a silhouette skyline. */
function outsideTexture(theme: Theme): THREE.Texture {
  const [a, b, c] = theme.sky;
  return canvasTex(160, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, hex(c ?? 0x334));
    g.addColorStop(0.55, hex(b ?? 0x889));
    g.addColorStop(1, hex(a ?? 0xffb));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    if (theme.outside === 'night') {
      ctx.fillStyle = '#fff6c8';
      for (let k = 0; k < 150; k++) {
        const sz = Math.random() > 0.88 ? 2 : 1;
        ctx.fillRect(Math.random() * s, Math.random() * s * 0.65, sz, sz);
      }
      ctx.beginPath();
      ctx.arc(s * 0.72, s * 0.2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hex(c ?? 0x334);
      ctx.beginPath();
      ctx.arc(s * 0.67, s * 0.17, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    if (theme.outside === 'sunset') {
      ctx.fillStyle = 'rgba(255,214,140,0.55)';
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.76, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,236,190,0.75)';
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.76, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    if (theme.outside === 'morning') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let k = 0; k < 5; k++) {
        const cy = 14 + Math.random() * 46;
        const cw = 24 + Math.random() * 44;
        ctx.fillRect(Math.random() * s, cy, cw, 5);
        ctx.fillRect(Math.random() * s, cy + 5, cw * 0.6, 4);
      }
    }
    if (theme.outside === 'snow') {
      ctx.fillStyle = '#ffffff';
      for (let k = 0; k < 170; k++) {
        const sz = Math.random() > 0.8 ? 2 : 1;
        ctx.fillRect(Math.random() * s, Math.random() * s, sz, sz);
      }
    }
    if (theme.outside === 'rain') {
      ctx.strokeStyle = 'rgba(220,240,255,0.42)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 110; k++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2, y + 9);
        ctx.stroke();
      }
    }

    // two skyline layers: a hazy far one, a solid near one with lit windows
    ctx.fillStyle = 'rgba(32,24,38,0.42)';
    let fx = 0;
    while (fx < s) {
      const w = 10 + Math.floor(Math.random() * 20);
      const h = 14 + Math.floor(Math.random() * 30);
      ctx.fillRect(fx, s - h, w, h);
      fx += w + 2;
    }
    let x = 0;
    while (x < s) {
      const w = 12 + Math.floor(Math.random() * 20);
      const h = 16 + Math.floor(Math.random() * 42);
      ctx.fillStyle = 'rgba(24,17,28,0.88)';
      ctx.fillRect(x, s - h, w, h);
      for (let wy = s - h + 5; wy < s - 4; wy += 7) {
        for (let wx = x + 3; wx < x + w - 4; wx += 6) {
          if (Math.random() > 0.58) {
            ctx.fillStyle = Math.random() > 0.3 ? 'rgba(255,214,130,0.85)' : 'rgba(150,190,230,0.6)';
            ctx.fillRect(wx, wy, 2, 3);
          }
        }
      }
      x += w + 2;
    }
  });
}

export function buildRoom(theme: Theme): RoomBuild {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const lampShades: THREE.Mesh[] = [];
  const lights: THREE.Light[] = [];
  /**
   * Walls, ceiling and the mouldings pinned to them. The key light stands in
   * for sun through the windows, so if the shell cast shadows the exterior
   * walls would simply black out the whole room and leave one hard diagonal
   * across the back wall. Furniture and people still cast.
   */
  const shell: THREE.Object3D[] = [];

  const wood = hex(theme.wood);
  const wood2 = hex(theme.wood2);
  const wainscot = hex(theme.wainscot);

  const addCollider = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number
  ): void => colliderAt(colliders, cx, cy, cz, w, h, d);

  /* ---- floor ---- */
  const floorTex = woodTexture(theme);
  // One repeat covers 3m across and 1.5m deep, so a board ends up about
  // 1.5m long and 37cm wide instead of the paving slabs it was before.
  floorTex.repeat.set(7, 11);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(21, 16.4),
    surface({ map: floorTex, roughness: 0.62 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // The slab sits clearly below the floor. When these two shared a height the
  // room flickered, so the gap is deliberate.
  const slab = b(21.8, 0.5, 17.2, wood2, 0, -0.33, 0);
  group.add(slab);
  shell.push(slab);

  /* ---- rug ---- */
  const rugTex = carpetTexture(theme);
  // Tight enough that the weave reads as pile rather than as patches.
  rugTex.repeat.set(9, 7);
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 5),
    matte({
      map: rugTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-5.6, 0.02, 5.4);
  group.add(rug);

  const rug2 = rug.clone();
  rug2.position.set(0.6, 0.02, 0);
  rug2.scale.set(1.15, 0.95, 1);
  group.add(rug2);

  /* ---- walls, wainscot, ceiling ---- */
  const wallTex = wallTexture(theme);
  wallTex.repeat.set(6, 1.5);
  const wallMat = matte({ map: wallTex });

  const mkWall = (w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const mesh = new THREE.Mesh(unitBox, wallMat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    group.add(mesh);
    shell.push(mesh);
  };
  // The room was 30 x 24 with a seven-metre ceiling, which is a civic
  // reading hall, not the room upstairs in a bookshop that it is written
  // as. It is 21 x 16.4 now, and five metres up: the furniture is the same
  // furniture, standing closer together.
  mkWall(21, 5, 0.5, 0, 2.5, -8.45);
  mkWall(21, 5, 0.5, 0, 2.5, 8.45);
  mkWall(0.5, 5, 16.4, -10.75, 2.5, 0);
  mkWall(0.5, 5, 16.4, 10.75, 2.5, 0);

  addCollider(0, 2.5, -8.6, 23, 5, 0.9);
  addCollider(0, 2.5, 8.6, 23, 5, 0.9);
  addCollider(-10.9, 2.5, 0, 0.9, 5, 18);
  addCollider(10.9, 2.5, 0, 0.9, 5, 18);

  for (const trim of [
    b(21, 1.3, 0.14, wainscot, 0, 0.65, -8.15),
    b(21, 1.3, 0.14, wainscot, 0, 0.65, 8.15),
    b(0.14, 1.3, 16.4, wainscot, -10.45, 0.65, 0),
    b(0.14, 1.3, 16.4, wainscot, 10.45, 0.65, 0),
    b(21, 0.12, 0.2, wood, 0, 1.33, -8.13),
    b(0.2, 0.12, 16.4, wood, -10.43, 1.33, 0),
    b(0.2, 0.12, 16.4, wood, 10.43, 1.33, 0),
  ]) {
    group.add(trim);
    shell.push(trim);
  }

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(21, 16.4), m(theme.wainscot));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 5;
  group.add(ceil);
  shell.push(ceil);
  for (let x = -8; x <= 8; x += 4) {
    const beam = b(0.4, 0.3, 16.4, wood2, x, 4.8, 0);
    group.add(beam);
    shell.push(beam);
  }

  /* ---- windows on the back wall, above the bench ---- */
  const outTex = outsideTexture(theme);
  const outsideMat = new THREE.MeshBasicMaterial({ map: outTex, toneMapped: false });
  for (const wx of [4.8, 7.4]) {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.2), outsideMat);
    glass.position.set(wx, 2.6, -8.16);
    group.add(glass);
    // frame
    for (const part of [
      b(2.5, 0.2, 0.18, wood, wx, 3.8, -8.1),
      b(2.5, 0.2, 0.18, wood, wx, 1.4, -8.1),
      b(0.2, 2.6, 0.18, wood, wx - 1.15, 2.6, -8.1),
      b(0.2, 2.6, 0.18, wood, wx + 1.15, 2.6, -8.1),
      b(2.3, 0.1, 0.14, wood2, wx, 2.6, -8.08),
      b(0.1, 2.4, 0.14, wood2, wx, 2.6, -8.08),
      b(2.7, 0.14, 0.4, wood, wx, 1.25, -7.95),
    ]) {
      group.add(part);
      shell.push(part);
    }
    shell.push(glass);
  }

  /* ---- bookshelves along the back wall ---- */
  const bookTex = booksTexture();
  const bookMat = surface({ map: bookTex, roughness: 0.86 });
  for (let sx = -9.3; sx < 1.5; sx += 2.4) {
    const h = 3.9;
    group.add(b(2.3, h, 0.7, wood2, sx, h / 2, -7.8));
    group.add(b(2.4, 0.16, 0.8, wood, sx, h, -7.78));
    for (let sy = 0.75; sy < h - 0.2; sy += 0.78) {
      group.add(b(2.2, 0.1, 0.66, wood, sx, sy, -7.76));
      const books = new THREE.Mesh(unitBox, bookMat);
      books.scale.set(2.0, 0.56, 0.42);
      books.position.set(sx + (Math.random() - 0.5) * 0.1, sy + 0.34, -7.64);
      group.add(books);
    }
    addCollider(sx, 2.0, -7.8, 2.4, 3.9, 1.0);
  }

  /* ---- a freestanding shelf to break up the floor ---- */
  for (const sz of [-6.0, -3.2]) {
    group.add(b(0.7, 3.4, 2.6, wood2, -4.7, 1.7, sz));
    const bk = new THREE.Mesh(unitBox, bookMat);
    bk.scale.set(0.42, 0.6, 2.3);
    bk.position.set(-4.5, 1.2, sz);
    group.add(bk);
    const bk2 = bk.clone();
    bk2.position.set(-4.5, 2.3, sz);
    group.add(bk2);
    addCollider(-4.7, 1.7, sz, 1.0, 3.4, 2.8);
  }

  /* ---- reading desks against the left wall ---- */
  for (const seat of SEATS.filter((s) => s.kind === 'desk')) {
    const dx = -9.5;
    const dz = seat.z;
    group.add(b(1.5, 0.18, 2.0, wood, dx, 1.0, dz));
    group.add(b(1.4, 0.5, 0.12, wood2, dx - 0.1, 0.72, dz));
    for (const lz of [dz - 0.85, dz + 0.85]) {
      group.add(b(0.14, 1.0, 0.14, wood2, dx - 0.6, 0.5, lz));
      group.add(b(0.14, 1.0, 0.14, wood2, dx + 0.6, 0.5, lz));
    }
    addCollider(dx, 0.6, dz, 1.7, 1.2, 2.1);

    // desk lamp with a real light
    group.add(b(0.34, 0.08, 0.34, wood2, dx - 0.3, 1.13, dz - 0.6));
    group.add(b(0.08, 0.5, 0.08, wood2, dx - 0.3, 1.4, dz - 0.6));
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.3, 0.3, 6),
      surface({
        color: 0xffd98a,
        emissive: 0x5a3c10,
        emissiveIntensity: 0.45,
        transparent: true,
      })
    );
    lampShade.position.set(dx - 0.3, 1.68, dz - 0.6);
    lampShade.rotation.x = Math.PI;
    group.add(lampShade);
    // Sitting at this desk in first person put the shade about two metres from
    // the eye, so it became a wall of blown-out white. It fades on approach
    // like the pendant shades do.
    lampShades.push(lampShade);
    const bulb = new THREE.PointLight(0xffd9a0, 14, 8, 1.6);
    bulb.position.set(dx - 0.3, 1.5, dz - 0.6);
    group.add(bulb);
    lights.push(bulb);

    // paper and a mug
    group.add(b(0.6, 0.02, 0.8, 0xf7ecd2, dx + 0.25, 1.1, dz));
    group.add(b(0.18, 0.22, 0.18, 0xd0634f, dx + 0.1, 1.2, dz + 0.7));

    // chair
    buildChair(group, seat.x + 0.25, seat.z, seat.ry, wood, wood2);
    addCollider(seat.x + 0.25, 0.4, seat.z, 0.8, 0.9, 0.8);
  }

  // framed pictures above the desks
  for (const pz of [-5.5, -2, 2, 5.5]) {
    const frame = b(0.12, 1.1, 1.5, wood, -10.35, 3.0, pz);
    const art = b(0.06, 0.85, 1.25, 0xd8c79a, -10.26, 3.0, pz);
    group.add(frame, art);
    shell.push(frame, art);
  }

  /* ---- the long shared table ---- */
  // Five metres by 1.8, not ten and a half by 2.9: six people around a
  // table they can hear each other across.
  const tx = 0.6;
  group.add(b(5.0, 0.24, 1.8, wood, tx, 1.0, 0));
  group.add(b(4.6, 0.14, 1.5, wood2, tx, 0.86, 0));
  for (const lx of [tx - 2.1, tx + 2.1]) {
    for (const lz of [-0.6, 0.6]) group.add(b(0.22, 1.0, 0.22, wood2, lx, 0.5, lz));
  }
  addCollider(tx, 0.6, 0, 5.2, 1.25, 1.9);

  // things left on the table
  for (let i = 0; i < 7; i++) {
    const bx = tx - 1.8 + i * 0.6;
    group.add(b(0.55, 0.03, 0.75, 0xf7ecd2, bx, 1.14, (i % 2 ? 1 : -1) * 0.5));
    if (i % 3 === 0) {
      const bk = new THREE.Mesh(unitBox, bookMat);
      bk.scale.set(0.5, 0.12, 0.66);
      bk.position.set(bx + 0.2, 1.19, (i % 2 ? -1 : 1) * 0.42);
      group.add(bk);
    }
  }
  // a little plant in the middle of the table
  buildPlant(group, tx, 1.12, 0, 0.42);

  for (const seat of SEATS.filter((s) => s.kind === 'chair')) {
    buildChair(group, seat.x, seat.z, seat.ry, wood, wood2);
    addCollider(seat.x, 0.4, seat.z, 0.8, 0.9, 0.8);
  }

  /* ---- window bench ---- */
  group.add(b(4.0, 0.5, 1.4, wood, 6.1, 0.3, -7.2));
  group.add(b(4.0, 0.18, 1.3, theme.rug, 6.1, 0.6, -7.2));
  group.add(b(4.0, 0.9, 0.2, wood2, 6.1, 0.95, -7.8));
  for (const bx of [5.3, 6.9]) {
    group.add(b(0.8, 0.26, 0.8, theme.accent, bx, 0.78, -7.2));
  }
  addCollider(6.1, 0.4, -7.2, 4.2, 1.0, 1.5);

  /* ---- round table and stools ---- */
  const rt = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.18, 10), m(theme.wood));
  rt.position.set(8.6, 0.98, -2.6);
  group.add(rt);
  group.add(b(0.24, 1.0, 0.24, wood2, 8.6, 0.5, -2.6));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 8), m(theme.wood2));
  base.position.set(8.6, 0.06, -2.6);
  group.add(base);
  addCollider(8.6, 0.6, -2.6, 2.0, 1.2, 2.0);
  // glass jars, a nod to the apothecary shelf
  for (const [jx, jc] of [
    [8.2, 0xffe07a],
    [9.0, 0x9fe3c0],
  ] as const) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 8), m(jc));
    jar.position.set(jx, 1.22, -2.7);
    group.add(jar);
    group.add(b(0.1, 0.06, 0.1, wood2, jx, 1.4, -2.7));
  }
  for (const seat of SEATS.filter((s) => s.kind === 'stool')) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 8), m(theme.wood));
    top.position.set(seat.x, 0.58, seat.z);
    group.add(top);
    for (const a of [0, 2.1, 4.2]) {
      group.add(
        b(0.1, 0.56, 0.1, wood2, seat.x + Math.cos(a) * 0.22, 0.28, seat.z + Math.sin(a) * 0.22)
      );
    }
  }

  /* ---- armchair ---- */
  const ac = SEATS.find((s) => s.id === 'armchair')!;
  const chairGroup = new THREE.Group();
  chairGroup.position.set(ac.x, 0, ac.z);
  chairGroup.rotation.y = ac.ry;
  chairGroup.add(b(1.3, 0.5, 1.3, theme.accent, 0, 0.3, 0));
  chairGroup.add(b(1.3, 1.1, 0.26, theme.accent, 0, 0.95, -0.55));
  chairGroup.add(b(0.26, 0.5, 1.3, theme.accent, -0.55, 0.75, 0));
  chairGroup.add(b(0.26, 0.5, 1.3, theme.accent, 0.55, 0.75, 0));
  chairGroup.add(b(1.2, 0.2, 1.2, shade(hex(theme.accent), -0.08), 0, 0.6, 0.02));
  for (const [lx, lz] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ] as const) {
    chairGroup.add(b(0.14, 0.14, 0.14, wood2, lx, 0.06, lz));
  }
  group.add(chairGroup);
  addCollider(ac.x, 0.5, ac.z, 1.6, 1.2, 1.6);

  /* ---- floor cushions and a low table ---- */
  for (const seat of SEATS.filter((s) => s.kind === 'cushion')) {
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.2, 7), m(theme.accent));
    cushion.position.set(seat.x, 0.1, seat.z);
    group.add(cushion);
  }
  group.add(b(1.5, 0.14, 1.1, wood, -5.8, 0.4, 5.6));
  for (const [lx, lz] of [
    [-0.6, -0.4],
    [0.6, -0.4],
    [-0.6, 0.4],
    [0.6, 0.4],
  ] as const) {
    group.add(b(0.1, 0.34, 0.1, wood2, -5.8 + lx, 0.2, 5.6 + lz));
  }
  group.add(b(0.22, 0.26, 0.22, 0xd0634f, -6.0, 0.6, 5.6));
  const bkLow = new THREE.Mesh(unitBox, bookMat);
  bkLow.scale.set(0.5, 0.1, 0.62);
  bkLow.position.set(-5.5, 0.52, 5.7);
  group.add(bkLow);

  // There were stairs along the east wall: seven steps, a rail and a run of
  // balusters, climbing to nothing. A staircase with no floor at the top of
  // it is a question the room cannot answer, and it walled off two and a
  // half metres of the east side to ask it.

  /* ---- plants in the corners ---- */
  // Three, not four: the fourth stood where the sofa does now.
  buildPlant(group, -9.3, 0, -6.3, 1.0);
  buildPlant(group, 9.6, 0, -6.0, 0.85);
  buildPlant(group, -2.6, 0, 7.4, 1.0);
  addCollider(-9.3, 0.8, -6.3, 1.6, 1.6, 1.6);
  addCollider(9.6, 0.8, -6.0, 1.4, 1.6, 1.4);
  addCollider(-2.6, 0.8, 7.4, 1.6, 1.6, 1.6);

  // The stacked cases that used to sit beside the sofa are gone: three
  // suitcases nobody owns, in three colours the room does not use.

  /* ---- pendant lamps over the long table ---- */
  for (const lx of [tx - 1.6, tx, tx + 1.6]) {
    group.add(b(0.06, 1.8, 0.06, wood2, lx, 4.1, 0));
    const shadeMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 0.62, 8, 1, true),
      matte({
        color: 0x3a2a36,
        side: THREE.DoubleSide,
        transparent: true,
      })
    );
    shadeMesh.position.set(lx, 2.95, 0);
    shadeMesh.rotation.x = Math.PI;
    group.add(shadeMesh);
    lampShades.push(shadeMesh);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false })
    );
    bulb.position.set(lx, 2.75, 0);
    group.add(bulb);
    const pl = new THREE.PointLight(0xffe2a8, 26, 12, 1.6);
    pl.position.set(lx, 2.6, 0);
    group.add(pl);
    lights.push(pl);
  }

  /* ---- coffee counter on the south wall ---- */
  //
  // The counter stands 0.9 off the back shelf rather than against it. It
  // was flush, which left the barista nowhere to be: she was drawn inside
  // her own counter, chest-deep in it, which is what you notice first when
  // you walk up to be served.
  const bar = 1.0;
  group.add(b(5.0, 0.24, 1.2, wood, bar, 1.06, 6.1));
  group.add(b(4.7, 0.95, 1.0, wood2, bar, 0.52, 6.15));
  group.add(b(5.0, 0.1, 1.26, shade(wood, 0.1), bar, 1.2, 6.1));
  // back shelf, with cups and tins
  group.add(b(5.0, 2.1, 0.34, wood2, bar, 1.05, 7.82));
  for (const sy of [0.78, 1.5]) group.add(b(4.8, 0.1, 0.42, wood, bar, sy, 7.76));
  for (let i = 0; i < 9; i++) {
    const cx = bar - 2.2 + i * 0.55;
    group.add(b(0.22, 0.24, 0.22, i % 2 ? 0xf0ece4 : theme.accent, cx, 0.95, 7.72));
    if (i % 3 === 0) group.add(b(0.3, 0.34, 0.26, 0xb5684a, cx, 1.72, 7.72));
  }
  // the machine, which the barista's steam rises from
  group.add(b(1.3, 0.72, 0.8, 0xb9bec6, 2.8, 1.54, 6.3));
  group.add(b(1.1, 0.14, 0.7, 0x8e949c, 2.8, 1.95, 6.3));
  group.add(b(0.14, 0.3, 0.14, 0x6f757d, 2.8, 1.1, 5.92));
  group.add(b(0.5, 0.06, 0.4, 0x6f757d, 2.8, 1.2, 5.92));
  group.add(b(0.24, 0.26, 0.24, 0xf0ece4, 2.8, 1.33, 5.92));
  // a jar of beans and a cake stand
  group.add(b(0.34, 0.4, 0.34, 0x7a4a2a, -1.0, 1.38, 6.15));
  group.add(b(0.6, 0.06, 0.6, 0xf0ece4, -0.1, 1.21, 6.0));
  group.add(b(0.44, 0.22, 0.44, 0xd98f6a, -0.1, 1.35, 6.0));
  addCollider(bar, 0.7, 6.3, 5.2, 1.5, 1.8);

  /* ---- craft table ---- */
  group.add(b(2.1, 0.2, 1.7, wood, 5.2, 1.0, 3.6));
  group.add(b(1.9, 0.12, 1.5, wood2, 5.2, 0.88, 3.6));
  for (const [lx, lz] of [
    [-0.85, -0.65],
    [0.85, -0.65],
    [-0.85, 0.65],
    [0.85, 0.65],
  ] as const) {
    group.add(b(0.16, 0.9, 0.16, wood2, 5.2 + lx, 0.45, 3.6 + lz));
  }
  // spools, fabric and a half-finished something
  for (let i = 0; i < 4; i++) {
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.22, 8),
      m([0xd0634f, 0x4f8a4a, 0xffcc4d, 0x6fa8d0][i] ?? 0xd0634f)
    );
    spool.position.set(4.7 + i * 0.34, 1.21, 4.15);
    spool.castShadow = true;
    group.add(spool);
  }
  group.add(b(0.7, 0.06, 0.5, theme.accent, 4.8, 1.13, 3.3));
  group.add(b(0.5, 0.08, 0.4, 0xbfe6ef, 5.6, 1.14, 3.2));
  group.add(b(0.26, 0.04, 0.1, 0xcfd8dc, 6.0, 1.12, 3.7));
  addCollider(5.2, 0.6, 3.6, 2.3, 1.3, 1.9);

  /* ---- reading sofa, backed onto the south wall ---- */
  // Upholstery in a muted version of the accent.
  //
  // It was the accent darkened, which keeps all of its saturation: the
  // accent is a highlight colour, meant for a cushion or a seat marker, and
  // three square metres of it read as a neon sofa in a room of browns.
  // Taking most of the saturation out leaves the same hue sitting in the
  // same family as the wood and the wainscot.
  const sofa = mute(hex(theme.accent), 0.34, -0.2);
  const sofaSeat = mute(hex(theme.accent), 0.38, -0.08);
  group.add(b(3.6, 0.5, 1.3, sofa, -8.3, 0.3, 7.2));
  group.add(b(3.4, 0.12, 1.12, sofaSeat, -8.3, 0.63, 7.15));
  group.add(b(3.6, 1.1, 0.3, sofa, -8.3, 0.95, 7.75));
  for (const ax of [-9.95, -6.65]) group.add(b(0.34, 0.52, 1.3, sofa, ax, 0.74, 7.2));
  for (const cx of [-9.1, -7.5]) {
    group.add(b(0.7, 0.2, 0.26, theme.rug, cx, 0.95, 7.62));
  }
  addCollider(-8.3, 0.5, 7.5, 3.8, 1.4, 1.7);

  /* ---- reception desk in the east corner ---- */
  group.add(b(3.4, 0.26, 1.2, wood, 6.5, 1.12, 6.7));
  group.add(b(3.4, 1.1, 0.24, wood2, 6.5, 0.55, 6.16));
  group.add(b(3.0, 0.9, 0.9, wood2, 6.5, 0.45, 6.8));
  group.add(b(3.5, 0.08, 1.26, shade(wood, 0.12), 6.5, 1.27, 6.7));
  // a bell, a ledger, a lamp and a little sign
  group.add(b(0.18, 0.12, 0.18, 0xffcc4d, 7.6, 1.37, 6.6));
  group.add(b(0.6, 0.08, 0.44, 0xf7ecd2, 6.2, 1.35, 6.6));
  group.add(b(0.1, 0.4, 0.1, wood2, 5.3, 1.51, 6.8));
  group.add(b(0.36, 0.16, 0.36, 0xffd98a, 5.3, 1.78, 6.8));
  group.add(b(0.9, 0.5, 0.06, 0xf0dca8, 6.5, 0.8, 6.02));
  addCollider(6.5, 0.7, 6.6, 3.6, 1.5, 1.6);

  /* ---- seat markers ---- */
  // A reading desk is approached from one side, so its sitter stands a
  // quarter unit off the seat's plan position.
  const seats = placeSeats(group, colliders, LAYOUTS.library, theme.accent, {
    offsetOf: (seat) => ({ x: seat.kind === 'desk' ? 0.25 : 0, z: 0 }),
  });

  /* ---- dust in the air ---- */
  const dust = makeDust(90, { x: 20, y: 3.6, z: 15.4 }, 0xffe7b8, 0.045, 0.32);
  group.add(dust);

  applyShadows(
    group,
    new Set<THREE.Object3D>([dust, floor, ceil, ...shell, ...seats.map((sp) => sp.marker)])
  );

  return { group, colliders, seats, lampShades, dust, lights, shell };
}

function buildChair(
  parent: THREE.Group,
  x: number,
  z: number,
  ry: number,
  wood: string,
  wood2: string
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  g.add(b(0.72, 0.12, 0.72, wood, 0, 0.6, 0));
  g.add(b(0.72, 0.85, 0.12, wood, 0, 1.05, -0.3));
  g.add(b(0.6, 0.1, 0.08, wood2, 0, 0.85, -0.28));
  for (const [lx, lz] of [
    [-0.3, -0.3],
    [0.3, -0.3],
    [-0.3, 0.3],
    [0.3, 0.3],
  ] as const) {
    g.add(b(0.1, 0.6, 0.1, wood2, lx, 0.3, lz));
  }
  parent.add(g);
}

/** Faceted low-poly leaves, the shape the reference images used. */
function buildPlant(parent: THREE.Group, x: number, y: number, z: number, scale: number): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.46, 7), m(0xb5684a));
  pot.position.y = 0.23;
  g.add(pot);
  g.add(b(0.78, 0.1, 0.78, 0x8a4f3a, 0, 0.47, 0));

  const greens = [0x4f8a4a, 0x5f9a52, 0x3f7a42];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + Math.random();
    const r = 0.18 + Math.random() * 0.22;
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.22 + Math.random() * 0.14, 0),
      m(greens[i % greens.length]!)
    );
    leaf.position.set(Math.cos(a) * r, 0.62 + Math.random() * 0.55, Math.sin(a) * r);
    leaf.rotation.set(Math.random(), Math.random(), Math.random());
    g.add(leaf);
  }
  parent.add(g);
}
