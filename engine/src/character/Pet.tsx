import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { preloadModel, useModel } from '../assets/loadedModel';
import { SOLES_BELOW_CENTRE } from '../hero/footing';
import { createHeroTrack, heroTrack, type HeroTrack } from '../hero/heroTrack';
import { easing } from '../hero/smoothDamp';
import { soleRise } from '../scenery/studs';
import { useWorld } from '../worldContext';
import type { PetId } from './look';
import { PetFollower } from './pet/petFollower';

const MODELS: Record<Exclude<PetId, 'none'>, string> = {
  cat: new URL('../../assets/pets/cat.glb', import.meta.url).href,
  dog: new URL('../../assets/pets/dog.glb', import.meta.url).href,
  fox: new URL('../../assets/pets/fox.glb', import.meta.url).href,
  panda: new URL('../../assets/pets/panda.glb', import.meta.url).href,
  bee: new URL('../../assets/pets/bee.glb', import.meta.url).href,
  penguin: new URL('../../assets/pets/penguin.glb', import.meta.url).href,
};

/** Starts the download of the model before the pet is drawn. */
export function preloadPet(petId: PetId) {
  if (petId !== 'none') preloadModel(MODELS[petId]);
}

/** Puts the models of all pets into the cache of the browser, for games where the pet can be changed. */
export function downloadPets() {
  for (const url of Object.values(MODELS)) fetch(url, { priority: 'low' }).catch(() => {});
}

interface PetProps {
  petId: PetId;
  isCelebrating?: boolean;
  /**
   * Middle of a still character to pose beside, looking into the camera, 0.78 above a flat floor.
   * Without it the pet runs after the hero.
   */
  posesAt?: THREE.Vector3 | null;
}

interface LoadedPetProps extends Required<Omit<PetProps, 'petId'>> {
  modelPath: string;
  flies: boolean;
  soleRise: number;
}

const PET_SCALE = 0.38;
const LONGEST_STEP = 0.1;
/** Speeds at which the clips of the model look right. */
const WALK_SPEED = 1.6;
const RUN_SPEED = 4.5;

/** A character that only poses, on a flat floor. */
function posingAt(centre: THREE.Vector3, soleRise: number): HeroTrack {
  const soles = centre.y - SOLES_BELOW_CENTRE;
  return {
    ...createHeroTrack(),
    position: centre.clone(),
    soles,
    placements: -2,
    groundBelow: () => soles - soleRise,
  };
}

function chooseClip(current: string, speed: number, airborne: boolean, dancing: boolean) {
  if (dancing) return 'dance';
  if (airborne) return 'run';
  if (speed > (current === 'run' ? 2.4 : 3)) return 'run';
  if (speed > (current === 'idle' ? 0.6 : 0.35)) return 'walk';
  return 'idle';
}

function LoadedPet({ modelPath, flies, soleRise, isCelebrating, posesAt }: LoadedPetProps) {
  const { scene, animations } = useModel(modelPath);
  const pet = useMemo(() => {
    const cloned = clone(scene);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return cloned;
  }, [scene]);
  const wings = useMemo(
    () => (flies ? [pet.getObjectByName('wing-left'), pet.getObjectByName('wing-right')] : []),
    [pet, flies]
  );

  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const [follower] = useState(() => new PetFollower(soleRise));
  const poserRef = useRef<HeroTrack>(null);
  const clipRef = useRef('');
  const squashRef = useRef(0);
  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    clipRef.current = '';
    return () => {
      Object.values(actions).forEach((action) => action?.stop());
    };
  }, [actions]);

  useFrame(({ camera, clock }, rawDelta) => {
    const group = groupRef.current;
    const body = bodyRef.current;
    const isPosing = posesAt !== null;
    if (!posesAt) poserRef.current = null;
    else poserRef.current ??= posingAt(posesAt, soleRise);
    const hero = poserRef.current ?? heroTrack;
    if (!group || !body || hero.placements === 0) return;
    const delta = Math.min(rawDelta, LONGEST_STEP);

    follower.update(delta, hero, {
      flies,
      showcase: isPosing,
      lookAt: isPosing ? camera.position : null,
    });
    group.visible = true;
    group.position.set(follower.x, follower.y, follower.z);
    group.rotation.y = follower.yaw;

    const hopping = follower.airborne && !flies;
    const nose = hopping
      ? THREE.MathUtils.clamp(-follower.verticalSpeed * 0.045, -0.35, 0.35)
      : flies
        ? Math.min(follower.speed * 0.035, 0.25)
        : 0;
    body.rotation.x += (nose - body.rotation.x) * easing(delta, 0.07);
    squashRef.current = Math.max(squashRef.current, Math.min(follower.landedWith * 0.03, 0.25));
    follower.landedWith = 0;
    squashRef.current *= 1 - easing(delta, 0.09);
    body.scale.set(1 + squashRef.current * 0.5, 1 - squashRef.current, 1 + squashRef.current * 0.5);
    wings.forEach((wing, i) => {
      if (wing) wing.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(clock.elapsedTime * 42) * 0.55);
    });

    const clip = flies && !isCelebrating && !isPosing
      ? 'idle'
      : chooseClip(clipRef.current, follower.speed, hopping, isCelebrating || isPosing);
    if (clip !== clipRef.current && actions[clip]) {
      actions[clipRef.current]?.fadeOut(0.15);
      actions[clip]?.reset().fadeIn(0.15).play();
      clipRef.current = clip;
    }
    const pace = clip === 'run' ? follower.speed / RUN_SPEED : clip === 'walk' ? follower.speed / WALK_SPEED : 1;
    actions[clip]?.setEffectiveTimeScale(hopping ? 0.5 : THREE.MathUtils.clamp(pace, 0.7, 1.8));
  });

  return (
    <group ref={groupRef} scale={PET_SCALE} visible={false}>
      <group ref={bodyRef}>
        <primitive object={pet} />
      </group>
    </group>
  );
}

/** The bare model: it neither moves nor follows anybody. Suspends while it loads. */
export function PetModel({ petId }: { petId: Exclude<PetId, 'none'> }) {
  const { scene } = useModel(MODELS[petId]);
  const model = useMemo(() => clone(scene), [scene]);
  return <primitive object={model} />;
}

export function Pet({ petId, isCelebrating = false, posesAt = null }: PetProps) {
  const { scene } = useWorld();
  if (petId === 'none') return null;
  const modelPath = MODELS[petId];

  return (
    <Suspense fallback={null}>
      <LoadedPet
        key={modelPath}
        modelPath={modelPath}
        flies={petId === 'bee'}
        soleRise={soleRise(scene)}
        isCelebrating={isCelebrating}
        posesAt={posesAt}
      />
    </Suspense>
  );
}
