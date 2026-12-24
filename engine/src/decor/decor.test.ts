import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { checkScene } from '../scene/checkScene';
import { findHollowProps } from '../scene/hollowProps';
import type { Prop, SceneDescription } from '../scene/sceneDescription';
import { BlockBuilder, type Vec3 } from '../scenery/blockBuilder';
import { STUD_HEIGHT } from '../scenery/studs';
import { decor } from './index';

const SURFACE = 1;
const AT: Vec3 = [3, SURFACE, -2];

const things: [string, Prop][] = [
  ...Object.entries(decor).flatMap(([name, make]): [string, Prop][] => [
    [name, make(AT)],
    [`${name} turned by 90`, make(AT, { turn: 90 } as object)],
  ]),
  ['small house', decor.house(AT, { width: 4.5, depth: 4 })],
  ['large house', decor.house(AT, { width: 11, depth: 8, floors: 2 })],
  ['low townhouse', decor.townhouse(AT, { floors: 2, width: 9 })],
  ['high tower', decor.tower(AT, { height: 13 })],
  ['wall with a gate', decor.castleWall(AT, { gate: true, length: 12 })],
  ['long wall', decor.castleWall(AT, { length: 25, height: 7 })],
  ['double lamp', decor.lamp(AT, { double: true, height: 5 })],
  ['long bench', decor.bench(AT, { length: 5 })],
  ['long fence', decor.fence(AT, { length: 13 })],
  ['long bridge', decor.bridge(AT, { length: 20, width: 5 })],
  ['short bridge', decor.bridge(AT, { length: 4, width: 2 })],
  ['six crates', decor.crates(AT, { count: 6 })],
  ['four barrels', decor.barrels(AT, { count: 4 })],
  ['tall palm', decor.palm(AT, { height: 7 })],
];

interface Shape {
  planes: THREE.Plane[];
  box: THREE.Box3;
  triangles: THREE.Triangle[];
}

/** Every stroke as a separate shape. All of them are convex, so their planes tell what is inside. */
function shapesOf(prop: Prop): Shape[] {
  const shapes: Shape[] = [];
  const keep = (draw: (blocks: BlockBuilder) => void) => {
    const blocks = new BlockBuilder().setFrame(...prop.position);
    draw(blocks);
    const position = blocks.build().toNonIndexed().getAttribute('position');
    const triangles: THREE.Triangle[] = [];
    for (let i = 0; i < position.count; i += 3) {
      const corner = (k: number) => new THREE.Vector3().fromBufferAttribute(position, i + k);
      const triangle = new THREE.Triangle(corner(0), corner(1), corner(2));
      if (triangle.getArea() > 1e-6) triangles.push(triangle);
    }
    const planes = triangles.map((triangle) => triangle.getPlane(new THREE.Plane()));
    shapes.push({ triangles, planes, box: new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute) });
  };
  const recorder = {
    box: (...args: Parameters<BlockBuilder['box']>) => keep((b) => b.box(...args)),
    tube: (...args: Parameters<BlockBuilder['tube']>) => keep((b) => b.tube(...args)),
    mesh: (...args: Parameters<BlockBuilder['mesh']>) => keep((b) => b.mesh(...args)),
  };
  prop.draw(recorder as unknown as BlockBuilder);
  return shapes;
}

const solidsOf = (prop: Prop) =>
  prop.solids!.map(({ position, size, cameraPasses }) => ({
    cameraPasses,
    box: new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(...position).add(new THREE.Vector3(...prop.position)),
      new THREE.Vector3(...size)
    ),
  }));

const depthIn = (shape: Shape, point: THREE.Vector3) =>
  shape.planes.reduce((least, plane) => Math.min(least, -plane.distanceToPoint(point)), Infinity);

const shares = [0, 0.25, 0.5, 0.75, 1];

/** A regular net of points in a box, its faces included. */
function pointsIn({ min, max }: THREE.Box3): THREE.Vector3[] {
  return shares.flatMap((x) =>
    shares.flatMap((y) =>
      shares.map((z) => new THREE.Vector3(x, y, z).multiply(max.clone().sub(min)).add(min))
    )
  );
}

const show = ({ x, y, z }: THREE.Vector3) => `[${[x - AT[0], y - AT[1], z - AT[2]].map((n) => n.toFixed(2)).join(', ')}]`;

describe.each(things)('%s', (_, prop) => {
  const shapes = shapesOf(prop);
  const solids = solidsOf(prop);

  it('passes the check of a scene', () => {
    const scene: SceneDescription = {
      spawn: { position: [0, SURFACE + 1.2, 25], heading: 0 },
      platforms: [{ id: 'meadow', position: [0, 0, 0], size: [60, 2, 60], color: '#4caf50' }],
      props: [prop],
    };
    expect([...checkScene(scene), ...findHollowProps(scene)].join('\n')).toBe('');
  });

  it('is solid only where something is drawn', () => {
    const near = 0.16;
    const outside = solids.flatMap(({ box }) =>
      pointsIn(box).filter((point) => !shapes.some((shape) => depthIn(shape, point) > -near))
    );
    expect(outside.map(show).join()).toBe('');
  });

  it('lets the hero stand on what is drawn, not above it and not inside', () => {
    const sunk = solids
      .filter(({ box }) => box.max.y < SURFACE + 0.4)
      .filter((solid) => {
        const middle = solid.box.getCenter(new THREE.Vector3()).setY(solid.box.max.y + 0.06);
        // Nobody stands where the rest of the thing leaves no room for a hero
        const hero = new THREE.Box3(middle, middle.clone().setY(middle.y + 1.7));
        const isTaken = solids.some(({ box }) => box.intersectsBox(hero));
        return !isTaken && shapes.some((shape) => shape.box.min.y < solid.box.max.y && depthIn(shape, middle) > 0.02);
      });
    expect(sunk.map(({ box }) => show(box.getCenter(new THREE.Vector3()))).join()).toBe('');
  });

  it('stands on the ground in one piece', () => {
    const lowest = Math.min(...shapes.map(({ box }) => box.min.y));
    expect(lowest).toBeGreaterThan(SURFACE - 0.001);
    expect(lowest).toBeLessThan(SURFACE + 0.03);
    const joined = new Set(shapes.filter(({ box }) => box.min.y < SURFACE + 0.03));
    const grown = shapes.map((shape) => ({ shape, box: shape.box.clone().expandByScalar(0.01) }));
    for (let before = 0; before !== joined.size; ) {
      before = joined.size;
      for (const { shape, box } of grown) {
        if (!joined.has(shape) && [...joined].some((other) => box.intersectsBox(other.box))) joined.add(shape);
      }
    }
    expect(shapes.filter((shape) => !joined.has(shape)).map(({ box }) => show(box.getCenter(new THREE.Vector3()))).join()).toBe('');
  });

  it('lets no stud of the platform through its foot', () => {
    const covered = (x: number, z: number) =>
      solids.some(({ box }) => x > box.min.x - 0.1 && x < box.max.x + 0.1 && z > box.min.z - 0.1 && z < box.max.z + 0.1);
    const bare = shapes
      .filter(({ box }) => box.min.y < SURFACE + STUD_HEIGHT)
      .flatMap((shape) =>
        shares.flatMap((sx) =>
          shares.map((sz) => {
            const { min, max } = shape.box;
            return new THREE.Vector3(min.x + (max.x - min.x) * sx, SURFACE + 0.1, min.z + (max.z - min.z) * sz);
          })
        ).filter((point) => depthIn(shape, point) > -0.01 && !covered(point.x, point.z))
      );
    expect(bare.map(show).join()).toBe('');
  });

  it('has no two faces fighting for one place', () => {
    const faces = shapes.flatMap((shape, owner) =>
      shape.triangles
        .filter((triangle) => triangle.getArea() > 0.004)
        .map((triangle) => ({ owner, triangle, plane: triangle.getPlane(new THREE.Plane()) }))
    );
    const byDirection = new Map<string, typeof faces>();
    for (const face of faces) {
      const { x, y, z } = face.plane.normal;
      const key = [x, y, z].map((n) => Math.round(n * 50)).join();
      byDirection.set(key, [...(byDirection.get(key) ?? []), face]);
    }
    const fights: string[] = [];
    const isHidden = (point: THREE.Vector3, normal: THREE.Vector3, owners: number[]) => {
      const seen = point.clone().addScaledVector(normal, 0.012);
      return seen.y < SURFACE || shapes.some((shape, i) => !owners.includes(i) && depthIn(shape, seen) > 0);
    };
    for (const group of byDirection.values()) {
      for (const a of group) {
        for (const b of group) {
          if (a.owner >= b.owner || Math.abs(a.plane.constant - b.plane.constant) > 0.003) continue;
          const spots = [0.2, 0.6].flatMap((u) => [0.2, 0.2 + (0.8 - u) / 2].map((v) => [u, v, 1 - u - v]));
          for (const [first, second] of [[a, b], [b, a]]) {
            for (const [u, v, t] of spots) {
              const { a: p, b: q, c: r } = first.triangle;
              const point = p.clone().multiplyScalar(u).addScaledVector(q, v).addScaledVector(r, t);
              const isShared = second.triangle.containsPoint(point);
              if (isShared && !isHidden(point, a.plane.normal, [a.owner, b.owner])) fights.push(show(point));
            }
          }
        }
      }
    }
    expect([...new Set(fights)].slice(0, 8).join()).toBe('');
  });

  it('does not let the hero walk into anything thick', () => {
    const reachable = shapes.filter(({ box }) => {
      const size = box.getSize(new THREE.Vector3());
      return box.min.y < SURFACE + 1.6 && box.max.y > SURFACE + 0.5 && Math.min(size.x, size.z) > 0.45;
    });
    const open = reachable
      .map(({ box }) => box.getCenter(new THREE.Vector3()))
      .filter((middle) => !solids.some(({ box }) => box.distanceToPoint(middle) < 0.25));
    expect(open.map(show).join()).toBe('');
  });
});
