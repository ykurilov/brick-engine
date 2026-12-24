import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK } from '../character/look';
import { CAMERA_DISTANCE_LIMITS } from '../hero/followCamera';
import { MOVEMENT_LIMITS } from '../hero/movement';
import { checkScene } from './checkScene';
import type { Prop, SceneDescription } from './sceneDescription';

/** One platform with its surface at height 1. */
const meadow = (changes: Partial<SceneDescription> = {}): SceneDescription => ({
  spawn: { position: [0, 2.2, 0], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [20, 2, 20], color: '#4caf50' }],
  ...changes,
});

const prop = (position: Prop['position'], draw: Prop['draw'], solids?: Prop['solids']): Prop => ({ position, draw, solids });
/** Two tubes one inside the other, `step` apart in height. */
const pool = (step: number) =>
  prop([5, 1, -5], (b) => {
    b.tube([0, 0.3, 0], 2, 0.6, { color: '#d7ccc8' });
    b.tube([0, 0.5 + step, 0], 1.7, 0.2, { color: '#7fd3f7' });
  });
const house = (x: number, z: number) =>
  prop([x, 1, z], (b) => b.box([0, 2, 0], [4, 4, 4], { color: '#ffffff' }), [{ position: [0, 2, 0], size: [4, 4, 4] }]);
/** A roof on nothing: the hero does not bump into it, but it is drawn. */
const roof = prop([0, 1, -4], (b) => b.box([0, 3, 0], [8, 0.4, 8], { color: '#c8553d' }));

describe('checkScene', () => {
  it('has nothing against a single platform', () => {
    expect(checkScene(meadow())).toEqual([]);
  });

  it.each(['day', 'sunset', 'night'] as const)('accepts timeOfDay %s', (timeOfDay) => {
    expect(checkScene(meadow({ timeOfDay }))).toEqual([]);
  });

  it('accepts one of each thing standing where it should', () => {
    const everything = meadow({
      movingPlatforms: [
        { id: 'ferry', position: [0, 0, -14], size: [3, 1, 3], color: '#ff9800', axis: 'x', amplitude: 3, speed: 1 },
      ],
      vanishingPlatforms: [{ id: 'crumb', position: [0, 0, -18], size: [3, 1, 3], color: '#e91e63' }],
      springs: [{ id: 'spring', position: [4, 1, 4] }],
      lava: [{ id: 'lava', position: [-4, 1.25, 4], size: [2, 0.5, 2] }],
      saws: [{ id: 'saw', position: [0, 1.6, -5], amplitude: 2, speed: 1 }],
      spinners: [{ id: 'spinner', position: [0, 1.55, 6], length: 5, speed: 1, color: '#2196f3' }],
      gardens: [{ position: [0, 1, 0], trees: [[7, 7, 1]], bushes: [[-7, 7]], flowers: [[-7, -7]] }],
      characters: [{ id: 'friend', name: 'Друг', position: [6, 1, 0], heading: 0, pose: 'wave', look: DEFAULT_LOOK }],
      zones: [{ id: 'corner', position: [8, 1, 8], radius: 1, halfHeight: 1 }],
    });
    expect(checkScene(everything)).toEqual([]);
  });

  it('accepts movement and camera at both ends of what is allowed', () => {
    const ends = [0, 1].map((end) =>
      meadow({
        platforms: [{ id: 'meadow', position: [0, 0, 0], size: [60, 2, 60], color: '#4caf50' }],
        movement: {
          jumpHeight: MOVEMENT_LIMITS.jumpHeight[end],
          walkSpeed: MOVEMENT_LIMITS.walkSpeed[end],
          runSpeed: MOVEMENT_LIMITS.runSpeed[end],
          gravity: MOVEMENT_LIMITS.gravity[end],
        },
        camera: { distance: CAMERA_DISTANCE_LIMITS[end] },
      })
    );
    ends.forEach((scene) => expect(checkScene(scene)).toEqual([]));
    expect(checkScene(meadow({ movement: {}, camera: {} }))).toEqual([]);
  });

  it.each(['fade', 'shrink'] as const)('accepts plants that %s in the way of the camera', (plantsInTheWay) => {
    expect(checkScene(meadow({ camera: { plantsInTheWay } }))).toEqual([]);
  });

  it('looks for a cramped camera where the camera of this scene stands', () => {
    // Only a camera further away than usual gets behind the house
    const scene = (distance?: number) => meadow({ props: [house(0, -8)], camera: { distance } });
    expect(checkScene(scene(5))).toEqual([]);
    expect(checkScene(scene(14)).join()).toMatch(/камере тесно.*Камера стоит в 12\.8 позади героя и на 6\.3 выше/);
  });

  it.each<[string, SceneDescription, RegExp]>([
    ['too high a jump', meadow({ movement: { jumpHeight: 50 } }), /movement\.jumpHeight: можно от .* до .*, а получено 50/],
    ['no gravity', meadow({ movement: { gravity: 0 } }), /movement\.gravity: можно от/],
    ['a walk of a rocket', meadow({ movement: { walkSpeed: 100 } }), /movement\.walkSpeed: можно от/],
    ['a run of a rocket', meadow({ movement: { runSpeed: 100 } }), /movement\.runSpeed: можно от/],
    ['a speed in words', meadow({ movement: { runSpeed: 'fast' as never } }), /movement\.runSpeed: нужно число/],
    ['a run slower than the walk', meadow({ movement: { walkSpeed: 8, runSpeed: 6 } }), /бег \(6\) медленнее шага \(8\)/],
    [
      'an unknown way for plants to make way',
      meadow({ camera: { plantsInTheWay: 'vanish' as 'fade' } }),
      /camera\.plantsInTheWay: нет варианта "vanish"\. Есть: fade, shrink\./,
    ],
    ['a camera in the back of the head', meadow({ camera: { distance: 1 } }), /camera\.distance: можно от/],
    ['no platforms', meadow({ platforms: [] }), /нужна хотя бы одна/],
    ['a hero over the sea', meadow({ spawn: { position: [30, 2, 0], heading: 0 } }), /упадёт в море/],
    ['a hero inside the floor', meadow({ spawn: { position: [0, 1.1, 0], heading: 0 } }), /середина тела/],
    ['hanging lava', meadow({ lava: [{ id: 'l', position: [0, 3, 0], size: [2, 0.5, 2] }] }), /'l': висит на 1\.75/],
    ['a sunken spring', meadow({ springs: [{ id: 's', position: [0, 0.5, 0] }] }), /утоплено в платформу на 0\.50/],
    [
      'one id for two things',
      meadow({ springs: [{ id: 'meadow', position: [0, 1, 0] }] }),
      /'meadow' встречается дважды/,
    ],
    [
      'an unknown time of day',
      meadow({ timeOfDay: 'morning' as 'day' }),
      /timeOfDay: нет варианта "morning"\. Есть: day, sunset, night\./,
    ],
    [
      'an unreadable colour',
      meadow({ platforms: [{ id: 'm', position: [0, 0, 0], size: [9, 2, 9], color: 'green' }] }),
      /#rrggbb/,
    ],
    [
      'an unknown surface',
      meadow({
        platforms: [{ id: 'm', position: [0, 0, 0], size: [9, 2, 9], color: '#4caf50', surface: 'sand' as 'grass' }],
      }),
      /'m'.*surface.*нет варианта "sand"\. Есть: grass, plastic\./,
    ],
    [
      'a broken size',
      meadow({ platforms: [{ id: 'm', position: [0, 0, 0], size: [9, 0, 9], color: '#4caf50' }] }),
      /больше нуля/,
    ],
    [
      'a platform under water',
      meadow({ platforms: [{ id: 'm', position: [0, -20, 0], size: [9, 2, 9], color: '#4caf50' }] }),
      /под водой/,
    ],
    [
      'more plants than can make way for the camera',
      meadow({ gardens: [{ position: [0, 1, 0], bushes: Array.from({ length: 24 }, (_, i) => [i / 4, 0]) }] }),
      /не больше 23/,
    ],
  ])('names %s', (_, scene, message) => {
    expect(checkScene(scene).join('\n')).toMatch(message);
  });

  it('lists the choices when a look has an unknown part', () => {
    const look = { ...DEFAULT_LOOK, outfit: 'astronaut' as never };
    expect(checkScene(meadow(), { look }).join('\n')).toMatch(/нет варианта "astronaut". Есть: /);
  });

  it('names surfaces of two colours at one height inside a prop', () => {
    const [problem, ...others] = checkScene(meadow({ props: [pool(0)] }));
    expect(problem).toMatch(/^props\[0\] .*#d7ccc8 и #7fd3f7.* высоте 1\.60.*рябить/);
    expect(others).toEqual([]);
  });

  it.each<[string, Partial<SceneDescription>, RegExp]>([
    [
      'two props',
      {
        props: [
          prop([5, 1, 5], (b) => b.box([0, 0.5, 0], [2, 1, 2], { color: '#ffffff' })),
          prop([6, 1, 5], (b) => b.box([0, 0.5, 0], [2, 1, 1], { color: '#222222' })),
        ],
      },
      /props\[0\].* и props\[1\]/,
    ],
    [
      'a prop and a platform',
      { props: [prop([5, 1, 5], (b) => b.box([0, -0.1, 0], [2, 0.2, 2], { color: '#ffffff' }))] },
      /props\[0\].* и platforms, 'meadow'|platforms, 'meadow' и props\[0\]/,
    ],
    [
      'the walls of two boxes',
      {
        props: [
          prop([5, 1, 5], (b) => {
            b.box([0, 1, 0], [2, 2, 2], { color: '#ffffff' });
            b.box([0, 1, 0.9], [1, 1, 0.2], { color: '#222222' });
          }),
        ],
      },
      /стенки.*рябить/,
    ],
    [
      'two platforms',
      {
        platforms: [
          { id: 'meadow', position: [0, 0, 0], size: [20, 2, 20], color: '#4caf50' },
          { id: 'road', position: [6, 0.5, 0], size: [3, 1, 30], color: '#cccccc' },
        ],
      },
      /'meadow'.*'road'/,
    ],
  ])('names surfaces that coincide: %s', (_, changes, message) => {
    expect(checkScene(meadow(changes)).join('\n')).toMatch(message);
  });

  it('has nothing against surfaces that only touch, differ in height or have one colour', () => {
    const props = [
      pool(0.05),
      prop([-5, 1, 5], (b) => {
        b.box([0, 0.5, 0], [2, 1, 2], { color: '#ffffff' });
        b.box([0, 1.5, 0], [2, 1, 2], { color: '#222222' });
        b.box([2, 0.5, 0], [2, 1, 2], { color: '#222222' });
      }),
      prop([5, 1, 5], (b) => {
        b.box([0, 0.5, 0], [2, 1, 2], { color: '#ffffff' });
        b.box([0.5, 0.5, 0], [2, 1, 2], { color: '#ffffff' });
      }),
    ];
    expect(checkScene(meadow({ props }))).toEqual([]);
  });

  it.each<[string, Prop[]]>([
    ['a house right behind', [house(0, -4)]],
    ['a house at the side that fills the frame', [house(-3, -2)]],
    ['a roof without solids overhead', [roof]],
  ])('says that the camera has no room behind the hero at the start: %s', (_, props) => {
    const problems = checkScene(meadow({ props }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^spawn: камере тесно.*props\[0\]/);
  });

  it('has nothing against houses in front of the hero, far aside or a thin post behind', () => {
    const post = prop([0, 1, -3], (b) => b.box([0, 1.5, 0], [0.15, 3, 0.15], { color: '#333333' }));
    expect(checkScene(meadow({ props: [house(0, 6), house(-8, -4), post] }))).toEqual([]);
  });

  describe('strolling characters', () => {
    const walker = (x: number, z: number, radius: unknown) => ({
      id: 'anna', name: 'Анна', position: [x, 1, z] as [number, number, number], heading: 0, pose: 'idle' as const,
      look: DEFAULT_LOOK, stroll: { radius: radius as number },
    });

    it('accepts both ends of the radius on open ground', () => {
      for (const radius of [2, 12]) expect(checkScene(meadow({ characters: [walker(5, 5, radius)] }))).toEqual([]);
    });

    it.each([1, 13, '5', undefined])('names a radius of %s', (radius) => {
      expect(checkScene(meadow({ characters: [walker(5, 5, radius)] })).join('\n')).toMatch(/characters, 'anna', stroll\.radius: (можно от 2 до 12|нужно число)/);
    });

    it('says when there is nowhere to walk', () => {
      const [x, z] = [6, 6];
      const wall = (dx: number, dz: number, width: number, depth: number) =>
        prop([x + dx, 1, z + dz], (b) => b.box([0, 0.5, 0], [width, 1, depth], { color: '#ffffff' }));
      const pen = [wall(1.4, 0, 0.2, 3), wall(-1.4, 0, 0.2, 3), wall(0, 1.4, 2.6, 0.2), wall(0, -1.4, 2.6, 0.2)];
      const problems = checkScene(meadow({ props: pen, characters: [walker(x, z, 6)] }));
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/characters, 'anna', stroll: .*негде гулять.*убери stroll/);
      const island = { id: 'islet', position: [40, 0, 0] as [number, number, number], size: [2, 2, 2] as [number, number, number], color: '#4caf50' };
      const scene = meadow({ characters: [walker(40, 0, 6)] });
      expect(checkScene({ ...scene, platforms: [...scene.platforms, island] }).join()).toMatch(/негде гулять/);
    });
  });

  it('lets the scenery be described in part', () => {
    expect(checkScene(meadow({ scenery: { castle: false } }))).toEqual([]);
    expect(checkScene(meadow({ scenery: { rockColumns: [[0, 1, 0]] } }))).toEqual([]);
  });

  describe('hills and slopes', () => {
    const hill = (changes = {}) => ({ position: [0, 1, 2] as [number, number, number], size: [12, 1.5, 12] as [number, number, number], ...changes });
    const terraced = (changes: Partial<SceneDescription>) =>
      meadow({
        spawn: { position: [-7, 2.2, 7], heading: Math.PI },
        platforms: [
          { id: 'meadow', position: [0, 0, 0], size: [20, 2, 20], color: '#4caf50' },
          { id: 'terrace', position: [0, 1, -8], size: [8, 4, 4], color: '#4caf50' },
        ],
        ...changes,
      });
    const slope = (changes = {}) => ({ from: [0, 1, 1], to: [0, 3, -6], width: 3, ...changes }) as NonNullable<SceneDescription['slopes']>[number];
    const friend = (x: number, z: number) => ({ id: 'friend', name: 'Друг', position: [x, 1, z] as [number, number, number], heading: 0, pose: 'idle' as const, look: DEFAULT_LOOK });

    it('accepts them with things, plants, characters and the hero on them', () => {
      expect(
        checkScene(
          meadow({
            hills: [hill(), hill({ position: [3, 1, 0], size: [10, 1, 10] })],
            gardens: [{ position: [0, 1, 0], trees: [[5, 4, 1]], bushes: [[-4, 1]], flowers: [[-3, 4]] }],
            characters: [friend(2, 5)],
          })
        )
      ).toEqual([]);
      expect(checkScene(terraced({ slopes: [slope()] }))).toEqual([]);
    });

    it.each<[string, Partial<SceneDescription>, RegExp]>([
      ['too steep a hill', { hills: [hill({ size: [6, 3, 6] })] }, /hills\[0\]: .*круто.*герой не забежит.*30°/],
      ['too steep together', { hills: [hill({ size: [8, 1.45, 8] }), hill({ size: [8, 1.45, 8] })] }, /hills\[[01]\]: .*круто/],
      ['a hill in the air', { hills: [hill({ position: [0, 2, 0] })] }, /hills\[0\]: висит на 1\.00 над платформой/],
      ['a hill over the edge', { hills: [hill({ position: [6, 1, 0] })] }, /hills\[0\]: .*край.*'meadow'/],
      ['a hill without height', { hills: [hill({ size: [6, 0, 6] })] }, /hills\[0\], size: .*больше нуля/],
      ['lava on a hill', { hills: [hill()], lava: [{ id: 'lava', position: [2, 1.25, 2], size: [2, 0.5, 2] }] }, /lava, 'lava': .*ровно/],
      ['a saw on a hill', { hills: [hill()], saws: [{ id: 'saw', position: [2, 1.6, 2], amplitude: 2, speed: 1 }] }, /saws, 'saw': .*ровно/],
      ['a spinner reaching a hill', { hills: [hill()], spinners: [{ id: 'spinner', position: [7.5, 1.55, 2], length: 6, speed: 1, color: '#2196f3' }] }, /spinners, 'spinner': .*ровно/],
      ['a spring on a hill', { hills: [hill()], springs: [{ id: 'spring', position: [0, 1, 0] }] }, /springs, 'spring': .*ровно/],
      ['a stroller on a hill', { hills: [hill()], characters: [{ ...friend(0, 2), stroll: { radius: 3 } }] }, /'friend', stroll: .*холм/],
      ['a long thing on a hillside', { hills: [hill()], props: [prop([4, 1, 2], (b) => b.box([0, 0.5, 0], [8, 1, 0.4], { color: '#ffffff' }), [{ position: [0, 0.5, 0], size: [8, 1, 0.4] }])] }, /props\[0\]: .*неровная/],
    ])('finds %s', (_, changes, problem) => {
      expect(checkScene(meadow(changes)).join('\n')).toMatch(problem);
    });

    it('explains to who counted the height of the hill by hand that there is no need', () => {
      const problems = checkScene(meadow({ hills: [hill()], characters: [{ ...friend(0, 2), position: [0, 2.5, 2] }] }));
      expect(problems.join()).toMatch(/'friend': висит на 1\.50.*Высоту холма прибавлять не нужно/);
    });

    it.each<[string, object, RegExp]>([
      ['too steep a slope', { from: [0, 1, -3.5] }, /slopes\[0\]: .*круто.*герой не забежит.*30°/],
      ['a slope askew', { from: [3, 1, 1] }, /slopes\[0\]: .*вдоль X или Z/],
      ['a slope going down', { from: [0, 3, -6], to: [0, 1, 1] }, /slopes\[0\]: .*from.*нижн/],
      ['a slope that ends short of the terrace', { to: [0, 3, -4] }, /slopes\[0\], to: .*нет платформы/],
      ['a slope that ends inside the terrace', { to: [0, 3, -8] }, /slopes\[0\]: .*упирается.*'terrace'/],
      ['a slope that begins in the air', { from: [0, 1.5, 1] }, /slopes\[0\], from: висит/],
      ['a slope without width', { width: 0 }, /slopes\[0\], width: .*больше нуля/],
      ['a slope of unknown stuff', { surface: 'ice' }, /slopes\[0\], surface: нет варианта/],
    ])('finds %s', (_, changes, problem) => {
      expect(checkScene(terraced({ slopes: [slope(changes)] })).join('\n')).toMatch(problem);
    });
  });
});
