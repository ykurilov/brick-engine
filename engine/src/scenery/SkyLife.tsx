import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WATER_LEVEL, worldTime } from './atmosphere';
import { BlockBuilder } from './blockBuilder';
import { getFlagGeometry, getFlagMaterial } from './flagCloth';
import { CASTLE_FLAGPOLES } from './islandBuilder';
import { BIRDS_PER_FLOCK, balloonAt, birdAt, planSkyLife } from './skyRoutes';
import type { BuiltWorld } from './worldGeometry';
import type { Island } from './worldLayout';
import { getToyMaterial } from './worldMaterials';

const BALLOON_STRIPES = [
  ['#ff5a4d', '#ffd23e'],
  ['#3f8cff', '#ffffff'],
] as const;

function buildBalloon([a, b]: readonly [string, string]) {
  const builder = new BlockBuilder();
  const gores = 10;
  for (let i = 0; i < gores; i += 1) {
    const gore = new THREE.SphereGeometry(1, 2, 12, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores);
    // Narrow towards the basket like a real balloon
    const p = gore.getAttribute('position');
    for (let v = 0; v < p.count; v += 1) {
      const y = p.getY(v);
      if (y < 0) p.setXYZ(v, p.getX(v) * (1 + y * 0.28), y * 1.28, p.getZ(v) * (1 + y * 0.28));
    }
    builder.mesh(gore, [0, 0, 0], [2.6, 2.6, 2.6], { color: i % 2 ? a : b });
  }
  builder.box([0, -4.5, 0], [1.05, 0.8, 1.05], { color: '#a8703c', bevel: 0.12, shade: [0.8, 1.05] });
  builder.box([0, -4.08, 0], [1.2, 0.16, 1.2], { color: '#7a4a28', bevel: 0.05 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    builder.box([x * 0.46, -3.7, z * 0.46], [0.05, 1.1, 0.05], { color: '#6b4a30', bevel: 0.01 });
  }
  return builder.build();
}

function buildBoat() {
  const builder = new BlockBuilder();
  builder.box([0, 0.3, 0], [1.5, 0.8, 3.8], { color: '#b5652f', bevel: 0.3, shade: [0.75, 1.05] });
  builder.box([0, 0.72, 0], [1.62, 0.16, 3.6], { color: '#ffffff', bevel: 0.07 });
  builder.box([0, 2.6, 0.1], [0.14, 4, 0.14], { color: '#7a4a28', bevel: 0.03 });
  const sail = (from: number, to: number, low: number, high: number) => {
    const shape = new THREE.Shape([new THREE.Vector2(from, low), new THREE.Vector2(to, low), new THREE.Vector2(from, high)]);
    const cloth = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
    cloth.rotateY(-Math.PI / 2);
    return cloth;
  };
  builder.mesh(sail(0.22, 1.85, 1.2, 4.4), [0, 0, 0], [1, 1, 1], { color: '#ffffff' });
  builder.mesh(sail(-0.05, -1.7, 1.2, 3.9), [0, 0, 0], [1, 1, 1], { color: '#ff6b57' });
  return builder.build();
}

/** Two wings and a body; the shader folds the wings, so a flock is one draw call. */
function buildBird() {
  const geometry = new THREE.BufferGeometry();
  const p: number[] = [];
  for (const s of [-1, 1]) {
    p.push(0, 0, -0.22, s * 0.62, 0.04, -0.08, 0, 0, 0.24);
    p.push(s * 0.62, 0.04, -0.08, s * 1.3, 0, 0.26, 0, 0, 0.24);
  }
  p.push(-0.09, 0, -0.1, 0.09, 0, -0.1, 0, 0, 0.62, -0.09, 0, -0.1, 0, 0.02, -0.5, 0.09, 0, -0.1);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const birdMaterial = (color: string) => {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => 'bird';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float flockPhase = float( gl_InstanceID ) * 1.9;
         float glide = smoothstep( -0.2, 0.5, sin( uTime * 0.5 + flockPhase ) );
         float flap = sin( uTime * 8.0 + flockPhase ) * mix( 0.12, 0.75, glide ) + 0.12;
         float span = abs( position.x );
         transformed.y += flap * span * ( 0.55 + span * 0.35 );
         transformed.x *= 1.0 - abs( flap ) * 0.22;`
      );
  };
  return material;
};

interface SkyLifeProps extends Pick<BuiltWorld, 'course' | 'islands' | 'occupied'> {
  birdColor: string;
}

export function SkyLife({ course, islands, occupied, birdColor }: SkyLifeProps) {
  const balloonRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const boatRef = useRef<THREE.InstancedMesh>(null);
  const birdRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const assets = useMemo(
    () => ({
      balloons: BALLOON_STRIPES.map(buildBalloon),
      boat: buildBoat(),
      bird: buildBird(),
      birdMaterial: birdMaterial(birdColor),
    }),
    [birdColor]
  );

  const plan = useMemo(() => planSkyLife(course, islands, occupied), [course, islands, occupied]);

  const balloonGroups = useMemo(
    () => BALLOON_STRIPES.map((_, v) => plan.balloons.filter((_, i) => i % BALLOON_STRIPES.length === v)),
    [plan]
  );

  useFrame(() => {
    const t = worldTime.value;
    balloonGroups.forEach((group, v) => {
      const mesh = balloonRefs.current[v];
      if (!mesh) return;
      group.forEach((b, i) => {
        dummy.position.set(...balloonAt(b, t));
        dummy.rotation.set(Math.sin(t * 0.4 + b.phase) * 0.035, t * 0.05 + b.phase, Math.cos(t * 0.36 + b.phase) * 0.035);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });

    const boats = boatRef.current;
    if (boats) {
      plan.boats.forEach((b, i) => {
        const angle = t * 0.11 + b.phase;
        dummy.position.set(b.x + Math.cos(angle) * b.orbit, WATER_LEVEL + 0.02 + Math.sin(t * 1.1 + b.phase) * 0.07, b.z + Math.sin(angle) * b.orbit);
        dummy.rotation.set(Math.sin(t * 1.1 + b.phase) * 0.05, -angle, Math.sin(t * 0.8 + b.phase) * 0.07);
        dummy.scale.setScalar(0.95);
        dummy.updateMatrix();
        boats.setMatrixAt(i, dummy.matrix);
      });
      boats.instanceMatrix.needsUpdate = true;
    }

    const birds = birdRef.current;
    if (birds) {
      plan.flocks.forEach((f, k) => {
        for (let n = 0; n < BIRDS_PER_FLOCK; n += 1) {
          const { angle, position } = birdAt(f, n, t);
          dummy.position.set(...position);
          const heading = Math.sign(f.pace);
          dummy.rotation.set(0, Math.atan2(-Math.sin(angle) * heading, Math.cos(angle) * heading), -heading * 0.25, 'YXZ');
          dummy.scale.setScalar(0.72);
          dummy.updateMatrix();
          birds.setMatrixAt(k * BIRDS_PER_FLOCK + n, dummy.matrix);
        }
      });
      birds.instanceMatrix.needsUpdate = true;
    }
  });

  const castle = islands.find((island) => island.kind === 'castle');
  return (
    <>
      {balloonGroups.map((group, v) => (
        <instancedMesh
          key={v}
          ref={(mesh) => {
            balloonRefs.current[v] = mesh;
          }}
          args={[assets.balloons[v], getToyMaterial(), group.length]}
          frustumCulled={false}
        />
      ))}
      <instancedMesh ref={boatRef} args={[assets.boat, getToyMaterial(), plan.boats.length]} frustumCulled={false} />
      <instancedMesh
        ref={birdRef}
        args={[assets.bird, assets.birdMaterial, plan.flocks.length * BIRDS_PER_FLOCK]}
        frustumCulled={false}
      />
      {castle && <CastleFlags castle={castle} />}
    </>
  );
}

function CastleFlags({ castle }: { castle: Island }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const frame = new THREE.Object3D();
    frame.position.set(castle.x - castle.toCourse[0] * 3, castle.top, castle.z - castle.toCourse[1] * 3);
    frame.rotation.y = Math.atan2(castle.toCourse[0], castle.toCourse[1]);
    frame.updateMatrix();
    const local = new THREE.Object3D();
    CASTLE_FLAGPOLES.forEach(([x, y, z], i) => {
      local.position.set(x + 0.06, y + 2.2, z);
      local.scale.set(2.5, 2.1, 2.5);
      local.updateMatrix();
      ref.current!.setMatrixAt(i, local.matrix.premultiply(frame.matrix));
      ref.current!.setColorAt(i, new THREE.Color('#ff8a3d'));
    });
    ref.current.computeBoundingSphere();
  }, [castle]);
  return <instancedMesh ref={ref} args={[getFlagGeometry(), getFlagMaterial(), CASTLE_FLAGPOLES.length]} />;
}
