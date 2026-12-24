import * as THREE from 'three';

export const TIMES_OF_DAY = ['day', 'sunset', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

/** What the shaders of the world paint with, in display colours. The fields repeat `DAYLIGHT_GLSL`. */
interface Paint {
  /** From the horizon to the zenith. */
  sky: THREE.Vector3[];
  /** Where the sun or the moon stands in the sky; the light comes from `lightDirection`, a little higher. */
  glowDirection: THREE.Vector3;
  wideGlow: THREE.Vector3;
  tightGlow: THREE.Vector3;
  disc: THREE.Vector3;
  /** In radians; 0 for no disc. */
  discRadius: number;
  lightDirection: THREE.Vector3;
  deepSea: THREE.Vector3;
  brightSea: THREE.Vector3;
  shallows: THREE.Vector3;
  caustics: THREE.Vector3;
  glint: THREE.Vector3;
  foam: THREE.Vector3;
  puffShade: THREE.Vector3;
  puffLight: THREE.Vector3;
  puffRim: THREE.Vector3;
  fallDark: THREE.Vector3;
  fallBright: THREE.Vector3;
  fallStreak: THREE.Vector3;
  /** How bright lamps, windows and everything that glows are; 0 by day. */
  lampPower: number;
  /** How much a lamp adds to the colour of the ground right by it. */
  lampStrength: number;
  /** The more, the smaller and the sharper the spot of light under a lamp. */
  lampFalloff: number;
  /** 1 adds up the light of neighbours; the more, the closer the sum is to the brightest of them alone. */
  lampCrowding: number;
  /** From 0 to 1: how grey the ground takes the light, or a warm lamp would only make grass greener. */
  lampGrey: number;
}

const EVENING_LAMPS = { lampStrength: 2.4, lampFalloff: 2, lampCrowding: 1, lampGrey: 0.35 };
/** Warm spots with the night between them, however many lamps stand together. */
const NIGHT_LAMPS = { lampStrength: 1.9, lampFalloff: 5, lampCrowding: 4, lampGrey: 0.6 };

export const DAYLIGHT_GLSL = /* glsl */ `
  struct Daylight {
    vec3 sky[ 4 ];
    vec3 glowDirection;
    vec3 wideGlow;
    vec3 tightGlow;
    vec3 disc;
    float discRadius;
    vec3 lightDirection;
    vec3 deepSea;
    vec3 brightSea;
    vec3 shallows;
    vec3 caustics;
    vec3 glint;
    vec3 foam;
    vec3 puffShade;
    vec3 puffLight;
    vec3 puffRim;
    vec3 fallDark;
    vec3 fallBright;
    vec3 fallStreak;
    float lampPower;
    float lampStrength;
    float lampFalloff;
    float lampCrowding;
    float lampGrey;
  };
  uniform Daylight uDaylight;
`;

interface Glow {
  color: string;
  intensity: number;
}

export interface Daylight {
  paint: Paint;
  /** Lights of three.js and the few things painted without a shader of ours. */
  light: {
    /** Towards the sun or the moon. */
    direction: THREE.Vector3;
    sun: Glow;
    sky: { above: string; below: string; intensity: number };
    /** What the plastic mirrors: the colour all around, then the bright panels ahead, behind and below. */
    reflections: { around: string; panels: [Glow, Glow, Glow] };
    birds: string;
    /** Brightness of the stars, 0 for none. */
    stars: number;
  };
}

const paint = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const towards = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** By day from behind the left shoulder, so faces and block fronts are lit. */
const DAY_SUN = towards(-0.52, 0.76, 0.4);
const SUNSET_SUN = towards(-0.86, 0.5, 0.12);
const MOON = towards(-0.66, 0.74, 0.1);

export const DAYLIGHTS: Record<TimeOfDay, Daylight> = {
  day: {
    paint: {
      sky: [paint(0.76, 0.915, 0.975), paint(0.47, 0.79, 0.975), paint(0.17, 0.56, 0.94), paint(0.05, 0.34, 0.82)],
      glowDirection: towards(-0.78, 0.3, -0.56),
      wideGlow: paint(0.42, 0.29, 0.13),
      tightGlow: paint(0.5, 0.42, 0.26),
      disc: paint(1, 1, 1),
      discRadius: 0,
      lightDirection: DAY_SUN,
      deepSea: paint(0.03, 0.41, 0.72),
      brightSea: paint(0.08, 0.6, 0.83),
      shallows: paint(0.2, 0.82, 0.86),
      caustics: paint(0.26, 0.38, 0.36),
      glint: paint(1, 0.92, 0.72),
      foam: paint(0.97, 1, 1),
      puffShade: paint(0.63, 0.78, 0.94),
      puffLight: paint(1, 0.995, 0.98),
      puffRim: paint(1, 1, 1),
      fallDark: paint(0.2, 0.68, 0.93),
      fallBright: paint(0.5, 0.88, 0.99),
      fallStreak: paint(0.95, 0.995, 1),
      lampPower: 0,
      ...EVENING_LAMPS,
    },
    light: {
      direction: DAY_SUN,
      sun: { color: '#fff0d2', intensity: 3.5 },
      sky: { above: '#f3f6ff', below: '#c3bf95', intensity: 0.6 },
      reflections: {
        around: '#a4c3d8',
        panels: [
          { color: '#ffffff', intensity: 2.6 },
          { color: '#fff3dc', intensity: 1.6 },
          { color: '#7fc6d8', intensity: 0.8 },
        ],
      },
      birds: '#ffffff',
      stars: 0,
    },
  },
  sunset: {
    paint: {
      sky: [paint(1, 0.74, 0.5), paint(0.98, 0.57, 0.46), paint(0.66, 0.42, 0.62), paint(0.28, 0.28, 0.58)],
      glowDirection: towards(-0.8, 0.13, -0.6),
      wideGlow: paint(0.3, 0.2, 0.02),
      tightGlow: paint(0.45, 0.38, 0.2),
      disc: paint(1, 0.95, 0.76),
      discRadius: 0.05,
      lightDirection: SUNSET_SUN,
      deepSea: paint(0.15, 0.24, 0.47),
      brightSea: paint(0.34, 0.36, 0.57),
      shallows: paint(0.4, 0.58, 0.66),
      caustics: paint(0.32, 0.25, 0.2),
      glint: paint(1, 0.7, 0.4),
      foam: paint(1, 0.88, 0.82),
      puffShade: paint(0.66, 0.44, 0.62),
      puffLight: paint(1, 0.79, 0.62),
      puffRim: paint(1, 0.88, 0.74),
      fallDark: paint(0.33, 0.46, 0.7),
      fallBright: paint(0.68, 0.68, 0.84),
      fallStreak: paint(1, 0.9, 0.86),
      lampPower: 0.65,
      ...EVENING_LAMPS,
    },
    light: {
      direction: SUNSET_SUN,
      sun: { color: '#ffae6b', intensity: 3 },
      sky: { above: '#cbb6ea', below: '#b98a78', intensity: 0.8 },
      reflections: {
        around: '#b08fa8',
        panels: [
          { color: '#ffc58f', intensity: 2.4 },
          { color: '#ff9e6b', intensity: 1.5 },
          { color: '#8a6f9c', intensity: 0.8 },
        ],
      },
      birds: '#6b4f6a',
      stars: 0,
    },
  },
  night: {
    paint: {
      sky: [paint(0.2, 0.31, 0.55), paint(0.13, 0.22, 0.46), paint(0.07, 0.13, 0.33), paint(0.035, 0.06, 0.2)],
      glowDirection: towards(-0.62, 0.3, -0.72),
      wideGlow: paint(0.12, 0.16, 0.24),
      tightGlow: paint(0.2, 0.24, 0.3),
      disc: paint(0.96, 0.97, 0.9),
      discRadius: 0.042,
      lightDirection: MOON,
      deepSea: paint(0.025, 0.09, 0.24),
      brightSea: paint(0.05, 0.16, 0.34),
      shallows: paint(0.09, 0.3, 0.45),
      caustics: paint(0.1, 0.17, 0.22),
      glint: paint(0.75, 0.85, 1),
      foam: paint(0.52, 0.64, 0.82),
      puffShade: paint(0.12, 0.18, 0.37),
      puffLight: paint(0.38, 0.47, 0.7),
      puffRim: paint(0.45, 0.55, 0.78),
      fallDark: paint(0.1, 0.26, 0.48),
      fallBright: paint(0.24, 0.42, 0.65),
      fallStreak: paint(0.52, 0.66, 0.86),
      lampPower: 1,
      ...NIGHT_LAMPS,
    },
    light: {
      direction: MOON,
      sun: { color: '#c6d6ff', intensity: 1.5 },
      sky: { above: '#a9b8e8', below: '#5d6488', intensity: 0.95 },
      reflections: {
        around: '#33436b',
        panels: [
          { color: '#a9c4ff', intensity: 1.1 },
          { color: '#7f9be6', intensity: 0.6 },
          { color: '#1f3f66', intensity: 0.5 },
        ],
      },
      birds: '#3b4a75',
      stars: 1,
    },
  },
};

export const daylightOf = ({ timeOfDay = 'day' }: { timeOfDay?: TimeOfDay }) => DAYLIGHTS[timeOfDay];

/**
 * One plain object for all materials: three.js would clone a vector, but shares objects,
 * so materials that live longer than a scene follow the time of the next one.
 */
export const daylightUniform = { value: { ...DAYLIGHTS.day.paint } };

/** Must come before the scene is drawn. */
export function showTimeOfDay(timeOfDay?: TimeOfDay) {
  Object.assign(daylightUniform.value, daylightOf({ timeOfDay }).paint);
}
