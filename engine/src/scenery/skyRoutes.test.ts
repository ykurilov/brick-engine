import { expect, it } from 'vitest';
import { decor } from '../decor';
import type { SceneDescription } from '../scene/sceneDescription';
import { BOAT_LENGTH, checkSkyAround, nearest, skyOver } from './skyRoutes.checks';

const meadow = (width: number, depth: number): SceneDescription => ({
  spawn: { position: [0, 2, 0], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [width, 2, depth], color: '#4caf50' }],
});

const TOWN: SceneDescription = {
  spawn: { position: [0, 2.2, 9], heading: Math.PI },
  platforms: [
    { id: 'centre', position: [0, 0, 0], size: [34, 2, 34], color: '#7ccf5c' },
    { id: 'harbour', position: [27, 0, 0], size: [14, 2, 20], color: '#f2d28a' },
    { id: 'park', position: [-27, 0, 0], size: [14, 2, 20], color: '#7ccf5c' },
    { id: 'south', position: [0, 0, 33], size: [24, 2, 14], color: '#f2d28a' },
  ],
  movingPlatforms: [
    { id: 'ferry', position: [0, 0.6, 21.5], size: [5, 0.8, 3], color: '#e0a526', axis: 'z', amplitude: 2.5, speed: 0.5 },
  ],
  props: [decor.windmill([-30, 1, 5]), decor.lighthouse([31, 1, -6]), decor.sailboat([48, -13.6, 0]), decor.sailboat([-20, -13.6, 30])],
};

/** Rows of sailboats on both sides of a meadow. */
const harbour = (away: number): SceneDescription => ({
  ...meadow(20, 20),
  props: [-away, away].flatMap((x) => Array.from({ length: 13 }, (_, i) => decor.sailboat([x, -13.6, i * 6 - 36]))),
});

checkSkyAround('a small meadow', meadow(20, 20));
checkSkyAround('a huge meadow', meadow(240, 180));
checkSkyAround('a long wide road', meadow(90, 400));
checkSkyAround('a town on islands', TOWN);

it.each([18, 22, 26, 30, 34])('boats never sail through sailboats of the scene %i metres away', (away) => {
  const { occupied, boats } = skyOver(harbour(away));
  expect(boats.length).toBeGreaterThan(0);
  const routes = boats.map((b) => ({ at: () => [b.x, 0, b.z], radius: b.orbit + BOAT_LENGTH / 2 }));
  expect(nearest(occupied, routes)).toBeGreaterThan(0);
});
