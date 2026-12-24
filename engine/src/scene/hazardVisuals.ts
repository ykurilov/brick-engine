import * as THREE from 'three';
import { ATMOSPHERE_GLSL, worldTime } from '../scenery/atmosphere';
import { daylightUniform } from '../scenery/daylight';
import { HERO_GROUND_SHADOW_GLSL, heroFeet } from '../scenery/heroGroundShadow';
import { BlockBuilder } from '../scenery/blockBuilder';
import { getNoiseTexture } from '../scenery/noiseTexture';
import { SAW_RADIUS } from './sceneModel';
import type { Lava, Spinner } from './sceneDescription';

const once = <T,>(create: () => T) => {
  let value: T | undefined;
  return () => (value ??= create());
};

/** All lava bars of the scene in one geometry, a little narrower than described. */
export function buildLava(bars: Lava[]) {
  const b = new BlockBuilder();
  for (const bar of bars) {
    b.box(bar.position, [bar.size[0] - 0.2, bar.size[1], bar.size[2] - 0.12], { color: '#ffffff', bevel: 0.14 });
  }
  return b.build();
}

/** Slow orange currents under a darker crust; it glows, so sunlight does not touch it. */
export const getLavaMaterial = once(
  () =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: worldTime,
        uNoise: { value: getNoiseTexture() },
        heroFeet: { value: heroFeet },
        uDaylight: daylightUniform,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormalWorld;
        void main() {
          vec4 p = modelMatrix * vec4( position, 1.0 );
          vWorld = p.xyz;
          vNormalWorld = normal;
          gl_Position = projectionMatrix * viewMatrix * p;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uNoise;
        varying vec3 vWorld;
        varying vec3 vNormalWorld;
        ${ATMOSPHERE_GLSL}
        ${HERO_GROUND_SHADOW_GLSL}
        void main() {
          vec2 p = vec2( vWorld.x, vWorld.z + vWorld.y );
          vec2 bend = texture2D( uNoise, p * 0.09 + uTime * vec2( 0.012, 0.008 ) ).xy - 0.5;
          float slow = texture2D( uNoise, p * 0.14 + bend * 0.16 + uTime * vec2( 0.028, 0.0 ) ).b;
          float fast = texture2D( uNoise, p * 0.31 - bend * 0.2 + uTime * vec2( -0.021, 0.017 ) ).b;
          float heat = clamp( slow * 0.62 + fast * 0.5 - 0.06 + sin( uTime * 1.7 + vWorld.x * 0.8 ) * 0.03, 0.0, 1.0 );
          vec3 col = mix( vec3( 0.86, 0.09, 0.05 ), vec3( 1.0, 0.36, 0.04 ), smoothstep( 0.28, 0.5, heat ) );
          col = mix( col, vec3( 1.0, 0.78, 0.16 ), smoothstep( 0.52, 0.72, heat ) );
          col = mix( col, vec3( 1.0, 0.97, 0.66 ), smoothstep( 0.74, 0.88, heat ) );
          col *= 0.86 + 0.14 * max( normalize( vNormalWorld ).y, 0.0 );
          gl_FragColor = vec4( applyHaze( applyHeroShadow( col, vWorld ), vWorld - cameraPosition ), 1.0 );
        }
      `,
    })
);

/** Steel disc with raked teeth, lying in the XY plane and spinning around Z. */
export const getSawGeometry = once(() => {
  const teeth = 16;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i += 1) {
    const at = (turn: number, radius: number): [number, number] => {
      const angle = ((i + turn) / teeth) * Math.PI * 2;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    };
    const root = SAW_RADIUS * 0.8;
    if (i === 0) shape.moveTo(...at(0, root));
    else shape.lineTo(...at(0, root));
    shape.lineTo(...at(0.62, SAW_RADIUS));
    shape.lineTo(...at(0.8, SAW_RADIUS * 0.985));
    shape.lineTo(...at(0.84, root));
  }
  const disc = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 1 });
  disc.translate(0, 0, -0.04);
  const b = new BlockBuilder();
  b.mesh(disc, [0, 0, 0], [1, 1, 1], { color: '#dfe5ee' });
  const ring = (radius: number, depth: number, color: string) => {
    const tube = new THREE.CylinderGeometry(radius, radius, depth, 28);
    tube.rotateX(Math.PI / 2);
    b.mesh(tube, [0, 0, 0], [1, 1, 1], { color });
  };
  ring(SAW_RADIUS * 0.62, 0.18, '#aab4c3');
  ring(SAW_RADIUS * 0.4, 0.24, '#e8384a');
  ring(SAW_RADIUS * 0.15, 0.32, '#ffc21a');
  // Holes make the spin visible
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const dot = new THREE.CylinderGeometry(0.075, 0.075, 0.2, 12);
    dot.rotateX(Math.PI / 2);
    b.mesh(dot, [Math.cos(angle) * SAW_RADIUS * 0.51, Math.sin(angle) * SAW_RADIUS * 0.51, 0], [1, 1, 1], { color: '#4a5366' });
  }
  return b.build();
});

/** Padded beam with candy stripes and a cap that hides the bearing. */
export function buildSpinnerBeam(def: Spinner) {
  const b = new BlockBuilder();
  const stripes = 8;
  const inner = def.length - 1.5;
  for (let i = 0; i < stripes; i += 1) {
    const width = inner / stripes;
    b.box([(i + 0.5 - stripes / 2) * width, 0, 0], [width, 0.5, 0.56], {
      color: i % 2 === (i < stripes / 2 ? 0 : 1) ? def.color : '#ffffff',
      bevel: 0.07,
    });
  }
  for (const side of [-1, 1]) {
    b.box([side * (def.length / 2 - 0.38), 0, 0], [0.76, 0.56, 0.64], { color: '#ffc21a', bevel: 0.16 });
  }
  b.tube([0, 0.02, 0], 0.72, 0.62, { color: '#ffc21a', topRadius: 0.62, segments: 28, bevel: 0.1 });
  b.tube([0, 0.38, 0], 0.3, 0.16, { color: '#e8384a', segments: 20, bevel: 0.06 });
  return b.build();
}

/** Height of the springy part at rest; the mesh is scaled along Y by the bounce. */
export const SPRING_HEIGHT = 0.34;

export const getSpringGeometry = once(() => {
  const b = new BlockBuilder();
  const coil = new THREE.CatmullRomCurve3(
    Array.from({ length: 37 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * 0.68, 0.06 + (i / 36) * (SPRING_HEIGHT - 0.18), Math.sin(angle) * 0.68);
    })
  );
  b.mesh(new THREE.TubeGeometry(coil, 60, 0.055, 6), [0, 0, 0], [1, 1, 1], { color: '#e6ebf3' });
  b.tube([0, SPRING_HEIGHT - 0.06, 0], 1.06, 0.13, { color: '#e8384a', segments: 32, bevel: 0.05 });
  b.tube([0, SPRING_HEIGHT - 0.045, 0], 0.72, 0.13, { color: '#ffffff', segments: 28, bevel: 0.03 });
  b.tube([0, SPRING_HEIGHT - 0.03, 0], 0.4, 0.13, { color: '#e8384a', segments: 24, bevel: 0.03 });
  return b.build();
});
