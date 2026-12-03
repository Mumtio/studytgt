import type { Pomodoro } from './pomodoro';

const SIZES = ['sz-s', 'sz-m', 'sz-l'] as const;
type SizeClass = (typeof SIZES)[number];

type Placement = {
  x: number | null;
  y: number | null;
  size: number;
  min: boolean;
};

const STORE_KEY = 'studytgt.timerwin.v1';

function loadPlacement(): Placement {
  const dflt: Placement = { x: null, y: null, size: 1, min: false };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return dflt;
    const p = JSON.parse(raw) as Partial<Placement>;
    return {
      x: typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : null,
      y: typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : null,
      size: typeof p.size === 'number' ? Math.min(2, Math.max(0, Math.round(p.size))) : 1,
      min: p.min === true,
    };
  } catch {
    return dflt;
  }
}

function savePlacement(p: Placement): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(p));
  } catch {
    // Blocked storage just means the window resets next visit.
  }
}

function el<T extends HTMLElement>(id: string): T {
  const n = document.getElementById(id);
  if (!n) throw new Error(`missing #${id}`);
  return n as T;
}

/**
 * Turns the pomodoro card into a window you can move, shrink, grow, roll up
 * and type into.
 *
 * Everything it remembers lives in localStorage, so the window is where you
 * left it the next time the room opens.
 */
export function setupTimerWindow(pomo: Pomodoro, onChanged: () => void): void {
  const win = el('timer');
  const grip = el('tgrip');
  const body = el('tbody');
  const wrap = el('clockwrap');
  const clock = el<HTMLButtonElement>('clock');
  const edit = el<HTMLInputElement>('clockEdit');

  let place = loadPlacement();

  const applySize = (): void => {
    for (const c of SIZES) win.classList.remove(c);
    win.classList.add(SIZES[place.size] as SizeClass);
  };

  /** Keeps at least the title bar on screen however the window is resized. */
  const clamp = (): void => {
    if (place.x === null || place.y === null) return;
    const w = win.offsetWidth;
    const barH = Math.max(24, win.offsetHeight - body.offsetHeight);
    place.x = Math.max(8 - w + 90, Math.min(window.innerWidth - 90, place.x));
    place.y = Math.max(4, Math.min(window.innerHeight - barH - 4, place.y));
    win.style.left = `${place.x}px`;
    win.style.top = `${place.y}px`;
  };

  const applyPlacement = (): void => {
    applySize();
    win.classList.toggle('min', place.min);
    if (place.x !== null && place.y !== null) {
      win.classList.add('placed');
      clamp();
    }
  };

  /* ------------------------------ dragging ----------------------------- */

  let dragId: number | null = null;
  let offX = 0;
  let offY = 0;

  grip.addEventListener('pointerdown', (e) => {
    const rect = win.getBoundingClientRect();
    // Switch from the centring transform to real coordinates at the moment
    // the drag starts, using the box it is already occupying, so it does not
    // jump sideways under the pointer.
    place.x = rect.left;
    place.y = rect.top;
    win.classList.add('placed');
    win.style.left = `${rect.left}px`;
    win.style.top = `${rect.top}px`;
    offX = e.clientX - rect.left;
    offY = e.clientY - rect.top;
    dragId = e.pointerId;
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  grip.addEventListener('pointermove', (e) => {
    if (dragId !== e.pointerId) return;
    place.x = e.clientX - offX;
    place.y = e.clientY - offY;
    clamp();
  });

  const endDrag = (e: PointerEvent): void => {
    if (dragId !== e.pointerId) return;
    dragId = null;
    savePlacement(place);
  };
  grip.addEventListener('pointerup', endDrag);
  grip.addEventListener('pointercancel', endDrag);

  /* --------------------------- size and roll-up ------------------------ */

  el('tSmaller').addEventListener('click', () => {
    place.size = Math.max(0, place.size - 1);
    applySize();
    clamp();
    savePlacement(place);
  });
  el('tBigger').addEventListener('click', () => {
    place.size = Math.min(SIZES.length - 1, place.size + 1);
    applySize();
    clamp();
    savePlacement(place);
  });
  el('tMin').addEventListener('click', () => {
    place.min = !place.min;
    win.classList.toggle('min', place.min);
    el('tMin').textContent = place.min ? '□' : '_';
    el('tMin').title = place.min ? 'Expand' : 'Minimise';
    clamp();
    savePlacement(place);
  });

  window.addEventListener('resize', clamp);

  /* ------------------------- editing the clock ------------------------- */

  const phaseCeiling = (): number =>
    pomo.phase === 'focus' ? 120 : pomo.phase === 'short' ? 60 : 90;

  const openEditor = (): void => {
    edit.min = '1';
    edit.max = String(phaseCeiling());
    edit.value = String(pomo.currentPhaseMinutes());
    wrap.classList.add('editing');
    edit.focus();
    edit.select();
  };

  const closeEditor = (apply: boolean): void => {
    if (!wrap.classList.contains('editing')) return;
    wrap.classList.remove('editing');
    if (apply) {
      const n = Number(edit.value);
      if (Number.isFinite(n)) pomo.setPhaseMinutes(n);
    }
    onChanged();
  };

  clock.addEventListener('click', openEditor);
  edit.addEventListener('blur', () => closeEditor(true));
  edit.addEventListener('keydown', (e) => {
    // The room listens for W/A/S/D on window, so nothing typed here may escape.
    e.stopPropagation();
    if (e.key === 'Enter') closeEditor(true);
    if (e.key === 'Escape') closeEditor(false);
  });

  el('tMin').textContent = place.min ? '□' : '_';
  applyPlacement();
}
