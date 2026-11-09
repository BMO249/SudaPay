import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Content-Security-Policy: the browser runs only our own scripts.
// The same value is in vercel.json for the deployed site.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

// https://vite.dev/config/
// "npm run dev:phone" = HTTPS on port 5174, so the phone camera works over Wi-Fi
// (the phone shows a certificate warning once, because the certificate is made on this PC)
export default defineConfig(({ mode }) => ({
  plugins: mode === 'phone' ? [react(), basicSsl()] : [react()],
  server: {
    // host: true lets a phone on the same Wi-Fi open the app (http://<pc-ip>:5173)
    host: true,
    port: mode === 'phone' ? 5174 : 5173,
    // a temporary HTTPS link (Cloudflare tunnel) to test the camera on a phone
    allowedHosts: ['.trycloudflare.com'],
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
    headers: { "Content-Security-Policy": CSP },
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
    },
  },
}))
