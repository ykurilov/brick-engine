import { USUAL_TAKE_OFF } from '../../hero/movement';
import { blendPose, clamp, easing, neutralPose, smoothstep, type BodyPose } from './bodyPose';
import { cadence, gaitForPace, locomotionPose, phaseStandingAhead } from './gait';
import { FootGrip, type BodyTravel } from './footGrip';
import { airPose, dancePose, idlePose, wavePose } from './moves';

export type Emote = 'none' | 'wave' | 'dance';

/** What the character is doing right now, in world units and seconds. */
export interface MotionState {
  /** Speed over whatever the character stands on. */
  speed: number;
  verticalSpeed: number;
  grounded: boolean;
  /** Turning left, radians per second. */
  turnRate: number;
  emote: Emote;
  /** Upward speed at the start of a plain jump, 8.4 by default: the pose in the air goes with the jump. */
  takeOffSpeed?: number;
  /**
   * Way of the drawn body over whatever it stands on since the previous frame: world units along and to the right of
   * where it faces, radians to the left. Without it the character walks straight on at `speed`.
   */
  travelled?: BodyTravel;
}

export const standingStill = (): MotionState => ({
  speed: 0,
  verticalSpeed: 0,
  grounded: true,
  turnRate: 0,
  emote: 'none',
});

export interface MotionFigure {
  /** World units. */
  legLength: number;
  hasElbows: boolean;
}

const MOVING_FROM = 0.15;
const MOVING_FULLY = 1.1;
/** A shorter flight keeps enough of the run in the pose to go on with the same step. */
const FULL_FLIGHT = 0.8;

/** Turns what the character does into its pose, frame after frame, with no jumps between moves. */
export class CharacterMotion {
  readonly pose = neutralPose();
  /** Whole body leaning around the feet: into a turn (to the right is +) and into speeding up (forward is +). */
  bank = 0;
  surge = 0;

  private readonly scratch = neutralPose();
  private readonly gripL = new FootGrip(-1);
  private readonly gripR = new FootGrip(1);
  private readonly travel: BodyTravel = { ahead: 0, right: 0, turn: 0 };
  private phase = 0;
  private speed = 0;
  private air = 0;
  private wave = 0;
  private dance = 0;
  private airSpeed = 0;
  private wasGrounded = true;
  private squash = 0;
  private squashSpeed = 0;
  private time: number;

  constructor(
    private readonly figure: MotionFigure,
    startTime = 0
  ) {
    this.time = startTime;
  }

  update(dt: number, state: MotionState): BodyPose {
    this.time += dt;
    const { pose, scratch } = this;
    const { legLength, hasElbows } = this.figure;

    const previousSpeed = this.speed;
    this.speed += (state.speed - this.speed) * easing(dt, 0.045);
    const lands = state.grounded && !this.wasGrounded;
    this.leanWithBody(dt, state, dt > 0 ? (this.speed - previousSpeed) / dt : 0);
    this.absorbLanding(dt, state);

    const landsAhead = pose.footAheadL;
    idlePose(pose, this.time);

    const moving = smoothstep(MOVING_FROM, MOVING_FULLY, this.speed);
    let standsL = false;
    let standsR = false;
    if (moving > 0) {
      const pace = this.speed / legLength;
      const gait = gaitForPace(pace);
      // Runs on from the foot that reaches the ground in front
      if (lands && this.air > FULL_FLIGHT) this.phase = phaseStandingAhead(landsAhead, gait);
      else if (state.grounded) this.phase += (cadence(pace, gait) * dt) / Math.max(moving, 0.5);
      else this.phase += cadence(pace, gait) * dt * 0.25;
      this.phase -= Math.floor(this.phase);
      locomotionPose(scratch, this.phase, gait);
      blendPose(pose, scratch, moving);
      standsL = this.phase < gait.duty;
      standsR = (this.phase + 0.5) % 1 < gait.duty;
    } else {
      this.phase = gaitForPace(0).duty / 2; // the next walk starts from standing on the left foot
    }

    this.dance += ((state.emote === 'dance' ? 1 : 0) - this.dance) * easing(dt, 0.12);
    this.wave += ((state.emote === 'wave' ? 1 : 0) - this.wave) * easing(dt, 0.12);
    if (this.dance > 0.001) {
      dancePose(scratch, this.time, hasElbows);
      blendPose(pose, scratch, this.dance * (1 - moving));
    }
    if (this.wave > 0.001) {
      wavePose(scratch, this.time, hasElbows);
      blendPose(pose, scratch, this.wave * (1 - moving));
    }

    this.air += ((state.grounded ? 0 : 1) - this.air) * easing(dt, state.grounded ? 0.045 : 0.06);
    if (this.air > 0.001) {
      airPose(scratch, this.time, this.airSpeed * clamp(USUAL_TAKE_OFF / (state.takeOffSpeed ?? USUAL_TAKE_OFF), 0.4, 3));
      blendPose(pose, scratch, this.air);
    }
    if (state.travelled) this.holdFeet(dt, state.travelled, state.grounded, standsL, standsR);

    pose.hipRise -= this.squash;
    pose.lean += this.squash * 0.9;
    pose.headPitch -= this.squash * 0.5;
    pose.armSpreadL += this.squash * 1.8;
    pose.armSpreadR += this.squash * 1.8;
    pose.elbowL += this.squash;
    pose.elbowR += this.squash;
    return pose;
  }

  private holdFeet(dt: number, travelled: BodyTravel, grounded: boolean, standsL: boolean, standsR: boolean) {
    const { pose, gripL, gripR, travel } = this;
    if (!grounded) {
      gripL.fly(pose.footAheadL, pose.legSpreadL);
      gripR.fly(pose.footAheadR, pose.legSpreadR);
      return;
    }
    travel.ahead = travelled.ahead / this.figure.legLength;
    travel.right = travelled.right / this.figure.legLength;
    travel.turn = travelled.turn;
    gripL.update(dt, pose.footAheadL, pose.legSpreadL, standsL, travel);
    gripR.update(dt, pose.footAheadR, pose.legSpreadR, standsR, travel);
    pose.footAheadL += gripL.ahead;
    pose.footAheadR += gripR.ahead;
    pose.footLiftL += gripL.lift;
    pose.footLiftR += gripR.lift;
    pose.legSpreadL -= gripL.right;
    pose.legSpreadR += gripR.right;
  }

  private leanWithBody(dt: number, state: MotionState, acceleration: number) {
    const grip = state.grounded ? 1 : 0.35;
    const surge = clamp(acceleration * 0.006, -0.2, 0.14) * grip;
    const bank = clamp(-state.turnRate * this.speed * 0.006, -0.2, 0.2) * grip;
    this.surge += (surge - this.surge) * easing(dt, 0.07);
    this.bank += (bank - this.bank) * easing(dt, 0.09);
  }

  /** Knees give on landing, the deeper the faster the fall, and spring back; legs stretch on take-off. */
  private absorbLanding(dt: number, state: MotionState) {
    if (state.grounded && !this.wasGrounded) {
      this.squashSpeed += clamp(-this.airSpeed * 0.28, 0, 3.6);
    } else if (!state.grounded) {
      this.airSpeed += (state.verticalSpeed - this.airSpeed) * easing(dt, 0.03);
      if (this.wasGrounded) this.airSpeed = state.verticalSpeed;
    }
    this.wasGrounded = state.grounded;

    const stiffness = 210;
    const damping = 23;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      this.squashSpeed += (-stiffness * this.squash - damping * this.squashSpeed) * step;
      this.squash += this.squashSpeed * step;
    }
    this.squash = clamp(this.squash, -0.03, 0.26);
  }
}
