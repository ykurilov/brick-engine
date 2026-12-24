import { describe, expect, it } from 'vitest';
import { STUD_GONE_DISTANCE } from '../scenery/studs';
import { buildStudLevels, studLevelAt } from './studDetail';

describe('stud detail', () => {
  it('keeps the outline of a platform while its studs get cheaper', () => {
    const levels = buildStudLevels(true, (mesh) => mesh.platform([0, 0, 0], [6, 1, 6], '#ffffff'));
    const triangles = levels.map((g) => g.index!.count / 3);
    expect(triangles[1]).toBeLessThan(triangles[0] / 2);
    expect(triangles[2]).toBeLessThan(triangles[1] / 4);
    for (const g of levels) expect(g.boundingBox!.max.x).toBeCloseTo(3);
  });

  it('is one flat plate when the scene has no studs', () => {
    const levels = buildStudLevels(false, (mesh) => mesh.platform([0, 0, 0], [6, 1, 6], '#ffffff'));
    expect(levels).toHaveLength(1);
    expect(levels[0].boundingBox!.max.y).toBeCloseTo(0.5);
  });

  it('drops studs only where they have melted into the plate', () => {
    expect(studLevelAt(0, 2)).toBe(0);
    expect(studLevelAt(STUD_GONE_DISTANCE - 2, 2)).toBe(1);
    expect(studLevelAt(STUD_GONE_DISTANCE + 1, 1)).toBe(2);
  });

  it('does not flip back and forth on the border', () => {
    let level = studLevelAt(24.1, 0);
    expect(level).toBe(1);
    level = studLevelAt(23.9, level);
    expect(level).toBe(1);
    expect(studLevelAt(22, level)).toBe(0);
  });
});
