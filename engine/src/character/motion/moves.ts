import { smoothstep, type BodyPose } from './bodyPose';

/** Standing: breathing, slowly shifting weight and looking around. */
export function idlePose(pose: BodyPose, t: number): void {
  const breath = Math.sin(t * 1.9);
  const sway = Math.sin(t * 0.55);
  pose.hipRise = -0.003 + breath * 0.002;
  pose.lean = 0.015 - breath * 0.018;
  pose.tilt = sway * 0.025;
  pose.twist = Math.sin(t * 0.37 + 1) * 0.05;
  pose.headPitch = 0.02 + breath * 0.015;
  pose.headTurn = Math.sin(t * 0.43) * Math.sin(t * 0.19 + 0.6) * 0.5;
  pose.headTilt = sway * -0.02;
  pose.armSwingL = 0.03 + Math.sin(t * 1.9 - 0.5) * 0.035;
  pose.armSwingR = 0.03 + Math.sin(t * 1.9 - 0.9) * 0.035;
  pose.armSpreadL = pose.armSpreadR = 0.07 + breath * 0.02;
  pose.armTwistL = pose.armTwistR = 0;
  pose.elbowL = pose.elbowR = 0.14 + breath * 0.03;
  pose.footAheadL = 0.03;
  pose.footAheadR = -0.03;
  pose.footLiftL = pose.footLiftR = pose.footPitchL = pose.footPitchR = 0;
  pose.legSpreadL = pose.legSpreadR = 0.03;
}

/** In the air: arms thrown up and apart, clear of the face, and a knee raised on the way up, arms out and legs reaching for the ground on the way down. */
export function airPose(pose: BodyPose, t: number, verticalSpeed: number): void {
  const falling = 1 - smoothstep(-6, 4.5, verticalSpeed);
  const rising = 1 - falling;
  const flutter = falling * smoothstep(3, 12, -verticalSpeed);
  pose.hipRise = -0.03;
  pose.lean = 0.1 * rising + 0.06 * falling;
  pose.tilt = Math.sin(t * 9) * 0.03 * flutter;
  pose.twist = 0.1 * rising;
  pose.headPitch = 0.16 * rising - 0.18 * falling;
  pose.headTurn = pose.headTilt = 0;
  pose.armSwingL = pose.armSwingR = 0.1 * rising + 0.35 * falling;
  pose.armSpreadL = 2.5 * rising + (1.45 + Math.sin(t * 17) * 0.2 * flutter) * falling;
  pose.armSpreadR = 2.35 * rising + (1.45 + Math.sin(t * 17 + 1.3) * 0.2 * flutter) * falling;
  pose.armTwistL = pose.armTwistR = 0;
  pose.elbowL = pose.elbowR = 0.1 * rising + 0.35 * falling;
  pose.footAheadL = 0.3 * rising + 0.17 * falling;
  pose.footAheadR = -0.26 * rising - 0.12 * falling + Math.sin(t * 11) * 0.04 * flutter;
  pose.footLiftL = 0.36 * rising + 0.12 * falling;
  pose.footLiftR = 0.13 * rising + 0.07 * falling;
  pose.footPitchL = -0.15 * rising + 0.08 * falling;
  pose.footPitchR = -0.65 * rising - 0.1 * falling;
  pose.legSpreadL = pose.legSpreadR = 0.05;
}

/** Greeting with the right arm high and out to the side, clear of the head. */
export function wavePose(pose: BodyPose, t: number, hasElbows: boolean): void {
  idlePose(pose, t);
  const wag = Math.sin(t * 8.5);
  pose.armSwingR = 0.05;
  if (hasElbows) {
    pose.armSpreadR = 1.95 + wag * 0.05;
    pose.armTwistR = Math.PI / 2;
    pose.elbowR = 0.72 + wag * 0.36;
  } else {
    pose.armSpreadR = 2.35 + wag * 0.24;
    pose.armTwistR = 0;
  }
  pose.tilt = -0.05 + wag * 0.012;
  pose.headTilt = 0.07;
  pose.headTurn = 0;
  pose.headPitch = 0.05;
}

/** Victory dance: hops from foot to foot, arms out to the sides going up in turn. */
export function dancePose(pose: BodyPose, t: number, hasElbows: boolean): void {
  const beat = t * Math.PI * 2.1;
  const side = Math.sin(beat);
  const hop = Math.abs(side);
  const liftL = Math.max(0, side);
  const liftR = Math.max(0, -side);
  pose.hipRise = -0.07 + hop * 0.055;
  pose.lean = 0.02;
  pose.tilt = side * 0.1;
  pose.twist = side * 0.28;
  pose.headPitch = 0.1;
  pose.headTurn = side * -0.1;
  pose.headTilt = side * 0.12;
  pose.armSwingL = pose.armSwingR = 0.1;
  pose.armSpreadL = 1.75 + side * 0.5;
  pose.armSpreadR = 1.75 - side * 0.5;
  // Palms forward, so that the elbows bend upwards
  pose.armTwistL = pose.armTwistR = hasElbows ? Math.PI / 2 : 0;
  pose.elbowL = 0.55 - side * 0.35;
  pose.elbowR = 0.55 + side * 0.35;
  pose.footAheadL = liftL * 0.16;
  pose.footAheadR = liftR * 0.16;
  pose.footLiftL = liftL * liftL * 0.2;
  pose.footLiftR = liftR * liftR * 0.2;
  pose.footPitchL = liftL * -0.2;
  pose.footPitchR = liftR * -0.2;
  pose.legSpreadL = pose.legSpreadR = 0.1;
}
