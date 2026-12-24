import * as THREE from 'three';
import { expect, it } from 'vitest';
import { BlockBuilder } from '../scenery/blockBuilder';
import { decor } from './index';

/** Games are laid out around these: width, height, depth, number of solids and their volume. */
const KNOWN: Partial<Record<keyof typeof decor, number[]>> = {
  house: [6.94, 6.22, 6.5, 26, 164.42],
  townhouse: [6, 9.85, 6.4, 12, 263.06],
  barn: [7.8, 6.58, 9.14, 27, 369.59],
  windmill: [6.22, 9.01, 5.31, 40, 116.2],
  lighthouse: [4.8, 11.45, 5.01, 32, 104.32],
  tower: [5.26, 12.07, 5.26, 19, 199.72],
  castleWall: [8, 5.38, 2.58, 15, 84.38],
  fountain: [5.4, 3.47, 5.4, 26, 11.74],
  well: [3.09, 3.48, 2.8, 45, 9.53],
  lamp: [0.8, 3.84, 0.8, 3, 0.46],
  bench: [2.4, 1.34, 0.92, 9, 0.39],
  fence: [4.32, 1.38, 0.32, 15, 0.44],
  signpost: [2.58, 3.45, 0.7, 5, 0.81],
  marketStall: [4.1, 3.26, 2.86, 13, 6.17],
  crates: [2.32, 2.2, 2.34, 4, 5.32],
  barrels: [2.24, 1.23, 2.04, 9, 4.7],
  bridge: [3.18, 2.21, 8, 108, 9.11],
  rowboat: [2.2, 1.1, 4.33, 17, 2.67],
  sailboat: [2.84, 7.16, 6.74, 13, 16.23],
  tent: [3.5, 2.41, 4.3, 8, 20.01],
  campfire: [2.23, 1.86, 2.29, 13, 1.58],
};

it.each(Object.entries(KNOWN))('%s keeps its size and its solids', (name, known) => {
  const prop = decor[name as keyof typeof decor]([0, 0, 0]);
  const blocks = new BlockBuilder();
  prop.draw(blocks);
  const geometry = blocks.build();
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const volume = prop.solids!.reduce((sum, { size: [x, y, z] }) => sum + x * y * z, 0);
  [size.x, size.y, size.z, prop.solids!.length, volume].forEach((value, i) => expect(value).toBeCloseTo(known[i], 1));
});
