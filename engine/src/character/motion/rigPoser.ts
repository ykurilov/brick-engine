import type { Rig } from 'blockrig';
import * as THREE from 'three';
import { BLOCKY_HIPS } from '../body/fuseBody';
import { clamp, type BodyPose } from './bodyPose';

/** Puts a BodyPose onto one particular skeleton. */
export interface RigPoser {
  /** Leg length the pose fractions refer to, in studs. */
  legLength: number;
  hasElbows: boolean;
  apply(pose: BodyPose): void;
}

const SIDES = ['L', 'R'] as const;
type Side = (typeof SIDES)[number];

export function createRigPoser(rig: Rig): RigPoser {
  return rig.rigType === 'R6' ? blockyPoser(rig) : jointedPoser(rig);
}

const jointAt = (rig: Rig, name: string) => {
  const joint = rig.body.bind.find((b) => b.name === name);
  if (!joint) throw new Error(`Rig has no joint ${name}`);
  return new THREE.Vector3().fromArray(joint.pos);
};

const partOf = (rig: Rig, name: string) => {
  const part = rig.body.parts.find((p) => p.bone === name);
  if (!part) throw new Error(`Rig has no part ${name}`);
  return part;
};

const euler = new THREE.Euler();
const chestQ = new THREE.Quaternion();
const chestInverse = new THREE.Quaternion();
const headQ = new THREE.Quaternion();
const limbQ = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const offset = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Turns the chest and keeps the head looking where the pose says, whatever the chest does. */
function poseChestAndHead(rig: Rig, chest: string, pose: BodyPose) {
  chestQ.setFromEuler(euler.set(-pose.lean, pose.twist, -pose.tilt, 'YXZ'));
  chestInverse.copy(chestQ).invert();
  rig.setJointQuat(chest, chestQ);
  headQ.setFromEuler(euler.set(pose.headPitch, pose.headTurn, -pose.headTilt, 'YXZ'));
  rig.setJointQuat('Neck', headQ.premultiply(chestInverse));
}

interface ArmFit {
  joint: string;
  /** Middle of the arm, sideways from the joint. The arm turns around it, so it never cuts into the chest. */
  middle: number;
  /** How far a raised arm comes down and in, to stay level with the shoulder. */
  drop: number;
  tuck: number;
}

function poseArm(rig: Rig, arm: ArmFit, side: Side, pose: BodyPose) {
  const out = side === 'R' ? 1 : -1;
  const spread = pose[`armSpread${side}`];
  limbQ
    .setFromAxisAngle(Z, out * spread)
    .multiply(turn.setFromAxisAngle(X, pose[`armSwing${side}`]))
    .multiply(turn.setFromAxisAngle(Y, -out * pose[`armTwist${side}`]));
  rig.setJointQuat(arm.joint, limbQ);

  offset.set(-arm.middle, 0, 0).applyQuaternion(limbQ);
  offset.x += arm.middle;
  const down = offset.y;
  const hanging = -turnedDown(limbQ);
  const level = Math.sqrt(Math.max(0, 1 - hanging * hanging));
  rig.setJointOffset(arm.joint, offset.x - out * arm.tuck * Math.sin(clamp(spread, 0, Math.PI)), down - arm.drop * level, offset.z);
}

/** Height of the arm's far end direction: -1 when it hangs straight down. */
const armDirection = new THREE.Vector3();
const turnedDown = (q: THREE.Quaternion) => armDirection.set(0, -1, 0).applyQuaternion(q).y;

function jointedPoser(rig: Rig): RigPoser {
  const { floor } = rig.body;
  const hip = jointAt(rig, 'LeftUpperLeg');
  const knee = jointAt(rig, 'LeftLowerLeg');
  const ankle = jointAt(rig, 'LeftFoot');
  const thigh = hip.y - knee.y;
  const shin = knee.y - ankle.y;
  const ankleHeight = ankle.y - floor;
  const sole = partOf(rig, 'LeftFoot').size[2] / 2;
  const legLength = hip.y - floor;
  const reach = (thigh + shin) * 0.9985;

  const arms = Object.fromEntries(
    SIDES.map((side): [Side, ArmFit] => {
      const joint = side === 'L' ? 'LeftUpperArm' : 'RightUpperArm';
      const part = partOf(rig, joint);
      const at = jointAt(rig, joint);
      const chest = partOf(rig, 'UpperTorso');
      const chestTop = chest.center[1] + chest.size[1] / 2;
      const above = part.center[1] + part.size[1] / 2 - at.y;
      return [
        side,
        {
          joint,
          middle: part.center[0] - at.x,
          drop: Math.max(0, part.size[0] / 2 - (chestTop - at.y)),
          tuck: Math.max(0, part.size[0] / 2 - above - 0.05),
        },
      ];
    })
  ) as Record<Side, ArmFit>;

  /** Ankle above the ground and ahead of the foot's place while the toes or the heel stay on the ground. */
  const ankleUp = (pitch: number) => ankleHeight * Math.cos(pitch) + sole * Math.sin(Math.abs(pitch));
  const ankleAhead = (pitch: number) =>
    Math.sign(pitch) * -sole * (1 - Math.cos(pitch)) - ankleHeight * Math.sin(pitch);

  return {
    legLength,
    hasElbows: true,
    apply(pose) {
      let hips = legLength * (1 + pose.hipRise);
      for (const side of SIDES) {
        const pitch = pose[`footPitch${side}`];
        const ahead = pose[`footAhead${side}`] * legLength + ankleAhead(pitch);
        const up = pose[`footLift${side}`] * legLength + ankleUp(pitch);
        hips = Math.min(hips, up + Math.sqrt(Math.max(0, reach * reach - ahead * ahead)));
      }
      rig.setRootOffset(0, hips - legLength, 0);

      for (const side of SIDES) {
        const name = side === 'L' ? 'Left' : 'Right';
        const pitch = pose[`footPitch${side}`];
        const ahead = pose[`footAhead${side}`] * legLength + ankleAhead(pitch);
        const down = Math.max(0.1, hips - pose[`footLift${side}`] * legLength - ankleUp(pitch));
        const span = clamp(Math.hypot(ahead, down), Math.abs(thigh - shin) + 0.25, thigh + shin - 1e-4);
        const hipAngle =
          Math.atan2(ahead, down) + Math.acos(clamp((thigh ** 2 + span ** 2 - shin ** 2) / (2 * thigh * span), -1, 1));
        const kneeAngle = Math.acos(clamp((thigh ** 2 + shin ** 2 - span ** 2) / (2 * thigh * shin), -1, 1)) - Math.PI;
        const spread = pose[`legSpread${side}`] * (side === 'R' ? 1 : -1);
        rig.setJoint(`${name}UpperLeg`, hipAngle, 0, spread);
        rig.setJoint(`${name}LowerLeg`, kneeAngle);
        rig.setJoint(`${name}Foot`, pitch - hipAngle - kneeAngle, 0, -spread);

        poseArm(rig, arms[side], side, pose);
        rig.setJoint(`${name}LowerArm`, pose[`elbow${side}`]);
      }
      poseChestAndHead(rig, 'UpperTorso', pose);
    },
  };
}

/** Straight legs step wider than jointed ones of the same length, or the run turns into a patter. */
const BLOCKY_STRIDE = 1.25;
/** How far a straight leg may stick out of the torso or hide inside it. */
const LEG_OUT = 0.1;
const LEG_IN = 0.45;

function blockyPoser(rig: Rig): RigPoser {
  const chestAt = jointAt(rig, 'Torso');
  const hipsAt = jointAt(rig, 'Left Leg').y;
  const leg = hipsAt - rig.body.floor;
  const half = partOf(rig, 'Left Leg').size[2] / 2;
  const corner = Math.hypot(leg, half);
  const cornerAngle = Math.atan2(half, leg);

  const arms = Object.fromEntries(
    SIDES.map((side): [Side, ArmFit] => {
      const joint = side === 'L' ? 'Left Arm' : 'Right Arm';
      const middle = partOf(rig, joint).center[0] - jointAt(rig, joint).x;
      return [side, { joint, middle, drop: 0, tuck: 0 }];
    })
  ) as Record<Side, ArmFit>;

  /** Leg angle that keeps the heel (foot ahead) or the toes (foot behind) on one spot of the ground. */
  const legAngle = (ahead: number) =>
    Math.sign(ahead) * (Math.asin(clamp((Math.abs(ahead) - half) / corner, -1, 1)) + cornerAngle);
  const reachDown = (angle: number) => leg * Math.cos(angle) + half * Math.sin(Math.abs(angle));

  const hipFromChest = new THREE.Vector3();
  const moved = new THREE.Vector3();

  return {
    legLength: leg * BLOCKY_STRIDE,
    hasElbows: false,
    apply(pose) {
      let hips = leg * (1 + pose.hipRise);
      for (const side of SIDES) {
        const angle = legAngle(pose[`footAhead${side}`] * leg * BLOCKY_STRIDE);
        hips = Math.min(hips, reachDown(angle) + pose[`footLift${side}`] * leg + LEG_OUT);
      }

      poseChestAndHead(rig, 'Torso', pose);
      // The hem stays on the hips
      rig.bones[BLOCKY_HIPS]?.quaternion.copy(chestInverse);
      // The chest leans around the hips, not around its own middle
      moved.set(0, chestAt.y - hipsAt, 0).applyQuaternion(chestQ);
      rig.setRootOffset(moved.x, hips - leg + moved.y - (chestAt.y - hipsAt), moved.z);

      for (const side of SIDES) {
        const name = side === 'L' ? 'Left Leg' : 'Right Leg';
        const out = side === 'R' ? 1 : -1;
        const angle = legAngle(pose[`footAhead${side}`] * leg * BLOCKY_STRIDE);
        const inside = clamp(reachDown(angle) + pose[`footLift${side}`] * leg - hips, -LEG_OUT, LEG_IN);
        // Legs keep standing straight under a leaning or turning chest
        limbQ.setFromAxisAngle(Z, out * pose[`legSpread${side}`] * 0.5).multiply(turn.setFromAxisAngle(X, angle));
        limbQ.premultiply(chestInverse);
        rig.setJointQuat(name, limbQ);
        hipFromChest.set(out, 0, 0);
        moved.set(out, inside, 0).applyQuaternion(chestInverse).sub(hipFromChest);
        rig.setJointOffset(name, moved.x, moved.y, moved.z);

        poseArm(rig, arms[side], side, pose);
      }
    },
  };
}
