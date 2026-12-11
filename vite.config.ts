import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'child_process';

let commitHash = 'unknown';
try {
  commitHash = execSync('git rev-parse --short HEAD').toString().trim();
} catch (e) {
  console.warn('Could not retrieve git commit hash, defaulting to "unknown"');
}
const buildAssetTag = (commitHash && commitHash !== 'unknown')
  ? commitHash.replace(/[^a-zA-Z0-9]/g, '')
  : Date.now().toString(36);

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      (VitePWA as any)({
        registerType: 'autoUpdate',
        strategy: 'generateSW',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
        manifest: {
          name: 'Happy Job Management System',
          short_name: 'Happy JMS',
          description: 'Care and Shift Management Portal for Happy in the Home',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'portrait',
          icons: [
            {
              src: 'favicon.ico',
              sizes: '64x64 32x32 24x24 16x16',
              type: 'image/x-icon'
            },
            {
              src: 'apple-touch-icon.png',
              sizes: '180x180',
              type: 'image/png'
            },
            {
              src: 'icon-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable'
            },
            {
              src: 'icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: 'index.html'
        },
        workbox: {
          importScripts: ['/custom-sw.js'],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,woff,woff2,ttf,eot,pdf,doc,docx}'],
          maximumFileSizeToCacheInBytes: 52428800,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api/, /^\/assets\//],
          runtimeCaching: [
            {
              // Critical: dynamic and real-time APIs must never be cached or timed out by the service worker
              urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly'
            },
            {
              urlPattern: /^https:\/\/storage\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'image-cache',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        }
      }),
      react(), 
      tailwindcss()
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      '__APP_VERSION__': JSON.stringify(commitHash),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 2000,
      manifest: true,
      ssrManifest: false,
      rollupOptions: {
        output: {
          entryFileNames: `assets/[name]-[hash]-${buildAssetTag}.js`,
          chunkFileNames: `assets/[name]-[hash]-${buildAssetTag}.js`,
          assetFileNames: `assets/[name]-[hash]-${buildAssetTag}[extname]`,
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) {
              return 'vendor-react';
            }
            if (id.includes('react-big-calendar') || id.includes('date-fns')) {
              return 'vendor-calendar';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('motion') || id.includes('framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('/xlsx/')) {
              return 'vendor-xlsx';
            }
            if (id.includes('@editorjs')) {
              return 'vendor-editorjs';
            }
            if (id.includes('emoji-picker-react')) {
              return 'vendor-emoji';
            }
          },
        },
      },
    },
    server: {
        host: '0.0.0.0',
        port: 3000,
        strictPort: true,
        allowedHosts: true,
        origin: 'https://dev.happyinthehome.org' // Force the origin
  },
  };
});
// Ensuring build stability
