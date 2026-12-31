import { defineConfig } from 'vite';
import path from 'path';

// GAME=<folder in standalone/games> SITE=quiet|poki|crazygames
const game = process.env.GAME ?? 'sample';
const site = process.env.SITE ?? 'quiet';
export default defineConfig({
  root: path.resolve(__dirname, 'games', game),
  base: './',
  publicDir: false,
  define: { __SITE__: JSON.stringify(site) },
  server: { fs: { allow: [path.resolve(__dirname, '..')] } },
  build: {
    outDir: path.resolve(__dirname, '..', 'dist-standalone', `${game}-${site}`),
    emptyOutDir: true,
    // Cat pictures are about 1 KB each: inside the script they cost no request at all.
    assetsInlineLimit: 6000,
    target: 'es2020',
  },
});
