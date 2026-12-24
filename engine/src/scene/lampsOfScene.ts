import type { Lamp } from '../scenery/lampLight';
import type { BlockLight } from '../scenery/blockBuilder';
import { drawProps } from './drawnThings';
import { getLand } from './land';
import type { SceneDescription } from './sceneDescription';

/** Everything in the props that lights the ground at night. */
export function lampsOf(scene: SceneDescription): Lamp[] {
  return drawProps(scene).flatMap((prop) =>
    ((prop?.geometry.userData.lights ?? []) as BlockLight[]).map((light) => ({
      ...light,
      ground: getLand(scene).groundAt(light.position) ?? -Infinity,
    }))
  );
}
