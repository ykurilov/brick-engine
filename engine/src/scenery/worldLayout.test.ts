import { describe, expect, it } from 'vitest';
import type { SceneDescription } from '../scene/sceneDescription';
import { planWorld, readCourseShape, type CourseShape } from './worldLayout';
import { checkSceneryAround } from './worldLayout.checks';

const ONE_PLATFORM: SceneDescription = {
  spawn: { position: [0, 2, 0], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [20, 2, 20], color: '#4caf50' }],
};

/** A long course that turns right halfway. */
function windingCourse(): CourseShape {
  const path: [number, number, number][] = [];
  for (let i = 0; i < 30; i += 1) path.push([0, 1 + i * 0.3, -i * 8]);
  for (let i = 1; i < 30; i += 1) path.push([i * 8, 10 + i * 0.3, -232]);
  const platforms = path.map(([x, y, z]) => ({ x, z, halfX: 3, halfZ: 3, top: y, bottom: y - 1.4 }));
  return {
    path,
    platforms,
    anchors: [platforms[0], platforms[20], platforms[platforms.length - 1]],
    castle: path[path.length - 1],
  };
}

checkSceneryAround('a long winding course', windingCourse());
checkSceneryAround('a single platform', readCourseShape(ONE_PLATFORM));

describe('scenery that is described in part', () => {
  const kinds = (scenery: SceneDescription['scenery']) =>
    planWorld(readCourseShape({ ...ONE_PLATFORM, scenery })).islands.map(({ kind }) => kind);

  it('has no castle when the scene does not want one', () => {
    expect(kinds({ castle: false })).not.toContain('castle');
    expect(kinds({ castle: false })).toContain('mesa');
  });

  it('chooses the rest itself', () => {
    expect(kinds({ rockColumns: [[0, 1, 0]] })).toEqual(expect.arrayContaining(['pillar', 'castle']));
  });
});
