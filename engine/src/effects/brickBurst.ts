type Range = readonly [number, number];

export interface BurstRecipe {
  count: number;
  colors: readonly string[];
  /** Edge of a cube, world units. */
  size: Range;
  /** Seconds. */
  life: Range;
  /** Speed away from the middle, over the floor. */
  outward: Range;
  upward: Range;
  /** How far from the middle a brick starts. */
  radius: number;
  gravity: number;
  /** Share of speed lost per second. */
  drag: number;
  /** Height to width: above 1 is a streak. */
  stretch?: number;
  /** Bricks lie down on the floor they came from instead of falling through. */
  staysAboveFloor?: boolean;
}

const dust: BurstRecipe = {
  count: 6,
  colors: ['#ffffff', '#eef6ff', '#dfeaf5'],
  size: [0.07, 0.15],
  life: [0.28, 0.5],
  outward: [0.8, 1.9],
  upward: [0.3, 1.1],
  radius: 0.22,
  gravity: 1.5,
  drag: 4.5,
  staysAboveFloor: true,
};

const CONFETTI_COLORS = ['#ef3b36', '#ff8a1f', '#ffcf26', '#35b84b', '#1f8df0', '#9a4df0', '#ff4fa0'];

const confetti: BurstRecipe = {
  count: 70,
  colors: CONFETTI_COLORS,
  size: [0.09, 0.17],
  life: [1.3, 2.2],
  outward: [1, 4.2],
  upward: [4.5, 9],
  radius: 0.4,
  gravity: 9,
  drag: 0.9,
  stretch: 0.5,
};

export const BURSTS = {
  jump: dust,
  land: { ...dust, count: 11, outward: [1.4, 2.8] },
  step: { ...dust, count: 2, size: [0.06, 0.11], outward: [0.2, 0.7], radius: 0.12 },
  bounce: { ...dust, count: 12, colors: ['#ffcf26', '#ff8a1f', '#ffffff'], outward: [1.6, 3], upward: [1, 3.4] },
  appear: { ...dust, count: 14, colors: ['#1f8df0', '#7cc8ff', '#ffffff'], radius: 0.4, upward: [1.4, 3.6], life: [0.4, 0.7] },
  plunge: {
    count: 1,
    colors: ['#ffffff'],
    size: [0.03, 0.045],
    life: [0.25, 0.4],
    outward: [0, 0.2],
    upward: [-2, 0],
    radius: 0.75,
    gravity: 0,
    drag: 0,
    stretch: 16,
  },
  sparkle: {
    count: 10,
    colors: ['#ffcf26', '#ffb300', '#fff2a8'],
    size: [0.06, 0.12],
    life: [0.35, 0.6],
    outward: [1.2, 2.6],
    upward: [0.8, 3.4],
    radius: 0.15,
    gravity: 7,
    drag: 1.5,
  },
  confetti,
  bigConfetti: { ...confetti, count: 160, outward: [1.5, 7], upward: [6, 12], life: [1.8, 3], radius: 1.6 },
} satisfies Record<string, BurstRecipe>;

export interface Brick {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  /** Radians, the same for every axis up to a factor. */
  tumble: number;
}

const between = ([lo, hi]: Range) => lo + Math.random() * (hi - lo);
const GROWS_IN = 0.06;
const SHRINKS_FROM = 0.55;

/** A fixed number of flying bricks: when all are in the air, the oldest give way to the new ones. */
export class BrickBursts {
  private readonly bricks;
  private next = 0;

  constructor(readonly capacity: number) {
    this.bricks = Array.from({ length: capacity }, () => ({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      age: 0, life: 0, size: 0, spin: 0, stretch: 1, gravity: 0, drag: 0, floor: -Infinity,
    }));
  }

  /** `paint` learns the colour of every new brick by its place in the pool. */
  throwUp(recipe: BurstRecipe, x: number, y: number, z: number, strength: number, paint: (index: number, color: string) => void) {
    const count = Math.max(1, Math.round(recipe.count * strength));
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i += 1) {
      const index = this.next;
      this.next = (this.next + 1) % this.capacity;
      const angle = turn + ((i + Math.random() * 0.7) / count) * Math.PI * 2;
      const push = between(recipe.outward);
      const stretch = recipe.stretch ?? 1;
      const size = between(recipe.size);
      Object.assign(this.bricks[index], {
        x: x + Math.cos(angle) * recipe.radius,
        y: y + size / 2,
        z: z + Math.sin(angle) * recipe.radius,
        vx: Math.cos(angle) * push,
        vy: between(recipe.upward),
        vz: Math.sin(angle) * push,
        age: 0,
        life: between(recipe.life),
        size,
        spin: stretch > 1 ? 0 : (Math.random() - 0.5) * 18,
        stretch,
        gravity: recipe.gravity,
        drag: recipe.drag,
        floor: recipe.staysAboveFloor ? y + size / 2 : -Infinity,
      });
      paint(index, recipe.colors[Math.floor(Math.random() * recipe.colors.length)]);
    }
  }

  /** Moves everything and shows every brick, a landed or worn out one with zero size. Returns how many fly. */
  update(dt: number, show: (index: number, brick: Brick) => void) {
    let flying = 0;
    this.bricks.forEach((b, index) => {
      if (b.life === 0) return;
      b.age += dt;
      if (b.age >= b.life) {
        b.life = 0;
        show(index, { x: b.x, y: b.y, z: b.z, width: 0, height: 0, tumble: 0 });
        return;
      }
      flying += 1;
      const slowed = Math.exp(-b.drag * dt);
      b.vx *= slowed;
      b.vz *= slowed;
      b.vy = b.vy * slowed - b.gravity * dt;
      b.x += b.vx * dt;
      b.y = Math.max(b.y + b.vy * dt, b.floor);
      b.z += b.vz * dt;
      const left = 1 - b.age / b.life;
      const width = b.size * Math.min(1, b.age / GROWS_IN, left / (1 - SHRINKS_FROM));
      show(index, { x: b.x, y: b.y, z: b.z, width, height: width * b.stretch, tumble: b.spin * b.age });
    });
    return flying;
  }
}
