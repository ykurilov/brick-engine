import type { CharacterLook, CharacterPose } from '../character/look';
import type { BlockBuilder, Vec3 } from '../scenery/blockBuilder';
import type { TimeOfDay } from '../scenery/daylight';
import type { PlantsInTheWay } from '../scenery/givingWay';

/*
 * Units are metres; +Y is up. A heading is an angle around Y in radians: 0 looks towards +Z, Math.PI towards -Z.
 * Colours are '#rrggbb'. Every `id` is unique in the scene.
 */

/** A place where the hero appears: the centre of its body, 0.7 to 8 metres above a surface. */
export interface Placement {
  position: Vec3;
  heading: number;
}

/** A block to walk on. `position` is its centre, so the surface is at `position.y + size.y / 2`. */
export interface Platform {
  id: string;
  position: Vec3;
  size: Vec3;
  /** Of the grass or of the plastic. */
  color: string;
  /** 'grass' is living ground with earth on the sides, 'plastic' is a smooth clean block. 'plastic' by default. */
  surface?: PlatformSurface;
}

export const PLATFORM_SURFACES = ['grass', 'plastic'] as const;
export type PlatformSurface = (typeof PLATFORM_SURFACES)[number];

/** Swings around `position`: offset = amplitude * sin(speed * seconds + phase). The hero rides along. */
export interface MovingPlatform extends Platform {
  axis: 'x' | 'y' | 'z';
  amplitude: number;
  speed: number;
  phase?: number;
}

/** Shakes and drops soon after the hero steps on it, then comes back. */
export interface VanishingPlatform extends Platform {
  /** Seconds from the first step to the drop, 0.95 by default. */
  holdsFor?: number;
  /** Seconds from the drop to the return, 2.6 by default. */
  returnsAfter?: number;
}

/** A beam turning around its middle. It pushes the hero. `position` is the middle of the beam, 0.55 above the platform. */
export interface Spinner {
  id: string;
  position: Vec3;
  length: number;
  /** Radians per second. */
  speed: number;
  color: string;
}

/** A round spring lying on a platform: `position.y` is the height of the surface. */
export interface Spring {
  id: string;
  position: Vec3;
}

/** A saw going to and fro along X in a slot of the platform. `position` is its middle, 0.6 above the platform. */
export interface Saw {
  id: string;
  position: Vec3;
  amplitude: number;
  speed: number;
  phase?: number;
}

/** A block of lava lying on a platform; `position` is its centre. */
export interface Lava {
  id: string;
  position: Vec3;
  size: Vec3;
}

/** Plants on a platform. `position.y` is the height of the surface, the lists are offsets from `position`. */
export interface Garden {
  position: Vec3;
  /** x, z, scale (1 is about 4.9 metres tall). */
  trees?: [number, number, number][];
  bushes?: [number, number][];
  flowers?: [number, number][];
}

/** A motionless thing drawn from blocks. Everything inside is measured from `position`. */
export interface Prop {
  /** Puts out its light in <World unlit>; things with the same id go out together. */
  id?: string;
  position: Vec3;
  draw(blocks: BlockBuilder): void;
  /** What the hero bumps into: centres and full sizes. Without them the hero walks through. */
  solids?: { position: Vec3; size: Vec3; /** For thin things: the camera does not avoid them. */ cameraPasses?: boolean }[];
}

/**
 * A smooth rise of a motionless platform, oval on the plan. `position` is the middle of its foot on the surface,
 * `size` is width, height and depth. Hills may overlap: together they make rolling ground.
 */
export interface Hill {
  position: Vec3;
  size: Vec3;
}

/**
 * An even way up along X or Z. It lies on the lower platform and ends at the edge of the higher one:
 * `from` and `to` are the middles of its lower and upper edges, on the surfaces.
 */
export interface Slope {
  from: Vec3;
  to: Vec3;
  width: number;
  /** As the platform under `from` by default. */
  color?: string;
  surface?: PlatformSurface;
}

/** A character with its name overhead. `position` is the surface under its feet. */
export interface SceneCharacter extends Placement {
  id: string;
  name: string;
  pose: CharacterPose;
  look: CharacterLook;
  /**
   * With it the character walks around by itself, without it stands. `radius` is how far from `position` it goes,
   * 2 to 12. It keeps to the surface it stands on, goes around everything, stops now and then and takes its `pose`.
   */
  stroll?: { radius: number };
}

/** An invisible round area. The engine tells when the soles of the hero come in and go out. */
export interface Zone {
  id: string;
  /** On the surface the hero stands on: the soles are compared with it. */
  position: Vec3;
  radius: number;
  /** How far above and below `position` it reaches. */
  halfHeight: number;
}

export interface SceneDescription {
  /** Where the hero appears first. */
  spawn: Placement;
  platforms: Platform[];
  /** Everything on hills and slopes the engine raises itself: write the height of the platform as if it were flat. */
  hills?: Hill[];
  slopes?: Slope[];
  movingPlatforms?: MovingPlatform[];
  vanishingPlatforms?: VanishingPlatform[];
  spinners?: Spinner[];
  springs?: Spring[];
  saws?: Saw[];
  lava?: Lava[];
  gardens?: Garden[];
  props?: Prop[];
  /** Classic studs on every platform, grass ones too. Without it the ground is smooth. */
  studs?: boolean;
  /** Only with `studs`: areas without them, for flat things that the game puts there. Solids and dangers clear their own. */
  smoothAreas?: { x: number; z: number; width: number; depth: number }[];
  characters?: SceneCharacter[];
  zones?: Zone[];
  /** What the scenery around is tied to; what is left out the engine chooses itself. */
  scenery?: {
    /** Points on the surfaces of motionless platforms that stand on columns of rock, in the order of the way. */
    rockColumns?: Vec3[];
    /** A point on the surface of the platform with the castle behind it; false for no castle. */
    castle?: Vec3 | false;
  };
  /** Below this height the hero counts as fallen, -9 by default. */
  fallHeight?: number;
  /** Sky, sea, light and shadows; at 'night' lamps, windows and shapes with a `glow` shine. 'day' by default. */
  timeOfDay?: TimeOfDay;
  /** How the hero moves; what is left out stays usual. The limits are in hero/movement.ts. */
  movement?: {
    /** Metres from the ground to the soles at the top of a jump, 2 by default. Gravity does not change it. */
    jumpHeight?: number;
    /** Metres per second, 6.8 and 9.8 by default. */
    walkSpeed?: number;
    runSpeed?: number;
    /** 1 by default, 0.3 is almost the Moon: a jump gets longer and calmer, not higher. */
    gravity?: number;
  };
  camera?: {
    /** Metres from the camera to the head of the hero, 9.3 by default. A standing phone gets 1.28 times more. */
    distance?: number;
    /** Trees and bushes between the camera and the hero: 'fade' by default, 'shrink' takes them into the ground instead. */
    plantsInTheWay?: PlantsInTheWay;
  };
}

export const DEFAULT_FALL_HEIGHT = -9;
