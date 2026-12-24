import * as THREE from 'three';
import type { BlockBuilder, Vec3 } from './blockBuilder';
import type { SeededRandom } from './seededRandom';

/** A rock face of stacked layers: every layer is a ring of blocks that stand out of the wall by turns. */
export interface Crag {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  bottom: number;
  top: number;
  /** Below this height lies `rock`, above it `earth`. */
  rockTop: number;
  rock: readonly string[];
  earth: readonly string[];
  /** How far the furthest block may stand out of halfX and halfZ; negative keeps it inside. */
  reach?: number;
  /** 1 near the course; far cliffs are cut into larger blocks. */
  grain?: number;
}

type Point = [x: number, z: number];

const LAYER = 2.1;
const BLOCK = 2.9;
const DEEPEST = 0.6;
const EDGE = 0.2;

export function crag(b: BlockBuilder, shape: Crag, random: SeededRandom) {
  const { x, z, bottom, top, rockTop, reach = 0.35, grain = 1 } = shape;
  const edge = EDGE * grain;
  const isChipped = edge > b.finestBevel;
  for (const [low, high, paints] of [[bottom, rockTop, shape.rock], [rockTop, top, shape.earth]] as const) {
    if (high - low < 0.01) continue;
    const count = Math.max(1, Math.round((high - low) / (LAYER * grain)));
    let floor = low;
    for (let i = 0; i < count; i += 1) {
      const ceiling = i === count - 1 ? high : low + ((i + 1 + random.range(-0.22, 0.22)) / count) * (high - low);
      // Some layers sink back and leave a ledge above the next one
      const out = reach - random.range(0, 0.3) * grain;
      const outline = brokenOutline(shape.halfX + out, shape.halfZ + out, grain, random);
      const height = ceiling - floor;
      b.mesh(slab(outline, height, isChipped ? edge : 0), [x, (floor + ceiling) / 2, z], [1, 1, 1], {
        color: random.pick(paints),
        material: 'rock',
        shade: [0.8, 1.04],
      });
      floor = ceiling;
    }
  }
}

/** Grass hanging over the edge in uneven tongues; `y` is where it leaves the edge. */
export function grassFringe(b: BlockBuilder, center: Vec3, halfX: number, halfZ: number, color: string, grain: number, random: SeededRandom) {
  const longest = 1.25 * grain;
  const step = 0.42 * grain;
  const corners = cutRectangle(halfX, halfZ, 0.36);
  const facets = new Facets();
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length];
    const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
    let before = longest * 0.3;
    for (let n = 0; n < count; n += 1) {
      const [left, right] = [n / count, (n + 1) / count].map((part): Point => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]);
      const isTongue = n % 2 === 0 && n < count - 1;
      const after = longest * (isTongue ? random.range(0.5, 1) : random.range(0.26, 0.42));
      facets.quad([left[0], -before, left[1]], [right[0], -after, right[1]], [right[0], 0, right[1]], [left[0], 0, left[1]]);
      before = after;
    }
  });
  b.mesh(facets.build().translate(0, longest / 2, 0), [center[0], center[1] - longest / 2, center[2]], [1, 1, 1], {
    color,
    material: 'turf',
    shade: [0.86, 0.94],
  });
}

/** A single stone with uneven faces. */
export function stone(b: BlockBuilder, center: Vec3, size: Vec3, color: string, random: SeededRandom) {
  const corners = new THREE.IcosahedronGeometry(0.58, 0);
  const position = corners.getAttribute('position');
  const moved = new Map<string, Vec3>();
  for (let i = 0; i < position.count; i += 1) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((n) => n.toFixed(2)).join();
    const place = moved.get(key) ?? ([position.getX(i), position.getY(i), position.getZ(i)].map((n) => n * random.range(0.8, 1.12)) as Vec3);
    moved.set(key, place);
    position.setXYZ(i, ...place);
  }
  corners.computeVertexNormals();
  b.mesh(corners, center, size, { color, material: 'rock', yaw: random.range(0, Math.PI), shade: [0.76, 1.1] });
}

function cutRectangle(halfX: number, halfZ: number, cut: number): Point[] {
  const [x, z] = [halfX - cut, halfZ - cut];
  // The order makes the walls look outwards
  return [[halfX, z], [halfX, -z], [x, -halfZ], [-x, -halfZ], [-halfX, -z], [-halfX, z], [-x, halfZ], [x, halfZ]];
}

function brokenOutline(halfX: number, halfZ: number, grain: number, random: SeededRandom): Point[] {
  const cut = Math.min(halfX, halfZ) * random.range(0.1, 0.2) + 0.25;
  const corners = cutRectangle(halfX, halfZ, cut);
  const points: Point[] = [];
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const along: Point = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const isCorner = i % 2 === 1;
    const count = isCorner ? 1 : Math.max(1, Math.round(long / (BLOCK * grain)));
    let place = 0;
    let before = 0;
    for (let n = 0; n < count; n += 1) {
      const next = n === count - 1 ? long : ((n + 1 + random.range(-0.3, 0.3)) / count) * long;
      // A block is a little askew, so the light never falls on two of them the same way
      const deepest = isCorner ? 0 : Math.min(DEEPEST * grain, Math.min(halfX, halfZ) * 0.2);
      const start = random.chance(0.5) ? before : random.range(0, deepest);
      const end = Math.min(deepest, Math.max(0, start + random.range(-0.3, 0.3) * grain));
      before = end;
      for (const [at, depth] of [[place, start], [next, end]]) {
        points.push([from[0] + along[0] * at - outward(along)[0] * depth, from[1] + along[1] * at - outward(along)[1] * depth]);
      }
      place = next;
    }
  });
  return points;
}

const outward = ([x, z]: Point): Point => [-z, x];

function slab(outline: Point[], height: number, edge: number): THREE.BufferGeometry {
  const facets = new Facets();
  const [low, high] = [-height / 2, height / 2];
  const reach = Math.min(...outline.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))));
  const inner = outline.map(([x, z]): Point => [x * (1 - edge / reach), z * (1 - edge / reach)]);
  outline.forEach((from, i) => {
    const next = (i + 1) % outline.length;
    const to = outline[next];
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.01) return;
    facets.quad([from[0], low, from[1]], [to[0], low, to[1]], [to[0], high - edge, to[1]], [from[0], high - edge, from[1]]);
    if (edge > 0) {
      facets.quad([from[0], high - edge, from[1]], [to[0], high - edge, to[1]], [inner[next][0], high, inner[next][1]], [inner[i][0], high, inner[i][1]]);
    }
    facets.triangle([inner[i][0], high, inner[i][1]], [inner[next][0], high, inner[next][1]], [0, high, 0]);
  });
  return facets.build();
}

/** Flat faces: no two of them share a normal. */
class Facets {
  private readonly positions: number[] = [];

  triangle(...corners: [Vec3, Vec3, Vec3]) {
    for (const corner of corners) this.positions.push(...corner);
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}
