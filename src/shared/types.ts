import type { LayoutId } from './rooms';
import type { CustomDesign } from './custom';

export type Species = 'cat' | 'dog' | 'panda' | 'bunny';
export type Mode = 'idle' | 'studying' | 'break';
export type Slot = 'hat' | 'face' | 'neck';

export type Avatar = {
  species: Species;
  body: string;
  accent: string;
  hat: string;
  face: string;
  neck: string;
};

export type Profile = {
  username: string;
  avatar: Avatar;
  coins: number;
  owned: string[];
  totalFocusMin: number;
  streak: number;
  dayMinutes: number;
  onboarded: boolean;
};

export type ShopItem = {
  id: string;
  name: string;
  slot: Slot;
  price: number;
};

export type PresenceEntry = {
  username: string;
  avatar: Avatar;
  seatId: string | null;
  mode: Mode;
  npc?: boolean;
  /**
   * What is on the surface in front of this seat, as shared/menu.ts
   * writes it: "M01|M06", "M01|", "|M06" or "". Absent means nothing,
   * which is what every room but the lodge sends.
   */
  tray?: string;
};

export type RoomInfo = {
  postId: string;
  themeId: string;
  themeName: string;
  /** Which room the theme is set in, so the client knows its seat list. */
  layout: LayoutId;
  dayKey: string;
  focusMinutesToday: number;
  goal: number;
};

export type LeaderRow = { username: string; minutes: number };

export type Bubble = { id: string; username: string; text: string; ts: number };

export type InitResponse = {
  type: 'init';
  room: RoomInfo;
  profile: Profile;
  seats: Record<string, string>;
  presence: PresenceEntry[];
  shop: ShopItem[];
  leaders: LeaderRow[];
  channels: { room: string; brk: string };
  serverTime: number;
  /** Only in a custom room: its design, who owns it, and whether you may edit. */
  custom?: CustomInfo;
};

export type CustomInfo = { design: CustomDesign; owner: string; canEdit: boolean };
export type CustomSaveResponse = { ok: boolean; reason?: string; design?: CustomDesign };
export type CustomCreateResponse = { ok: boolean; reason?: string; url?: string; reused?: boolean };

export type SitResponse = { ok: boolean; reason?: string; seats: Record<string, string> };
export type TickResponse = {
  ok: boolean;
  credited: number;
  coins: number;
  dayMinutes: number;
  capped: boolean;
  focusMinutesToday: number;
};
export type BuyResponse = { ok: boolean; reason?: string; coins: number; owned: string[] };
export type ChatResponse = { ok: boolean; reason?: string; bubbles: Bubble[] };

/** What came back from ordering, which is only ever a confirmed tray. */
export type TrayResponse = { ok: boolean; reason?: string; tray: string };

/** What came back from posting a decorated photo to the subreddit. */
export type PhotoResponse = { ok: boolean; reason?: string; url?: string };

/** The longest caption that can be written on a photo. */
export const MAX_CAPTION_LEN = 60;
export type ErrorResponse = { status: 'error'; message: string };

export const DAILY_MINUTE_CAP = 300;
export const ROOM_GOAL_MINUTES = 600;
export const MAX_BUBBLE_LEN = 120;
