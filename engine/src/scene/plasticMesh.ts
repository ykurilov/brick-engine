import * as THREE from 'three';
import { STUD_HEIGHT, STUD_RADIUS } from '../scenery/studs';
import type { Vec3 } from '../scenery/blockBuilder';
import { NO_SWITCH } from '../scenery/lightSwitches';
import type { Relief, SlopeShape } from './land';
import { surfaceOf, type Area } from './platforms';

const BEVEL = 0.12;
const STUD_BEVEL = 0.036;
/** Squares the hills are made of; larger on a huge meadow, so that there are never too many. */
const HILL_CELL = 0.5;
const MOST_HILL_CELLS = 20000;
/** Lower than this a hill is still a flat place with studs. */
const HARDLY_RISES = 0.004;
const SLOPE_STEP = 0.4;
/** The slope goes on under the rounded edge of the higher platform. */
const SLOPE_UNDER_EDGE = 0.2;
/** Neighbouring pieces of the top overlap by this much: edges that only touch let single dots of the sea through. */
const SEAM = 0.03;
/** Grass on a hillside and at its foot is this much darker, the red of it most: from any side the hill stands out against the flat ground. */
const HILLSIDE_SHADE = [0.5, 0.36, 0.3] as const;
const CREST_LIGHT = 0.1;
/** Metres up for a metre ahead, and metres of bend, that get the full shade. */
const SHADED_LEAN = 0.42;
const SHADED_BEND = 0.16;
/** The bend is felt over this distance, so the shade has no edge where the hill begins. */
const BEND_REACH = 1.5;
const AXES = [0, 1, 2] as const;

/** How round the studs are: `segments` 0 leaves the plate smooth. */
export interface StudDetail {
  segments: number;
  bevelled: boolean;
}

/** One flat top instead of a square for every stud. */
export const NO_STUDS: StudDetail | null = null;

/** From close up to far away. */
export const STUD_DETAILS: StudDetail[] = [
  { segments: 18, bevelled: true },
  { segments: 10, bevelled: false },
  { segments: 0, bevelled: false },
];

/** Geometry for the plastic and grass materials: rounded blocks, with moulded studs or smooth, plus any props. */
export class PlasticMesh {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private studCells: number[] = [];
  private glows: number[] = [];
  /** Only of the added shapes, after as many zeros as there were vertices before them. */
  private crafts: number[] = [];
  /** Only when something added can be put out. */
  private lightSwitches: number[] = [];
  private indices: number[] = [];

  constructor(private readonly studs: StudDetail | null = STUD_DETAILS[0]) {}

  /** A block whose walking surface is `center.y + size.y / 2`; studs, if any, rise above it, and so do the hills. */
  platform(center: Vec3, size: Vec3, color: string, bareZones: Area[] = [], relief?: Relief) {
    const base = new THREE.Color(color);
    this.body(center, size, base);
    const surface = center[1] + size[1] / 2;
    const width = size[0] - BEVEL * 2;
    const depth = size[2] - BEVEL * 2;
    if (relief && !this.studs) return this.topWithHills({ x: center[0], z: center[2], halfX: width / 2, halfZ: depth / 2 }, surface, base, relief);
    const columns = this.studs ? Math.max(1, Math.round(width)) : 1;
    const rows = this.studs ? Math.max(1, Math.round(depth)) : 1;
    const cellX = width / columns;
    const cellZ = depth / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = center[0] - width / 2 + (column + 0.5) * cellX;
        const z = center[2] - depth / 2 + (row + 0.5) * cellZ;
        if (relief && risesAround(relief, x, z, cellX / 2, cellZ / 2)) {
          this.hills({ x, z, halfX: cellX / 2, halfZ: cellZ / 2 }, surface, base, relief, 2, 2);
          continue;
        }
        const bare = !this.studs || bareZones.some(
          (zone) =>
            Math.abs(x - zone.x) < zone.halfX + STUD_RADIUS && Math.abs(z - zone.z) < zone.halfZ + STUD_RADIUS
        );
        this.cell(x, surface, z, cellX / 2, cellZ / 2, base, bare);
        if (!bare && this.studs?.segments) this.stud(x, surface, z, base, this.studs);
      }
    }
    return this;
  }

  /** Only the hills of a platform, without the flat ground around them. */
  relief(relief: Relief) {
    const { platform, area } = relief;
    this.hills(area, surfaceOf(platform), new THREE.Color(platform.color), relief, ...cellsOf(area));
    return this;
  }

  /** An even way up with walls down to the platform it lies on. */
  slope({ def, platform, axis, direction, length, area, riseAlong }: SlopeShape) {
    const color = new THREE.Color(def.color ?? platform.color);
    const ground = surfaceOf(platform);
    const start = axis === 'x' ? def.from[0] : def.from[2];
    const halfWidth = axis === 'x' ? area.halfZ : area.halfX;
    /** `aside` is counted from the middle of the slope. */
    const place = (along: number, y: number, aside: number): Vec3 =>
      axis === 'x' ? [start + along * direction, y, area.z + aside] : [area.x + aside, y, start + along * direction];
    const turn = (ahead: number, up: number, aside: number): Vec3 =>
      axis === 'x' ? [ahead * direction, up, aside] : [aside, up, ahead * direction];

    const steps = Math.ceil(length / SLOPE_STEP);
    const alongs = [...Array.from({ length: steps + 1 }, (_, i) => (length * i) / steps), length + SLOPE_UNDER_EDGE];
    const sections = alongs.map((along) => {
      const rise = riseAlong(along);
      const bevel = Math.min(BEVEL, rise * 0.9);
      const lean = (riseAlong(along + 0.05) - riseAlong(along - 0.05)) / 0.1;
      const up = 1 / Math.hypot(1, lean);
      return [-1, 1].map((side) => ({
        top: this.vertex(place(along, ground + rise, side * (halfWidth - bevel)), turn(-lean * up, up, 0), color, 1, [0, 0, 0, 0]),
        wall: this.vertex(place(along, ground + rise - bevel, side * halfWidth), turn(0, 0, side), color, 1, [0, 0, 0, -bevel]),
        foot: this.vertex(place(along, ground - 0.05, side * halfWidth), turn(0, 0, side), color, 0.84, [0, 0, 0, -rise - 0.05]),
      }));
    });
    sections.slice(1).forEach((next, i) => {
      const here = sections[i];
      this.quad(here[0].top, here[1].top, next[1].top, next[0].top);
      for (const side of [0, 1]) {
        this.quad(here[side].top, next[side].top, next[side].wall, here[side].wall);
        this.quad(here[side].wall, next[side].wall, next[side].foot, here[side].foot);
      }
    });
    const end = alongs[alongs.length - 1];
    const rise = riseAlong(end);
    const back = [[0, -1], [0, 1], [-rise - 0.05, 1], [-rise - 0.05, -1]].map(([below, side]) =>
      this.vertex(place(end, ground + rise + below, side * (halfWidth - BEVEL)), turn(1, 0, 0), color, 1, [0, 0, 0, below])
    );
    this.quad(back[0], back[1], back[2], back[3]);
    return this;
  }

  /** Adds a finished vertex-coloured shape without studs; `lightSwitch` puts out its glow. */
  add(geometry: THREE.BufferGeometry, lightSwitch = NO_SWITCH) {
    const offset = this.positions.length / 3;
    const append = (target: number[], name: string) => {
      const array = geometry.getAttribute(name).array;
      for (let i = 0; i < array.length; i += 1) target.push(array[i]);
    };
    if (geometry.hasAttribute('craft')) {
      while (this.crafts.length < offset * 4) this.crafts.push(0);
      append(this.crafts, 'craft');
    }
    append(this.positions, 'position');
    append(this.normals, 'normal');
    append(this.colors, 'color');
    append(this.glows, 'glow');
    const count = geometry.getAttribute('position').count;
    for (let i = 0; i < count; i += 1) this.studCells.push(0, 0, 0, 0);
    if (lightSwitch !== NO_SWITCH) {
      while (this.lightSwitches.length < offset) this.lightSwitches.push(NO_SWITCH);
      for (let i = 0; i < count; i += 1) this.lightSwitches.push(lightSwitch);
    }
    const index = geometry.getIndex()!;
    for (let i = 0; i < index.count; i += 1) this.indices.push(index.getX(i) + offset);
    return this;
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('studCell', new THREE.Float32BufferAttribute(this.studCells, 4));
    geometry.setAttribute('glow', new THREE.Float32BufferAttribute(this.glows, 3));
    if (this.crafts.some((value) => value !== 0)) {
      while (this.crafts.length < (this.positions.length / 3) * 4) this.crafts.push(0);
      geometry.setAttribute('craft', new THREE.Float32BufferAttribute(this.crafts, 4));
    }
    if (this.lightSwitches.length > 0) {
      while (this.lightSwitches.length < this.positions.length / 3) this.lightSwitches.push(NO_SWITCH);
      geometry.setAttribute('lightSwitch', new THREE.Float32BufferAttribute(this.lightSwitches, 1));
    }
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }

  private vertex(p: Vec3, n: Vec3, color: THREE.Color, shade: number, cell: [number, number, number, number]) {
    this.positions.push(...p);
    this.normals.push(...n);
    this.colors.push(color.r * shade, color.g * shade, color.b * shade);
    this.studCells.push(...cell);
    this.glows.push(0, 0, 0);
    return this.positions.length / 3 - 1;
  }

  /** Rounded box without its top: the cells close it. */
  private body(center: Vec3, size: Vec3, color: THREE.Color) {
    const half = size.map((s) => s / 2);
    const ids = AXES.map((axis) =>
      Array.from({ length: 8 }, (_, corner) => {
        const p: Vec3 = [...center];
        const n: Vec3 = [0, 0, 0];
        for (const a of AXES) {
          const sign = corner & (1 << a) ? 1 : -1;
          p[a] += sign * (a === axis ? half[a] : half[a] - BEVEL);
          if (a === axis) n[a] = sign;
        }
        return this.vertex(p, n, color, corner & 2 ? 1 : 0.84, [0, 0, 0, p[1] - center[1] - half[1]]);
      })
    );
    for (const a of AXES) {
      const b = (a + 1) % 3;
      const c = (a + 2) % 3;
      const B = 1 << b;
      const C = 1 << c;
      for (const s of [0, 1 << a]) {
        if (!(a === 1 && s)) this.quad(ids[a][s], ids[a][s | B], ids[a][s | B | C], ids[a][s | C]);
        for (const t of [0, B]) this.quad(ids[a][s | t], ids[a][s | t | C], ids[b][s | t | C], ids[b][s | t]);
      }
    }
    for (let corner = 0; corner < 8; corner += 1) this.triangle(ids[0][corner], ids[1][corner], ids[2][corner]);
  }

  private topWithHills(top: Area, surface: number, color: THREE.Color, relief: Relief) {
    const clip = (middle: number, half: number, from: number, halfTop: number): [number, number] => [
      Math.max(middle - half, from - halfTop),
      Math.min(middle + half, from + halfTop),
    ];
    const [x0, x1] = clip(relief.area.x, relief.area.halfX, top.x, top.halfX);
    const [z0, z1] = clip(relief.area.z, relief.area.halfZ, top.z, top.halfZ);
    const [left, right, back, front] = [top.x - top.halfX, top.x + top.halfX, top.z - top.halfZ, top.z + top.halfZ];
    const flat = (fromX: number, toX: number, fromZ: number, toZ: number) => {
      if (toX - fromX <= SEAM + 1e-6 || toZ - fromZ <= SEAM + 1e-6) return;
      this.cell((fromX + toX) / 2, surface, (fromZ + toZ) / 2, (toX - fromX) / 2, (toZ - fromZ) / 2, color, true);
    };
    flat(left, x0 + SEAM, back, front);
    flat(x1 - SEAM, right, back, front);
    flat(x0, x1, back, z0 + SEAM);
    flat(x0, x1, z1 - SEAM, front);
    const area = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2 };
    this.hills(area, surface, color, relief, ...cellsOf(area));
    return this;
  }

  /** Uneven ground without a seam: neighbouring squares share their corners. */
  private hills({ x, z, halfX, halfZ }: Area, surface: number, color: THREE.Color, { riseAt }: Relief, columns: number, rows: number) {
    const reach = 0.05;
    const corners: number[][] = [];
    for (let row = 0; row <= rows; row += 1) {
      const pz = z + halfZ * ((row / rows) * 2 - 1);
      corners.push(
        Array.from({ length: columns + 1 }, (_, column) => {
          const px = x + halfX * ((column / columns) * 2 - 1);
          const leanX = (riseAt(px + reach, pz) - riseAt(px - reach, pz)) / (reach * 2);
          const leanZ = (riseAt(px, pz + reach) - riseAt(px, pz - reach)) / (reach * 2);
          const up = 1 / Math.hypot(1, leanX, leanZ);
          const shade = shadeOfHill(riseAt, px, pz, Math.hypot(leanX, leanZ));
          return this.vertex([px, surface + riseAt(px, pz), pz], [-leanX * up, up, -leanZ * up], color.clone().multiply(shade), 1, [0, 0, 0, 0]);
        })
      );
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const [a, b, c, d] = [corners[row][column], corners[row + 1][column], corners[row + 1][column + 1], corners[row][column + 1]];
        this.indices.push(a, b, c, a, c, d);
      }
    }
  }

  private cell(x: number, y: number, z: number, hx: number, hz: number, color: THREE.Color, bare: boolean) {
    const corner = (sx: number, sz: number) =>
      this.vertex([x + sx * hx, y, z + sz * hz], [0, 1, 0], color, 1, [sx * hx, sz * hz, bare ? 0 : 1, 0]);
    this.quad(corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1));
  }

  private stud(x: number, y: number, z: number, color: THREE.Color, { segments, bevelled }: StudDetail) {
    const ring = (radius: number, height: number, up: number, shade: number) =>
      Array.from({ length: segments }, (_, i) => {
        const angle = (i / segments) * Math.PI * 2;
        const flat = Math.sqrt(1 - up * up);
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        return this.vertex([x + c * radius, y + height, z + s * radius], [c * flat, up, s * flat], color, shade, [
          0,
          0,
          0,
          height + 0.0001,
        ]);
      });
    const foot = ring(STUD_RADIUS, 0, 0, 0.9);
    const bevel = bevelled ? STUD_BEVEL : 0;
    const wall = ring(STUD_RADIUS, STUD_HEIGHT - bevel, 0, 1);
    const top = ring(STUD_RADIUS - bevel, STUD_HEIGHT, 1, 1.04);
    for (let i = 0; i < segments; i += 1) {
      const j = (i + 1) % segments;
      this.quad(foot[i], wall[i], wall[j], foot[j]);
      if (bevelled) this.quad(wall[i], top[i], top[j], wall[j]);
      if (i > 0 && j > 0) this.triangle(top[0], top[j], top[i]);
    }
  }

  private quad(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  /** Orders the corners so the front side looks where the normals point. */
  private triangle(a: number, b: number, c: number) {
    const at = (list: number[], i: number) => new THREE.Vector3().fromArray(list, i * 3);
    const pa = at(this.positions, a);
    const face = at(this.positions, b).sub(pa).cross(at(this.positions, c).sub(pa));
    const outward = at(this.normals, a).add(at(this.normals, b)).add(at(this.normals, c));
    if (face.dot(outward) >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }
}

/** What the colour of the ground is multiplied by: one on the flat, darker on the sides and in hollows, lighter on the crest. */
function shadeOfHill(riseAt: Relief['riseAt'], x: number, z: number, lean: number) {
  const around = riseAt(x - BEND_REACH, z) + riseAt(x + BEND_REACH, z) + riseAt(x, z - BEND_REACH) + riseAt(x, z + BEND_REACH);
  const bend = (around / 4 - riseAt(x, z)) / SHADED_BEND;
  const dark = Math.min(1, THREE.MathUtils.smoothstep(lean / SHADED_LEAN, 0, 1) + THREE.MathUtils.smoothstep(bend, 0, 1) * 0.5);
  const light = 1 + CREST_LIGHT * THREE.MathUtils.smoothstep(-bend, 0, 1);
  const [r, g, b] = HILLSIDE_SHADE.map((part) => light * (1 - part * dark));
  return new THREE.Color(r, g, b);
}

/** Columns and rows of squares for a part of the ground with hills. */
function cellsOf({ halfX, halfZ }: Area): [columns: number, rows: number] {
  const side = Math.max(HILL_CELL, Math.sqrt((halfX * halfZ * 4) / MOST_HILL_CELLS));
  return [Math.ceil((halfX * 2) / side), Math.ceil((halfZ * 2) / side)];
}

const risesAround = ({ riseAt }: Relief, x: number, z: number, halfX: number, halfZ: number) =>
  [-1, 0, 1].some((sideX) => [-1, 0, 1].some((sideZ) => riseAt(x + sideX * halfX, z + sideZ * halfZ) > HARDLY_RISES));
