import * as THREE from 'three';
import { worldTime } from './atmosphere';
import { PLANT_SLOTS, plantShrink } from './plantDucking';
import { getPlantPaints, LEAF_EDGE } from './plantPaints';

const duckingShare = { value: 1 };

/** For a camera that does not look at the hero: every plant stands at full height in this picture. */
export function drawWithWholeGarden(draw: () => void) {
  duckingShare.value = 0;
  draw();
  duckingShare.value = 1;
}

const WIND_VERTEX = /* glsl */ `
  float swayPhase = position.x * 0.35 + position.z * 0.27;
  transformed.x += sway.x * ( sin( uTime * 1.25 + swayPhase ) + 0.35 * sin( uTime * 2.9 + swayPhase * 2.1 ) );
  transformed.z += sway.x * 0.7 * cos( uTime * 1.05 + swayPhase );
  transformed += sway.y * sin( uTime * vec3( 2.7, 3.3, 2.3 ) + position.zxy * vec3( 2.1, 1.7, 2.6 ) );
`;

/** A plant in the way shrinks into its root as a whole. `PlantDucking` decides which and when. */
const DUCK_VERTEX = /* glsl */ `
  transformed = mix( transformed, plantRoot, uDucking * uShrink[ int( plantSlot + 0.5 ) ] );
`;

let shared: THREE.MeshLambertMaterial | null = null;

/**
 * Leaves, bark and petals of all plants. Geometry comes from `PlantBuilder`; `mergePlants` adds the root and the slot,
 * without them both read as zero and the plant never ducks.
 */
export function getPlantMaterial() {
  if (shared) return shared;
  shared = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: getPlantPaints(),
    alphaTest: LEAF_EDGE,
    // Smooth edges of leaves for the price of the antialiasing that is there anyway
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    // Soft edges write their share into the opacity too; the picture itself must stay opaque
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  shared.customProgramCacheKey = () => 'plants';
  shared.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldTime;
    shader.uniforms.uShrink = plantShrink;
    shader.uniforms.uDucking = duckingShare;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uShrink[ ${PLANT_SLOTS} ];
         uniform float uDucking;
         attribute vec2 sway;
         attribute vec3 plantRoot;
         attribute float plantSlot;`
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_VERTEX}`)
      .replace('#include <project_vertex>', `${DUCK_VERTEX}\n#include <project_vertex>`);
    // Both sides of a leaf are lit alike, as a part of the round crown
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize( vNormal );'
    );
  };
  return shared;
}
