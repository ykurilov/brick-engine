export interface SeededRandom {
  /** 0..1 */
  next(): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(probability: number): boolean;
}

/** Same seed, same world: every player and every reload sees identical scenery. */
export function createSeededRandom(seed: number): SeededRandom {
  let state = seed >>> 0;
  // Mulberry32 by Tommy Ettinger (CC0)
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: (items) => items[Math.min(items.length - 1, Math.floor(next() * items.length))],
    chance: (probability) => next() < probability,
  };
}
