import { describe, expect, it } from 'vitest';
import type { SceneDescription } from './sceneDescription';
import { getSceneModel } from './sceneModel';

const garden = (x: number) => ({ position: [x, 1, 0] as [number, number, number], trees: [[-3, 0, 1] as [number, number, number]], flowers: [[0, 2] as [number, number]], bushes: [[3, 0] as [number, number]] });
const scene = (changes: Partial<SceneDescription> = {}): SceneDescription => ({
  spawn: { position: [0, 2.2, 0], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [40, 2, 20], color: '#4caf50' }],
  gardens: [garden(-10), garden(10)],
  ...changes,
});

describe('plants in the way of the camera', () => {
  it('turn see-through unless the scene asks to shrink them', () => {
    expect(getSceneModel(scene()).plantsInTheWay).toBe('fade');
    expect(getSceneModel(scene({ camera: { distance: 8 } })).plantsInTheWay).toBe('fade');
    expect(getSceneModel(scene({ camera: { plantsInTheWay: 'shrink' } })).plantsInTheWay).toBe('shrink');
  });

  it('can each be drawn apart: a shape holds the whole plant and nothing of its neighbours', () => {
    const { gardens, tallPlants, tallPlantShapes } = getSceneModel(scene());
    expect(tallPlantShapes).toHaveLength(tallPlants.length);
    tallPlantShapes.forEach((shape, i) => {
      const slots = shape.getAttribute('plantSlot');
      const index = shape.getIndex()!;
      const [{ start, count }] = shape.groups;
      const drawn = Array.from({ length: count }, (_, k) => slots.getX(index.getX(start + k)));
      expect(new Set(drawn)).toEqual(new Set([i + 1]));
      const home = gardens.find((whole) => whole.getAttribute('plantSlot') === slots)!;
      const inGarden = Array.from(home.getIndex()!.array).filter((vertex) => slots.getX(vertex) === i + 1);
      expect(count).toBe(inGarden.length);
      expect(shape.boundingSphere!.center.distanceTo({ x: tallPlants[i].root[0], y: tallPlants[i].root[1], z: tallPlants[i].root[2] } as never)).toBeLessThan(tallPlants[i].height);
    });
  });
});
