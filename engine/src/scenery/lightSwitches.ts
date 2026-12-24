import * as THREE from 'three';

/** Number of a switch; a light without one always shines. */
export const NO_SWITCH = 0;

const LIT = 255;

const layOut = (count: number) => {
  const texture = new THREE.DataTexture(new Uint8Array(Math.max(count, 1)).fill(LIT), Math.max(count, 1), 1, THREE.RedFormat);
  texture.needsUpdate = true;
  return texture;
};

/** A thing goes out without rebuilding the geometry it is joined with: its vertices know only the number of the switch. */
export const switchesUniform = { value: layOut(0) };

/** For the vertex shader. The attribute `lightSwitch` is missing where nothing is ever switched, and reads as zero. */
export const LIGHT_SWITCH_GLSL = /* glsl */ `
  attribute float lightSwitch;
  uniform sampler2D uSwitches;

  float switchedLight() {
    return lightSwitch < 0.5 ? 1.0 : texelFetch( uSwitches, ivec2( int( lightSwitch - 0.5 ), 0 ), 0 ).r;
  }
`;

/** Switches number 1 to `count`, all of them on. Must come before the scene is drawn. */
export function installSwitches(count: number) {
  switchesUniform.value.dispose();
  switchesUniform.value = layOut(count);
}

/** Everything not listed shines. */
export function turnOff(numbers: ReadonlySet<number>) {
  const states = switchesUniform.value.image.data as Uint8Array;
  states.forEach((_, i) => (states[i] = numbers.has(i + 1) ? 0 : LIT));
  switchesUniform.value.needsUpdate = true;
}
