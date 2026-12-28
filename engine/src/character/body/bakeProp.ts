import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { outlineMaterial, outlineShifts } from './outline';

/** Asks bakeProp to draw a line around this mesh. */
export function outlined(mesh: THREE.Mesh, width = 0.028) {
  mesh.userData.outlineWidth = width;
  return mesh;
}

/** Marks a node that moves on its own: it is baked apart from the rest and keeps its name. */
export function moving<T extends THREE.Object3D>(node: T, name: string): T {
  node.name = name;
  node.userData.moving = true;
  return node;
}

const isMetal = (m: THREE.Material) => m instanceof THREE.MeshStandardMaterial && m.metalness >= 0.3;
const surfaceOf = (m: THREE.Material) =>
  [m.type, m.side, m.transparent ? m.uuid : '', isMetal(m) ? 'metal' : ''].join('/');

/** Colours come from the vertices, and the avatar's own glow has to follow them too. */
export function vertexColoured(source: THREE.Material): THREE.Material {
  const material = source.clone() as THREE.MeshStandardMaterial;
  material.vertexColors = true;
  material.color.set(0xffffff);
  if (material.isMeshStandardMaterial) {
    if (material.emissive.getHex() !== 0) material.emissive.set(0xffffff);
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'
      );
    };
    material.customProgramCacheKey = () => 'avatar-prop';
  }
  return material;
}

function colouredGeometry(mesh: THREE.Mesh, toRoot: THREE.Matrix4): THREE.BufferGeometry {
  const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const material = mesh.material as THREE.MeshStandardMaterial;
  if (material.flatShading) source.computeVertexNormals();
  source.applyMatrix4(toRoot);
  const count = source.getAttribute('position').count;
  const own = material.vertexColors ? source.getAttribute('color') : null;
  const colours = new Float32Array(count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < count; i++) {
    colour.copy(material.color);
    if (own) colour.setRGB(colour.r * own.getX(i), colour.g * own.getY(i), colour.b * own.getZ(i));
    colour.toArray(colours, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', source.getAttribute('position'));
  geometry.setAttribute('normal', source.getAttribute('normal'));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** Joins the many small meshes of a hat, a haircut or a tail into one mesh per kind of surface and one outline. */
export function bakeProp(root: THREE.Object3D): THREE.Group {
  const baked = new THREE.Group();
  baked.name = root.name;
  baked.position.copy(root.position);
  baked.quaternion.copy(root.quaternion);
  baked.scale.copy(root.scale);

  const surfaces = new Map<string, { material: THREE.Material; pieces: THREE.BufferGeometry[] }>();
  const lines: THREE.BufferGeometry[] = [];

  const collect = (node: THREE.Object3D, toRoot: THREE.Matrix4) => {
    if (node instanceof THREE.Mesh) {
      const material = node.material as THREE.Material;
      const key = surfaceOf(material);
      const geometry = colouredGeometry(node, toRoot);
      if (!surfaces.has(key)) surfaces.set(key, { material: vertexColoured(material), pieces: [] });
      surfaces.get(key)!.pieces.push(geometry);
      if (node.userData.outlineWidth) {
        const line = new THREE.BufferGeometry();
        line.setAttribute('position', geometry.getAttribute('position').clone());
        line.setAttribute('normal', new THREE.BufferAttribute(outlineShifts(geometry, node.userData.outlineWidth), 3));
        lines.push(line);
      }
      node.geometry.dispose();
    }
    for (const child of node.children) {
      if (child.userData.moving) {
        const part = bakeProp(child);
        part.applyMatrix4(toRoot);
        baked.add(part);
      } else {
        child.updateMatrix();
        collect(child, new THREE.Matrix4().multiplyMatrices(toRoot, child.matrix));
      }
    }
  };
  collect(root, new THREE.Matrix4());

  for (const { material, pieces } of surfaces.values()) {
    baked.add(new THREE.Mesh(mergeGeometries(pieces), material));
  }
  if (lines.length) baked.add(new THREE.Mesh(mergeGeometries(lines), outlineMaterial()));
  return baked;
}
