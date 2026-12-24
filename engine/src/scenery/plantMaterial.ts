import * as THREE from 'three';
import { worldTime } from './atmosphere';
import { PLANT_SLOTS } from './givingWay';
import { getPlantPaints, LEAF_EDGE } from './plantPaints';

const bySlot = (value: number) => ({ value: new Array<number>(PLANT_SLOTS).fill(value) });

/** How far each plant is drawn into its root in the common picture of the garden, 0..1, by slot. */
export const plantShrink = bySlot(0);
/** Of the plants drawn apart from the garden, by slot. */
export const plantOpacity = bySlot(1);

const shrinkingShare = { value: 1 };

/** For a camera that does not look at the hero: no plant gives way in this picture. */
export function drawWithWholeGarden(draw: () => void) {
  const apart = fading ?? [];
  shrinkingShare.value = 0;
  for (const material of apart) material.visible = false;
  draw();
  for (const material of apart) material.visible = true;
  shrinkingShare.value = 1;
}

const WIND_VERTEX = /* glsl */ `
  float swayPhase = position.x * 0.35 + position.z * 0.27;
  transformed.x += sway.x * ( sin( uTime * 1.25 + swayPhase ) + 0.35 * sin( uTime * 2.9 + swayPhase * 2.1 ) );
  transformed.z += sway.x * 0.7 * cos( uTime * 1.05 + swayPhase );
  transformed += sway.y * sin( uTime * vec3( 2.7, 3.3, 2.3 ) + position.zxy * vec3( 2.1, 1.7, 2.6 ) );
`;

const SHRINK_VERTEX = /* glsl */ `
  transformed = mix( transformed, plantRoot, uShrinking * uShrink[ int( plantSlot + 0.5 ) ] );
`;

const OPACITY_VERTEX = /* glsl */ `
  vPlantOpacity = uPlantOpacity[ int( plantSlot + 0.5 ) ];
`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Moves the plant with the wind; `declare` and `then` are for what differs from material to material. */
function growPlants(shader: Shader, declare: string, then: string) {
  shader.uniforms.uTime = worldTime;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
       uniform float uTime;
       attribute vec2 sway;
       attribute vec3 plantRoot;
       attribute float plantSlot;
       ${declare}`
    )
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_VERTEX}`)
    .replace('#include <project_vertex>', `${then}\n#include <project_vertex>`);
}

/** Both sides of a leaf are lit alike, as a part of the round crown. */
function lightAsCrown(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\nnormal = normalize( vNormal );'
  );
}

/** Smooth edges of leaves for the price of the antialiasing that is there anyway. */
const LEAF_SHAPE = { alphaTest: LEAF_EDGE, alphaToCoverage: true, side: THREE.DoubleSide };

let shared: THREE.MeshLambertMaterial | null = null;

/**
 * Leaves, bark and petals of all plants. Geometry comes from `PlantBuilder`; `mergePlants` adds the root and the slot,
 * without them both read as zero and the plant never gives way.
 */
export function getPlantMaterial() {
  if (shared) return shared;
  shared = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: getPlantPaints(),
    ...LEAF_SHAPE,
    // Soft edges write their share into the opacity too; the picture itself must stay opaque
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  shared.customProgramCacheKey = () => 'plants';
  shared.onBeforeCompile = (shader) => {
    shader.uniforms.uShrink = plantShrink;
    shader.uniforms.uShrinking = shrinkingShare;
    growPlants(shader, `uniform float uShrink[ ${PLANT_SLOTS} ];\nuniform float uShrinking;`, SHRINK_VERTEX);
    lightAsCrown(shader);
  };
  return shared;
}

let fading: [shape: THREE.Material, paint: THREE.Material] | null = null;

/**
 * A see-through plant in two steps: first only the depth of its nearest leaves, then the paint, exactly on them.
 * So the leaves behind do not show through those in front, and every point is painted once.
 */
export function getFadingPlantMaterials() {
  if (fading) return fading;
  // Both steps must find the same depth to the last bit
  const sameDepth = 'invariant gl_Position;';

  const shape = new THREE.MeshBasicMaterial({
    map: getPlantPaints(),
    ...LEAF_SHAPE,
    // Among the see-through things: all that stands behind the crown is already painted by then
    transparent: true,
    colorWrite: false,
    fog: false,
  });
  shape.customProgramCacheKey = () => 'fading plants, shape';
  shape.onBeforeCompile = (shader) => growPlants(shader, sameDepth, '');

  const paint = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: getPlantPaints(),
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.EqualDepth,
  });
  paint.customProgramCacheKey = () => 'fading plants, paint';
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.uPlantOpacity = plantOpacity;
    growPlants(shader, `${sameDepth}\nuniform float uPlantOpacity[ ${PLANT_SLOTS} ];\nvarying float vPlantOpacity;`, OPACITY_VERTEX);
    lightAsCrown(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPlantOpacity;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = vPlantOpacity;');
  };
  return (fading = [shape, paint]);
}
