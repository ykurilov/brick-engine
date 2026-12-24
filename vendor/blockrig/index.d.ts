import type * as THREE from 'three';

export { createRig, TEMPLATE, TEMPLATE_SIZE } from './src/index.js';
export type { Rig } from './src/index.js';
export const LOOK: { toneMapping: THREE.ToneMapping; exposure: number; shadowMap: THREE.ShadowMapType; env: number; fill: number; avatar: number; sun: number };
export function avatarAmbient(obj: THREE.Object3D, amount?: number): void;
export function rng(seed: number): () => number;
