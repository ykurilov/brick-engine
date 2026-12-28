import * as THREE from 'three';
import { craftOf, craftOfAnother, type BlockMaterial } from './craftMaterial';
import { facesOut } from './facesOut';
import { PlantBuilder } from './plantBuilder';

export type Vec3 = [number, number, number];

interface ShapeStyle {
  color: string;
  /** What it is made of; smooth without it. */
  material?: BlockMaterial;
  /** Brightness at the bottom and at the top of the shape: cheap contact shading. */
  shade?: [number, number];
  yaw?: number;
  /** How far the wind moves the shape, in world units. */
  sway?: number;
  /** The hero goes through it on purpose: leaves, flags, smoke. */
  soft?: boolean;
  /** The colour it shines with after dark; by day nothing changes. */
  glow?: string;
  /** Lights everything around so far after dark, in world units; for `props` only. */
  lightReach?: number;
}

/** A shape with `lightReach`, listed in `userData.lights` of the geometry. */
export interface BlockLight {
  position: Vec3;
  color: THREE.Color;
  reach: number;
}

interface BoxStyle extends ShapeStyle {
  bevel?: number;
}

interface TubeStyle extends ShapeStyle {
  bevel?: number;
  segments?: number;
  topRadius?: number;
}

const FACE_AXES = [0, 1, 2] as const;

/**
 * Collects rounded toy-like shapes into one geometry, so a whole island costs one draw call.
 * Shapes are given by their centre. `setFrame` turns and moves everything added afterwards.
 */
export class BlockBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private sways: number[] = [];
  private glows: number[] = [];
  private crafts: number[] = [];
  private craftedShapes = 0;
  /** For every vertex. */
  private softs: boolean[] = [];
  private lights: BlockLight[] = [];
  private indices: number[] = [];
  private frame = { x: 0, y: 0, z: 0, cos: 1, sin: 0 };
  private readonly tint = new THREE.Color();
  private readonly shine = new THREE.Color();

  /** Edges softer than `finestBevel` stay sharp: from afar nobody sees them, and a box costs a quarter as much. */
  finestBevel = 0;

  /** What grows on these blocks is drawn apart, with a material of its own; frames do not turn it. */
  plants = new PlantBuilder();

  get isEmpty() {
    return this.indices.length === 0;
  }

  setFrame(x: number, y: number, z: number, yaw = 0) {
    this.frame = { x, y, z, cos: Math.cos(yaw), sin: Math.sin(yaw) };
    return this;
  }

  box(center: Vec3, size: Vec3, style: BoxStyle) {
    const half = size.map((s) => s / 2);
    const wanted = Math.min(style.bevel ?? 0.12, ...half.map((h) => h * 0.95));
    const sharp = wanted < this.finestBevel;
    const bevel = sharp ? 0 : wanted;
    const place = this.shapePlacer(center, half[1], style, size);
    // Three vertices per corner, one for each face it touches
    const first = this.positions.length / 3;
    for (const axis of FACE_AXES) {
      for (let corner = 0; corner < 8; corner += 1) {
        const [x, y, z] = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1];
        place(
          x * (axis === 0 ? half[0] : half[0] - bevel),
          y * (axis === 1 ? half[1] : half[1] - bevel),
          z * (axis === 2 ? half[2] : half[2] - bevel),
          axis === 0 ? x : 0,
          axis === 1 ? y : 0,
          axis === 2 ? z : 0
        );
      }
    }
    const id = (axis: number, corner: number) => first + axis * 8 + corner;

    for (const a of FACE_AXES) {
      const b = (a + 1) % 3;
      const c = (a + 2) % 3;
      const B = 1 << b;
      const C = 1 << c;
      for (const s of [0, 1 << a]) {
        this.quad(id(a, s), id(a, s | B), id(a, s | B | C), id(a, s | C));
        if (sharp) continue;
        for (const t of [0, B]) {
          this.quad(id(a, s | t), id(a, s | t | C), id(b, s | t | C), id(b, s | t));
        }
      }
    }
    for (let corner = 0; !sharp && corner < 8; corner += 1) {
      this.triangle(id(0, corner), id(1, corner), id(2, corner));
    }
    return this;
  }

  /** Upright cylinder or cone; `center` is the middle of its height. */
  tube(center: Vec3, radius: number, height: number, style: TubeStyle) {
    const segments = style.segments ?? 14;
    const topRadius = style.topRadius ?? radius;
    const bevel = Math.min(style.bevel ?? 0.05, height * 0.45, Math.max(topRadius, 0.02) * 0.9);
    const place = this.shapePlacer(center, height / 2, style, [radius * 2, height, radius * 2], (radius + topRadius) / 2);
    const slope = (radius - topRadius) / height;
    const ring = (r: number, y: number, up: number) =>
      Array.from({ length: segments }, (_, i) => {
        const angle = (i / segments) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const flat = Math.sqrt(1 - up * up);
        return place(c * r, y, s * r, c * flat, up, s * flat);
      });
    const tilt = slope / Math.hypot(1, slope);
    const rings = [
      ring(radius, -height / 2, tilt),
      ring(topRadius, height / 2 - bevel, tilt),
      ring(topRadius - bevel, height / 2, 1),
    ];
    for (let r = 0; r < rings.length - 1; r += 1) {
      for (let i = 0; i < segments; i += 1) {
        const j = (i + 1) % segments;
        this.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]);
      }
    }
    const cap = rings[rings.length - 1];
    for (let i = 1; i < segments - 1; i += 1) this.triangle(cap[0], cap[i], cap[i + 1]);
    return this;
  }

  /** Any ready three.js geometry, e.g. a sphere or a star. */
  mesh(geometry: THREE.BufferGeometry, center: Vec3, scale: Vec3, style: ShapeStyle) {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3()).toArray().map((side, axis) => side * scale[axis]) as Vec3;
    const place = this.shapePlacer(center, geometry.boundingBox!.max.y * scale[1], style, size);
    // A finished shape that was tilted keeps the pattern it had before
    const craft = style.material ? undefined : geometry.getAttribute('craft');
    if (craft) this.craftedShapes += 1;
    const ids: number[] = [];
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      n.set(normal.getX(i) / scale[0], normal.getY(i) / scale[1], normal.getZ(i) / scale[2]).normalize();
      ids.push(
        place(position.getX(i) * scale[0], position.getY(i) * scale[1], position.getZ(i) * scale[2], n.x, n.y, n.z)
      );
      if (!craft) continue;
      const last = this.crafts.length - 4;
      this.crafts[last] = craftOfAnother(craft.getX(i), this.craftedShapes);
      this.crafts[last + 1] = craft.getY(i);
      this.crafts[last + 2] = craft.getZ(i);
      this.crafts[last + 3] = craft.getW(i);
    }
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const at = (k: number) => ids[index ? index.getX(i + k) : i + k];
      this.indices.push(at(0), at(1), at(2));
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('sway', new THREE.Float32BufferAttribute(this.sways, 1));
    geometry.setAttribute('glow', new THREE.Float32BufferAttribute(this.glows, 3));
    if (this.crafts.some((value) => value !== 0)) geometry.setAttribute('craft', new THREE.Float32BufferAttribute(this.crafts, 4));
    geometry.userData.lights = this.lights;
    if (this.softs.includes(true)) geometry.userData.soft = this.softs;
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }

  private shapePlacer(center: Vec3, halfHeight: number, style: ShapeStyle, size: Vec3, radius?: number) {
    const [low, high] = style.shade ?? [1, 1];
    const cos = Math.cos(style.yaw ?? 0);
    const sin = Math.sin(style.yaw ?? 0);
    const { frame } = this;
    this.tint.set(style.color);
    const { r, g, b } = this.tint;
    const glow = this.shine.set(style.glow ?? '#000000').toArray();
    if (style.lightReach) {
      this.lights.push({
        position: [
          frame.x + center[0] * frame.cos + center[2] * frame.sin,
          frame.y + center[1],
          frame.z - center[0] * frame.sin + center[2] * frame.cos,
        ],
        color: new THREE.Color(style.glow ?? style.color),
        reach: style.lightReach,
      });
    }
    const craft = style.material && craftOf(style.material, { size, center, radius, number: (this.craftedShapes += 1) });
    const lowest = Math.max(halfHeight, 0.001);
    const sway = style.sway ?? 0;
    const soft = style.soft ?? false;
    // Runs for every vertex of the world while the player waits: plain numbers, no objects
    return (px: number, py: number, pz: number, normalX: number, normalY: number, normalZ: number) => {
      const x = center[0] + px * cos + pz * sin;
      const z = center[2] - px * sin + pz * cos;
      const nx = normalX * cos + normalZ * sin;
      const nz = -normalX * sin + normalZ * cos;
      this.positions.push(
        frame.x + x * frame.cos + z * frame.sin,
        frame.y + center[1] + py,
        frame.z - x * frame.sin + z * frame.cos
      );
      this.normals.push(nx * frame.cos + nz * frame.sin, normalY, -nx * frame.sin + nz * frame.cos);
      const shade = low + (high - low) * ((py / lowest) * 0.5 + 0.5);
      this.colors.push(r * shade, g * shade, b * shade);
      this.sways.push(sway);
      this.softs.push(soft);
      this.glows.push(glow[0], glow[1], glow[2]);
      if (craft) this.crafts.push(craft.code, px + craft.shift[0], py + craft.shift[1], pz + craft.shift[2]);
      else this.crafts.push(0, 0, 0, 0);
      return this.positions.length / 3 - 1;
    };
  }

  private quad(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  /** Orders the corners so the front side looks where the normals point. */
  private triangle(a: number, b: number, c: number) {
    if (facesOut(this.positions, this.normals, a, b, c)) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }
}
