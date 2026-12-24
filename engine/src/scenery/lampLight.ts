import * as THREE from 'three';
import type { Vec3 } from './blockBuilder';

/** A light that shines in the dark. */
export interface Lamp {
  position: Vec3;
  color: THREE.Color;
  /** How far it lights, in world units. */
  reach: number;
  /** Surface of the platform under it: what lies lower stays dark. */
  ground: number;
  /** Which switch puts it out; always shines without one. */
  lightSwitch?: number;
}

export const LAMP_CELL = 2;
export const LAMPS_PER_CELL = 8;
const TEXELS_PER_CELL = LAMPS_PER_CELL / 4;
const NO_GROUND = -1000;
/** Where more lamps meet than a cell can hold, they shine less far, but not less than this. */
const SHORTEST_REACH = 2;
/** Lights as close as the two lanterns of one post light the ground as one. */
const TWINS_DISTANCE = 1.6;
/** Reach of a lamp that is off: nothing is as close to it. */
const OFF_REACH = 0.001;

/**
 * Real lights cost every surface as much as there are lights in the whole scene. Here the ground plan is cut into
 * cells, and a cell knows the few lamps that reach it: a pixel costs the same with one lamp and with a hundred.
 */
export const lampsUniform = {
  value: { cells: null as THREE.Texture | null, lamps: null as THREE.Texture | null, area: new THREE.Vector4() },
};

/** Needs `DAYLIGHT_GLSL` before it. */
export const LAMP_LIGHT_GLSL = /* glsl */ `
  struct LampPlan {
    sampler2D cells;
    sampler2D lamps;
    vec4 area;
  };
  uniform LampPlan uLamps;

  vec3 lampLight( vec3 world, vec3 normal ) {
    vec2 cell = floor( ( world.xz - uLamps.area.xy ) / ${LAMP_CELL.toFixed(1)} );
    if ( cell.x < 0.0 || cell.y < 0.0 || cell.x >= uLamps.area.z || cell.y >= uLamps.area.w ) return vec3( 0.0 );
    vec4 numbers;
    vec3 sum = vec3( 0.0 );
    float weights = 0.0;
    for ( int i = 0; i < ${LAMPS_PER_CELL}; i ++ ) {
      int part = i % 4;
      if ( part == 0 ) numbers = texelFetch( uLamps.cells, ivec2( int( cell.x ) * ${TEXELS_PER_CELL} + i / 4, int( cell.y ) ), 0 );
      int number = int( numbers[ part ] + 0.5 );
      if ( number == 0 ) break;
      vec4 place = texelFetch( uLamps.lamps, ivec2( number - 1, 0 ), 0 );
      vec4 color = texelFetch( uLamps.lamps, ivec2( number - 1, 1 ), 0 );
      vec3 way = place.xyz - world;
      float far = length( way ) / place.w;
      float fade = max( 1.0 - far * far, 0.0 );
      // Softer than a real lamp: the side turned away is not black
      float facing = max( dot( normal, way / max( length( way ), 0.001 ) ) * 0.8 + 0.2, 0.0 );
      float bright = pow( fade, uDaylight.lampFalloff ) * facing * smoothstep( color.a - 1.2, color.a - 0.2, world.y );
      float weight = pow( bright, uDaylight.lampCrowding );
      sum += color.rgb * weight;
      weights += weight;
    }
    if ( weights <= 0.0 ) return vec3( 0.0 );
    return sum / weights * pow( weights, 1.0 / uDaylight.lampCrowding ) * uDaylight.lampStrength;
  }
`;

const dataTexture = (data: Float32Array<ArrayBuffer>, width: number, height: number) => {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
};

/** For every cell, row by row, the lamps that reach it, the closest first. */
function lampsOfCells(lamps: Lamp[], x: number, z: number, columns: number, rows: number) {
  const outside = (from: number, value: number) => Math.max(from - value, 0, value - from - LAMP_CELL);
  return Array.from({ length: columns * rows }, (_, cell) => {
    const left = x + (cell % columns) * LAMP_CELL;
    const near = z + Math.floor(cell / columns) * LAMP_CELL;
    return lamps
      .map(({ position, reach }, index) => ({
        index,
        share: Math.hypot(outside(left, position[0]), outside(near, position[2])) / reach,
      }))
      .filter(({ share }) => share < 1)
      .sort((a, b) => a.share - b.share)
      .map(({ index }) => index);
  });
}

/** `area`: the corner of the plan with the smallest x and z, then the number of cells along both. */
export function layOutLamps(given: Lamp[]) {
  const lamps = given.map((lamp) => ({ ...lamp }));
  const edge = (axis: 0 | 2, side: 1 | -1) =>
    lamps.length > 0 ? side * Math.max(...lamps.map(({ position, reach }) => side * position[axis] + reach)) : 0;
  const [x, z] = [edge(0, -1), edge(2, -1)];
  const columns = Math.max(Math.ceil((edge(0, 1) - x) / LAMP_CELL), 1);
  const rows = Math.max(Math.ceil((edge(2, 1) - z) / LAMP_CELL), 1);
  // A lamp left out of a full cell would draw the edge of that cell on the ground
  let cells = lampsOfCells(lamps, x, z, columns, rows);
  for (;;) {
    const crowd = new Set(cells.filter((cell) => cell.length > LAMPS_PER_CELL).flat());
    const tooFar = [...crowd].filter((index) => lamps[index].reach > SHORTEST_REACH);
    if (tooFar.length === 0) break;
    for (const index of tooFar) lamps[index].reach = Math.max(lamps[index].reach * 0.85, SHORTEST_REACH);
    cells = lampsOfCells(lamps, x, z, columns, rows);
  }
  const numbers = new Float32Array(cells.length * LAMPS_PER_CELL);
  cells.forEach((cell, i) => numbers.set(cell.slice(0, LAMPS_PER_CELL).map((index) => index + 1), i * LAMPS_PER_CELL));
  const count = Math.max(lamps.length, 1);
  const table = new Float32Array(count * 2 * 4);
  lamps.forEach(({ position, reach, color, ground }, i) => {
    table.set([...position, reach], i * 4);
    table.set([color.r, color.g, color.b, Number.isFinite(ground) ? ground : NO_GROUND], (count + i) * 4);
  });
  return {
    cells: dataTexture(numbers, columns * TEXELS_PER_CELL, rows),
    lamps: dataTexture(table, count, 2),
    area: new THREE.Vector4(x, z, columns, rows),
  };
}

function joinTwins(lamps: Lamp[]): Lamp[] {
  const joined: Lamp[] = [];
  for (const lamp of lamps) {
    const twin = joined.find(({ position, lightSwitch }) => lightSwitch === lamp.lightSwitch && Math.hypot(...position.map((v, i) => v - lamp.position[i])) < TWINS_DISTANCE);
    if (!twin) joined.push({ ...lamp });
    else {
      twin.position = twin.position.map((v, i) => (v + lamp.position[i]) / 2) as Vec3;
      twin.reach = Math.max(twin.reach, lamp.reach);
    }
  }
  return joined;
}

let shining: { lightSwitch?: number; reach: number }[] = [];
const tableOf = (texture: THREE.Texture) => (texture as THREE.DataTexture).image.data as Float32Array;

/** Must come before the scene is drawn. */
export function lightLamps(lamps: Lamp[]) {
  lampsUniform.value.cells?.dispose();
  lampsUniform.value.lamps?.dispose();
  const joined = joinTwins(lamps);
  const layout = layOutLamps(joined);
  Object.assign(lampsUniform.value, layout);
  shining = joined.map(({ lightSwitch }, i) => ({ lightSwitch, reach: tableOf(layout.lamps)[i * 4 + 3] }));
}

/** Lamps with these switches stop shining, all others shine. */
export function turnOffLamps(switches: ReadonlySet<number>) {
  const { lamps } = lampsUniform.value;
  if (!lamps) return;
  shining.forEach(({ lightSwitch, reach }, i) => {
    tableOf(lamps)[i * 4 + 3] = lightSwitch !== undefined && switches.has(lightSwitch) ? OFF_REACH : reach;
  });
  lamps.needsUpdate = true;
}
