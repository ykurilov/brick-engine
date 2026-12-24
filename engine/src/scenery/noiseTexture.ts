import * as THREE from 'three';
import { createSeededRandom } from './seededRandom';

const SIZE = 256;

/** Smooth noise that repeats without a seam every `cells` lattice steps. */
function createTileableNoise(cells: number, seed: number) {
  const random = createSeededRandom(seed);
  const lattice = Float32Array.from({ length: cells * cells }, () => random.next());
  const at = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = ease(x - x0);
    const fy = ease(y - y0);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Bright web between cells, the pattern sunlight draws on shallow water. */
function createCausticWeb(cells: number, seed: number) {
  const random = createSeededRandom(seed);
  const points = Array.from({ length: cells * cells }, () => [random.next(), random.next()]);
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let nearest = 9;
    let second = 9;
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const p = points[((cy + oy + cells) % cells) * cells + ((cx + ox + cells) % cells)];
        const d = Math.hypot(cx + ox + p[0] - x, cy + oy + p[1] - y);
        if (d < nearest) {
          second = nearest;
          nearest = d;
        } else if (d < second) {
          second = d;
        }
      }
    }
    return Math.max(0, 1 - (second - nearest) * 4.5);
  };
}

let shared: THREE.DataTexture | null = null;

/** Seamless texture for water, lava and surface grain: RG slope, B height, A caustic web. Mipmaps keep it calm far away. */
export function getNoiseTexture(): THREE.DataTexture {
  if (shared) return shared;
  const octaves = [
    { noise: createTileableNoise(6, 11), weight: 0.55 },
    { noise: createTileableNoise(13, 23), weight: 0.3 },
    { noise: createTileableNoise(29, 37), weight: 0.15 },
  ];
  const web = createCausticWeb(9, 51);
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      height[y * SIZE + x] = octaves.reduce(
        (sum, { noise, weight }) => sum + noise(x / SIZE, y / SIZE) * weight,
        0
      );
    }
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const i = y * SIZE + x;
      const right = height[y * SIZE + ((x + 1) % SIZE)];
      const down = height[((y + 1) % SIZE) * SIZE + x];
      data[i * 4] = byte(0.5 + (right - height[i]) * 9);
      data[i * 4 + 1] = byte(0.5 + (down - height[i]) * 9);
      data[i * 4 + 2] = byte(height[i]);
      data[i * 4 + 3] = byte(web(x / SIZE, y / SIZE));
    }
  }
  shared = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  shared.wrapS = THREE.RepeatWrapping;
  shared.wrapT = THREE.RepeatWrapping;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  return shared;
}
