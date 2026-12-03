/**
 * Photo studio test.
 *
 * Run with: node src/client/studio.test.mjs (after `npm run type-check`).
 *
 * The studio is the one part of the game whose failure is invisible until
 * somebody presses the button: it draws into a 2D canvas, so a bad call or a
 * missing element throws inside a click handler and the screen just sits
 * there. Nothing here renders — the canvas is a recorder — but every frame
 * is drawn, every sticker is stamped, a caption is set and the share path is
 * run, which is enough to catch a drawing call that does not exist and an id
 * the markup does not have.
 */
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./test-resolve.mjs', import.meta.url);

let checks = 0;
const ok = (cond, msg) => {
  checks += 1;
  assert.ok(cond, msg);
};

/* ----------------------------- DOM stub ----------------------------- */

/** A 2D context that remembers what was asked of it. */
function recorder() {
  const ops = [];
  const ctx = new Proxy(
    { canvas: null },
    {
      get(target, prop) {
        if (prop === 'measureText') return (t) => ({ width: String(t).length * 18 });
        if (prop in target) return target[prop];
        return (...args) => {
          ops.push([String(prop), ...args]);
        };
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    }
  );
  return { ctx, ops };
}

function element(tag) {
  const listeners = new Map();
  const node = {
    tagName: tag,
    textContent: '',
    value: '',
    title: '',
    className: '',
    disabled: false,
    children: [],
    style: {},
    width: 0,
    height: 0,
    classList: {
      set: new Set(),
      add(c) {
        this.set.add(c);
      },
      remove(c) {
        this.set.delete(c);
      },
      toggle(c, on) {
        if (on) this.set.add(c);
        else this.set.delete(c);
      },
      contains(c) {
        return this.set.has(c);
      },
    },
    append(...kids) {
      node.children.push(...kids);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    listeners,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }),
    setPointerCapture() {},
    getContext: () => {
      if (!node.rec) node.rec = recorder();
      return node.rec.ctx;
    },
    toDataURL: () => 'data:image/jpeg;base64,AAAA',
    click() {
      node.clicked = true;
    },
  };
  return node;
}

const byId = new Map();
for (const id of [
  'shotCanvas',
  'studio',
  'shotFrames',
  'shotStickers',
  'shotCap',
  'shotSize',
  'shotUndo',
  'shotClear',
  'shotCancel',
  'shotX',
  'shotSave',
  'shotPost',
]) {
  byId.set(id, element(id === 'shotCanvas' ? 'canvas' : 'div'));
}
byId.get('shotSize').value = '130';

globalThis.document = {
  getElementById: (id) => byId.get(id) ?? null,
  createElement: (tag) => element(tag),
};

class FakeImage {
  constructor() {
    this.width = 0;
    this.height = 0;
    this.onload = null;
  }
  set src(value) {
    this._src = value;
    // A landscape frame, which is what a window is: the studio has to crop it.
    this.width = 1280;
    this.height = 720;
    if (this.onload) this.onload();
  }
  get src() {
    return this._src;
  }
}
globalThis.Image = FakeImage;

const { buildStudio } = await import('../../dist/types/client/studio.js');

/* ------------------------------- build ------------------------------ */

const toasts = [];
let shared = null;
const studio = buildStudio({
  canvas: byId.get('shotCanvas'),
  root: byId.get('studio'),
  frameRow: byId.get('shotFrames'),
  stickerRow: byId.get('shotStickers'),
  caption: byId.get('shotCap'),
  size: byId.get('shotSize'),
  toast: (t) => toasts.push(t),
  onShare: async (jpeg, caption) => {
    shared = { jpeg, caption };
    return { ok: true, url: 'https://reddit.com/r/studytgt/comments/abc' };
  },
});

const frames = byId.get('shotFrames').children;
const stickers = byId.get('shotStickers').children;
ok(frames.length === 5, `expected five frames, found ${frames.length}`);
ok(stickers.length === 10, `expected ten stickers, found ${stickers.length}`);
for (const chip of stickers) {
  // Each chip draws its own sticker as its label, so each one has a canvas
  // that was actually drawn into.
  const thumb = chip.children[0];
  ok(thumb && thumb.rec && thumb.rec.ops.length > 0, 'a sticker chip drew nothing');
}

ok(!studio.isOpen(), 'the studio starts open');
studio.open('data:image/jpeg;base64,AAAA');
ok(studio.isOpen(), 'the studio did not open');
ok(byId.get('studio').classList.contains('on'), 'the sheet was not shown');

const canvas = byId.get('shotCanvas');
ok(canvas.width === 900 && canvas.height === 900, 'the photo is not 900 square');
const ops = canvas.rec.ops;
ok(
  ops.some(([op]) => op === 'drawImage'),
  'the captured frame was never drawn'
);

/* --------------------- every frame, every sticker -------------------- */

for (let f = 0; f < frames.length; f++) {
  const before = ops.length;
  frames[f].fire('click');
  ok(ops.length > before, `frame ${f} drew nothing`);
  ok(frames[f].classList.contains('on'), `frame ${f} is not shown as chosen`);
}

for (let i = 0; i < stickers.length; i++) {
  stickers[i].fire('click');
  const before = ops.length;
  // Tap the photo: a place, not a drag, because nothing is there yet.
  canvas.fire('pointerdown', { clientX: 40 + i * 20, clientY: 60 + i * 15, buttons: 1 });
  ok(ops.length > before, `sticker ${i} placed nothing`);
}

// Dragging the last one: grab it where it was put, move it, and the canvas
// has to be redrawn with it somewhere else.
canvas.fire('pointerdown', { clientX: 40 + 9 * 20, clientY: 60 + 9 * 15, buttons: 1, pointerId: 1 });
const beforeDrag = ops.length;
canvas.fire('pointermove', { clientX: 150, clientY: 150, buttons: 1 });
ok(ops.length > beforeDrag, 'dragging a sticker redrew nothing');

// The size slider follows whatever you last touched.
byId.get('shotSize').value = '240';
const beforeSize = ops.length;
byId.get('shotSize').fire('input');
ok(ops.length > beforeSize, 'resizing a sticker redrew nothing');

/* ------------------------ captions and buttons ---------------------- */

for (const text of ['one more page', 'x'.repeat(60)]) {
  byId.get('shotCap').value = text;
  const before = ops.length;
  byId.get('shotCap').fire('input');
  ok(
    ops.slice(before).some(([op]) => op === 'fillText'),
    `the caption "${text.slice(0, 12)}…" was never written`
  );
}

// Every frame again, now that there is a caption: the polaroid writes it in
// its own band and the rest put it on a strip of tape, and both paths run.
for (let f = 0; f < frames.length; f++) {
  const before = ops.length;
  frames[f].fire('click');
  ok(
    ops.slice(before).some(([op]) => op === 'fillText'),
    `frame ${f} lost the caption`
  );
}

byId.get('shotUndo').fire('click');
byId.get('shotClear').fire('click');
byId.get('shotSave').fire('click');
ok(toasts.some((t) => /saved/i.test(t)), 'saving said nothing');

byId.get('shotPost').fire('click');
await new Promise((done) => setTimeout(done, 0));
ok(shared !== null, 'posting never called the share hook');
ok(shared.jpeg.startsWith('data:image/'), 'what was posted is not an image');
ok(shared.caption.length > 0, 'the caption was not posted with the photo');
ok(!studio.isOpen(), 'the studio stayed open after posting');

byId.get('studio').classList.add('on');
studio.open('data:image/jpeg;base64,AAAA');
byId.get('shotX').fire('click');
ok(!studio.isOpen(), 'the close button did not close the studio');

console.log(`studio ok: ${checks} checks`);
