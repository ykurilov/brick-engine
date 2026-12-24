import { useMemo } from 'react';
import * as THREE from 'three';
import { ATMOSPHERE_GLSL } from './atmosphere';
import { daylightUniform } from './daylight';
import type { Lamp } from './lampLight';
import { LIGHT_SWITCH_GLSL, NO_SWITCH, switchesUniform } from './lightSwitches';

/** Radius of the halo for a unit of the lamp's reach. */
const HALO_SHARE = 0.2;

function buildHalos(lamps: Lamp[]) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const places = lamps.flatMap(({ position, reach }) => [...position, reach * HALO_SHARE]);
  const colors = lamps.flatMap(({ color }) => color.clone().convertLinearToSRGB().toArray());
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places), 4));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
  const switches = lamps.map(({ lightSwitch }) => lightSwitch ?? NO_SWITCH);
  geometry.setAttribute('lightSwitch', new THREE.InstancedBufferAttribute(new Float32Array(switches), 1));
  geometry.instanceCount = lamps.length;
  return geometry;
}

const haloMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uDaylight: daylightUniform, uSwitches: switchesUniform },
    vertexShader: /* glsl */ `
      attribute vec4 place;
      attribute vec3 tint;
      varying vec2 vPlace;
      varying vec3 vTint;
      varying vec3 vRay;
      ${LIGHT_SWITCH_GLSL}
      void main() {
        vPlace = position.xy;
        vTint = tint * switchedLight();
        vRay = place.xyz - cameraPosition;
        vec4 p = viewMatrix * vec4( place.xyz, 1.0 );
        p.xy += position.xy * place.w;
        // In front of the lantern it surrounds
        p.z += min( 0.5, -p.z * 0.5 );
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vPlace;
      varying vec3 vTint;
      varying vec3 vRay;
      ${ATMOSPHERE_GLSL}
      void main() {
        float fade = max( 1.0 - length( vPlace ), 0.0 );
        float clear = exp( -length( vRay ) / 130.0 );
        gl_FragColor = vec4( vTint * fade * fade * fade * 0.55 * clear * uDaylight.lampPower, 1.0 );
      }
    `,
  });

/** Soft light in the air around every lamp, all of them in one draw call. */
export function LampHalos({ lamps }: { lamps: Lamp[] }) {
  const geometry = useMemo(() => buildHalos(lamps), [lamps]);
  const material = useMemo(haloMaterial, []);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
