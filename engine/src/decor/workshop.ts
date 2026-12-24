import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import type { Prop } from '../scene/sceneDescription';
import { BlockBuilder, type Vec3 } from '../scenery/blockBuilder';
import type { BlockMaterial } from '../scenery/craftMaterial';

/** Degrees around Y. The front looks towards +Z at 0, +X at 90, -Z at 180 and -X at 270. */
export type Turn = 0 | 90 | 180 | 270;

type Solid = NonNullable<Prop['solids']>[number];

/** `thin` lets the camera pass. */
type Solidity = boolean | 'thin';

interface Style {
  /** What it is made of; smooth without it. */
  material?: BlockMaterial;
  bevel?: number;
  shade?: [number, number];
  yaw?: number;
  solid?: Solidity;
  /** The hero goes through it on purpose. */
  soft?: boolean;
  /** The colour it shines with after dark. */
  glow?: string;
  /** Lights everything around so far after dark. */
  lightReach?: number;
}

interface RoundStyle extends Style {
  topRadius?: number;
  segments?: number;
}

/**
 * Draws a thing and makes it solid at the same time, so the hero bumps into exactly what the player sees.
 * Solids of a scene cannot stand at an angle, therefore things turn only by quarters.
 */
export class Workshop {
  private readonly strokes: ((blocks: BlockBuilder) => void)[] = [];
  private readonly solids: Solid[] = [];
  private quarters: number;

  constructor(turn: Turn = 0) {
    this.quarters = Math.round(turn / 90);
  }

  /** Everything drawn inside is turned by quarters around the middle of the thing: handy for its four sides. */
  turned(quarters: number, draw: () => void) {
    this.quarters += quarters;
    draw();
    this.quarters -= quarters;
  }

  box(center: Vec3, size: Vec3, color: string, { solid, yaw = 0, bevel = 0.05, ...look }: Style = {}) {
    // Unturned boxes keep their faces along the axes to the last digit
    const at = this.place(center);
    const sides = yaw === 0 ? this.sides(size) : size;
    const angle = yaw === 0 ? 0 : yaw + this.angle;
    this.strokes.push((blocks) => blocks.box(at, sides, { ...look, color, bevel, yaw: angle }));
    if (solid) this.solid(center, size, solid);
  }

  tube(center: Vec3, radius: number, height: number, color: string, style: RoundStyle = {}) {
    const { solid, yaw = 0, topRadius = radius, segments = 16, ...look } = style;
    const at = this.place(center);
    const angle = yaw + this.angle;
    this.strokes.push((blocks) => blocks.tube(at, radius, height, { ...look, color, topRadius, segments, yaw: angle }));
    // A tube has no bottom, which shows when it hangs over the head
    const bottom = center[1] - height / 2;
    if (bottom > 1 && radius > 0.15) {
      const disc = new THREE.CircleGeometry(radius, segments).rotateX(Math.PI / 2).rotateY(yaw);
      this.mesh(disc, [center[0], bottom, center[2]], tone(color, look.shade?.[0] ?? 1), undefined, look.material);
    }
    if (solid) this.roundSolid(center, Math.min(radius, topRadius), height, solid);
  }

  /** A box turned any way; `slices` boxes along its longest side make it solid. */
  slanted(center: Vec3, size: Vec3, tilt: Vec3, color: string, style: Style & { slices?: number } = {}) {
    const { bevel = 0.04, shade, solid, slices = 4, material } = style;
    const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt));
    const shape = new BlockBuilder().box([0, 0, 0], size, { color, bevel, material }).build().applyMatrix4(turn);
    this.mesh(shape, center, color, shade);
    if (!solid) return;
    const long = size.indexOf(Math.max(...size));
    for (let i = 0; i < slices; i += 1) {
      const along = new THREE.Vector3();
      along.setComponent(long, ((i + 0.5) / slices - 0.5) * size[long]);
      along.applyMatrix4(turn);
      const reach = new THREE.Vector3().setComponent(long, size[long] / slices).applyMatrix4(turn);
      const sides = size.map((side, axis) => (axis === long ? Math.abs(reach.getComponent(axis)) : side)) as Vec3;
      this.addSolid([center[0] + along.x, center[1] + along.y, center[2] + along.z], sides, solid === 'thin');
    }
  }

  /** A cylinder lying along X (`tilt` turns it further). */
  rod(center: Vec3, radius: number, length: number, color: string, tilt: Vec3 = [0, 0, Math.PI / 2], segments = 10, material?: BlockMaterial) {
    const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt));
    const half = new BlockBuilder().tube([0, 0, 0], radius, length, { color, segments, bevel: 0.02, material }).build();
    this.mesh(half.applyMatrix4(turn), center, color);
    const end = new THREE.CircleGeometry(radius, segments).rotateX(Math.PI / 2).translate(0, -length / 2, 0);
    this.mesh(end.applyMatrix4(turn), center, color, undefined, material);
  }

  /** The tightest shape around the points: hulls, sails, tents, pointed boards. */
  hull(points: Vec3[], color: string, shade?: [number, number], material?: BlockMaterial) {
    const box = new THREE.Box3().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
    const middle = box.getCenter(new THREE.Vector3());
    const shape = new ConvexGeometry(points.map((p) => new THREE.Vector3(...p).sub(middle)));
    this.mesh(shape, middle.toArray(), color, shade, material);
  }

  /** An open flower that looks up and forward: five round petals and a yellow heart. */
  blossom(center: Vec3, radius: number, color: string) {
    const petal = new THREE.CircleGeometry(radius * 0.46, 7).translate(radius * 0.54, 0, 0);
    for (let i = 0; i < 5; i += 1) {
      this.mesh(petal.clone().rotateY(-0.35).rotateZ((i * Math.PI * 2) / 5 + 0.3).rotateX(-0.7), center, tone(color, i % 2 ? 0.93 : 1.04));
    }
    this.mesh(new THREE.ConeGeometry(radius * 0.34, radius * 0.3, 6, 1, true).rotateX(Math.PI / 2 - 0.7), [center[0], center[1] + radius * 0.1, center[2] + radius * 0.1], '#ffb82e');
  }

  /** Solid without a picture; its top is the visible top, on which the soles must stand. */
  solid(center: Vec3, size: Vec3, solidity: Solidity = true) {
    this.addSolid(center, size, solidity === 'thin');
  }

  /** Three crossed boxes inside a circle. */
  roundSolid(center: Vec3, radius: number, height: number, solidity: Solidity = true) {
    for (const angle of [22.5, 45, 67.5]) {
      const [x, z] = [Math.cos, Math.sin].map((f) => 2 * radius * f((angle * Math.PI) / 180));
      this.solid(center, [x, height, z], solidity);
    }
  }

  prop(position: Vec3): Prop {
    return { position, draw: (blocks) => this.strokes.forEach((stroke) => stroke(blocks)), solids: this.solids };
  }

  private mesh(shape: THREE.BufferGeometry, center: Vec3, color: string, shade?: [number, number], material?: BlockMaterial) {
    const at = this.place(center);
    const yaw = this.angle;
    this.strokes.push((blocks) => blocks.mesh(shape, at, [1, 1, 1], { color, shade, yaw, material }));
  }

  private addSolid(center: Vec3, size: Vec3, cameraPasses: boolean) {
    this.solids.push({ position: this.place(center), size: this.sides(size), cameraPasses });
  }

  private get angle() {
    return (this.quarters * Math.PI) / 2;
  }

  private place([x, y, z]: Vec3): Vec3 {
    switch (((this.quarters % 4) + 4) % 4) {
      case 1:
        return [z, y, -x];
      case 2:
        return [-x, y, -z];
      case 3:
        return [-z, y, x];
      default:
        return [x, y, z];
    }
  }

  private sides([x, y, z]: Vec3): Vec3 {
    return this.quarters % 2 === 0 ? [x, y, z] : [z, y, x];
  }
}

/** The same paint, darker below 1 and lighter above. */
export function tone(color: string, brightness: number): string {
  const part = (from: number) => {
    const value = parseInt(color.slice(from, from + 2), 16) * brightness;
    return Math.round(Math.min(255, value)).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

export const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
