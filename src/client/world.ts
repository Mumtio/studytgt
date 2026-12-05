import type { Theme } from '../shared/rooms';
import { buildGreenhouse } from './greenhouse';
import { buildLodge } from './lodge';
import { buildPaper } from './paper';
import { buildParlour } from './parlour';
import { buildObservatory } from './observatory';
import { buildPark } from './park';
import { buildPetal } from './petal';
import { buildTeahouse } from './teahouse';
import { buildVinyl } from './vinyl';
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
  if (theme.layout === 'paper') return buildPaper(theme);
  if (theme.layout === 'park') return buildPark(theme);
  if (theme.layout === 'parlour') return buildParlour(theme);
  if (theme.layout === 'train') return buildTrain(theme);
  if (theme.layout === 'greenhouse') return buildGreenhouse(theme);
  if (theme.layout === 'lodge') return buildLodge(theme);
  if (theme.layout === 'observatory') return buildObservatory(theme);
  if (theme.layout === 'petal') return buildPetal(theme);
  if (theme.layout === 'teahouse') return buildTeahouse(theme);
  if (theme.layout === 'vinyl') return buildVinyl(theme);
  return buildRoom(theme);
}
