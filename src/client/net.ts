import { connectRealtime, disconnectRealtime } from '@devvit/web/client';
import type {
  BuyResponse,
  ChatResponse,
  InitResponse,
  PhotoResponse,
  LeaderRow,
  Mode,
  PresenceEntry,
  SitResponse,
  TickResponse,
  TrayResponse,
  CustomInfo,
  CustomSaveResponse,
  CustomCreateResponse,
} from '../shared/types';
import type { CustomDesign } from '../shared/custom';

export class NetError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'message' in data
        ? String((data as { message: unknown }).message)
        : data && typeof data === 'object' && 'reason' in data
          ? String((data as { reason: unknown }).reason)
          : `Request failed (${res.status})`;
    throw new NetError(msg, res.status);
  }
  return data as T;
}

const post = <T>(path: string, body?: unknown): Promise<T> =>
  call<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

export type BeatResult = TickResponse & {
  presence: PresenceEntry[];
  seats: Record<string, string>;
  leaders: LeaderRow[];
  streak: number;
};

export const Api = {
  init: () => call<InitResponse>('/api/init'),
  avatar: (avatar: unknown) => post<{ ok: boolean }>('/api/avatar', { avatar }),
  buy: (itemId: string) => post<BuyResponse>('/api/buy', { itemId }),
  sit: (seatId: string) => post<SitResponse>('/api/sit', { seatId }),
  stand: () => post<SitResponse>('/api/stand'),
  tray: (tray: string) => post<TrayResponse>('/api/tray', { tray }),
  leave: () => post<{ ok: boolean }>('/api/leave'),
  beat: (mode: Mode, focusRunning: boolean) =>
    post<BeatResult>('/api/beat', { mode, focusRunning }),
  chatSend: (text: string) => post<ChatResponse>('/api/chat/send', { text }),
  chatRecent: (since: number) =>
    call<ChatResponse>(`/api/chat/recent?since=${encodeURIComponent(String(since))}`),
  /** A decorated photo, on its way to being a post in the subreddit. */
  photo: (image: string, caption: string) =>
    post<PhotoResponse>('/api/photo', { image, caption }),
  customGet: () => call<{ custom: CustomInfo | null }>('/api/custom'),
  customSave: (design: CustomDesign) => post<CustomSaveResponse>('/api/custom/save', { design }),
  customCreate: () => post<CustomCreateResponse>('/api/custom/create'),
};

/** Presence and the room total are public, so they ride the shared channel. */
export type RoomMessage =
  | { type: 'presence'; entry: PresenceEntry & { gone?: boolean } }
  | { type: 'focus'; minutes: number }
  /** A custom room's owner saved a new design: fetch it and rebuild. */
  | { type: 'design' };

export function joinRoomChannel(channel: string, onMessage: (msg: RoomMessage) => void): () => void {
  connectRealtime<RoomMessage>({ channel, onMessage });
  return () => disconnectRealtime(channel);
}

/**
 * The break channel carries a contentless nudge only. Bubble text is fetched
 * from an endpoint that re-checks the caller is on break, so subscribing to
 * this channel while studying reveals nothing.
 */
export function joinBreakChannel(channel: string, onNudge: () => void): () => void {
  connectRealtime<{ type: string }>({
    channel,
    onMessage: (msg) => {
      if (msg?.type === 'chat') onNudge();
    },
  });
  return () => disconnectRealtime(channel);
}
