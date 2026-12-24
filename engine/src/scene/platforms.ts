import type { Vec3 } from '../scenery/blockBuilder';
import type { Platform, SceneDescription } from './sceneDescription';

/** Rectangle on the ground plan. */
export interface Area {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

export const surfaceOf = ({ position, size }: Platform) => position[1] + size[1] / 2;

/** The highest motionless platform under a point; `reach` is how much its surface may be above the point. */
export function platformUnder({ platforms }: Pick<SceneDescription, 'platforms'>, [x, y, z]: Vec3, reach = 0.05): Platform | undefined {
  let highest: Platform | undefined;
  for (const platform of platforms) {
    const { position, size } = platform;
    if (Math.abs(position[0] - x) > size[0] / 2 || Math.abs(position[2] - z) > size[2] / 2) continue;
    const surface = surfaceOf(platform);
    if (surface <= y + reach && (!highest || surface > surfaceOf(highest))) highest = platform;
  }
  return highest;
}
