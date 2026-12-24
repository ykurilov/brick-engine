import * as THREE from 'three';
import type { Vec3 } from './blockBuilder';
import type { PlantBuilder } from './plantBuilder';
import { createSeededRandom, type SeededRandom } from './seededRandom';

const TRUNK = '#8a5530';
const LEAVES = ['#58ad2e', '#6dbb35', '#439a36'] as const;
const PINE = ['#2b8a4b', '#37984a'] as const;
const PETALS = ['#ff5468', '#ffcb2b', '#ffffff', '#ff8fd0', '#8b72ff'] as const;
const BLADES = '#6cba35';
const STEM = '#4aa030';
const FLOWER_MIDDLE = '#ffb01f';
const SHADED_GROUND = '#549428';

/** Up to here, in units per unit of size, a plant has all its leaves; farther ones have fewer and larger leaves. */
const FULL_DETAIL_DISTANCE = 11;
const FEWEST_LEAVES = 0.2;

const UP = new THREE.Vector3(0, 1, 0);

/** A round bunch of leaves of a crown. */
interface Ball {
  center: THREE.Vector3;
  radius: number;
}

interface Foliage {
  balls: Ball[];
  color: THREE.Color;
  /** Half of the side of one leafy card. */
  leaf: number;
  /** How far the wind moves the top. */
  sway: number;
}

/** `random` is shared with everything else on the island, so it is asked the same questions whatever a plant looks like. */
export function tree(b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom, paintedShade = true) {
  if (random.chance(0.28)) {
    pine(b, base, scale, random, paintedShade);
    return;
  }
  const color = random.pick(LEAVES);
  const yaw = random.range(-0.25, 0.25) * 4;
  const side = random.pick([-1, 1]);
  const front = random.pick([-1, 1]);
  const own = ownRandom(base);
  const at = placer(base, scale, yaw);
  if (paintedShade) contactShade(b, base, 1.5 * scale, own);
  const detail = detailOf(b, scale);
  const lean = own.range(-0.12, 0.12);

  trunk(b, at, scale, detail, [
    [0, -0.3, 0.42, 0.9],
    [0, 0.06, 0.36, 0.62],
    [0, 0.45, 0.28, 0.22],
    [lean * 0.4, 1.2, 0.235, 0.05],
    [lean, 2.1, 0.215, 0],
    [lean, 3, 0.12, 0],
  ]);
  const balls: [number, number, number, number][] = [
    [lean, 3.72 + own.range(-0.05, 0.08), 0, own.range(1.04, 1.12)],
    [side * 0.98, 2.98, 0.24, own.range(0.78, 0.86)],
    [-side * 0.98, own.range(2.75, 2.9), -0.16, own.range(0.74, 0.84)],
    [0.16, 2.72, front * 0.86, own.range(0.74, 0.82)],
    [-0.12, 3.04, -front * 0.84, own.range(0.7, 0.8)],
  ];
  if (detail > 0.3) {
    for (const [x, y, z, r] of balls.slice(1, 3)) {
      const middle = new THREE.Vector3(lean * 0.6, 1.5, 0);
      b.limb(
        [
          { at: at(...middle.toArray()), radius: 0.15 * scale, shade: 0.8 },
          { at: at(x * 0.75, y - r * 0.55, z * 0.75), radius: 0.09 * scale, shade: 0.55 },
        ],
        5, new THREE.Color(TRUNK), 'bark'
      );
    }
  }
  foliage(b, own, detail, {
    balls: balls.map(([x, y, z, r]) => ({ center: new THREE.Vector3(...at(x, y, z)), radius: r * scale })),
    color: varied(color, own),
    leaf: 0.41 * scale,
    sway: 0.09 * scale,
  });
}

function pine(b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom, paintedShade: boolean) {
  const color = varied(random.pick(PINE), ownRandom(base));
  const own = ownRandom(base);
  const at = placer(base, scale, own.range(0, 6));
  if (paintedShade) contactShade(b, base, 1.3 * scale, own);
  const detail = detailOf(b, scale);
  trunk(b, at, scale, detail, [
    [0, -0.3, 0.32, 0.8],
    [0, 0.06, 0.27, 0.5],
    [0, 0.45, 0.21, 0.1],
    [0, 1.2, 0.19, 0],
  ]);
  const tiers = [
    { foot: 0.86, top: 2.35, radius: 1.3 },
    { foot: 1.74, top: 3.1, radius: 1.06 },
    { foot: 2.58, top: 3.85, radius: 0.8 },
    { foot: 3.36, top: 4.62, radius: 0.54 },
  ];
  tiers.forEach(({ foot, top, radius }, i) => {
    const sway = 0.03 * i * scale;
    const light = 0.78 + i * 0.09;
    cone(b, at, scale, { foot: foot + 0.14, top: top - 0.12, radius: radius * 0.8 }, color, light * 0.5, sway);
    const rows = i === 3 ? [1] : [1, 0.62];
    rows.forEach((row, r) => {
      const count = Math.max(5, Math.round((6 + radius * 6) * row * Math.max(0.55, Math.sqrt(detail))));
      const start = own.range(0, 6);
      for (let k = 0; k < count; k += 1) {
        const angle = start + ((k + own.range(-0.15, 0.15)) / count) * Math.PI * 2;
        const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const tip = out.clone().multiplyScalar(radius * row * own.range(0.94, 1.05)).setY(foot + (r ? 0.5 : 0) + own.range(-0.05, 0.05));
        const root = out.clone().multiplyScalar(radius * row * 0.18).setY(foot + (top - foot) * (r ? 0.86 : 0.62));
        const up = tip.clone().sub(root).multiplyScalar(0.5);
        const wide = Math.min(0.46, (radius * row * Math.PI * 1.25) / count + 0.06);
        const tone = light * own.range(0.93, 1.07) + r * 0.08;
        b.card('needles', {
          center: new THREE.Vector3(...at(...root.clone().add(tip).multiplyScalar(0.5).toArray())),
          right: turnedLike(at, new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle))).multiplyScalar(wide),
          up: turnedLike(at, up),
          normal: turnedLike(at, out.clone().multiplyScalar(0.8).add(UP)).normalize(),
          color, shade: [tone * 0.72, tone * 1.16], sway: [sway, 0.012 * scale],
        });
      }
    });
  });
  for (let k = 0; k < 3; k += 1) {
    const angle = (k / 3) * Math.PI;
    b.card('needles', {
      center: new THREE.Vector3(...at(0, 4.42, 0)),
      right: turnedLike(at, new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))).multiplyScalar(0.26),
      up: new THREE.Vector3(0, 0.42 * scale, 0),
      normal: UP, color, shade: [0.95, 1.25], sway: [0.1 * scale, 0],
    });
  }
}

export function bush(b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom, paintedShade = true) {
  const color = random.pick(LEAVES);
  const own = ownRandom(base);
  if (paintedShade) contactShade(b, base, 0.95 * scale, own);
  const at = placer(base, scale, own.range(-0.3, 0.3));
  const side = own.pick([-1, 1]);
  const balls: [number, number, number, number][] = [
    [-0.12 * side, 0.46, 0, own.range(0.58, 0.64)],
    [0.55 * side, 0.33, 0.24, own.range(0.4, 0.46)],
    [-0.5 * side, 0.28, own.pick([-1, 1]) * 0.28, own.range(0.34, 0.42)],
  ];
  foliage(b, own, detailOf(b, scale), {
    balls: balls.map(([x, y, z, r]) => ({ center: new THREE.Vector3(...at(x, y, z)), radius: r * scale })),
    color: varied(color, own),
    leaf: 0.25 * scale,
    sway: 0.02,
  });
}

export function flower(b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom) {
  const height = random.range(0.4, 0.62) * scale;
  const color = new THREE.Color(random.pick(PETALS));
  const yaw = random.range(0, 1);
  const own = ownRandom(base);
  const near = detailOf(b, scale) > 0.55;
  const [x, y, z] = base;
  const lean = own.range(0, Math.PI * 2);
  const top = new THREE.Vector3(x + Math.cos(lean) * 0.05 * scale, y + height, z + Math.sin(lean) * 0.05 * scale);
  const stem = new THREE.Color(STEM);
  b.limb(
    [
      { at: [x, y - 0.06, z], radius: 0.028 * scale, shade: 0.6 },
      { at: top.toArray(), radius: 0.02 * scale, shade: 1, sway: 0.03 },
    ],
    3, stem, 'plain'
  );
  if (near) {
    for (const turn of [0, 2.6]) {
      const out = new THREE.Vector3(Math.cos(lean + turn), 0, Math.sin(lean + turn));
      blade(b, new THREE.Vector3(x, y + height * (turn ? 0.16 : 0.05), z), out, 0.24 * scale, 0.045 * scale, 0.75, stem, [0.8, 1.1], 0.012);
    }
  }

  // The head looks up and a little aside, each to its own side
  const face = new THREE.Vector3(Math.cos(lean) * 0.42, 1, Math.sin(lean) * 0.42).normalize();
  const right = new THREE.Vector3().crossVectors(face, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))).normalize();
  const ahead = new THREE.Vector3().crossVectors(right, face);
  const sway: [number, number] = [0.03, 0];
  const point = (angle: number, out: number, rise: number) =>
    top.clone().addScaledVector(right, Math.cos(angle) * out * scale).addScaledVector(ahead, Math.sin(angle) * out * scale).addScaledVector(face, rise * scale);
  const petals = own.int(5, 6);
  const long = own.range(0.225, 0.25);
  const widest = long * Math.tan(Math.PI / petals) * 0.76;
  // Distance from the middle, half of the width, height above the stem: a round spoon with the tip bent down
  const outline = near
    ? [[0.42, 0.72, 0.026], [0.68, 1, 0.034], [0.89, 0.72, 0.024], [1, 0.27, 0.012]]
    : [[0.7, 1, 0.025]];
  for (let i = 0; i < petals; i += 1) {
    const angle = yaw + (i / petals) * Math.PI * 2;
    const lift = i % 2 ? 0.01 : 0;
    const tilt = face.clone().addScaledVector(right, Math.cos(angle) * 0.35).addScaledVector(ahead, Math.sin(angle) * 0.35).normalize();
    const put = (out: number, aside: number, rise: number) =>
      b.vertex(point(angle + Math.atan2(aside, out), Math.hypot(out, aside), rise + lift), tilt, color, 0.68 + (out / long) * 0.36, 'plain', 0.5, 0.5, sway);
    const [left, rightEdge] = [-1, 1].map((edge) => outline.map(([out, wide, rise]) => put(out * long, edge * wide * widest, rise)));
    b.triangle(put(0.02, 0, 0.005), left[0], rightEdge[0]);
    for (let k = 1; k < outline.length; k += 1) b.quad(left[k - 1], left[k], rightEdge[k], rightEdge[k - 1]);
    if (!near) b.triangle(left[0], put(long, 0, 0.01), rightEdge[0]);
  }
  const middle = new THREE.Color(FLOWER_MIDDLE);
  const count = near ? 7 : 5;
  const crown = b.vertex(point(0, 0, 0.085), face, middle, 1.12, 'plain', 0.5, 0.5, sway);
  const rim = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const out = point(angle, 1, 0).sub(top).normalize().add(face).normalize();
    return [0.06, 0.082].map((r, k) => b.vertex(point(angle, r, k ? 0.015 : 0.07), out, middle, k ? 0.72 : 1, 'plain', 0.5, 0.5, sway));
  });
  rim.forEach(([inner, outer], i) => {
    const [nextInner, nextOuter] = rim[(i + 1) % count];
    b.triangle(crown, inner, nextInner);
    if (near) b.quad(inner, outer, nextOuter, nextInner);
  });
}

export function grassTuft(b: PlantBuilder, base: Vec3, scale: number, random: SeededRandom) {
  const color = new THREE.Color(BLADES);
  const near = detailOf(b, scale) > 0.55;
  for (let i = 0; i < 3; i += 1) {
    const height = random.range(0.3, 0.62) * scale;
    const [x, z] = [random.range(-0.2, 0.2) * scale, random.range(-0.2, 0.2) * scale];
    const turn = random.range(0, 3) * 2;
    const own = ownRandom([base[0] + x, base[1] + i, base[2] + z]);
    for (let k = 0; k < (near ? 5 : 2); k += 1) {
      const angle = turn + k * 2.4;
      const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const root = new THREE.Vector3(base[0] + x, base[1] - 0.05, base[2] + z).addScaledVector(out, 0.05 * scale);
      const long = height * own.range(0.6, 1.02);
      blade(b, root, out, long, 0.04 * scale, own.range(1.05, 1.3), color, [0.58, own.range(1.02, 1.2)], 0.035);
    }
  }
}

/** A dark patch on the grass: far islands lie outside the sun's shadow map but still look grounded. */
function contactShade(b: PlantBuilder, base: Vec3, radius: number, own: SeededRandom) {
  const color = new THREE.Color(SHADED_GROUND);
  const center = new THREE.Vector3(base[0] + radius * 0.35, base[1] + 0.045, base[2] - radius * 0.28);
  const put = (p: THREE.Vector3) => b.vertex(p, UP, color, 1, 'plain', 0.5, 0.5);
  const middle = put(center);
  const rim = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    const far = radius * own.range(0.86, 1.04);
    return put(center.clone().add(new THREE.Vector3(Math.cos(angle) * far, 0, Math.sin(angle) * far * 0.85)));
  });
  rim.forEach((corner, i) => b.triangle(middle, corner, rim[(i + 1) % rim.length]));
}

/** Rings: x, y, radius and how far the roots stick out. */
function trunk(b: PlantBuilder, at: Placer, scale: number, detail: number, rings: [number, number, number, number][]) {
  const top = rings[rings.length - 1][1];
  b.limb(
    rings.map(([x, y, radius, roots]) => ({ at: at(x, y, 0), radius: radius * scale, roots, shade: y < 0.1 ? 0.82 : 1.06 - 0.5 * (y / top) ** 2 })),
    detail > 0.4 ? 12 : 6, new THREE.Color(TRUNK), 'bark'
  );
}

/** Leaves lie over the balls like shingles, tips down; the dark balls themselves show between them. */
function foliage(b: PlantBuilder, own: SeededRandom, detail: number, { balls, color, leaf, sway }: Foliage) {
  const low = Math.min(...balls.map(({ center, radius }) => center.y - radius));
  const high = Math.max(...balls.map(({ center, radius }) => center.y + radius));
  const middle = balls.reduce((sum, { center }) => sum.add(center), new THREE.Vector3()).divideScalar(balls.length);
  const isInside = (p: THREE.Vector3, but: Ball, part: number) => balls.some((ball) => ball !== but && ball.center.distanceTo(p) < ball.radius * part);
  const swayAt = (y: number) => sway * THREE.MathUtils.clamp((y - low) / (high - low), 0, 1);
  const lightAt = (y: number, up: number) => 0.6 + 0.3 * ((y - low) / (high - low)) + 0.2 * up;
  const sunny = color.clone().lerp(new THREE.Color('#c4e04a'), 0.28);
  const size = leaf * Math.min(1.7, 1 / Math.sqrt(detail));

  for (const ball of balls) {
    const { center, radius } = ball;
    const core = new THREE.IcosahedronGeometry(radius * 0.93, detail > 0.4 ? 1 : 0).getAttribute('position');
    const corners = Array.from({ length: core.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(core, i));
    for (let i = 0; i < corners.length; i += 3) {
      const three = corners.slice(i, i + 3);
      if (three.every((p) => isInside(p.clone().add(center), ball, 0.9))) continue;
      const [p, q, r] = three.map((corner) => {
        const out = corner.clone().normalize();
        const spot = corner.clone().add(center);
        return b.vertex(spot, out, color, lightAt(spot.y, out.y) * 0.55, 'plain', 0.5, 0.5, [swayAt(spot.y), 0]);
      });
      b.triangle(p, q, r);
    }

    const count = Math.round((4 * Math.PI * radius * radius * 1.5) / (4 * size * size * 0.62));
    const start = own.range(0, 6);
    for (let i = 0; i < count; i += 1) {
      const y = 1 - ((i + 0.5) / count) * 2;
      if (y < -0.72) continue;
      const flat = Math.sqrt(1 - y * y);
      const angle = start + i * 2.39996 + own.range(-0.2, 0.2);
      const out = new THREE.Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
      const spot = center.clone().addScaledVector(out, radius);
      if (isInside(spot, ball, 0.93)) continue;
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(out, y);
      if (down.lengthSq() < 0.05) down.set(Math.cos(angle * 1.7), 0, Math.sin(angle * 1.7)).addScaledVector(out, -out.dot(down));
      down.normalize();
      const across = new THREE.Vector3().crossVectors(down, out);
      down.addScaledVector(across, own.range(-0.35, 0.35)).normalize();
      const long = down.clone().multiplyScalar(0.93).addScaledVector(out, 0.3).multiplyScalar(size * own.range(0.92, 1.12));
      const wide = new THREE.Vector3().crossVectors(down, out).normalize().multiplyScalar(size * own.pick([-1, 1]));
      const light = lightAt(spot.y, y) * own.range(0.92, 1.08);
      b.card('leaves', {
        center: spot.clone().addScaledVector(out, -0.02 * radius),
        right: wide,
        up: long,
        normal: out.clone().multiplyScalar(0.8).add(spot.clone().sub(middle).normalize().multiplyScalar(0.35)).addScaledVector(UP, 0.22).normalize(),
        color: color.clone().lerp(sunny, THREE.MathUtils.clamp(light * 1.6 - 0.95 + own.range(-0.15, 0.15), 0, 1)),
        shade: [light * 0.8, light * 1.18],
        sway: [swayAt(spot.y), size * 0.045],
      });
    }
  }
}

interface Cone {
  foot: number;
  top: number;
  radius: number;
}

/** The dark inside of a tier of a fir. */
function cone(b: PlantBuilder, at: Placer, scale: number, { foot, top, radius }: Cone, color: THREE.Color, shade: number, sway: number) {
  const segments = 8;
  const put = (x: number, y: number, z: number, normal: THREE.Vector3, tone: number) =>
    b.vertex(new THREE.Vector3(...at(x, y, z)), turnedLike(at, normal).normalize(), color, tone, 'plain', 0.5, 0.5, [sway * scale, 0]);
  const tip = put(0, top, 0, UP, shade * 1.3);
  const under = put(0, foot + 0.15, 0, new THREE.Vector3(0, -1, 0), shade * 0.5);
  const rim = Array.from({ length: segments }, (_, i) => {
    const [c, s] = [Math.cos((i / segments) * Math.PI * 2), Math.sin((i / segments) * Math.PI * 2)];
    return [
      put(c * radius, foot, s * radius, new THREE.Vector3(c, 0.7, s), shade),
      put(c * radius, foot, s * radius, new THREE.Vector3(0, -1, 0), shade * 0.6),
    ];
  });
  rim.forEach(([side, below], i) => {
    const [nextSide, nextBelow] = rim[(i + 1) % segments];
    b.triangle(tip, side, nextSide);
    b.triangle(under, below, nextBelow);
  });
}

/** A narrow leaf that rises from the root and bends over; `rise` is the slope of its lower half. */
function blade(b: PlantBuilder, root: THREE.Vector3, out: THREE.Vector3, long: number, half: number, rise: number, color: THREE.Color, [low, high]: [number, number], sway: number) {
  const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(half);
  const bend = root.clone().addScaledVector(out, long * 0.52 * Math.cos(rise)).addScaledVector(UP, long * 0.6 * Math.sin(rise));
  const tip = root.clone().addScaledVector(out, long * 0.5).addScaledVector(UP, long * Math.sin(rise));
  const normal = UP.clone().addScaledVector(out, 0.35).normalize();
  const put = (p: THREE.Vector3, shade: number, move: number) => b.vertex(p, normal, color, shade, 'plain', 0.5, 0.5, [move, 0]);
  const middle = (low + high) / 2;
  const [a, c] = [put(root.clone().sub(side), low, 0), put(root.clone().add(side), low, 0)];
  const [d, e] = [put(bend.clone().addScaledVector(side, -0.85), middle, sway * 0.5), put(bend.clone().addScaledVector(side, 0.85), middle, sway * 0.5)];
  b.quad(a, c, e, d);
  b.triangle(d, e, put(tip, high, sway));
}

type Placer = ((x: number, y: number, z: number) => Vec3) & { yaw: number };

/** From the measures of a plant of size 1 to the world. */
function placer([bx, by, bz]: Vec3, scale: number, yaw: number): Placer {
  const [cos, sin] = [Math.cos(yaw) * scale, Math.sin(yaw) * scale];
  const at = (x: number, y: number, z: number): Vec3 => [bx + x * cos + z * sin, by + y * scale, bz - x * sin + z * cos];
  return Object.assign(at, { yaw });
}

/** A direction with its length, turned and scaled together with the plant. */
function turnedLike(at: Placer, direction: THREE.Vector3) {
  return new THREE.Vector3(...at(...direction.toArray())).sub(new THREE.Vector3(...at(0, 0, 0)));
}

/** Details of a plant come from its place: neighbours differ, and the rest of the island does not depend on them. */
function ownRandom([x, y, z]: Vec3): SeededRandom {
  const mixed = Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(y * 100), 19349663) ^ Math.imul(Math.round(z * 100), 83492791);
  return createSeededRandom(mixed);
}

/** 1 for a plant close to the course, less for one that is small on the screen. */
function detailOf(b: PlantBuilder, scale: number) {
  return THREE.MathUtils.clamp((FULL_DETAIL_DISTANCE * scale) / Math.max(b.distance, 1), FEWEST_LEAVES, 1);
}

function varied(color: string, own: SeededRandom) {
  return new THREE.Color(color).offsetHSL(own.range(-0.018, 0.018), 0, own.range(-0.025, 0.025));
}
