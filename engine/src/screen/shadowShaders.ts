import * as THREE from 'three';

/** Everything of an object and its paint that asks for another shader when its shadow is drawn. */
function kindOf(object: THREE.Mesh, material: THREE.MeshStandardMaterial): string {
  const { attributes, morphAttributes } = object.geometry;
  const instanced = object as THREE.InstancedMesh;
  return [
    instanced.isInstancedMesh && (instanced.instanceColor ? 'coloured crowd' : 'crowd'),
    (object as THREE.SkinnedMesh).isSkinnedMesh,
    'normal' in attributes,
    Object.keys(morphAttributes).length,
    material.shadowSide ?? material.side,
    material.map?.channel,
    material.alphaMap?.channel,
    material.displacementMap?.channel,
    material.alphaToCoverage || material.alphaTest > 0,
    material.wireframe,
  ].join();
}

const CASTING_SIDE = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

/** The paint three itself gives a thing while it draws the shadow map, see `getDepthMaterial` of its WebGLShadowMap. */
function depthPaintOf(material: THREE.MeshStandardMaterial): THREE.Material {
  return new THREE.MeshDepthMaterial({
    side: material.shadowSide ?? CASTING_SIDE[material.side],
    map: material.map,
    alphaMap: material.alphaMap,
    displacementMap: material.displacementMap,
    alphaTest: material.alphaToCoverage ? 0.5 : material.alphaTest,
    wireframe: material.wireframe,
  });
}

/**
 * `gl.compile` forgets the shaders of the shadow map, and the first shadows would block the page while they are built.
 * Starts building them for `objects` of the scene; `shadersReady` tells when they are done.
 */
export function compileShadowShaders(gl: THREE.WebGLRenderer, scene: THREE.Scene, objects: THREE.Object3D[], camera: THREE.Camera) {
  if (!gl.shadowMap.enabled) return;
  // Three draws shadows without the haze and the sky, but counts the lights
  const setting = new THREE.Scene();
  scene.traverseVisible((object) => {
    if ((object as THREE.Light).isLight) setting.add(object.clone(false));
  });
  const kinds = new Set<string>();
  for (const object of objects) {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.castShadow) continue;
    for (const material of [mesh.material].flat() as THREE.MeshStandardMaterial[]) {
      const kind = kindOf(mesh, material);
      if (!mesh.customDepthMaterial && kinds.has(kind)) continue;
      kinds.add(kind);
      // The same object in every respect but the paint
      const double = Object.create(mesh, {
        material: { value: mesh.customDepthMaterial ?? depthPaintOf(material) },
        children: { value: [] },
      }) as THREE.Mesh;
      setting.children.push(double);
    }
  }
  const target = new THREE.WebGLRenderTarget(1, 1);
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  gl.compile(setting, camera);
  gl.setRenderTarget(previous);
  target.dispose();
}
