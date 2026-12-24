import type { CharacterPose } from '../look';
import { standingStill, type MotionState } from './characterMotion';

/** What the body of a character does while it acts a pose on the spot. */
export const ACTING: Record<CharacterPose, MotionState> = {
  idle: standingStill(),
  walk: { ...standingStill(), speed: 2.2 },
  run: { ...standingStill(), speed: 6.8 },
  jump: { ...standingStill(), grounded: false, verticalSpeed: 5 },
  fall: { ...standingStill(), grounded: false, verticalSpeed: -7 },
  dance: { ...standingStill(), emote: 'dance' },
  wave: { ...standingStill(), emote: 'wave' },
};
