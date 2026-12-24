import * as THREE from 'three';
import type { Vec3 } from '../scenery/blockBuilder';
import { SOLES_BELOW_CENTRE } from './footing';
import { heroTrack } from './heroTrack';

/** The character that the player leads. Read it every frame, never keep a copy. */
export interface Hero {
  /** Centre of the body, 0.78 above the soles. Read only. */
  readonly position: THREE.Vector3;
  /** Height of the soles. */
  readonly soles: number;
  readonly onGround: boolean;
  /** Where it looks: 0 is +Z, Math.PI is -Z. */
  readonly heading: number;
  /** Metres per second over whatever it stands on. */
  readonly speed: number;
  /** The drawn hero, null until it is built. Its place is a moment behind `position`. */
  readonly object: THREE.Object3D | null;
  /** Puts the hero somewhere at once, standing still, with the camera right behind. `position` is the centre of its body. */
  place(position: Vec3, heading: number): void;
  /** Throws the hero up with this speed in metres per second; the run goes on. */
  toss(upwardSpeed: number): void;
}

/** What the body can do on command. */
export interface HeroMover {
  place(position: Vec3, heading: number): void;
  toss(upwardSpeed: number): void;
}

export class ControlledHero implements Hero {
  readonly position: THREE.Vector3;
  object: THREE.Object3D | null = null;
  private mover: HeroMover | null = null;
  private waiting: ((mover: HeroMover) => void)[] = [];

  constructor(position: Vec3) {
    this.position = new THREE.Vector3(...position);
  }

  get soles() {
    return this.position.y - SOLES_BELOW_CENTRE;
  }
  get onGround() {
    return heroTrack.onGround;
  }
  get heading() {
    return heroTrack.yaw;
  }
  get speed() {
    return heroTrack.speed;
  }

  place(position: Vec3, heading: number) {
    this.command((mover) => mover.place(position, heading));
  }

  toss(upwardSpeed: number) {
    this.command((mover) => mover.toss(upwardSpeed));
  }

  /** The body is there: orders given before are carried out now. */
  obey(mover: HeroMover) {
    this.mover = mover;
    this.waiting.splice(0).forEach((order) => order(mover));
  }

  /** Between two frames: every part of the picture must see the hero in one place within a frame. */
  private command(order: (mover: HeroMover) => void) {
    queueMicrotask(() => {
      if (this.mover) order(this.mover);
      else this.waiting.push(order);
    });
  }
}
