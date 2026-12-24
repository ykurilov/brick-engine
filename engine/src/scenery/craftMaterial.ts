import * as THREE from 'three';
import { getNoiseTexture } from './noiseTexture';

/** What a shape is made of. Shapes without it stay smooth. */
export type BlockMaterial = 'stone' | 'brick' | 'rock' | 'wood' | 'planks' | 'tiles' | 'turf';

type Vec3 = [number, number, number];

const KINDS: Record<BlockMaterial, number> = { stone: 1, brick: 2, rock: 3, wood: 4, planks: 5, tiles: 6, turf: 7 };

/** Width of one stone, brick, board or tile; the height of a row where there are rows. */
const CELLS: Record<BlockMaterial, [width: number, height: number]> = {
  stone: [0.74, 0.4],
  brick: [0.46, 0.18],
  rock: [3.4, 2.1],
  wood: [0.4, 1],
  planks: [0.29, 1],
  tiles: [0.31, 0.42],
  turf: [1, 1],
};

/** A piece of rock smaller than this is one stone without cracks. */
const WHOLE_STONE = 1.9;
/** Layers of rock higher than this belong to the cliffs on the horizon: large blocks, or they read as brickwork. */
const FAR_LAYER = 4;
const FAR_ROCK = 3.2;
/** The castle on the horizon is laid of blocks this much larger, or nobody would see them. */
export const FAR_MASONRY = 2;

/** Code of plain rock, for materials that decide in their own shader where it shows. */
export const BARE_ROCK = KINDS.rock.toFixed(1);

const AXIS_BASE = 8;
const AROUND_BASE = 32;
const SEED_BASE = 4096;
const MOST_AROUND = 126;
const SEEDS = 64;

export interface CraftedShape {
  /** Along its own axes, before any turn. */
  size: Vec3;
  /** Where it stands inside the thing: walls of several pieces share one masonry. */
  center: Vec3;
  /** Of an upright round shape. */
  radius?: number;
  /** Which shape of the thing it is: no two boards look the same. */
  number: number;
}

/**
 * The attribute `craft` of a shape: its code and what to add to its own coordinates.
 * The pattern lives in the coordinates of the shape, so it turns, tilts and curves together with it.
 */
export function craftOf(material: BlockMaterial, { size, center, radius, number }: CraftedShape): { code: number; shift: Vec3 } {
  const isLaid = material === 'stone' || material === 'brick' || material === 'planks';
  const isSmallStone = material === 'rock' && Math.max(...size) < WHOLE_STONE;
  const longest = size.indexOf(Math.max(...size));
  const isFarRock = material === 'rock' && size[1] > FAR_LAYER;
  const axis = isSmallStone ? 3 : isFarRock || radius ? 1 : material === 'wood' ? longest : size[2] > size[0] ? 2 : 0;
  // An even number, so that the seam behind falls between two stones
  const around = radius ? 2 * Math.min(MOST_AROUND / 2, Math.max(2, Math.round((Math.PI * radius) / CELLS[material][0]))) : 0;
  const seed = isLaid ? 0 : (number * 37) % SEEDS;
  return {
    code: KINDS[material] + AXIS_BASE * axis + AROUND_BASE * around + SEED_BASE * seed,
    shift: isLaid || material === 'rock' || material === 'turf'
      ? [radius ? 0 : center[0], center[1], radius ? 0 : center[2]]
      : [0, size[1] / 2, 0],
  };
}

/** The code of the same material for another shape, so that boards built apart do not repeat each other. */
export function craftOfAnother(code: number, number: number): number {
  return code < SEED_BASE ? code : (code % SEED_BASE) + SEED_BASE * ((number * 37) % SEEDS);
}

const VERTEX_DECLARATIONS = /* glsl */ `
  // x: what it is made of, yzw: place inside the shape. Elsewhere the attribute is missing and x reads as zero: smooth
  attribute vec4 craft;
  flat varying float vCraft;
  varying vec3 vCraftAt;
`;

const glslCell = (material: BlockMaterial) => `vec2( ${CELLS[material].map((side) => side.toFixed(3)).join(', ')} )`;

const craftGlsl = (masonryScale: number) => /* glsl */ `
  uniform sampler2D uCraftNoise;
  flat varying float vCraft;
  varying vec3 vCraftAt;
  /** Where the surface leans, in the coordinates of the shape. */
  vec3 craftLean = vec3( 0.0 );
  float craftRoughness = 0.9;
  /** What this spot is made of; zero is smooth. */
  float craftCode = 0.0;

  // Hash without Sine by Dave Hoskins (MIT License), https://www.shadertoy.com/view/4djSRW
  vec3 craftDice( vec2 cell ) {
    vec3 p = fract( cell.xyx * vec3( 0.1031, 0.103, 0.0973 ) );
    p += dot( p, p.yzx + 33.33 );
    return fract( ( p.xxy + p.yzz ) * p.zyx );
  }

  struct Stone {
    vec3 chance;
    vec2 at;      // from its middle
    vec2 outward; // to the nearest edge
    float depth;  // how far that edge is
  };

  /** Rows of blocks of uneven width. \`around\` blocks close the ring of a round wall. */
  Stone stoneAt( vec2 p, vec2 cell, float ragged, float around, float corner ) {
    Stone s;
    float row = floor( p.y / cell.y );
    float x = p.x / cell.x + 0.5 * mod( row, 2.0 );
    float i = floor( x );
    float f = x - i;
    #define JOINT( n ) ( ( craftDice( vec2( mod( n, around ), row + 7.0 ) ).x - 0.5 ) * ragged )
    float left = JOINT( i );
    float right = 1.0 + JOINT( i + 1.0 );
    if ( f < left ) { right = left; left = JOINT( i - 1.0 ) - 1.0; i -= 1.0; }
    else if ( f > right ) { left = right; right = 2.0 + JOINT( i + 2.0 ); i += 1.0; }
    s.chance = craftDice( vec2( mod( i, around ) + 3.0, row + 41.0 ) );
    s.at = vec2( f - ( left + right ) * 0.5, p.y / cell.y - row - 0.5 ) * cell;
    vec2 q = abs( s.at ) - vec2( right - left, 1.0 ) * cell * 0.5 + corner;
    s.depth = corner - length( max( q, 0.0 ) ) - min( max( q.x, q.y ), 0.0 );
    vec2 way = min( q.x, q.y ) > 0.0 ? normalize( q ) : ( q.x > q.y ? vec2( 1.0, 0.0 ) : vec2( 0.0, 1.0 ) );
    s.outward = way * mix( vec2( -1.0 ), vec2( 1.0 ), step( 0.0, s.at ) );
    return s;
  }

  #define CRAFT_NOISE( uv, scale ) textureGrad( uCraftNoise, ( uv ) * ( scale ), stepX * ( scale ), stepY * ( scale ) )

  /** Streaks along y with the thin lines of year rings. */
  float woodGrain( vec2 p, float seed, vec2 stepX, vec2 stepY, float pixel, out float lean ) {
    vec2 from = vec2( seed * 0.37, seed * 0.713 );
    vec4 broad = CRAFT_NOISE( p + from, vec2( 0.9, 0.1 ) );
    vec4 fine = CRAFT_NOISE( p + from, vec2( 3.4, 0.21 ) );
    float line = abs( fract( broad.b * 8.0 ) - 0.5 ) * 2.0;
    float clear = 1.0 - smoothstep( 0.008, 0.04, pixel );
    lean = ( broad.r - 0.5 + ( fine.r - 0.5 ) * 0.7 ) * clear;
    return 1.0 + ( broad.b - 0.5 ) * 0.5 + ( fine.b - 0.5 ) * 0.42 - smoothstep( 0.62, 1.0, line ) * 0.17 * clear;
  }

  void craftSurface( inout vec3 paint, vec3 dX, vec3 dY ) {
    int code = int( craftCode + 0.5 );
    int kind = code % ${AXIS_BASE};
    int axis = ( code / ${AXIS_BASE} ) % 4;
    float around = float( ( code / ${AROUND_BASE} ) % 128 );
    float seed = float( code / ${SEED_BASE} );
    bool isRound = around > 0.5;

    // Which side of the shape this is; the slight preference keeps a bevel of 45 degrees from flickering
    vec3 side = abs( cross( dX, dY ) );
    side /= max( length( side ), 1e-12 );
    bool isTop = isRound ? side.y > 0.9 : side.y * 1.05 > max( side.x, side.z );
    bool isAcross = ! isTop && side.x > side.z * 1.03;
    const vec3 X = vec3( 1.0, 0.0, 0.0 );
    const vec3 Y = vec3( 0.0, 1.0, 0.0 );
    const vec3 Z = vec3( 0.0, 0.0, 1.0 );
    vec3 u = isAcross ? Z : X;
    vec3 v = isTop ? Z : Y;
    if ( isTop && axis == ( kind == ${KINDS.planks} ? 0 : 2 ) ) { u = Z; v = X; }
    bool isEnd = false;
    if ( kind == ${KINDS.wood} && ! isRound ) {
      isEnd = axis == 0 ? isAcross : axis == 1 ? isTop : ! isTop && ! isAcross;
      if ( ! isEnd ) {
        v = axis == 0 ? X : axis == 1 ? Y : Z;
        u = isTop ? ( axis == 0 ? Z : X ) : ( axis == 1 ? ( isAcross ? Z : X ) : Y );
      }
    }
    vec2 cell = kind == ${KINDS.stone} ? ${glslCell('stone')} * ${masonryScale.toFixed(1)}
      : kind == ${KINDS.brick} ? ${glslCell('brick')}
      : kind == ${KINDS.rock} ? ${glslCell('rock')}
      : kind == ${KINDS.wood} ? ${glslCell('wood')}
      : kind == ${KINDS.planks} ? ${glslCell('planks')}
      : ${glslCell('tiles')} * ${masonryScale.toFixed(1)};
    if ( kind == ${KINDS.stone} || kind == ${KINDS.tiles} ) around = 2.0 * ceil( around / ${(masonryScale * 2).toFixed(1)} );
    vec2 p = vec2( dot( vCraftAt, u ), dot( vCraftAt, v ) );
    vec3 stretched = u;
    if ( isRound && ! isTop ) {
      // A round wall is unrolled; the width of a stone follows the radius
      float radius = max( length( vCraftAt.xz ), 0.02 );
      p.x = atan( vCraftAt.z, vCraftAt.x ) / 6.2831853 * around * cell.x;
      u = vec3( -vCraftAt.z, 0.0, vCraftAt.x ) / radius;
      stretched = u * around * cell.x / ( 6.2831853 * radius );
    }
    if ( ! isRound || isTop ) around = 4096.0;
    vec2 stepX = vec2( dot( dX, stretched ), dot( dX, v ) );
    vec2 stepY = vec2( dot( dY, stretched ), dot( dY, v ) );
    vec2 pixel = abs( stepX ) + abs( stepY );
    vec2 lean = vec2( 0.0 );

    if ( kind == ${KINDS.stone} || kind == ${KINDS.brick} ) {
      bool isBrick = kind == ${KINDS.brick};
      Stone s = stoneAt( p, cell, isBrick ? 0.06 : 0.5, around, isBrick ? 0.02 : 0.07 );
      vec4 grain = CRAFT_NOISE( s.at + s.chance.xy * 9.0, vec2( 0.62 ) );
      vec4 stain = CRAFT_NOISE( p, vec2( 0.11 ) );
      float size = isBrick ? 0.55 : ${masonryScale.toFixed(1)};
      float blur = dot( pixel, abs( s.outward ) );
      // What is thinner than a pixel melts into the average colour instead of shimmering
      float clear = 1.0 - smoothstep( 0.05 * size, 0.2 * size, blur );
      float whole = 1.0 - smoothstep( 0.16 * size, 0.5 * size, max( pixel.x * 0.6, pixel.y ) );
      float depth = s.depth + ( grain.b - 0.5 ) * 0.035 * size;
      float face = smoothstep( 0.012 * size - blur, 0.024 * size + blur, depth );
      float rim = ( 1.0 - smoothstep( 0.012 * size, 0.075 * size, depth ) ) * face;
      float tone = 1.0 + ( s.chance.z - 0.5 ) * ( isBrick ? 0.38 : 0.3 ) * whole + ( grain.b - 0.5 ) * 0.34 + ( stain.b - 0.5 ) * 0.22;
      vec3 stone = paint * tone * mix( vec3( 1.0 ), vec3( 1.05, 1.0, 0.93 ), ( s.chance.x - 0.5 ) * 2.0 * whole );
      stone *= 1.0 + rim * ( isTop ? 0.0 : s.outward.y * 0.2 ) * clear;
      vec3 mortar = isBrick ? mix( paint, vec3( 0.72, 0.66, 0.58 ), 0.55 ) * 0.78 : paint * 0.5;
      paint = mix( mix( stone, mortar, isBrick ? 0.16 : 0.07 ), mix( mortar, stone, face ), clear );
      lean = s.outward * rim * 0.85 * clear + ( grain.rg - 0.5 ) * 0.5;
      craftRoughness = 0.88;
    } else if ( kind == ${KINDS.rock} ) {
      // The pattern of a far cliff is the same one, seen through a magnifying glass
      float zoom = axis == 1 ? ${FAR_ROCK.toFixed(1)} : 1.0;
      p /= zoom;
      stepX /= zoom;
      stepY /= zoom;
      pixel /= zoom;
      vec4 warp = CRAFT_NOISE( p, vec2( 0.052 ) );
      vec4 grain = CRAFT_NOISE( p + seed, vec2( 0.34 ) );
      // Layers of stone lie flat and never quite straight
      vec4 layer = CRAFT_NOISE( p + warp.b * 1.7 + 0.31, isTop ? vec2( 0.21 ) : vec2( 0.034, 0.36 ) );
      float tone = 1.0 + ( grain.b - 0.5 ) * 0.5 + ( layer.b - 0.5 ) * 0.62 + ( warp.b - 0.5 ) * 0.3;
      lean = ( grain.rg - 0.5 ) * 0.75 + vec2( 0.0, layer.g - 0.5 ) * 0.8;
      if ( axis != 3 ) {
        Stone s = stoneAt( p + ( warp.rg - 0.5 ) * vec2( 2.0, 1.4 ) + ( grain.b - 0.5 ) * 0.2, cell, 0.75, around, 0.16 );
        float blur = dot( pixel, abs( s.outward ) );
        float clear = 1.0 - smoothstep( 0.1, 0.5, blur );
        // Not every crack is open all the way
        float open = smoothstep( 0.3, 0.55, warp.b * 0.4 + layer.b * 0.3 + s.chance.y * 0.42 );
        float crack = ( 1.0 - smoothstep( 0.012, 0.05 + blur, s.depth ) ) * open;
        float rim = ( 1.0 - smoothstep( 0.02, 0.22, s.depth ) ) * open;
        tone += ( s.chance.z - 0.5 ) * 0.24 * clear + rim * ( isTop ? 0.0 : s.outward.y ) * 0.16 * clear;
        tone *= 1.0 - crack * 0.52 * clear;
        lean += s.outward * rim * 0.6 * clear;
      }
      paint *= tone * mix( vec3( 0.96, 1.0, 1.05 ), vec3( 1.05, 1.0, 0.93 ), smoothstep( 0.35, 0.65, layer.b ) );
      craftRoughness = 0.94;
    } else if ( kind == ${KINDS.wood} || kind == ${KINDS.planks} ) {
      float seam = 0.0;
      float clear = 0.0;
      float board = 0.0;
      if ( kind == ${KINDS.planks} ) {
        float x = p.x / cell.x;
        board = floor( x );
        float f = x - board - 0.5;
        float edge = ( 0.5 - abs( f ) ) * cell.x;
        clear = 1.0 - smoothstep( 0.04, 0.17, pixel.x );
        seam = 1.0 - smoothstep( 0.004, 0.02 + pixel.x, edge );
        lean.x = sign( f ) * ( 1.0 - smoothstep( 0.008, 0.045, edge ) ) * 0.8 * clear;
        board = mod( board, around ) + 1.0;
      }
      vec3 chance = craftDice( vec2( board, seed + 5.0 ) );
      float bend;
      float grain = isEnd ? 0.86 + 0.3 * CRAFT_NOISE( p + seed, vec2( 1.3 ) ).b
        : woodGrain( p, seed + board * 3.7, stepX, stepY, pixel.x, bend );
      paint *= grain * ( 1.0 + ( chance.x - 0.5 ) * ( kind == ${KINDS.planks} ? 0.26 * clear : 0.14 ) );
      paint *= mix( 0.94, 1.0 - seam * 0.6, clear );
      if ( ! isEnd ) lean.x += bend * 0.7;
      craftRoughness = 0.74;
    } else if ( kind == ${KINDS.tiles} ) {
      // A box is one course of the roof, a cone has many
      float row = isRound ? floor( p.y / cell.y ) : seed;
      float up = isRound ? p.y - row * cell.y : p.y;
      float x = p.x / cell.x + 0.5 * mod( row, 2.0 );
      float i = floor( x );
      float f = ( x - i - 0.5 ) * 2.0;
      vec3 chance = craftDice( vec2( mod( i, around ) + 2.0, row + 19.0 ) );
      float clear = 1.0 - smoothstep( 0.06 * ${masonryScale.toFixed(1)}, 0.24 * ${masonryScale.toFixed(1)}, max( pixel.x, isTop ? 0.0 : pixel.y ) );
      float edge = ( 1.0 - abs( f ) ) * 0.5 * cell.x;
      float joint = ( isTop ? 0.55 : 1.0 ) * ( 1.0 - smoothstep( 0.006, 0.022 + pixel.x, edge ) );
      vec4 grain = CRAFT_NOISE( p + chance.xy * 5.0, vec2( 0.8, 0.45 ) );
      float shade = 1.0 + ( chance.z - 0.5 ) * 0.36 * clear + ( grain.b - 0.5 ) * 0.36;
      if ( ! isTop ) {
        // The lower end is round, and under it lies the shadow of the tile
        float brim = up - ( 0.015 + 0.1 * f * f * f * f ) * ${masonryScale.toFixed(1)};
        float under = 1.0 - smoothstep( -pixel.y, 0.012 + pixel.y, brim );
        shade *= 1.0 - under * 0.55 * clear;
        shade *= 1.0 + 0.16 * clear * ( 1.0 - under ) * ( 1.0 - smoothstep( 0.02, 0.09, brim ) );
        if ( isRound ) shade *= 1.0 - 0.34 * clear * smoothstep( 0.68, 1.0, up / cell.y );
        lean.y = -0.5 * clear * ( 1.0 - under ) * ( 1.0 - smoothstep( 0.0, 0.07, brim ) );
      }
      paint *= shade * mix( 0.95, 1.0 - joint * 0.5, clear );
      lean.x = f * abs( f ) * ( isTop ? 0.4 : 0.75 ) * clear;
      lean += ( grain.rg - 0.5 ) * 0.3;
      craftRoughness = 0.62;
    } else {
      vec4 patches = CRAFT_NOISE( p, vec2( 0.05 ) );
      vec4 tufts = CRAFT_NOISE( p, isTop ? vec2( 0.4 ) : vec2( 0.95, 0.12 ) );
      vec4 blades = CRAFT_NOISE( p, isTop ? vec2( 1.3 ) : vec2( 2.6, 0.2 ) );
      paint *= 1.0 + ( patches.b - 0.5 ) * 0.5 + ( tufts.b - 0.5 ) * 0.5 + ( blades.b - 0.5 ) * 0.5;
      paint *= mix( vec3( 0.94, 1.0, 1.0 ), vec3( 1.09, 1.02, 0.86 ), smoothstep( 0.35, 0.65, patches.b ) );
      craftRoughness = 1.0;
    }
    craftLean = u * lean.x + v * lean.y;
  }

  /** The same lean seen by the camera: how the shape stands in space is read from the picture itself. */
  vec3 craftNormal( vec3 normal, vec3 dX, vec3 dY, vec3 eyeX, vec3 eyeY ) {
    float size = max( length( dX ), length( dY ) );
    if ( size < 1e-7 ) return normal;
    dX /= size;
    dY /= size;
    float xx = dot( dX, dX );
    float xy = dot( dX, dY );
    float yy = dot( dY, dY );
    float area = xx * yy - xy * xy;
    if ( area < 1e-5 ) return normal;
    float x = dot( craftLean, dX );
    float y = dot( craftLean, dY );
    return normalize( normal + ( eyeX * ( x * yy - y * xy ) + eyeY * ( y * xx - x * xy ) ) / ( area * size ) );
  }
`;

/**
 * Draws masonry, wood, tiles and rock on shapes that have a `material`; everything else stays as it was.
 * `place` is where the pattern takes its coordinates.
 */
export function addCraft(shader: THREE.WebGLProgramParametersWithUniforms, masonryScale = 1, place: 'craft.yzw' | 'position' = 'craft.yzw') {
  shader.uniforms.uCraftNoise = { value: getNoiseTexture() };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCraft = craft.x;\nvCraftAt = ${place};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${craftGlsl(masonryScale)}`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec3 craftX = dFdx( vCraftAt );
       vec3 craftY = dFdy( vCraftAt );
       vec3 craftEyeX = -dFdx( vViewPosition );
       vec3 craftEyeY = -dFdy( vViewPosition );
       craftCode = vCraft;
       if ( craftCode > 0.5 ) craftSurface( diffuseColor.rgb, craftX, craftY );`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       if ( craftCode > 0.5 ) roughnessFactor = craftRoughness;`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
       if ( craftCode > 0.5 ) normal = craftNormal( normal, craftX, craftY, craftEyeX, craftEyeY );`
    );
}
