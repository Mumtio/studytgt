import type { Avatar, LeaderRow, Profile, ShopItem, Slot, Species } from '../shared/types';
import type { Seat } from '../shared/rooms';
import { makeAvatarPreview } from './preview';

export const BODY_COLORS = [
  '#e8a87c', '#c9833f', '#8f6b4a', '#f0ece4', '#d8d0c4',
  '#6f5a4a', '#f7d9a0', '#b5878f', '#8a9fb5', '#9a8fb5',
  '#2f2a30', '#cfd8dc',
];

export const ACCENT_COLORS = [
  '#fff1d0', '#f3dca6', '#ffffff', '#2f2a30', '#ffc2d4',
  '#bfe6ef', '#d6f0c0', '#ffd98a', '#e0b0d0', '#c0b0a0',
];

const SPECIES_LABEL: Record<Species, string> = {
  cat: 'Cat',
  dog: 'Dog',
  panda: 'Panda',
  bunny: 'Bunny',
};

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing element #${id}`);
  return node as T;
}

/* ----------------------------- seat drawer ----------------------------- */

export function renderSeats(
  all: Seat[],
  seats: Record<string, string>,
  me: string,
  onPick: (seatId: string) => void
): void {
  const list = el('seatList');
  list.replaceChildren();
  for (const seat of all) {
    const holder = seats[seat.id];
    const mine = holder === me;
    const btn = document.createElement('button');
    btn.className = 'seat';
    btn.disabled = Boolean(holder) && !mine;
    const label = document.createElement('span');
    label.textContent = seat.label;
    const tag = document.createElement('small');
    tag.textContent = mine ? 'you' : holder ? 'taken' : 'free';
    btn.append(label, tag);
    if (!btn.disabled) btn.addEventListener('click', () => onPick(seat.id));
    list.append(btn);
  }
}

/* ------------------------------ shop drawer ---------------------------- */

export function renderShop(
  shop: ShopItem[],
  profile: Profile,
  onBuy: (itemId: string) => void,
  onEquip: (slot: Slot, itemId: string) => void
): void {
  const list = el('shopList');
  list.replaceChildren();

  const bySlot: Record<Slot, ShopItem[]> = { hat: [], face: [], neck: [] };
  for (const item of shop) bySlot[item.slot].push(item);

  const slotNames: Record<Slot, string> = { hat: 'Hats', face: 'Face', neck: 'Neck' };

  for (const slot of ['hat', 'face', 'neck'] as Slot[]) {
    const head = document.createElement('h3');
    head.textContent = slotNames[slot];
    head.style.marginTop = '10px';
    list.append(head);

    for (const item of bySlot[slot]) {
      const owned = profile.owned.includes(item.id);
      const worn = profile.avatar[slot] === item.id;
      const btn = document.createElement('button');
      btn.className = owned ? 'item owned' : 'item';
      const name = document.createElement('span');
      name.textContent = item.name;
      const price = document.createElement('span');
      price.className = 'price';
      price.textContent = owned ? (worn ? 'wearing' : 'wear it') : `${item.price}c`;
      btn.append(name, price);
      if (owned) {
        btn.addEventListener('click', () => onEquip(slot, worn ? '' : item.id));
      } else {
        btn.disabled = profile.coins < item.price;
        btn.addEventListener('click', () => onBuy(item.id));
      }
      list.append(btn);
    }
  }
}

/* ---------------------------- leaderboard ------------------------------ */

export function renderBoard(rows: LeaderRow[], me: string): void {
  const list = el('boardList');
  list.replaceChildren();
  if (rows.length === 0) {
    const empty = document.createElement('div');
    empty.textContent = 'Nobody has focused here yet. Be first.';
    list.append(empty);
    return;
  }
  rows.forEach((row, i) => {
    const line = document.createElement('div');
    if (row.username === me) line.className = 'me';
    const left = document.createElement('span');
    left.textContent = `${i + 1}. ${row.username}`;
    const right = document.createElement('span');
    right.textContent = `${row.minutes} min`;
    line.append(left, right);
    list.append(line);
  });
}

/* -------------------------- character creator --------------------------- */

export type CreatorHandle = {
  open: (profile: Profile, firstRun: boolean) => void;
  close: () => void;
};

export function makeCreator(opts: {
  /** Read lazily: the catalogue only arrives once /api/init answers. */
  getShop: () => ShopItem[];
  onPreview: (avatar: Avatar) => void;
  onSave: (avatar: Avatar) => void;
}): CreatorHandle {
  const modal = el('mkModal');
  // The turntable is the point of the creator: every click below repaints it,
  // so you are choosing a look you can see rather than a list of words.
  const preview = makeAvatarPreview(el<HTMLCanvasElement>('mkView'));
  let draft: Avatar = {
    species: 'cat',
    body: BODY_COLORS[0]!,
    accent: ACCENT_COLORS[0]!,
    hat: '',
    face: '',
    neck: '',
  };
  let owned: string[] = [];
  let coins = 0;

  /** Single place that both the 3D turntable and the room avatar are told. */
  const change = (next: Avatar): void => {
    draft = next;
    preview.set(draft);
    opts.onPreview(draft);
    paint();
  };

  const paint = (): void => {
    // species
    const sp = el('mkSpecies');
    sp.replaceChildren();
    for (const s of ['cat', 'dog', 'panda', 'bunny'] as Species[]) {
      const btn = document.createElement('button');
      btn.textContent = SPECIES_LABEL[s];
      if (draft.species === s) btn.classList.add('on');
      btn.addEventListener('click', () => change({ ...draft, species: s }));
      sp.append(btn);
    }

    const swatches = (hostId: string, colors: string[], key: 'body' | 'accent'): void => {
      const host = el(hostId);
      host.replaceChildren();
      for (const col of colors) {
        const btn = document.createElement('button');
        btn.className = 'swatch';
        btn.style.background = col;
        btn.title = col;
        if (draft[key] === col) btn.classList.add('on');
        btn.addEventListener('click', () => change({ ...draft, [key]: col }));
        host.append(btn);
      }
    };
    swatches('mkBody', BODY_COLORS, 'body');
    swatches('mkAccent', ACCENT_COLORS, 'accent');

    const slotRow = (hostId: string, slot: Slot): void => {
      const host = el(hostId);
      host.replaceChildren();
      const none = document.createElement('button');
      none.textContent = 'None';
      if (!draft[slot]) none.classList.add('on');
      none.addEventListener('click', () => change({ ...draft, [slot]: '' }));
      host.append(none);

      for (const item of opts.getShop().filter((i) => i.slot === slot)) {
        const has = owned.includes(item.id);
        const btn = document.createElement('button');
        btn.textContent = has ? item.name : `${item.name} · ${item.price}c`;
        if (draft[slot] === item.id) btn.classList.add('on');
        btn.disabled = !has;
        if (!has) btn.title = coins >= item.price ? 'Buy it in the shop' : 'Not enough coins yet';
        btn.addEventListener('click', () => change({ ...draft, [slot]: item.id }));
        host.append(btn);
      }
    };
    slotRow('mkHat', 'hat');
    slotRow('mkFace', 'face');
    slotRow('mkNeck', 'neck');
  };

  el('mkSave').addEventListener('click', () => {
    opts.onSave(draft);
    preview.stop();
    modal.classList.remove('on');
  });
  el('mkCancel').addEventListener('click', () => {
    preview.stop();
    modal.classList.remove('on');
  });

  return {
    open(profile, firstRun) {
      draft = { ...profile.avatar };
      owned = profile.owned;
      coins = profile.coins;
      el('mkTitle').textContent = firstRun ? 'Make your study buddy' : 'Your study buddy';
      el('mkCancel').style.display = firstRun ? 'none' : '';
      paint();
      modal.classList.add('on');
      // Sized from the laid-out element, so it has to come after the modal is
      // actually on screen.
      preview.set(draft);
      preview.start();
    },
    close() {
      preview.stop();
      modal.classList.remove('on');
    },
  };
}
