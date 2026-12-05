import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // src/ holds only the connection points (App.tsx, services.ts, main.tsx).
      '@': path.resolve(import.meta.dirname, './src'),
      // Each portal's website code lives in its own top-level folder.
      '@student': path.resolve(import.meta.dirname, './Student/web'),
      '@company': path.resolve(import.meta.dirname, './Company/web'),
      '@admin': path.resolve(import.meta.dirname, './Admin/web'),
      '@shared': path.resolve(import.meta.dirname, './Shared/web'),
    },
  },
  server: {
    watch: {
      // Backend services live in this repo but are not part of the frontend bundle.
      ignored: ['**/server/**', '**/execution-service/**', '**/execution/**', '**/.venv/**'],
    },
    // Dev only: the browser talks to the Express API through Vite, same-origin.
    // The execution service (FastAPI) is never exposed here.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:4000',
        changeOrigin: false,
      },
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    // Monaco is intentionally large and is split into its own lazily loaded chunk.
    chunkSizeWarningLimit: 5000,
  },
})
