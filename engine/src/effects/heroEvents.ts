import { createEmitter } from './emitter';

export type HeroMove = 'jump' | 'bounce' | 'land' | 'step' | 'plunge' | 'appear';

export interface HeroEvent {
  move: HeroMove;
  /** Where the soles are. */
  x: number;
  y: number;
  z: number;
  /** 0..1 */
  strength: number;
}

/** What the hero does, for effects around it. The hero does not know who listens. */
export const heroEvents = createEmitter<HeroEvent>();
