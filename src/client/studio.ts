/* ------------------------------------------------------------------ *
 * The photo studio.
 *
 * You press the camera at the bottom of the screen, the game hands this
 * the frame it just drew, and this turns it into something worth
 * posting: a square crop, a frame round it, stickers wherever you tap,
 * and a caption. Then it either saves to your device or goes up as a
 * post in the subreddit.
 *
 * Everything is drawn into one 2D canvas at a fixed 900 by 900, so what
 * gets posted is the same picture whatever size screen took it. The
 * frames and the stickers are drawn in code for the same reason the
 * rooms are: no image files to ship, and they stay sharp.
 * ------------------------------------------------------------------ */

export type ShareResult = { ok: boolean; url?: string; reason?: string };

export type Studio = {
  /** Hands the studio a captured frame, as a data URL, and opens it. */
  open(shot: string): void;
  close(): void;
  isOpen(): boolean;
};

const SIZE = 900;

type Pad = { l: number; t: number; r: number; b: number };
type Frame = {
  id: string;
  name: string;
  pad: Pad;
  /** Drawn over the photo, inside the padding it reserved. */
  draw(ctx: CanvasRenderingContext2D): void;
  /** Where the caption goes, or null to put it on a label over the photo. */
  band?: { y: number; color: string };
};

const CREAM = '#fff6e2';
const INK = '#3b2f33';
const ROSE = '#d88e92';
const BLUSH = '#f1c2c0';
const MINT = '#c8dfd5';
const BUTTER = '#efd39b';
const SAGE = '#a6b99b';

/** A rounded rectangle path, which the 2D context only has on newer browsers. */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** The border of a frame: everything outside the photo's rectangle. */
function border(ctx: CanvasRenderingContext2D, pad: Pad, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SIZE, pad.t);
  ctx.fillRect(0, SIZE - pad.b, SIZE, pad.b);
  ctx.fillRect(0, 0, pad.l, SIZE);
  ctx.fillRect(SIZE - pad.r, 0, pad.r, SIZE);
}

function hairline(ctx: CanvasRenderingContext2D, pad: Pad, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(pad.l - 2, pad.t - 2, SIZE - pad.l - pad.r + 4, SIZE - pad.t - pad.b + 4);
}

const FRAMES: Frame[] = [
  {
    id: 'none',
    name: 'None',
    pad: { l: 0, t: 0, r: 0, b: 0 },
    draw() {
      /* the photo, on its own */
    },
  },
  {
    id: 'cream',
    name: 'Cream',
    pad: { l: 48, t: 48, r: 48, b: 48 },
    draw(ctx) {
      border(ctx, { l: 48, t: 48, r: 48, b: 48 }, CREAM);
      hairline(ctx, { l: 48, t: 48, r: 48, b: 48 }, ROSE);
      // Corner stitches, so a plain border still has something to look at.
      ctx.fillStyle = ROSE;
      for (const [cx, cy] of [
        [24, 24],
        [SIZE - 24, 24],
        [24, SIZE - 24],
        [SIZE - 24, SIZE - 24],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    pad: { l: 42, t: 42, r: 42, b: 150 },
    band: { y: SIZE - 95, color: INK },
    draw(ctx) {
      border(ctx, { l: 42, t: 42, r: 42, b: 150 }, '#fffaf0');
      hairline(ctx, { l: 42, t: 42, r: 42, b: 150 }, '#e3d6c4');
      // A strip of tape at the top, the way one gets stuck in a notebook.
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = BUTTER;
      ctx.translate(SIZE / 2, 20);
      ctx.rotate(-0.04);
      ctx.fillRect(-120, -14, 240, 28);
      ctx.restore();
    },
  },
  {
    id: 'lace',
    name: 'Lace',
    pad: { l: 56, t: 56, r: 56, b: 56 },
    draw(ctx) {
      const pad: Pad = { l: 56, t: 56, r: 56, b: 56 };
      border(ctx, pad, BLUSH);
      // Scallops all the way round, then a dot in each one.
      const step = 56;
      ctx.fillStyle = BLUSH;
      for (let i = 0; i < SIZE / step; i++) {
        const c = i * step + step / 2;
        for (const [x, y] of [
          [c, pad.t],
          [c, SIZE - pad.b],
          [pad.l, c],
          [SIZE - pad.r, c],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x, y, step * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = CREAM;
      for (let i = 0; i < SIZE / step; i++) {
        const c = i * step + step / 2;
        for (const [x, y] of [
          [c, 26],
          [c, SIZE - 26],
          [26, c],
          [SIZE - 26, c],
        ] as const) {
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      hairline(ctx, pad, CREAM);
    },
  },
  {
    id: 'bunting',
    name: 'Bunting',
    pad: { l: 44, t: 96, r: 44, b: 44 },
    draw(ctx) {
      const pad: Pad = { l: 44, t: 96, r: 44, b: 44 };
      border(ctx, pad, CREAM);
      hairline(ctx, pad, SAGE);
      // The cord, with a little sag, and a flag hanging off every dip.
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(10, 26);
      ctx.quadraticCurveTo(SIZE / 2, 62, SIZE - 10, 26);
      ctx.stroke();
      const flags = [ROSE, MINT, BUTTER, BLUSH, SAGE, ROSE, MINT];
      for (let i = 0; i < flags.length; i++) {
        const t = (i + 0.5) / flags.length;
        const x = 10 + (SIZE - 20) * t;
        // The quadratic's height at t, which is where the flag hangs from.
        const y = 26 * (1 - t) * (1 - t) + 62 * 2 * t * (1 - t) + 26 * t * t;
        ctx.fillStyle = flags[i]!;
        ctx.beginPath();
        ctx.moveTo(x - 24, y);
        ctx.lineTo(x + 24, y);
        ctx.lineTo(x, y + 46);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    },
  },
];

/* ------------------------------ stickers ---------------------------- */

type StickerKind =
  | 'heart'
  | 'star'
  | 'sparkle'
  | 'bow'
  | 'flower'
  | 'cat'
  | 'cup'
  | 'bun'
  | 'cake'
  | 'moon';

const STICKERS: StickerKind[] = [
  'heart',
  'star',
  'sparkle',
  'bow',
  'flower',
  'cat',
  'cup',
  'bun',
  'cake',
  'moon',
];

/**
 * Each sticker draws itself inside a 100 by 100 box centred on the origin,
 * so one scale puts it on the photo at any size. Filled, then outlined in
 * cream and ink — the same flat-colour-inside-a-line the rooms are drawn
 * with, which is what keeps a sticker legible over a busy photo.
 */
function drawSticker(ctx: CanvasRenderingContext2D, kind: StickerKind): void {
  const ring = (path: () => void, fill: string): void => {
    path();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  };

  const poly = (pts: [number, number][]): (() => void) => () => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };

  switch (kind) {
    case 'heart':
      ring(() => {
        ctx.beginPath();
        ctx.moveTo(0, 42);
        ctx.bezierCurveTo(-56, 4, -40, -44, 0, -16);
        ctx.bezierCurveTo(40, -44, 56, 4, 0, 42);
        ctx.closePath();
      }, ROSE);
      break;
    case 'star': {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 20 : 46;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      ring(poly(pts), BUTTER);
      break;
    }
    case 'sparkle':
      ring(
        poly([
          [0, -48],
          [11, -11],
          [48, 0],
          [11, 11],
          [0, 48],
          [-11, 11],
          [-48, 0],
          [-11, -11],
        ]),
        '#fff0b8'
      );
      break;
    case 'bow':
      ring(
        poly([
          [-46, -26],
          [-10, 0],
          [-46, 26],
        ]),
        BLUSH
      );
      ring(
        poly([
          [46, -26],
          [10, 0],
          [46, 26],
        ]),
        BLUSH
      );
      ring(() => {
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
      }, ROSE);
      break;
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ring(() => {
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 24, Math.sin(a) * 24, 20, 0, Math.PI * 2);
        }, BLUSH);
      }
      ring(() => {
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
      }, BUTTER);
      break;
    case 'cat':
      ring(
        poly([
          [-34, -14],
          [-30, -48],
          [-6, -28],
        ]),
        '#f4ece0'
      );
      ring(
        poly([
          [34, -14],
          [30, -48],
          [6, -28],
        ]),
        '#f4ece0'
      );
      ring(() => {
        ctx.beginPath();
        ctx.arc(0, 2, 38, 0, Math.PI * 2);
      }, '#f4ece0');
      ctx.fillStyle = INK;
      for (const ex of [-14, 14]) {
        ctx.beginPath();
        ctx.arc(ex, -4, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, 12);
      ctx.quadraticCurveTo(0, 19, 8, 12);
      ctx.stroke();
      ctx.fillStyle = ROSE;
      ctx.beginPath();
      ctx.arc(0, 8, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'cup':
      ring(() => {
        ctx.beginPath();
        ctx.arc(34, 6, 16, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
      }, CREAM);
      ring(() => roundRect(ctx, -40, -14, 74, 48, 12), CREAM);
      ctx.fillStyle = '#8a5a3b';
      roundRect(ctx, -32, -8, 58, 14, 6);
      ctx.fill();
      // Two curls of steam.
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 8;
      for (const sx of [-16, 8]) {
        ctx.beginPath();
        ctx.moveTo(sx, -24);
        ctx.quadraticCurveTo(sx + 12, -36, sx, -48);
        ctx.stroke();
      }
      break;
    case 'bun':
      ring(() => {
        ctx.beginPath();
        ctx.ellipse(0, 6, 46, 30, 0, 0, Math.PI * 2);
      }, '#d7a367');
      ctx.strokeStyle = '#b1824d';
      ctx.lineWidth = 5;
      for (const sx of [-20, 0, 20]) {
        ctx.beginPath();
        ctx.moveTo(sx - 8, -10);
        ctx.quadraticCurveTo(sx, 8, sx - 8, 24);
        ctx.stroke();
      }
      break;
    case 'cake':
      ring(
        poly([
          [-30, 4],
          [30, 4],
          [22, 44],
          [-22, 44],
        ]),
        BUTTER
      );
      ring(() => {
        ctx.beginPath();
        ctx.arc(-16, -2, 18, 0, Math.PI * 2);
        ctx.arc(2, -12, 20, 0, Math.PI * 2);
        ctx.arc(20, -2, 18, 0, Math.PI * 2);
      }, '#fff1e4');
      ring(() => {
        ctx.beginPath();
        ctx.arc(2, -34, 10, 0, Math.PI * 2);
      }, ROSE);
      break;
    case 'moon':
      ring(() => {
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0.6, Math.PI * 2 - 0.6);
        ctx.arc(16, 0, 38, Math.PI * 2 - 0.9, 0.9, true);
        ctx.closePath();
      }, '#ffe9a8');
      break;
  }
}

type Placed = { kind: StickerKind; x: number; y: number; size: number };

export function buildStudio(opts: {
  canvas: HTMLCanvasElement;
  root: HTMLElement;
  frameRow: HTMLElement;
  stickerRow: HTMLElement;
  caption: HTMLInputElement;
  size: HTMLInputElement;
  onShare: (jpeg: string, caption: string) => Promise<ShareResult>;
  toast: (text: string) => void;
}): Studio {
  const ctx = opts.canvas.getContext('2d')!;
  opts.canvas.width = SIZE;
  opts.canvas.height = SIZE;

  let shot: HTMLImageElement | null = null;
  let frame = 1;
  let placed: Placed[] = [];
  let held = -1;
  let pending: StickerKind | null = null;
  let open = false;
  let busy = false;

  /* ---- the frame and sticker palettes ---- */

  const frameButtons: HTMLButtonElement[] = [];
  FRAMES.forEach((f, i) => {
    const btn = document.createElement('button');
    btn.textContent = f.name;
    btn.className = 'chip';
    btn.addEventListener('click', () => {
      frame = i;
      paintChips();
      redraw();
    });
    opts.frameRow.append(btn);
    frameButtons.push(btn);
  });

  function paintChips(): void {
    frameButtons.forEach((btn, i) => btn.classList.toggle('on', i === frame));
    stickerButtons.forEach((btn, i) =>
      btn.classList.toggle('on', STICKERS[i] === pending)
    );
  }

  const stickerButtons: HTMLButtonElement[] = [];
  for (const kind of STICKERS) {
    const btn = document.createElement('button');
    btn.className = 'chip sticker';
    btn.title = kind;
    // Each chip is the sticker itself, drawn small: a row of words would
    // not tell you what you are about to stamp on your photo.
    const thumb = document.createElement('canvas');
    thumb.width = 44;
    thumb.height = 44;
    const tctx = thumb.getContext('2d')!;
    tctx.translate(22, 22);
    tctx.scale(0.4, 0.4);
    drawSticker(tctx, kind);
    btn.append(thumb);
    btn.addEventListener('click', () => {
      pending = pending === kind ? null : kind;
      paintChips();
    });
    opts.stickerRow.append(btn);
    stickerButtons.push(btn);
  }

  /* ---- drawing ---- */

  function redraw(): void {
    const f = FRAMES[frame]!;
    ctx.save();
    ctx.fillStyle = '#1b1620';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // The photo, centre-cropped square and fitted inside the frame.
    if (shot && shot.width > 0) {
      const side = Math.min(shot.width, shot.height);
      const sx = (shot.width - side) / 2;
      const sy = (shot.height - side) / 2;
      ctx.drawImage(
        shot,
        sx,
        sy,
        side,
        side,
        f.pad.l,
        f.pad.t,
        SIZE - f.pad.l - f.pad.r,
        SIZE - f.pad.t - f.pad.b
      );
    }

    f.draw(ctx);

    // Stickers over the frame, so one can hang off the edge of the picture.
    for (const s of placed) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.size / 100, s.size / 100);
      drawSticker(ctx, s.kind);
      ctx.restore();
    }

    const text = opts.caption.value.trim();
    if (text) drawCaption(text, f);
    ctx.restore();
  }

  function drawCaption(text: string, f: Frame): void {
    const max = SIZE - 150;
    let size = 40;
    ctx.font = `700 ${size}px ui-monospace, "Courier New", monospace`;
    while (ctx.measureText(text).width > max && size > 20) {
      size -= 2;
      ctx.font = `700 ${size}px ui-monospace, "Courier New", monospace`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (f.band) {
      ctx.fillStyle = f.band.color;
      ctx.fillText(text, SIZE / 2, f.band.y);
      return;
    }
    // No band to write in, so the caption gets a strip of tape to sit on.
    const w = ctx.measureText(text).width + 56;
    const y = SIZE - Math.max(f.pad.b, 40) - 46;
    ctx.save();
    ctx.translate(SIZE / 2, y);
    ctx.rotate(-0.012);
    ctx.fillStyle = CREAM;
    roundRect(ctx, -w / 2, -34, w, 68, 10);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(text, 0, 2);
    ctx.restore();
  }

  /* ---- placing and moving stickers ---- */

  const at = (e: PointerEvent): { x: number; y: number } => {
    const r = opts.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * SIZE,
      y: ((e.clientY - r.top) / r.height) * SIZE,
    };
  };

  const hit = (x: number, y: number): number => {
    for (let i = placed.length - 1; i >= 0; i--) {
      const s = placed[i]!;
      if (Math.hypot(x - s.x, y - s.y) < s.size * 0.55) return i;
    }
    return -1;
  };

  opts.canvas.addEventListener('pointerdown', (e) => {
    const p = at(e);
    const found = hit(p.x, p.y);
    if (pending && found < 0) {
      placed.push({ kind: pending, x: p.x, y: p.y, size: Number(opts.size.value) });
      held = placed.length - 1;
      redraw();
      return;
    }
    if (found < 0) return;
    held = found;
    // The one you grabbed comes to the top, and the size slider follows it.
    const s = placed.splice(found, 1)[0]!;
    placed.push(s);
    held = placed.length - 1;
    opts.size.value = String(s.size);
    opts.canvas.setPointerCapture(e.pointerId);
    redraw();
  });

  opts.canvas.addEventListener('pointermove', (e) => {
    if (held < 0 || e.buttons === 0) return;
    const p = at(e);
    const s = placed[held];
    if (!s) return;
    s.x = p.x;
    s.y = p.y;
    redraw();
  });

  opts.size.addEventListener('input', () => {
    const s = placed[held];
    if (!s) return;
    s.size = Number(opts.size.value);
    redraw();
  });

  opts.caption.addEventListener('input', redraw);

  /* ---- the buttons along the bottom ---- */

  const button = (id: string, fn: () => void): void => {
    const el = document.getElementById(id);
    el?.addEventListener('click', fn);
  };

  button('shotUndo', () => {
    placed.pop();
    held = placed.length - 1;
    redraw();
  });

  button('shotClear', () => {
    placed = [];
    held = -1;
    redraw();
  });

  button('shotSave', () => {
    try {
      const a = document.createElement('a');
      a.href = opts.canvas.toDataURL('image/jpeg', 0.92);
      a.download = `study-tgt-${Date.now()}.jpg`;
      a.click();
      opts.toast('Saved to your device');
    } catch {
      opts.toast('This browser would not let the photo download');
    }
  });

  button('shotCancel', () => close());
  button('shotX', () => close());

  const post = document.getElementById('shotPost') as HTMLButtonElement | null;
  post?.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    const label = post.textContent ?? 'Post it';
    post.textContent = 'Posting…';
    post.disabled = true;
    void opts
      .onShare(opts.canvas.toDataURL('image/jpeg', 0.82), opts.caption.value.trim())
      .then((res) => {
        if (res.ok) {
          opts.toast('Posted to the subreddit');
          close();
        } else {
          opts.toast(res.reason ?? 'That did not post');
        }
      })
      .catch(() => opts.toast('That did not post'))
      .finally(() => {
        busy = false;
        post.textContent = label;
        post.disabled = false;
      });
  });

  function close(): void {
    open = false;
    opts.root.classList.remove('on');
  }

  return {
    open(data: string): void {
      const img = new Image();
      img.onload = (): void => {
        shot = img;
        redraw();
      };
      img.src = data;
      placed = [];
      held = -1;
      pending = null;
      opts.caption.value = '';
      paintChips();
      redraw();
      open = true;
      opts.root.classList.add('on');
    },
    close,
    isOpen: () => open,
  };
}
