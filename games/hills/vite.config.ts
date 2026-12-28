import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fastStart } from 'brick-engine/vite';

export default defineConfig({ base: './', plugins: [react(), fastStart()] });
