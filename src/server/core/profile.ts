import { redis } from '@devvit/web/server';
import type { Avatar, Profile, Species } from '../../shared/types';
import { FREE_ITEMS } from '../../shared/shop';
import { K, DAY_TTL_S } from './keys';

const SPECIES: Species[] = ['cat', 'dog', 'panda', 'bunny'];

const DEFAULT_AVATAR: Avatar = {
  species: 'cat',
  body: '#e8a87c',
  accent: '#fff1d0',
  hat: '',
  face: '',
  neck: '',
};

function isHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Accepts only values we are willing to render, so a crafted request cannot inject junk. */
export function sanitizeAvatar(input: unknown, owned: string[]): Avatar {
  const raw = (input ?? {}) as Partial<Record<keyof Avatar, unknown>>;
  const species = SPECIES.includes(raw.species as Species)
    ? (raw.species as Species)
    : DEFAULT_AVATAR.species;
  const ownedSet = new Set([...owned, ...FREE_ITEMS]);
  const pick = (v: unknown, prefix: string): string => {
    if (typeof v !== 'string' || v === '') return '';
    if (!v.startsWith(prefix)) return '';
    return ownedSet.has(v) ? v : '';
  };
  return {
    species,
    body: isHex(raw.body) ? raw.body : DEFAULT_AVATAR.body,
    accent: isHex(raw.accent) ? raw.accent : DEFAULT_AVATAR.accent,
    hat: pick(raw.hat, 'hat_'),
    face: pick(raw.face, 'face_'),
    neck: pick(raw.neck, 'neck_'),
  };
}

function parseOwned(v: string | undefined): string[] {
  if (!v) return [...FREE_ITEMS];
  try {
    const arr: unknown = JSON.parse(v);
    if (!Array.isArray(arr)) return [...FREE_ITEMS];
    const list = arr.filter((x): x is string => typeof x === 'string');
    return Array.from(new Set([...list, ...FREE_ITEMS]));
  } catch {
    return [...FREE_ITEMS];
  }
}

export async function getProfile(username: string, dayKey: string): Promise<Profile> {
  const [h, dayRaw] = await Promise.all([
    redis.hGetAll(K.user(username)),
    redis.get(K.userDay(username, dayKey)),
  ]);
  const owned = parseOwned(h?.['owned']);
  let avatar = DEFAULT_AVATAR;
  if (h?.['avatar']) {
    try {
      avatar = sanitizeAvatar(JSON.parse(h['avatar']), owned);
    } catch {
      avatar = DEFAULT_AVATAR;
    }
  }
  return {
    username,
    avatar,
    coins: Number(h?.['coins'] ?? 0) || 0,
    owned,
    totalFocusMin: Number(h?.['total'] ?? 0) || 0,
    streak: Number(h?.['streak'] ?? 0) || 0,
    dayMinutes: Number(dayRaw ?? 0) || 0,
    onboarded: h?.['onboarded'] === '1',
  };
}

export async function saveAvatar(
  username: string,
  avatarInput: unknown,
  owned: string[]
): Promise<Avatar> {
  const avatar = sanitizeAvatar(avatarInput, owned);
  await redis.hSet(K.user(username), {
    avatar: JSON.stringify(avatar),
    onboarded: '1',
  });
  return avatar;
}

/** Bumps the streak the first time a user earns a minute on a new day. */
export async function touchStreak(username: string, dayKey: string): Promise<number> {
  const h = await redis.hGetAll(K.user(username));
  const last = h?.['lastDay'] ?? '';
  if (last === dayKey) return Number(h?.['streak'] ?? 1) || 1;

  const prev = new Date(`${dayKey}T00:00:00Z`);
  prev.setUTCDate(prev.getUTCDate() - 1);
  const yesterday = prev.toISOString().slice(0, 10);

  const streak = last === yesterday ? (Number(h?.['streak'] ?? 0) || 0) + 1 : 1;
  await redis.hSet(K.user(username), { lastDay: dayKey, streak: String(streak) });
  return streak;
}

export async function addDayMinutes(
  username: string,
  dayKey: string,
  minutes: number
): Promise<number> {
  const key = K.userDay(username, dayKey);
  const total = await redis.incrBy(key, minutes);
  await redis.expire(key, DAY_TTL_S);
  return total;
}
