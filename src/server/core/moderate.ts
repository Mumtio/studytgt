/**
 * Break-lounge text is short and public-adjacent, so it gets trimmed, stripped
 * of control characters and run past a small slur/abuse blocklist. This is a
 * floor, not a replacement for subreddit moderation.
 */

const BLOCKED = [
  'nigg',
  'fagg',
  'retard',
  'kike',
  'spic',
  'tranny',
  'cunt',
  'rape',
  'kill yourself',
  'kys',
];

const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;

export function cleanBubbleText(raw: string): string {
  let text = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    // Zero-width characters are a common filter dodge.
    .replace(/[​-‏‪-‮﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';
  text = text.replace(LINK, '[link removed]');

  const flat = text.toLowerCase().replace(/[^a-z ]/g, '');
  for (const bad of BLOCKED) {
    if (flat.includes(bad)) return '';
  }
  return text;
}
