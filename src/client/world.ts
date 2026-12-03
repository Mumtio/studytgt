import type { Theme } from '../shared/rooms';
import { buildBakery } from './bakery';
import { buildPark } from './park';
import { buildTrain } from './train';
import { buildRoom } from './scene';
import { setShading } from './mats';
import type { RoomBuild } from './voxel';

/**
 * Builds whichever room this theme is set in. A theme names its layout, so
 * adding a room is adding a builder here and a layout in shared/rooms.ts.
 */
export function buildWorld(theme: Theme): RoomBuild {
  // Before anything is built, because every material in the room — and every
  // avatar added to it afterwards — is made through mats.ts and reads this.
  setShading(theme.look === 'storybook' ? 'toon' : 'standard');
  if (theme.layout === 'park') return buildPark(theme);
  if (theme.layout === 'bakery') return buildBakery(theme);
  if (theme.layout === 'train') return buildTrain(theme);
  return buildRoom(theme);
}
