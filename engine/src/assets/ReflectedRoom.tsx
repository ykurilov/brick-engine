import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface ReflectedRoomProps {
  /** Side of the picture in pixels. */
  resolution: number;
  /** What the materials of the world reflect; it is never seen itself. */
  children: ReactNode;
}

/**
 * Photographs its children all around once and gives the picture to the scene as its environment.
 * `Environment` of drei does the same, but brings the readers of every panorama format along.
 */
export function ReflectedRoom({ resolution, children }: ReflectedRoomProps) {
  const gl = useThree((s) => s.gl);
  const world = useThree((s) => s.scene);
  const camera = useRef<THREE.CubeCamera>(null);
  const [room] = useState(() => new THREE.Scene());
  const photo = useMemo(
    () => new THREE.WebGLCubeRenderTarget(resolution, { type: THREE.HalfFloatType }),
    [resolution]
  );
  useEffect(() => () => photo.dispose(), [photo]);

  useLayoutEffect(() => {
    const { autoClear } = gl;
    gl.autoClear = true;
    camera.current!.update(gl, room);
    gl.autoClear = autoClear;
    const before = world.environment;
    world.environment = photo.texture;
    return () => {
      world.environment = before;
    };
  }, [children, room, photo, world, gl]);

  return createPortal(
    <>
      {children}
      <cubeCamera ref={camera} args={[0.1, 1000, photo]} />
    </>,
    room
  );
}
