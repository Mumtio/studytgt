import * as THREE from 'three';
import {
  FLOOR_COLORS,
  FLOOR_STYLES,
  MAX_ITEMS,
  MAX_SEATS,
  NAME_MAX,
  OUTSIDES,
  PIECES,
  PIECE_BY_ID,
  ROOM_SIZES,
  SWATCHES,
  TIMES,
  TRIM_COLORS,
  WALL_COLORS,
  WALL_STYLES,
  roomSize,
  sanitizeDesign,
  seatsOf,
  snapWall,
  type CustomDesign,
  type PieceCat,
  type PieceDef,
  type PieceSource,
  type Placed,
} from '../shared/custom';
import { buildPiece } from './pieces';
import { hex, type RoomBuild } from './voxel';

/* ------------------------------------------------------------------ *
 * Build mode: furnishing a custom room.
 *
 * The camera lifts to a three-quarter view over the room. Pick a piece
 * from the tray and it lands in the middle of the view, selected; drag it
 * where it goes, turn it, recolour it. Walls, floor, size and light are on
 * the Room tab. Nothing is saved until Save: Exit throws the edit away.
 *
 * Dragging moves the piece's group directly, which is cheap; letting go
 * commits the change to the design and the room is rebuilt from it, which
 * is what recomputes colliders, seats and lights. The design is the only
 * state: the room on screen is always built from it.
 * ------------------------------------------------------------------ */

export type BuildHost = {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  room: () => RoomBuild;
  design: () => CustomDesign;
  /** Rebuilds the room from this design, without saving it. */
  apply: (design: CustomDesign) => void;
  save: (design: CustomDesign) => Promise<{ ok: boolean; reason?: string; design?: CustomDesign }>;
  /** Hide the study HUD and stop the player; and bring them back. */
  enter: () => void;
  leave: () => void;
  toast: (msg: string) => void;
};

export type BuildMode = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** Moves the camera for this frame; returns what it looks at. */
  updateCamera: (dt: number) => THREE.Vector3;
};

const CATS: { id: PieceCat; name: string }[] = [
  { id: 'seating', name: 'Seats' },
  { id: 'tables', name: 'Tables' },
  { id: 'storage', name: 'Shelves' },
  { id: 'lighting', name: 'Lights' },
  { id: 'plants', name: 'Plants' },
  { id: 'decor', name: 'Decor' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'small', name: 'Tabletop' },
  { id: 'outdoor', name: 'Garden' },
];
const SOURCES: { id: PieceSource | 'all'; name: string }[] = [
  { id: 'all', name: 'All rooms' },
  { id: 'library', name: 'Library' },
  { id: 'park', name: 'Park' },
  { id: 'train', name: 'Train' },
  { id: 'greenhouse', name: 'Greenhouse' },
  { id: 'lodge', name: 'Lodge' },
];
const NICE: Record<string, string> = {
  plaster: 'Plaster', panel: 'Panelled', boards: 'Boards', brick: 'Brick', glass: 'Glass',
  carpet: 'Carpet', stone: 'Stone', tile: 'Tile', grass: 'Grass',
  morning: 'Morning', afternoon: 'Afternoon', golden: 'Golden hour', night: 'Night',
  sunset: 'Sunset', rain: 'Rain', snow: 'Snow',
};

const SNAP = 0.25;
const snap = (v: number): number => Math.round(v / SNAP) * SNAP;
const clone = (d: CustomDesign): CustomDesign => JSON.parse(JSON.stringify(d)) as CustomDesign;

/* ---------------------------- thumbnails ------------------------------ */

/**
 * Small pictures of each piece for the tray, drawn once each by their own
 * little renderer, the way the character creator draws its turntable.
 */
function makeThumbs(): (def: PieceDef) => string {
  const SIZE = 96;
  let renderer: THREE.WebGLRenderer | null = null;
  const cache = new Map<string, string>();
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const key = new THREE.DirectionalLight(0xffe4c4, 2.2);
  key.position.set(3, 5, 4);
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffe4bd, 0x3b2f40, 0.7));
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  return (def) => {
    const hit = cache.get(def.id);
    if (hit) return hit;
    if (!renderer) {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.setSize(SIZE, SIZE);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
      } catch {
        return '';
      }
    }
    const tone = def.tint === 'none' ? 0 : SWATCHES[def.tint][def.tone] ?? 0;
    const built = buildPiece(def.id, tone);
    if (!built) return '';
    const g = built.group;
    scene.add(g);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z, 0.2);
    const dist = r * 2.1;
    cam.position.set(c.x + dist * 0.62, c.y + dist * 0.5, c.z + dist * 0.62);
    cam.lookAt(c);
    renderer.render(scene, cam);
    const url = renderer.domElement.toDataURL('image/png');
    scene.remove(g);
    cache.set(def.id, url);
    return url;
  };
}

/* ------------------------------ the mode ------------------------------ */

export function makeBuildMode(host: BuildHost): BuildMode {
  let open = false;
  let draft: CustomDesign = clone(host.design());
  const undo: string[] = [];
  let selected: string | null = null;
  let tab: 'furniture' | 'room' = 'furniture';
  let cat: PieceCat = 'seating';
  let src: PieceSource | 'all' = 'all';
  const thumb = makeThumbs();

  /* ---- camera ---- */
  const target = new THREE.Vector3();
  let yaw = 0;
  let yawGoal = 0;
  let dist = 16;
  const PITCH = 0.92;

  /* ---- DOM ---- */
  const root = document.createElement('div');
  root.id = 'build';
  root.innerHTML = `
    <div class="bbar panel">
      <span class="btitle">BUILD</span>
      <input id="bName" maxlength="${NAME_MAX}" aria-label="Room name" />
      <button id="bUndo" class="ghost" title="Undo (Ctrl+Z)">Undo</button>
      <button id="bExit" class="ghost" title="Leave without saving">Exit</button>
      <button id="bSave" class="pink" title="Save and publish to everyone in the room">Save</button>
    </div>
    <div class="bside panel">
      <div class="btabs" role="tablist">
        <button id="bTabF" role="tab">Furniture</button>
        <button id="bTabR" role="tab">Room</button>
      </div>
      <div id="bFurn">
        <div id="bCats" class="row-list"></div>
        <div id="bSrcs" class="row-list"></div>
        <div id="bGrid" class="bgrid"></div>
      </div>
      <div id="bRoom"></div>
      <div id="bCount" class="bcount"></div>
    </div>
    <div class="bsel panel">
      <div class="bselname" id="bSelName"></div>
      <div class="bselrow">
        <button id="bRotL" title="Turn left (Shift+R)" aria-label="Turn left">&#10226;</button>
        <button id="bRotR" title="Turn right (R)" aria-label="Turn right">&#10227;</button>
        <button id="bDup" title="Copy (C)">Copy</button>
        <button id="bDel" title="Remove (Delete)">Remove</button>
        <button id="bDone" class="ghost" title="Deselect (Esc)">Done</button>
      </div>
      <div class="bselrow" id="bSwatches"></div>
    </div>
    <div class="bhelp">Drag a piece to move it. Drag the floor to look around. Wheel or pinch to zoom. Q and E turn the view.</div>
  `;
  document.body.appendChild(root);
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => root.querySelector(`#${id}`) as T;
  const elName = $<HTMLInputElement>('bName');
  const elSel = root.querySelector('.bsel') as HTMLElement;

  /* ---- design edits ---- */
  const snapshot = (): void => {
    undo.push(JSON.stringify(draft));
    if (undo.length > 40) undo.shift();
  };
  const commit = (): void => {
    draft = sanitizeDesign(draft);
    host.apply(draft);
    refreshSelection();
    renderCount();
  };
  const itemOf = (id: string | null): Placed | undefined => draft.items.find((i) => i.i === id);
  const nextId = (): string => {
    let n = draft.items.length;
    while (draft.items.some((i) => i.i === `p${n}`)) n++;
    return `p${n}`;
  };

  /** The highest table top under (x, z), for a tabletop piece to sit on. */
  const surfaceAt = (x: number, z: number, except: string | null): number => {
    let top = 0;
    for (const holder of host.room().group.children) {
      const id = holder.userData['item'] as string | undefined;
      if (!id || id === except) continue;
      const it = itemOf(id);
      const def = it && PIECE_BY_ID[it.p];
      if (!def || def.mount !== 'floor') continue;
      const box = new THREE.Box3().setFromObject(holder);
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
      if (box.max.y < 1.8 && box.max.y > top) top = box.max.y;
    }
    return Math.round(top * 1000) / 1000;
  };

  const place = (it: Placed, x: number, z: number): void => {
    const def = PIECE_BY_ID[it.p]!;
    const { w, d } = roomSize(draft.size);
    if (def.mount === 'wall') {
      const s = snapWall(draft.size, x, z);
      it.x = s.x;
      it.z = s.z;
      it.r = s.r;
      return;
    }
    it.x = Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, snap(x)));
    it.z = Math.max(-d / 2 + 0.3, Math.min(d / 2 - 0.3, snap(z)));
    it.y = def.mount === 'surface' ? surfaceAt(it.x, it.z, it.i) : 0;
  };

  const addPiece = (def: PieceDef): void => {
    if (draft.items.length >= MAX_ITEMS) {
      host.toast(`A room holds ${MAX_ITEMS} pieces at most.`);
      return;
    }
    if (def.seats && seatsOf(draft).length + def.seats.length > MAX_SEATS) {
      host.toast(`A room holds ${MAX_SEATS} seats at most.`);
      return;
    }
    snapshot();
    const it: Placed = { i: nextId(), p: def.id, x: 0, z: 0, y: 0, r: 0, c: def.tone };
    draft.items.push(it);
    place(it, target.x, target.z);
    selected = it.i;
    commit();
  };

  /* ---- selection ---- */
  let outline: THREE.BoxHelper | null = null;
  const holderOf = (id: string | null): THREE.Object3D | undefined =>
    id ? host.room().group.children.find((o) => o.userData['item'] === id) : undefined;

  function refreshSelection(): void {
    if (outline) {
      outline.removeFromParent();
      outline.geometry.dispose();
      outline = null;
    }
    const it = itemOf(selected);
    const holder = holderOf(selected);
    if (!it || !holder) {
      selected = null;
      elSel.classList.remove('on');
      return;
    }
    outline = new THREE.BoxHelper(holder, 0xff5fa2);
    (outline.material as THREE.LineBasicMaterial).depthTest = false;
    outline.renderOrder = 999;
    host.room().group.add(outline);
    const def = PIECE_BY_ID[it.p]!;
    $('bSelName').textContent = def.name;
    const sw = $('bSwatches');
    sw.innerHTML = '';
    if (def.tint !== 'none') {
      SWATCHES[def.tint].forEach((c, n) => {
        const btn = document.createElement('button');
        btn.className = `swatch${n === it.c ? ' on' : ''}`;
        btn.style.background = hex(c);
        btn.title = `Colour ${n + 1}`;
        btn.setAttribute('aria-label', `Colour ${n + 1}`);
        btn.onclick = () => {
          snapshot();
          it.c = n;
          commit();
        };
        sw.appendChild(btn);
      });
    }
    elSel.classList.add('on');
  }

  const rotate = (step: number): void => {
    const it = itemOf(selected);
    if (!it || PIECE_BY_ID[it.p]?.mount === 'wall') return;
    snapshot();
    it.r = (it.r + step + 8) % 8;
    commit();
  };
  const remove = (): void => {
    if (!selected) return;
    snapshot();
    draft.items = draft.items.filter((i) => i.i !== selected);
    selected = null;
    commit();
  };
  const duplicate = (): void => {
    const it = itemOf(selected);
    if (!it) return;
    const def = PIECE_BY_ID[it.p]!;
    if (draft.items.length >= MAX_ITEMS) return host.toast(`A room holds ${MAX_ITEMS} pieces at most.`);
    if (def.seats && seatsOf(draft).length + def.seats.length > MAX_SEATS) {
      return host.toast(`A room holds ${MAX_SEATS} seats at most.`);
    }
    snapshot();
    const copy: Placed = { ...it, i: nextId() };
    draft.items.push(copy);
    place(copy, it.x + 1, it.z + 1);
    selected = copy.i;
    commit();
  };

  $('bRotL').onclick = () => rotate(-1);
  $('bRotR').onclick = () => rotate(1);
  $('bDel').onclick = remove;
  $('bDup').onclick = duplicate;
  $('bDone').onclick = () => {
    selected = null;
    refreshSelection();
  };
  $('bUndo').onclick = () => {
    const prev = undo.pop();
    if (!prev) return;
    draft = JSON.parse(prev) as CustomDesign;
    elName.value = draft.name;
    commit();
    renderRoomTab();
  };
  $('bExit').onclick = () => {
    host.apply(host.design());
    close();
  };
  $('bSave').onclick = async () => {
    const btn = $<HTMLButtonElement>('bSave');
    btn.disabled = true;
    btn.textContent = 'Saving';
    draft.name = elName.value.trim() || draft.name;
    try {
      const res = await host.save(sanitizeDesign(draft));
      if (res.ok) {
        host.toast('Saved. Everyone in the room sees it now.');
        close();
      } else {
        host.toast(res.reason ?? 'Could not save.');
      }
    } catch {
      host.toast('Could not save. Check your connection.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save';
    }
  };
  elName.addEventListener('change', () => {
    draft.name = elName.value.trim().slice(0, NAME_MAX) || draft.name;
  });

  /* ---- tray ---- */
  function renderTabs(): void {
    $('bTabF').classList.toggle('on', tab === 'furniture');
    $('bTabR').classList.toggle('on', tab === 'room');
    $('bTabF').setAttribute('aria-selected', String(tab === 'furniture'));
    $('bTabR').setAttribute('aria-selected', String(tab === 'room'));
    $('bFurn').style.display = tab === 'furniture' ? 'block' : 'none';
    $('bRoom').style.display = tab === 'room' ? 'block' : 'none';
  }
  $('bTabF').onclick = () => {
    tab = 'furniture';
    renderTabs();
  };
  $('bTabR').onclick = () => {
    tab = 'room';
    renderTabs();
    renderRoomTab();
  };

  function chips<T extends string>(el: HTMLElement, list: { id: T; name: string }[], on: T, pickIt: (id: T) => void): void {
    el.innerHTML = '';
    for (const c of list) {
      const btn = document.createElement('button');
      btn.textContent = c.name;
      if (c.id === on) btn.classList.add('on');
      btn.onclick = () => pickIt(c.id);
      el.appendChild(btn);
    }
  }

  function renderFurniture(): void {
    chips($('bCats'), CATS, cat, (id) => {
      cat = id;
      renderFurniture();
    });
    chips($('bSrcs'), SOURCES, src, (id) => {
      src = id;
      renderFurniture();
    });
    const grid = $('bGrid');
    grid.innerHTML = '';
    const list = PIECES.filter((p) => p.cat === cat && (src === 'all' || p.src === src));
    if (!list.length) {
      grid.innerHTML = '<div class="bempty">Nothing from this room in this group.</div>';
      return;
    }
    for (const def of list) {
      const btn = document.createElement('button');
      btn.className = 'bcard';
      btn.title = def.seats ? `${def.name} (${def.seats.length} seat${def.seats.length > 1 ? 's' : ''})` : def.name;
      const img = document.createElement('img');
      img.alt = '';
      const label = document.createElement('span');
      label.textContent = def.name;
      btn.append(img, label);
      if (def.seats) {
        const tag = document.createElement('small');
        tag.textContent = `${def.seats.length} seat${def.seats.length > 1 ? 's' : ''}`;
        btn.appendChild(tag);
      }
      btn.onclick = () => addPiece(def);
      grid.appendChild(btn);
      // Drawn after the list is on screen, a few per frame, so opening a
      // tab never stalls on twenty thumbnails at once.
      requestAnimationFrame(() => {
        img.src = thumb(def);
      });
    }
  }

  function renderRoomTab(): void {
    const el = $('bRoom');
    el.innerHTML = '';
    const section = (title: string): HTMLElement => {
      const h = document.createElement('h4');
      h.textContent = title;
      el.appendChild(h);
      const row = document.createElement('div');
      row.className = 'row-list';
      el.appendChild(row);
      return row;
    };
    const set = (fn: () => void): void => {
      snapshot();
      fn();
      commit();
      renderRoomTab();
    };
    const swatchRow = (row: HTMLElement, colors: number[], on: number, apply: (n: number) => void): void => {
      colors.forEach((c, n) => {
        const btn = document.createElement('button');
        btn.className = `swatch${n === on ? ' on' : ''}`;
        btn.style.background = hex(c);
        btn.setAttribute('aria-label', `Colour ${n + 1}`);
        btn.onclick = () => set(() => apply(n));
        row.appendChild(btn);
      });
    };
    chips(section('SIZE'), ROOM_SIZES.map((s) => ({ id: s.id, name: `${s.name} ${s.w}x${s.d}` })), draft.size, (id) =>
      set(() => {
        draft.size = id;
      })
    );
    chips(section('WALLS'), WALL_STYLES.map((s) => ({ id: s, name: NICE[s] ?? s })), draft.wallStyle, (id) =>
      set(() => {
        draft.wallStyle = id;
      })
    );
    swatchRow(section('WALL COLOUR'), WALL_COLORS, draft.wall, (n) => (draft.wall = n));
    swatchRow(section('TRIM'), TRIM_COLORS, draft.trim, (n) => (draft.trim = n));
    chips(section('FLOOR'), FLOOR_STYLES.map((s) => ({ id: s, name: NICE[s] ?? s })), draft.floorStyle, (id) =>
      set(() => {
        draft.floorStyle = id;
      })
    );
    swatchRow(section('FLOOR COLOUR'), FLOOR_COLORS, draft.floor, (n) => (draft.floor = n));
    chips(section('TIME OF DAY'), TIMES.map((s) => ({ id: s, name: NICE[s] ?? s })), draft.time, (id) =>
      set(() => {
        draft.time = id;
      })
    );
    chips(section('OUTSIDE THE WINDOWS'), OUTSIDES.map((s) => ({ id: s, name: NICE[s] ?? s })), draft.outside, (id) =>
      set(() => {
        draft.outside = id;
      })
    );
  }

  function renderCount(): void {
    const seats = seatsOf(draft).length;
    $('bCount').textContent = `${draft.items.length}/${MAX_ITEMS} pieces · ${seats}/${MAX_SEATS} seats`;
  }

  /* ---- pointer ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const pointers = new Map<number, { x: number; y: number }>();
  let mode: 'none' | 'piece' | 'pan' = 'none';
  let moved = 0;
  let grabOff = { x: 0, z: 0 };
  let pinch = 0;

  const toNdc = (e: PointerEvent | WheelEvent): void => {
    const r = host.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, host.camera);
  };
  const floorAt = (e: PointerEvent): THREE.Vector3 | null => {
    toNdc(e);
    return ray.ray.intersectPlane(floorPlane, hitPoint) ? hitPoint.clone() : null;
  };
  const pickPiece = (e: PointerEvent): string | null => {
    toNdc(e);
    const holders = host.room().group.children.filter((o) => o.userData['item']);
    const hits = ray.intersectObjects(holders, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData['item']) o = o.parent;
      if (o) return o.userData['item'] as string;
    }
    return null;
  };

  const onDown = (e: PointerEvent): void => {
    if (!open) return;
    e.stopImmediatePropagation();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    host.canvas.setPointerCapture(e.pointerId);
    moved = 0;
    if (pointers.size === 2) {
      const [a, b2] = [...pointers.values()];
      pinch = Math.hypot(a!.x - b2!.x, a!.y - b2!.y);
      mode = 'pan';
      return;
    }
    const id = pickPiece(e);
    if (id) {
      if (id !== selected) {
        selected = id;
        refreshSelection();
      }
      const it = itemOf(id);
      const p = floorAt(e);
      if (it && p) grabOff = { x: it.x - p.x, z: it.z - p.z };
      mode = 'piece';
      snapshot();
    } else {
      mode = 'pan';
    }
  };
  const onMove = (e: PointerEvent): void => {
    if (!open || !pointers.has(e.pointerId)) return;
    e.stopImmediatePropagation();
    const prev = pointers.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const [a, b2] = [...pointers.values()];
      const d2 = Math.hypot(a!.x - b2!.x, a!.y - b2!.y);
      if (pinch > 0) dist = Math.max(7, Math.min(30, dist * (pinch / d2)));
      pinch = d2;
      return;
    }
    if (mode === 'piece' && selected) {
      const it = itemOf(selected);
      const p = floorAt(e);
      const holder = holderOf(selected);
      if (!it || !p || !holder) return;
      place(it, p.x + grabOff.x, p.z + grabOff.z);
      holder.position.set(it.x, PIECE_BY_ID[it.p]?.mount === 'ceiling' ? holder.position.y : it.y, it.z);
      if (PIECE_BY_ID[it.p]?.mount === 'wall') holder.rotation.y = (it.r * Math.PI) / 4;
      outline?.update();
    } else if (mode === 'pan') {
      const k = dist / 600;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      target.x -= (dx * c + dy * s) * k;
      target.z -= (-dx * s + dy * c) * k;
      const { w, d } = roomSize(draft.size);
      target.x = Math.max(-w / 2, Math.min(w / 2, target.x));
      target.z = Math.max(-d / 2, Math.min(d / 2, target.z));
    }
  };
  const onUp = (e: PointerEvent): void => {
    if (!open || !pointers.has(e.pointerId)) return;
    e.stopImmediatePropagation();
    pointers.delete(e.pointerId);
    if (pointers.size) return;
    if (mode === 'piece') {
      if (moved > 4) commit();
      else undo.pop();
    } else if (mode === 'pan' && moved < 6 && selected) {
      selected = null;
      refreshSelection();
    }
    mode = 'none';
    pinch = 0;
  };
  const onWheel = (e: WheelEvent): void => {
    if (!open) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    dist = Math.max(7, Math.min(30, dist + Math.sign(e.deltaY) * 1.2));
  };
  // Capture phase, so the game's own orbit handlers never see these.
  host.canvas.addEventListener('pointerdown', onDown, true);
  host.canvas.addEventListener('pointermove', onMove, true);
  host.canvas.addEventListener('pointerup', onUp, true);
  host.canvas.addEventListener('pointercancel', onUp, true);
  host.canvas.addEventListener('wheel', onWheel, { capture: true, passive: false });

  const onKey = (e: KeyboardEvent): void => {
    if (!open) return;
    if (document.activeElement === elName) return;
    e.stopImmediatePropagation();
    const k = e.key.toLowerCase();
    if (k === 'r') rotate(e.shiftKey ? -1 : 1);
    else if (k === 'delete' || k === 'backspace') remove();
    else if (k === 'c') duplicate();
    else if (k === 'escape') {
      selected = null;
      refreshSelection();
    } else if (k === 'z' && (e.ctrlKey || e.metaKey)) $('bUndo').click();
    else if (k === 'q') yawGoal += Math.PI / 2;
    else if (k === 'e') yawGoal -= Math.PI / 2;
  };
  window.addEventListener('keydown', onKey, true);

  /* ---- open and close ---- */
  function openMode(): void {
    if (open) return;
    open = true;
    draft = clone(host.design());
    undo.length = 0;
    selected = null;
    elName.value = draft.name;
    target.set(0, 0, 0);
    const { w } = roomSize(draft.size);
    dist = Math.max(10, w * 1.05);
    host.enter();
    root.classList.add('on');
    renderTabs();
    renderFurniture();
    renderRoomTab();
    renderCount();
    refreshSelection();
  }
  function close(): void {
    if (!open) return;
    open = false;
    selected = null;
    refreshSelection();
    root.classList.remove('on');
    host.leave();
  }

  return {
    open: openMode,
    close,
    isOpen: () => open,
    updateCamera(dt: number): THREE.Vector3 {
      yaw += (yawGoal - yaw) * Math.min(1, dt * 8);
      const cp = Math.cos(PITCH);
      host.camera.position.set(
        target.x + Math.sin(yaw) * dist * cp,
        dist * Math.sin(PITCH),
        target.z + Math.cos(yaw) * dist * cp
      );
      host.camera.lookAt(target);
      outline?.update();
      return target;
    },
  };
}
