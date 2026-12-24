import { describe, expect, it } from 'vitest';
import { STUD_HEIGHT } from '../scenery/studs';
import { Footing, SOLES_BELOW_CENTRE } from './footing';

const DT = 1 / 60;

describe('Footing', () => {
  it('hides the instant lift of the capsule at take-off', () => {
    const footing = new Footing();
    let centre = 0.92;
    footing.reset(centre);
    for (let i = 0; i < 60; i += 1) footing.update(DT, centre, 0);
    let drawn = centre + footing.shift;
    footing.liftedBy(0.27);
    centre += 0.27;
    for (let frame = 0; frame < 15; frame += 1) {
      centre += 8.4 * DT;
      const next = centre + footing.update(DT, centre, null);
      expect(next - drawn).toBeGreaterThan(0);
      expect(next - drawn).toBeLessThan(0.19);
      drawn = next;
    }
  });

  it.each([0, STUD_HEIGHT])('keeps the soles %d above the surface however the capsule sways', (soleRise) => {
    const footing = new Footing(soleRise);
    footing.reset(0.9);
    for (let i = 0; i < 120; i += 1) {
      const centre = 0.88 + Math.sin(i / 9) * 0.03;
      footing.update(DT, centre, 0);
      if (i < 30) continue;
      expect(Math.abs(centre + footing.shift - SOLES_BELOW_CENTRE - soleRise)).toBeLessThan(0.02);
    }
  });

  it('climbs onto a caught edge instead of popping up', () => {
    const footing = new Footing();
    footing.reset(7.6);
    let drawn = 7.6;
    for (let i = 0; i < 30; i += 1) {
      const centre = Math.min(7.6 + i * 0.03, 7.9);
      const next = centre + footing.update(DT, centre, 7);
      expect(next - drawn).toBeLessThan(0.15);
      drawn = next;
    }
    expect(drawn - SOLES_BELOW_CENTRE).toBeCloseTo(7, 1);
  });
});
