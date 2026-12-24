import * as THREE from 'three';

const INK = 0x0b0708;

/**
 * Cartoon outline: the same shape slightly larger, seen from the inside.
 * The `normal` attribute of its geometry holds the shift of each corner, width included.
 */
export function outlineMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = position + normal;'
    );
  };
  material.customProgramCacheKey = () => 'avatar-outline';
  return material;
}

const CORNER_LIMIT = 2;

/**
 * Shifts for a shape with sharp edges. Faces meeting at a corner get one common shift that moves each of them out by
 * exactly `width`; with their own normals they would come apart and tear the line.
 */
export function outlineShifts(geometry: THREE.BufferGeometry, width: number): Float32Array {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const corners = new Map<string, { normals: THREE.Vector3[]; members: number[] }>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1e4)).join();
    let corner = corners.get(key);
    if (!corner) corners.set(key, (corner = { normals: [], members: [] }));
    const n = new THREE.Vector3().fromBufferAttribute(normal, i);
    if (!corner.normals.some((known) => known.dot(n) > 0.999)) corner.normals.push(n);
    corner.members.push(i);
  }
  const shifts = new Float32Array(position.count * 3);
  const shift = new THREE.Vector3();
  for (const { normals, members } of corners.values()) {
    shift.set(0, 0, 0);
    for (const n of normals) shift.add(n);
    if (shift.lengthSq() < 1e-6) shift.copy(normals[0]);
    shift.normalize();
    const nearest = Math.min(...normals.map((n) => n.dot(shift)));
    shift.multiplyScalar(width * Math.min(CORNER_LIMIT, 1 / Math.max(nearest, 1e-3)));
    for (const i of members) shift.toArray(shifts, i * 3);
  }
  return shifts;
}
