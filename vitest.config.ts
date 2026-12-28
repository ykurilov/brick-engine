import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The module build, as in the browser: the CommonJS one cannot load the physics
  resolve: { alias: [{ find: /^@react-three\/rapier$/, replacement: '@react-three/rapier/dist/react-three-rapier.esm.js' }] },
  test: {
    // Node takes the CommonJS build of drei for ecctrl, which lacks some of its exports,
    // and only Vite understands how the physics refers to its wasm
    server: { deps: { inline: [/ecctrl/, /@react-three/, /@dimforge/] } },
  },
});
