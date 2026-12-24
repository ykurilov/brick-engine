import { describe, expect, it } from 'vitest';
import { CharacterMotion, standingStill } from './characterMotion';

const LEG = 0.72;
const DT = 1 / 60;

/** Speed of the feet over the ground while they are on it, for a hero that turns round and runs the other way. */
function slipsOnTurn(turn: number) {
  const motion = new CharacterMotion({ legLength: LEG, hasElbows: true });
  const state = { ...standingStill(), travelled: { ahead: 0, right: 0, turn: 0 } };
  const slips: number[] = [];
  let [x, z, yaw] = [0, 0, 0];
  const last: Record<string, [number, number] | null> = { L: null, R: null };
  for (let i = 0; i < 90; i++) {
    const heading = i < 45 ? 0 : turn;
    const speed = 6.8 * Math.min(1, (i % 45) / 6);
    const turned = (heading - yaw) * (1 - Math.exp(-DT / 0.07));
    yaw += turned;
    const [dx, dz] = [Math.sin(heading) * speed * DT, Math.cos(heading) * speed * DT];
    x += dx;
    z += dz;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    state.speed = speed;
    state.travelled = { ahead: dx * fx + dz * fz, right: dz * fx - dx * fz, turn: turned };
    const pose = motion.update(DT, state);
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const ahead = pose[`footAhead${side}`] * LEG;
      const right = sign * (0.25 + pose[`legSpread${side}`]) * LEG;
      const foot: [number, number] = [x + fx * ahead - fz * right, z + fz * ahead + fx * right];
      const down = pose[`footLift${side}`] < 0.04;
      const before = last[side];
      if (down && before) slips.push(Math.hypot(foot[0] - before[0], foot[1] - before[1]) / DT);
      last[side] = down ? foot : null;
    }
  }
  return slips.reduce((sum, slip) => sum + slip, 0) / slips.length;
}

describe('FootGrip', () => {
  it.each([0, Math.PI / 2, Math.PI])('keeps the feet from sliding at the start and in a turn by %s', (turn) => {
    const held = slipsOnTurn(turn);
    expect(held).toBeLessThan(0.2);
  });

  it('keeps the front foot where it lands after a running jump', () => {
    const motion = new CharacterMotion({ legLength: LEG, hasElbows: true });
    const ahead = 6.8 * DT;
    const state = { ...standingStill(), speed: 6.8, travelled: { ahead, right: 0, turn: 0 } };
    const run = (frames: number) => {
      for (let i = 0; i < frames; i++) motion.update(DT, state);
    };
    run(30);
    for (let i = 0; i < 50; i++) motion.update(DT, { ...state, grounded: false, verticalSpeed: 8.4 - 19.6 * DT * i });
    let foot = motion.pose.footAheadL * LEG;
    for (let i = 0; i < 4; i++) {
      run(1);
      const moved = motion.pose.footAheadL * LEG + ahead - foot;
      expect(Math.abs(moved) / DT).toBeLessThan(0.2);
      foot = motion.pose.footAheadL * LEG;
    }
  });
});
