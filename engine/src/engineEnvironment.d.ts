/// <reference types="vite/client" />

interface Window {
  /** What the hero does right now, for automatic checks. */
  __BRICK_ENGINE__?: {
    /** The picture is shown and the player leads the hero. */
    isLed: boolean;
    /** The picture is shown, perhaps with a start screen over it. */
    isShown: boolean;
    /** Seconds the physics has gone on for: the moving platforms are drawn by this clock, and it stands still in a pause. */
    time: number;
    /** Where the camera looks, counted as the heading of the hero: W leads there. */
    cameraHeading: number;
    x: number;
    z: number;
    y: number;
    vy: number;
    onGround: boolean;
    sleeping: boolean;
    coyote: number;
    cooldown: number;
    jumpCount: number;
    /** Props whose `solids` let the hero inside of what is drawn, a line for each. */
    hollowProps: () => string[];
    /** Places from which the camera sees the whole scene and every part of it. */
    views: (aspect: number) => import('./screen/sceneViews').SceneView[];
    /** Holds the camera there; null gives it back to the hero. */
    lookFrom: (view: Pick<import('./screen/sceneViews').SceneView, 'from' | 'at'> | null) => void;
  };
}
