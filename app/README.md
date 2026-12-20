# Sadak Kavach app

React 19 + Vite + TypeScript. The project write-up is in `../README.md`; the architecture is in `../docs/ARCHITECTURE.md`.

## Setup
```bash
npm install
cp .env.example .env   # optional: Google AI (server-side only; leave empty to use the rules-engine fallbacks)
npm run dev            # http://localhost:5173: all screens, the realtime relay (/relay) and the AI API (/api/*)
npm test               # vitest
npm run build          # tsc + vite build
npm run ai:live        # live check: Gemini explain / alert / ask + Chirp 3 TTS, prints model and latency
```

`.env` variables (names only; never commit values, never prefix with `VITE_`):

| Variable | Used for |
|---|---|
| `GOOGLE_CLOUD_PROJECT` | Vertex AI project for Gemini 3 Flash |
| `GOOGLE_CLOUD_API_KEY` | Cloud Text-to-Speech (Chirp 3 HD) |
| `GEMINI_MODEL`, `GEMINI_BACKUP_MODEL` | Optional model override |
| `GOOGLE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` | Vertex auth on a host (a developer machine can use `gcloud auth application-default login`) |
| `AI_OFFLINE` | `1` forces the fallbacks |

## AI API (server/aiApi.mjs)
| Route | Does |
|---|---|
| `POST /api/ai/explain {state}` | Gemini words the reason for the engine's safe speed (at most 12 words + one sentence). Never changes the number. |
| `POST /api/ai/alert {incident}` | Gemini drafts the cell-broadcast text, EN + HI, at most 160 chars each, for an operator to approve |
| `POST /api/ai/ask {question, page}` | "Ask Asha": answers about the app and road safety, at most 80 words, "I don't know" outside scope |
| `POST /api/tts {text, lang}` | Chirp 3 HD MP3 (300-char cap, 30 per minute per IP) |
| `GET /api/ai/status` | Readiness and call counts (no secrets) |
