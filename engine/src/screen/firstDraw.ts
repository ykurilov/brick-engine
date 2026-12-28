import type * as THREE from 'three';

/**
 * Draws the whole scene once, with everything that is still hidden or out of view. A video card finishes the paint
 * and the shape of a thing only when it is really drawn, and does it for up to 0.2 s: better now than on the course.
 */
export function drawEverything(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const hidden: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (!object.visible) hidden.push(object);
    if (object.frustumCulled) culled.push(object);
  });
  for (const object of hidden) object.visible = true;
  for (const object of culled) object.frustumCulled = false;
  gl.render(scene, camera);
  for (const object of hidden) object.visible = false;
  for (const object of culled) object.frustumCulled = true;
}

/** Tells whether the video card has finished all it was asked for so far. Asking does not stop the page. */
export function whenDrawn(gl: THREE.WebGLRenderer): () => boolean {
  const context = gl.getContext() as WebGL2RenderingContext;
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  return () => !fence || context.isContextLost() || context.getSyncParameter(fence, context.SYNC_STATUS) === context.SIGNALED;
}
