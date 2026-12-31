import { defineConfig } from 'vite';
import path from 'path';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    // The two engines get chunks of their own: a game update then never makes
    // a player download Phaser or three.js again.
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /node_modules[\\/]phaser/ },
            { name: 'three', test: /node_modules[\\/]three/ },
          ],
        },
      },
    },
  },
  server: {
    port: 3200,
    host: true,
    // Proxy the cloud-sync API to the local clowder-sync service in dev so
    // requests are same-origin (no CORS) and cookie auth works, matching the
    // production Apache /api/ proxy.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3486',
        changeOrigin: false,
      },
    },
  },
});
