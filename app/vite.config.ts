import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, type Plugin } from 'vite'
import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'node:http'
import { fileURLToPath } from 'node:url'
import { loadEnv as loadDotEnv } from './server/googleai.mjs'
import { aiMiddleware } from './server/aiApi.mjs'

/**
 * Realtime relay: every screen (simulator, driver cluster, phone sensor pod, control room) joins one
 * WebSocket room at /relay and receives every other screen's messages. Runs inside the dev/preview server,
 * so one command starts everything. Production equivalent: MQTT broker / CAP alert gateway.
 */
function relay(): Plugin {
  const attach = (server: Server | null | undefined) => {
    if (!server) return
    const wss = new WebSocketServer({ noServer: true })
    server.on('upgrade', (req, socket, head) => {
      if (!req.url?.startsWith('/relay')) return
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
    })
    wss.on('connection', (ws) => {
      ws.on('message', (data) => {
        for (const c of wss.clients) if (c !== ws && c.readyState === WebSocket.OPEN) c.send(data.toString())
      })
    })
  }
  return {
    name: 'sadak-kavach-relay',
    configureServer(s) { attach(s.httpServer as Server) },
    configurePreviewServer(s) { attach(s.httpServer as Server) },
  }
}

/**
 * AI API: /api/ai/explain, /api/ai/alert, /api/ai/ask, /api/tts, /api/ai/status (server/aiApi.mjs).
 * Gemini 3 Flash (Vertex AI) words reasons and drafts alerts; Chirp 3 HD speaks. Keys are read from app/.env on the
 * server only (never VITE_-prefixed, never sent to the browser). Production equivalent: a Cloud Run service.
 */
function ai(): Plugin {
  loadDotEnv(fileURLToPath(new URL('./.env', import.meta.url)))
  return {
    name: 'sadak-kavach-ai',
    configureServer(s) { s.middlewares.use(aiMiddleware()) },
    configurePreviewServer(s) { s.middlewares.use(aiMiddleware()) },
  }
}

// HTTPS=1 enables a self-signed certificate so phones on the same Wi-Fi can use motion sensors, GPS and camera.
const https = process.env.HTTPS === '1'

export default defineConfig({
  base: './',
  plugins: [react(), relay(), ai(), ...(https ? [basicSsl()] : [])],
  // MapLibre 6 ships split ESM with a worker module; pre-bundling breaks its worker URL.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  // MapLibre (control room) and TensorFlow.js (phone pod) are large but lazy-loaded per screen.
  build: { chunkSizeWarningLimit: 1200 },
})
