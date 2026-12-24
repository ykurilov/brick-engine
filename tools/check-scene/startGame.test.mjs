import { describe, expect, it } from 'vitest';
import { startGame } from './startGame.mjs';

/** Страница с игрой: `screens` — кнопки экранов до игры, верная кнопка открывает следующий. */
function gameWith({ screens = [], hasEngineBefore = true, opensBy = (what, screen) => what === screen.right, isShown = true, readyAt = 0 }) {
  let time = 0;
  let current = 0;
  const pressed = [];
  const isPlaying = () => current >= screens.length && time >= readyAt;
  const press = (what) => {
    pressed.push(what);
    if (current < screens.length && opensBy(what, screens[current])) current += 1;
  };
  const buttons = () => (screens[current]?.names ?? []).map((name, i) => ({ name, x: i, y: current, area: 100 - i }));
  return {
    pressed,
    clock: { now: () => time, pause: async (ms) => void (time += ms) },
    page: {
      problems: async () => [],
      hero: async () => (hasEngineBefore || current >= screens.length ? { isLed: isPlaying(), isShown: isShown && time >= readyAt } : null),
      buttons: async () => buttons(),
      click: async (x) => press(buttons()[x]?.name ?? 'середина'),
      key: async (name) => press(name),
      middle: () => [-1, -1],
    },
  };
}
const run = ({ page, clock }, more) => startGame(page, { limitMs: 60000, ...clock, ...more });

describe('начало игры', () => {
  it('ничего не нажимает, если герой слушается сразу или чуть позже', async () => {
    for (const readyAt of [0, 9000]) {
      const game = gameWith({ readyAt });
      expect(await run(game)).toMatchObject({ pressed: [], seconds: expect.any(String) });
      expect(game.pressed).toEqual([]);
    }
  });

  it('проходит стартовый экран его кнопкой и до того показывает его', async () => {
    const game = gameWith({ screens: [{ names: ['Играть', 'Звук'], right: 'Играть' }] });
    let seen = null;
    const result = await run(game, { onMenu: async () => (seen = [...game.pressed]) });
    expect(result.problems).toBeUndefined();
    expect(game.pressed).toEqual(['Играть']);
    expect(seen).toEqual([]);
  });

  it('находит нужную кнопку среди других и проходит несколько экранов', async () => {
    const game = gameWith({ screens: [{ names: ['Правила', 'Играть'], right: 'Играть' }, { names: ['Играть'], right: 'Играть' }] });
    expect((await run(game)).problems).toBeUndefined();
  });

  it('видит кнопку, пока мира ещё нет', async () => {
    const game = gameWith({ screens: [{ names: ['Играть'], right: 'Играть' }], hasEngineBefore: false });
    expect((await run(game)).problems).toBeUndefined();
    expect(game.pressed).toEqual(['Играть']);
  });

  it.each(['Enter', 'Space', 'середина'])('начинает игру без кнопок: %s', async (what) => {
    const game = gameWith({ screens: [{ names: [], right: what }] });
    expect((await run(game)).problems).toBeUndefined();
  });

  it('не нажимает, пока картинки ещё не видно', async () => {
    const game = gameWith({ screens: [{ names: ['Играть'], right: 'Играть' }], isShown: false });
    expect((await run(game)).isTooLate).toBe(true);
    expect(game.pressed).toEqual([]);
  });

  it('говорит о поломке, если управление не отдают, что ни нажимай', async () => {
    const game = gameWith({ screens: [{ names: ['Играть'], right: 'никакая' }] });
    const { problems, isTooLate } = await run(game);
    expect(isTooLate).toBe(true);
    expect(problems[0]).toContain('«Играть»');
  });
});
