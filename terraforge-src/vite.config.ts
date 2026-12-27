import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const phaserGlobalPlugin = (): Plugin => {
  const virtualId = '\0virtual:phaser-global';
  return {
    name: 'phaser-global-shim',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'phaser') return virtualId;
      return null;
    },
    load(id) {
      if (id !== virtualId) return null;
      return `
        const P = globalThis.Phaser;
        export default P;
        export const {
          AUTO, Actions, Animations, BlendModes, CANVAS, Cache, Cameras, Core,
          Create, Curves, DOM, DOWN, Data, Display, Events, FOREVER, FX,
          Game, GameObjects, Geom, HEADLESS, Input, LEFT, Loader, Math, NONE,
          Physics, Plugins, RIGHT, Renderer, Scale, ScaleModes, Scene, Scenes,
          Sound, Structs, Textures, Tilemaps, Time, Tweens, UP, Utils, VERSION, WEBGL
        } = P;
      `;
    },
  };
};

const isBuildCommand = process.argv.includes('build');
if (isBuildCommand) {
  process.env.NODE_ENV = 'production';
}

export default defineConfig({
  root: __dirname,
  base: './',
  mode: isBuildCommand ? 'production' : undefined,
  plugins: [phaserGlobalPlugin(), react()],
  build: {
    outDir: path.resolve(__dirname, '../terraforge'),
    emptyOutDir: false,
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/app.[ext]',
        manualChunks(id) {
          if (id.includes('/src/world/') || id.includes('/src/engine/') || id.includes('/src/data/') || id.includes('/src/storage/')) {
            return 'engine';
          }
          if (id.includes('/src/phaser/') || id.includes('/src/bridge/')) {
            return 'render';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
  },
});
