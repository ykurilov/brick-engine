import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { onlooker } from '../screen/onlooker';
import type { Daylight } from './daylight';
import { heroFeet } from './heroGroundShadow';
import { SHADOW_MAP_SIZE } from './renderQuality';

/** Half of the area with real shadows around the hero, in world units. */
const SHADOW_REACH = 24;
const SHADOW_DISTANCE = 60;
/** From the centre of the hero's body to the soles. */
const FEET_OFFSET = 0.78;
const TEXEL = (SHADOW_REACH * 2) / SHADOW_MAP_SIZE;

/**
 * Sun whose shadow map travels with the hero. It moves only by whole shadow pixels,
 * so shadow edges stay still while the hero runs.
 */
export function SunLight({ focus, daylight }: { focus: THREE.Vector3; daylight: Daylight }) {
  const { direction, sun, sky, reflections } = daylight.light;
  const [ahead, behind, below] = reflections.panels;
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const gl = useThree((s) => s.gl);

  const axes = useMemo(() => {
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right).normalize();
    return { right, up, center: new THREE.Vector3() };
  }, [direction]);

  useEffect(() => {
    // Neutral keeps toy colours pure where ACES washes them out
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1.0;
    gl.shadowMap.type = THREE.PCFShadowMap;
  }, [gl]);

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    heroFeet.x = focus.x;
    heroFeet.y = focus.y - FEET_OFFSET;
    heroFeet.z = focus.z;
    const { right, up, center } = axes;
    // Look a little ahead of the hero, where the player looks too
    if (onlooker.view) center.set(...onlooker.view.at);
    else center.set(focus.x, focus.y, focus.z - 5);
    const alongRight = Math.round(center.dot(right) / TEXEL) * TEXEL;
    const alongUp = Math.round(center.dot(up) / TEXEL) * TEXEL;
    const alongSun = center.dot(direction);
    center
      .copy(right)
      .multiplyScalar(alongRight)
      .addScaledVector(up, alongUp)
      .addScaledVector(direction, alongSun);
    target.position.copy(center);
    light.position.copy(center).addScaledVector(direction, SHADOW_DISTANCE);
    target.updateMatrixWorld();
    light.updateMatrixWorld();
  });

  return (
    <>
      <Environment resolution={128} frames={1}>
        <mesh scale={60}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color={reflections.around} side={THREE.BackSide} />
        </mesh>
        <Lightformer form="rect" {...ahead} scale={[26, 10, 1]} position={[-14, 16, -10]} />
        <Lightformer form="rect" {...behind} scale={[14, 10, 1]} position={[-16, 12, 18]} />
        <Lightformer form="rect" {...below} scale={[60, 60, 1]} position={[0, -14, 0]} />
      </Environment>

      <hemisphereLight args={[sky.above, sky.below, sky.intensity]} />
      <primitive object={target} />
      <directionalLight
        ref={lightRef}
        target={target}
        {...sun}
        castShadow
        shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
        shadow-camera-near={1}
        shadow-camera-far={SHADOW_DISTANCE * 2}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={1.6}
      />
    </>
  );
}
