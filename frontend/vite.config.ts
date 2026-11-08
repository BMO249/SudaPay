import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // host: true lets a phone on the same Wi-Fi open the app (http://<pc-ip>:5173)
    host: true,
    port: 5173,
    // In development the browser calls /api on the Vite server, and Vite
    // forwards it to FastAPI. Same origin = no CORS problems, works from a phone too.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
    },
  },
  // "npm run preview" tests the production build (service worker on) with the same proxy
  preview: {
    host: true,
    port: 4173,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
    },
  },
})
