import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isBuildCommand = process.argv.includes('build');
if (isBuildCommand) {
  process.env.NODE_ENV = 'production';
}

export default defineConfig({
  root: __dirname,
  base: './',
  mode: isBuildCommand ? 'production' : undefined,
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, '../murder-files'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/app-[hash].[ext]',
      },
    },
  },
  server: {
    port: 5176,
  },
});
