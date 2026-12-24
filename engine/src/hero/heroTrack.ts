import * as THREE from 'three';
import { movementOf, type Movement } from './movement';

/** Where the hero is in this frame and what it stands on, for whoever keeps it company. */
export interface HeroTrack {
  /** Centre of the drawn body. */
  position: THREE.Vector3;
  /** Height of the drawn soles. */
  soles: number;
  /** 0 is +Z, Math.PI is -Z. */
  yaw: number;
  /** Speed over whatever the hero stands on. */
  speed: number;
  verticalSpeed: number;
  onGround: boolean;
  /** Speed of the platform under the hero. */
  carriedX: number;
  carriedZ: number;
  /** How the hero of this scene moves. */
  movement: Movement;
  /** Grows each time the hero is put somewhere at once. */
  placements: number;
  /** Height of the nearest physical surface under a point, null over the void or inside a block. */
  groundBelow(x: number, y: number, z: number): number | null;
}

export const createHeroTrack = (): HeroTrack => ({
  position: new THREE.Vector3(),
  soles: 0,
  yaw: 0,
  speed: 0,
  verticalSpeed: 0,
  onGround: true,
  carriedX: 0,
  carriedZ: 0,
  movement: movementOf({}),
  placements: 0,
  groundBelow: () => null,
});

export const heroTrack = createHeroTrack();
