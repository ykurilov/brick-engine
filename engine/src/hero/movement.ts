import type { SceneDescription } from '../scene/sceneDescription';

type MovementSettings = SceneDescription['movement'];

/** Metres per second squared where `gravity` is 1. */
export const WORLD_GRAVITY = 19.6;
/** Everything falls down faster than it flies up: a jump feels crisp. */
export const FALLING_HEAVIER = 1.45;
/** Ecctrl lets the hero fall no faster. */
export const FASTEST_FALL = 20;

/** Between these the engine has been checked in every combination. */
export const MOVEMENT_LIMITS = {
  jumpHeight: [1, 6],
  walkSpeed: [3, 12],
  runSpeed: [3, 16],
  gravity: [0.25, 2],
} as const;

const USUAL_WALK = 6.8;
export const USUAL_RUN = 9.8;
export const USUAL_TAKE_OFF = 8.4;
const USUAL_JUMP = 2;
/** From the top of the usual jump. */
export const USUAL_LANDING = Math.sqrt(2 * WORLD_GRAVITY * FALLING_HEAVIER * USUAL_JUMP);
/** The soles leave the ground this much above it, out of reach of the spring that holds a standing hero. */
const TAKE_OFF_LIFT = 0.22;
/** The physics counts the speed at the end of each of its small steps, which takes a little off the height. */
const PHYSICS_STEP = 1 / 240;

/** How the hero of a scene moves. Metres and seconds. */
export interface Movement {
  jumpHeight: number;
  walkSpeed: number;
  runSpeed: number;
  /** 1 is the usual one. */
  gravity: number;
  /** Upward speed that gives the height of the jump. */
  takeOffSpeed: number;
  /** Speed at the end of a jump on level ground. */
  landingSpeed: number;
}

export function movementOf({ movement = {} }: Pick<SceneDescription, 'movement'>): Movement {
  const { jumpHeight, walkSpeed = USUAL_WALK, gravity = 1 } = movement;
  const { runSpeed = Math.max(USUAL_RUN, walkSpeed) } = movement;
  const height = jumpHeight ?? USUAL_JUMP;
  const pull = WORLD_GRAVITY * gravity;
  const lost = (pull * PHYSICS_STEP) / 2;
  return {
    jumpHeight: height,
    walkSpeed,
    runSpeed,
    gravity,
    takeOffSpeed:
      jumpHeight === undefined
        ? USUAL_TAKE_OFF * Math.sqrt(gravity)
        : lost + Math.sqrt(lost * lost + 2 * pull * (height - TAKE_OFF_LIFT)),
    landingSpeed: Math.min(Math.sqrt(2 * pull * FALLING_HEAVIER * height), FASTEST_FALL),
  };
}

/** `hero.toss` promises a height, so the same number throws as high with any gravity. */
export const tossSpeed = (speed: number, { gravity }: Movement) => speed * Math.sqrt(gravity);

/** The highest step the hero still gets onto without luck, counted from the top of the jump. */
const SPARE_HEIGHT = 0.2;
/** Share of the flight to count on: nobody jumps off the very edge every time. */
const RELIABLE = 0.92;

/**
 * Widest gap between two edges, in metres, that the hero crosses reliably with the `movement` of a scene.
 * `rise` is how much higher the other side is, negative when it is lower. 0 means that it cannot be reached.
 */
export function jumpReach(movement?: MovementSettings, rise = 0): { walk: number; run: number } {
  const { jumpHeight, walkSpeed, runSpeed, gravity, takeOffSpeed } = movementOf({ movement });
  const drop = jumpHeight - rise;
  if (drop < SPARE_HEIGHT) return { walk: 0, run: 0 };
  const pull = WORLD_GRAVITY * gravity;
  const heavier = pull * FALLING_HEAVIER;
  const untilFastest = FASTEST_FALL ** 2 / (2 * heavier);
  const down =
    drop < untilFastest ? Math.sqrt((2 * drop) / heavier) : FASTEST_FALL / heavier + (drop - untilFastest) / FASTEST_FALL;
  const seconds = (takeOffSpeed / pull + down) * RELIABLE;
  const reach = (speed: number) => Math.floor(speed * seconds * 10) / 10;
  return { walk: reach(walkSpeed), run: reach(runSpeed) };
}
