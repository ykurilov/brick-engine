import type { SceneDescription } from 'brick-engine';

export const SCENE: SceneDescription = {
  spawn: { position: [0, 2.2, 5], heading: Math.PI },
  platforms: [
    { id: 'meadow', position: [0, 0, 0], size: [18, 2, 18], color: '#4caf50', surface: 'grass' },
    { id: 'far-meadow', position: [0, 0, -30], size: [14, 2, 14], color: '#4caf50', surface: 'grass' },
  ],
  movingPlatforms: [
    { id: 'ferry', position: [0, 0.6, -16], size: [4, 0.8, 4], color: '#ffc107', axis: 'z', amplitude: 4, speed: 0.8 },
  ],
  gardens: [
    {
      position: [0, 1, 0],
      trees: [[-6.5, -5, 1], [6.5, 4, 0.9]],
      bushes: [[6.5, -5]],
      flowers: [[-6, 4], [4, -6]],
    },
  ],
};
