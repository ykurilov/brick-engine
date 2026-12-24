import type { CameraControlsImpl } from '@react-three/drei';

/**
 * CameraControls puts the camera back into its place at every frame, even when it is switched off. Until the
 * returned function is called it leaves the camera alone.
 */
export function letCameraGo(controls: CameraControlsImpl): () => void {
  const wasEnabled = controls.enabled;
  controls.enabled = false;
  controls.update = () => false;
  return () => {
    // The method of the class shows again from under it
    delete (controls as Partial<CameraControlsImpl>).update;
    controls.enabled = wasEnabled;
  };
}
