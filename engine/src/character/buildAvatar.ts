import { avatarAmbient, createRig, LOOK } from 'blockrig';
import * as THREE from 'three';
import type { CharacterLook } from './look';
import {
  AT,
  createBaseballCap,
  createCape,
  createChefHat,
  createCrown,
  createFoxEars,
  createFoxTail,
  createGlasses,
  createHair,
  createHeadphones,
  createPropellerCap,
  createVisor,
  type AccessoryId,
  type HairStyleId,
  type HairTop,
} from './blockrigProps';
import { buildOutfitTextures } from './blockrigOutfits';
import { bakeProp } from './body/bakeProp';
import { fuseBody } from './body/fuseBody';
import { getFaceCanvas } from './faceLibrary';
import { clamp, easing } from './motion/bodyPose';
import { CharacterMotion, type MotionState } from './motion/characterMotion';
import { createRigPoser } from './motion/rigPoser';

/** A dressed character that can be put into a scene and brought to life. */
export interface Avatar {
  /** Feet at the origin, facing +Z, in studs, the units of BlockRig. */
  object: THREE.Object3D;
  setFace(face: CharacterLook['face']): void;
  animate(dt: number, state: MotionState): void;
  dispose(): void;
}

const OUTLINE_WIDTH = 0.028;
/** How much a cape moves off the back per radian of the turn of the chest. */
const CAPE_ASIDE = 0.6;

const SHAPES = {
  'r15-slender': 'slender',
  'r15-buff': 'buff',
  'r15-child': 'child',
} as const;

const HAIR_UNDER: Partial<Record<AccessoryId, HairTop>> = {
  propeller: 'none',
  cap: 'none',
  chef: 'none',
  crown: 'flat',
  fox: 'parted',
};

const EARS_ABOVE_HAIR: Record<HairStyleId, number> = {
  none: 0,
  pigtails: 0.05,
  bun: 0.05,
  slick: 0.2,
  messy: 0.05,
  swept: 0.05,
  spiky: 0.05,
  afro: 0.5,
};

function bodyColors({ outfit, skinColor, torsoColor, legsColor }: CharacterLook) {
  const painted = outfit === 'noob';
  return {
    HeadColor3: skinColor,
    TorsoColor3: painted ? torsoColor : skinColor,
    LeftArmColor3: skinColor,
    RightArmColor3: skinColor,
    LeftLegColor3: painted ? legsColor : skinColor,
    RightLegColor3: painted ? legsColor : skinColor,
  };
}

/** `worldScale` turns studs into world units, so that steps match the speed over the ground. */
export function buildAvatar(look: CharacterLook, worldScale: number): Avatar {
  const { bodyStyle, accessory, hair } = look;
  const isR6 = bodyStyle === 'r6';
  const rig = createRig({
    rigType: isR6 ? 'R6' : 'R15',
    shape: isR6 ? undefined : (SHAPES[bodyStyle as keyof typeof SHAPES] ?? 'classic'),
    bodyColors: bodyColors(look),
    clothing: buildOutfitTextures(look.outfit, look.torsoColor, look.legsColor),
    shadows: true,
  });
  const body = fuseBody(rig, OUTLINE_WIDTH);

  const wear = (prop: THREE.Object3D, attachment: string, shift: number[] = [0, 0, 0], castShadow = false) => {
    const baked = rig.attachTo(bakeProp(prop), attachment, AT(shift.map((v) => -v)));
    baked.traverse((o) => {
      // Hair and hats throw no shadow: it would lie over the face as a grey mask
      if (o instanceof THREE.Mesh) o.castShadow = castShadow && (o.material as THREE.Material).side !== THREE.BackSide;
    });
  };

  const hairObject = createHair(hair, look.hairColor, HAIR_UNDER[accessory] ?? 'full');
  if (hairObject) wear(hairObject, 'HairAttachment');

  switch (accessory) {
    case 'propeller':
      wear(createPropellerCap(), 'HatAttachment');
      break;
    case 'crown':
      wear(createCrown(), 'HatAttachment', [0, hairObject && hair !== 'afro' ? 0.12 : 0, 0]);
      break;
    case 'cap':
      wear(createBaseballCap(look.torsoColor), 'HatAttachment');
      break;
    case 'headphones':
      wear(createHeadphones(look.torsoColor, '#22d3ee'), 'HairAttachment');
      break;
    case 'visor':
      wear(createVisor('#22d3ee'), 'FaceFrontAttachment', [0, 0.06, 0]);
      break;
    case 'glasses':
      wear(createGlasses('#111827'), 'FaceFrontAttachment', [0, 0.06, 0]);
      break;
    case 'fox':
      wear(createFoxEars('#f97316', EARS_ABOVE_HAIR[hair]), 'HatAttachment');
      wear(createFoxTail('#f97316'), 'WaistBackAttachment', undefined, true);
      break;
    case 'cape':
      wear(createCape('#ef4444'), 'NeckAttachment', undefined, true);
      break;
    case 'chef':
      wear(createChefHat(), 'HatAttachment');
      break;
  }

  avatarAmbient(rig.object);

  const poser = createRigPoser(rig);
  const startTime = Math.random() * 40;
  const motion = new CharacterMotion(
    { legLength: poser.legLength * worldScale, hasElbows: poser.hasElbows },
    startTime
  );
  const propeller = rig.object.getObjectByName('propeller-spinner');
  const cape = rig.object.getObjectByName('cape-cloth');
  const tail = rig.object.getObjectByName('fox-tail');
  let time = startTime;
  let capeLift = 0.12;

  const swingProps = (dt: number, state: MotionState) => {
    time += dt;
    const falling = state.grounded ? 0 : state.verticalSpeed;
    if (propeller) propeller.rotation.y += dt * (7 + state.speed * 1.5 + Math.abs(falling) * 2);
    if (cape) {
      const target = clamp(0.1 + state.speed * 0.085 - falling * 0.07, 0.07, 1.7);
      capeLift += (target - capeLift) * easing(dt, 0.13);
      // The hem of the shirt stays on the hips: under a turning chest its corner would come out through the cape
      const aside = Math.abs(motion.pose.twist) * CAPE_ASIDE;
      cape.rotation.x = -capeLift - aside + Math.sin(time * (3 + state.speed)) * (0.02 + capeLift * 0.07);
      cape.rotation.z = Math.sin(time * 2.3) * 0.02;
    }
    if (tail) {
      tail.rotation.y = Math.sin(time * (2.4 + state.speed * 0.9)) * 0.28;
      tail.rotation.x = clamp(falling * 0.03, -0.35, 0.35) - state.speed * 0.02;
    }
  };

  const head = rig.parts.Head.material as THREE.MeshStandardMaterial;

  return {
    object: rig.object,
    setFace(face) {
      const canvas = getFaceCanvas(face);
      if (!canvas) return;
      const previous = head.map;
      // The face is painted over the material's colour, which the previous call has turned white
      head.color.set(look.skinColor);
      rig.setFace(canvas);
      if (previous !== head.map) previous?.dispose();
      head.emissive.setScalar(LOOK.avatar);
      head.emissiveMap = head.map;
    },
    animate(dt, state) {
      poser.apply(motion.update(dt, state));
      rig.object.rotation.set(motion.surge, 0, motion.bank);
      swingProps(dt, state);
    },
    dispose() {
      body.dispose();
      head.map?.dispose();
      rig.dispose({ welds: true });
    },
  };
}
