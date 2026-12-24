import { DEFAULT_LOOK, World } from 'brick-engine';
import { SCENE } from './scene';

export function Game() {
  return (
    <World
      scene={SCENE}
      look={DEFAULT_LOOK}
      pet="dog"
      nameBadges
      onEvent={(event, hero) => {
        if (event.type === 'fell') hero.place(SCENE.spawn.position, SCENE.spawn.heading);
      }}
    />
  );
}
