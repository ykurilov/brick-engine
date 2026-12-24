import { describe, expect, it } from 'vitest';
import type { SceneDescription } from '../scene/sceneDescription';
import { BIRDS_PER_FLOCK, balloonAt, birdAt, cloudAt, occupiedAreas, planClouds, planSkyLife } from './skyRoutes';
import { gapBetween, planWorld, readCourseShape, type Footprint } from './worldLayout';

/** Longer than the slowest sway of a balloon and the slowest drift of a cloud. */
const MOMENTS = Array.from({ length: 400 }, (_, i) => i * 0.5);

const BALLOON_RADIUS = 2.6;
const BASKET_SWING = 0.3;
const WING = 1;
const CLOUD_RADIUS = 1.2;
export const BOAT_LENGTH = 3.8;

export function skyOver(scene: SceneDescription) {
  const course = readCourseShape(scene);
  const { islands } = planWorld(course);
  const occupied = occupiedAreas(scene, course);
  return { course, islands, occupied, ...planSkyLife(course, islands, occupied), clouds: planClouds(course, occupied) };
}

export const nearest = (occupied: Footprint[], routes: { at: (t: number) => number[]; radius: number }[]) =>
  Math.min(
    ...routes.map(({ at, radius }) =>
      Math.min(
        ...MOMENTS.map((t) => {
          const [x, , z] = at(t);
          return Math.min(...occupied.map((area) => gapBetween({ x, z, halfX: radius, halfZ: radius }, area)));
        })
      )
    )
  );

/** What must hold for the sky over any scene. */
export const checkSkyAround = (name: string, scene: SceneDescription) =>
  describe(`the sky around ${name}`, () => {
    const { occupied, balloons, flocks, clouds } = skyOver(scene);

    it('has balloons that never pass over the scene', () => {
      expect(balloons.length).toBeGreaterThan(0);
      const routes = balloons.map((b) => ({ at: (t: number) => balloonAt(b, t), radius: BALLOON_RADIUS * b.scale + BASKET_SWING }));
      expect(nearest(occupied, routes)).toBeGreaterThan(0);
    });

    it('has birds that never pass over the scene', () => {
      const routes = flocks.flatMap((f) =>
        Array.from({ length: BIRDS_PER_FLOCK }, (_, n) => ({ at: (t: number) => birdAt(f, n, t).position, radius: WING }))
      );
      expect(nearest(occupied, routes)).toBeGreaterThan(0);
    });

    it('has clouds that never pass over the scene', () => {
      const routes = clouds.map((c) => ({ at: (t: number) => cloudAt(c, t), radius: CLOUD_RADIUS * c.scale[0] }));
      expect(nearest(occupied, routes)).toBeGreaterThan(0);
    });
  });
