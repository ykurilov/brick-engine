import type { SceneDescription } from '../scene/sceneDescription';

export const STUD_HEIGHT = 0.12;
export const STUD_RADIUS = 0.29;

/** Studs further than this melt into the plate: tiny far circles would only shimmer. */
export const STUD_MELT = [48, 82] as const;
/** From here on studs are completely flat and need no geometry. */
export const STUD_GONE_DISTANCE = STUD_MELT[1];

/** How far above the physical surface everybody stands: on the tops of the studs when the scene has them. */
export function soleRise({ studs }: Pick<SceneDescription, 'studs'>): number {
  return studs ? STUD_HEIGHT : 0;
}
