import type { Rig } from 'blockrig';
import * as THREE from 'three';
import { outlineMaterial, outlineShifts } from './outline';

/** The whole body as one mesh with one texture, plus one outline: two draws instead of thirty. */
export interface FusedBody {
  skin: THREE.SkinnedMesh;
  outline: THREE.SkinnedMesh;
  dispose(): void;
}

type Bounds = { min: THREE.Vector3; max: THREE.Vector3 };

const ATLAS_WIDTH = 2048;
const ATLAS_HEIGHT = 1024;
/** Painted margin around each face in the atlas, so neighbours never bleed in from a distance. */
const MARGIN = 6;

/** Limbs are a touch thinner than the chest: equal faces on the same plane flicker. */
const LIMB_THICKNESS = 0.985;
const BLOCKY_LEG_THICKNESS = 0.97;
/** A straight leg goes up into the chest, so a leaning chest never opens a gap above it. */
const BLOCKY_LEG_EXTRA = 0.15;
/** There it is thinner than the chest, so its corners stay inside when the chest turns. */
const BLOCKY_LEG_TOP_DEPTH = 0.88;

const HINGES = [
  { joint: 'LowerArm', above: 'UpperArm' },
  { joint: 'LowerLeg', above: 'UpperLeg' },
];
const HINGE_SEGMENTS = 14;
const HINGE_THICKNESS = 0.975;
/** The hip turns sideways too: a thicker hinge would come out through the back of the hem. */
const HIP_THICKNESS = 0.93;
/** Share of the chest height, from where the waist begins, that bends between the hips and the chest. */
const WAIST_HEIGHT = 0.75;
/** Straight legs slide up into the chest; as high as they reach it stays on the hips, or they would look out. */
const BLOCKY_WAIST_FROM = 0.28;
const WAIST_ROWS = 6;
const WAIST_COLUMNS = 6;
/** The hips of a body without a part for them: a bone of their own, in the middle of the hem. */
export const BLOCKY_HIPS = 'Hips';

/** Ends of a part where another part continues it: no line is drawn across the limb there. */
const OPEN_ENDS: Record<string, OpenEnds> = {
  Torso: { bottom: true, hem: true },
  UpperTorso: { bottom: true },
  LowerTorso: { top: true, bottom: true, hem: true },
  UpperArm: { bottom: true },
  LowerArm: { top: true, bottom: true },
  Hand: { top: true },
  UpperLeg: { top: true, bottom: true },
  LowerLeg: { top: true, bottom: true },
  Foot: { top: true },
  Leg: { top: true },
};
const kindOf = (part: string) => part.replace(/^(Left|Right) ?/, '');
const isLimb = (part: string) => part !== kindOf(part);

/** Another bone that partly holds a piece: `share` of it, 0..1, at each height of the resting body. */
type SecondHold = { bone: number; share: (y: number) => number };

/** Collects pieces of different bones into one skinned geometry. */
class SkinnedPieces {
  private readonly geometries: { geometry: THREE.BufferGeometry; bone: number; second?: SecondHold }[] = [];

  add(geometry: THREE.BufferGeometry, bone: number, second?: SecondHold) {
    this.geometries.push({ geometry: geometry.index ? geometry.toNonIndexed() : geometry, bone, second });
  }

  build(): THREE.BufferGeometry {
    const total = this.geometries.reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count, 0);
    const position = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    const skinIndex = new Uint8Array(total * 4);
    const skinWeight = new Float32Array(total * 4);
    let at = 0;
    for (const { geometry, bone, second } of this.geometries) {
      const count = geometry.getAttribute('position').count;
      position.set(geometry.getAttribute('position').array, at * 3);
      normal.set(geometry.getAttribute('normal').array, at * 3);
      const pieceUv = geometry.getAttribute('uv');
      if (pieceUv) uv.set(pieceUv.array, at * 2);
      for (let i = at; i < at + count; i++) {
        skinIndex[i * 4] = bone;
        const share = second ? second.share(position[i * 3 + 1]) : 0;
        skinWeight[i * 4] = 1 - share;
        if (second) skinIndex[i * 4 + 1] = second.bone;
        skinWeight[i * 4 + 1] = share;
      }
      at += count;
      geometry.dispose();
    }
    const fused = new THREE.BufferGeometry();
    fused.setAttribute('position', new THREE.BufferAttribute(position, 3));
    fused.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    fused.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    fused.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    fused.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    return fused;
  }
}

/** One texture that receives the painted faces of all parts. */
class FaceAtlas {
  readonly texture: THREE.CanvasTexture;
  private readonly context: CanvasRenderingContext2D;
  private x = 0;
  private y = 0;
  private rowHeight = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_WIDTH;
    canvas.height = ATLAS_HEIGHT;
    this.context = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** Copies the face painted at `uvs` (a rectangle) of `source` and points `uvs` at the copy. */
  move(source: HTMLCanvasElement, uvs: Float32Array) {
    let [u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < uvs.length; i += 2) {
      u0 = Math.min(u0, uvs[i]);
      u1 = Math.max(u1, uvs[i]);
      v0 = Math.min(v0, uvs[i + 1]);
      v1 = Math.max(v1, uvs[i + 1]);
    }
    // One pixel in from the edge: the next face of the clothing sheet starts right there
    const sx = u0 * source.width + 1;
    const sy = v0 * source.height + 1;
    const sw = Math.max(1, (u1 - u0) * source.width - 2);
    const sh = Math.max(1, (v1 - v0) * source.height - 2);
    const w = Math.ceil(sw);
    const h = Math.ceil(sh);
    const full = { w: w + MARGIN * 2, h: h + MARGIN * 2 };
    if (this.x + full.w > ATLAS_WIDTH) {
      this.x = 0;
      this.y += this.rowHeight;
      this.rowHeight = 0;
    }
    const { x, y } = this;
    this.context.drawImage(source, sx, sy, sw, sh, x, y, full.w, full.h);
    this.context.drawImage(source, sx, sy, sw, sh, x + MARGIN, y + MARGIN, w, h);
    this.x += full.w;
    this.rowHeight = Math.max(this.rowHeight, full.h);
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] = (x + MARGIN + ((uvs[i] - u0) / (u1 - u0 || 1)) * w) / ATLAS_WIDTH;
      uvs[i + 1] = (y + MARGIN + ((uvs[i + 1] - v0) / (v1 - v0 || 1)) * h) / ATLAS_HEIGHT;
    }
  }
}

/** The line of a hem goes a little past it, down to the lines of the legs, which are narrower. */
type OpenEnds = { top?: boolean; bottom?: boolean; hem?: boolean };

/** Outline of a part whose open ends have no lid and are widened only sideways. */
function partOutline(part: THREE.BufferGeometry, { min, max }: Bounds, width: number, open: OpenEnds) {
  const position = part.getAttribute('position');
  const normal = part.getAttribute('normal');
  const shifts = outlineShifts(part, width);
  const keptPosition: number[] = [];
  const keptShift: number[] = [];
  const middle = new THREE.Vector3().addVectors(min, max).multiplyScalar(0.5);
  for (let i = 0; i < position.count; i++) {
    if (open.top && normal.getY(i) > 0.5) continue;
    if (open.bottom && normal.getY(i) < -0.5) continue;
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    keptPosition.push(x, y, z);
    // The same shift at the open ends of both neighbours, whatever their slopes, makes one line of the two
    if (y > middle.y ? open.top : open.bottom) {
      const past = open.hem && y < middle.y ? -width : 0;
      keptShift.push(Math.sign(x - middle.x) * width, past, Math.sign(z - middle.z) * width);
    } else keptShift.push(shifts[i * 3], shifts[i * 3 + 1], shifts[i * 3 + 2]);
  }
  const outline = new THREE.BufferGeometry();
  outline.setAttribute('position', new THREE.Float32BufferAttribute(keptPosition, 3));
  outline.setAttribute('normal', new THREE.Float32BufferAttribute(keptShift, 3));
  return outline;
}

/** Paint of the front (-1) or back (+1) face of a part: `across` runs along x, `up` along y, both 0..1. */
function facePaint(part: THREE.BufferGeometry, { min, max }: Bounds, side: 1 | -1) {
  const position = part.getAttribute('position');
  const normal = part.getAttribute('normal');
  const uv = part.getAttribute('uv');
  const corner = (right: boolean, top: boolean) => {
    for (let i = 0; i < position.count; i++) {
      if (normal.getZ(i) * side < 0.5) continue;
      if (position.getX(i) > (min.x + max.x) / 2 !== right) continue;
      if (position.getY(i) > (min.y + max.y) / 2 !== top) continue;
      return new THREE.Vector2(uv.getX(i), uv.getY(i));
    }
    return new THREE.Vector2();
  };
  const origin = corner(false, false);
  const alongX = corner(true, false).sub(origin);
  const alongY = corner(false, true).sub(origin);
  return (across: number, up: number) => origin.clone().addScaledVector(alongX, across).addScaledVector(alongY, up);
}

const shareOf = (v: number, from: number, to: number) => THREE.MathUtils.clamp((v - from) / (to - from), 0, 1);

/** Bounds of the upper (1) or the lower (-1) end of a part: a chest narrows to the waist. */
function endOf(part: THREE.BufferGeometry, up: 1 | -1): Bounds {
  const { min, max } = boundsOf(part);
  const position = part.getAttribute('position');
  const end = new THREE.Box3();
  for (let i = 0; i < position.count; i++) {
    if ((position.getY(i) - (min.y + max.y) / 2) * up > 0) end.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, i));
  }
  return end;
}

/**
 * Lids inside a joint take the colour of the faces next to them, the front half from the front and the back half from
 * the back: a bent joint would show them as pale lines.
 */
function withPaintedLids(part: THREE.BufferGeometry, { min, max }: Bounds, open: OpenEnds): THREE.BufferGeometry {
  const kept: Record<'position' | 'normal' | 'uv', number[]> = { position: [], normal: [], uv: [] };
  const sides = part.getAttribute('normal');
  for (let i = 0; i < sides.count; i++) {
    const up = sides.getY(i);
    if ((open.top && up > 0.5) || (open.bottom && up < -0.5)) continue;
    for (const name of ['position', 'normal', 'uv'] as const) {
      const from = part.getAttribute(name);
      for (let k = 0; k < from.itemSize; k++) kept[name].push(from.getComponent(i, k));
    }
  }
  const addLid = (up: 1 | -1, side: 1 | -1) => {
    const paint = facePaint(part, { min, max }, side);
    const y = up > 0 ? max.y : min.y;
    const end = endOf(part, up);
    const edge = side > 0 ? end.max.z : end.min.z;
    const corner = (across: number, z: number) => {
      kept.position.push(THREE.MathUtils.lerp(end.min.x, end.max.x, across), y, z);
      kept.normal.push(0, up, 0);
      kept.uv.push(...paint(across, up > 0 ? 0.96 : 0.04).toArray());
    };
    const square: [number, number][] = [[0, 0], [1, edge], [1, 0], [0, 0], [0, edge], [1, edge]];
    for (const [across, z] of up * side > 0 ? square.reverse() : square) corner(across, z);
  };
  for (const side of [1, -1] as const) {
    if (open.top) addLid(1, side);
    if (open.bottom) addLid(-1, side);
  }
  const painted = new THREE.BufferGeometry();
  painted.setAttribute('position', new THREE.Float32BufferAttribute(kept.position, 3));
  painted.setAttribute('normal', new THREE.Float32BufferAttribute(kept.normal, 3));
  painted.setAttribute('uv', new THREE.Float32BufferAttribute(kept.uv, 2));
  return painted;
}

/** Colours a hidden piece like the front or the back of the part it belongs to, at one height of it. */
function paintLikeNeighbour(piece: THREE.BufferGeometry, part: THREE.BufferGeometry, bounds: Bounds, up: number) {
  const position = piece.getAttribute('position');
  const uv = piece.getAttribute('uv');
  const back = facePaint(part, bounds, 1);
  const front = facePaint(part, bounds, -1);
  for (let i = 0; i < position.count; i += 3) {
    const paint = position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2) > 0 ? back : front;
    for (let k = i; k < i + 3; k++) {
      const { x, y } = paint(shareOf(position.getX(k), bounds.min.x, bounds.max.x), up);
      uv.setXY(k, x, y);
    }
  }
}

/** Rounds the outer corner that opens at an elbow, a knee or a hip when it bends; hidden while the limb is straight. */
function hinge(bounds: Bounds, height: number, upper: THREE.BufferGeometry, thickness = HINGE_THICKNESS): THREE.BufferGeometry {
  const radius = ((bounds.max.z - bounds.min.z) / 2) * thickness;
  const length = (bounds.max.x - bounds.min.x) * 0.975;
  const cylinder = new THREE.CylinderGeometry(radius, radius, length, HINGE_SEGMENTS).toNonIndexed();
  cylinder.rotateZ(Math.PI / 2);
  cylinder.translate((bounds.min.x + bounds.max.x) / 2, height, 0);

  const up = THREE.MathUtils.clamp((height - bounds.min.y) / (bounds.max.y - bounds.min.y), 0.04, 0.96);
  paintLikeNeighbour(cylinder, upper, bounds, up);
  return cylinder;
}

/** Outline of a hinge, widened only around the joint: the flat sides of the limb have their own line. */
function hingeOutline(round: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const outline = round.clone();
  const shifts = outlineShifts(round, width);
  for (let i = 0; i < shifts.length; i += 3) shifts[i] = 0;
  outline.setAttribute('normal', new THREE.BufferAttribute(shifts, 3));
  return outline;
}

/** Half of the width of the chest at its hem: some bodies are narrower there than at the hips. */
const waistOf = (chest: THREE.BufferGeometry) => endOf(chest, -1).max.x;

/** Cuts a piece off at both sides, so that it does not look out past the chest. */
function keepWithin(piece: THREE.BufferGeometry, halfWidth: number) {
  const position = piece.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setX(i, THREE.MathUtils.clamp(position.getX(i), -halfWidth, halfWidth));
}

type Cut = { axis: 'x' | 'y' | 'z'; level: number };

/** Corners of triangles one after another, all numbers of a corner together. */
interface Corners {
  data: Float32Array;
  /** Numbers in a corner. */
  size: number;
}

/** A triangle cut by a plane has at most four corners on one side of it. */
const MOST_CORNERS = 4;

/** Cuts the triangles along a plane, so that a flat side can bend there. The position comes first in every corner. */
function cutAt({ data, size }: Corners, { axis, level }: Cut): Corners {
  const place = 'xyz'.indexOf(axis);
  // Of a cut triangle come out three
  const kept = new Float32Array(data.length * 3);
  let length = 0;
  const cut = new Float64Array(MOST_CORNERS * size);
  for (let i = 0; i < data.length; i += size * 3) {
    const at = [data[i + place], data[i + size + place], data[i + size * 2 + place]];
    const isWhole = (at[0] >= level && at[1] >= level && at[2] >= level) || (at[0] <= level && at[1] <= level && at[2] <= level);
    if (isWhole) {
      kept.set(data.subarray(i, i + size * 3), length);
      length += size * 3;
      continue;
    }
    for (const side of [1, -1]) {
      let count = 0;
      for (let k = 0; k < 3; k += 1) {
        const next = (k + 1) % 3;
        if ((at[k] - level) * side >= 0) {
          for (let n = 0; n < size; n += 1) cut[count * size + n] = data[i + k * size + n];
          count += 1;
        }
        if ((at[k] - level) * (at[next] - level) < 0) {
          // Always from the lower one: both triangles of a side get exactly the same point
          const [low, high] = at[k] < at[next] ? [k, next] : [next, k];
          const t = (level - at[low]) / (at[high] - at[low]);
          for (let n = 0; n < size; n += 1) {
            const from = data[i + low * size + n];
            cut[count * size + n] = from + (data[i + high * size + n] - from) * t;
          }
          count += 1;
        }
      }
      for (let k = 2; k < count; k += 1) {
        for (const corner of [0, k - 1, k]) {
          for (let n = 0; n < size; n += 1) kept[length + n] = cut[corner * size + n];
          length += size;
        }
      }
    }
  }
  return { data: kept.slice(0, length), size };
}

/** Cuts the whole geometry along every plane in turn. */
function cutAlong(geometry: THREE.BufferGeometry, cuts: Cut[]): THREE.BufferGeometry {
  const names = Object.keys(geometry.attributes).sort((a, b) => Number(b === 'position') - Number(a === 'position'));
  const attributes = names.map((name) => geometry.getAttribute(name));
  const size = attributes.reduce((sum, { itemSize }) => sum + itemSize, 0);
  const { count } = attributes[0];
  const data = new Float32Array(count * size);
  let from = 0;
  for (const { array, itemSize } of attributes) {
    for (let i = 0; i < count; i += 1) for (let k = 0; k < itemSize; k += 1) data[i * size + from + k] = array[i * itemSize + k];
    from += itemSize;
  }
  const pieces = cuts.reduce(cutAt, { data, size });
  const result = new THREE.BufferGeometry();
  const corners = pieces.data.length / size;
  from = 0;
  attributes.forEach(({ itemSize }, n) => {
    const array = new Float32Array(corners * itemSize);
    for (let i = 0; i < corners; i += 1) for (let k = 0; k < itemSize; k += 1) array[i * itemSize + k] = pieces.data[i * size + from + k];
    result.setAttribute(names[n], new THREE.BufferAttribute(array, itemSize));
    from += itemSize;
  });
  geometry.dispose();
  return result;
}

/**
 * The lower part of the chest bends like a sleeve: its hem stays on the hips and higher up it follows the chest more
 * and more. Two stiff boxes would come apart on one side of the waist whenever the chest leans or turns.
 */
function bendingWaist({ min, max }: Bounds, hips: number, startsAt: number) {
  const from = THREE.MathUtils.lerp(min.y, max.y, startsAt);
  const height = Math.min((max.y - min.y) * WAIST_HEIGHT, max.y - from);
  const steps = (axis: Cut['axis'], from: number, size: number, count: number): Cut[] =>
    Array.from({ length: count }, (_, step) => ({ axis, level: from + (size * (step + 1)) / count }));
  // Rows alone would be long thin strips, and a turn would tear the print on them
  const cuts = [
    ...(startsAt > 0 ? [{ axis: 'y' as const, level: from }] : []),
    ...steps('y', from, height, WAIST_ROWS),
    ...steps('x', min.x, max.x - min.x, WAIST_COLUMNS).slice(0, -1),
    ...steps('z', min.z, max.z - min.z, WAIST_COLUMNS / 2).slice(0, -1),
  ];
  const hold: SecondHold = { bone: hips, share: (y) => 1 - THREE.MathUtils.smoothstep(y, from, from + height) };
  return { hold, cut: (geometry: THREE.BufferGeometry) => cutAlong(geometry, cuts) };
}

/** A thigh reaching up past its joint would swing out through the back of the hips. Above the joint it is only round. */
function endAtHip(thigh: THREE.BufferGeometry, hip: number) {
  const { min, max } = boundsOf(thigh);
  const position = thigh.getAttribute('position');
  for (let i = 0; i < position.count; i++) if (position.getY(i) > (min.y + max.y) / 2) position.setY(i, hip);
}

function boundsOf(geometry: THREE.BufferGeometry): Bounds {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return { min: min.clone(), max: max.clone() };
}

/**
 * Replaces the separate body parts of a freshly built rig (made with `outline: 0`) by one skinned mesh.
 * The head keeps its own mesh because its face changes; its outline joins the common one.
 */
export function fuseBody(rig: Rig, outlineWidth: number): FusedBody {
  const names = rig.body.parts.map((part) => part.bone);
  const bones: THREE.Object3D[] = names.map((name) => rig.bones[name]);
  const boneInverses = names.map((name) => rig.parts[name].matrix.clone());
  const blocky = rig.rigType === 'R6';
  const jointHeight = (name: string) => rig.body.bind.find((b) => b.name === name)!.pos[1];

  const hips = blocky ? names.length : names.indexOf('LowerTorso');
  if (blocky) {
    const drop = jointHeight('Torso') - jointHeight('Left Leg');
    const bone = new THREE.Bone();
    bone.position.y = -drop;
    rig.bones.Torso.add((rig.bones[BLOCKY_HIPS] = bone));
    bones.push(bone);
    boneInverses.push(rig.parts.Torso.matrix.clone().premultiply(new THREE.Matrix4().makeTranslation(0, drop, 0)));
  }
  const waist = blocky ? 0 : waistOf(rig.parts.UpperTorso.geometry);

  const atlas = new FaceAtlas();
  const skinPieces = new SkinnedPieces();
  const outlinePieces = new SkinnedPieces();
  const sheets = new Set<HTMLCanvasElement>();

  names.forEach((name, bone) => {
    const part = rig.parts[name];
    const painted = part.material as THREE.MeshStandardMaterial;
    const sheet = painted.map!.image as HTMLCanvasElement;
    sheets.add(sheet);

    const geometry = part.geometry.toNonIndexed();
    const uv = geometry.getAttribute('uv').array as Float32Array;
    for (let face = 0; face < 6; face++) atlas.move(sheet, uv.subarray(face * 12, face * 12 + 12));

    if (isLimb(name)) {
      const { min, max } = boundsOf(geometry);
      const thickness = blocky && name.endsWith('Leg') ? BLOCKY_LEG_THICKNESS : LIMB_THICKNESS;
      const x = (min.x + max.x) / 2;
      geometry.translate(-x, 0, 0).scale(thickness, 1, thickness).translate(x, 0, 0);
      if (blocky && name.endsWith('Leg')) {
        const position = geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) < (min.y + max.y) / 2) continue;
          position.setY(i, max.y + BLOCKY_LEG_EXTRA);
          position.setZ(i, position.getZ(i) * BLOCKY_LEG_TOP_DEPTH);
        }
      }
    }
    if (kindOf(name) === 'UpperLeg') endAtHip(geometry, jointHeight(name));
    const bounds = boundsOf(geometry);
    const open = OPEN_ENDS[kindOf(name)] ?? {};
    const bend = kindOf(name).endsWith('Torso') && bone !== hips ? bendingWaist(bounds, hips, blocky ? BLOCKY_WAIST_FROM : 0) : undefined;
    const outlined = partOutline(geometry, bounds, outlineWidth, open);
    outlinePieces.add(bend ? bend.cut(outlined) : outlined, bone, bend?.hold);
    if (kindOf(name) === 'UpperLeg') {
      const round = hinge(bounds, jointHeight(name), geometry, HIP_THICKNESS);
      keepWithin(round, waist * 0.97);
      outlinePieces.add(hingeOutline(round, outlineWidth), bone);
      skinPieces.add(round, bone);
    }
    for (const { joint, above } of HINGES) {
      if (kindOf(name) !== above) continue;
      const lower = name.replace(above, joint);
      const round = hinge(bounds, jointHeight(lower), geometry);
      outlinePieces.add(hingeOutline(round, outlineWidth), names.indexOf(lower));
      skinPieces.add(round, names.indexOf(lower));
    }
    const dressed = withPaintedLids(geometry, bounds, open);
    skinPieces.add(bend ? bend.cut(dressed) : dressed, bone, bend?.hold);
    geometry.dispose();
    part.removeFromParent();
    part.geometry.dispose();
    painted.map!.dispose();
    painted.dispose();
  });
  // The source sheets are done with; an emptied canvas gives its memory back at once
  for (const sheet of sheets) sheet.width = sheet.height = 0;

  const head = rig.parts.Head;
  const headOutline = head.geometry.clone();
  const headNormals = headOutline.getAttribute('normal').clone() as THREE.BufferAttribute;
  for (let i = 0; i < headNormals.array.length; i++) headNormals.array[i] *= outlineWidth;
  headOutline.setAttribute('normal', headNormals);
  outlinePieces.add(headOutline, bones.length);
  bones.push(rig.head);
  boneInverses.push(new THREE.Matrix4());

  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], boneInverses);
  const attach = (geometry: THREE.BufferGeometry, material: THREE.Material, name: string) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    rig.stage.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    // Arms and legs swing around this ball; measuring it anew for every pose would cost more than drawing
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rig.body.floor + 2.6, 0), 4.5);
    return mesh;
  };
  const skin = attach(
    skinPieces.build(),
    new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: 0.9 }),
    'body'
  );
  skin.castShadow = skin.receiveShadow = true;
  const outline = attach(outlinePieces.build(), outlineMaterial(), 'body-outline');

  return {
    skin,
    outline,
    dispose() {
      for (const mesh of [skin, outline]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      atlas.texture.dispose();
      skeleton.dispose();
    },
  };
}
