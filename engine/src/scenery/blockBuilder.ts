import * as THREE from 'three';
import { craftOf, craftOfAnother, type BlockMaterial } from './craftMaterial';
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
    const vertex = (axis: number, corner: number) => {
      const p: Vec3 = [0, 0, 0];
      const n: Vec3 = [0, 0, 0];
      for (const a of FACE_AXES) {
        const sign = corner & (1 << a) ? 1 : -1;
        p[a] = sign * (a === axis ? half[a] : half[a] - bevel);
        if (a === axis) n[a] = sign;
      }
      return place(p, n);
    };
    const ids = FACE_AXES.map((axis) => Array.from({ length: 8 }, (_, corner) => vertex(axis, corner)));

    for (const a of FACE_AXES) {
      const b = (a + 1) % 3;
      const c = (a + 2) % 3;
      const B = 1 << b;
      const C = 1 << c;
      for (const s of [0, 1 << a]) {
        this.quad(ids[a][s], ids[a][s | B], ids[a][s | B | C], ids[a][s | C]);
        if (sharp) continue;
        for (const t of [0, B]) {
          this.quad(ids[a][s | t], ids[a][s | t | C], ids[b][s | t | C], ids[b][s | t]);
        }
      }
    }
    for (let corner = 0; !sharp && corner < 8; corner += 1) {
      this.triangle(ids[0][corner], ids[1][corner], ids[2][corner]);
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
        return place([c * r, y, s * r], [c * flat, up, s * flat]);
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
        place(
          [position.getX(i) * scale[0], position.getY(i) * scale[1], position.getZ(i) * scale[2]],
          [n.x, n.y, n.z]
        )
      );
      if (craft) this.crafts.splice(-4, 4, craftOfAnother(craft.getX(i), this.craftedShapes), craft.getY(i), craft.getZ(i), craft.getW(i));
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
    return (p: Vec3, n: Vec3) => {
      const x = center[0] + p[0] * cos + p[2] * sin;
      const z = center[2] - p[0] * sin + p[2] * cos;
      const nx = n[0] * cos + n[2] * sin;
      const nz = -n[0] * sin + n[2] * cos;
      this.positions.push(
        frame.x + x * frame.cos + z * frame.sin,
        frame.y + center[1] + p[1],
        frame.z - x * frame.sin + z * frame.cos
      );
      this.normals.push(nx * frame.cos + nz * frame.sin, n[1], -nx * frame.sin + nz * frame.cos);
      const shade = low + (high - low) * ((p[1] / Math.max(halfHeight, 0.001)) * 0.5 + 0.5);
      this.colors.push(r * shade, g * shade, b * shade);
      this.sways.push(style.sway ?? 0);
      this.softs.push(style.soft ?? false);
      this.glows.push(...glow);
      if (craft) this.crafts.push(craft.code, p[0] + craft.shift[0], p[1] + craft.shift[1], p[2] + craft.shift[2]);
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
    const p = this.positions;
    const n = this.normals;
    const ux = p[b * 3] - p[a * 3];
    const uy = p[b * 3 + 1] - p[a * 3 + 1];
    const uz = p[b * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3];
    const vy = p[c * 3 + 1] - p[a * 3 + 1];
    const vz = p[c * 3 + 2] - p[a * 3 + 2];
    const facing =
      (uy * vz - uz * vy) * (n[a * 3] + n[b * 3] + n[c * 3]) +
      (uz * vx - ux * vz) * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) +
      (ux * vy - uy * vx) * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    if (facing >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }
}
