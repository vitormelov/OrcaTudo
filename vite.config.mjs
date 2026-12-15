import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The app's components are .js files with JSX (written for Create React App).
export default defineConfig({
  plugins: [react({ include: /\.(js|jsx|ts|tsx)$/ })],
  esbuild: { loader: 'jsx', include: /src\/.*\.jsx?$/, exclude: [] },
  optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
  // Keeps the Vercel / Firebase env names (REACT_APP_FIREBASE_…).
  envPrefix: ['VITE_', 'REACT_APP_'],
  // Same output folder as before, so vercel.json and firebase.json keep working.
  build: { outDir: 'build' },
  server: { port: 3000 },
})
