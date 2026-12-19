import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const web = process.env.BUILD_TARGET !== 'native';

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PWA__: JSON.stringify(web) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: { main: 'index.html', download: 'download/index.html' } },
  },
  server: { port: 4361 },
  plugins: web ? [VitePWA({
    registerType: 'autoUpdate',
    injectRegister: false,
    includeAssets: ['icon-192.png', 'icon-512.png'],
    manifest: {
      name: 'מבצע ביצה', short_name: 'מבצע ביצה', lang: 'he', dir: 'rtl',
      start_url: './', scope: './', display: 'fullscreen', orientation: 'landscape',
      background_color: '#140c06', theme_color: '#6cbde8',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,png,jpg,woff,woff2,webmanifest}'],
      globIgnores: ['**/download/shots/**'],
      maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true,
      navigateFallbackDenylist: [/\/download/],
    },
  })] : [],
});
