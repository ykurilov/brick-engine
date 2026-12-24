import { describe, expect, it } from 'vitest';
import { DAYLIGHTS, daylightUniform, showTimeOfDay, TIMES_OF_DAY } from './daylight';

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('daylight', () => {
  /** The picture people already know: whoever changes the day must do it on purpose. */
  it('keeps the day exactly as it was before other times appeared', () => {
    const { paint, light } = DAYLIGHTS.day;
    expect(plain(paint.sky)).toEqual([
      { x: 0.76, y: 0.915, z: 0.975 },
      { x: 0.47, y: 0.79, z: 0.975 },
      { x: 0.17, y: 0.56, z: 0.94 },
      { x: 0.05, y: 0.34, z: 0.82 },
    ]);
    expect(plain(paint.wideGlow)).toEqual({ x: 0.42, y: 0.29, z: 0.13 });
    expect(plain(paint.tightGlow)).toEqual({ x: 0.5, y: 0.42, z: 0.26 });
    expect(paint.glowDirection.toArray()).toEqual([
      expect.closeTo(-0.7754, 3),
      expect.closeTo(0.2982, 3),
      expect.closeTo(-0.5567, 3),
    ]);
    expect(plain([paint.deepSea, paint.brightSea, paint.shallows, paint.caustics])).toEqual([
      { x: 0.03, y: 0.41, z: 0.72 },
      { x: 0.08, y: 0.6, z: 0.83 },
      { x: 0.2, y: 0.82, z: 0.86 },
      { x: 0.26, y: 0.38, z: 0.36 },
    ]);
    expect(plain([paint.glint, paint.foam])).toEqual([
      { x: 1, y: 0.92, z: 0.72 },
      { x: 0.97, y: 1, z: 1 },
    ]);
    expect(plain([paint.puffShade, paint.puffLight, paint.puffRim])).toEqual([
      { x: 0.63, y: 0.78, z: 0.94 },
      { x: 1, y: 0.995, z: 0.98 },
      { x: 1, y: 1, z: 1 },
    ]);
    expect(plain([paint.fallDark, paint.fallBright, paint.fallStreak])).toEqual([
      { x: 0.2, y: 0.68, z: 0.93 },
      { x: 0.5, y: 0.88, z: 0.99 },
      { x: 0.95, y: 0.995, z: 1 },
    ]);
    expect(paint.lampPower).toBe(0);
    expect(light).toMatchObject({
      sun: { color: '#fff0d2', intensity: 3.5 },
      sky: { above: '#f3f6ff', below: '#c3bf95', intensity: 0.6 },
      reflections: {
        around: '#a4c3d8',
        panels: [
          { color: '#ffffff', intensity: 2.6 },
          { color: '#fff3dc', intensity: 1.6 },
          { color: '#7fc6d8', intensity: 0.8 },
        ],
      },
      birds: '#ffffff',
      stars: 0,
    });
    expect(light.direction.toArray()).toEqual([
      expect.closeTo(-0.5179, 3),
      expect.closeTo(0.7569, 3),
      expect.closeTo(0.3984, 3),
    ]);
  });

  it('lights the lamps only when the sun is low or gone', () => {
    expect(DAYLIGHTS.sunset.paint.lampPower).toBeGreaterThan(0);
    expect(DAYLIGHTS.night.paint.lampPower).toBeGreaterThan(DAYLIGHTS.sunset.paint.lampPower);
  });

  it('gives every shader the time of the scene through one shared object', () => {
    const shared = daylightUniform.value;
    for (const time of TIMES_OF_DAY) {
      showTimeOfDay(time);
      expect(daylightUniform.value).toBe(shared);
      expect(shared).toEqual(DAYLIGHTS[time].paint);
    }
    showTimeOfDay(undefined);
    expect(shared).toEqual(DAYLIGHTS.day.paint);
  });
});
