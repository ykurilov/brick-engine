import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Node takes the CommonJS build of drei for ecctrl, which lacks some of its exports
    server: { deps: { inline: [/ecctrl/, /@react-three/] } },
  },
});
