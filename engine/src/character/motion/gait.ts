import { clamp, smoothstep, type BodyPose } from './bodyPose';

/** How a leg walks at one speed. Lengths are fractions of the leg length. */
export interface Gait {
  /** How far a foot travels back under the body while it is on the ground. */
  stride: number;
  /** Share of the cycle a foot spends on the ground. */
  duty: number;
  /** 0 is a walk, 1 is a full run. */
  effort: number;
}

/** From here on the legs are at their fullest swing. */
const FASTEST_USUAL_PACE = 14;

/** `pace` is the speed in leg lengths per second. */
export function gaitForPace(pace: number): Gait {
  const effort = smoothstep(3.2, 8.6, pace);
  const sprint = smoothstep(9, 14, pace);
  const stride = 0.42 + 0.34 * smoothstep(0.8, 3.6, pace) + 0.38 * effort;
  const duty = 0.62 - 0.26 * effort - 0.05 * sprint;
  if (pace <= FASTEST_USUAL_PACE) return { stride, duty, effort };
  // Legs that only moved quicker would flicker: a very fast hero flies longer between the steps instead
  const faster = pace / FASTEST_USUAL_PACE;
  const longStride = stride * (1 + 0.14 * smoothstep(1, 1.7, faster));
  const usualCadence = (FASTEST_USUAL_PACE * duty) / stride;
  return { stride: longStride, duty: (usualCadence * faster ** 0.35 * longStride) / pace, effort };
}

/** Cycle phase (0..1) gained per second. The foot on the ground then moves back exactly as fast as the body goes forward. */
export const cadence = (pace: number, gait: Gait) => (pace * gait.duty) / gait.stride;

/** Phase at which the left foot stands `ahead` of the hips. */
export const phaseStandingAhead = (ahead: number, { stride, duty }: Gait) =>
  clamp(0.5 - ahead / stride, 0, 1) * duty;

export interface FootStep {
  ahead: number;
  lift: number;
  pitch: number;
}

/** Where a foot is at `phase`: on the ground for the first `duty` of the cycle, then swinging forward. */
export function footStep(phase: number, { stride, duty, effort }: Gait): FootStep {
  const p = phase - Math.floor(phase);
  const half = stride / 2;
  if (p < duty) {
    const s = p / duty;
    return {
      ahead: half - stride * s,
      lift: 0,
      pitch: 0.16 * (1 - effort * 0.6) * (1 - smoothstep(0, 0.22, s)) - (0.35 + 0.25 * effort) * smoothstep(0.62, 1, s),
    };
  }
  const q = (p - duty) / (1 - duty);
  // Hermite curve: leaves the ground still moving back, comes down already as fast as the ground passes by
  const groundSlope = (1 - duty) / duty;
  const leaving = -stride * Math.min(groundSlope, 1.1);
  const landing = -stride * Math.min(groundSlope, 1.6);
  const q2 = q * q;
  const q3 = q2 * q;
  const ahead = (2 * q3 - 3 * q2 + 1) * -half + (q3 - 2 * q2 + q) * leaving + (3 * q2 - 2 * q3) * half + (q3 - q2) * landing;
  return {
    ahead,
    // Steep at both ends: a foot gliding just above the ground looks like it slips
    lift: (0.13 + 0.3 * effort) * Math.sin(Math.PI * Math.pow(q, 0.8)) ** 0.8,
    pitch: -(0.35 + 0.25 * effort) * (1 - smoothstep(0, 0.55, q)) + 0.16 * (1 - effort * 0.6) * smoothstep(0.6, 1, q),
  };
}

/** The whole body walking or running; the left foot lands at phase 0. */
export function locomotionPose(pose: BodyPose, phase: number, gait: Gait): void {
  const { duty, effort } = gait;
  const left = footStep(phase, gait);
  const right = footStep(phase + 0.5, gait);
  pose.footAheadL = left.ahead;
  pose.footAheadR = right.ahead;
  pose.footLiftL = left.lift;
  pose.footLiftR = right.lift;
  pose.footPitchL = left.pitch;
  pose.footPitchR = right.pitch;
  pose.legSpreadL = pose.legSpreadR = 0;

  // Lowest in the middle of each step on the ground, highest between steps; a walk is the other way round
  const beat = Math.cos(4 * Math.PI * (phase - duty / 2));
  pose.hipRise = -0.045 - 0.035 * effort + beat * (0.018 - 0.058 * effort);

  const stepping = Math.cos(2 * Math.PI * (phase - 0.04));
  const reach = 0.42 + 0.5 * effort;
  pose.armSwingL = -reach * stepping + 0.12 * effort;
  pose.armSwingR = reach * stepping + 0.12 * effort;
  pose.armSpreadL = pose.armSpreadR = 0.07 + 0.05 * effort;
  pose.armTwistL = pose.armTwistR = 0;
  pose.elbowL = 0.22 + 1.05 * effort + clamp(pose.armSwingL, -0.2, 1) * 0.3;
  pose.elbowR = 0.22 + 1.05 * effort + clamp(pose.armSwingR, -0.2, 1) * 0.3;

  pose.lean = 0.04 + 0.15 * effort;
  pose.twist = stepping * (0.07 + 0.1 * effort);
  pose.tilt = Math.sin(2 * Math.PI * (phase - duty / 2 + 0.25)) * 0.025;
  pose.headPitch = 0.02;
  pose.headTurn = 0;
  pose.headTilt = 0;
}
