import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { SceneDescription } from '../scene/sceneDescription';
import { planViews, type SceneView } from './sceneViews';

const ASPECT = 16 / 9;

const TWO_ISLES: SceneDescription = {
  spawn: { position: [0, 2, 0], heading: 0 },
  platforms: [
    { id: 'near', position: [0, 0, 0], size: [30, 2, 24], color: '#4caf50' },
    { id: 'far', position: [70, 12, -20], size: [8, 2, 8], color: '#4caf50' },
  ],
  movingPlatforms: [
    { id: 'ferry', position: [40, 3, 0], size: [4, 1, 4], color: '#ffc107', axis: 'x', amplitude: 10, speed: 1 },
  ],
  props: [{ position: [-12, 1, 9], draw: (b) => b.box([0, 6, 0], [2, 12, 2], { color: '#ffffff' }) }],
};

function isInFrame({ from, at }: SceneView, point: THREE.Vector3) {
  const camera = new THREE.PerspectiveCamera(50, ASPECT, 0.2, 1000);
  camera.position.set(...from);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  const { x, y, z } = point.clone().project(camera);
  return Math.abs(x) <= 1 && Math.abs(y) <= 1 && z < 1;
}

describe('views for checking a scene', () => {
  const views = planViews(TWO_ISLES, ASPECT);
  const whole = views.filter(({ name }) => name.startsWith('whole'));
  const places = views.filter(({ name }) => name.startsWith('place'));

  it('show everything at once from two sides', () => {
    expect(whole).toHaveLength(2);
    for (const view of whole) {
      for (const x of [-15, 74]) expect(isInFrame(view, new THREE.Vector3(x, 1, x < 0 ? 12 : -24))).toBe(true);
      expect(isInFrame(view, new THREE.Vector3(-12, 13, 9))).toBe(true);
    }
  });

  it('come close to every place', () => {
    const spots: [string, number, number, number][] = [
      ["platforms, 'near'", 14, 1, 11],
      ["platforms, 'near'", -14, 1, -11],
      ["platforms, 'far'", 73, 13, -23],
      ["movingPlatforms, 'ferry'", 40, 3, 0],
      ['props[0]', -12, 13, 9],
    ];
    for (const [name, x, y, z] of spots) {
      const point = new THREE.Vector3(x, y, z);
      const showing = places.filter((view) => view.shows.includes(name) && isInFrame(view, point));
      expect(showing, `${name} at ${x}, ${z}`).not.toEqual([]);
      expect(Math.min(...showing.map(({ from }) => point.distanceTo(new THREE.Vector3(...from))))).toBeLessThan(45);
    }
  });

  it('stay few in a long scene', () => {
    const platforms = Array.from({ length: 60 }, (_, i) => ({
      ...TWO_ISLES.platforms[1],
      id: `step-${i}`,
      position: [0, i / 4, -i * 10] as [number, number, number],
    }));
    expect(planViews({ spawn: TWO_ISLES.spawn, platforms }, ASPECT).length).toBeLessThanOrEqual(14);
  });
});
