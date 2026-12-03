import { Hono } from 'hono';
import { createRoomPost } from '../core/post';

export const triggers = new Hono();

/** Make sure a freshly installed subreddit has a room to walk into. */
triggers.post('/on-app-install', async (c) => {
  try {
    const post = await createRoomPost();
    console.log(`on-app-install: room post ${post.id}`);
  } catch (error) {
    console.error('on-app-install failed', error);
  }
  return c.json({ status: 'ok' }, 200);
});
