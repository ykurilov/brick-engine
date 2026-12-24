import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { worldTime } from './atmosphere';
import { createSeededRandom } from './seededRandom';
import { cloudAt, planClouds } from './skyRoutes';
import type { BuiltWorld } from './worldGeometry';
import { getPuffMaterial } from './worldMaterials';

const VARIANTS = 3;
const FLAT_BASE = -0.32;

/** A heap of balls with a flat bottom, about 2 units wide. */
function buildCloud(seed: number) {
  const random = createSeededRandom(seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const puffs: [number, number, number, number][] = [[random.range(-0.15, 0.15), 0.16, 0, 0.5]];
  for (const side of [-1, 1]) {
    puffs.push([side * random.range(0.42, 0.52), 0, random.range(-0.12, 0.12), random.range(0.34, 0.42)]);
    puffs.push([side * random.range(0.78, 0.9), -0.14, random.range(-0.1, 0.1), random.range(0.2, 0.28)]);
    puffs.push([side * random.range(0.15, 0.4), -0.08, side * random.range(0.3, 0.42), random.range(0.26, 0.34)]);
  }
  for (const [x, y, z, r] of puffs) {
    // Smaller puffs look just as round with fewer sides
    const sides = r > 0.45 ? 14 : r > 0.29 ? 12 : 10;
    const ball = new THREE.SphereGeometry(1, sides, Math.round(sides * 0.7));
    const source = ball.getAttribute('position');
    const base = positions.length / 3;
    for (let i = 0; i < source.count; i += 1) {
      const n = [source.getX(i), source.getY(i), source.getZ(i)];
      const py = y + n[1] * r;
      const flat = py < FLAT_BASE;
      positions.push(x + n[0] * r, flat ? FLAT_BASE + (py - FLAT_BASE) * 0.18 : py, z + n[2] * r);
      normals.push(flat ? n[0] * 0.4 : n[0], flat ? -1 : n[1], flat ? n[2] * 0.4 : n[2]);
    }
    // Puffs sink into each other: what ends up inside a neighbour can never be seen
    const buried = (vertex: number) => {
      const [px, py, pz] = positions.slice(vertex * 3, vertex * 3 + 3);
      return py > FLAT_BASE && puffs.some(([ox, oy, oz, or]) => Math.hypot(px - ox, py - oy, pz - oz) < or * 0.97);
    };
    const index = ball.getIndex()!;
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => base + index.getX(i + k));
      if (!corners.every(buried)) indices.push(...corners);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

export function Clouds({ course, occupied }: Pick<BuiltWorld, 'course' | 'occupied'>) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const geometries = useMemo(() => Array.from({ length: VARIANTS }, (_, i) => buildCloud(i * 17 + 5)), []);
  const groups = useMemo(() => {
    const clouds = planClouds(course, occupied);
    return geometries.map((_, v) => clouds.filter((_, i) => i % VARIANTS === v));
  }, [course, occupied, geometries]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);
  const fromCamera = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    const time = worldTime.value;
    camera.getWorldDirection(ahead);
    groups.forEach((clouds, v) => {
      const mesh = refs.current[v];
      if (!mesh) return;
      let shown = 0;
      clouds.forEach((c) => {
        dummy.position.set(...cloudAt(c, time));
        // Clouds behind the player are not drawn
        if (fromCamera.copy(dummy.position).sub(camera.position).dot(ahead) < -c.scale[0] * 1.5) return;
        dummy.rotation.y = c.yaw;
        dummy.scale.set(...c.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(shown, dummy.matrix);
        shown += 1;
      });
      mesh.count = shown;
      mesh.instanceMatrix.needsUpdate = true;
    });
  });

  return groups.map((clouds, v) => (
    <instancedMesh
      key={v}
      ref={(mesh) => {
        refs.current[v] = mesh;
      }}
      args={[geometries[v], getPuffMaterial(), clouds.length]}
      frustumCulled={false}
    />
  ));
}
