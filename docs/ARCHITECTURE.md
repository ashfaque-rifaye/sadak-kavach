# Sadak Kavach architecture

One rule runs through the whole system: **the safe-speed number is deterministic.** It comes from a physics engine and is the same for the same inputs, with or without a network. Google AI (Gemini 3 Flash and Chirp 3 HD) only *explains* and *speaks* that number, and drafts public alerts for a human to approve. If the AI is slow, wrong or offline, the number, the warnings and the relay are unchanged.

## Diagram

```mermaid
flowchart LR
  subgraph Device["On the device (browser today, phone app / dash pod in production)"]
    S["Sensing<br/>camera + COCO-SSD, IMU, GPS,<br/>BME280, radar (upgrade)"] --> F["Fusion<br/>visibility (conservative), hazards"]
    F --> E["Safe-speed engine<br/>src/engine/safeSpeed.ts<br/>min over constraints → THE NUMBER"]
    E --> O["Outputs<br/>driver display, voice, EV limiter"]
  end
  SIM["Simulator<br/>src/sim/world.ts, pileup.ts"] --> E
  E -- "tick every 250 ms" --> R["Realtime relay<br/>WebSocket /relay (vite.config.ts)"]
  R --> CL["Driver display #/cluster"]
  R --> OPS["Control room #/ops"]
  DEV["Phone pod #/device"] --> R
  subgraph Server["AI layer: server/aiApi.mjs (Vite plugin today, Cloud Run in production)"]
    X["/api/ai/explain"] --> G["Gemini 3 Flash<br/>Vertex AI"]
    A["/api/ai/alert"] --> G
    Q["/api/ai/ask"] --> G
    T["/api/tts"] --> C["Chirp 3 HD<br/>Cloud Text-to-Speech"]
  end
  E -. "engine result (number fixed)" .-> X
  X -. "words only" .-> O
  O -. "text to speak" .-> T
  OPS -. "incident facts" .-> A
  A -. "EN + HI draft" .-> HUMAN["Operator approves"] --> CAP["CAP 1.2 → C-DOT cell broadcast / NDMA SACHET (production)"]
```

## Components and files

All paths are relative to `kohra-kavach/app/`.

| Component | Files | What it does | Status |
|---|---|---|---|
| Physics | `src/engine/physics.ts` | Stopping distance, curve speed √(127·R·(e+f)), wet-road friction; every constant documented | Real code, unit-tested |
| Safe-speed engine | `src/engine/safeSpeed.ts` | `computeAdvisory(ctx)` returns the minimum over independent constraints (visibility, curve, people and animals, village zone, pothole, breaker, stopped traffic, legal limit) with a plain-language reason in English and Hindi | Real code, unit-tested, deterministic |
| Drive simulator | `src/sim/world.ts`, `src/sim/scenarios.ts`, `src/views/Drive.tsx` | Ego vehicle on real OSM geometry, sensor models that degrade like real sensors, three assist modes | Simulated |
| Pile-up model | `src/sim/pileup.ts`, `src/views/Lab.tsx` | IDM traffic with visibility-limited perception; Monte Carlo in `scripts/run-experiments.ts` | Simulated |
| Phone sensor pod | `src/views/Device.tsx` | Real accelerometer, GPS and camera; COCO-SSD on the device | Real sensors, uncalibrated visibility |
| Realtime relay | `vite.config.ts` (`relay()`), `src/lib/relay.ts` | One WebSocket room at `/relay`; every screen gets every other screen's messages | Real, local network |
| AI API | `server/aiApi.mjs`, mounted by `ai()` in `vite.config.ts` | `/api/ai/explain`, `/api/ai/alert`, `/api/ai/ask`, `/api/tts`, `/api/ai/status` | Real Google AI calls |
| Google client | `server/googleai.mjs` | Zero-dependency client: Vertex AI `generateContent` (OAuth token from a service account or the gcloud login) and Cloud TTS `text:synthesize` with Chirp 3 HD voices | Real |
| Browser AI helpers | `src/lib/ai.ts`, `src/components/Ai.tsx`, `src/lib/i18n.ts` (`speak`) | Fetch with timeouts, fallbacks, the AI star, the header pill, Ask Asha, the Chirp-first voice | Real |
| Hardware | `src/views/Hardware.tsx`, `../hardware/` | Dash pod, roadside node, bill of materials, ESP32 firmware sketch | Design only, not built or tested |

## Data flow and update rates

| Flow | Rate |
|---|---|
| Simulator physics step | Display refresh (about 60 Hz), with sub-steps |
| Simulator UI redraw | At most 30 fps (33 ms) |
| Simulator → relay `tick` (speed, safe speed, level, top constraints, visibility) | Every 250 ms (4 Hz) |
| Phone pod → relay `device` | 300 ms after each advisory change |
| Phone pod → relay `hazard` (pothole felt) | On event |
| Engine → `/api/ai/explain` | Only when the binding hazard, the safe speed or the language changes, debounced 900 ms (600 ms in the Lab); server cache by meaning |
| Advisory → voice (`/api/tts`) | When the advisory changes meaningfully, at most every 4.5 s (escalation to critical interrupts at once) |
| Ops → `/api/ai/alert` | When the operator presses "Draft cell-broadcast alert" |
| Visitor → `/api/ai/ask` | On submit |
| Header → `/api/ai/status` | On load, then every 60 s |

## Where Gemini and Chirp 3 are called

| Route | Model | Timeout | Output limits and checks | Fallback |
|---|---|---|---|---|
| `POST /api/ai/explain {state}` | Gemini 3 Flash (`gemini-3-flash-preview`, backup model from `GEMINI_BACKUP_MODEL`), JSON schema | 10 s server, 12 s browser | Driver line at most 12 words and must contain the engine's number; "why" one sentence; **any number not present in the engine's input is rejected** | Engine template text (`Advisory.en` / `.hi`) and "Tightest limit: …" |
| `POST /api/ai/alert {incident}` | Gemini 3 Flash, JSON schema | 12 s server, 15 s browser | EN and HI at most 160 characters each; severity from the CAP enum; numbers checked against the km readings | Template EN and HI text; the CAP XML template |
| `POST /api/ai/ask {question, page}` | Gemini 3 Flash, JSON schema, strict system prompt with the app's facts (`APP_FACTS`) | 10 s server, 14 s browser | At most 80 words; says "I don't know" outside the app and road safety | A small keyword FAQ, else "I don't know" |
| `POST /api/tts {text, lang}` | Chirp 3 HD (`en-IN-Chirp3-HD-Kore`, `hi-IN-Chirp3-HD-Kore`), MP3 | 15 s server, 6 s browser | Text capped at 300 characters; 30 requests per minute per IP; server cache of 200 clips | Browser `speechSynthesis` |
| `GET /api/ai/status` | none | 4 s | Returns call counts and readiness, never secrets | Header pill turns grey: "AI offline · rules engine" |

Secrets (`GOOGLE_CLOUD_API_KEY`, `GOOGLE_CLOUD_PROJECT`, service-account JSON) are read from `app/.env` on the server only. Nothing is `VITE_`-prefixed, so none of it is bundled into the browser.

## The rule: deterministic number, AI explains

1. The engine computes `safeKmh` and the binding constraint.
2. The browser sends that result to `/api/ai/explain`.
3. Gemini returns words. The server rejects any answer that states a number the engine did not give, or that drops the safe speed.
4. The browser **always displays the engine's number**. It never reads a number from the AI response (`aiExplain` overwrites `safeKmh` with the engine's).
5. The voice speaks the engine's own advisory text, in Chirp 3's voice.

So a model error can at worst produce awkward wording, which the checks catch and replace with the template. It can never change the speed a driver is told.

## UI marks

- AI-produced content carries a small 4-point star and "Gemini" (or "Rules engine" when the fallback was used).
- The header pill reads "AI live · Gemini 3 Flash · Chirp 3", or grey "AI offline · rules engine".
- The star may twinkle only on Home, Ops, Lab and Hardware. Driver-facing screens (`#/cluster`, `#/device` and the driver column of `#/drive`) show a static star, no animation and no characters. CSS enforces this as well (`.cluster .ai-star`, `.route-device .ai-star`, `.drive-right .ai-star`), and `prefers-reduced-motion` stops all motion.

## Real, simulated and designed

| Real | Simulated | Designed (not built or tested) |
|---|---|---|
| Safe-speed engine and physics | Traffic, hazards and sensor readings in Drive and Lab | Dash pod (Raspberry Pi 5, camera, IMU, BME280, radar) |
| Road geometry (OpenStreetMap) and archived weather (Open-Meteo, IEM) | Pile-up Monte Carlo | Roadside node (solar, camera, radar, visibility sensor) |
| Phone sensors on `#/device` | Fog density | EV regen limiter |
| WebSocket relay | | CAP / SACHET hand-off (we draft only; nothing is sent) |
| Gemini 3 Flash and Chirp 3 HD calls | | Cloud Run deployment |

## Production target

- **Phone app with an on-device engine.** The same TypeScript engine runs on the phone (React Native or a PWA), so the number works with no network. Sensors: camera, IMU, GPS; optional dash pod over BLE or USB.
- **Cloud Run plus Vertex AI.** `server/aiApi.mjs` moves unchanged into a small Node service on Cloud Run, using a service account with the Vertex AI User role (no API keys on devices). Chirp 3 HD through Cloud Text-to-Speech. Advisory audio is cached by text, so common lines cost nothing after the first play. The phone app caches recent explanations and falls back to on-device text.
- **Relay.** MQTT (or Pub/Sub) per corridor segment replaces the demo WebSocket room; vehicles subscribe to the segments ahead.
- **CAP / SACHET hand-off.** The control room produces a CAP 1.2 alert (Gemini drafts the EN and HI text from the engine's km readings). An authorised operator reviews and approves it, and it goes to NDMA's SACHET platform for C-DOT cell broadcast. Sadak Kavach never sends public alerts by itself.
