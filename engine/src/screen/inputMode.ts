import { create } from 'zustand';

export type InputMode = 'keyboard' | 'touch';

/** Tests read the engine without a browser. */
const hasScreen = typeof window !== 'undefined';

/** What the player is holding right now: follows real input, not just the kind of device. */
export const useInputMode = create<{ mode: InputMode }>(() => ({
  mode: hasScreen && window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard',
}));

function switchTo(mode: InputMode) {
  if (useInputMode.getState().mode !== mode) useInputMode.setState({ mode });
}

if (hasScreen) {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') switchTo('touch');
    },
    { capture: true, passive: true }
  );
  window.addEventListener('keydown', (e) => {
    if (/^(Key[WASD]|Arrow|Space)/.test(e.code)) switchTo('keyboard');
  });
}
