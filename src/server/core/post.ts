import { reddit, redis, context } from '@devvit/web/server';
import type { Theme } from '../../shared/rooms';
import {
  PARK_THEME_IDS,
  THEME_BY_ID,
  dayKeyFor,
  themeForDay,
} from '../../shared/rooms';
import { K } from './keys';

/**
 * Creates one room post. The theme is stored in postData so the client can
 * start rendering the right room before /api/init comes back.
 *
 * With no themeId this is the daily room, one per day, deduplicated on the
 * day key. With a themeId it is a room somebody asked for by name — the four
 * park times are posted that way — and those do not touch the daily slot.
 */
export async function createRoomPost(opts: { force?: boolean; themeId?: string } = {}): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  const dayKey = dayKeyFor(new Date());
  const named = opts.themeId ? THEME_BY_ID[opts.themeId] : undefined;
  if (opts.themeId && !named) throw new Error(`unknown theme ${opts.themeId}`);
  const theme: Theme = named ?? themeForDay(dayKey);

  if (!named && !opts.force) {
    const existing = await redis.get(K.dayPost(dayKey));
    if (existing) {
      return {
        id: existing,
        url: `https://reddit.com/comments/${existing.replace('t3_', '')}`,
        themeName: theme.name,
        reused: true,
      };
    }
  }

  const subredditName = context.subredditName;
  const nice = new Date(`${dayKey}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  const post = await reddit.submitCustomPost({
    subredditName,
    title: `Study TGT — ${theme.name} (${nice})`,
    postData: { themeId: theme.id, dayKey },
    textFallback: {
      text: `Today's study room: ${theme.name}. ${theme.blurb} Pick a seat, start your timer, earn coins while you focus. Open on a platform that supports interactive posts to join.`,
    },
  });

  if (!named) await redis.set(K.dayPost(dayKey), post.id);
  await redis.hSet(K.meta(post.id), { themeId: theme.id, dayKey });

  return {
    id: post.id,
    url: `https://reddit.com/r/${subredditName}/comments/${post.id.replace('t3_', '')}`,
    themeName: theme.name,
    reused: false,
  };
}

/**
 * The park as four posts, one per time of day: morning, afternoon, golden
 * hour and night. They are the same 24 seats and the same geometry under
 * four lighting presets, and each one is its own room with its own seats,
 * leaderboard and chat.
 */
export async function createParkPosts(): Promise<RoomSet> {
  return createSet(PARK_THEME_IDS);
}

/**
 * The Slow Train, as one post.
 *
 * The park goes up as four because it is one geometry under four lights.
 * The carriage has a single
 * atmosphere by design — page 01 of its spec makes RAINY COAST the default
 * and the others optional — so posting it four times over would be four
 * copies of the same room.
 */
/**
 * Fern & Bloom Greenhouse, as one post.
 *
 * One room, not two. Page 01 of its spec makes SPRING RAIN the default
 * and the clear morning something the player selects, so the two
 * atmospheres are a switch inside the conservatory rather than two
 * posts of the same geometry — which is the opposite of the park,
 * where four lighting presets really are four rooms to walk into.
 */
export async function createGreenhousePost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'greenhouse' });
}

/**
 * Petal & Stem Flower Shop, as one post.
 *
 * One room, and only one. Its spec offers a CLEAR SPRING DAY as an
 * option beside the default GENTLE SPRING RAIN, but the rain is what
 * page 01 opens on and what every page after it is written for, so the
 * shop is posted once, in the weather it was designed in.
 */
export async function createPetalPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'petal' });
}

export async function createTrainPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'train' });
}

/**
 * Snowfall Lodge, as one post.
 *
 * One room, not four: page 01 of its spec makes SNOWFALL DUSK the
 * default and calls clear morning and blizzard options rather than
 * rooms, so four posts would be four copies of the same lodge.
 */
export async function createLodgePost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'lodge' });
}
/**
 * The Underwater Observatory, as one post.
 *
 * One room, not two: page 01 of its spec makes CLEAR SHALLOW OCEAN DAY
 * the default and calls OVERCAST OCEAN an option rather than a room, so
 * a second post would be the same gallery with the sun turned down.
 */
export async function createObservatoryPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'observatory' });
}

/**
 * The Floating Teahouse, as one post.
 *
 * One room, not two: its spec makes CLEAR SPRING AFTERNOON the default
 * and calls SPRING RAIN an option rather than a room, so a second post
 * would be the same pavilion with the sun turned down.
 */
export async function createTeahousePost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'teahouse' });
}

/**
 * Strawberry Scoop, as one post.
 *
 * One room again: page 01 of its spec makes SUNNY SUMMER AFTERNOON the
 * default and calls the shower an option rather than a second parlour.
 */
export async function createParlourPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'parlour' });
}

/**
 * The Paper Corner, as one post.
 *
 * One room, not four. Page 01 of its spec makes OVERCAST MORNING the
 * single default atmosphere and calls rainy morning an option on that
 * same room rather than a room of its own -- page 14 is explicit that
 * a preset change crossfades the sky and the lighting in place. Four
 * posts would be four copies of one shop.
 */
export async function createPaperPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'paper' });
}

/** Vinyl & Velvet Record Shop: one shop, one post (rainy blue hour only). */
export async function createVinylPost(): Promise<{
  id: string;
  url: string;
  themeName: string;
  reused: boolean;
}> {
  return createRoomPost({ themeId: 'vinyl' });
}

type RoomSet = {
  posts: { id: string; url: string; themeName: string }[];
  failed: string[];
};

async function createSet(themeIds: readonly string[]): Promise<RoomSet> {
  const posts: RoomSet['posts'] = [];
  const failed: string[] = [];
  for (const themeId of themeIds) {
    try {
      const post = await createRoomPost({ themeId });
      posts.push({ id: post.id, url: post.url, themeName: post.themeName });
    } catch (error) {
      console.error(`room post ${themeId} failed`, error);
      failed.push(themeId);
    }
  }
  return { posts, failed };
}
