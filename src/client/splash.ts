import { requestExpandedMode } from '@devvit/web/client';
import { themeIdOf } from './ctx';
import { THEMES, THEME_BY_ID } from '../shared/rooms';
import { startSplashScene } from './splashscene';
import './splash.css';

const roomEl = document.getElementById('room')!;
const blurbEl = document.getElementById('blurb')!;
const liveEl = document.getElementById('live')!;
const enterEl = document.getElementById('enter')!;
const artEl = document.getElementById('art') as HTMLCanvasElement;

// The card shows the real room, built by the same code the game uses, with
// the same characters in it and the camera drifting across the floor. It is a
// live shot of the place, not a picture of it. postData already carries the
// theme, so this starts before any fetch answers.
const loop = startSplashScene(artEl, THEME_BY_ID[themeIdOf()] ?? THEMES[0]!);

let shownTheme = '';
function paintTheme(themeId: string | undefined): void {
  const theme = themeId ? THEME_BY_ID[themeId] : undefined;
  if (!theme || theme.id === shownTheme) return;
  shownTheme = theme.id;
  roomEl.textContent = theme.name;
  blurbEl.textContent = theme.blurb;
  loop.setTheme(theme);
}

paintTheme(themeIdOf());

enterEl.addEventListener('click', (event) => {
  requestExpandedMode(event, 'game', { title: 'Study Together' });
});

type Peek = {
  ok: boolean;
  themeId?: string;
  themeName?: string;
  focusMinutesToday?: number;
  goal?: number;
  studying?: number;
  onBreak?: number;
};

async function loadLive(): Promise<void> {
  try {
    const res = await fetch('/api/peek');
    if (!res.ok) return;
    const data: Peek = await res.json();
    if (!data.ok) return;
    paintTheme(data.themeId);
    if (data.themeName) roomEl.textContent = data.themeName;

    const bits: string[] = [];
    const studying = data.studying ?? 0;
    const onBreak = data.onBreak ?? 0;
    const minutes = data.focusMinutesToday ?? 0;
    bits.push(studying === 1 ? '1 studying now' : `${studying} studying now`);
    if (onBreak > 0) bits.push(onBreak === 1 ? '1 on a break' : `${onBreak} on a break`);
    bits.push(`${minutes} min focused here`);
    liveEl.innerHTML = bits.join('<span class="sep">·</span>');
  } catch {
    // The card is still usable without the live numbers.
  }
}

void loadLive();
setInterval(() => void loadLive(), 30_000);
