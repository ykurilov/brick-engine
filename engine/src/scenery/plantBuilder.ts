import * as THREE from 'three';
import type { Vec3 } from './blockBuilder';
import { facesOut } from './facesOut';
import { PLANT_PAINTS, type PlantPaint } from './plantPaints';

/** How much a corner of a plant moves: with the whole plant, and by itself as leaves do. */
type Sway = [bend: number, flutter: number];

const STILL: Sway = [0, 0];

const corner = new THREE.Vector3();
const outwards = new THREE.Vector3();

/** Four corners from the foot of the picture to its top; `normal` is where the light finds the leaf, not where the card looks. */
interface Card {
  center: THREE.Vector3;
  /** Half of the width and of the height, with their directions. */
  right: THREE.Vector3;
  up: THREE.Vector3;
  normal: THREE.Vector3;
  color: THREE.Color;
  /** Brightness at the foot and at the top of the picture. */
  shade: [number, number];
  sway: Sway;
}

interface Ring {
  at: Vec3;
  radius: number;
  shade: number;
  sway?: number;
  /** How far every third side sticks out, as roots do; 0 is a circle. */
  roots?: number;
}

/** Collects leaves, bark and petals into one geometry for the plant material. */
export class PlantBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private sways: number[] = [];
  private solid: number[] = [];
  private leaves: number[] = [];

  /** Seen only from this far; 0 for a plant the hero walks up to. */
  distance = 0;

  get isEmpty() {
    return this.positions.length === 0;
  }

  /** `u` and `v` are places inside the paint, 0..1. */
  vertex(p: THREE.Vector3, n: THREE.Vector3, color: THREE.Color, shade: number, paint: PlantPaint, u: number, v: number, sway: Sway = STILL) {
    const [left, bottom, width, height] = PLANT_PAINTS[paint];
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.colors.push(color.r * shade, color.g * shade, color.b * shade);
    this.uvs.push(left + width * u, bottom + height * v);
    this.sways.push(sway[0], sway[1]);
    return this.positions.length / 3 - 1;
  }

  /** Looks out where the normals point. */
  triangle(a: number, b: number, c: number) {
    if (facesOut(this.positions, this.normals, a, b, c)) this.solid.push(a, b, c);
    else this.solid.push(a, c, b);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  card(paint: PlantPaint, { center, right, up, normal, color, shade, sway }: Card) {
    const foot: Sway = [sway[0], sway[1] * 0.3];
    const at = (u: number, v: number) =>
      this.vertex(
        corner.copy(center).addScaledVector(right, u * 2 - 1).addScaledVector(up, v * 2 - 1),
        normal, color, shade[v], paint, u, v,
        v ? sway : foot
      );
    const [a, b, c, d] = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    this.leaves.push(a, b, c, a, c, d);
  }

  /** A trunk, a branch or a stem through the rings; its sides are painted once around. */
  limb(rings: Ring[], segments: number, color: THREE.Color, paint: PlantPaint) {
    const path = rings.map(({ at }) => new THREE.Vector3(...at));
    const ids = rings.map(({ radius, shade, sway = 0, roots = 0 }, i) => {
      const along = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      const side = new THREE.Vector3(0, 0, 1).cross(along);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const front = side.clone().cross(along);
      return Array.from({ length: segments + 1 }, (_, k) => {
        const angle = (k / segments) * Math.PI * 2;
        const out = outwards.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(front, Math.sin(angle));
        const far = radius * (1 + roots * (k % 3 ? 0.3 : 0.9));
        return this.vertex(corner.copy(path[i]).addScaledVector(out, far), out, color, shade, paint, k / segments, i / (rings.length - 1), [sway, 0]);
      });
    });
    ids.slice(1).forEach((next, i) => {
      for (let k = 0; k < segments; k += 1) this.quad(ids[i][k], ids[i][k + 1], next[k + 1], next[k]);
    });
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('sway', new THREE.Float32BufferAttribute(this.sways, 2));
    // What is solid comes first: leaves behind it are then never painted
    geometry.setIndex([...this.solid, ...this.leaves]);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
