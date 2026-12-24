import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BrickBursts, BURSTS, type Brick } from './brickBurst';
import { heroEvents } from './heroEvents';
import { thrownBricks } from './throwBricks';

const MOST_BRICKS = 320;
const LONGEST_STEP = 0.05;
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Everything that flies around in the world: dust, sparks and confetti, all drawn by one call. */
export function FlyingBricks() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const bursts = useMemo(() => new BrickBursts(MOST_BRICKS), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    for (let i = 0; i < MOST_BRICKS; i += 1) {
      meshRef.current?.setMatrixAt(i, NOWHERE);
      meshRef.current?.setColorAt(i, color.set('#ffffff'));
    }
  }, [color]);

  useEffect(() => {
    const burst = (kind: keyof typeof BURSTS, x: number, y: number, z: number, strength = 1) => {
      const mesh = meshRef.current;
      if (!mesh) return;
      bursts.throwUp(BURSTS[kind], x, y, z, strength, (i, c) => mesh.setColorAt(i, color.set(c)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    const forgetHero = heroEvents.subscribe(({ move, x, y, z, strength }) => burst(move, x, y, z, strength));
    const forgetGame = thrownBricks.subscribe(({ kind, position }) => burst(kind, ...position));
    return () => {
      forgetHero();
      forgetGame();
    };
  }, [bursts, color]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const show = (index: number, { x, y, z, width, height, tumble }: Brick) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(tumble, tumble * 0.7, tumble * 0.4);
      dummy.scale.set(width, height, width);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    };
    mesh.visible = bursts.update(Math.min(delta, LONGEST_STEP), show) > 0;
    mesh.instanceMatrix.needsUpdate = true;
  });

  // The bricks fly all over the scene, while culling would only know where the mesh itself stands
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MOST_BRICKS]} frustumCulled={false} visible={false}>
      <boxGeometry />
      <meshStandardMaterial roughness={0.35} />
    </instancedMesh>
  );
}
