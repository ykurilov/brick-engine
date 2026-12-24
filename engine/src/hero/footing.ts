import { easing } from './smoothDamp';

/** Model origin (the soles) below the centre of the physical capsule. */
export const SOLES_BELOW_CENTRE = 0.78;

const LIFT_FADES_IN = 0.15;
const LARGEST_SHIFT = 0.3;
/** Metres per second: a hero that caught an edge climbs onto it instead of popping up. */
const FASTEST_CLIMB = 5;

/**
 * Vertical shift of the drawn hero from the physical capsule.
 * The capsule is lifted in one instant at take-off and sways on a spring when it stands;
 * the shift hides both, so the hero leaves the ground smoothly and keeps the soles on it.
 */
export class Footing {
  shift = 0;
  private unseenLift = 0;
  private framesToSeeLift = 0;
  private lastY = 0;

  /** `soleRise`: the soles stand this much above the physical surface. */
  constructor(private readonly soleRise = 0) {}

  reset(centreY: number) {
    this.shift = 0;
    this.unseenLift = 0;
    this.lastY = centreY;
  }

  /** The capsule has just been moved up by `height`; the picture will show it a frame or two later. */
  liftedBy(height: number) {
    this.unseenLift = height;
    this.framesToSeeLift = 4;
  }

  /** `centreY` is the drawn height of the capsule, `surfaceY` is null in the air. */
  update(dt: number, centreY: number, surfaceY: number | null) {
    const drawnBefore = this.lastY + this.shift;
    if (this.unseenLift > 0) {
      const seen = Math.min(Math.max(centreY - this.lastY, 0), this.unseenLift);
      this.shift -= seen;
      this.unseenLift = --this.framesToSeeLift > 0 ? this.unseenLift - seen : 0;
    }
    this.lastY = centreY;

    if (surfaceY === null) {
      this.shift -= this.shift * easing(dt, LIFT_FADES_IN);
      return this.shift;
    }
    const wanted = surfaceY + this.soleRise - (centreY - SOLES_BELOW_CENTRE);
    const toGround = Math.min(Math.max(wanted, -LARGEST_SHIFT), LARGEST_SHIFT);
    const climbing = drawnBefore + FASTEST_CLIMB * dt - centreY;
    this.shift += (toGround - this.shift) * easing(dt, 0.04);
    this.shift = Math.max(this.shift, Math.min(toGround, climbing));
    return this.shift;
  }
}
