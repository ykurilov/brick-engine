/**
 * One frame of a character, independent of its skeleton. Lengths are fractions of the leg length, angles are radians.
 * Per-side fields end in L and R.
 */
export interface BodyPose {
  /** Hips above (+) or below (-) their standing height. */
  hipRise: number;
  /** Chest leaning forward. */
  lean: number;
  /** Chest tilting to the character's right. */
  tilt: number;
  /** Chest turning left. */
  twist: number;
  /** Head looking up, turning left, tilting right; relative to the world, not to the chest. */
  headPitch: number;
  headTurn: number;
  headTilt: number;
  /** Arm forward, out to its side, around its own axis (outwards). */
  armSwingL: number;
  armSwingR: number;
  armSpreadL: number;
  armSpreadR: number;
  armTwistL: number;
  armTwistR: number;
  elbowL: number;
  elbowR: number;
  /** Foot ahead of the hip, above the ground, toes up (+) or heel up (-). */
  footAheadL: number;
  footAheadR: number;
  footLiftL: number;
  footLiftR: number;
  footPitchL: number;
  footPitchR: number;
  legSpreadL: number;
  legSpreadR: number;
}

export function neutralPose(): BodyPose {
  return {
    hipRise: 0, lean: 0, tilt: 0, twist: 0, headPitch: 0, headTurn: 0, headTilt: 0,
    armSwingL: 0, armSwingR: 0, armSpreadL: 0, armSpreadR: 0, armTwistL: 0, armTwistR: 0, elbowL: 0, elbowR: 0,
    footAheadL: 0, footAheadR: 0, footLiftL: 0, footLiftR: 0, footPitchL: 0, footPitchR: 0, legSpreadL: 0, legSpreadR: 0,
  };
}

const POSE_KEYS = Object.keys(neutralPose()) as (keyof BodyPose)[];

/** Moves `pose` towards `other`: weight 0 keeps it, 1 replaces it. */
export function blendPose(pose: BodyPose, other: BodyPose, weight: number): void {
  if (weight <= 0) return;
  for (const key of POSE_KEYS) pose[key] += (other[key] - pose[key]) * weight;
}

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function smoothstep(from: number, to: number, v: number): number {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Share of the way to the target covered in `dt`, the same at any frame rate. */
export const easing = (dt: number, time: number) => 1 - Math.exp(-dt / time);
