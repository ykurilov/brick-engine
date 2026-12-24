import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ATMOSPHERE_GLSL, WATER_LEVEL, worldTime } from './atmosphere';
import { daylightUniform } from './daylight';
import type { WaterfallSpot } from './islandBuilder';
import { getNoiseTexture } from './noiseTexture';
import { createSeededRandom } from './seededRandom';
import { getPuffMaterial } from './worldMaterials';

const ACROSS = 6;
const SPRAY_PER_FALL = 9;

/** One ribbon per waterfall: along the grass, over the brink and down to the sea. */
function buildRibbons(falls: WaterfallSpot[]) {
  const positions: number[] = [];
  const flow: number[] = [];
  const indices: number[] = [];
  for (const fall of falls) {
    const drop = fall.top - WATER_LEVEL;
    const profile: [number, number][] = [[-fall.streamLength, 0.05], [-fall.streamLength * 0.5, 0.07], [0.1, 0.07]];
    // Rounded brink, then a slightly leaning sheet that clears the stones of the cliff
    for (const [out, down] of [[0.42, 0.02], [0.66, 0.22], [0.8, 0.62], [0.9, 1.3]]) profile.push([out, 0.07 - down]);
    for (let i = 1; i <= 5; i += 1) profile.push([0.9 + 0.45 * (i / 5), -1.3 - (drop - 1.1) * (i / 5)]);
    let length = 0;
    const base = positions.length / 3;
    profile.forEach(([out, y], row) => {
      if (row > 0) length += Math.hypot(out - profile[row - 1][0], y - profile[row - 1][1]);
      const spread = 1 + Math.max(0, -y / drop) * 0.16;
      for (let c = 0; c <= ACROSS; c += 1) {
        const side = (c / ACROSS) * 2 - 1;
        const across = side * (fall.width / 2) * spread;
        const bow = (1 - side * side) * 0.16 * Math.min(1, Math.max(0, -y));
        positions.push(
          fall.x + fall.out[0] * (out + bow) - fall.out[1] * across,
          fall.top + y,
          fall.z + fall.out[1] * (out + bow) + fall.out[0] * across
        );
        flow.push(across, length, fall.width / 2 * spread - Math.abs(across), Math.max(0, -y) / drop);
      }
      if (row === 0) return;
      for (let c = 0; c < ACROSS; c += 1) {
        const a = base + (row - 1) * (ACROSS + 1) + c;
        const b = a + ACROSS + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // x: across, y: distance the water has run, z: distance to the side edge, w: 0 at the brink, 1 at the sea
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const ribbonMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: { uTime: worldTime, uDaylight: daylightUniform, uNoise: { value: getNoiseTexture() } },
    vertexShader: /* glsl */ `
      attribute vec4 flow;
      varying vec4 vFlow;
      varying vec3 vRay;
      void main() {
        vFlow = flow;
        vec4 p = modelMatrix * vec4( position, 1.0 );
        vRay = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec4 vFlow;
      varying vec3 vRay;
      ${ATMOSPHERE_GLSL}
      void main() {
        float falling = smoothstep( 0.0, 0.05, vFlow.w );
        float run = vFlow.y - uTime * 4.2;
        float wide = texture2D( uNoise, vec2( vFlow.x * 0.13, run * 0.022 ) ).b;
        float fine = texture2D( uNoise, vec2( vFlow.x * 0.42 + 0.37, run * 0.05 ) ).b;
        float streak = smoothstep( 0.5, 0.74, wide * 0.55 + fine * 0.45 );
        vec3 col = mix( uDaylight.fallDark, uDaylight.fallBright, wide );
        col = mix( col, uDaylight.fallStreak, streak * mix( 0.35, 0.85, falling ) );
        // White lips: along the banks, at the brink and where the water hits the sea
        float bank = 1.0 - smoothstep( 0.05, 0.34, vFlow.z + ( fine - 0.5 ) * 0.3 );
        float brink = falling * ( 1.0 - smoothstep( 0.05, 0.2, vFlow.w ) );
        float foot = smoothstep( 0.66, 1.0, vFlow.w + ( fine - 0.5 ) * 0.3 );
        col = mix( col, uDaylight.foam, clamp( bank * 0.75 + brink * 0.35 + foot * 0.85, 0.0, 1.0 ) );
        float alpha = smoothstep( 0.0, 0.08, vFlow.z ) * smoothstep( 0.0, 0.8, vFlow.y );
        gl_FragColor = vec4( applyHaze( col, vRay ), alpha );
      }
    `,
  });

export function Waterfalls({ falls }: { falls: WaterfallSpot[] }) {
  const geometry = useMemo(() => buildRibbons(falls), [falls]);
  const material = useMemo(ribbonMaterial, []);
  const sprayGeometry = useMemo(() => new THREE.SphereGeometry(1, 9, 7), []);
  const sprayRef = useRef<THREE.InstancedMesh>(null);

  const drops = useMemo(() => {
    const random = createSeededRandom(21);
    return falls.flatMap((fall) =>
      Array.from({ length: SPRAY_PER_FALL }, (_, i) => {
        const across = ((i + 0.5) / SPRAY_PER_FALL - 0.5) * fall.width * 1.35;
        const out = random.range(1.1, 2.1);
        return {
          x: fall.x + fall.out[0] * out - fall.out[1] * across,
          z: fall.z + fall.out[1] * out + fall.out[0] * across,
          drift: fall.out,
          size: random.range(0.42, 0.78),
          phase: random.next(),
          pace: random.range(0.35, 0.6),
        };
      })
    );
  }, [falls]);

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const placeSpray = (time: number) => {
    const mesh = sprayRef.current;
    if (!mesh) return;
    drops.forEach((d, i) => {
      // A puff swells at the foot of the fall, rolls away and sinks: it is never seen appearing
      const t = (time * d.pace + d.phase) % 1;
      const swell = Math.sin(Math.PI * t);
      const size = d.size * swell;
      matrix.makeScale(size, size * 0.8, size);
      matrix.setPosition(d.x + d.drift[0] * t * 1.5, WATER_LEVEL + swell * 0.28, d.z + d.drift[1] * t * 1.5);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    placeSpray(0);
    sprayRef.current?.computeBoundingSphere();
  });
  useFrame(() => placeSpray(worldTime.value));

  return (
    <>
      {/* All falls share one mesh centred on the start of the course, so three cannot sort it by distance: name badges,
          beacons and glass always stand in front of the water and have to be drawn over it */}
      <mesh geometry={geometry} material={material} renderOrder={-1} />
      <instancedMesh ref={sprayRef} args={[sprayGeometry, getPuffMaterial(), drops.length]} frustumCulled={false} />
    </>
  );
}
