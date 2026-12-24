import { describe, expect, it } from 'vitest';
import { cadence, footStep, gaitForPace } from './gait';

describe('step of the hero', () => {
  it.each([1.5, 3, 6, 9.4, 13.6, 17, 22.5])('keeps the standing foot still on the ground at %s leg lengths per second', (pace) => {
    const gait = gaitForPace(pace);
    const phasePerSecond = cadence(pace, gait);
    const dt = 1 / 600;
    for (let phase = 0; phase + phasePerSecond * dt < gait.duty; phase += phasePerSecond * dt) {
      const moved = footStep(phase + phasePerSecond * dt, gait).ahead - footStep(phase, gait).ahead;
      expect(moved / dt + pace).toBeCloseTo(0, 5);
      expect(footStep(phase, gait).lift).toBe(0);
    }
  });

  it('does not glide over the ground at a run while the foot is about to land', () => {
    const pace = 9.4;
    const gait = gaitForPace(pace);
    const phasePerSecond = cadence(pace, gait);
    const dt = 1 / 600;
    const slips: number[] = [];
    for (let phase = 0; phase < 1; phase += phasePerSecond * dt) {
      const now = footStep(phase, gait);
      if (now.lift > 0.05) continue;
      slips.push(Math.abs((footStep(phase + phasePerSecond * dt, gait).ahead - now.ahead) / dt + pace));
    }
    expect(slips.reduce((sum, slip) => sum + slip, 0) / slips.length).toBeLessThan(pace * 0.05);
  });

  it('does not flicker at the fastest run and changes smoothly with speed', () => {
    let before = cadence(9, gaitForPace(9));
    for (let pace = 9.1; pace <= 22.6; pace += 0.1) {
      const now = cadence(pace, gaitForPace(pace));
      expect(now).toBeLessThan(4.8);
      expect(Math.abs(now - before)).toBeLessThan(0.08);
      before = now;
    }
    // The run of a hero without settings
    expect(cadence(13.6, gaitForPace(13.6))).toBeCloseTo(3.7, 1);
  });

  it.each([9.4, 22.5])('has no jumps over the whole cycle at %s leg lengths per second', (pace) => {
    const gait = gaitForPace(pace);
    for (let i = 0; i < 1000; i += 1) {
      const a = footStep(i / 1000, gait);
      const b = footStep((i + 1) / 1000, gait);
      expect(Math.abs(a.ahead - b.ahead)).toBeLessThan(0.01);
      expect(Math.abs(a.lift - b.lift)).toBeLessThan(0.02);
    }
  });
});
