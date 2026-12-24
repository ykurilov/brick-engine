import * as THREE from 'three';
import { SmoothValue } from '../hero/smoothDamp';
import type { Vec3 } from './blockBuilder';

/** A plant tall enough to hide the hero. */
export interface TallPlant {
  root: Vec3;
  /** Half width. */
  radius: number;
  height: number;
}

/** What a plant in the way does: its crown turns see-through, or the whole plant shrinks into its root. */
export const PLANTS_IN_THE_WAY = ['fade', 'shrink'] as const;
export type PlantsInTheWay = (typeof PLANTS_IN_THE_WAY)[number];

/** Slot 0 belongs to flowers and grass, which are never in the way. */
export const PLANT_SLOTS = 24;

/** How far each plant has given way, 0..1, by slot. `YieldingPlants` turns it into a picture. */
export const plantsGivenWay = new Array<number>(PLANT_SLOTS).fill(0);

interface Reach {
  /** Added to the half width and to the height of the plant. */
  aside: number;
  above: number;
  /** How far the plant has to be from the hero towards the camera. */
  before: number;
  /** Share of the way from the camera to the hero, and distance beyond the leaves. */
  nearCamera: number;
  beyondLeaves: number;
}

const GIVES_WAY: Reach = { aside: 0.7, above: 0.5, before: 0.4, nearCamera: 0.5, beyondLeaves: 0.5 };
/** For the view expected in a moment. Tighter: a hero who only runs up to the plant and turns back never needs it gone. */
const GIVES_WAY_AHEAD: Reach = { ...GIVES_WAY, aside: 0.1 };
/** Wider than one step of the hero, so that shuffling on one spot does not bring the plant back and forth. */
const RETURNS: Reach = { aside: 2, above: 1.6, before: -0.5, nearCamera: 0.66, beyondLeaves: 1.7 };

/** The way must stay free this long before a plant comes back. */
const PATIENCE = 0.8;
const GIVE_WAY_TIME = 0.11;
const RETURN_TIME = 0.3;

/** A plant starts to give way before it covers the hero: the view is also checked this much later. */
const SECONDS_AHEAD = 0.15;
const FURTHEST_AHEAD = 2;
/** A camera that moves further in one frame has cut to another place. */
const CUT_DISTANCE = 4;

interface State {
  givesWay: boolean;
  freeFor: number;
  given: SmoothValue;
}

/** Decides which plants stand between the camera and the hero or right at the camera, calmly and with a memory. */
export class GivingWay {
  private readonly states: State[];
  private readonly lastHero = new THREE.Vector3();
  private readonly lastCamera = new THREE.Vector3();
  private readonly heroAhead = new THREE.Vector3();
  private readonly cameraAhead = new THREE.Vector3();
  private hasCut = true;

  /** For plant `i` it writes to `given[i + 1]`. */
  constructor(
    private readonly plants: TallPlant[],
    private readonly given: number[]
  ) {
    this.states = plants.map(() => ({ givesWay: false, freeFor: 0, given: new SmoothValue() }));
  }

  /** The next view is a new one: plants take their places in it at once. */
  cut() {
    this.hasCut = true;
  }

  update(dt: number, hero: THREE.Vector3, camera: THREE.Vector3) {
    const isCut = this.hasCut || camera.distanceTo(this.lastCamera) > CUT_DISTANCE;
    this.hasCut = false;
    lookAhead(this.heroAhead, hero, isCut ? hero : this.lastHero, dt);
    lookAhead(this.cameraAhead, camera, isCut ? camera : this.lastCamera, dt);
    this.lastHero.copy(hero);
    this.lastCamera.copy(camera);

    this.plants.forEach((plant, i) => {
      const state = this.states[i];
      const isInTheWay = (now: Reach, ahead: Reach) =>
        hides(plant, hero, camera, now) || hides(plant, this.heroAhead, this.cameraAhead, ahead);

      if (isCut) {
        state.givesWay = isInTheWay(GIVES_WAY, GIVES_WAY_AHEAD);
        state.freeFor = 0;
        state.given.jumpTo(state.givesWay ? 1 : 0);
      } else if (state.givesWay) {
        state.freeFor = isInTheWay(RETURNS, RETURNS) ? 0 : state.freeFor + dt;
        state.givesWay = state.freeFor < PATIENCE;
      } else if (isInTheWay(GIVES_WAY, GIVES_WAY_AHEAD)) {
        state.givesWay = true;
        state.freeFor = 0;
      }
      const given = state.given.chase(state.givesWay ? 1 : 0, state.givesWay ? GIVE_WAY_TIME : RETURN_TIME, dt);
      this.given[i + 1] = given > 0.995 ? 1 : given < 0.005 ? 0 : given;
    });
  }
}

/** Outside of the crown and inside of it, where its leaves cover the whole screen. */
const SEEN_THROUGH = { fromOutside: 0.36, fromInside: 0.12 };
/** The crown gets thinner over this many metres before the camera touches it. */
const APPROACH = 3;

/** Of a plant that fades instead of shrinking. */
export function opacityInTheWay({ root, radius, height }: TallPlant, camera: THREE.Vector3, given: number): number {
  const aside = Math.max(Math.hypot(camera.x - root[0], camera.z - root[2]) - radius, 0);
  const above = Math.max(camera.y - root[1] - height, root[1] - camera.y, 0);
  const seen = THREE.MathUtils.lerp(
    SEEN_THROUGH.fromInside,
    SEEN_THROUGH.fromOutside,
    THREE.MathUtils.smoothstep(Math.hypot(aside, above), 0, APPROACH)
  );
  return THREE.MathUtils.lerp(1, seen, given);
}

function lookAhead(target: THREE.Vector3, now: THREE.Vector3, before: THREE.Vector3, dt: number) {
  target.subVectors(now, before).multiplyScalar(dt > 0 ? SECONDS_AHEAD / dt : 0);
  target.clampLength(0, FURTHEST_AHEAD).add(now);
}

function hides({ root, radius, height }: TallPlant, hero: THREE.Vector3, camera: THREE.Vector3, reach: Reach): boolean {
  const fromCamera = Math.hypot(root[0] - camera.x, root[1] + height * 0.6 - camera.y, root[2] - camera.z);
  if (fromCamera < Math.max(reach.nearCamera * camera.distanceTo(hero), radius + reach.beyondLeaves)) return true;

  const viewX = camera.x - hero.x;
  const viewZ = camera.z - hero.z;
  const plantX = root[0] - hero.x;
  const plantZ = root[2] - hero.z;
  const view = Math.max(Math.hypot(viewX, viewZ), 0.01);
  const along = (plantX * viewX + plantZ * viewZ) / view;
  if (along < reach.before) return false;
  const share = THREE.MathUtils.clamp(along / view, 0, 1);
  if (Math.hypot(plantX - viewX * share, plantZ - viewZ * share) > radius + reach.aside) return false;
  return hero.y + (camera.y - hero.y) * share - root[1] < height + reach.above;
}
