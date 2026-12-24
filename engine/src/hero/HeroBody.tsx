import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useKeyboardControls } from '@react-three/drei';
import { useAfterPhysicsStep, useBeforePhysicsStep, useRapier } from '@react-three/rapier';
import { Ecctrl, type EcctrlHandle } from 'ecctrl';
import { EcctrlCameraControls, type EcctrlCameraControlsHandle } from 'ecctrl/camera';
import { useButtonStore, useJoystickStore } from 'ecctrl/input';
import * as THREE from 'three';
import { Character } from '../character/Character';
import type { CharacterLook } from '../character/look';
import { standingStill, type Emote } from '../character/motion/characterMotion';
import { heroEvents, type HeroMove } from '../effects/heroEvents';
import { DEFAULT_FALL_HEIGHT, type Placement } from '../scene/sceneDescription';
import { getLand } from '../scene/land';
import { findHollowProps } from '../scene/hollowProps';
import { getSceneModel } from '../scene/sceneModel';
import { onlooker } from '../screen/onlooker';
import { planViews } from '../screen/sceneViews';
import { soleRise } from '../scenery/studs';
import { useWorld } from '../worldContext';
import { letCameraGo } from './cameraRelease';
import { CLOSEST_ZOOM, DEFAULT_CAMERA_DISTANCE, FollowCamera, furthestZoom } from './followCamera';
import { Footing, SOLES_BELOW_CENTRE } from './footing';
import type { HeroMover } from './hero';
import { heroTrack } from './heroTrack';
import { HillWalk } from './hillWalk';
import { FALLING_HEAVIER, USUAL_RUN, WORLD_GRAVITY, movementOf, tossSpeed } from './movement';
import { easing } from './smoothDamp';
import { useRidePlatforms } from './useRidePlatforms';

interface HeroBodyProps {
  startAt: Placement;
  look: CharacterLook;
  emote: Emote;
  /** The physics stands still and somebody else may hold the camera. */
  paused: boolean;
  /** The hero stops where it is and does not obey the player. */
  frozen: boolean;
  /** The player leads the hero. */
  isLed: boolean;
  isShown: boolean;
}

// Capsule bottom-to-center (0.35 + 0.30) + floatHeight (0.25) + rayHitForgiveness (0.14) = 1.04;
// detaching to standPoint.y + 1.12 guarantees isOnGround=false immediately so the spring never damps or boosts jumps!
const JUMP_CLEARANCE_ABOVE_GROUND = 1.12;
const COYOTE_TIME = 0.1;
/** Hanging still in the air for longer than the top of a jump takes: the hero is wedged in a gap between two blocks. */
const WEDGED_AFTER_SECONDS = 0.12;
const WEDGED_BELOW_SPEED = 0.3;
const JUMP_BUFFER_TIME = 0.12;
const JUMP_COOLDOWN = 0.28;
// patches/ecctrl.patch makes Ecctrl push once per physics step instead of once per drawn frame.
// These values are tuned for 60 steps/s to feel like the original did on a 120-144 Hz screen.
const PUSH_PER_PHYSICS_STEP = {
  springK: 190,
  dampingC: 24,
  accDeltaTime: 0.42,
  decDeltaTime: 0.42,
  autoBalanceSpringK: 1,
  autoBalanceDampingC: 0.06,
  autoBalanceSpringOnY: 0.049,
  autoBalanceDampingOnY: 0.0065,
};
// Rapier compares userData by reference and snaps the body back to its drawn place whenever it changes
const PLAYER_USER_DATA = { isPlayer: true };
const BOUNCE_LIFT = 0.28;
/** A hard landing squeezes the spring that holds the hero, and for this many steps it could throw the hero up again. */
const STEPS_TO_SETTLE = 15;
const LANDS_FROM_SPEED = 3;
const HIGHEST_REBOUND = 0.05;
const APPEARING_SECONDS = 0.32;
const STEPS_TO_TURN_AROUND = 3;
const GROUND_SEARCH_DEPTH = 6;
const METRES_BETWEEN_DUST_PUFFS = 1.7;
const DUST_FROM_SPEED = 5;
/** Faster than the landing from a jump: the hero is falling into the sea. */
const PLUNGE_OVER_LANDING = 1.125;
const FASTEST_PLUNGE_START = 19;
const SECONDS_BETWEEN_PLUNGE_STREAKS = 0.05;
const UP = new THREE.Vector3(0, 1, 0);
const forwardScratch = new THREE.Vector3();

/** How quickly the run of a frozen hero dies down. */
const STOP_SECONDS = 0.12;

export function HeroBody({ startAt, look, emote, paused, frozen, isLed, isShown }: HeroBodyProps) {
  const { scene, hero, emit } = useWorld();
  const [movement] = useState(() => movementOf(scene));
  const [paceOfEffects] = useState(() => ({
    metresBetweenPuffs: METRES_BETWEEN_DUST_PUFFS * Math.max(1, movement.runSpeed / USUAL_RUN),
    plungeFrom: Math.min(movement.landingSpeed * PLUNGE_OVER_LANDING, FASTEST_PLUNGE_START),
    // A light hero hangs at the top of a jump for longer
    wedgedBelow: WEDGED_BELOW_SPEED * Math.min(1, movement.gravity),
  }));
  const ecctrlRef = useRef<EcctrlHandle>(null);
  const cameraControlsRef = useRef<EcctrlCameraControlsHandle>(null);
  const motionRef = useRef({ ...standingStill(), travelled: { ahead: 0, right: 0, turn: 0 } });
  const lastDrawnRef = useRef(new THREE.Vector3());
  const visualRef = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const { rapier, world } = useRapier();
  const followCameraRef = useRef<FollowCamera>(null);
  const [footing] = useState(() => new Footing(soleRise(scene)));
  const drawnPos = useRef(new THREE.Vector3());
  const lastYawRef = useRef(0);
  const metresRunRef = useRef(0);
  const plungeStreakInRef = useRef(0);
  const appearedForRef = useRef(APPEARING_SECONDS);
  const stepsToTurnRef = useRef(0);
  const stepsToSettleRef = useRef(0);
  const placedBeforeStepRef = useRef(false);
  const [, getKeys] = useKeyboardControls();

  const wasOnGroundRef = useRef(true);
  const hasFallenRef = useRef(false);
  const startedRef = useRef(false);

  // Deterministic jump state machine
  const spaceKeyDownRef = useRef(false);
  const prevJumpPressedRef = useRef(false);
  const coyoteTimerRef = useRef(0);
  const jumpBufferRef = useRef(0);
  const jumpCooldownRef = useRef(0);
  const hangingForRef = useRef(0);
  const jumpCountRef = useRef(0);
  const physicsTimeRef = useRef(0);
  const takeCameraBackRef = useRef<(() => void) | null>(null);

  // Direct Space listener so jumping works reliably even after clicking HUD buttons or on non-EN layouts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement && document.activeElement.tagName === 'BUTTON') {
          document.activeElement.blur();
        }
        spaceKeyDownRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        spaceKeyDownRef.current = false;
      }
    };
    const onBlur = () => {
      spaceKeyDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Later moves go through hero.place
  const [start] = useState(() => ({ ...startAt, position: getLand(scene).aboveGround(startAt.position) }));

  useRidePlatforms(ecctrlRef);

  const [hillWalk] = useState(() => new HillWalk(getLand(scene), (x, y, z) => heroTrack.groundBelow(x, y, z)));

  const softenLanding = () => {
    const body = ecctrlRef.current?.body;
    if (!body) return;
    const { x, y, z } = body.linvel();
    if (y < -LANDS_FROM_SPEED) stepsToSettleRef.current = STEPS_TO_SETTLE;
    else if (stepsToSettleRef.current > 0) {
      stepsToSettleRef.current -= 1;
      const carriedUp = Math.max(0, ecctrlRef.current?.standCollider?.linvel().y ?? 0);
      const fastest = carriedUp + Math.max(0, hillWalk.climb) + Math.sqrt(2 * WORLD_GRAVITY * movement.gravity * HIGHEST_REBOUND);
      if (y > fastest) body.setLinvel({ x, y: fastest, z }, true);
    }
  };

  // Comes after the one of Ecctrl
  useBeforePhysicsStep(({ timestep }) => {
    physicsTimeRef.current += timestep;
    const handle = ecctrlRef.current;
    hillWalk.climb = 0;
    if (getLand(scene).isFlat || !handle?.body || !handle.isOnGround || jumpCooldownRef.current > 0) return;
    hillWalk.lead(handle.body, handle.standPoint.y, WORLD_GRAVITY * movement.gravity, timestep);
  });

  useAfterPhysicsStep(() => {
    placedBeforeStepRef.current = false;
    if (stepsToTurnRef.current > 0 && --stepsToTurnRef.current === 0) {
      ecctrlRef.current?.setLockForward(false);
    }
    if (scene.movement) softenLanding();
  });

  useEffect(() => {
    const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    heroTrack.movement = movement;
    heroTrack.groundBelow = (x, y, z) => {
      Object.assign(ray.origin, { x, y, z });
      const body = ecctrlRef.current?.body;
      const hit = world.castRay(
        ray,
        GROUND_SEARCH_DEPTH,
        true,
        rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        body
      );
      return hit && hit.timeOfImpact > 0 ? y - hit.timeOfImpact : null;
    };
    return () => {
      heroTrack.groundBelow = () => null;
    };
  }, [rapier, world, movement]);

  const getFollowCamera = () => {
    if (!followCameraRef.current && cameraControlsRef.current) {
      followCameraRef.current = new FollowCamera(
        cameraControlsRef.current,
        camera,
        { rapier, world },
        getSceneModel(scene).tallPlants,
        { distance: scene.camera?.distance, movement }
      );
    }
    return followCameraRef.current;
  };

  const tellEffects = (move: HeroMove, strength = 1) => {
    const { x, y, z } = drawnPos.current;
    heroEvents.emit({ move, x, y: y - SOLES_BELOW_CENTRE + footing.shift, z, strength });
  };

  /** The hero has just appeared somewhere: turn it where it should look with the camera right behind. */
  const appear = (handle: EcctrlHandle, point: THREE.Vector3, heading: number) => {
    handle.body.setRotation(new THREE.Quaternion().setFromAxisAngle(UP, heading), true);
    // Ecctrl turns an idle hero back to its last direction; the lock makes that the camera's direction
    handle.setLockForward(true);
    stepsToTurnRef.current = STEPS_TO_TURN_AROUND;
    placedBeforeStepRef.current = true;
    stepsToSettleRef.current = 0;
    drawnPos.current.copy(point);
    footing.reset(point.y);
    lastYawRef.current = heading;
    appearedForRef.current = 0;
    getFollowCamera()?.placeBehind(point, heading);
    Object.assign(heroTrack, { yaw: heading, soles: point.y - SOLES_BELOW_CENTRE, speed: 0, verticalSpeed: 0 });
    heroTrack.position.copy(point);
    heroTrack.placements += 1;
    tellEffects('appear');
    emit({ type: 'appeared' });
  };

  const obeyWith = (handle: EcctrlHandle): HeroMover => ({
    place(position, heading) {
      const [x, y, z] = getLand(scene).aboveGround(position);
      handle.body.setTranslation({ x, y, z }, true);
      handle.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      handle.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      hasFallenRef.current = false;
      appear(handle, new THREE.Vector3(x, y, z), heading);
    },
    toss(upwardSpeed) {
      const pos = handle.body.translation();
      const vel = handle.body.linvel();
      // Lift slightly above floating-spring zone so Ecctrl spring never damps or boosts the bounce
      handle.body.setTranslation({ x: pos.x, y: pos.y + BOUNCE_LIFT, z: pos.z }, true);
      footing.liftedBy(BOUNCE_LIFT);
      stepsToSettleRef.current = 0;
      tellEffects('bounce');
      handle.body.setGravityScale(1, true);
      handle.body.setLinvel({ x: vel.x, y: tossSpeed(upwardSpeed, movement), z: vel.z }, true);
      jumpCooldownRef.current = 0.25;
      coyoteTimerRef.current = 0;
      emit({ type: 'tossed' });
    },
  });

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);

    const handle = ecctrlRef.current;
    if (!handle) return;

    // Feed movement inputs into Ecctrl v2, keeping Ecctrl's own multi-frame jump disabled
    let jumpPressed = false;
    if (!isLed) {
      jumpBufferRef.current = 0;
      handle.setMovement({
        forward: false,
        backward: false,
        leftward: false,
        rightward: false,
        jump: false,
        run: false,
        joystick: { x: 0, y: 0 },
      });
    } else {
      const keys = getKeys() as {
        forward?: boolean;
        backward?: boolean;
        leftward?: boolean;
        rightward?: boolean;
        jump?: boolean;
        run?: boolean;
      };
      const joysticks = useJoystickStore.getState().joysticks;
      const joy = joysticks.default ?? Object.values(joysticks)[0] ?? { x: 0, y: 0 };
      const buttons = useButtonStore.getState().buttons;
      jumpPressed = Boolean(spaceKeyDownRef.current || keys.jump || buttons.jump);

      handle.setMovement({
        forward: Boolean(keys.forward),
        backward: Boolean(keys.backward),
        leftward: Boolean(keys.leftward),
        rightward: Boolean(keys.rightward),
        jump: false, // Handled deterministically below so height is 100% consistent
        run: Boolean(keys.run),
        joystick: { x: joy.x, y: joy.y },
      });
    }

    if (frozen && !paused && handle.body) {
      // It may be frozen in mid-jump or at the very edge: the hero must not fly off the platform
      const { x, y, z } = handle.body.linvel();
      const kept = 1 - easing(delta, STOP_SECONDS);
      handle.body.setLinvel({ x: x * kept, y, z: z * kept }, true);
    }

    // Update jump timers
    if (jumpCooldownRef.current > 0) jumpCooldownRef.current -= delta;
    if (jumpBufferRef.current > 0) jumpBufferRef.current -= delta;

    const hangs = !handle.isOnGround && Math.abs(handle.verticalSpeed) < paceOfEffects.wedgedBelow;
    hangingForRef.current = hangs ? hangingForRef.current + delta : 0;
    const wedged = hangingForRef.current > WEDGED_AFTER_SECONDS;
    const onGround = handle.isOnGround || wedged;
    if (onGround && jumpCooldownRef.current <= 0) {
      coyoteTimerRef.current = COYOTE_TIME;
    } else if (coyoteTimerRef.current > 0) {
      coyoteTimerRef.current -= delta;
    }

    // Trigger jump buffer on rising edge OR held Space right after landing
    const risingEdge = jumpPressed && !prevJumpPressedRef.current;
    if (isLed && (risingEdge || (jumpPressed && onGround && jumpCooldownRef.current <= 0))) {
      jumpBufferRef.current = JUMP_BUFFER_TIME;
    }
    prevJumpPressedRef.current = jumpPressed;

    // Execute clean single-impulse jump detached above Ecctrl's floating spring zone
    if (jumpBufferRef.current > 0 && coyoteTimerRef.current > 0 && jumpCooldownRef.current <= 0 && handle.body) {
      const body = handle.body;
      const curPos = body.translation();
      const curVel = body.linvel();
      const groundY = onGround && !wedged ? handle.standPoint.y : curPos.y - 0.9;
      const launchY = Math.max(curPos.y + 0.22, groundY + JUMP_CLEARANCE_ABOVE_GROUND);
      footing.liftedBy(launchY - curPos.y);
      stepsToSettleRef.current = 0;
      tellEffects('jump');
      body.wakeUp();
      body.setTranslation({ x: curPos.x, y: launchY, z: curPos.z }, true);
      body.setGravityScale(1, true);
      body.setLinvel({ x: curVel.x, y: movement.takeOffSpeed, z: curVel.z }, true);
      jumpBufferRef.current = 0;
      coyoteTimerRef.current = 0;
      jumpCooldownRef.current = JUMP_COOLDOWN;
      jumpCountRef.current += 1;
      emit({ type: 'jumped' });
    }

    const body = handle.body;
    const bodyPos = body ? body.translation() : handle.currPos;
    const bodyVel = body ? body.linvel() : handle.currLinVel;
    hero.position.set(bodyPos.x, bodyPos.y, bodyPos.z);

    const ahead = camera.getWorldDirection(forwardScratch);
    window.__BRICK_ENGINE__ = {
      isLed,
      isShown,
      time: Number(physicsTimeRef.current.toFixed(3)),
      cameraHeading: Number(Math.atan2(ahead.x, ahead.z).toFixed(3)),
      x: Number(bodyPos.x.toFixed(3)),
      z: Number(bodyPos.z.toFixed(3)),
      y: Number(bodyPos.y.toFixed(3)),
      vy: Number(bodyVel.y.toFixed(3)),
      onGround,
      sleeping: body ? body.isSleeping() : false,
      coyote: Number(coyoteTimerRef.current.toFixed(2)),
      cooldown: Number(jumpCooldownRef.current.toFixed(2)),
      jumpCount: jumpCountRef.current,
      hollowProps: () => findHollowProps(scene),
      views: (aspect) => planViews(scene, aspect),
      lookFrom: (view) => {
        onlooker.view = view;
      },
    };

    const pos = hero.position;

    // Not in the frame of the start: a game that begins with a pause still sees its hero from behind
    if (startedRef.current && cameraControlsRef.current && paused !== Boolean(takeCameraBackRef.current)) {
      if (paused) takeCameraBackRef.current = letCameraGo(cameraControlsRef.current);
      else {
        takeCameraBackRef.current?.();
        takeCameraBackRef.current = null;
      }
    }

    if (!startedRef.current && cameraControlsRef.current && body) {
      startedRef.current = true;
      hero.object = visualRef.current?.parent ?? null;
      appear(handle, pos, start.heading);
      hero.obey(obeyWith(handle));
    }

    const isBelow = pos.y < (scene.fallHeight ?? DEFAULT_FALL_HEIGHT);
    if (isBelow !== hasFallenRef.current) {
      hasFallenRef.current = isBelow;
      if (isBelow) emit({ type: 'fell' });
    }

    // What is drawn lags behind the physics by a part of a step: the picture follows the drawn hero
    const drawn = visualRef.current?.parent;
    if (!visualRef.current || !drawn || !body) return;
    if (placedBeforeStepRef.current) {
      drawn.position.copy(pos);
      drawn.quaternion.copy(body.rotation());
    }
    drawnPos.current.copy(drawn.position);
    const standsAt = handle.standPoint.y;
    const underFeet = () => hillWalk.heightUnder(drawnPos.current.toArray(), standsAt) ?? standsAt;
    const shift = footing.update(
      delta,
      drawnPos.current.y,
      onGround && !wedged && !placedBeforeStepRef.current ? underFeet() : null
    );

    appearedForRef.current = Math.min(appearedForRef.current + delta, APPEARING_SECONDS);
    const size = THREE.MathUtils.lerp(0.35, 1, 1 - (1 - appearedForRef.current / APPEARING_SECONDS) ** 3);
    visualRef.current.scale.setScalar(size);
    visualRef.current.position.y = shift - SOLES_BELOW_CENTRE * (1 - size);

    if (!paused) getFollowCamera()?.follow(delta, drawnPos.current, onGround, body);

    if (onGround && !wasOnGroundRef.current && handle.verticalSpeed < -2.5) {
      const strength = THREE.MathUtils.clamp(-handle.verticalSpeed / 12, 0.3, 1);
      emit({ type: 'landed', strength });
      tellEffects('land', strength);
    }
    wasOnGroundRef.current = onGround;

    const speed = paused ? 0 : handle.relativeVelOnPlane.length();
    metresRunRef.current += onGround && speed > DUST_FROM_SPEED ? speed * delta : 0;
    if (metresRunRef.current > paceOfEffects.metresBetweenPuffs) {
      metresRunRef.current = 0;
      tellEffects('step', THREE.MathUtils.clamp(speed / 10, 0, 1));
    }

    plungeStreakInRef.current -= delta;
    if (!paused && handle.verticalSpeed < -paceOfEffects.plungeFrom && plungeStreakInRef.current <= 0) {
      plungeStreakInRef.current = SECONDS_BETWEEN_PLUNGE_STREAKS;
      tellEffects('plunge');
    }

    const faces = forwardScratch.set(0, 0, 1).applyQuaternion(drawn.quaternion);
    const yaw = Math.atan2(faces.x, faces.z);
    const turned = Math.atan2(Math.sin(yaw - lastYawRef.current), Math.cos(yaw - lastYawRef.current));
    lastYawRef.current = yaw;

    heroTrack.position.copy(drawnPos.current);
    heroTrack.soles = drawnPos.current.y - SOLES_BELOW_CENTRE + shift;
    heroTrack.yaw = yaw;
    heroTrack.speed = speed;
    heroTrack.verticalSpeed = handle.verticalSpeed;
    heroTrack.onGround = onGround;
    const carriedBy = onGround && !wedged ? handle.standCollider : null;
    const carried = carriedBy && !carriedBy.isFixed() ? carriedBy.linvel() : null;
    heroTrack.carriedX = carried?.x ?? 0;
    heroTrack.carriedZ = carried?.z ?? 0;

    const motion = motionRef.current;
    motion.speed = speed;
    motion.verticalSpeed = handle.verticalSpeed;
    motion.grounded = onGround;
    motion.takeOffSpeed = movement.takeOffSpeed;
    // Seen over the ground it stands on; a hero just put somewhere else has not walked there
    const walked = lastDrawnRef.current.subVectors(drawnPos.current, lastDrawnRef.current);
    if (placedBeforeStepRef.current) walked.setScalar(0);
    walked.x -= heroTrack.carriedX * delta;
    walked.z -= heroTrack.carriedZ * delta;
    motion.travelled.ahead = walked.x * faces.x + walked.z * faces.z;
    motion.travelled.right = walked.z * faces.x - walked.x * faces.z;
    motion.travelled.turn = turned;
    lastDrawnRef.current.copy(drawnPos.current);
    if (delta > 0) motion.turnRate += (turned / delta - motion.turnRate) * easing(delta, 0.05);
    motion.emote = emote;
  });

  return (
    <>
      <Ecctrl
        ref={ecctrlRef}
        name="player"
        position={start.position}
        canSleep={false}
        enable={!paused}
        capsuleHalfHeight={0.35}
        capsuleRadius={0.3}
        floatHeight={0.25}
        rayHitForgiveness={0.14}
        {...PUSH_PER_PHYSICS_STEP}
        moveImpulsePointOffset={0}
        maxWalkVel={movement.walkSpeed}
        maxRunVel={movement.runSpeed}
        jumpVel={0}
        jumpDuration={0.001}
        fallingGravityScale={FALLING_HEAVIER}
        airDragFactor={0.45}
        followPlatform
        groundDetection="shapeCast"
        applyCounterMass={false}
        applyCounterMoveImp={false}
        applyCounterJumpImp={false}
        userData={PLAYER_USER_DATA}
      >
        {/* Offset aligns BlockRig feet (y=0) cleanly to floating capsule bottom */}
        <group ref={visualRef}>
          <Character look={look} motionRef={motionRef} position={[0, -0.78, 0]} />
        </group>
      </Ecctrl>

      <EcctrlCameraControls
        ref={cameraControlsRef}
        makeDefault
        smoothTime={0.14}
        minDistance={CLOSEST_ZOOM}
        maxDistance={furthestZoom(scene.camera?.distance ?? DEFAULT_CAMERA_DISTANCE)}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI * 0.48}
        dollySpeed={0.7}
      />
    </>
  );
}
