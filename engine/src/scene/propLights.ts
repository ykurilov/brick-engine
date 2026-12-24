import { lightLamps, turnOffLamps } from '../scenery/lampLight';
import { installSwitches, turnOff } from '../scenery/lightSwitches';
import { lampsOf } from './lampsOfScene';
import { switchesOf } from './propSwitches';
import type { SceneDescription } from './sceneDescription';

/** Must come before the scene is drawn. */
export function installPropLights(scene: SceneDescription) {
  installSwitches(switchesOf(scene).size);
  lightLamps(lampsOf(scene));
}

/** Props with these ids stop shining, all others shine. */
export function putOut(scene: SceneDescription, unlit: readonly string[]) {
  const off = new Set(unlit.flatMap((id) => switchesOf(scene).get(id) ?? []));
  turnOff(off);
  turnOffLamps(off);
}

/** What is wrong with the ids given to <World unlit>. */
export const findUnknownLights = (scene: SceneDescription, unlit: readonly string[]) =>
  unlit.filter((id) => !switchesOf(scene).has(id)).map((id) => `unlit: в props сцены нет предмета с id '${id}'.`);
