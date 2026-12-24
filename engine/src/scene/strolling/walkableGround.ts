import type * as THREE from 'three';
import { soleRise } from '../../scenery/studs';
import { drawProps } from '../drawnThings';
import { getLand } from '../land';
import { platformUnder, surfaceOf } from '../platforms';
import type { MovingPlatform, Platform, SceneCharacter, SceneDescription } from '../sceneDescription';
import { SAW_RADIUS, SPRING_RIM_RADIUS, getSceneModel } from '../sceneModel';

export const STROLL_RADIUS_LIMITS = [2, 12] as const;

/** Side of a square of the plan, metres. */
export const CELL = 0.25;
/** Hands of a walking character reach this far from its middle. */
const ELBOW_ROOM = 0.7;
/** Around a stop the hero can still get by. */
const ROOM_AT_STOP = 1.1;
const MOST_ROOM = 1.25;
/** Closer to a thing than this the character stands in it. */
const LEAST_ROOM_AT_HOME = 0.2;
const BODY_RADIUS = 0.45;
/** Things that rise less above the soles are stepped over. */
const FLAT = 0.08;
const HEADROOM = 2.25;
const SAME_SURFACE = 0.02;
const FLOWERS_RADIUS = 0.6;
/** Where the hero appears nobody stands. */
const SPAWN_RADIUS = 0.35;
const FURTHEST_WAY_OUT = 3;
const LEAST_AREA = 4;
const LEAST_WAY = 2;
/** Shorter walks look like stamping about, unless the place is small. */
const SHORT_WALK = 2;
/** Characters walk at one height: where a hill rises more than this, their feet would sink into it. */
const LEVEL_GROUND = 0.03;

type Point = readonly [x: number, z: number];

/** Plan of the ground around one character: where it may walk and where it may stop. Made once and never changes. */
export class WalkableGround {
  /** Squares along a side of the plan; the character's own place is in the middle one. */
  readonly side: number;
  /** 1 where the character fits and can come to from its place. */
  readonly reachable: Uint8Array;
  /** Squares to stop at. */
  readonly stops: number[];
  /** Metres to the nearest next stop worth going to. There is one from everywhere. */
  readonly shortestWalk: number;
  /** The square where the walk begins; -1 when there is no way out from the character's place. */
  readonly entrance: number;
  private readonly middle: number;
  private readonly homeX: number;
  private readonly homeZ: number;
  /** Metres to the nearest thing or edge. */
  private readonly room: Float32Array;

  constructor(scene: SceneDescription, def: SceneCharacter, radius: number) {
    [this.homeX, , this.homeZ] = def.position;
    this.middle = Math.ceil((radius + MOST_ROOM) / CELL);
    this.side = this.middle * 2 + 1;
    this.room = this.measureRoom(this.findTaken(scene, def));
    const fits = this.room.map((room, cell) => (room >= ELBOW_ROOM && this.fromHome(cell) <= radius ? 1 : 0));
    this.entrance = this.findEntrance(fits);
    this.reachable = this.spreadFrom(this.entrance, fits);
    const all = [...this.reachable.keys()].filter((cell) => this.reachable[cell]);
    const wide = all.filter((cell) => this.room[cell] >= ROOM_AT_STOP);
    this.stops = this.spanOf(wide) >= SHORT_WALK * 2 ? wide : all;
    this.shortestWalk = Math.min(SHORT_WALK, this.spanOf(this.stops) / 2);
  }

  /** -1 outside of the plan. */
  cellAt(x: number, z: number): number {
    const column = Math.round((x - this.homeX) / CELL) + this.middle;
    const row = Math.round((z - this.homeZ) / CELL) + this.middle;
    return column < 0 || row < 0 || column >= this.side || row >= this.side ? -1 : row * this.side + column;
  }

  xOf(cell: number) {
    return this.homeX + ((cell % this.side) - this.middle) * CELL;
  }

  zOf(cell: number) {
    return this.homeZ + (Math.floor(cell / this.side) - this.middle) * CELL;
  }

  /** Whether there is enough ground to walk about and not to stamp on one spot. */
  get isSpacious() {
    const area = this.reachable.reduce((sum, isReachable) => sum + isReachable, 0) * CELL ** 2;
    return area >= LEAST_AREA && this.spanOf(this.stops) >= LEAST_WAY;
  }

  /** Runs over the squares whose middles are within `radius` of a point. */
  forEachWithin(x: number, z: number, radius: number, visit: (cell: number) => void) {
    this.forEachInBox(x - radius, x + radius, z - radius, z + radius, (cell, cx, cz) => {
      if ((cx - x) ** 2 + (cz - z) ** 2 <= radius ** 2) visit(cell);
    });
  }

  private forEachInBox(x0: number, x1: number, z0: number, z1: number, visit: (cell: number, x: number, z: number) => void) {
    const { side, middle, homeX, homeZ } = this;
    const first = (from: number, home: number) => Math.max(0, Math.ceil((from - home) / CELL) + middle);
    const last = (to: number, home: number) => Math.min(side - 1, Math.floor((to - home) / CELL) + middle);
    const [left, right] = [first(x0, homeX), last(x1, homeX)];
    for (let row = first(z0, homeZ); row <= last(z1, homeZ); row += 1) {
      const z = homeZ + (row - middle) * CELL;
      for (let column = left; column <= right; column += 1) visit(row * side + column, homeX + (column - middle) * CELL, z);
    }
  }

  private between(a: number, b: number) {
    return Math.hypot(this.xOf(a) - this.xOf(b), this.zOf(a) - this.zOf(b));
  }

  /** Metres from the entrance to the furthest of the squares. */
  private spanOf(cells: number[]) {
    return cells.reduce((span, cell) => Math.max(span, this.between(cell, this.entrance)), 0);
  }

  private fromHome(cell: number) {
    return Math.hypot(this.xOf(cell) - this.homeX, this.zOf(cell) - this.homeZ);
  }

  /** Squares with something in them or without ground. */
  private findTaken(scene: SceneDescription, def: SceneCharacter): Uint8Array {
    const taken = new Uint8Array(this.side ** 2).fill(1);
    const base = platformUnder(scene, def.position);
    if (!base) return taken;
    const ground = surfaceOf(base);
    const flat = soleRise(scene) + FLAT;
    const take = (cell: number) => {
      taken[cell] = 1;
    };
    const isInTheWay = (bottom: number, top: number, from = flat) => top > ground + from && bottom < ground + HEADROOM;
    const takeBox = (x: number, z: number, halfX: number, halfZ: number) =>
      this.forEachInBox(x - halfX - CELL / 2, x + halfX + CELL / 2, z - halfZ - CELL / 2, z + halfZ + CELL / 2, take);
    const takeDisc = (x: number, z: number, radius: number) => this.forEachWithin(x, z, radius + CELL / 2, take);
    const isNear = (y: number) => Math.abs(y - ground) < HEADROOM;

    for (const platform of scene.platforms) {
      if (Math.abs(surfaceOf(platform) - ground) > SAME_SURFACE) continue;
      const [x, , z] = platform.position;
      const [width, , depth] = platform.size;
      this.forEachInBox(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2, (cell) => {
        taken[cell] = 0;
      });
    }
    const takePlatform = (platform: Platform, travel: Partial<Record<MovingPlatform['axis'], number>> = {}) => {
      const [x, y, z] = platform.position;
      const [halfX, halfY, halfZ] = platform.size.map((size, axis) => size / 2 + (travel[(['x', 'y', 'z'] as const)[axis]] ?? 0));
      if (isInTheWay(y - halfY, y + halfY, SAME_SURFACE)) takeBox(x, z, halfX, halfZ);
    };
    scene.platforms.forEach((platform) => takePlatform(platform));
    scene.vanishingPlatforms?.forEach((platform) => takePlatform(platform));
    scene.movingPlatforms?.forEach((platform) => takePlatform(platform, { [platform.axis]: Math.abs(platform.amplitude) }));

    const land = getLand(scene);
    if (!land.isFlat) {
      for (let cell = 0; cell < taken.length; cell += 1) {
        if (!taken[cell] && land.groundAt([this.xOf(cell), ground, this.zOf(cell)])! > ground + LEVEL_GROUND) take(cell);
      }
    }

    const { solids, crowns } = getSceneModel(scene);
    for (const { position: [x, y, z], halfSize: [halfX, halfY, halfZ] } of [...solids, ...crowns]) {
      if (isInTheWay(y - halfY, y + halfY)) takeBox(x, z, halfX, halfZ);
    }
    for (const prop of drawProps(scene)) {
      if (prop) this.takeDrawn(taken, prop.geometry, ground + flat, ground + HEADROOM);
    }
    for (const { position: [x, y, z], flowers = [] } of scene.gardens ?? []) {
      if (isNear(y)) flowers.forEach(([dx, dz]) => takeDisc(x + dx, z + dz, FLOWERS_RADIUS));
    }

    for (const { position: [x, y, z] } of scene.springs ?? []) if (isNear(y)) takeDisc(x, z, SPRING_RIM_RADIUS);
    for (const { position: [x, y, z], size } of scene.lava ?? []) if (isNear(y)) takeBox(x, z, size[0] / 2, size[2] / 2);
    for (const { position: [x, y, z], amplitude } of scene.saws ?? []) {
      if (isNear(y)) takeBox(x, z, Math.abs(amplitude) + SAW_RADIUS, 0.35);
    }
    for (const { position: [x, y, z], length } of scene.spinners ?? []) if (isNear(y)) takeDisc(x, z, length / 2 + 0.3);
    for (const other of scene.characters ?? []) {
      const [x, y, z] = other.position;
      if (!other.stroll && other !== def && isNear(y)) takeDisc(x, z, BODY_RADIUS);
    }
    const [x, y, z] = scene.spawn.position;
    if (isNear(y)) takeDisc(x, z, SPAWN_RADIUS);
    return taken;
  }

  /** Takes the squares over which a drawn thing has something between two heights. */
  private takeDrawn(taken: Uint8Array, geometry: THREE.BufferGeometry, low: number, high: number) {
    /** Reaches into the squares it only touches, so that nothing thin slips between their middles. */
    const touch = CELL * 0.71;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const reach = this.middle * CELL + touch;
    const isFar = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
      y1 <= low || y0 >= high ||
      x1 < this.homeX - reach || x0 > this.homeX + reach || z1 < this.homeZ - reach || z0 > this.homeZ + reach;
    if (isFar(min.x, max.x, min.y, max.y, min.z, max.z)) return;

    const places = geometry.getAttribute('position').array;
    const index = geometry.getIndex()!.array;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const x0 = Math.min(places[a], places[b], places[c]);
      const x1 = Math.max(places[a], places[b], places[c]);
      const y0 = Math.min(places[a + 1], places[b + 1], places[c + 1]);
      const y1 = Math.max(places[a + 1], places[b + 1], places[c + 1]);
      const z0 = Math.min(places[a + 2], places[b + 2], places[c + 2]);
      const z1 = Math.max(places[a + 2], places[b + 2], places[c + 2]);
      if (isFar(x0, x1, y0, y1, z0, z1)) continue;
      // Things are made of thousands of small pieces, and most of them add nothing
      let addsNothing = true;
      this.forEachInBox(x0 - touch, x1 + touch, z0 - touch, z1 + touch, (cell) => {
        if (!taken[cell]) addsNothing = false;
      });
      if (addsNothing) continue;
      const corners = [a, b, c].map((at): Corner => [places[at], places[at + 1], places[at + 2]]);
      const shape = keepBetween(corners, low, high).map(([x, , z]): Point => [x, z]);
      if (shape.length === 0) continue;
      this.forEachInBox(x0 - touch, x1 + touch, z0 - touch, z1 + touch, (cell, x, z) => {
        if (distanceTo(shape, x, z) < touch) taken[cell] = 1;
      });
    }
  }

  private measureRoom(taken: Uint8Array): Float32Array {
    const { side } = this;
    const room = new Float32Array(side ** 2).fill(MOST_ROOM);
    taken.forEach((isTaken, cell) => {
      if (!isTaken) return;
      room[cell] = 0;
      const column = cell % side;
      const isInside =
        (column === 0 || taken[cell - 1]) && (column === side - 1 || taken[cell + 1]) &&
        (cell < side || taken[cell - side]) && (cell >= side * (side - 1) || taken[cell + side]);
      if (isInside) return;
      const [x, z] = [this.xOf(cell), this.zOf(cell)];
      this.forEachWithin(x, z, MOST_ROOM, (other) => {
        const distance = Math.hypot(this.xOf(other) - x, this.zOf(other) - z) - CELL / 2;
        if (distance < room[other]) room[other] = Math.max(0, distance);
      });
    });
    return room;
  }

  /** The author may put a character close to a bench or a wall. Then it first steps out to where there is room. */
  private findEntrance(fits: Float32Array): number {
    const home = this.middle * this.side + this.middle;
    if (fits[home]) return home;
    if (this.room[home] < LEAST_ROOM_AT_HOME) return -1;
    const near: number[] = [];
    this.forEachWithin(this.homeX, this.homeZ, FURTHEST_WAY_OUT, (cell) => {
      if (fits[cell]) near.push(cell);
    });
    near.sort((a, b) => this.fromHome(a) - this.fromHome(b));
    return near.find((cell) => this.canStepOut(home, cell)) ?? -1;
  }

  /** Straight ahead and never closer to anything than at the start. */
  private canStepOut(from: number, to: number) {
    const steps = Math.ceil(this.between(from, to) / (CELL / 2));
    const [x, z] = [this.xOf(from), this.zOf(from)];
    for (let i = 1; i <= steps; i += 1) {
      const share = i / steps;
      const cell = this.cellAt(x + (this.xOf(to) - x) * share, z + (this.zOf(to) - z) * share);
      if (this.room[cell] < Math.min(this.room[from], BODY_RADIUS)) return false;
    }
    return true;
  }

  private spreadFrom(start: number, fits: Float32Array): Uint8Array {
    const reached = new Uint8Array(fits.length);
    if (start < 0) return reached;
    reached[start] = 1;
    const queue = [start];
    for (let i = 0; i < queue.length; i += 1) {
      // The outermost squares never fit, so the neighbours are always inside of the plan
      for (const next of [queue[i] - 1, queue[i] + 1, queue[i] - this.side, queue[i] + this.side]) {
        if (!fits[next] || reached[next]) continue;
        reached[next] = 1;
        queue.push(next);
      }
    }
    return reached;
  }
}

type Corner = [x: number, y: number, z: number];

/** The part of a flat shape between two heights. */
function keepBetween(corners: Corner[], low: number, high: number): Corner[] {
  let kept = corners;
  for (const [height, side] of [[low, 1], [high, -1]]) {
    kept = kept.flatMap((corner, i) => {
      const next = kept[(i + 1) % kept.length];
      const here = (corner[1] - height) * side;
      const there = (next[1] - height) * side;
      const part: Corner[] = here >= 0 ? [corner] : [];
      if (here * there < 0) {
        const share = here / (here - there);
        part.push([corner[0] + (next[0] - corner[0]) * share, height, corner[2] + (next[2] - corner[2]) * share]);
      }
      return part;
    });
  }
  return kept;
}

/** From a point to a convex shape on the plan, 0 inside. The shape may be as thin as a line. */
function distanceTo(shape: Point[], x: number, z: number): number {
  let nearest = Infinity;
  let left = 0;
  let right = 0;
  shape.forEach(([ax, az], i) => {
    const [bx, bz] = shape[(i + 1) % shape.length];
    const [dx, dz] = [bx - ax, bz - az];
    const length = dx * dx + dz * dz;
    const share = length > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(ax + dx * share - x, az + dz * share - z));
    const side = dx * (z - az) - dz * (x - ax);
    if (side > 1e-9) left += 1;
    if (side < -1e-9) right += 1;
  });
  return left + right > 0 && (left === 0 || right === 0) && left + right === shape.length ? 0 : nearest;
}

const grounds = new WeakMap<SceneCharacter, { scene: SceneDescription; ground: WalkableGround }>();

/** `def` has a `stroll`. */
export function groundOf(scene: SceneDescription, def: SceneCharacter): WalkableGround {
  const known = grounds.get(def);
  if (known?.scene === scene) return known.ground;
  const ground = new WalkableGround(scene, def, def.stroll!.radius);
  grounds.set(def, { scene, ground });
  return ground;
}

/** Whether the character has enough free ground around to stroll. */
export const hasRoomToStroll = (scene: SceneDescription, def: SceneCharacter) => groundOf(scene, def).isSpacious;
