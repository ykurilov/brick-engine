import { World } from 'brick-engine';
import { SCENE } from './scene';

export function Game() {
  return (
    <World
      scene={SCENE}
      onEvent={(event, hero) => {
        if (event.type === 'fell') hero.place(SCENE.spawn.position, SCENE.spawn.heading);
      }}
    />
  );
}
