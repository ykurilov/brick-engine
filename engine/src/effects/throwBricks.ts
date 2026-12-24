import type { Vec3 } from '../scenery/blockBuilder';
import { createEmitter } from './emitter';

export type BrickThrow = 'sparkle' | 'confetti' | 'bigConfetti';

export const thrownBricks = createEmitter<{ kind: BrickThrow; position: Vec3 }>();

/** Throws up small flying bricks: a handful of golden ones, colourful confetti or a lot of it. */
export function throwBricks(kind: BrickThrow, position: Vec3) {
  thrownBricks.emit({ kind, position });
}
