import { context } from '@devvit/web/client';

/**
 * `context` is read off a global that only the Devvit host sets, so outside a
 * real post it is undefined. Reading through these helpers keeps a missing
 * host from turning the whole post into a blank screen.
 */
const safe = (context ?? undefined) as typeof context | undefined;

export function postDataOf(): Record<string, unknown> {
  const pd = safe?.postData;
  return pd && typeof pd === 'object' ? (pd as Record<string, unknown>) : {};
}

export function themeIdOf(): string {
  const v = postDataOf()['themeId'];
  return typeof v === 'string' ? v : '';
}

export function usernameOf(): string {
  return safe?.username ?? 'you';
}

export function hasHost(): boolean {
  return safe !== undefined;
}
