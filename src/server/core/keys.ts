/** All Redis keys live here so the shapes stay obvious in one place. */

export const K = {
  /** hash: profile fields for one user */
  user: (name: string) => `u:${name}`,
  /** number: minutes already credited to this user today (expires) */
  userDay: (name: string, dayKey: string) => `u:${name}:d:${dayKey}`,
  /** number: ms timestamp of the last minute credited to this user anywhere */
  userCredit: (name: string) => `u:${name}:lc`,

  /** hash: seatId -> username */
  seats: (postId: string) => `r:${postId}:s`,
  /** hash: username -> JSON presence entry */
  presence: (postId: string) => `r:${postId}:p`,
  /** number: total focus minutes logged in this room */
  focus: (postId: string) => `r:${postId}:f`,
  /** zset: username -> minutes focused in this room */
  board: (postId: string) => `r:${postId}:lb`,
  /** zset: ts -> JSON bubble */
  chat: (postId: string) => `r:${postId}:c`,
  /** hash: room meta (themeId, dayKey) */
  meta: (postId: string) => `r:${postId}:m`,

  /** hash: one shared photo — the image, its caption and who took it */
  photo: (id: string) => `ph:${id}`,
  /** number: photos this user has posted recently, for the rate limit */
  photoRate: (name: string) => `u:${name}:ph`,
  /** number: photos this user has posted today */
  photoDay: (name: string, dayKey: string) => `u:${name}:ph:${dayKey}`,

  /** string: a custom room's design, as sanitized JSON */
  custom: (postId: string) => `r:${postId}:cd`,
  /** string: the postId of the custom room a user owns */
  customOwned: (name: string) => `u:${name}:cr`,
  /** number: custom-room saves this user made recently, for the rate limit */
  customRate: (name: string) => `u:${name}:cs`,

  /** string: postId of the room created for a given day */
  dayPost: (dayKey: string) => `day:${dayKey}`,
} as const;

/** Presence rows older than this are treated as gone. */
export const PRESENCE_TTL_MS = 75_000;
/** Chat bubbles older than this are dropped from the replay window. */
export const CHAT_WINDOW_MS = 180_000;
/** A shared photo is kept three months, then it falls out of the cache. */
export const PHOTO_TTL_S = 7_776_000;
/** One photo per this many seconds per person, and this many in a day. */
export const PHOTO_GAP_S = 90;
export const PHOTO_PER_DAY = 8;

/** Day counters are kept two days so a late tick still lands. */
export const DAY_TTL_S = 172_800;

export function channelRoom(postId: string): string {
  return `room_${postId}`;
}
export function channelBreak(postId: string): string {
  return `brk_${postId}`;
}
