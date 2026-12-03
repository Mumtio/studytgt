import {
  BAKERY_COLOR_GROUPS,
  BAKERY_DEFAULTS,
  bakeryColorHex,
  bakeryColorsChanged,
  bakeryColorsSource,
  resetBakeryColors,
  setBakeryColors,
  type BakeryColorKey,
} from '../shared/rooms';

/* ------------------------------------------------------------------ *
 * The colour panel.
 *
 * Twenty-nine colours, every one the bakery is drawn with, each with a
 * swatch and a hex box. Changing one writes into the live palette and
 * rebuilds the room, so you are choosing colours in the room they are
 * for, on the device it will be looked at on, under whichever of the
 * five lights that post is lit by.
 *
 * It keeps what you picked in localStorage, so a reload does not lose
 * an afternoon's fiddling, and the button at the bottom prints the
 * palette as the source block that makes it permanent.
 *
 * Only in the bakery: the library and the park are not built this way.
 * ------------------------------------------------------------------ */

const STORE = 'studytgt.bakeryColors';

/** Reads a saved palette into the live one. Call before the room is built. */
export function loadBakeryColors(): boolean {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    setBakeryColors(parsed as Record<string, unknown>);
    return bakeryColorsChanged().length > 0;
  } catch {
    return false;
  }
}

function saveBakeryColors(): void {
  try {
    const out: Record<string, string> = {};
    for (const key of bakeryColorsChanged()) out[key] = bakeryColorHex(key);
    if (Object.keys(out).length) localStorage.setItem(STORE, JSON.stringify(out));
    else localStorage.removeItem(STORE);
  } catch {
    /* a webview with no storage still gets to pick colours, just not keep them */
  }
}

export type PaintPanel = {
  /** Pushes the live palette back into the inputs. */
  refresh(): void;
};

export function buildPaintPanel(opts: {
  list: HTMLElement;
  out: HTMLTextAreaElement;
  count: HTMLElement;
  /** Rebuilds the room with the palette as it now stands. */
  onChange: () => void;
  toast: (text: string) => void;
}): PaintPanel {
  const swatches = new Map<BakeryColorKey, HTMLInputElement>();
  const boxes = new Map<BakeryColorKey, HTMLInputElement>();

  /**
   * The room is rebuilt from scratch on every change, which is a few tens of
   * milliseconds — fine for a click, far too much for the stream of events a
   * native colour picker fires while you drag around its wheel. So the
   * palette updates immediately and the rebuild waits for a short quiet.
   */
  let timer = 0;
  const rebuildSoon = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      opts.onChange();
      saveBakeryColors();
      paintCount();
    }, 110);
  };

  function paintCount(): void {
    const n = bakeryColorsChanged().length;
    opts.count.textContent =
      n === 0 ? 'Every colour is at its default.' : `${n} changed, ${29 - n} at default.`;
  }

  const apply = (key: BakeryColorKey, hex: string): void => {
    setBakeryColors({ [key]: hex });
    const now = bakeryColorHex(key);
    swatches.get(key)!.value = now;
    boxes.get(key)!.value = now;
    rebuildSoon();
  };

  for (const group of BAKERY_COLOR_GROUPS) {
    const head = document.createElement('div');
    head.className = 'cgroup';
    head.textContent = group.name;
    opts.list.append(head);

    for (const { key, label } of group.keys) {
      const row = document.createElement('div');
      row.className = 'crow';

      const swatch = document.createElement('input');
      swatch.type = 'color';
      swatch.value = bakeryColorHex(key);
      swatch.title = key;
      swatch.addEventListener('input', () => apply(key, swatch.value));

      const name = document.createElement('span');
      name.className = 'cname';
      name.textContent = label;

      // A hex box as well as the swatch, because some webviews will not open
      // a native colour picker, and because a hex code is the thing you have
      // when you have been given a palette by somebody else.
      const box = document.createElement('input');
      box.type = 'text';
      box.className = 'chex';
      box.maxLength = 7;
      box.spellcheck = false;
      box.value = bakeryColorHex(key);
      const commit = (): void => {
        const v = box.value.trim();
        if (/^#?[0-9a-fA-F]{6}$/.test(v)) apply(key, v.startsWith('#') ? v : `#${v}`);
        else box.value = bakeryColorHex(key);
      };
      box.addEventListener('change', commit);
      box.addEventListener('blur', commit);

      row.append(swatch, name, box);
      opts.list.append(row);
      swatches.set(key, swatch);
      boxes.set(key, box);
    }
  }

  function refresh(): void {
    for (const [key, swatch] of swatches) swatch.value = bakeryColorHex(key);
    for (const [key, box] of boxes) box.value = bakeryColorHex(key);
    paintCount();
  }

  document.getElementById('paintCopy')?.addEventListener('click', () => {
    const text = bakeryColorsSource();
    opts.out.value = text;
    opts.out.style.display = 'block';
    opts.out.select();
    // The clipboard is often refused inside a webview, and the textarea is
    // the fallback that always works: it is on screen, selected, ready to
    // copy by hand or to screenshot.
    try {
      void navigator.clipboard?.writeText(text);
      opts.toast('Palette copied — paste it in the chat');
    } catch {
      opts.toast('Palette below — copy it from the box');
    }
  });

  document.getElementById('paintReset')?.addEventListener('click', () => {
    resetBakeryColors();
    refresh();
    opts.onChange();
    saveBakeryColors();
    opts.toast('Back to the colours it shipped with');
  });

  document.getElementById('paintRandom')?.addEventListener('click', () => {
    // Not a serious feature, but a palette you can shake is a palette you
    // will actually try things in. Hue stays put; value and saturation move,
    // which keeps the room readable while changing its mood.
    const next: Record<string, string> = {};
    for (const key of Object.keys(BAKERY_DEFAULTS) as BakeryColorKey[]) {
      const base = BAKERY_DEFAULTS[key];
      const jig = (v: number): number => {
        const n = Math.round(v + (Math.random() - 0.5) * 48);
        return Math.max(0, Math.min(255, n));
      };
      const r = jig((base >> 16) & 255);
      const g = jig((base >> 8) & 255);
      const b = jig(base & 255);
      next[key] = `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
    }
    setBakeryColors(next);
    refresh();
    opts.onChange();
    saveBakeryColors();
  });

  paintCount();
  return { refresh };
}
