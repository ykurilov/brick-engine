import { DEFAULT_LOOK, decor, type SceneDescription } from 'brick-engine';

const GRASS = '#5dbb46';

export const SCENE: SceneDescription = {
  spawn: { position: [1, 2.2, 6], heading: Math.PI },
  timeOfDay: 'day',
  platforms: [
    { id: 'meadow', position: [0, 0, 0], size: [56, 2, 56], color: GRASS, surface: 'grass' },
    { id: 'terrace', position: [0, 1.5, -22], size: [26, 5, 12], color: GRASS, surface: 'grass' },
  ],
  hills: [
    { position: [-14, 1, 3], size: [26, 2.2, 24] },
    { position: [15, 1, 6], size: [22, 2.8, 22] },
    { position: [5, 1, 18], size: [18, 1.8, 14] },
    { position: [-10, 1, 19], size: [20, 1.6, 14] },
    { position: [19, 1, -10], size: [16, 1.8, 11] },
  ],
  slopes: [{ from: [0, 1, -8], to: [0, 4, -16], width: 5 }],
  gardens: [
    {
      position: [0, 1, 0],
      trees: [[-22, 9, 1.1], [-21, -3, 1], [-5, 11, 0.9], [22, 12, 1.1], [21, 1, 1], [8, 20, 1], [-14, 20, 1.2], [20, -11, 1], [-24, -16, 1.2]],
      bushes: [[10, 1], [-8, -4], [18, 14], [-3, 19], [24, -7]],
      flowers: [[-6, 6], [-7, 1], [-9, 9], [9, 9], [12, 3], [17, 9], [19, 4], [3, 16], [6, 17], [-9, 17], [-12, 16], [17, -9], [5, -6], [-5, -7], [-4, 2]],
    },
    { position: [0, 4, -22], trees: [[11, -3, 1], [-11.5, 3, 0.9]], bushes: [[2, -4], [11, 4]], flowers: [[4, 4], [-4, 4], [0, -3]] },
  ],
  props: [
    decor.house([-14, 1, 3], { turn: 90, roof: '#d9534f' }),
    decor.windmill([6, 4, -23]),
    decor.house([-6, 4, -24], { roof: '#3f7fd1', width: 5, depth: 4.5 }),
    decor.bench([15, 1, 10], { turn: 180 }),
    decor.lamp([4, 1, -7]),
    decor.lamp([-4, 1, -7]),
    decor.lamp([-4, 1, 6.5]),
  ],
  characters: [
    { id: 'mila', name: 'Мила', position: [11, 1, 9], heading: -Math.PI / 2, pose: 'wave', look: { ...DEFAULT_LOOK, hair: 'pigtails', torsoColor: '#e0569b' } },
    { id: 'oleg', name: 'Олег', position: [-7, 1, 3.5], heading: Math.PI / 2, pose: 'idle', look: { ...DEFAULT_LOOK, hair: 'swept', outfit: 'hoodie', torsoColor: '#3f7fd1' } },
    { id: 'rita', name: 'Рита', position: [0, 4, -19], heading: 0, pose: 'wave', stroll: { radius: 6 }, look: { ...DEFAULT_LOOK, hair: 'bun', outfit: 'formal', torsoColor: '#8e44ad' } },
  ],
};
