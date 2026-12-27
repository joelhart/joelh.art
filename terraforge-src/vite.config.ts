import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      // Isolate Phaser 3.90 (installed under 'phaser3') from root Phaser 4 used by High Country
      phaser: path.resolve(__dirname, '../node_modules/phaser3/dist/phaser.esm.js'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, '../terraforge'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1800,
  },
  server: {
    port: 5174,
  },
});
