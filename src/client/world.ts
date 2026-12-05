import { layoutForTheme, type Layout, type Theme } from '../shared/rooms';
import { customLayout, starterDesign, type CustomDesign } from '../shared/custom';
import { buildCustom } from './custom';
import { buildGreenhouse } from './greenhouse';
import { buildLodge } from './lodge';
import { buildPaper } from './paper';
import { buildParlour } from './parlour';
import { buildObservatory } from './observatory';
import { buildPark } from './park';
import { buildPetal } from './petal';
import { buildTeahouse } from './teahouse';
import { buildVinyl } from './vinyl';
import { buildWillow } from './willow';
import { buildTrain } from './train';
import { buildRoom } from './scene';
import { setShading } from './mats';
import type { RoomBuild } from './voxel';

/**
 * The design a custom room is built from. Set from /api/init (and by the
 * build mode as its owner edits), read whenever the room is rebuilt.
 */
let design: CustomDesign = starterDesign();
export function setCustomDesign(next: CustomDesign): void {
  design = next;
}
export function customDesign(): CustomDesign {
  return design;
}

/** The layout a theme plays as; a custom room's comes from its design. */
export function layoutFor(theme: Theme): Layout {
  return theme.layout === 'custom' ? customLayout(design) : layoutForTheme(theme);
}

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
  if (theme.layout === 'custom') return buildCustom(theme, design);
  if (theme.layout === 'greenhouse') return buildGreenhouse(theme);
  if (theme.layout === 'lodge') return buildLodge(theme);
  if (theme.layout === 'observatory') return buildObservatory(theme);
  if (theme.layout === 'petal') return buildPetal(theme);
  if (theme.layout === 'teahouse') return buildTeahouse(theme);
  if (theme.layout === 'vinyl') return buildVinyl(theme);
  if (theme.layout === 'willow') return buildWillow(theme);
  return buildRoom(theme);
}
