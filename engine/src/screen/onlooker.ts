import type { SceneView } from './sceneViews';

/** An automatic check takes the camera away from the hero to look at a part of the scene. Players never do. */
export const onlooker: { view: Pick<SceneView, 'from' | 'at'> | null } = { view: null };
