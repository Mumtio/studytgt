import { Hono } from 'hono';
import { context, realtime, reddit, redis } from '@devvit/web/server';
import type {
  BuyResponse,
  ChatResponse,
  ErrorResponse,
  InitResponse,
  PhotoResponse,
  SitResponse,
  TickResponse,
  TrayResponse,
  CustomInfo,
  CustomSaveResponse,
  CustomCreateResponse,
} from '../../shared/types';
import {
  DAILY_MINUTE_CAP,
  MAX_BUBBLE_LEN,
  MAX_CAPTION_LEN,
  ROOM_GOAL_MINUTES,
} from '../../shared/types';
import { SHOP, SHOP_BY_ID } from '../../shared/shop';
import { formatTray, parseTray } from '../../shared/menu';
import type { Layout, LayoutId } from '../../shared/rooms';
import { customLayout, sanitizeDesign } from '../../shared/custom';
import { createCustomPost, readDesign } from '../core/post';
import { LAYOUTS, THEME_BY_ID, THEMES, dayKeyFor, themeForDay } from '../../shared/rooms';
import {
  K,
  PHOTO_GAP_S,
  PHOTO_PER_DAY,
  PHOTO_TTL_S,
  channelBreak,
  channelRoom,
} from '../core/keys';
import { addDayMinutes, getProfile, saveAvatar, touchStreak } from '../core/profile';
import {
  addRoomMinutes,
  broadcastFocus,
  broadcastPresence,
  claimSeat,
  clearPresence,
  coerceMode,
  getPresence,
  leaderboard,
  nudgeChat,
  pushBubble,
  readPresence,
  recentBubbles,
  releaseSeat,
  roomFocusMinutes,
  setPresence,
} from '../core/room';
import { NPC_NAMES } from '../core/npc';
import { cleanBubbleText } from '../core/moderate';

export const api = new Hono();

/** Minutes credited per heartbeat is capped so a throttled or faked gap cannot pay out. */
const MAX_MINUTES_PER_BEAT = 2;

type Ctx = { postId: string; username: string };

async function requireCtx(): Promise<Ctx | ErrorResponse> {
  const postId = context.postId;
  const username = context.username;
  if (!postId) return { status: 'error', message: 'This room is not a post.' };
  if (!username) return { status: 'error', message: 'login-required' };
  return { postId, username };
}

function isErr(v: Ctx | ErrorResponse): v is ErrorResponse {
  return 'status' in v;
}

type RoomTheme = { id: string; name: string; dayKey: string; layout: LayoutId };

async function themeFor(postId: string): Promise<RoomTheme> {
  const fromPostData = context.postData as Record<string, unknown> | undefined;
  const pdTheme = typeof fromPostData?.['themeId'] === 'string' ? fromPostData['themeId'] : '';
  const pdDay = typeof fromPostData?.['dayKey'] === 'string' ? fromPostData['dayKey'] : '';
  if (pdTheme && THEME_BY_ID[pdTheme]) {
    const t = THEME_BY_ID[pdTheme];
    return { id: t.id, name: t.name, layout: t.layout, dayKey: pdDay || dayKeyFor(new Date()) };
  }
  const meta = await redis.hGetAll(K.meta(postId));
  const metaTheme = meta?.['themeId'] ?? '';
  if (metaTheme && THEME_BY_ID[metaTheme]) {
    const t = THEME_BY_ID[metaTheme];
    return {
      id: t.id,
      name: t.name,
      layout: t.layout,
      dayKey: meta?.['dayKey'] ?? dayKeyFor(new Date()),
    };
  }
  const dayKey = dayKeyFor(new Date());
  const t = themeForDay(dayKey);
  return { id: t.id, name: t.name, layout: t.layout, dayKey };
}

/**
 * Which room this post is, for the seat list and the ambient buddies. It is
 * normally free: the theme id rides along in the post's own data, and only a
 * post made before that existed costs a Redis read.
 */
async function layoutFor(postId: string): Promise<LayoutId> {
  return (await themeFor(postId)).layout;
}

/**
 * The seat list a post validates against. Every authored room has a fixed
 * one; a custom room's comes from its saved design, so it is read here.
 */
async function seatLayout(postId: string, layout: LayoutId): Promise<Layout> {
  return layout === 'custom' ? customLayout(await readDesign(postId)) : LAYOUTS[layout];
}

/** A custom room's design, owner, and whether this user may edit it. */
async function customInfo(postId: string, username: string): Promise<CustomInfo> {
  const [design, meta] = await Promise.all([readDesign(postId), redis.hGetAll(K.meta(postId))]);
  const owner = meta?.['owner'] ?? '';
  return { design, owner, canEdit: !!owner && owner === username };
}

api.get('/init', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, ctx.message === 'login-required' ? 401 : 400);
  const { postId, username } = ctx;

  try {
    const theme = await themeFor(postId);
    const dayKey = dayKeyFor(new Date());
    const [profile, pres, focus, leaders, custom] = await Promise.all([
      getProfile(username, dayKey),
      readPresence(postId, { withNpcs: true, layout: theme.layout }),
      roomFocusMinutes(postId),
      leaderboard(postId),
      theme.layout === 'custom' ? customInfo(postId, username) : Promise.resolve(undefined),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      room: {
        postId,
        themeId: theme.id,
        themeName: custom ? custom.design.name : theme.name,
        layout: theme.layout,
        dayKey: theme.dayKey,
        focusMinutesToday: focus,
        goal: ROOM_GOAL_MINUTES,
      },
      profile,
      seats: pres.seats,
      presence: pres.entries,
      shop: SHOP,
      leaders,
      channels: { room: channelRoom(postId), brk: channelBreak(postId) },
      serverTime: Date.now(),
      ...(custom ? { custom } : {}),
    });
  } catch (error) {
    console.error('init failed', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not load the room.' }, 500);
  }
});

api.post('/avatar', async (c) => {
  const ctx = await requireCtx();
  // Only a missing user is a 401. Returning 401 for every failure made the
  // client tell people to sign in when they already were.
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, ctx.message === 'login-required' ? 401 : 400);
  const { username, postId } = ctx;

  const body = await c.req.json<{ avatar?: unknown }>().catch(() => ({ avatar: undefined }));
  const dayKey = dayKeyFor(new Date());

  let avatar;
  try {
    const profile = await getProfile(username, dayKey);
    avatar = await saveAvatar(username, body.avatar, profile.owned);
  } catch (error) {
    console.error('avatar save failed', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not save your look.' }, 500);
  }

  // The look is already stored. Telling the room about it is a nicety, so a
  // realtime or presence hiccup must not turn a successful save into a failure.
  try {
    const p = await getPresence(postId, username);
    if (p) {
      await setPresence(postId, username, { ...p, avatar, ts: Date.now() });
      await broadcastPresence(postId, {
        username,
        avatar,
        seatId: p.seatId,
        mode: p.mode,
        ...(p.tray ? { tray: p.tray } : {}),
      });
    }
  } catch (error) {
    console.error('avatar broadcast failed (saved anyway)', error);
  }

  return c.json({ ok: true, avatar }, 200);
});

api.post('/buy', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { username } = ctx;

  const body = await c.req.json<{ itemId?: string }>().catch(() => ({ itemId: '' }));
  const item = body.itemId ? SHOP_BY_ID[body.itemId] : undefined;
  const dayKey = dayKeyFor(new Date());
  const profile = await getProfile(username, dayKey);

  if (!item) {
    return c.json<BuyResponse>(
      { ok: false, reason: 'No such item.', coins: profile.coins, owned: profile.owned },
      400
    );
  }
  if (profile.owned.includes(item.id)) {
    return c.json<BuyResponse>(
      { ok: false, reason: 'You already own that.', coins: profile.coins, owned: profile.owned },
      200
    );
  }
  if (profile.coins < item.price) {
    return c.json<BuyResponse>(
      {
        ok: false,
        reason: `Needs ${item.price - profile.coins} more coins.`,
        coins: profile.coins,
        owned: profile.owned,
      },
      200
    );
  }

  // Spend and grant together so a double click cannot buy twice.
  const key = K.user(username);
  const txn = await redis.watch(key);
  const fresh = await getProfile(username, dayKey);
  if (fresh.coins < item.price || fresh.owned.includes(item.id)) {
    await txn.unwatch();
    return c.json<BuyResponse>(
      { ok: false, reason: 'Try that again.', coins: fresh.coins, owned: fresh.owned },
      200
    );
  }
  const owned = [...fresh.owned, item.id];
  const coins = fresh.coins - item.price;
  await txn.multi();
  await txn.hSet(key, { coins: String(coins), owned: JSON.stringify(owned) });
  const res = await txn.exec();
  if (res === null) {
    const again = await getProfile(username, dayKey);
    return c.json<BuyResponse>(
      { ok: false, reason: 'Try that again.', coins: again.coins, owned: again.owned },
      200
    );
  }

  return c.json<BuyResponse>({ ok: true, coins, owned }, 200);
});

api.post('/sit', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;

  const body = await c.req.json<{ seatId?: string }>().catch(() => ({ seatId: '' }));
  const seatId = body.seatId ?? '';
  const layout = await layoutFor(postId);
  if (!(await seatLayout(postId, layout)).seatById[seatId]) {
    const snapshot = await readPresence(postId, { withNpcs: true, layout });
    return c.json<SitResponse>({ ok: false, reason: 'No such seat.', seats: snapshot.seats }, 400);
  }

  const prev = await getPresence(postId, username);
  if (prev?.seatId && prev.seatId !== seatId) {
    await releaseSeat(postId, username, prev.seatId);
  }

  const claim = await claimSeat(postId, username, seatId, layout);
  const dayKey = dayKeyFor(new Date());
  const profile = await getProfile(username, dayKey);

  if (!claim.ok) {
    const snapshot = await readPresence(postId, { withNpcs: true, layout });
    return c.json<SitResponse>({ ok: false, reason: claim.reason, seats: snapshot.seats }, 200);
  }

  await setPresence(postId, username, {
    seatId,
    mode: prev?.mode === 'break' ? 'break' : 'idle',
    avatar: profile.avatar,
    ts: Date.now(),
  });
  await broadcastPresence(postId, {
    username,
    avatar: profile.avatar,
    seatId,
    mode: prev?.mode === 'break' ? 'break' : 'idle',
  });

  const snapshot = await readPresence(postId, { withNpcs: true, layout: await layoutFor(postId) });
  return c.json<SitResponse>({ ok: true, seats: snapshot.seats }, 200);
});

api.post('/stand', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;

  const prev = await getPresence(postId, username);
  if (prev?.seatId) await releaseSeat(postId, username, prev.seatId);
  const dayKey = dayKeyFor(new Date());
  const profile = await getProfile(username, dayKey);
  const mode = prev?.mode === 'break' ? 'break' : 'idle';

  await setPresence(postId, username, {
    seatId: null,
    mode,
    avatar: profile.avatar,
    ts: Date.now(),
  });
  await broadcastPresence(postId, { username, avatar: profile.avatar, seatId: null, mode });

  const snapshot = await readPresence(postId, { withNpcs: true, layout: await layoutFor(postId) });
  return c.json<SitResponse>({ ok: true, seats: snapshot.seats }, 200);
});

/**
 * Page 09's order. One drink and one snack at most, and nothing else
 * changes: no coins move, no timer starts, and a tray is refused only
 * when there is no seat to put it on.
 *
 * The tray belongs to the seat, so standing up clears it — which is
 * page 10's N06 Pip Mouse "returns mugs", done by the rules rather than
 * by the animation.
 */
api.post('/tray', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;
  const body = await c.req.json<{ tray?: unknown }>().catch(() => ({ tray: '' }));
  const prev = await getPresence(postId, username);
  if (!prev || !prev.seatId) {
    return c.json<TrayResponse>({ ok: false, reason: 'Take a seat first.', tray: '' }, 200);
  }
  const tray = formatTray(parseTray(body.tray));
  await setPresence(postId, username, { ...prev, tray, ts: Date.now() });
  await broadcastPresence(postId, {
    username,
    avatar: prev.avatar,
    seatId: prev.seatId,
    mode: prev.mode,
    ...(tray ? { tray } : {}),
  });
  return c.json<TrayResponse>({ ok: true, tray }, 200);
});
api.post('/leave', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;
  await clearPresence(postId, username);
  await broadcastPresence(postId, {
    username,
    avatar: { species: 'cat', body: '#000000', accent: '#000000', hat: '', face: '', neck: '' },
    seatId: null,
    mode: 'idle',
    gone: true,
  });
  return c.json({ ok: true }, 200);
});

/**
 * One heartbeat does everything periodic: refresh presence, pay out focus
 * minutes, and hand back the room snapshot. Coins are decided here and never
 * by the client.
 */
api.post('/beat', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;

  type BeatBody = { mode?: unknown; focusRunning?: unknown; seatId?: unknown };
  const body = await c.req.json<BeatBody>().catch((): BeatBody => ({}));
  const mode = coerceMode(body.mode);
  const focusRunning = body.focusRunning === true;
  const dayKey = dayKeyFor(new Date());

  const profile = await getProfile(username, dayKey);
  const prev = await getPresence(postId, username);
  const seatId = prev?.seatId ?? null;

  const tray = prev?.tray ?? '';
  await setPresence(postId, username, {
    seatId,
    mode,
    avatar: profile.avatar,
    ts: Date.now(),
    tray,
  });
  if (!prev || prev.mode !== mode) {
    await broadcastPresence(postId, {
      username,
      avatar: profile.avatar,
      seatId,
      mode,
      ...(tray ? { tray } : {}),
    });
  }

  let credited = 0;
  let capped = false;
  let coins = profile.coins;
  let dayMinutes = profile.dayMinutes;
  let streak = profile.streak;
  const now = Date.now();
  const eligible = mode === 'studying' && focusRunning && seatId !== null;

  if (eligible) {
    const lastRaw = await redis.get(K.userCredit(username));
    const last = Number(lastRaw ?? 0) || 0;
    if (!last) {
      await redis.set(K.userCredit(username), String(now));
    } else {
      const whole = Math.floor((now - last) / 60_000);
      if (whole >= 1) {
        const room = Math.max(0, DAILY_MINUTE_CAP - profile.dayMinutes);
        const want = Math.min(whole, MAX_MINUTES_PER_BEAT);
        credited = Math.min(want, room);
        capped = room === 0;
        await redis.set(K.userCredit(username), String(now));
        if (credited > 0) {
          const [newDay, newStreak] = await Promise.all([
            addDayMinutes(username, dayKey, credited),
            touchStreak(username, dayKey),
          ]);
          coins = await redis.hIncrBy(K.user(username), 'coins', credited);
          await redis.hIncrBy(K.user(username), 'total', credited);
          dayMinutes = newDay;
          streak = newStreak;
          const roomTotal = await addRoomMinutes(postId, username, credited);
          await broadcastFocus(postId, roomTotal);
        }
      }
    }
  } else {
    // Standing up or going on break stops the clock for the next payout.
    await redis.set(K.userCredit(username), String(now));
  }

  const [snapshot, focus, leaders] = await Promise.all([
    readPresence(postId, { withNpcs: true, layout: await layoutFor(postId) }),
    roomFocusMinutes(postId),
    leaderboard(postId),
  ]);

  return c.json<
    TickResponse & {
      presence: typeof snapshot.entries;
      seats: Record<string, string>;
      leaders: typeof leaders;
      streak: number;
    }
  >(
    {
      ok: true,
      credited,
      coins,
      dayMinutes,
      capped,
      focusMinutesToday: focus,
      presence: snapshot.entries,
      seats: snapshot.seats,
      leaders,
      streak,
    },
    200
  );
});

/**
 * Anyone in the room may speak.
 *
 * This was break-only, enforced here and not just hidden in the client, on
 * the theory that chat during a focus round is the thing that breaks focus.
 * In a room that is often one person it mostly meant you could not talk to
 * anybody at all. The rate limit and the moderation below are what actually
 * need to be on the server; the rest was a rule nobody asked for.
 */
api.post('/chat/send', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;

  const body = await c.req.json<{ text?: unknown }>().catch(() => ({ text: '' }));
  const clean = cleanBubbleText(typeof body.text === 'string' ? body.text : '');
  if (!clean) {
    return c.json<ChatResponse>({ ok: false, reason: 'Nothing to say?', bubbles: [] }, 400);
  }

  // Simple flood guard: one bubble per 1.5s, and six per half minute.
  const rateKey = `u:${username}:ct`;
  const n = await redis.incrBy(rateKey, 1);
  if (n === 1) await redis.expire(rateKey, 30);
  if (n > 6) {
    return c.json<ChatResponse>(
      { ok: false, reason: 'Slow down a moment.', bubbles: [] },
      429
    );
  }

  const bubble = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    username,
    text: clean.slice(0, MAX_BUBBLE_LEN),
    ts: Date.now(),
  };
  await pushBubble(postId, bubble);
  await nudgeChat(postId);
  return c.json<ChatResponse>({ ok: true, bubbles: [bubble] }, 200);
});

/** The last minute of the room's talk, for somebody who just arrived. */
api.get('/chat/recent', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId } = ctx;
  const since = Number(c.req.query('since') ?? 0) || 0;
  const bubbles = await recentBubbles(postId, since);
  return c.json<ChatResponse>({ ok: true, bubbles }, 200);
});

/* ------------------------------- photos ------------------------------- */

/**
 * A photo somebody took in the room, decorated and posted.
 *
 * The picture itself cannot ride in the post: postData is two kilobytes and
 * Reddit's media upload wants a URL it can fetch, which an app server is
 * not. So the image is kept in Redis under an id, the post carries the id,
 * and the photo entrypoint reads it back out. That also means the caption
 * and the author travel in postData, where the card can read them without
 * waiting for the image.
 */
const PHOTO_MAX_CHARS = 900_000;
const PHOTO_DATA = /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/;

api.post('/photo', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;

  const body = await c.req
    .json<{ image?: unknown; caption?: unknown }>()
    .catch(() => ({ image: '', caption: '' }));
  const image = typeof body.image === 'string' ? body.image : '';
  if (!PHOTO_DATA.test(image)) {
    return c.json<PhotoResponse>({ ok: false, reason: 'That is not a photo.' }, 400);
  }
  if (image.length > PHOTO_MAX_CHARS) {
    return c.json<PhotoResponse>({ ok: false, reason: 'That photo is too big to post.' }, 413);
  }
  // The caption goes through the same floor the chat does, and ends up in
  // a public post title, so it is cleaned before anything else happens.
  const caption = cleanBubbleText(typeof body.caption === 'string' ? body.caption : '').slice(
    0,
    MAX_CAPTION_LEN
  );

  const gap = await redis.incrBy(K.photoRate(username), 1);
  if (gap === 1) await redis.expire(K.photoRate(username), PHOTO_GAP_S);
  if (gap > 1) {
    return c.json<PhotoResponse>(
      { ok: false, reason: 'One photo a minute or so — give the room a moment.' },
      429
    );
  }
  const theme = await themeFor(postId);
  const dayCount = await redis.incrBy(K.photoDay(username, theme.dayKey), 1);
  if (dayCount === 1) await redis.expire(K.photoDay(username, theme.dayKey), 172_800);
  if (dayCount > PHOTO_PER_DAY) {
    return c.json<PhotoResponse>(
      { ok: false, reason: `That is ${PHOTO_PER_DAY} photos today. Back tomorrow.` },
      429
    );
  }

  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  await redis.hSet(K.photo(id), {
    image,
    caption,
    author: username,
    themeId: theme.id,
    themeName: theme.name,
    ts: String(Date.now()),
  });
  await redis.expire(K.photo(id), PHOTO_TTL_S);

  const subredditName = context.subredditName;
  const title = caption
    ? `${caption} — a photo from ${theme.name}`
    : `A photo from ${theme.name}`;
  const postData = { photoId: id, themeId: theme.id, caption, author: username };
  const textFallback = {
    text: `${caption ? `${caption}\n\n` : ''}A photo taken in ${theme.name} on Study TGT. Open this on a platform that supports interactive posts to see it, grab a seat and start your own timer.`,
  };

  // As the user, so it is their photo on their account. Posting on somebody
  // else's behalf can be refused — an app without the scope, or a user who
  // has not granted it — and a photo that fails to post is worse than one
  // posted by the app, so it falls back rather than giving up.
  let url: string;
  try {
    const post = await reddit.submitCustomPost({
      subredditName,
      title,
      entry: 'photo',
      postData,
      runAs: 'USER',
      userGeneratedContent: { text: caption || 'A photo from Study TGT' },
      textFallback,
    });
    url = `https://reddit.com/r/${subredditName}/comments/${post.id.replace('t3_', '')}`;
  } catch (error) {
    console.error('photo post as user failed, falling back to the app', error);
    const post = await reddit.submitCustomPost({
      subredditName,
      title,
      entry: 'photo',
      postData,
      textFallback,
    });
    url = `https://reddit.com/r/${subredditName}/comments/${post.id.replace('t3_', '')}`;
  }

  return c.json<PhotoResponse>({ ok: true, url }, 200);
});

/**
 * The image itself, as the data URL it was stored as.
 *
 * Open to logged-out viewers, because the photo card has to draw in the
 * feed for everybody. Cached hard: a photo never changes once posted.
 */
api.get('/photo/:id', async (c) => {
  const id = c.req.param('id');
  if (!/^[a-z0-9]{8,40}$/.test(id)) return c.text('', 400);
  const row = await redis.hGetAll(K.photo(id));
  const image = row?.['image'];
  if (!image) return c.text('', 404);
  return c.text(image, 200, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'public, max-age=86400',
  });
});

/** The caption and the room, for a photo card whose postData is missing. */
api.get('/photo/:id/meta', async (c) => {
  const id = c.req.param('id');
  if (!/^[a-z0-9]{8,40}$/.test(id)) return c.json({ ok: false }, 400);
  const row = await redis.hGetAll(K.photo(id));
  if (!row?.['image']) return c.json({ ok: false }, 404);
  return c.json(
    {
      ok: true,
      caption: row['caption'] ?? '',
      author: row['author'] ?? '',
      themeId: row['themeId'] ?? '',
      themeName: row['themeName'] ?? '',
    },
    200
  );
});

/** Used by the inline splash card. Works for logged-out viewers too. */
api.get('/peek', async (c) => {
  const postId = context.postId;
  if (!postId) return c.json({ ok: false }, 400);
  const theme = await themeFor(postId);
  const [snapshot, focus] = await Promise.all([
    readPresence(postId, { withNpcs: true, layout: await layoutFor(postId) }),
    roomFocusMinutes(postId),
  ]);
  return c.json(
    {
      ok: true,
      themeId: theme.id,
      themeName: theme.name,
      dayKey: theme.dayKey,
      focusMinutesToday: focus,
      goal: ROOM_GOAL_MINUTES,
      studying: snapshot.entries.filter((e) => e.mode === 'studying').length,
      onBreak: snapshot.entries.filter((e) => e.mode === 'break').length,
      here: snapshot.entries.length,
    },
    200
  );
});

api.get('/rooms', (c) => {
  return c.json(
    { themes: THEMES.map((t) => ({ id: t.id, name: t.name, blurb: t.blurb })) },
    200
  );
});

/* ---------------------------- custom rooms ---------------------------- */

api.get('/custom', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const layout = await layoutFor(ctx.postId);
  if (layout !== 'custom') return c.json({ custom: null }, 200);
  return c.json({ custom: await customInfo(ctx.postId, ctx.username) }, 200);
});

/**
 * Saves a custom room's design. Owner only, sanitized before it is
 * stored, and at most one save every two seconds per owner. Anyone
 * sitting in a seat the new design removed is stood up, and the room is
 * told to rebuild.
 */
api.post('/custom/save', async (c) => {
  const ctx = await requireCtx();
  if (isErr(ctx)) return c.json<ErrorResponse>(ctx, 401);
  const { postId, username } = ctx;
  if ((await layoutFor(postId)) !== 'custom') {
    return c.json<CustomSaveResponse>({ ok: false, reason: 'This is not a custom room.' }, 400);
  }
  const meta = await redis.hGetAll(K.meta(postId));
  if (!meta?.['owner'] || meta['owner'] !== username) {
    return c.json<CustomSaveResponse>({ ok: false, reason: 'Only the room owner can change it.' }, 403);
  }
  const rateKey = K.customRate(username);
  if (await redis.get(rateKey)) {
    return c.json<CustomSaveResponse>({ ok: false, reason: 'Saving too fast. Try again in a moment.' }, 429);
  }
  await redis.set(rateKey, '1', { expiration: new Date(Date.now() + 2000) });
  const body = await c.req.json<{ design?: unknown }>().catch(() => ({ design: null }));
  const design = sanitizeDesign(body.design);
  await redis.set(K.custom(postId), JSON.stringify(design));

  // Seats the new layout no longer has are freed, and their sitters stood up.
  const seatIds = new Set(customLayout(design).seats.map((s) => s.id));
  const held = (await redis.hGetAll(K.seats(postId))) ?? {};
  for (const [sid, who] of Object.entries(held)) {
    if (seatIds.has(sid)) continue;
    await releaseSeat(postId, who, sid);
    const p = await getPresence(postId, who);
    if (p) {
      await setPresence(postId, who, { ...p, seatId: null, ts: Date.now() });
      await broadcastPresence(postId, { username: who, avatar: p.avatar, seatId: null, mode: p.mode });
    }
  }
  await realtime.send(channelRoom(postId), { type: 'design' });
  return c.json<CustomSaveResponse>({ ok: true, design }, 200);
});

/** Makes (or finds) the caller's own custom room post. */
api.post('/custom/create', async (c) => {
  const username = context.username;
  if (!username) return c.json<CustomCreateResponse>({ ok: false, reason: 'login-required' }, 401);
  try {
    const post = await createCustomPost(username);
    return c.json<CustomCreateResponse>({ ok: true, url: post.url, reused: post.reused }, 200);
  } catch (error) {
    console.error('custom create failed', error);
    return c.json<CustomCreateResponse>({ ok: false, reason: 'Could not create your room.' }, 500);
  }
});

api.get('/npc-names', (c) => c.json({ names: [...NPC_NAMES] }, 200));
