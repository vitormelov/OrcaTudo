import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/postcss'
import prefixSelector from 'postcss-prefix-selector'

const SCOPE = '.desenho-root'

/** Scopes the editor's CSS (Tailwind included) to <body class="desenho-root">. */
function scopeDesenho(prefix, selector) {
  const s = selector.trim()
  if (s === prefix || s.startsWith(`${prefix} `) || s.startsWith(`${prefix}:`)) return s
  if (s === ':root' || s === ':host' || s === 'html' || s === 'body' || s === ':root, :host') return prefix
  if (s.startsWith('body ')) return `${prefix} ${s.slice(5)}`
  if (s.startsWith('html ')) return `${prefix} ${s.slice(5)}`
  return `${prefix} ${s}`
}

export default defineConfig({
  // The app's components are .js files with JSX (written for Create React App).
  plugins: [react({ include: /\.(js|jsx|ts|tsx)$/ })],
  // .js with JSX and the editor's .ts/.tsx: the tsx loader reads both.
  esbuild: { loader: 'tsx', include: /src\/.*\.[jt]sx?$/, exclude: [] },
  optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
  resolve: {
    // '@/…' is the drawing editor (src/desenho), as in the QuantificaBIM project it came from.
    alias: { '@': fileURLToPath(new URL('./src/desenho', import.meta.url)) },
  },
  css: {
    postcss: {
      plugins: [
        tailwindcss(),
        prefixSelector({ prefix: SCOPE, includeFiles: [/desenho[\\/]desenho\.css/], transform: (prefix, selector) => scopeDesenho(prefix, selector) }),
      ],
    },
  },
  // Keeps the Vercel / Firebase env names (REACT_APP_FIREBASE_…).
  envPrefix: ['VITE_', 'REACT_APP_'],
  // Same output folder as before, so vercel.json and firebase.json keep working.
  build: { outDir: 'build' },
  server: { port: 3000 },
})
