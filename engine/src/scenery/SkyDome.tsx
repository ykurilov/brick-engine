import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ATMOSPHERE_GLSL } from './atmosphere';
import { daylightUniform } from './daylight';
import { Stars } from './Stars';

/** The sky follows the camera, so no course is long enough to reach its edge. */
export function SkyDome({ stars }: { stars: number }) {
  const ref = useRef<THREE.Group>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { uDaylight: daylightUniform },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          ${ATMOSPHERE_GLSL}
          void main() {
            // Half a step of noise hides the bands of a smooth gradient
            float dither = fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( 0.06711, 0.00584 ) ) ) ) - 0.5;
            vec3 dir = normalize( vDir );
            vec3 col = skyColor( dir );
            if ( uDaylight.discRadius > 0.0 ) {
              float away = length( cross( dir, uDaylight.glowDirection ) ) + step( dot( dir, uDaylight.glowDirection ), 0.0 );
              col = mix( uDaylight.disc, col, smoothstep( -0.0015, 0.0015, away - uDaylight.discRadius ) );
            }
            gl_FragColor = vec4( col + dither / 255.0, 1.0 );
          }
        `,
      }),
    []
  );

  useFrame(({ camera }) => ref.current?.position.copy(camera.position));

  return (
    <group ref={ref}>
      <mesh material={material} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[100, 32, 20]} />
      </mesh>
      {stars > 0 && <Stars brightness={stars} />}
    </group>
  );
}
