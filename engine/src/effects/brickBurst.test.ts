import { describe, expect, it } from 'vitest';
import { BrickBursts, BURSTS, type Brick } from './brickBurst';

describe('BrickBursts', () => {
  it('throws bricks up around the given place and hides every one of them in the end', () => {
    const bursts = new BrickBursts(200);
    const shown = new Map<number, Brick>();
    bursts.throwUp(BURSTS.confetti, 5, 20, -140, 1, () => {});
    expect(bursts.update(0.2, (i, brick) => shown.set(i, brick))).toBe(BURSTS.confetti.count);
    for (const { x, y, z, width } of shown.values()) {
      expect(Math.hypot(x - 5, z + 140)).toBeLessThan(2);
      expect(y).toBeGreaterThan(20);
      expect(width).toBeGreaterThan(0);
    }
    for (let t = 0; t < 3; t += 0.05) bursts.update(0.05, (i, brick) => shown.set(i, brick));
    expect(bursts.update(0.05, () => {})).toBe(0);
    expect([...shown.values()].every(({ width }) => width === 0)).toBe(true);
  });

  it('keeps dust on the floor', () => {
    const bursts = new BrickBursts(50);
    bursts.throwUp(BURSTS.land, 0, 3, 0, 1, () => {});
    for (let t = 0; t < 1; t += 0.02) bursts.update(0.02, (_, { y }) => expect(y).toBeGreaterThanOrEqual(3));
  });
});
