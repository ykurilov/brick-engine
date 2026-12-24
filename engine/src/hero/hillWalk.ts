import type { RapierRigidBody } from '@react-three/rapier';
import type { Land } from '../scene/land';
import type { Vec3 } from '../scenery/blockBuilder';

/** Centre of the capsule above the ground when the hero stands: Ecctrl holds it there on a spring. */
const CENTRE_ABOVE_GROUND = 0.9;
/** The spring lets the hero down softly; from here on the ground leads. */
const NEAR_REST = 0.25;
/** Falling onto the ground faster than this is a landing: the spring takes the blow. */
const LANDS_FROM_SPEED = 2.5;
const RETURN_PER_SECOND = 12;
const FOOT_RADIUS = 0.3;
const LEVEL = 0.005;

type Body = Pick<RapierRigidBody, 'translation' | 'linvel' | 'setLinvel' | 'gravityScale'>;

/**
 * Leads the hero over hills and slopes. The spring of Ecctrl learns of a rise only after it has squeezed or let go,
 * so on a hillside it lags and then throws the hero up; here the ground ahead is known, and the hero goes along with it.
 */
export class HillWalk {
  /** How fast the ground under the hero goes up, m/s. 0 off the hills. */
  climb = 0;

  constructor(
    private readonly land: Land,
    /** Height of whatever is really under a point, bodies of things included. */
    private readonly solidBelow: (x: number, y: number, z: number) => number | null
  ) {}

  /** Height of the hillside under the hero; null on level ground, on things and on moving platforms. `standsAt` is where the foot touches. */
  heightUnder([x, y, z]: Vec3, standsAt: number): number | null {
    const { land } = this;
    if (land.isFlat) return null;
    const lean = Math.hypot(this.differenceTo(x, y, z, 0.1, 0), this.differenceTo(x, y, z, 0, 0.1)) / 0.2;
    const isLevel = lean < LEVEL && land.onGround([x, y, z])[1] - y < LEVEL;
    const height = land.groundAt([x, y, z]);
    if (isLevel || height === null) return null;
    if (Math.abs(standsAt - height) > FOOT_RADIUS * Math.min(lean, 1) + 0.06) return null;
    const solid = this.solidBelow(x, y, z);
    return solid !== null && Math.abs(solid - height) > 0.05 ? null : height;
  }

  /** Call before a physics step, after Ecctrl has pushed the hero standing on the ground. */
  lead(body: Body, standsAt: number, gravity: number, dt: number) {
    this.climb = 0;
    const { x, y, z } = body.translation();
    const height = this.heightUnder([x, y, z], standsAt);
    if (height === null || Math.abs(y - height - CENTRE_ABOVE_GROUND) > NEAR_REST) return;
    const speed = body.linvel();
    const ahead = this.land.groundAt([x + speed.x * dt, y, z + speed.z * dt]);
    // A wall or an edge, not a hillside
    if (ahead === null || Math.abs(ahead - height) > Math.hypot(speed.x, speed.z) * dt + 0.02) return;
    const climb = (ahead - height) / dt;
    // Ecctrl has just damped the climb, so a hero that lags behind the ground is no reason to leave it
    if (speed.y < Math.min(climb, 0) - LANDS_FROM_SPEED) return;
    this.climb = climb;
    const toRest = (height + CENTRE_ABOVE_GROUND - y) * RETURN_PER_SECOND;
    body.setLinvel({ x: speed.x, y: climb + toRest + gravity * body.gravityScale() * dt, z: speed.z }, true);
  }

  private differenceTo(x: number, y: number, z: number, dx: number, dz: number) {
    const { land } = this;
    const before = land.groundAt([x - dx, y, z - dz]);
    const after = land.groundAt([x + dx, y, z + dz]);
    // By a step or an edge there is no lean to speak of
    return before === null || after === null || Math.abs(after - before) > 0.2 ? 0 : after - before;
  }
}
