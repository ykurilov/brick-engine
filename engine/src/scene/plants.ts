import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../scenery/blockBuilder';

export interface Plant {
  geometry: THREE.BufferGeometry;
  root: Vec3;
  /** Place in `plantsGivenWay`; 0 for a small plant that hides nothing. */
  slot: number;
}

/** The wind moves leaves this far out of the shape they were built in. */
const WIND_REACH = 0.3;

/**
 * One geometry for `getPlantMaterial`: every vertex knows the plant it belongs to. `tall` are the plants that can hide
 * the hero, each by itself, for `getFadingPlantMaterials`; they are parts of the same data and take no more memory.
 */
export function mergePlants(plants: Plant[]): { garden: THREE.BufferGeometry; tall: THREE.BufferGeometry[] } {
  for (const { geometry, root, slot } of plants) {
    const { count } = geometry.getAttribute('position');
    const repeat = (values: number[]) =>
      new THREE.Float32BufferAttribute(Array.from({ length: count }, () => values).flat(), values.length);
    geometry.setAttribute('plantRoot', repeat(root));
    geometry.setAttribute('plantSlot', repeat([slot]));
  }
  const garden = mergeGeometries(plants.map((plant) => plant.geometry));
  garden.computeBoundingSphere();

  const tall: THREE.BufferGeometry[] = [];
  let start = 0;
  for (const { geometry, slot } of plants) {
    const { count } = geometry.getIndex()!;
    if (slot > 0) tall.push(partOf(garden, start, count, geometry.boundingSphere!));
    start += count;
  }
  return { garden, tall };
}

function partOf(whole: THREE.BufferGeometry, start: number, count: number, { center, radius }: THREE.Sphere) {
  const part = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) part.setAttribute(name, attribute);
  part.setIndex(whole.getIndex());
  // Once for the shape and once for the paint
  part.addGroup(start, count, 0);
  part.addGroup(start, count, 1);
  part.boundingSphere = new THREE.Sphere(center.clone(), radius + WIND_REACH);
  return part;
}
