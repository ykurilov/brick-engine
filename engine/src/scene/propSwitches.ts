import { NO_SWITCH } from '../scenery/lightSwitches';
import type { Prop, SceneDescription } from './sceneDescription';

const idsOf = (scene: SceneDescription) => [...new Set((scene.props ?? []).flatMap(({ id }) => id ?? []))];

const numbers = new WeakMap<SceneDescription, Map<string, number>>();

/** Every id of the props has a switch of its own, counted from 1; props with the same id share it. */
export function switchesOf(scene: SceneDescription): ReadonlyMap<string, number> {
  let known = numbers.get(scene);
  if (!known) numbers.set(scene, (known = new Map(idsOf(scene).map((id, i) => [id, i + 1]))));
  return known;
}

export const lightSwitchOf = (scene: SceneDescription, { id }: Prop) => (id === undefined ? NO_SWITCH : switchesOf(scene).get(id)!);
