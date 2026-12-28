export * from '@dimforge/rapier3d';
/** Loads the physics once, however often it is called. Outside of a browser give it the bytes of `rapier.wasm`. */
export function init(bytes?: BufferSource): Promise<void>;
