import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { createRoomPost } from '../core/post';

export const scheduler = new Hono();

/** One recurring job posts the room for the new day. */
scheduler.post('/daily-room', async (c) => {
  try {
    const post = await createRoomPost();
    console.log(
      post.reused
        ? `daily-room: ${post.id} already existed for today`
        : `daily-room: created ${post.id} (${post.themeName})`
    );
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  } catch (error) {
    console.error('daily-room failed', error);
    return c.json<TaskResponse>({ status: 'error' }, 500);
  }
});
