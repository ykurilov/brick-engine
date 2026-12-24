import * as THREE from 'three';
import { ATMOSPHERE_GLSL, worldTime } from './atmosphere';
import { addCraft, BARE_ROCK, FAR_MASONRY } from './craftMaterial';
import { daylightUniform } from './daylight';
import { LIGHT_SWITCH_GLSL, switchesUniform } from './lightSwitches';
import { getNoiseTexture } from './noiseTexture';
import { STUD_MELT, STUD_RADIUS } from './studs';

type Patch = THREE.Material['onBeforeCompile'];

/** Same patch, same program: materials that share a key also share one compiled shader. */
function patchMaterial<T extends THREE.Material>(material: T, key: string, patch: Patch): T {
  material.onBeforeCompile = patch;
  material.customProgramCacheKey = () => key;
  return material;
}

/** Shapes with a `glow` shine on their own after dark; elsewhere the attribute is missing and reads as zero. */
function addGlow(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uSwitches = switchesUniform;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;\n${LIGHT_SWITCH_GLSL}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow * switchedLight();');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       #ifdef USE_FOG
         // Its own paint gives way, or a white window would stay white
         diffuseColor.rgb *= 1.0 - min( max( vGlow.r, max( vGlow.g, vGlow.b ) ) * uDaylight.lampPower * 1.5, 0.85 );
         totalEmissiveRadiance += vGlow * uDaylight.lampPower;
       #endif`
    );
}

const SWAY_VERTEX = /* glsl */ `
  float swayPhase = position.x * 0.35 + position.z * 0.27;
  transformed.x += sway * ( sin( uTime * 1.25 + swayPhase ) + 0.35 * sin( uTime * 2.9 + swayPhase * 2.1 ) );
  transformed.z += sway * 0.7 * cos( uTime * 1.05 + swayPhase );
`;

let terrain: THREE.MeshLambertMaterial | null = null;

/** Grass, earth, stone and leaves of the whole world: vertex colours, fine grain and wind. */
export function getTerrainMaterial() {
  terrain ??= patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), 'terrain', terrainPatch);
  return terrain;
}

const terrainPatch: Patch = (shader) => {
  shader.uniforms.uTime = worldTime;
  shader.uniforms.uNoise = { value: getNoiseTexture() };
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
       attribute float sway;
       uniform float uTime;
       varying vec3 vGrainPosition;
       varying vec3 vGrainNormal;`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vGrainPosition = position;
       vGrainNormal = normal;
       ${SWAY_VERTEX}`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
       uniform sampler2D uNoise;
       varying vec3 vGrainPosition;
       varying vec3 vGrainNormal;`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec3 grainAxis = abs( vGrainNormal );
       vec2 grainUv = grainAxis.y > 0.6 ? vGrainPosition.xz
         : ( grainAxis.x > grainAxis.z ? vGrainPosition.zy : vGrainPosition.xy );
       float grain = texture2D( uNoise, grainUv * 0.21 ).b * 0.6 + texture2D( uNoise, grainUv * 0.047 ).b * 0.4;
       if ( vCraft < 0.5 ) diffuseColor.rgb *= 0.74 + grain * 0.52;`
    );
  addGlow(shader);
  addCraft(shader, FAR_MASONRY);
};

function studPatch(): Patch {
  return (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         // xy: place inside the stud cell in world units, z: 1 on cells with a stud, w: height above the plate, negative on its sides
         attribute vec4 studCell;
         varying vec3 vStudCell;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float studDistance = distance( ( modelMatrix * vec4( position, 1.0 ) ).xyz, cameraPosition );
         float studMelt = smoothstep( ${STUD_MELT[0].toFixed(1)}, ${STUD_MELT[1].toFixed(1)}, studDistance );
         if ( studCell.w > 0.0 ) transformed.y -= studMelt * ( studCell.w + 0.04 );
         vStudCell = vec3( studCell.xy, studCell.z * ( 1.0 - studMelt ) );`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vStudCell;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float studGap = length( vStudCell.xy ) - ${STUD_RADIUS.toFixed(3)};
         diffuseColor.rgb *= 1.0 - vStudCell.z * 0.3 * ( 1.0 - smoothstep( 0.0, 0.13, studGap ) );`
      );
    addGlow(shader);
    addCraft(shader);
  };
}

const PLASTIC: THREE.MeshStandardMaterialParameters = {
  vertexColors: true,
  roughness: 0.48,
  metalness: 0,
  envMapIntensity: 0.42,
};

let plastic: THREE.MeshStandardMaterial | null = null;

/** Glossy moulded plastic of the course. Geometry comes from `platformGeometry`. */
export function getPlasticMaterial() {
  plastic ??= patchMaterial(new THREE.MeshStandardMaterial(PLASTIC), 'plastic', studPatch());
  return plastic;
}

/** Plastic with its own glow and transparency for platforms that change while you look. */
export function createLivePlasticMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial(PLASTIC), 'plastic', studPatch());
}

/**
 * Living ground: patches of lighter and darker grass, brushed blades that fade with distance, layered rock under a ragged edge.
 * The pattern is tied to the coordinates of the geometry, so it runs over neighbouring platforms and hills without a seam.
 */
const grassPatch: Patch = (shader) => {
  shader.uniforms.uNoise = { value: getNoiseTexture() };
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
       attribute vec4 studCell;
       varying vec3 vGround;
       varying vec3 vGroundNormal;
       varying float vBelowEdge;`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vGround = position;
       vGroundNormal = normal;
       vBelowEdge = -studCell.w;`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
       uniform sampler2D uNoise;
       varying vec3 vGround;
       varying vec3 vGroundNormal;
       varying float vBelowEdge;

       vec2 turned( vec2 p, float c, float s ) { return vec2( p.x * c - p.y * s, p.x * s + p.y * c ); }

       // Hash without Sine by Dave Hoskins (MIT License), https://www.shadertoy.com/view/4djSRW
       vec3 dice( vec2 cell ) {
         vec3 p = fract( cell.xyx * vec3( 0.1031, 0.103, 0.0973 ) );
         p += dot( p, p.yzx + 33.33 );
         return fract( ( p.xxy + p.yzz ) * p.zyx );
       }

       /** One short blade in every square, turned its own way: lighter or darker than the ground, 0 between them. */
       float blades( vec2 p, float pixel ) {
         vec3 chance = dice( floor( p ) );
         vec2 at = fract( p ) - 0.5 - ( chance.xy - 0.5 ) * 0.3;
         float angle = 0.9 + ( chance.z - 0.5 ) * 2.4;
         at = turned( at, cos( angle ), sin( angle ) );
         float width = 0.075 * ( 1.0 - smoothstep( -0.32, 0.34, at.x ) );
         float drawn = ( 1.0 - smoothstep( width - pixel, width + pixel, abs( at.y ) ) ) * step( abs( at.x ), 0.33 );
         return drawn * ( fract( chance.x * 7.3 + chance.y * 3.1 ) - 0.42 ) * 1.6;
       }`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       {
         vec2 p = vGround.xz;
         float side = 1.0 - smoothstep( 0.35, 0.75, vGroundNormal.y );
         float along = vGround.x + vGround.z;
         vec2 q = mix( p, vec2( along, vGround.y ), side );
         // Three sizes turned against each other: their common period is far larger than any scene
         float meadow = texture2D( uNoise, turned( p, 0.83, 0.56 ) * 0.0113 ).b;
         float patches = texture2D( uNoise, turned( p, 0.39, -0.92 ) * 0.043 + 0.37 ).b;
         float tufts = texture2D( uNoise, turned( q, 0.97, 0.24 ) * 0.19 ).b;
         float grit = texture2D( uNoise, turned( q, 0.6, 0.8 ) * 0.71 ).b;
         // Blades thinner than a pixel would shimmer: they fade by their size on the screen
         float pixel = length( fwidth( q ) ) * 3.1;
         float near = 1.0 - smoothstep( 0.05, 0.32, pixel );
         float blade = near > 0.0 ? near * ( blades( turned( q, 0.92, 0.39 ) * 3.1, pixel )
           + blades( turned( q, 0.5, -0.87 ) * 4.3 + 0.5, pixel * 1.4 ) ) : 0.0;
         float tone = ( meadow - 0.5 ) * 0.5 + ( patches - 0.5 ) * 0.4 + ( tufts - 0.5 ) * 0.26 + ( grit - 0.5 ) * 0.2;
         vec3 grass = diffuseColor.rgb * ( 0.98 + tone + blade * 0.24 );
         // Sunny patches are warmer, thick ones cooler
         grass *= mix( vec3( 0.9, 1.0, 1.06 ), vec3( 1.13, 1.02, 0.82 ), smoothstep( 0.32, 0.68, patches * 0.6 + meadow * 0.4 ) );

         float hem = 0.16 + 0.34 * texture2D( uNoise, vec2( along * 0.13, 0.2 ) ).b
           + 0.3 * ( texture2D( uNoise, vec2( along * 0.71, 0.7 ) ).b - 0.4 );
         float bare = smoothstep( -0.012, 0.012, vBelowEdge - hem );
         vec3 rock = vec3( 0.37, 0.175, 0.072 );
         if ( bare > 0.0 ) {
           craftCode = ${BARE_ROCK};
           craftSurface( rock, craftX, craftY );
           craftLean *= bare;
         }
         rock *= mix( 0.6, 1.0, smoothstep( 0.0, 0.22, vBelowEdge - hem ) );
         diffuseColor.rgb = mix( grass, rock, bare );
       }`
    );
  addGlow(shader);
  addCraft(shader, 1, 'position');
};

const GRASS: THREE.MeshStandardMaterialParameters = { ...PLASTIC, roughness: 1 };

let grass: THREE.MeshStandardMaterial | null = null;

/** Grass platforms and hills. Geometry comes from `PlasticMesh`. */
export function getGrassMaterial() {
  grass ??= patchMaterial(new THREE.MeshStandardMaterial(GRASS), 'grass', grassPatch);
  return grass;
}

/** Grass for platforms that change while you look. */
export function createLiveGrassMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial(GRASS), 'grass', grassPatch);
}

let toy: THREE.MeshStandardMaterial | null = null;

/** Shiny vertex-coloured plastic for props without studs. */
export function getToyMaterial() {
  toy ??= patchMaterial(new THREE.MeshStandardMaterial(PLASTIC), 'toy', (shader) => {
    addGlow(shader);
    addCraft(shader);
  });
  return toy;
}

let gold: THREE.MeshStandardMaterial | null = null;

export function getGoldMaterial() {
  gold ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#ffc21a',
    emissive: '#d97a00',
    emissiveIntensity: 0.34,
    metalness: 0.42,
    roughness: 0.26,
    envMapIntensity: 1.5,
  });
  return gold;
}

let puff: THREE.ShaderMaterial | null = null;

/** Clouds, spray and foam: as bright as the sky, softly shaded, melting into the sky with distance. */
export function getPuffMaterial() {
  puff ??= new THREE.ShaderMaterial({
    uniforms: { uDaylight: daylightUniform },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vRay;
      void main() {
        mat4 world = modelMatrix * instanceMatrix;
        vec4 p = world * vec4( position, 1.0 );
        vNormalWorld = normalize( mat3( world ) * normal );
        vRay = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vRay;
      ${ATMOSPHERE_GLSL}
      void main() {
        vec3 n = normalize( vNormalWorld );
        float light = smoothstep( -0.75, 0.75, n.y * 0.62 + dot( n, uDaylight.lightDirection ) * 0.5 );
        vec3 col = mix( uDaylight.puffShade, uDaylight.puffLight, light );
        float rim = pow( 1.0 - max( dot( n, -normalize( vRay ) ), 0.0 ), 3.0 );
        col = mix( col, uDaylight.puffRim, rim * 0.45 );
        // Clouds glow with their own light: they keep their body where rocks already melt away
        gl_FragColor = vec4( mix( col, applyHaze( col, vRay ), 0.52 ), 1.0 );
      }
    `,
  });
  return puff;
}
