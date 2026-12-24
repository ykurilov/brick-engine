import type * as THREE from 'three';

/** Part of three's program object that its typings leave out. */
interface CompiledProgram {
  usedTimes: number;
  isReady(): boolean;
}

const kept = new WeakSet<object>();

/**
 * Three throws a shader away together with the last model that used it, and the next hero in the
 * same clothes would freeze the game while it is built again. Holding one extra use keeps it.
 * The set stays small: heroes differ in textures and shapes, not in shaders.
 */
export function keepShaders(gl: THREE.WebGLRenderer) {
  for (const program of (gl.info.programs ?? []) as unknown as CompiledProgram[]) {
    if (kept.has(program)) continue;
    kept.add(program);
    program.usedTimes += 1;
  }
}

/** Whether the video driver has finished building: drawing earlier would block the frame. */
export function shadersReady(gl: THREE.WebGLRenderer): boolean {
  return ((gl.info.programs ?? []) as unknown as CompiledProgram[]).every((p) => p.isReady());
}
