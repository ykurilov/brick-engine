import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, type CharacterPose } from '../../character/look';
import { CharacterMotion } from '../../character/motion/characterMotion';
import { decor } from '../../decor';
import type { Prop, SceneCharacter, SceneDescription } from '../sceneDescription';
import { getSceneModel } from '../sceneModel';
import { getLand } from '../land';
import { Strollers, type HeroPlace, type Stroller } from './strollers';
import { WalkableGround } from './walkableGround';

const DT = 1 / 60;
const BODY = 0.4;
const HERO_BODY = 0.3;
const FAR_HERO: HeroPlace = { position: { x: 500, z: 500 }, soles: 1.12 };

const someone = (id: string, x: number, z: number, radius: number, pose: CharacterPose = 'idle', y = 1): SceneCharacter => ({
  id, name: id, position: [x, y, z], heading: 0, pose, look: DEFAULT_LOOK, stroll: { radius },
});
const meadow = (changes: Partial<SceneDescription> = {}): SceneDescription => ({
  spawn: { position: [0, 2.2, 100], heading: 0 },
  platforms: [
    { id: 'meadow', position: [0, 0, 0], size: [20, 2, 20], color: '#4caf50' },
    { id: 'start', position: [0, 0, 100], size: [4, 2, 4], color: '#4caf50' },
  ],
  ...changes,
});

/** A square crowded with things and people. */
const TOWN = meadow({
  spawn: { position: [0, 2.2, 9], heading: Math.PI },
  platforms: [
    { id: 'west', position: [-7, 0, 0], size: [14, 2, 28], color: '#7ccf5c' },
    { id: 'east', position: [7, 0, 0], size: [14, 2, 28], color: '#7ccf5c' },
    { id: 'step', position: [0, 1, -12], size: [8, 2, 3], color: '#e3d3ae' },
  ],
  movingPlatforms: [{ id: 'ferry', position: [0, 0.6, 17], size: [5, 0.8, 3], color: '#e0a526', axis: 'z', amplitude: 1, speed: 0.5 }],
  springs: [{ id: 'spring', position: [11, 1, 11] }],
  lava: [{ id: 'lava', position: [-11, 1.25, 11], size: [2, 0.5, 2] }],
  saws: [{ id: 'saw', position: [8, 1.6, -11], amplitude: 2, speed: 1 }],
  spinners: [{ id: 'spinner', position: [-9, 1.55, -10], length: 5, speed: 1, color: '#2196f3' }],
  gardens: [{ position: [-10, 1, 4], trees: [[0, 0, 1]], bushes: [[2, 1]], flowers: [[-1, -2]] }],
  props: [
    decor.fountain([0, 1, 2.5]),
    decor.house([-9, 1, -2.5]),
    decor.marketStall([9, 1, 0], { turn: 270 }),
    decor.lamp([-4.6, 1, -0.4]),
    decor.lamp([4.6, 1, 5.4]),
    decor.bench([4.6, 1, 2.5], { turn: 90 }),
    decor.well([-5.5, 1, 9.5]),
  ],
  characters: [
    someone('anna', 3.5, 6.2, 12, 'wave'),
    someone('mitya', -4, 6, 10),
    someone('boris', 0, -4, 12, 'dance'),
    someone('vera', 5, -4, 9),
    someone('gleb', -3, -6, 8, 'walk'),
    someone('dina', 6, 9, 7),
    someone('egor', -7, 7.5, 6),
    someone('zoya', 10, 6, 8),
    { ...someone('guard', 1.5, -8, 2), stroll: undefined },
  ],
});

const between = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const toBox = (x: number, z: number, cx: number, cz: number, halfX: number, halfZ: number) =>
  Math.hypot(Math.max(0, Math.abs(x - cx) - halfX), Math.max(0, Math.abs(z - cz) - halfZ));

/** Without what lies on the ground or hangs over the head. */
const solidsInTheWay = new Map<SceneDescription, ReturnType<typeof getSceneModel>['solids']>();
function solidsOf(scene: SceneDescription) {
  if (!solidsInTheWay.has(scene)) {
    solidsInTheWay.set(
      scene,
      getSceneModel(scene).solids.filter(({ position, halfSize }) => position[1] + halfSize[1] > 1.15 && position[1] - halfSize[1] < 3.25)
    );
  }
  return solidsInTheWay.get(scene)!;
}

/** How deep somebody is in things of the town, or null. Counted without anything the strollers use themselves. */
function clashOf({ x, z }: Stroller, scene: SceneDescription): string | null {
  for (const { position, halfSize } of solidsOf(scene)) {
    if (toBox(x, z, position[0], position[2], halfSize[0], halfSize[2]) < BODY) return `предмет ${position}`;
  }
  for (const { position, halfSize } of [{ position: [0, 1, -12], halfSize: [4, 1, 1.5] }]) {
    if (toBox(x, z, position[0], position[2], halfSize[0], halfSize[2]) < BODY) return 'ступень';
  }
  if (Math.abs(x) > 14 - 0.3 || Math.abs(z) > 14 - 0.3) return 'край';
  if (Math.hypot(x - 11, z - 11) < 1.34 + 0.3) return 'пружина';
  if (toBox(x, z, -11, 11, 1, 1) < BODY) return 'лава';
  if (toBox(x, z, 8, -11, 3, 0.2) < BODY) return 'пила';
  if (Math.hypot(x + 9, z + 10) < 2.5 + BODY) return 'вертушка';
  if (Math.hypot(x - 1.5, z + 8) < BODY * 2) return 'сосед, который стоит';
  return null;
}

const run = (strollers: Strollers, seconds: number, each: (t: number) => void = () => {}, hero = FAR_HERO, dt = DT) => {
  for (let t = 0; t < seconds; t += dt) {
    strollers.update(dt, hero);
    each(t);
  }
};
const isWalking = (s: Stroller) => s.motion.speed > 0.3 && s.motion.travelled.ahead > 0;
const runUntil = (strollers: Strollers, isReached: () => boolean) => {
  for (let t = 0; !isReached(); t += DT) {
    if (t > 60) throw new Error('За минуту не дождались');
    strollers.update(DT, FAR_HERO);
  }
};

describe('Strollers', () => {
  it('walk about a crowded square for twenty minutes and touch nothing and nobody', () => {
    const strollers = new Strollers(TOWN);
    const { all } = strollers;
    const clashes = new Set<string>();
    const seen = all.map((s) => ({ way: 0, x: s.x, z: s.z, restingFor: 0, longestRest: 0, stops: 0, places: new Set<string>() }));
    run(strollers, 20 * 60, () => {
      all.forEach((s, i) => {
        const past = seen[i];
        const step = between(s, past);
        if (step > 2 * DT) clashes.add(`${s.def.id}: скачок ${step}`);
        past.way += step;
        if (step > 1e-4) {
          if (past.restingFor > 1) past.stops += 1;
          past.restingFor = 0;
        } else past.restingFor += DT;
        past.longestRest = Math.max(past.longestRest, past.restingFor);
        past.places.add(`${Math.round(s.x / 2)},${Math.round(s.z / 2)}`);
        [past.x, past.z] = [s.x, s.z];
        const clash = clashOf(s, TOWN);
        if (clash) clashes.add(`${s.def.id}: ${clash}`);
        if (Math.hypot(s.x - s.def.position[0], s.z - s.def.position[2]) > s.def.stroll!.radius + 0.3) clashes.add(`${s.def.id}: далеко`);
        for (const other of all.slice(i + 1)) if (between(s, other) < 1.1) clashes.add(`${s.def.id} и ${other.def.id}`);
      });
    });
    expect([...clashes]).toEqual([]);
    for (const { way, longestRest, stops, places } of seen) {
      expect(way).toBeGreaterThan(20 * 60 * 0.25);
      expect(longestRest).toBeLessThan(40);
      expect(stops).toBeGreaterThan(40);
      expect(places.size).toBeGreaterThan(8);
    }
  }, 30_000);

  it('turn, speed up and stop smoothly, and the feet do not slide', () => {
    const strollers = new Strollers(TOWN);
    const leg = 0.72;
    const people = strollers.all
      .filter(({ def }) => def.pose !== 'walk')
      .map((s) => ({ s, figure: new CharacterMotion({ legLength: leg, hasElbows: true }), speed: 0, heading: s.heading, feet: {} as Record<string, [number, number] | null> }));
    const slips: number[] = [];
    run(strollers, 180, () => {
      for (const person of people) {
        const { s, figure, feet } = person;
        expect(Math.abs(s.motion.speed - person.speed)).toBeLessThan(9 * DT);
        const turned = Math.atan2(Math.sin(s.heading - person.heading), Math.cos(s.heading - person.heading));
        expect(Math.abs(turned)).toBeLessThan(4 * DT);
        [person.speed, person.heading] = [s.motion.speed, s.heading];
        const pose = figure.update(DT, s.motion);
        const [fx, fz] = [Math.sin(s.heading), Math.cos(s.heading)];
        for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
          const ahead = pose[`footAhead${side}`] * leg;
          const right = sign * (0.25 + pose[`legSpread${side}`]) * leg;
          const foot: [number, number] = [s.x + fx * ahead - fz * right, s.z + fz * ahead + fx * right];
          const down = pose[`footLift${side}`] < 0.02;
          const before = feet[side];
          if (down && before && s.motion.emote === 'none') slips.push(Math.hypot(foot[0] - before[0], foot[1] - before[1]) / DT);
          feet[side] = down ? foot : null;
        }
      }
    });
    expect(slips.length).toBeGreaterThan(1000);
    expect(slips.reduce((sum, slip) => sum + slip, 0) / slips.length).toBeLessThan(0.1);
  });

  it('look where they go', () => {
    const strollers = new Strollers(TOWN);
    let [ahead, aside] = [0, 0];
    run(strollers, 120, () => {
      for (const s of strollers.all) {
        if (s.def.pose === 'walk' || !isWalking(s)) continue;
        ahead += s.motion.travelled.ahead;
        aside += Math.abs(s.motion.travelled.right);
      }
    });
    expect(ahead).toBeGreaterThan(50);
    expect(aside).toBeLessThan(ahead * 0.15);
  });

  it('take their pose at the stops only', () => {
    const strollers = new Strollers(meadow({ characters: [someone('a', -5, 0, 4, 'dance'), someone('b', 5, 0, 4, 'wave')] }));
    const emotes = new Set<string>();
    run(strollers, 60, () => {
      for (const s of strollers.all) {
        if (s.motion.emote === 'none') continue;
        emotes.add(s.motion.emote);
        expect(s.motion.speed).toBe(0);
      }
    });
    expect([...emotes].sort()).toEqual(['dance', 'wave']);
  });

  it('do not walk in step with each other', () => {
    const strollers = new Strollers(meadow({ characters: [-6, 0, 6].map((x, i) => someone(`n${i}`, x, 0, 3)) }));
    let [together, apart] = [0, 0];
    run(strollers, 300, () => {
      const walking = strollers.all.filter(isWalking).length;
      if (walking === 0 || walking === 3) together += 1;
      else apart += 1;
    });
    expect(apart).toBeGreaterThan(together * 0.5);
  });

  it('go around drawn things without solids and over flat ones', () => {
    const drawn = (height: number): Prop => ({
      position: [0, 1, 0],
      draw: (blocks) => blocks.box([0, height / 2, 0], [2, height, 19.9], { color: '#ffffff' }),
    });
    const crossings = (height: number) => {
      const strollers = new Strollers(meadow({ props: [drawn(height)], characters: [someone('a', -4, 0, 9)] }));
      let inside = 0;
      run(strollers, 300, () => (inside += Math.abs(strollers.all[0].x) < 1.3 ? 1 : 0));
      return inside;
    };
    expect(crossings(0.8)).toBe(0);
    expect(crossings(0.05)).toBeGreaterThan(0);
  });

  it('get out from beside a wall where the author has put them', () => {
    const scene = meadow({ props: [decor.house([0, 1, 0])], characters: [someone('a', 0, 3.8, 6)] });
    const strollers = new Strollers(scene);
    const [a] = strollers.all;
    let furthest = 0;
    run(strollers, 120, () => {
      furthest = Math.max(furthest, Math.hypot(a.x, a.z - 3.8));
      expect(clashOf(a, scene)?.startsWith('предмет') ?? false).toBe(false);
    });
    expect(furthest).toBeGreaterThan(2);
  });

  it('stroll about a small place too', () => {
    const hill = { id: 'hill', position: [0, 0, 0] as [number, number, number], size: [8, 2, 4] as [number, number, number], color: '#4caf50' };
    const strollers = new Strollers(
      meadow({ platforms: [hill, meadow().platforms[1]], props: [decor.bench([-2.2, 1, 0]), decor.lamp([3, 1, 0.5])], characters: [someone('a', 1.5, -0.5, 4)] })
    );
    let way = 0;
    let last = { x: 1.5, z: -0.5 };
    run(strollers, 300, () => {
      way += between(strollers.all[0], last);
      last = { x: strollers.all[0].x, z: strollers.all[0].z };
    });
    expect(way).toBeGreaterThan(20);
  });

  describe('and the hero', () => {
    const lane = (radius = 8) =>
      meadow({
        platforms: [{ id: 'lane', position: [0, 0, 0], size: [20, 2, 5], color: '#4caf50' }, meadow().platforms[1]],
        characters: [someone('a', 0, 0, radius)],
      });

    it('never walk into a hero that stands in the way, and find a way around', () => {
      const strollers = new Strollers(lane());
      const [a] = strollers.all;
      const hero = { position: { x: 500, z: 0 }, soles: 1.12 };
      let nearest = Infinity;
      const sides = new Set<number>();
      let blockedAt = 0;
      run(strollers, 600, (t) => {
        if (isWalking(a) && a.motion.speed > 1 && t - blockedAt > 12) {
          // Steps right in front of the walker
          hero.position.x = a.x + Math.sin(a.heading) * 1.3;
          hero.position.z = a.z + Math.cos(a.heading) * 1.3;
          blockedAt = t;
        }
        nearest = Math.min(nearest, between(a, hero.position));
        sides.add(Math.sign(a.x - hero.position.x));
      }, hero);
      expect(nearest).toBeGreaterThan(BODY + HERO_BODY);
      expect(sides.has(1) && sides.has(-1)).toBe(true);
    });

    it('make way when the hero pushes against them', () => {
      const strollers = new Strollers(lane());
      const [a] = strollers.all;
      const hero = { position: { x: 0, z: 0 }, soles: 1.12 };
      run(strollers, 300, () => {}, FAR_HERO);
      runUntil(strollers, () => a.motion.speed === 0);
      hero.position = { x: a.x + 0.72, z: a.z };
      run(strollers, 3, () => expect(between(a, hero.position)).toBeGreaterThan(0.7), hero);
      expect(between(a, hero.position)).toBeGreaterThan(1.1);
    });

    it('stand still while the hero is on the head, and go on afterwards', () => {
      const strollers = new Strollers(lane());
      const [a] = strollers.all;
      const hero = { position: { x: 0, z: 0 }, soles: 2.9 };
      runUntil(strollers, () => isWalking(a));
      hero.position = { x: a.x, z: a.z };
      run(strollers, 1, () => {}, hero);
      const { x, z } = a;
      run(strollers, 60, () => {}, hero);
      expect([a.x, a.z]).toEqual([x, z]);
      run(strollers, 60);
      expect(between(a, { x, z })).toBeGreaterThan(0.01);
    });
  });

  it('outlive slow frames and a sleeping tab', () => {
    const strollers = new Strollers(TOWN);
    const frames = [1 / 144, 0.4, 1 / 30, 90, 0, 1 / 20, 0.0001];
    const clashes = new Set<string>();
    for (let i = 0; i < 40000; i += 1) {
      const before = strollers.all.map(({ x, z }) => ({ x, z }));
      strollers.update(frames[i % frames.length], FAR_HERO);
      strollers.all.forEach((s, k) => {
        if (between(s, before[k]) > 0.2) clashes.add(`${s.def.id}: скачок`);
        const clash = clashOf(s, TOWN);
        if (clash) clashes.add(`${s.def.id}: ${clash}`);
      });
    }
    expect([...clashes]).toEqual([]);
  });

  it('stand while the world is paused and go on from the same place', () => {
    const strollers = new Strollers(TOWN);
    const isOnTheWay = (s: Stroller) => s.def.pose !== 'walk' && isWalking(s);
    runUntil(strollers, () => strollers.all.some(isOnTheWay));
    const walker = strollers.all.find(isOnTheWay)!;
    const { x, z } = walker;
    strollers.pause();
    expect(walker.motion.speed).toBe(0);
    expect(walker.motion.travelled).toEqual({ ahead: 0, right: 0, turn: 0 });
    strollers.update(DT, FAR_HERO);
    expect(between(walker, { x, z })).toBeLessThan(0.01);
    run(strollers, 2);
    expect(between(walker, { x, z })).toBeGreaterThan(0.3);
  });

  it('go around hills and slopes', () => {
    const scene = meadow({
      platforms: [
        { id: 'meadow', position: [0, 0, 0], size: [24, 2, 24], color: '#4caf50' },
        { id: 'terrace', position: [0, 1, -10], size: [8, 4, 4], color: '#4caf50' },
        { id: 'start', position: [0, 0, 100], size: [4, 2, 4], color: '#4caf50' },
      ],
      hills: [{ position: [3, 1, 3], size: [8, 1.5, 8] }],
      slopes: [{ from: [0, 1, -3], to: [0, 3, -8], width: 3 }],
      characters: [someone('anna', -3, 3, 11), someone('boris', 8, -1, 11)],
    });
    const { all } = new Strollers(scene);
    expect(all).toHaveLength(2);
    for (const { ground, def } of all.map((stroller) => ({ ground: new WalkableGround(scene, stroller.def, stroller.def.stroll!.radius), def: stroller.def }))) {
      expect(ground.isSpacious, def.id).toBe(true);
      ground.reachable.forEach((isReachable, cell) => {
        if (!isReachable) return;
        const [x, z] = [ground.xOf(cell), ground.zOf(cell)];
        expect(getLand(scene).groundAt([x, 9, z])!).toBeLessThan(1.05);
        expect(toBox(x, z, 0, -5.5, 1.5, 2.5)).toBeGreaterThan(BODY);
      });
    }
  });
});
