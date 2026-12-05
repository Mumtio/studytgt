import { PIECES } from '../../shared/custom';
import { DEFAULT_ENV, type Make, type PieceEnv, type PieceOut } from './kit';
import { LIBRARY_PIECES } from './library';
import { LODGE_PIECES } from './lodge';
import { GREENHOUSE_PIECES } from './greenhouse';
import { PARK_PIECES } from './park';
import { TRAIN_PIECES } from './train';

/**
 * Every piece's factory, by id. The shared catalog in shared/custom.ts
 * says what a piece is; this says what it looks like.
 */
export const MAKERS: Record<string, Make> = {
  ...LIBRARY_PIECES,
  ...LODGE_PIECES,
  ...GREENHOUSE_PIECES,
  ...PARK_PIECES,
  ...TRAIN_PIECES,
};

/** Catalog ids that have no factory yet. The test suite holds this at zero. */
export function missingMakers(): string[] {
  return PIECES.filter((p) => !MAKERS[p.id]).map((p) => p.id);
}

export function buildPiece(id: string, tint: number, env: PieceEnv = DEFAULT_ENV): PieceOut | null {
  const make = MAKERS[id];
  return make ? make(tint, env) : null;
}

export type { PieceEnv, PieceOut };
