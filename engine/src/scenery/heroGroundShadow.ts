import * as THREE from 'three';

/**
 * Soles of the hero. A plain object on purpose: three.js clones vectors for every material,
 * but shares plain objects, so one write per frame reaches all surfaces.
 */
export const heroFeet = { x: 0, y: -1000, z: 0 };

/**
 * Soft dark spot right under the hero on every surface facing up. The sun shadow falls behind the hero
 * and leaves the ground at the feet bright; this spot ties the feet to the floor and marks the landing place in a jump.
 */
export const HERO_GROUND_SHADOW_GLSL = /* glsl */ `
  uniform vec3 heroFeet;
  vec3 applyHeroShadow( vec3 color, vec3 world ) {
    vec3 slope = cross( dFdx( world ), dFdy( world ) );
    float drop = heroFeet.y - world.y;
    float around = length( world.xz - heroFeet.xz );
    float level = abs( slope.y ) / max( length( slope ), 1e-9 );
    // A hillside goes on up and down from the feet
    float hillside = around * min( sqrt( 1.0 - min( level * level, 1.0 ) ) / max( level, 0.5 ), 0.8 );
    if ( drop < -0.15 - hillside || drop > 12.0 || around > 1.6 ) return color;
    float facing = smoothstep( 0.35, 0.8, level );
    float height = max( drop - 0.12 - hillside, 0.0 );
    float spot = 1.0 - smoothstep( 0.3, 0.92 + min( height, 6.0 ) * 0.04, around );
    float strength = 0.8 * ( 1.0 - smoothstep( 2.5, 12.0, height ) );
    return color * mix( vec3( 1.0 ), vec3( 0.3, 0.36, 0.5 ), spot * facing * strength );
  }
`;

/** Gives the uniform to every built-in material; must run before the first one compiles. */
export function registerHeroShadowUniform() {
  for (const { uniforms } of Object.values(THREE.ShaderLib)) uniforms.heroFeet = { value: heroFeet };
}
