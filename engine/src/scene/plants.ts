import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../scenery/blockBuilder';

export interface Plant {
  geometry: THREE.BufferGeometry;
  root: Vec3;
  /** Place in `plantShrink`; 0 for a small plant that hides nothing. */
  slot: number;
}

/** One geometry for `getPlantMaterial`: every vertex knows the plant it belongs to. */
export function mergePlants(plants: Plant[]): THREE.BufferGeometry {
  for (const { geometry, root, slot } of plants) {
    const { count } = geometry.getAttribute('position');
    const repeat = (values: number[]) =>
      new THREE.Float32BufferAttribute(Array.from({ length: count }, () => values).flat(), values.length);
    geometry.setAttribute('plantRoot', repeat(root));
    geometry.setAttribute('plantSlot', repeat([slot]));
  }
  const merged = mergeGeometries(plants.map((plant) => plant.geometry));
  merged.computeBoundingSphere();
  return merged;
}
