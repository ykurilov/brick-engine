import { createContext, useContext } from 'react';
import type { ControlledHero, Hero } from './hero/hero';
import type { SceneDescription } from './scene/sceneDescription';

export type WorldEvent =
  | { type: 'jumped' | 'tossed' | 'appeared' }
  /** `strength` is 0.3 to 1. */
  | { type: 'landed'; strength: number }
  /** While the hero stays on a danger the event repeats about once a second. A spring tells once, until the hero leaves it. */
  | { type: 'touched'; kind: 'lava' | 'saw' | 'spring'; id: string }
  /** A vanishing platform has dropped from under the hero. */
  | { type: 'vanished'; id: string }
  | { type: 'entered' | 'left'; zone: string }
  /** The hero is below `fallHeight`. Comes once; the hero goes on falling until the game places it. */
  | { type: 'fell' };

export interface WorldState {
  scene: SceneDescription;
  hero: ControlledHero;
  emit(event: WorldEvent): void;
  nameBadges: boolean;
  /** Nothing has been shown to the player yet. */
  isRehearsing: boolean;
}

export const WorldContext = createContext<WorldState | null>(null);

export function useWorld(): WorldState {
  const world = useContext(WorldContext);
  if (!world) throw new Error('Это работает только внутри <World>.');
  return world;
}

/** The hero of the <World> around. */
export const useHero = (): Hero => useWorld().hero;
