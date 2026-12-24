import type { CameraControlsImpl } from '@react-three/drei';
import type { RapierCollider as Collider, RapierContext, RapierRigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { onlooker } from '../screen/onlooker';
import { PlantDucking, plantShrink, type TallPlant } from '../scenery/plantDucking';
import { ClearView, type Obstacles } from './clearView';
import { USUAL_LANDING, USUAL_RUN, movementOf, type Movement } from './movement';
import { SmoothValue } from './smoothDamp';

export const LOOK_ABOVE_HERO = 0.55;
const BEHIND = 8.5;
const ABOVE = 3.85;
/** To the point the camera looks at. */
export const DEFAULT_CAMERA_DISTANCE = Math.hypot(BEHIND, ABOVE);
export const CAMERA_DISTANCE_LIMITS = [5, 14] as const;
const START_POLAR = Math.atan2(BEHIND, ABOVE);
// A standing phone sees a narrow strip of the world, so the camera steps back
const NARROW_SCREEN_DISTANCE = 1.28;
/** The player may come closer and step back. */
export const CLOSEST_ZOOM = 3.2;
export const furthestZoom = (distance: number) => Math.max(15, distance * NARROW_SCREEN_DISTANCE);

const LAG_ON_PLANE = 0.1;
const LAG_ON_GROUND = 0.2;
const LAG_BELOW_JUMP = 0.4;
const LAG_ABOVE_FALL = 0.12;
const FALLING_FROM_SPEED = 3;
/** The camera waits out a jump lower than the first and goes along with one higher than the second from the start. */
const JUMPS_TO_FOLLOW = [2.4, 4.5] as const;

const CAMERA_RADIUS = 0.22;
const ROOM_AROUND_CAMERA = 0.6;

const NO_ROTATION = { x: 0, y: 0, z: 0, w: 1 };

/** Where the camera stands behind a hero that has just appeared. `focus` is the point it looks at. */
export function cameraBehind(focus: THREE.Vector3, heading: number, aspect: number, startDistance = DEFAULT_CAMERA_DISTANCE): THREE.Vector3 {
  const narrow = 1 - THREE.MathUtils.smoothstep(aspect, 0.6, 1.2);
  const distance = startDistance * THREE.MathUtils.lerp(1, NARROW_SCREEN_DISTANCE, narrow);
  const side = Math.sin(START_POLAR) * distance;
  return new THREE.Vector3(
    focus.x - Math.sin(heading) * side,
    focus.y + Math.cos(START_POLAR) * distance,
    focus.z - Math.cos(heading) * side
  );
}

/** How far behind the hero and above the middle of its body the camera starts. */
export const cameraOffset = (distance: number) => ({
  behind: Math.sin(START_POLAR) * distance,
  above: Math.cos(START_POLAR) * distance + LOOK_ABOVE_HERO,
});

export interface CameraSettings {
  distance?: number;
  movement: Movement;
}

/** Bodies marked with this never get in the way of the camera: thin posts, and plants that melt before it. */
export interface CameraPass {
  cameraPasses?: boolean;
}

/** Keeps the camera behind the hero. Turning and zooming stay with CameraControls. */
export class FollowCamera {
  private readonly focusX = new SmoothValue();
  private readonly focusY = new SmoothValue();
  private readonly focusZ = new SmoothValue();
  private readonly focus = new THREE.Vector3();
  private readonly drawnTarget = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly view: ClearView;
  private readonly plants: PlantDucking;
  private heroBody: RapierRigidBody | null = null;
  private readonly distance: number;
  /** A close camera sees less around the hero, so the hero may get away from the middle less. */
  private readonly closeness: number;
  private readonly lagOnPlane: number;
  private readonly lagAboveFall: number;
  private readonly lagAboveRise: number;
  private readonly lagBelowJump: number;

  constructor(
    private readonly controls: CameraControlsImpl,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly physics: Pick<RapierContext, 'rapier' | 'world'>,
    tallPlants: TallPlant[],
    { distance: givenDistance, movement }: CameraSettings = { movement: movementOf({}) }
  ) {
    const distance = givenDistance ?? DEFAULT_CAMERA_DISTANCE;
    this.distance = distance;
    this.closeness = Math.min(1, distance / DEFAULT_CAMERA_DISTANCE);
    this.lagOnPlane = LAG_ON_PLANE * this.closeness * Math.min(1, USUAL_RUN / movement.runSpeed);
    this.lagAboveFall = LAG_ABOVE_FALL * this.closeness * Math.min(1, USUAL_LANDING / movement.landingSpeed);
    this.lagAboveRise = LAG_ABOVE_FALL * Math.sqrt(this.closeness);
    const followed = THREE.MathUtils.smoothstep(movement.jumpHeight / this.closeness, ...JUMPS_TO_FOLLOW);
    this.lagBelowJump = THREE.MathUtils.lerp(LAG_BELOW_JUMP, this.lagAboveRise, followed);
    this.plants = new PlantDucking(tallPlants, plantShrink.value);
    this.view = new ClearView(this.obstacles(), givenDistance !== undefined);
  }

  /** Stands right behind the hero at once. */
  placeBehind(hero: THREE.Vector3, heading: number) {
    this.focusX.jumpTo(hero.x);
    this.focusY.jumpTo(hero.y + LOOK_ABOVE_HERO);
    this.focusZ.jumpTo(hero.z);
    this.view.reset();
    this.plants.cut();
    const focus = this.readFocus();
    const camera = cameraBehind(focus, heading, this.camera.aspect, this.distance);
    void this.controls.setLookAt(camera.x, camera.y, camera.z, focus.x, focus.y, focus.z, false);
  }

  /** Call after CameraControls has updated the camera for this frame. */
  follow(dt: number, hero: THREE.Vector3, onGround: boolean, heroBody: RapierRigidBody) {
    this.focusX.chase(hero.x, this.lagOnPlane, dt);
    this.focusZ.chase(hero.z, this.lagOnPlane, dt);
    this.focusY.chase(hero.y + LOOK_ABOVE_HERO, this.verticalLag(hero, onGround), dt);
    const focus = this.readFocus();

    this.controls.getTarget(this.drawnTarget, false);
    this.controls.getPosition(this.toCamera, false).sub(this.drawnTarget);
    void this.controls.moveTo(focus.x, focus.y, focus.z, false);

    this.heroBody = heroBody;
    this.velocity.copy(heroBody.linvel());
    this.view.adjust(this.toCamera, focus, this.velocity, !onGround && this.velocity.y < -FALLING_FROM_SPEED, dt);
    this.camera.position.copy(focus).add(this.toCamera);
    this.camera.lookAt(focus);
    this.plants.update(dt, hero, this.camera.position);

    if (onlooker.view) {
      this.camera.position.set(...onlooker.view.from);
      this.camera.lookAt(...onlooker.view.at);
    }
  }

  private verticalLag(hero: THREE.Vector3, onGround: boolean) {
    const above = (hero.y + LOOK_ABOVE_HERO - this.focusY.value) / this.closeness;
    if (above < 0 && !onGround) return this.lagAboveFall;
    if (onGround) return LAG_ON_GROUND;
    // A plain jump barely moves the camera, a springboard takes it along
    return THREE.MathUtils.lerp(this.lagBelowJump, this.lagAboveRise, THREE.MathUtils.smoothstep(above, 0.8, 2.4));
  }

  private obstacles(): Obstacles {
    const { rapier, world } = this.physics;
    const ball = new rapier.Ball(CAMERA_RADIUS);
    const room = new rapier.Ball(ROOM_AROUND_CAMERA);
    const solidAndStill = rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.ONLY_FIXED;
    const inTheWay = (collider: Collider) => !(collider.parent()?.userData as CameraPass | undefined)?.cameraPasses;
    const hero = () => this.heroBody ?? undefined;
    return {
      freeShare: (from, toCamera) =>
        world.castShape(from, NO_ROTATION, toCamera, ball, 0, 1, true, solidAndStill, undefined, undefined, hero(), inTheWay)
          ?.time_of_impact ?? 1,
      hasRoomAt: (place) =>
        !world.intersectionWithShape(place, NO_ROTATION, room, solidAndStill, undefined, undefined, hero(), inTheWay),
    };
  }

  private readFocus() {
    return this.focus.set(this.focusX.value, this.focusY.value, this.focusZ.value);
  }
}
