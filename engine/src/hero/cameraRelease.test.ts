import { CameraControlsImpl } from '@react-three/drei';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { letCameraGo } from './cameraRelease';

const DT = 1 / 60;
// The controls keep the size of the canvas in it, there is no browser here
globalThis.DOMRect ??= class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} } as unknown as typeof DOMRect;

function behindHero() {
  CameraControlsImpl.install({ THREE });
  const camera = new THREE.PerspectiveCamera();
  const controls = new CameraControlsImpl(camera);
  void controls.setLookAt(0, 4, -9, 0, 1, 0, false);
  controls.update(DT);
  return { camera, controls, home: camera.position.clone() };
}

describe('the camera let go by a pause', () => {
  it('comes to where the game leads it bit by bit', () => {
    const { camera, controls } = behindHero();
    letCameraGo(controls);
    const goal = new THREE.Vector3(20, 15, 20);
    for (let frame = 0; frame < 300; frame += 1) {
      controls.update(DT);
      camera.position.lerp(goal, 0.05);
    }
    expect(camera.position.distanceTo(goal)).toBeLessThan(0.01);
  });

  it('returns to the hero, turned as the player left it', () => {
    const { camera, controls, home } = behindHero();
    const takeBack = letCameraGo(controls);
    camera.position.set(20, 15, 20);
    takeBack();
    controls.update(DT);
    expect(camera.position.distanceTo(home)).toBeLessThan(0.01);
    expect(controls.enabled).toBe(true);
  });
});
