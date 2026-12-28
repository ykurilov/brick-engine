/// <reference path="./engineEnvironment.d.ts" />
export { World, type WorldProps } from './World';
export { useHero, type WorldEvent } from './worldContext';
export type { Hero } from './hero/hero';
export type {
  Garden,
  Hill,
  Lava,
  MovingPlatform,
  Placement,
  Platform,
  Prop,
  Saw,
  SceneCharacter,
  SceneDescription,
  Slope,
  Spinner,
  Spring,
  VanishingPlatform,
  Zone,
} from './scene/sceneDescription';
export { checkScene } from './scene/checkScene';
export { jumpReach } from './hero/movement';
export { onGround } from './scene/land';
export { obstaclesOf, type Obstacle } from './scene/sceneModel';

export { DEFAULT_LOOK, LOOK_CHOICES, PETS, POSES } from './character/look';
export type {
  AccessoryId,
  BodyStyleId,
  CharacterLook,
  CharacterPose,
  FaceId,
  HairStyleId,
  OutfitId,
  PetId,
} from './character/look';
export { printOnSportJackets } from './character/blockrigOutfits';
export { Character } from './character/Character';
export { downloadPets, Pet, PetModel } from './character/Pet';

export { decor } from './decor';
export { BlockBuilder, type Vec3 } from './scenery/blockBuilder';
export type { BlockMaterial } from './scenery/craftMaterial';
export { getGoldMaterial, getToyMaterial } from './scenery/worldMaterials';
export { getFlagGeometry, getFlagMaterial } from './scenery/flagCloth';
export { worldTime } from './scenery/atmosphere';
export { throwBricks, type BrickThrow } from './effects/throwBricks';
export { SmoothValue } from './hero/smoothDamp';

export { useInputMode, type InputMode } from './screen/inputMode';
export { DrawnInAdvance } from './screen/Rehearsal';
export { drawEverything } from './screen/firstDraw';
export { drawWithWholeGarden } from './scenery/plantMaterial';
export { keepShaders, shadersReady } from './screen/shaderKeeper';
