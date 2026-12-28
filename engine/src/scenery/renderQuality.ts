/** Phones and tablets: small dense screens and a weak video chip. */
const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Lowest and highest number of drawn pixels per screen point. */
export const PIXEL_DENSITY: [number, number] = [1, isTouchDevice ? 1.5 : 2];

export const SHADOW_MAP_SIZE = isTouchDevice ? 1536 : 2048;
/** Pixels along a side of the cube the plastic mirrors. */
export const REFLECTIONS_SIZE = 128;
