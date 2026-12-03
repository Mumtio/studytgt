import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { createBakeryPosts, createParkPosts, createRoomPost } from '../core/post';

export const menu = new Hono();

menu.post('/room-create', async (c) => {
  try {
    const post = await createRoomPost({ force: true });
    return c.json<UiResponse>(
      {
        navigateTo: post.url,
        showToast: `Opened ${post.themeName}`,
      },
      200
    );
  } catch (error) {
    console.error('room-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the room post.' }, 400);
  }
});

/**
 * Willow & Lantern Park, as four posts in one go: morning, afternoon, golden
 * hour and night. Posting them together is the point — they are four rooms
 * to walk into, not four days apart.
 */
menu.post('/park-create', async (c) => {
  try {
    const { posts, failed } = await createParkPosts();
    if (!posts.length) {
      return c.json<UiResponse>({ showToast: 'Could not create the park posts.' }, 400);
    }
    const toast = failed.length
      ? `Opened ${posts.length} of 4 park rooms. ${failed.length} failed, see the logs.`
      : 'Opened all four park rooms: morning, afternoon, golden hour, night.';
    return c.json<UiResponse>({ navigateTo: posts[0]!.url, showToast: toast }, 200);
  } catch (error) {
    console.error('park-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the park posts.' }, 400);
  }
});

/**
 * Buttercup Bakery, as five posts in one go: morning, afternoon, rain,
 * evening and after closing. Posted together for the same reason the park
 * is — they are five rooms to walk into, not five days apart.
 */
menu.post('/bakery-create', async (c) => {
  try {
    const { posts, failed } = await createBakeryPosts();
    if (!posts.length) {
      return c.json<UiResponse>({ showToast: 'Could not create the bakery posts.' }, 400);
    }
    const toast = failed.length
      ? `Opened ${posts.length} of 5 bakery rooms. ${failed.length} failed, see the logs.`
      : 'Opened all five bakery rooms: morning, afternoon, rain, evening, after closing.';
    return c.json<UiResponse>({ navigateTo: posts[0]!.url, showToast: toast }, 200);
  } catch (error) {
    console.error('bakery-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the bakery posts.' }, 400);
  }
});
