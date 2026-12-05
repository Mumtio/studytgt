import { redis, realtime } from '@devvit/web/server';
import type { Avatar, Bubble, LeaderRow, Mode, PresenceEntry } from '../../shared/types';
import type { LayoutId } from '../../shared/rooms';
import { LAYOUTS } from '../../shared/rooms';
import { K, PRESENCE_TTL_MS, CHAT_WINDOW_MS, channelRoom, channelBreak } from './keys';
import { npcsFor } from './npc';

type StoredPresence = {
  seatId: string | null;
  mode: Mode;
  avatar: Avatar;
  ts: number;
  /** Page 09's tray, as shared/menu.ts writes it. Empty or absent is none. */
  tray?: string;
};

const MODES: Mode[] = ['idle', 'studying', 'break'];

export function coerceMode(v: unknown): Mode {
  return MODES.includes(v as Mode) ? (v as Mode) : 'idle';
}

function safeParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Live presence, with stale rows dropped and ambient study buddies filled in. */
export async function readPresence(
  postId: string,
  opts: { withNpcs?: boolean; layout?: LayoutId } = {}
): Promise<{ entries: PresenceEntry[]; seats: Record<string, string> }> {
  const [pres, seats] = await Promise.all([
    redis.hGetAll(K.presence(postId)),
    redis.hGetAll(K.seats(postId)),
  ]);

  const now = Date.now();
  const entries: PresenceEntry[] = [];
  const stale: string[] = [];
  const liveSeats: Record<string, string> = {};

  for (const [username, raw] of Object.entries(pres ?? {})) {
    const p = safeParse<StoredPresence>(raw);
    if (!p) {
      stale.push(username);
      continue;
    }
    if (now - p.ts > PRESENCE_TTL_MS) {
      stale.push(username);
      continue;
    }
    entries.push({
      username,
      avatar: p.avatar,
      seatId: p.seatId,
      mode: p.mode,
      ...(p.tray ? { tray: p.tray } : {}),
    });
    if (p.seatId) liveSeats[p.seatId] = username;
  }

  // A seat held by someone who has gone offline is released.
  const freed: string[] = [];
  for (const [seatId, username] of Object.entries(seats ?? {})) {
    if (liveSeats[seatId] === username) continue;
    freed.push(seatId);
  }
  if (stale.length) await redis.hDel(K.presence(postId), stale);
  if (freed.length) await redis.hDel(K.seats(postId), freed);

  if (opts.withNpcs) {
    for (const npc of npcsFor(opts.layout ?? 'library')) {
      if (liveSeats[npc.seatId]) continue;
      entries.push({
        username: npc.username,
        avatar: npc.avatar,
        seatId: npc.seatId,
        mode: 'studying',
        npc: true,
        ...(npc.tray ? { tray: npc.tray } : {}),
      });
      liveSeats[npc.seatId] = npc.username;
    }
  }

  return { entries, seats: liveSeats };
}

export async function setPresence(
  postId: string,
  username: string,
  entry: StoredPresence
): Promise<void> {
  await redis.hSet(K.presence(postId), { [username]: JSON.stringify(entry) });
}

export async function getPresence(
  postId: string,
  username: string
): Promise<StoredPresence | null> {
  const raw = await redis.hGet(K.presence(postId), username);
  if (!raw) return null;
  return safeParse<StoredPresence>(raw);
}

export async function clearPresence(postId: string, username: string): Promise<void> {
  const p = await getPresence(postId, username);
  await redis.hDel(K.presence(postId), [username]);
  if (p?.seatId) await releaseSeat(postId, username, p.seatId);
}

/**
 * Claims a seat for a user. Uses watch/multi so two people pressing E on the
 * same cushion at the same moment cannot both get it.
 */
export async function claimSeat(
  postId: string,
  username: string,
  seatId: string,
  layout: LayoutId = 'library'
): Promise<{ ok: boolean; reason?: string }> {
  // Validated against this room's own seat list, not every seat in the game:
  // a park post must not hand out a library chair.
  // A custom room's seats come from its saved design, which the route has
  // already checked this seat against; LAYOUTS only holds its starter.
  if (layout !== 'custom' && !LAYOUTS[layout].seatById[seatId]) {
    return { ok: false, reason: 'That seat does not exist.' };
  }
  if (npcsFor(layout).some((n) => n.seatId === seatId)) {
    // Ambient buddies yield their seat to a real person.
    await redis.hSet(K.seats(postId), { [seatId]: username });
    return { ok: true };
  }

  const key = K.seats(postId);
  const txn = await redis.watch(key);
  const holder = await redis.hGet(key, seatId);
  if (holder && holder !== username) {
    await txn.unwatch();
    return { ok: false, reason: 'Someone just took that seat.' };
  }
  await txn.multi();
  await txn.hSet(key, { [seatId]: username });
  const res = await txn.exec();
  if (res === null) return { ok: false, reason: 'Someone just took that seat.' };
  return { ok: true };
}

export async function releaseSeat(
  postId: string,
  username: string,
  seatId: string
): Promise<void> {
  const holder = await redis.hGet(K.seats(postId), seatId);
  if (holder === username) await redis.hDel(K.seats(postId), [seatId]);
}

export async function addRoomMinutes(
  postId: string,
  username: string,
  minutes: number
): Promise<number> {
  const total = await redis.incrBy(K.focus(postId), minutes);
  await redis.zIncrBy(K.board(postId), username, minutes);
  return total;
}

export async function roomFocusMinutes(postId: string): Promise<number> {
  return Number((await redis.get(K.focus(postId))) ?? 0) || 0;
}

export async function leaderboard(postId: string, limit = 10): Promise<LeaderRow[]> {
  const rows = await redis.zRange(K.board(postId), 0, -1, { by: 'score' });
  return rows
    .map((r) => ({ username: r.member, minutes: Math.round(r.score) }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, limit);
}

export async function pushBubble(postId: string, bubble: Bubble): Promise<void> {
  const key = K.chat(postId);
  await redis.zAdd(key, { member: JSON.stringify(bubble), score: bubble.ts });
  await redis.zRemRangeByScore(key, 0, Date.now() - CHAT_WINDOW_MS);
}

export async function recentBubbles(postId: string, sinceTs: number): Promise<Bubble[]> {
  const from = Math.max(sinceTs, Date.now() - CHAT_WINDOW_MS);
  const rows = await redis.zRange(K.chat(postId), from, Date.now() + 1000, {
    by: 'score',
  });
  return rows
    .map((r) => safeParse<Bubble>(r.member))
    .filter((b): b is Bubble => b !== null)
    .sort((a, b) => a.ts - b.ts);
}

/** Presence and seat changes are public information, so they go over realtime. */
export async function broadcastPresence(
  postId: string,
  entry: PresenceEntry & { gone?: boolean }
): Promise<void> {
  await realtime.send(channelRoom(postId), { type: 'presence', entry });
}

export async function broadcastFocus(postId: string, minutes: number): Promise<void> {
  await realtime.send(channelRoom(postId), { type: 'focus', minutes });
}

/**
 * Chat text never crosses realtime. Break clients get a contentless nudge and
 * then fetch the bubbles from an endpoint that checks they really are on break,
 * so a studying client cannot listen in by subscribing to the channel.
 */
export async function nudgeChat(postId: string): Promise<void> {
  await realtime.send(channelBreak(postId), { type: 'chat' });
}
