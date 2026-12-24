import * as THREE from 'three';
import { worldTime } from './atmosphere';

let geometry: THREE.BufferGeometry | null = null;
let material: THREE.MeshLambertMaterial | null = null;

/** Cloth one unit long along +X, hanging on the pole at x = 0, centred on y = 0. */
export function getFlagGeometry() {
  if (!geometry) {
    geometry = new THREE.PlaneGeometry(1, 0.62, 10, 2);
    geometry.translate(0.5, 0, 0);
  }
  return geometry;
}

/** Waves in the wind; used with InstancedMesh and one colour per flag. */
export function getFlagMaterial() {
  if (!material) {
    material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    material.customProgramCacheKey = () => 'flag';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = worldTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
           float gust = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
           float wave = position.x * 7.0 - uTime * 6.5 + gust;
           objectNormal.x -= cos( wave ) * 0.8 * position.x;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.z += sin( wave ) * 0.13 * position.x;
           transformed.y += ( sin( wave * 0.6 + 1.0 ) * 0.05 - 0.07 * position.x ) * position.x;`
        );
    };
  }
  return material;
}
