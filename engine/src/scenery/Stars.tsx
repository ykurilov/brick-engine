import { useMemo } from 'react';
import * as THREE from 'three';
import { createSeededRandom } from './seededRandom';

const COUNT = 900;
const DISTANCE = 90;

function buildStars() {
  const random = createSeededRandom(77);
  const positions: number[] = [];
  const looks: number[] = [];
  for (let i = 0; i < COUNT; i += 1) {
    const height = random.range(0.06, 1);
    const angle = random.range(0, Math.PI * 2);
    const flat = Math.sqrt(1 - height * height);
    positions.push(Math.cos(angle) * flat * DISTANCE, height * DISTANCE, Math.sin(angle) * flat * DISTANCE);
    // Few bright ones among many small; all fade towards the hazy horizon
    const size = Math.pow(random.next(), 5);
    looks.push(2.4 + size * 3.4, (0.5 + 0.5 * size) * THREE.MathUtils.smoothstep(height, 0.06, 0.35));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('look', new THREE.Float32BufferAttribute(looks, 2));
  return geometry;
}

/** Soft round dots of a constant size on the screen: smaller ones would twinkle at every turn of the camera. */
export function Stars({ brightness }: { brightness: number }) {
  const geometry = useMemo(buildStars, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uBrightness: { value: brightness }, uDensity: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec2 look;
          uniform float uDensity;
          varying float vLight;
          void main() {
            vLight = look.y;
            gl_PointSize = look.x * uDensity;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uBrightness;
          varying float vLight;
          void main() {
            float light = 1.0 - smoothstep( 0.1, 0.5, length( gl_PointCoord - 0.5 ) );
            gl_FragColor = vec4( vec3( 0.82, 0.9, 1.0 ) * light * vLight * uBrightness, 1.0 );
          }
        `,
      }),
    [brightness]
  );
  return (
    <points
      geometry={geometry}
      material={material}
      renderOrder={-9}
      frustumCulled={false}
      onBeforeRender={(gl) => (material.uniforms.uDensity.value = gl.getPixelRatio())}
    />
  );
}
