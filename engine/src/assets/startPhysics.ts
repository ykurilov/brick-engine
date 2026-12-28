import { init } from '@dimforge/rapier3d-compat';

/** The physics is needed by every scene, so it comes and compiles while the scene is still being built. */
export function startPhysics() {
  // The physics component asks again and shows the failure; the development server gives it a copy of its own
  if (import.meta.env.PROD) init().catch(() => {});
}
