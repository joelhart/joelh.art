import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  root: __dirname,
  base: './',
  build: {
    outDir: path.resolve(__dirname, '../high-country'),
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 4096,
  },
  server: {
    port: 5173,
  },
});
