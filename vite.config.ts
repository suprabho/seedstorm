import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { VitePWA } from 'vite-plugin-pwa'

const pwa = () => VitePWA({
  // A new version is fetched in the background and opens the next time the game is started.
  registerType: 'autoUpdate',
  injectRegister: 'script-defer',
  includeAssets: ['icons/apple-touch-icon.png'],
  manifest: {
    id: '/', start_url: '/', scope: '/', name: 'Seedstorm', short_name: 'Seedstorm', description: 'A one-player math game.', lang: 'en',
    display: 'standalone', display_override: ['fullscreen', 'standalone'], orientation: 'portrait',
    background_color: '#0b3f63', theme_color: '#0b3f63', categories: ['games', 'education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: { globPatterns: ['**/*.{js,css,html,woff2}'], maximumFileSizeToCacheInBytes: 5e6 },
})

// `npm run build` makes the installable web app. `npm run build:artifact` makes one self-contained dist/index.html.
export default defineConfig(({ mode }) => mode === 'artifact'
  ? { base: './', publicDir: false, plugins: [react(), tailwindcss(), viteSingleFile()] }
  : { plugins: [react(), tailwindcss(), pwa()] })
