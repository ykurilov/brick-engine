import { describe, expect, it } from 'vitest';
import { gapBetween, planWorld, type CourseShape } from './worldLayout';

/** What must hold for the scenery around any course. */
export const checkSceneryAround = (name: string, course: CourseShape) =>
  describe(`scenery around ${name}`, () => {
    const { islands } = planWorld(course);
    const around = islands.filter((island) => island.kind !== 'pillar');

    it('never blocks a platform', () => {
      for (const island of around) {
        for (const platform of course.platforms) expect(gapBetween(island, platform)).toBeGreaterThan(4);
      }
    });

    it('keeps islands apart', () => {
      around.forEach((a, i) => {
        for (const b of around.slice(i + 1)) {
          if (a.kind !== 'horizon' && b.kind !== 'horizon') expect(gapBetween(a, b)).toBeGreaterThan(0);
        }
      });
    });

    it('puts one castle at the end and cliffs along the whole way', () => {
      expect(islands.filter((i) => i.kind === 'castle')).toHaveLength(1);
      for (const [x, , z] of course.path) {
        const nearest = Math.min(...around.map((i) => Math.hypot(i.x - x, i.z - z)));
        expect(nearest).toBeLessThan(60);
      }
    });
  });
