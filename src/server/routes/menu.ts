import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import {
  createGreenhousePost,
  createLodgePost,
  createParkPosts,
  createRoomPost,
  createTrainPost,
  createCustomPost,
} from '../core/post';
import { context } from '@devvit/web/server';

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

/** The Slow Train: one carriage, one post. */
menu.post('/train-create', async (c) => {
  try {
    const post = await createTrainPost();
    return c.json<UiResponse>(
      { navigateTo: post.url, showToast: `Opened ${post.themeName}` },
      200
    );
  } catch (error) {
    console.error('train-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the train post.' }, 400);
  }
});

/** Fern & Bloom Greenhouse: one conservatory, one post. */
menu.post('/greenhouse-create', async (c) => {
  try {
    const post = await createGreenhousePost();
    return c.json<UiResponse>(
      { navigateTo: post.url, showToast: `Opened ${post.themeName}` },
      200
    );
  } catch (error) {
    console.error('greenhouse-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the greenhouse post.' }, 400);
  }
});

/** Snowfall Lodge: one room, one post. */
menu.post('/lodge-create', async (c) => {
  try {
    const post = await createLodgePost();
    return c.json<UiResponse>(
      { navigateTo: post.url, showToast: `Opened ${post.themeName}` },
      200
    );
  } catch (error) {
    console.error('lodge-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the lodge post.' }, 400);
  }
});

/**
 * Any member's own room. One each: asking again opens the one you have.
 */
menu.post('/custom-create', async (c) => {
  const username = context.username;
  if (!username) return c.json<UiResponse>({ showToast: 'Sign in to make a room.' }, 400);
  try {
    const post = await createCustomPost(username);
    return c.json<UiResponse>(
      {
        navigateTo: post.url,
        showToast: post.reused ? 'Opening your study room.' : 'Made your study room. Press Build to furnish it.',
      },
      200
    );
  } catch (error) {
    console.error('custom-create failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create your room.' }, 400);
  }
});
