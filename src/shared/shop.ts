import type { ShopItem } from './types';

export const SHOP: ShopItem[] = [
  { id: 'hat_beanie', name: 'Knit beanie', slot: 'hat', price: 40 },
  { id: 'hat_grad', name: 'Graduation cap', slot: 'hat', price: 120 },
  { id: 'hat_bow', name: 'Ribbon bow', slot: 'hat', price: 35 },
  { id: 'hat_crown', name: 'Paper crown', slot: 'hat', price: 200 },
  { id: 'hat_cones', name: 'Party cone', slot: 'hat', price: 60 },
  { id: 'face_glasses', name: 'Round glasses', slot: 'face', price: 50 },
  { id: 'face_shades', name: 'Cool shades', slot: 'face', price: 90 },
  { id: 'face_monocle', name: 'Monocle', slot: 'face', price: 150 },
  { id: 'neck_scarf', name: 'Wool scarf', slot: 'neck', price: 45 },
  { id: 'neck_collar', name: 'Bell collar', slot: 'neck', price: 30 },
  { id: 'neck_tie', name: 'Tiny tie', slot: 'neck', price: 70 },
  { id: 'neck_phones', name: 'Headphones', slot: 'neck', price: 110 },
];

export const SHOP_BY_ID: Record<string, ShopItem> = Object.fromEntries(
  SHOP.map((i) => [i.id, i])
);

export const FREE_ITEMS = ['neck_collar'];
