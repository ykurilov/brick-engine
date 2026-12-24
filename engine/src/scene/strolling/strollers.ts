import { ACTING } from '../../character/motion/acting';
import { clamp, easing } from '../../character/motion/bodyPose';
import { standingStill, type MotionState } from '../../character/motion/characterMotion';
import type { BodyTravel } from '../../character/motion/footGrip';
import { createSeededRandom, type SeededRandom } from '../../scenery/seededRandom';
import type { SceneCharacter, SceneDescription } from '../sceneDescription';
import { findWay, type Way } from './findWay';
import { groundOf, type WalkableGround } from './walkableGround';

export interface HeroPlace {
  readonly position: { readonly x: number; readonly z: number };
  readonly soles: number;
}

const LONGEST_FRAME = 0.1;
const LONGEST_STEP = 1 / 30;

const PACE = [1.2, 1.55] as const;
const SPEEDS_UP = 2.2;
const SLOWS_DOWN = 2.6;
/** Somebody has jumped right in front. */
const STOPS_SHORT = 8;
const FASTEST_TURN = 2.8;
const LOOKS_AHEAD = 0.45;
/** Turned further from the way than the first, slows down; than the second, turns on the spot. Radians. */
const TURNS_WALKING = [0.3, 0.9] as const;

const REST_SECONDS = [3, 8] as const;
const FIRST_REST_SECONDS = [0.5, 6] as const;
const SECONDS_TO_TRY_AGAIN = [0.8, 2] as const;
/** Comes to rest before the pose, and out of the pose before the walk. */
const SETTLES = 0.45;
const GOALS_TO_TRY = 16;
const OPEN_VIEW = 4;

/** Between the middles of two on their ways: their swinging hands do not touch. */
const APART = 1.45;
/** Between the middles of the stroller and the hero. They touch at 0.7. */
const STOPS_BEFORE_HERO = 0.98;
const HERO_PUSHES = 0.85;
const HERO_ON_HEAD = 0.8;
const HEAD_HEIGHT = 1.2;
const OVER_HEAD = 3.2;
const PATIENCE_WITH_HERO = 1.2;
const PATIENCE_WHEN_PUSHED = 0.5;
const LOOKS_FOR_HERO_AHEAD = 1.4;

/** The speed from which there is still time to slow down smoothly, counted in steps of `dt`. */
const fastestToStopIn = (metres: number, dt: number) => SLOWS_DOWN * (Math.sqrt(dt ** 2 + (2 * metres) / SLOWS_DOWN) - dt);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function seedOf(text: string): number {
  let seed = 7;
  for (let i = 0; i < text.length; i += 1) seed = Math.imul(seed ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return seed;
}

/** One character that walks around by itself. Only reads the plan of the ground, so it needs no physics. */
export class Stroller {
  x: number;
  readonly y: number;
  z: number;
  heading: number;
  /** What the body does in this frame. */
  readonly motion: MotionState & { travelled: BodyTravel } = { ...standingStill(), travelled: { ahead: 0, right: 0, turn: 0 } };

  private readonly ground: WalkableGround;
  private readonly random: SeededRandom;
  private readonly taken: Uint8Array;
  private readonly pace: number;
  private way: Way | null = null;
  /** Metres walked along the way, and the last point passed. */
  private walked = 0;
  private passed = 0;
  private speed = 0;
  private turnRate = 0;
  private facing: number;
  private restLeft: number;
  private restedFor = SETTLES;
  private hinderedFor = 0;

  constructor(scene: SceneDescription, readonly def: SceneCharacter) {
    [this.x, this.y, this.z] = def.position;
    this.heading = this.facing = def.heading;
    this.ground = groundOf(scene, def);
    this.taken = new Uint8Array(this.ground.reachable.length);
    this.random = createSeededRandom(seedOf(def.id));
    this.pace = this.random.range(...PACE);
    this.restLeft = this.random.range(...FIRST_REST_SECONDS);
    this.act(0);
  }

  /** `mayThink` allows one search of a way. Returns whether it was used. */
  update(dt: number, hero: HeroPlace, others: readonly Stroller[], mayThink: boolean): boolean {
    const { x, z, heading } = this;
    const hasThought = mayThink && this.think(hero, others);
    for (let left = dt; left > 1e-9; left -= LONGEST_STEP) this.step(Math.min(left, LONGEST_STEP), hero);

    const { travelled } = this.motion;
    const [fx, fz] = [Math.sin(this.heading), Math.cos(this.heading)];
    const [dx, dz] = [this.x - x, this.z - z];
    travelled.ahead = dx * fx + dz * fz;
    travelled.right = dz * fx - dx * fz;
    travelled.turn = wrap(this.heading - heading);
    this.motion.turnRate = this.turnRate;
    this.act(dt);
    return hasThought;
  }

  /** Stops at once, to start off again later. */
  halt() {
    this.speed = this.turnRate = 0;
    const { travelled } = this.motion;
    travelled.ahead = travelled.right = travelled.turn = this.motion.turnRate = 0;
    this.act(0);
  }

  private get isAtRest() {
    return !this.way && this.restedFor >= SETTLES && this.restLeft > SETTLES;
  }

  /** The pose of the description while it rests, a plain walk otherwise. */
  private act(dt: number) {
    const { motion } = this;
    const acts = this.isAtRest ? ACTING[this.def.pose] : ACTING.idle;
    motion.emote = acts.emote;
    motion.grounded = acts.grounded;
    motion.verticalSpeed = acts.verticalSpeed;
    motion.speed = this.speed + acts.speed;
    // Walking on the spot: the ground goes by under the feet
    motion.travelled.ahead += acts.speed * dt;
  }

  private think(hero: HeroPlace, others: readonly Stroller[]): boolean {
    const isHindered = this.hinderedFor > (this.way ? PATIENCE_WITH_HERO : PATIENCE_WHEN_PUSHED);
    if (this.isUnder(hero) || (this.way ? !isHindered : this.restLeft > 0 && !isHindered)) return false;
    if (!this.way && this.restedFor < SETTLES) return false;
    if (!this.way && this.isAtRest) {
      // Pushed in the middle of its pose
      this.restLeft = SETTLES;
      return false;
    }
    this.hinderedFor = 0;
    this.markTaken(hero, others);
    const wanted = this.way && this.ground.cellAt(this.way.x[this.way.x.length - 1], this.way.z[this.way.z.length - 1]);
    const goal = wanted !== null && !this.taken[wanted] && this.isFarEnough(wanted) ? wanted : this.chooseGoal();
    const way = goal < 0 ? null : findWay(this.ground, this.x, this.z, goal, this.taken);
    if (way) this.setOff(way);
    else this.rest(this.random.range(...SECONDS_TO_TRY_AGAIN), this.heading);
    return true;
  }

  private setOff(way: Way) {
    this.way = way;
    this.walked = this.passed = 0;
  }

  private rest(seconds: number, facing: number) {
    // Whoever only waits for a free way does not start the pose anew
    if (this.way) this.restedFor = 0;
    this.way = null;
    this.speed = 0;
    this.restLeft = seconds;
    this.facing = facing;
  }

  private chooseGoal(): number {
    const { stops } = this.ground;
    for (let i = 0; i < GOALS_TO_TRY && stops.length > 0; i += 1) {
      const goal = this.random.pick(stops);
      if (!this.taken[goal] && this.isFarEnough(goal)) return goal;
    }
    return -1;
  }

  private isFarEnough(cell: number) {
    return Math.hypot(this.ground.xOf(cell) - this.x, this.ground.zOf(cell) - this.z) >= this.ground.shortestWalk;
  }

  /** Ways never cross while somebody is still to pass there, so two strollers cannot meet head-on or lock each other. */
  private markTaken(hero: HeroPlace, others: readonly Stroller[]) {
    const { taken, ground } = this;
    taken.fill(0);
    /** Whoever is already too close may go sideways and away, but not nearer. */
    const takeAround = (x: number, z: number, radius: number) => {
      const [awayX, awayZ] = [this.x - x, this.z - z];
      const distance = Math.hypot(awayX, awayZ);
      ground.forEachWithin(x, z, radius, (cell) => {
        const away = ((ground.xOf(cell) - x) * awayX + (ground.zOf(cell) - z) * awayZ) / (distance || 1);
        if (distance >= radius || away < distance - 0.05) taken[cell] = 1;
      });
    };
    for (const other of others) {
      if (other === this || Math.abs(other.y - this.y) > OVER_HEAD) continue;
      takeAround(other.x, other.z, APART);
      const { way } = other;
      if (!way) continue;
      for (let i = way.x.length - 1; i > other.passed; i -= 2) takeAround(way.x[i], way.z[i], APART);
    }
    if (this.isLevelWith(hero)) takeAround(hero.position.x, hero.position.z, APART);
  }

  private step(dt: number, hero: HeroPlace) {
    const { way } = this;
    if (!way) {
      this.restedFor += dt;
      if (!this.isUnder(hero)) this.restLeft -= dt;
      const isPushed = this.isLevelWith(hero) && !this.isUnder(hero) && this.toHero(hero) < HERO_PUSHES;
      this.hinderedFor = isPushed ? this.hinderedFor + dt : 0;
      this.turnTo(this.facing, dt);
      return;
    }

    const goesTo = this.directionAt(way, LOOKS_AHEAD);
    this.turnTo(goesTo, dt);
    const [slowsAt, stopsAt] = TURNS_WALKING;
    const turnedAway = Math.abs(wrap(this.heading - goesTo));
    const left = way.length - this.walked;
    const free = this.freeWayBefore(hero, way);
    const wanted = Math.min(
      this.pace * clamp((stopsAt - turnedAway) / (stopsAt - slowsAt), 0, 1),
      Math.max(0.08, fastestToStopIn(left, dt)),
      fastestToStopIn(free, dt)
    );
    const slowsDown = free === 0 ? STOPS_SHORT : SLOWS_DOWN * 1.5;
    this.speed = clamp(wanted, this.speed - slowsDown * dt, this.speed + SPEEDS_UP * dt);
    this.hinderedFor = free < 0.1 && this.speed < 0.1 ? this.hinderedFor + dt : 0;

    this.walked = Math.min(way.length, this.walked + this.speed * dt);
    while (this.passed < way.x.length - 2 && way.along[this.passed + 1] <= this.walked) this.passed += 1;
    const share = this.shareOfPiece(way, this.passed, this.walked);
    this.x = way.x[this.passed] + (way.x[this.passed + 1] - way.x[this.passed]) * share;
    this.z = way.z[this.passed] + (way.z[this.passed + 1] - way.z[this.passed]) * share;
    if (way.length - this.walked < 0.0005) this.rest(this.random.range(...REST_SECONDS), this.openHeading());
  }

  private shareOfPiece({ along }: Way, piece: number, walked: number) {
    const length = along[piece + 1] - along[piece];
    return length > 0 ? clamp((walked - along[piece]) / length, 0, 1) : 1;
  }

  /** Towards the point of the way a little ahead. */
  private directionAt(way: Way, ahead: number): number {
    const target = Math.min(way.length, this.walked + ahead);
    let i = this.passed;
    while (i < way.x.length - 2 && way.along[i + 1] < target) i += 1;
    const share = this.shareOfPiece(way, i, target);
    const dx = way.x[i] + (way.x[i + 1] - way.x[i]) * share - this.x;
    const dz = way.z[i] + (way.z[i + 1] - way.z[i]) * share - this.z;
    // At the very end there is nothing ahead to look at
    return Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, dz) : this.heading;
  }

  private turnTo(heading: number, dt: number) {
    const wanted = clamp(wrap(heading - this.heading) * 5, -FASTEST_TURN, FASTEST_TURN);
    this.turnRate += (wanted - this.turnRate) * easing(dt, 0.08);
    this.heading += this.turnRate * dt;
  }

  /** Metres of the way before the hero gets too close. */
  private freeWayBefore(hero: HeroPlace, way: Way): number {
    if (!this.isLevelWith(hero)) return Infinity;
    if (this.isUnder(hero)) return 0;
    const { x, z } = hero.position;
    const now = this.toHero(hero);
    if (now > LOOKS_FOR_HERO_AHEAD + STOPS_BEFORE_HERO) return Infinity;
    for (let i = this.passed + 1; i < way.x.length; i += 1) {
      const ahead = way.along[i] - this.walked;
      if (ahead > LOOKS_FOR_HERO_AHEAD) break;
      const then = Math.hypot(way.x[i] - x, way.z[i] - z);
      // Walking past or away is fine even when the hero stands too close
      if (then < STOPS_BEFORE_HERO && then < now - 0.15) return now < STOPS_BEFORE_HERO ? 0 : Math.max(0, ahead - (STOPS_BEFORE_HERO - then) - 0.05);
    }
    return Infinity;
  }

  private toHero({ position }: HeroPlace) {
    return Math.hypot(position.x - this.x, position.z - this.z);
  }

  private isLevelWith({ soles }: HeroPlace) {
    return soles > this.y - 1.5 && soles < this.y + OVER_HEAD;
  }

  private isUnder(hero: HeroPlace) {
    return hero.soles > this.y + HEAD_HEIGHT && hero.soles < this.y + OVER_HEAD && this.toHero(hero) < HERO_ON_HEAD;
  }

  /** Rests looking at an open place and not at a wall. */
  private openHeading(): number {
    let best = this.heading;
    let furthest = -1;
    for (let i = 0; i < 5; i += 1) {
      const heading = this.heading + this.random.range(-2, 2);
      let view = 0;
      while (view < OPEN_VIEW) {
        const cell = this.ground.cellAt(this.x + Math.sin(heading) * view, this.z + Math.cos(heading) * view);
        if (cell < 0 || !this.ground.reachable[cell]) break;
        view += 0.5;
      }
      if (view <= furthest) continue;
      best = heading;
      furthest = view;
    }
    return best;
  }
}

/** All the characters of a scene that walk around by themselves. */
export class Strollers {
  readonly all: Stroller[];
  private nextToThink = 0;

  constructor(scene: SceneDescription) {
    this.all = (scene.characters ?? []).filter((def) => def.stroll).map((def) => new Stroller(scene, def));
  }

  /** Once a frame. At most one of them looks for a way in a frame. */
  update(frame: number, hero: HeroPlace) {
    const dt = clamp(frame, 0, LONGEST_FRAME);
    const { all } = this;
    let mayThink = true;
    const first = this.nextToThink;
    for (let i = 0; i < all.length; i += 1) {
      const turn = (first + i) % all.length;
      if (!all[turn].update(dt, hero, all, mayThink)) continue;
      mayThink = false;
      this.nextToThink = (turn + 1) % all.length;
    }
  }

  /** The world stands still: they stop where they are. */
  pause() {
    for (const stroller of this.all) stroller.halt();
  }
}
