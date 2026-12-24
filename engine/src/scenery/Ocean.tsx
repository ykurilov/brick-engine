import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ATMOSPHERE_GLSL, WATER_LEVEL, worldTime } from './atmosphere';
import { daylightUniform } from './daylight';
import { getNoiseTexture } from './noiseTexture';
import type { CourseShape, Footprint } from './worldLayout';

/** Shallows reach this far from a shore. */
const SHORE_REACH = 18;
const MAP_WIDTH = 256;
const MARGIN = 40;

/** R: distance to the nearest shore, G: soft shadow the floating course drops on the sea. */
function drawShoreMap(shores: Footprint[], course: CourseShape, sun: THREE.Vector3) {
  const minX = Math.min(...shores.map((s) => s.x - s.halfX)) - MARGIN;
  const maxX = Math.max(...shores.map((s) => s.x + s.halfX)) + MARGIN;
  const minZ = Math.min(...shores.map((s) => s.z - s.halfZ)) - MARGIN;
  const maxZ = Math.max(...shores.map((s) => s.z + s.halfZ)) + MARGIN;
  const height = Math.min(1024, Math.round((MAP_WIDTH * (maxZ - minZ)) / (maxX - minX)));
  const cell = [(maxX - minX) / MAP_WIDTH, (maxZ - minZ) / height];
  const nearest = new Float32Array(MAP_WIDTH * height).fill(SHORE_REACH);
  const shade = new Float32Array(MAP_WIDTH * height);

  const visit = (area: Footprint, reach: number, paint: (index: number, distance: number) => void) => {
    const x0 = Math.max(0, Math.floor((area.x - area.halfX - reach - minX) / cell[0]));
    const x1 = Math.min(MAP_WIDTH - 1, Math.ceil((area.x + area.halfX + reach - minX) / cell[0]));
    const z0 = Math.max(0, Math.floor((area.z - area.halfZ - reach - minZ) / cell[1]));
    const z1 = Math.min(height - 1, Math.ceil((area.z + area.halfZ + reach - minZ) / cell[1]));
    for (let iz = z0; iz <= z1; iz += 1) {
      for (let ix = x0; ix <= x1; ix += 1) {
        const dx = Math.abs(minX + (ix + 0.5) * cell[0] - area.x) - area.halfX;
        const dz = Math.abs(minZ + (iz + 0.5) * cell[1] - area.z) - area.halfZ;
        const distance = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
        paint(iz * MAP_WIDTH + ix, distance);
      }
    }
  };

  for (const shore of shores) {
    visit(shore, SHORE_REACH, (i, d) => {
      nearest[i] = Math.min(nearest[i], Math.max(0, d));
    });
  }
  for (const p of course.platforms) {
    const drop = (p.bottom - WATER_LEVEL) / sun.y;
    const shadow = { ...p, x: p.x - sun.x * drop, z: p.z - sun.z * drop };
    visit(shadow, 2.5, (i, d) => {
      shade[i] = Math.max(shade[i], 1 - THREE.MathUtils.smoothstep(d, -1.5, 2.5));
    });
  }

  const data = new Uint8Array(MAP_WIDTH * height * 4);
  for (let i = 0; i < nearest.length; i += 1) {
    data[i * 4] = Math.round((nearest[i] / SHORE_REACH) * 255);
    data[i * 4 + 1] = Math.round(shade[i] * 255);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, MAP_WIDTH, height, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(minX, minZ, maxX - minX, maxZ - minZ) };
}

interface OceanProps {
  shores: Footprint[];
  course: CourseShape;
  /** Towards the sun: the platforms drop their shadows away from it. */
  sun: THREE.Vector3;
}

export function Ocean({ shores, course, sun }: OceanProps) {
  const ref = useRef<THREE.Mesh>(null);
  const disc = useMemo(() => new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), []);
  const material = useMemo(() => {
    const { texture, area } = drawShoreMap(shores, course, sun);
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: worldTime,
        uDaylight: daylightUniform,
        uNoise: { value: getNoiseTexture() },
        uShore: { value: texture },
        uArea: { value: area },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 p = modelMatrix * vec4( position, 1.0 );
          vWorld = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uNoise;
        uniform sampler2D uShore;
        uniform vec4 uArea;
        varying vec3 vWorld;
        ${ATMOSPHERE_GLSL}

        void main() {
          vec3 ray = vWorld - cameraPosition;
          float dist = length( ray );
          vec3 dir = ray / dist;
          vec2 p = vWorld.xz;

          vec4 swell = texture2D( uNoise, p * 0.021 + uTime * vec2( 0.006, 0.009 ) );
          vec4 waveA = texture2D( uNoise, p * 0.062 + uTime * vec2( 0.017, 0.022 ) );
          vec4 waveB = texture2D( uNoise, p * 0.118 - uTime * vec2( 0.026, 0.013 ) );
          vec2 slope = ( swell.xy - 0.5 ) * 0.7 + ( waveA.xy - 0.5 ) + ( waveB.xy - 0.5 ) * 0.7;
          float near = exp( -dist / 130.0 );
          vec3 normal = normalize( vec3( slope.x * ( 0.06 + 0.62 * near ), 1.0, slope.y * ( 0.06 + 0.62 * near ) ) );

          vec4 shoreMap = texture2D( uShore, clamp( ( p - uArea.xy ) / uArea.zw, 0.002, 0.998 ) );
          float shore = shoreMap.r * ${SHORE_REACH.toFixed(1)};
          float shallow = exp( -shore / 4.6 );

          vec3 col = mix( uDaylight.deepSea, uDaylight.brightSea, smoothstep( 0.3, 0.68, swell.b * 0.6 + waveA.b * 0.4 ) );
          col = mix( col, uDaylight.shallows, shallow * 0.92 );

          float web = texture2D( uNoise, p * 0.085 + slope * 0.05 + uTime * vec2( -0.008, 0.011 ) ).a;
          float patches = smoothstep( 0.42, 0.66, swell.b * 0.5 + waveA.b * 0.5 );
          col += uDaylight.caustics * web * web * ( 0.05 + 0.16 * patches + shallow * 0.45 ) * near;
          col *= 1.0 - shoreMap.g * 0.3;

          float facing = max( dot( -dir, normal ), 0.0 );
          vec3 bounce = reflect( dir, normal );
          bounce.y = abs( bounce.y );
          col = mix( col, skyColor( bounce ), 0.05 + 0.62 * pow( 1.0 - facing, 4.0 ) );
          float glint = pow( max( dot( bounce, uDaylight.glowDirection ), 0.0 ), 90.0 );
          col += uDaylight.glint * glint * 0.75 * near;

          // Foam: a ragged white edge at the shore and a line of surf rolling in
          float ragged = ( waveA.b - 0.5 ) * 2.2 + ( waveB.b - 0.5 ) * 1.2;
          float edge = 1.0 - smoothstep( 0.35, 0.75, shore + ragged * 0.8 );
          float roll = fract( uTime * 0.11 + swell.b * 1.5 );
          float surfAt = 4.2 * ( 1.0 - roll );
          float surf = ( 1.0 - smoothstep( 0.0, 0.34, abs( shore + ragged * 0.7 - surfAt ) ) ) * smoothstep( 0.0, 0.25, roll ) * ( 1.0 - smoothstep( 0.8, 1.0, roll ) );
          col = mix( col, uDaylight.foam, clamp( edge * 0.92 + surf * 0.6, 0.0, 1.0 ) );

          gl_FragColor = vec4( applyHaze( col, ray ), 1.0 );
        }
      `,
    });
  }, [shores, course, sun]);

  // Only the patch of sea under the camera exists; its rim is beyond the point where haze becomes sky
  useFrame(({ camera }) => ref.current?.position.set(camera.position.x, WATER_LEVEL, camera.position.z));

  return (
    <mesh ref={ref} geometry={disc} material={material} frustumCulled={false} />
  );
}
