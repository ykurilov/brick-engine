import { useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useWorld } from '../worldContext';
import { drawEverything } from './firstDraw';
import { shadersReady } from './shaderKeeper';

/** Things the game shows only later, kept in the scene for its first drawing. */
export function DrawnInAdvance({ children }: { children: ReactNode }) {
  return useWorld().isRehearsing ? <group visible={false}>{children}</group> : null;
}

/** Draws the whole world once before it is shown, so nothing stutters when it is seen for the first time. */
export function Rehearsal({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const step = useRef<'waiting' | 'building' | 'done'>('waiting');

  useFrame(({ scene, camera }) => {
    // The paint of every model depends on the light of the sky
    if (step.current === 'done' || !scene.environment) return;
    if (step.current === 'waiting') {
      gl.compile(scene, camera);
      step.current = 'building';
    }
    if (!shadersReady(gl)) return;
    drawEverything(gl, scene, camera);
    step.current = 'done';
    onDone();
  });
  return null;
}
