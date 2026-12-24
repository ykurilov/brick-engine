import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STUD_GONE_DISTANCE } from '../scenery/studs';
import { NO_STUDS, PlasticMesh, STUD_DETAILS } from './plasticMesh';

/** The same shape with fewer and fewer triangles in its studs, in the order of `STUD_DETAILS`; one without studs. */
export type StudLevels = THREE.BufferGeometry[];

/** From this distance on each next level takes over; the last one starts where studs have already melted away. */
const LEVEL_STARTS = [0, 24, STUD_GONE_DISTANCE];
/** A mesh goes back to finer studs only this much closer, so standing on the border does not flip it. */
const RETURN_MARGIN = 1.5;

export function buildStudLevels(hasStuds: boolean, draw: (mesh: PlasticMesh) => void): StudLevels {
  return (hasStuds ? STUD_DETAILS : [NO_STUDS]).map((detail) => {
    const mesh = new PlasticMesh(detail);
    draw(mesh);
    const geometry = mesh.build();
    geometry.computeBoundingBox();
    return geometry;
  });
}

export function studLevelAt(distance: number, current: number): number {
  let level = 0;
  LEVEL_STARTS.forEach((start, i) => {
    if (distance > start - (i <= current ? RETURN_MARGIN : 0)) level = i;
  });
  return level;
}

/** Gives a mesh finer studs as the camera comes closer. */
export function useStudDetail(levels: StudLevels, meshRef: React.RefObject<THREE.Mesh | null>) {
  const level = useRef(0);
  const view = useRef(new THREE.Vector3());

  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh || levels.length === 1) return;
    view.current.copy(camera.position).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    level.current = studLevelAt(levels[0].boundingBox!.distanceToPoint(view.current), level.current);
    mesh.geometry = levels[level.current];
  });
}

const inverse = new THREE.Matrix4();
