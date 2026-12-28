import * as THREE from 'three';
import { vertexColoured } from '../character/body/bakeProp';
import { outlineMaterial } from '../character/body/outline';
import { isGrass } from '../scene/sceneModel';
import type { SceneDescription } from '../scene/sceneDescription';
import { getPlantMaterial } from '../scenery/plantMaterial';
import { REFLECTIONS_SIZE } from '../scenery/renderQuality';
import { getGrassMaterial, getPlasticMaterial, getTerrainMaterial, getToyMaterial } from '../scenery/worldMaterials';

/** What a shader depends on besides the paint. */
interface Wearer {
  crowd?: 'plain' | 'coloured';
  skinned?: boolean;
}

/** Nothing of it is ever drawn: the shader asks only which attributes there are. */
const shape = new THREE.BufferGeometry();
for (const name of ['position', 'normal', 'color']) {
  shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(9), 3));
}

function wear(material: THREE.Material, { crowd, skinned }: Wearer = {}): THREE.Mesh {
  if (skinned) return new THREE.SkinnedMesh(shape, material);
  if (!crowd) return new THREE.Mesh(shape, material);
  const mesh = new THREE.InstancedMesh(shape, material, 1);
  if (crowd === 'coloured') mesh.setColorAt(0, new THREE.Color());
  return mesh;
}

/** The light of every scene: `SunLight` in the haze. */
function daylitScene(): THREE.Scene {
  const setting = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  setting.add(sun, new THREE.HemisphereLight());
  setting.fog = new THREE.Fog(0xffffff);
  // Stands for the reflections, which are not drawn yet: the shader needs only their size
  const reflections = new THREE.Texture({ width: REFLECTIONS_SIZE * 3, height: REFLECTIONS_SIZE * 4 } as HTMLImageElement);
  reflections.mapping = THREE.CubeUVReflectionMapping;
  setting.environment = reflections;
  return setting;
}

/** What three blurs reflections with. It keeps that to itself, so it is caught at work with a renderer that does nothing. */
function reflectionBlurs(): Set<THREE.Mesh> {
  const blurs = new Set<THREE.Mesh>();
  const idle = {
    xr: { enabled: false },
    autoClear: true,
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget() {},
    clear() {},
    render: (mesh: THREE.Mesh) => blurs.add(mesh),
  };
  const cube = new THREE.CubeTexture(Array(6).fill({ width: REFLECTIONS_SIZE }));
  new THREE.PMREMGenerator(idle as unknown as THREE.WebGLRenderer).fromCubemap(cube);
  return blurs;
}

function compileReflections(gl: THREE.WebGLRenderer, camera: THREE.Camera) {
  const target = new THREE.WebGLRenderTarget(1, 1);
  const setting = new THREE.Scene();
  setting.add(
    wear(new THREE.MeshBasicMaterial({ side: THREE.BackSide })),
    wear(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
    ...reflectionBlurs()
  );
  gl.setRenderTarget(target);
  gl.compile(setting, camera);
  gl.setRenderTarget(null);
  target.dispose();
}

const begun = new WeakSet<THREE.WebGLRenderer>();

/**
 * The video card needs seconds for the heavy shaders and works on many at once, so it begins before the world is built:
 * both are done together. A shader missing here only comes later, with the rehearsal; one nobody needs is wasted work.
 */
export function beginShaders(gl: THREE.WebGLRenderer, camera: THREE.Camera, scene: SceneDescription) {
  if (begun.has(gl)) return;
  begun.add(gl);
  // The world cannot be drawn without the reflections, and they are drawn first
  compileReflections(gl, camera);

  const picture = new THREE.Texture();
  const skin = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture });
  const plain = new THREE.MeshStandardMaterial();
  const setting = daylitScene();
  setting.add(
    wear(getPlasticMaterial()),
    wear(getToyMaterial()),
    wear(getTerrainMaterial()),
    wear(getPlantMaterial()),
    wear(getToyMaterial(), { crowd: 'plain' }),
    wear(plain, { crowd: 'coloured' }),
    wear(skin, { skinned: true }),
    wear(skin),
    wear(vertexColoured(plain)),
    wear(outlineMaterial(), { skinned: true }),
    wear(outlineMaterial())
  );
  if (scene.platforms.some((platform) => isGrass(scene, platform))) setting.add(wear(getGrassMaterial()));
  gl.compile(setting, camera);
  // Without it the commands wait in the page until the first drawing
  gl.getContext().flush();
}
