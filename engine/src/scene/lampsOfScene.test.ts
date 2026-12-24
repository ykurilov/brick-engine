import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { decor } from '../decor';
import { BlockBuilder } from '../scenery/blockBuilder';
import { LAMP_CELL, LAMPS_PER_CELL, lampsUniform, layOutLamps, type Lamp } from '../scenery/lampLight';
import { switchesUniform } from '../scenery/lightSwitches';
import { drawProps } from './drawnThings';
import { lampsOf } from './lampsOfScene';
import { PlasticMesh } from './plasticMesh';
import { findUnknownLights, installPropLights, putOut } from './propLights';
import { switchesOf } from './propSwitches';
import type { Prop, SceneDescription } from './sceneDescription';
import { getSceneModel } from './sceneModel';

const meadow = (props: Prop[]): SceneDescription => ({
  spawn: { position: [0, 2.2, 0], heading: 0 },
  platforms: [{ id: 'meadow', position: [0, 0, 0], size: [40, 2, 40], color: '#4caf50' }],
  props,
});

/** The brightest glow of a geometry, [red, green, blue]. */
function glowOf(geometry: THREE.BufferGeometry) {
  const glow = geometry.getAttribute('glow');
  const most = [0, 0, 0];
  for (let i = 0; i < glow.count; i += 1) {
    [glow.getX(i), glow.getY(i), glow.getZ(i)].forEach((part, k) => (most[k] = Math.max(most[k], part)));
  }
  return most;
}

describe('glow of blocks', () => {
  it('goes into the geometry in its own colour, next to shapes that stay dark', () => {
    const geometry = new BlockBuilder()
      .box([0, 0, 0], [1, 1, 1], { color: '#333333', glow: '#ff8800' })
      .box([5, 0, 0], [1, 1, 1], { color: '#ffffff' })
      .build();
    const wanted = new THREE.Color('#ff8800');
    const glow = geometry.getAttribute('glow');
    expect(glowOf(geometry)).toEqual([expect.closeTo(wanted.r, 5), expect.closeTo(wanted.g, 5), expect.closeTo(wanted.b, 5)]);
    expect([glow.getX(glow.count - 1), glow.getY(glow.count - 1), glow.getZ(glow.count - 1)]).toEqual([0, 0, 0]);
  });

  it('survives when a thing is joined with the platforms, which do not glow', () => {
    const thing = new BlockBuilder().tube([0, 2, 0], 1, 1, { color: '#333333', glow: '#ffffff' }).build();
    const mesh = new PlasticMesh().platform([0, 0, 0], [4, 2, 4], '#4caf50').add(thing).build();
    expect(mesh.getAttribute('glow').count).toBe(mesh.getAttribute('position').count);
    expect(mesh.getAttribute('glow').getX(0)).toBe(0);
    expect(glowOf(mesh)).toEqual([1, 1, 1]);
  });

  it.each([
    ['lamp', decor.lamp([0, 1, 0])],
    ['house', decor.house([0, 1, 0])],
    ['townhouse', decor.townhouse([0, 1, 0])],
    ['lighthouse', decor.lighthouse([0, 1, 0])],
    ['campfire', decor.campfire([0, 1, 0])],
  ])('is there in decor.%s', (_, prop) => {
    expect(Math.max(...glowOf(drawProps(meadow([prop]))[0]!.geometry))).toBeGreaterThan(0.5);
  });

  it('is not there in a bench', () => {
    expect(glowOf(drawProps(meadow([decor.bench([0, 1, 0])]))[0]!.geometry)).toEqual([0, 0, 0]);
  });
});

describe('lamps of a scene', () => {
  it('stand where their light is drawn, over the ground they light', () => {
    const [lamp, ...others] = lampsOf(meadow([decor.lamp([5, 1, -3], { height: 4 })]));
    expect(others).toEqual([]);
    expect(lamp.position[0]).toBeCloseTo(5);
    expect(lamp.position[1]).toBeGreaterThan(3.5);
    expect(lamp.position[2]).toBeCloseTo(-3);
    expect(lamp.ground).toBeCloseTo(1);
    expect(lamp.reach).toBeGreaterThan(4);
  });

  it('come from the blocks of the game too', () => {
    const mushroom: Prop = {
      position: [2, 1, 2],
      draw: (b) => b.box([0, 1, 0], [1, 1, 1], { color: '#ff0000', glow: '#ff0000', lightReach: 6 }),
    };
    expect(lampsOf(meadow([mushroom]))).toMatchObject([{ position: [2, 2, 2], reach: 6 }]);
  });

  it('are not there without light', () => {
    expect(lampsOf(meadow([decor.bench([0, 1, 0])]))).toEqual([]);
  });
});

describe('layOutLamps', () => {
  const lamp = (x: number, z: number, reach = 7): Lamp => ({ position: [x, 4, z], color: new THREE.Color('#ffffff'), reach, ground: 1 });
  /** Numbers of the lamps that a point on the ground knows about. */
  const knownAt = ({ cells, area }: ReturnType<typeof layOutLamps>, x: number, z: number) => {
    const column = Math.floor((x - area.x) / LAMP_CELL);
    const row = Math.floor((z - area.y) / LAMP_CELL);
    if (column < 0 || row < 0 || column >= area.z || row >= area.w) return [];
    const at = (row * area.z + column) * LAMPS_PER_CELL;
    return [...(cells.image.data as Float32Array).slice(at, at + LAMPS_PER_CELL)].filter((n) => n > 0).map((n) => n - 1);
  };

  it('tells every point about all lamps that reach it, however many there are in the scene', () => {
    const lamps = Array.from({ length: 60 }, (_, i) => lamp((i % 10) * 9, Math.floor(i / 10) * 9));
    const layout = layOutLamps(lamps);
    for (let x = -8; x < 90; x += 2.3) {
      for (let z = -8; z < 54; z += 2.3) {
        const reaching = lamps.flatMap(({ position, reach }, i) => (Math.hypot(position[0] - x, position[2] - z) < reach ? [i] : []));
        expect(knownAt(layout, x, z)).toEqual(expect.arrayContaining(reaching));
      }
    }
  });

  it('keeps the closest lamps where too many meet', () => {
    const lamps = [...Array.from({ length: 12 }, (_, i) => lamp(5.5 + i * 0.1, 0)), lamp(0, 0)];
    expect(knownAt(layOutLamps(lamps), 0.1, 0.1)).toContain(12);
  });

  it('leaves no lamp out of a cell it reaches in a square full of lamps', () => {
    const lamps = Array.from({ length: 64 }, (_, i) => lamp((i % 8) * 3, Math.floor(i / 8) * 3, 10));
    const layout = layOutLamps(lamps);
    const reaches = lamps.map((_, i) => (layout.lamps.image.data as Float32Array)[i * 4 + 3]);
    expect(Math.min(...reaches)).toBeGreaterThan(2.5);
    for (let x = -8; x < 30; x += 1.3) {
      for (let z = -8; z < 30; z += 1.3) {
        const reaching = lamps.flatMap(({ position }, i) => (Math.hypot(position[0] - x, position[2] - z) < reaches[i] ? [i] : []));
        expect(knownAt(layout, x, z)).toEqual(expect.arrayContaining(reaching));
      }
    }
  });
});

/** Switches of all vertices of a part of the world. */
const switchNumbersOf = ([finest]: THREE.BufferGeometry[]) => [...(finest.getAttribute('lightSwitch')?.array ?? [])];

describe('lights put out', () => {
  const night = meadow([
    { ...decor.lamp([5, 1, 0]), id: 'street' },
    { ...decor.lamp([5, 1, 1.2]), id: 'gate' },
    { ...decor.lamp([-9, 1, 0]), id: 'street' },
    decor.lamp([0, 1, 12]),
  ]);
  /** How far the lamp close to a place shines now. */
  const reachAt = (x: number, z: number) => {
    const { data, width } = (lampsUniform.value.lamps as THREE.DataTexture).image as { data: Float32Array; width: number };
    const found = Array.from({ length: width }, (_, i) => [...data.slice(i * 4, i * 4 + 4)]).filter((lamp) => Math.hypot(lamp[0] - x, lamp[2] - z) < 0.3);
    expect(found).toHaveLength(1);
    return found[0][3];
  };
  const stateOf = (id: string) => (switchesUniform.value.image.data as Uint8Array)[switchesOf(night).get(id)! - 1];

  it('all shine until the game says otherwise', () => {
    installPropLights(night);
    for (const [x, z] of [[5, 0], [5, 1.2], [-9, 0], [0, 12]]) expect(reachAt(x, z)).toBeGreaterThan(4);
    expect([stateOf('street'), stateOf('gate')]).toEqual([255, 255]);
  });

  it('go out together by their id and shine again as before', () => {
    installPropLights(night);
    const before = reachAt(5, 0);
    putOut(night, ['street']);
    expect([reachAt(5, 0), reachAt(-9, 0)].every((reach) => reach < 0.01)).toBe(true);
    expect([reachAt(5, 1.2), reachAt(0, 12)].every((reach) => reach > 4)).toBe(true);
    expect([stateOf('street'), stateOf('gate')]).toEqual([0, 255]);
    putOut(night, []);
    expect(reachAt(5, 0)).toBe(before);
    expect(stateOf('street')).toBe(255);
  });

  it('are known to the drawn blocks by the number of the switch, the rest of the mesh always shines', () => {
    const numbers = getSceneModel(night).chunks.flatMap((levels) => switchNumbersOf(levels));
    expect(new Set(numbers)).toEqual(new Set([0, 1, 2]));
    const plain = getSceneModel(meadow([decor.lamp([0, 1, 0])])).chunks.flatMap((levels) => switchNumbersOf(levels));
    expect(plain).toEqual([]);
  });

  it('do not hide a mistake in the id', () => {
    expect(findUnknownLights(night, ['street'])).toEqual([]);
    expect(findUnknownLights(night, ['steret'])).toEqual([expect.stringContaining("'steret'")]);
  });
});
