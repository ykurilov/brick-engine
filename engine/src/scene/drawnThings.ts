import * as THREE from 'three';
import { BlockBuilder } from '../scenery/blockBuilder';
import { getLand } from './land';
import { NO_STUDS, PlasticMesh } from './plasticMesh';
import type { Platform, SceneDescription } from './sceneDescription';

/** Something motionless of the scene as it is drawn, in world coordinates. `name` is how the description calls it. */
export interface DrawnThing {
  name: string;
  geometry: THREE.BufferGeometry;
  /** The hero walks on it: it fills the picture as any ground does and is in the way only when it hides the hero. */
  isGround?: boolean;
}

const drawnProps = new WeakMap<SceneDescription, (DrawnThing | null)[]>();

/** In the order of `scene.props`; null for a prop that draws nothing. */
export function drawProps(scene: SceneDescription): (DrawnThing | null)[] {
  let drawn = drawnProps.get(scene);
  if (!drawn) {
    drawn = (scene.props ?? []).map((prop, i) => {
      const blocks = new BlockBuilder().setFrame(...getLand(scene).placeOf(prop));
      prop.draw(blocks);
      if (blocks.isEmpty) return null;
      return { name: `props[${i}] (x ${prop.position[0]}, z ${prop.position[2]})`, geometry: blocks.build() };
    });
    drawnProps.set(scene, drawn);
  }
  return drawn;
}

/** Without studs. */
export const drawPlatform = (list: string, { id, position, size, color }: Platform): DrawnThing => ({
  name: `${list}, '${id}'`,
  geometry: new BlockBuilder().box(position, size, { color }).build(),
});

export const drawHills = (scene: SceneDescription): DrawnThing[] =>
  getLand(scene).reliefs.map((relief) => ({
    name: `hills на платформе '${relief.platform.id}'`,
    geometry: new PlasticMesh(NO_STUDS).relief(relief).build(),
    isGround: true,
  }));

/** In the order of `scene.slopes`. */
export const drawSlopes = (scene: SceneDescription): DrawnThing[] =>
  getLand(scene).slopes.map((slope, i) => ({ name: `slopes[${i}]`, geometry: new PlasticMesh(NO_STUDS).slope(slope).build(), isGround: true }));
