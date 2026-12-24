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

/** Slot 0 belongs to flowers and grass, which never duck. */
export const PLANT_SLOTS = 24;

/** How far each plant has shrunk into its root, 0..1, by slot. The garden material reads it. */
export const plantShrink = { value: new Array<number>(PLANT_SLOTS).fill(0) };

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

const DUCKS: Reach = { aside: 0.7, above: 0.5, before: 0.4, nearCamera: 0.5, beyondLeaves: 0.5 };
/** For the view expected in a moment. Tighter: a hero who only runs up to the plant and turns back never needs it hidden. */
const DUCKS_AHEAD: Reach = { ...DUCKS, aside: 0.1 };
/** Wider than one step of the hero, so that shuffling on one spot does not bring the plant back and forth. */
const RETURNS: Reach = { aside: 2, above: 1.6, before: -0.5, nearCamera: 0.66, beyondLeaves: 1.7 };

/** The way must stay free this long before a plant comes back. */
const PATIENCE = 0.8;
const DUCK_TIME = 0.11;
const RETURN_TIME = 0.3;

/** A plant starts to duck before it covers the hero: the view is also checked this much later. */
const SECONDS_AHEAD = 0.15;
const FURTHEST_AHEAD = 2;
/** A camera that moves further in one frame has cut to another place. */
const CUT_DISTANCE = 4;

interface State {
  isDucked: boolean;
  freeFor: number;
  shrink: SmoothValue;
}

/** Hides plants that stand between the camera and the hero or right at the camera, calmly and with a memory. */
export class PlantDucking {
  private readonly states: State[];
  private readonly lastHero = new THREE.Vector3();
  private readonly lastCamera = new THREE.Vector3();
  private readonly heroAhead = new THREE.Vector3();
  private readonly cameraAhead = new THREE.Vector3();
  private hasCut = true;

  /** The shrink of plant `i` is written to `shrink[i + 1]`. */
  constructor(
    private readonly plants: TallPlant[],
    private readonly shrink: number[]
  ) {
    this.states = plants.map(() => ({ isDucked: false, freeFor: 0, shrink: new SmoothValue() }));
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
        state.isDucked = isInTheWay(DUCKS, DUCKS_AHEAD);
        state.freeFor = 0;
        state.shrink.jumpTo(state.isDucked ? 1 : 0);
      } else if (state.isDucked) {
        state.freeFor = isInTheWay(RETURNS, RETURNS) ? 0 : state.freeFor + dt;
        state.isDucked = state.freeFor < PATIENCE;
      } else if (isInTheWay(DUCKS, DUCKS_AHEAD)) {
        state.isDucked = true;
        state.freeFor = 0;
      }
      const shrink = state.shrink.chase(state.isDucked ? 1 : 0, state.isDucked ? DUCK_TIME : RETURN_TIME, dt);
      this.shrink[i + 1] = shrink > 0.995 ? 1 : Math.max(shrink, 0);
    });
  }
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
