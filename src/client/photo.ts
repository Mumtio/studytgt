import { requestExpandedMode } from '@devvit/web/client';
import { postDataOf, themeIdOf } from './ctx';
import { THEME_BY_ID } from '../shared/rooms';
import './photo.css';

/* ------------------------------------------------------------------ *
 * A shared photo, as a post.
 *
 * The picture is too big for postData, so the post carries an id and
 * the image comes back from the server. The caption, the author and
 * the room are small enough to ride along in postData, which is why
 * this card has something to say before the image has loaded.
 *
 * The button opens the room the photo was taken in, so a photo in the
 * feed is also a door into the game.
 * ------------------------------------------------------------------ */

/* The <img> is built here rather than shipped in the markup: an img element
   with no src is a broken-image box until the fetch lands. */
const img = document.createElement('img');
img.id = 'shot';
img.alt = 'A photo taken in a Study TGT room';
document.getElementById('shotwrap')!.prepend(img);
const loading = document.getElementById('loading')!;
const captionEl = document.getElementById('caption')!;
const whereEl = document.getElementById('where')!;
const enterEl = document.getElementById('enter')!;

const pd = postDataOf();
const str = (key: string): string => {
  const v = pd[key];
  return typeof v === 'string' ? v : '';
};

const photoId = str('photoId');
const theme = THEME_BY_ID[themeIdOf()];

captionEl.textContent = str('caption');
const author = str('author');
whereEl.textContent = [theme?.name, author ? `by u/${author}` : ''].filter(Boolean).join(' · ');

img.addEventListener('load', () => {
  img.classList.add('on');
  loading.textContent = '';
});
img.addEventListener('error', () => {
  loading.textContent = 'This photo has expired.';
});

async function load(): Promise<void> {
  if (!photoId) {
    loading.textContent = 'This photo has gone missing.';
    return;
  }
  // The image is stored as a data URL, so it is fetched as text and handed
  // straight to the <img>: one request, and the browser caches it.
  try {
    const res = await fetch(`/api/photo/${encodeURIComponent(photoId)}`);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.text();
    if (!data.startsWith('data:image/')) throw new Error('not an image');
    img.src = data;
  } catch {
    loading.textContent = 'This photo has expired.';
  }

  // postData is set when the post is made, but a post made before a field
  // existed will not have it, so the caption falls back to the server.
  if (!captionEl.textContent) {
    try {
      const res = await fetch(`/api/photo/${encodeURIComponent(photoId)}/meta`);
      const meta = (await res.json()) as { caption?: string; themeName?: string; author?: string };
      captionEl.textContent = meta.caption ?? '';
      if (!whereEl.textContent) {
        whereEl.textContent = [meta.themeName, meta.author ? `by u/${meta.author}` : '']
          .filter(Boolean)
          .join(' · ');
      }
    } catch {
      /* the picture is the point; the words are a bonus */
    }
  }
}

void load();

enterEl.addEventListener('click', (event) => {
  requestExpandedMode(event, 'game', { title: 'Study Together' });
});
