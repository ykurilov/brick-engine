import * as THREE from 'three';
import { createSeededRandom, type SeededRandom } from './seededRandom';

const SIZE = 512;
const HALF = SIZE / 2;
/** The smallest copy of the picture, for plants far away: in a smaller one neighbouring paints would run into each other. */
const SMALLEST_SIZE = 16;
/** Leaves end where the picture is less opaque than this. */
export const LEAF_EDGE = 0.45;

export type PlantPaint = 'leaves' | 'needles' | 'bark' | 'plain';

/** Left, bottom, width and height of every paint in the picture. */
export const PLANT_PAINTS: Record<PlantPaint, [number, number, number, number]> = {
  leaves: [0.004, 0.504, 0.492, 0.492],
  needles: [0.504, 0.504, 0.492, 0.492],
  bark: [0.03, 0.03, 0.44, 0.44],
  plain: [0.65, 0.15, 0.2, 0.2],
};

let shared: THREE.DataTexture | null = null;

/** Leaves, fir twigs and bark, drawn in shades of grey: the colour comes from the plant. */
export function getPlantPaints(): THREE.DataTexture {
  if (shared) return shared;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const random = createSeededRandom(5);
  const inside = (x: number, y: number, draw: () => void) => {
    pen.save();
    pen.beginPath();
    pen.rect(x, y, HALF, HALF);
    pen.clip();
    pen.translate(x, y);
    draw();
    pen.restore();
  };
  inside(0, 0, () => drawLeaves(pen, random));
  inside(HALF, 0, () => drawNeedles(pen, random));
  inside(0, HALF, () => drawBark(pen, random));
  inside(HALF, HALF, () => {
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, HALF, HALF);
  });

  const mipmaps = smallerCopies(pen.getImageData(0, 0, SIZE, SIZE).data);
  shared = new THREE.DataTexture(mipmaps[0].data, SIZE, SIZE, THREE.RGBAFormat);
  shared.mipmaps = mipmaps;
  shared.generateMipmaps = false;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.anisotropy = 2;
  shared.needsUpdate = true;
  return shared;
}

type Pen = CanvasRenderingContext2D;

const grey = (value: number, warmth = 0) => {
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${byte(value + warmth)}, ${byte(value)}, ${byte(value - warmth)})`;
};

/** One leaf from its stalk towards `angle` (0 is up), dark at the stalk, one half lighter than the other. */
function leaf(pen: Pen, x: number, y: number, angle: number, long: number, wide: number, light: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  for (const side of [-1, 1]) {
    const paint = pen.createLinearGradient(0, 0, 0, -long);
    const tone = light * (side > 0 ? 1 : 0.9);
    paint.addColorStop(0, grey(tone * 0.62));
    paint.addColorStop(0.55, grey(tone * 0.9, 0.01));
    paint.addColorStop(1, grey(tone * 1.04, 0.035));
    pen.fillStyle = paint;
    pen.beginPath();
    pen.moveTo(-side * 0.8, 0);
    pen.bezierCurveTo(side * wide * 0.75, -long * 0.12, side * wide * 0.72, -long * 0.72, 0, -long);
    pen.lineTo(-side * 0.8, 0);
    pen.fill();
  }
  pen.restore();
}

/** A bunch of leaves growing from the middle of the lower edge upwards and aside. */
function drawLeaves(pen: Pen, random: SeededRandom) {
  const rows = [
    { count: 7, spread: 1.75, from: 118, long: 82, light: 0.72 },
    { count: 6, spread: 1.45, from: 84, long: 84, light: 0.82 },
    { count: 5, spread: 1.2, from: 48, long: 84, light: 0.91 },
    { count: 3, spread: 0.75, from: 18, long: 84, light: 0.99 },
  ];
  for (const { count, spread, from, long, light } of rows) {
    const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => Math.abs(b - (count - 1) / 2) - Math.abs(a - (count - 1) / 2));
    for (const i of order) {
      const angle = ((i / (count - 1)) * 2 - 1) * spread + random.range(-0.1, 0.1);
      leaf(pen, 128 + Math.sin(angle) * from, 212 - Math.cos(angle) * from, angle, long * random.range(0.92, 1.05), 54, light * random.range(0.95, 1.03));
    }
  }
}

/** A flat fir twig: its foot at the bottom, needles along the stem and along the side shoots. */
function drawNeedles(pen: Pen, random: SeededRandom) {
  const shoot = (x: number, y: number, angle: number, long: number, needle: number, light: number) => {
    const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
    const steps = Math.round(long / 6.5);
    for (let i = 0; i <= steps; i += 1) {
      const share = i / steps;
      for (const side of [-1, 1]) {
        const size = needle * (1 - share * 0.45) * random.range(0.9, 1.1);
        leaf(pen, x + dx * long * share, y + dy * long * share, angle + side * (1.05 - share * 0.75), size, 11, light * (0.8 + share * 0.22));
      }
    }
    leaf(pen, x + dx * long, y + dy * long, angle, needle * 0.7, 11, light * 1.04);
  };
  for (let i = 0; i < 6; i += 1) {
    const share = i / 6;
    for (const side of [-1, 1]) {
      shoot(128, 244 - share * 165, side * (1.02 - share * 0.42), 104 * (1 - share * 0.55), 34, 0.8 + share * 0.1);
    }
  }
  shoot(128, 250, 0, 206, 36, 0.98);
}

/** Broad soft furrows along the trunk. */
function drawBark(pen: Pen, random: SeededRandom) {
  pen.fillStyle = grey(0.84);
  pen.fillRect(0, 0, HALF, HALF);
  for (let i = 0; i < 46; i += 1) {
    const x = (i / 46) * HALF + random.range(-4, 4);
    const y = random.range(-40, HALF);
    const long = random.range(50, 150);
    const wide = random.range(3, 8);
    pen.fillStyle = grey(i % 3 === 0 ? random.range(0.92, 1) : random.range(0.56, 0.74), 0.015);
    pen.beginPath();
    pen.moveTo(x, y);
    pen.bezierCurveTo(x + wide, y + long * 0.3, x + wide, y + long * 0.7, x + random.range(-3, 3), y + long);
    pen.bezierCurveTo(x - wide, y + long * 0.7, x - wide, y + long * 0.3, x, y);
    pen.fill();
  }
}

interface Copy {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

/** Halves the picture again and again. An ordinary halving eats thin leaves, so crowns would go bald and twinkle far away: here they keep their area. */
function smallerCopies(canvasPixels: Uint8ClampedArray): Copy[] {
  let size = SIZE;
  let pixels = new Float32Array(size * size * 4);
  // Rows of a canvas go down, rows of a texture go up
  for (let y = 0; y < size; y += 1) {
    pixels.set(canvasPixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
  }
  for (let i = 0; i < pixels.length; i += 4) {
    // The colour under a see-through place shows at the edges
    if (pixels[i + 3] < 8) pixels.set([200, 200, 200], i);
  }
  const wanted = [0, 1].map((column) => shareOfLeaves(pixels, size, column, 1));
  const copies = [toBytes(pixels, size)];
  while (size > SMALLEST_SIZE) {
    pixels = halved(pixels, size);
    size /= 2;
    const boosts = wanted.map((share, column) => {
      let [low, high] = [0.5, 6];
      for (let i = 0; i < 12; i += 1) {
        const middle = (low + high) / 2;
        if (shareOfLeaves(pixels, size, column, middle) < share) low = middle;
        else high = middle;
      }
      return high;
    });
    const copy = pixels.slice();
    for (let y = size / 2; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) copy[(y * size + x) * 4 + 3] *= boosts[x < size / 2 ? 0 : 1];
    }
    copies.push(toBytes(copy, size));
  }
  return copies;
}

/** Of a quarter of the upper half: the part that stays when its opacity is multiplied by `boost`. */
function shareOfLeaves(pixels: Float32Array, size: number, column: number, boost: number) {
  const half = size / 2;
  let count = 0;
  for (let y = half; y < size; y += 1) {
    for (let x = column * half; x < (column + 1) * half; x += 1) {
      if (pixels[(y * size + x) * 4 + 3] * boost > LEAF_EDGE * 255) count += 1;
    }
  }
  return count / (half * half);
}

function halved(pixels: Float32Array, size: number) {
  const half = size / 2;
  const result = new Float32Array(half * half * 4);
  for (let y = 0; y < half; y += 1) {
    for (let x = 0; x < half; x += 1) {
      const to = (y * half + x) * 4;
      // Four neighbours: two in this row and two in the next one
      const i = (y * 2 * size + x * 2) * 4;
      const j = i + size * 4;
      const [a, b, c, d] = [pixels[i + 3], pixels[i + 7], pixels[j + 3], pixels[j + 7]];
      const opacity = a + b + c + d;
      for (let k = 0; k < 3; k += 1) {
        result[to + k] = opacity
          ? pixels[i + k] * (a / opacity) + pixels[i + 4 + k] * (b / opacity) + pixels[j + k] * (c / opacity) + pixels[j + 4 + k] * (d / opacity)
          : pixels[i + k] * 0.25 + pixels[i + 4 + k] * 0.25 + pixels[j + k] * 0.25 + pixels[j + 4 + k] * 0.25;
      }
      result[to + 3] = opacity / 4;
    }
  }
  return result;
}

function toBytes(pixels: Float32Array, size: number): Copy {
  const data = new Uint8Array(pixels.length);
  for (let i = 0; i < pixels.length; i += 1) data[i] = Math.min(255, Math.round(pixels[i]));
  return { data, width: size, height: size };
}
