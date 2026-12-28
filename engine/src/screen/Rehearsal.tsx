import { useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneDescription } from '../scene/sceneDescription';
import { useWorld } from '../worldContext';
import { drawEverything, whenDrawn } from './firstDraw';
import { beginShaders } from './firstShaders';
import { shadersReady } from './shaderKeeper';
import { compileShadowShaders } from './shadowShaders';

/** Any positive number tells React Three Fiber to leave the drawing to us. */
const INSTEAD_OF_DRAWING = 1;

/** Things the game shows only later, kept in the scene for its first drawing. */
export function DrawnInAdvance({ children }: { children: ReactNode }) {
  return useWorld().isRehearsing ? <group visible={false}>{children}</group> : null;
}

/** Stands before the world: React builds things in their order. */
export function RehearsalBeginning({ scene }: { scene: SceneDescription }) {
  const { gl, camera } = useThree();
  // Only a head start: the game opens without it, a little later
  try {
    beginShaders(gl, camera, scene);
  } catch (problem) {
    gl.setRenderTarget(null);
    console.warn(problem);
  }
  return null;
}

/** Starts building the shaders of everything that has come into the scene since the last call. False when nothing has. */
function compileNewcomers(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, known: WeakSet<THREE.Object3D>) {
  const newcomers: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (known.has(object) || !('material' in object)) return;
    known.add(object);
    newcomers.push(object);
  });
  if (newcomers.length === 0) return false;
  // Belongs to nobody and shows three only the newcomers, without those they stand among
  const crowd = new THREE.Group();
  crowd.traverse = (visit) => newcomers.forEach(visit);
  gl.compile(crowd, camera, scene);
  compileShadowShaders(gl, scene, newcomers, camera);
  return true;
}

/**
 * Draws the whole world once before it is shown, so nothing stutters when it is seen for the first time.
 * Until then nothing is drawn at all: a frame nobody sees would stop the page for every shader not built yet.
 */
export function Rehearsal({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const known = useRef(new WeakSet<THREE.Object3D>());
  const drawn = useRef<() => boolean>(null);
  const done = useRef(false);

  useFrame(({ scene, camera }) => {
    // The paint of every model depends on the light of the sky
    if (done.current) return gl.render(scene, camera);
    if (!scene.environment) return;
    if (compileNewcomers(gl, scene, camera, known.current) || !shadersReady(gl)) return;
    if (!drawn.current) {
      drawEverything(gl, scene, camera);
      drawn.current = whenDrawn(gl);
    }
    if (!drawn.current()) return;
    done.current = true;
    onDone();
  }, INSTEAD_OF_DRAWING);
  return null;
}
