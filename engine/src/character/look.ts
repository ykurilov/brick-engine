import type { AccessoryId, HairStyleId } from './blockrigProps';
import type { OutfitId } from './blockrigOutfits';
import type { FaceId } from './faceLibrary';

export type { AccessoryId, FaceId, HairStyleId, OutfitId };

export type BodyStyleId = 'r15-classic' | 'r15-slender' | 'r15-buff' | 'r15-child' | 'r6';
export type PetId = 'none' | 'cat' | 'dog' | 'panda' | 'fox' | 'bee' | 'penguin';
export type CharacterPose = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'dance' | 'wave';

/** How a character looks. Colours are '#rrggbb'. */
export interface CharacterLook {
  bodyStyle: BodyStyleId;
  skinColor: string;
  torsoColor: string;
  legsColor: string;
  hairColor: string;
  face: FaceId;
  hair: HairStyleId;
  outfit: OutfitId;
  accessory: AccessoryId;
}

export const DEFAULT_LOOK: CharacterLook = {
  bodyStyle: 'r15-classic',
  skinColor: '#f6d1b0',
  torsoColor: '#334155',
  legsColor: '#1e3a5f',
  hairColor: '#5a3a22',
  face: 'smirk',
  hair: 'messy',
  outfit: 'jacket',
  accessory: 'none',
};

/** The compiler keeps these lists complete. */
const every = <T extends string>(ids: Record<T, true>) => Object.keys(ids) as T[];

export const LOOK_CHOICES = {
  bodyStyle: every<BodyStyleId>({ 'r15-classic': true, 'r15-slender': true, 'r15-buff': true, 'r15-child': true, r6: true }),
  face: every<FaceId>({ smile: true, grin: true, smirk: true, shocked: true, angry: true, deadpan: true, tears: true, dizzy: true }),
  hair: every<HairStyleId>({ none: true, messy: true, swept: true, spiky: true, pigtails: true, bun: true, slick: true, afro: true }),
  outfit: every<OutfitId>({ noob: true, hoodie: true, jacket: true, sport: true, hero: true, street: true, formal: true }),
  accessory: every<AccessoryId>({
    propeller: true, crown: true, cap: true, headphones: true, visor: true, glasses: true, fox: true, cape: true, chef: true, none: true,
  }),
};
export const PETS = every<PetId>({ none: true, cat: true, dog: true, panda: true, fox: true, bee: true, penguin: true });
export const POSES = every<CharacterPose>({ idle: true, walk: true, run: true, jump: true, fall: true, dance: true, wave: true });
