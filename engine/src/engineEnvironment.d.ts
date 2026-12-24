/// <reference types="vite/client" />

interface Window {
  /** What the hero does right now, for automatic checks. */
  __BRICK_ENGINE__?: {
    /** The picture is shown and the player leads the hero. */
    isLed: boolean;
    x: number;
    z: number;
    y: number;
    vy: number;
    onGround: boolean;
    sleeping: boolean;
    coyote: number;
    cooldown: number;
    jumpCount: number;
    /** Places from which the camera sees the whole scene and every part of it. */
    views: (aspect: number) => import('./screen/sceneViews').SceneView[];
    /** Holds the camera there; null gives it back to the hero. */
    lookFrom: (view: Pick<import('./screen/sceneViews').SceneView, 'from' | 'at'> | null) => void;
  };
}
