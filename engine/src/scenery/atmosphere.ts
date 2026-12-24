import * as THREE from 'three';
import { DAYLIGHT_GLSL, daylightUniform } from './daylight';
import { HERO_GROUND_SHADOW_GLSL, registerHeroShadowUniform } from './heroGroundShadow';
import { LAMP_LIGHT_GLSL, lampsUniform } from './lampLight';

/** Sea surface height. The hero respawns above it (void line is y = -9), so nothing solid may rise there. */
export const WATER_LEVEL = -13;

/** One clock for every shader in the world. */
export const worldTime = { value: 0 };

/**
 * Sky colour for a view direction and the haze that melts distant objects into it.
 * Works in display colour space: three.js applies fog after tone mapping, and the sky dome skips it.
 * A ShaderMaterial that includes it needs the uniform `uDaylight: daylightUniform`.
 */
export const ATMOSPHERE_GLSL = /* glsl */ `
  ${DAYLIGHT_GLSL}
  const float SEA_LEVEL = ${WATER_LEVEL.toFixed(1)};

  vec3 skyColor(vec3 dir) {
    float h = max(dir.y, 0.0);
    vec3 col = mix(uDaylight.sky[0], uDaylight.sky[1], smoothstep(0.0, 0.13, h));
    col = mix(col, uDaylight.sky[2], smoothstep(0.08, 0.38, h));
    col = mix(col, uDaylight.sky[3], smoothstep(0.32, 0.95, h));
    float glow = max(dot(dir, uDaylight.glowDirection), 0.0);
    col += uDaylight.wideGlow * pow(glow, 5.0) * 0.55;
    col += uDaylight.tightGlow * pow(glow, 26.0) * 0.6;
    return min(col, vec3(1.0));
  }

  vec3 applyHaze(vec3 color, vec3 ray) {
    float dist = length(ray);
    vec3 dir = ray / max(dist, 0.001);
    float haze = 1.0 - exp(-pow(max(dist - 35.0, 0.0) / 235.0, 1.5));
    float altitude = max(cameraPosition.y + ray.y - SEA_LEVEL, 0.0);
    float mist = exp(-altitude / 5.0) * smoothstep(50.0, 210.0, dist) * 0.5;
    haze = max(1.0 - (1.0 - haze) * (1.0 - mist), smoothstep(520.0, 800.0, dist));
    return mix(color, skyColor(dir), haze);
  }
`;

/**
 * Every built-in material fades into the sky behind it instead of into one flat fog colour,
 * lamps light it after dark, and shadows dissolve towards the border of the sun's shadow map instead of ending with a line.
 * Must run before the first material compiles, hence at import time.
 */
function patchShaderChunks() {
  const chunks = THREE.ShaderChunk as unknown as Record<string, string>;
  if (chunks.fog_vertex.includes('vHazeRay')) return;

  registerHeroShadowUniform();
  for (const { uniforms } of Object.values(THREE.ShaderLib)) {
    uniforms.uDaylight = daylightUniform;
    uniforms.uLamps = lampsUniform;
  }
  chunks.fog_pars_vertex = `
    #ifdef USE_FOG
      varying vec3 vHazeRay;
    #endif
  `;
  chunks.fog_vertex = `
    #ifdef USE_FOG
      vHazeRay = mvPosition.xyz * mat3( viewMatrix );
    #endif
  `;
  chunks.fog_pars_fragment = `
    #ifdef USE_FOG
      varying vec3 vHazeRay;
      ${ATMOSPHERE_GLSL}
      ${HERO_GROUND_SHADOW_GLSL}
      ${LAMP_LIGHT_GLSL}
    #endif
  `;
  chunks.fog_fragment = `
    #ifdef USE_FOG
      gl_FragColor.rgb = applyHeroShadow( gl_FragColor.rgb, vHazeRay + cameraPosition );
      gl_FragColor.rgb = applyHaze( gl_FragColor.rgb, vHazeRay );
    #endif
  `;
  chunks.lights_fragment_end += `
    #ifdef USE_FOG
      if ( uDaylight.lampPower > 0.0 ) {
        vec3 lampSum = lampLight( vHazeRay + cameraPosition, inverseTransformDirection( normal, viewMatrix ) );
        vec3 lampLit = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), uDaylight.lampGrey );
        reflectedLight.indirectDiffuse += lampLit * lampSum * uDaylight.lampPower;
      }
    #endif
  `;
  chunks.shadowmap_pars_fragment = chunks.shadowmap_pars_fragment.replaceAll(
    'return mix( 1.0, shadow, shadowIntensity );',
    `vec2 shadowEdge = abs( shadowCoord.xy - 0.5 ) * 2.0;
     float edgeFade = 1.0 - smoothstep( 0.78, 0.98, max( shadowEdge.x, shadowEdge.y ) );
     return mix( 1.0, shadow, shadowIntensity * edgeFade );`
  );
}

patchShaderChunks();
