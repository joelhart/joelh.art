import { defineConfig, Plugin } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const phaserEsmPath = path.resolve(__dirname, '../node_modules/phaser3/dist/phaser.esm.min.js');

const phaserDefaultShim = (): Plugin => {
  const virtualId = '\0virtual:phaser3-default';
  return {
    name: 'phaser3-default-shim',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'phaser') {
        return virtualId;
      }
      return null;
    },
    load(id) {
      if (id !== virtualId) return null;
      return `
        import * as PhaserNS from ${JSON.stringify(phaserEsmPath)};
        export default PhaserNS;
        export * from ${JSON.stringify(phaserEsmPath)};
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
  plugins: [phaserDefaultShim()],
  build: {
    outDir: path.resolve(__dirname, '../deepworks'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/app-[hash].[ext]',
        manualChunks(id) {
          if (id.includes('node_modules/phaser3')) {
            return 'phaser';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5175,
  },
});
