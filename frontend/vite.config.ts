import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * The backend the dev and preview servers forward /api and /health to. The browser only ever talks to
 * the page's own origin, so no CORS setup is needed. Override with GYMSENSE_BACKEND=http://host:port.
 */
const backend = process.env.GYMSENSE_BACKEND ?? 'http://127.0.0.1:8000'

const toBackend: ProxyOptions = {
  target: backend,
  changeOrigin: true,
  // Vite answers 500 when the backend is down, which reads like the backend failing. Answer 502 (bad
  // gateway) instead, so the app can tell the user the backend is not running. configure() runs before
  // Vite adds its own handler, which then sees the response already sent and leaves it alone.
  configure: (proxy) => {
    proxy.on('error', (_err, _req, res) => {
      if ('writeHead' in res && !res.headersSent && !res.writableEnded) {
        res.writeHead(502, { 'Content-Type': 'text/plain' }).end(`GymSense backend not reachable at ${backend}`)
      }
    })
  },
}
const proxy = { '/api': toBackend, '/health': toBackend }

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
})
