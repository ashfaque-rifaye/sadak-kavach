# Sadak Kavach: live safe speed for every hazard

**Theme 1: Safer Speeds on Rural Roads and Highways.**
**Protects:** car, bus and truck occupants on highways and expressways (fog pile-ups, curves, ghat roads), and pedestrians and riders in villages along highways.

> The speed-limit sign doesn't know it's foggy. Sadak Kavach gives every driver one live number: the speed they can survive **here, right now**.
>
> It accounts for fog, rain, hairpin bends, potholes, people and cattle, and stopped traffic hidden ahead. It runs on a phone, a ₹12k dash pod or an EV. It also warns the vehicles behind before a pile-up starts.


## Live demo

- **App:** https://sadak-kavach.vercel.app. Start at the home page; the guided tour walks through all six steps.
- **Hosting:** the front end is on Vercel. The API (Gemini 3 Flash on Vertex AI, Chirp 3 HD voice) and the phone-to-screen relay run on Google Cloud Run (`asia-south1`): https://sadak-kavach-upm6wwty7q-el.a.run.app
- **Google stack:**
  - Gemini 3 Flash (Vertex AI) words the reasons, drafts the CAP alerts and answers in Ask Asha.
  - Chirp 3 HD speaks the advice.
  - Google Maps (Map Tiles API) is the control-room base map.
  - Cloud Run runs the API and the relay.
- **The safe-speed number always comes from the deterministic engine, never from AI.**
- **Run it yourself:** `cd app && npm install && npm run dev`. Without Google credentials the app says "AI offline · rules engine", falls back to the browser voice and CARTO tiles, and still works.

## 1. Problem (2–3 sentences)
- Fog and mist crashes killed **14,617 people in India in 2023** (MoRTH, *Road Accidents in India 2023*, Table 3.8, weather conditions).
- Indian highways handle fog with **one fixed seasonal sign**: 75 km/h on the Yamuna Expressway from 15 Dec to 15 Feb.
- On **16 Dec 2025**, buses and cars piled up and burned near Mathura on that expressway. **13 people died under that very sign.** The archived weather forecast for the site that night predicted **8.8–9.7 km visibility**, never below 8.8 km.

The same gap exists beyond fog. Speed limits are static, but the safe speed changes with rain, curves, potholes, people on the road, and a stopped vehicle that nobody can see yet.

## 2. What it does
One engine (`app/src/engine/`) computes the **minimum over independent physical constraints**. Each constraint carries a plain-language reason:

| Constraint | Formula / rule | Source of input |
|---|---|---|
| Stop within what you can see | v·t + v²/(2g(f+G)) ≤ visibility (t = 2.5 s, f = 0.35 dry / 0.25 wet, IRC stopping-sight-distance convention) | Fused visibility: roadside node, vehicle camera, crowd, forecast |
| Curve ahead | v = √(127·R·(e+f)) reached by comfortable braking | Curve radius computed from OpenStreetMap geometry |
| Unlit village at night | Stop within low-beam detection distance (~60 m) | Map: village zones |
| Pothole or speed breaker | 20 km/h at the hazard | Camera, crowd map (built from IMU hits) |
| Person or animal on road | 15 km/h at the hazard, with a stop margin | Camera AI, roadside node, radar (upgrade) |
| Stopped traffic ahead | Stop 30 m short of the queue tail | Connected warning from vehicles ahead / roadside unit |
| Village or crossing zone | 50 km/h by day, 40 km/h at night (Safe System speeds) | Map |

**Outputs:**
- A voice advisory in Hindi or English, a colour-blind-safe cluster and a light bar.
- An **EV limiter mode** that caps speed through regenerative braking, like EU Intelligent Speed Assistance but hazard-aware. It never takes over emergency braking.
- **Queue warnings** to vehicles up to 3 km behind.
- A control room with per-km safe speeds, a road-sign (VMS) preview and a **CAP 1.2 alert draft** for cell broadcast.

## 3. What's in the prototype (all runs from this repo)
| Screen | What it shows | Real vs simulated |
|---|---|---|
| Overview `#/` | Problem, key numbers, modules | – |
| Drive simulator `#/drive` | A top-down drive with sensor cones, fog/rain/night and a braking envelope. Today vs voice advice vs EV limiter. Sensors can be toggled. | **Real road geometry** (Yamuna Expressway 68.8 km, Kalhatty ghat 29.4 km, from OSM). Two synthetic roads (village highway, city arterial). Weather and hazards are simulated. |
| Pile-up lab `#/lab` | Two lanes, same drivers: today vs Sadak Kavach, plus Monte Carlo bars | Simulated (IDM car-following, assumptions listed below) |
| Mathura replay `#/replay` | Visibility on 15–16 Dec 2025: forecast vs airport observations | **Real archived data** (Open-Meteo historical forecast; METAR from Delhi VIDP and Lucknow VILK via Iowa Environmental Mesonet) |
| Control room `#/ops` | Dark map, per-km safe speed, live alerts from the simulator and phones, VMS preview, CAP alert draft | Real geometry and base map; the sensor network is simulated |
| Phone sensor pod `#/device` | Your phone's **real** accelerometer (bump/pothole detection), GPS, camera haze index and **on-device AI** (COCO-SSD: people, cows, dogs, vehicles), with Hindi voice | Real sensors. The camera-to-visibility mapping is **uncalibrated**. |
| Driver display `#/cluster` | Full-screen cluster mirrored live over the relay (tablet or second screen) | – |
| Device & tech `#/hardware` | Dash pod and roadside node, architecture, bill of materials, works-vs-doesn't table | Design; firmware untested |

## 4. Setup and run
Requires Node 20+.
```bash
cd app
npm install
npm run dev            # http://localhost:5173  (all screens + realtime relay in one command)
npm run dev:https      # for phones on the same Wi-Fi: motion/GPS/camera need HTTPS (accept the self-signed cert)
npm test               # 31 unit tests: physics engine, driver display, game, AI fallbacks
npm run ai:live        # one live call each to Gemini (explain, alert, ask) and Chirp 3 (TTS); prints model and ms
npm run experiments    # regenerates public/data/experiments.json (pile-up Monte Carlo, ~5 min)
npm run scenarios      # regenerates public/data/scenario-results.json (drive scenarios × assist modes)
npm run data           # re-downloads OSM geometry + weather archives and rebuilds routes (needs internet)
```
Open `#/drive` in one window, `#/cluster` on a tablet or second screen, and `#/ops` on a third: they sync live. The demo runs offline except for the map tiles, fonts and the one-time AI model download.

**Google AI (optional, server-side only).** Copy `app/.env.example` to `app/.env` and fill in:
```
GOOGLE_CLOUD_PROJECT=        # Vertex AI project (Gemini 3 Flash); auth by service account or `gcloud auth application-default login`
GOOGLE_CLOUD_API_KEY=        # Cloud Text-to-Speech key (Chirp 3 HD voices)
GEMINI_MODEL=                # optional, default gemini-3-flash-preview
AI_OFFLINE=                  # 1 forces the rules-engine fallbacks
```
With it, Gemini words the reason behind each safe speed, drafts the control room's cell-broadcast text and answers "Ask Asha"; Chirp 3 HD speaks the advice. **The safe-speed number always comes from the deterministic engine; AI never sets it.** Without `.env`, everything still works with template text and the browser voice, and the header pill reads "AI offline · rules engine". See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 5. Results (honest)

### 5a. Fog pile-up Monte Carlo (`npm run experiments`, 100 runs per cell)
**Setup:**
- 30 vehicles on one lane at night, 15% of them buses or trucks.
- The front vehicle stops abruptly at t = 20 s.
- Car-following uses the Intelligent Driver Model, with two human limits added:
  - drivers perceive a vehicle only inside the visibility distance
  - drivers need **1.8 ± 0.5 s** to react to a surprise
- Hard braking is 6.5 m/s² for cars and 4.5 m/s² for heavy vehicles (dry road).
- Both arms use identical random drivers (common random numbers).

**Mean vehicles involved per incident (dry road):**

| Visibility | Today (fixed cap) | Advisory only (60% comply) | Queue warning only (40% equipped) | **Sadak Kavach (60% + 40%)** | Cell-broadcast reach 90% + 60% comply |
|---|---|---|---|---|---|
| 30 m | 20.3 (pile-up in 100/100 runs) | 4.2 | 13.2 | **3.6** (53/100) | 2.6 (36/100) |
| 50 m | 10.2 (96/100) | 1.1 | 6.6 | **0.7** (8/100) | 0.2 (1/100) |
| 100 m | 2.1 (32/100) | 2.3 | 1.2 | **1.3** (16/100) | 0.4 (2/100) |
| 200 m | 2.6 (40/100) | 2.6 | 1.3 | **1.3** (19/100) | 0.3 (3/100) |

A pile-up here means 3 or more vehicles involved. On a wet road at 50 m, the mean falls from 15.6 to 1.0 vehicles, and pile-ups from 100/100 to 10/100 runs.

**What this does and does not show:**
- The gain comes in **dense fog (50 m or less)** and from the **stopped-traffic warning**.
- At 100–200 m visibility, the **advisory alone does not help**. Partial compliance slightly *raises* collisions at 100 m (2.1 → 2.3), because it mixes slow and fast drivers.
- This is a comparative simulation with stated assumptions. **It is not a prediction of real crash counts**, and it does not prove lives would be saved.

### 5b. Drive scenarios (`npm run scenarios`; typical driver model: habitual speed, 1.6 s reaction, sees only what is visible)
| Scenario | Today (no assist) | Voice advice (1.2 s reaction to voice) | EV limiter |
|---|---|---|---|
| Yamuna fog 40 m, stalled bus (real geometry) | **Hits the bus at 66 km/h** | Stops about **4 m** short of the stopped traffic (a car 9 m behind the bus) | Stops about **4 m** short of the stopped traffic |
| Kalhatty ghat, rain, hairpins (real geometry) | Exceeds design curve speed by up to **13 km/h** | up to 12 km/h (voice lags on back-to-back hairpins) | **0 km/h** over |
| Village highway at night: people crossing | **Hits a pedestrian at 45 km/h** | Stops (roadside node sees them at about 240 m) | Stops |
| Same road, cow on an unlit open stretch | – | **Hits the cow at 20 km/h** | **Hits the cow at 28 km/h** |
| Same, with the 77 GHz radar upgrade | – | No collision | No collision |
| City arterial, heavy rain, potholes | Up to 32 km/h above safe speed | Up to 20 km/h | Up to 11 km/h |

### 5c. Mathura replay (real data)
- The archived model forecast for the crash site (27.60 N, 77.62 E) predicted **9,740 m** visibility from 20:00 on 15 Dec to 04:00 on 16 Dec, then 8,820 m and 8,800 m from 05:00 to 07:00 (IST). It never fell below 8.8 km.
- That same night, Lucknow airport observed **50 m in fog** (03:30–07:30), and Delhi was in mist.
- **A forecast-only system would have stayed silent.** That is why the fusion gives forecasts weight 0.2 and on-road sensing 0.5–0.9.

### 5d. Failure cases (also shown in the app)
- **Night on unlit open roads.** A camera sees about 60 m, so a dark cow is detected too late without radar or thermal (5b). We enforce headlight speed only in mapped village zones, because 45 km/h everywhere at night would be ignored.
- **Camera visibility estimate.** The dark-channel haze index is a proxy with **no validated Indian calibration**. Glare and night break it. Only roadside forward-scatter sensors give calibrated visibility.
- **Map errors.** Curve radii come from OSM geometry. Badly digitised roads give wrong radii, and some Kalhatty hairpins compute to R ≈ 8 m.
- **Potholes.** The IMU knows only *after* the impact, so it helps the next vehicles (crowd map) but not the first. Water-filled potholes defeat the camera.
- **Voice lag.** On back-to-back hairpins, voice advice lags. The EV limiter does not.
- **Coverage.** The queue warning needs phones or connected vehicles, and network coverage. Cell broadcast reaches every phone, but **only authorities can send it**. We generate a CAP draft; we have not integrated with SACHET or C-DOT CBS.
- **Compliance.** Benefits scale with compliance (see 5a). Advice that is ignored does nothing.

## 6. Technical approach
- **Engine** (`src/engine/physics.ts`, `safeSpeed.ts`): pure TypeScript with every constant documented. It has 12 unit tests and is shared by the simulator, phone pod and control room.
- **Visibility fusion:** a confidence-weighted geometric mean, never above any reading with confidence 0.7 or more. It is deliberately conservative.
- **Pile-up model** (`src/sim/pileup.ts`): IDM (Treiber et al., 2000) with visibility-limited perception and Gipps-style surprise reaction, plus queue-tail broadcast with 3 s latency.
- **World and sensors** (`src/sim/world.ts`): sensor models degrade the way real sensors do.
  - camera range = min(visibility, headlight/day range) × rain factor
  - radar 160 m, unaffected by fog
  - IMU detects on impact
  - map knows curves 700 m ahead
- **Phone pod** (`src/views/Device.tsx`): DeviceMotion bump detector (more than 0.55 g deviation), GPS speed and map-matching, a dark-channel haze index (He et al., 2009) and COCO-SSD lite MobileNet v2 on-device (TF.js). Monocular distance comes from bounding-box height (rough).
- **Realtime:** a WebSocket relay inside the Vite server (`vite.config.ts`). The production equivalent is MQTT plus a CAP gateway.
- **AI layer** (`server/aiApi.mjs`, `server/googleai.mjs`): Gemini 3 Flash on Vertex AI (explanations, alert drafts, Ask Asha) and Chirp 3 HD text-to-speech, served at `/api/*` by the same Vite server (Cloud Run in production). Timeouts and rules-based fallbacks on every call; any AI text that states a number the engine did not give is rejected. Full write-up: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 7. Real-world deployment (pilot plan)
**Pilot owners:** UPEIDA / Yamuna Expressway operator, or NHAI on a fog-prone national highway. Hill-state PWDs for ghat roads.
- **Phase 1 (winter, 8 weeks):**
  - 10 roadside visibility nodes on the 30 km around Mathura, driving existing VMS signs.
  - The free phone pod app for bus and truck fleets: UPSRTC buses, logistics fleets.
  - Measure speed reduction in fog, alert latency and false-alert rate.
- **Phase 2:** CAP alerts to NDMA SACHET for authority-approved cell broadcast, and ATMS camera feeds as additional visibility sensors.
- **Phase 3:**
  - EV OEM integration through the read-only CAN pilot, then speed limiting.
  - Ghat roads (Nilgiris, Himachal).
  - Crowd pothole map shared with PWD.
- **What we'd measure:**
  - mean speed by visibility bin (before/after)
  - alerts per km-hour
  - share of drivers who slowed within 10 s of an alert
  - crashes per million vehicle-km in fog months against the previous 3 winters

**Cost:** software has zero marginal cost per phone. Dash pod about ₹12k. Roadside node about ₹60–90k with a commercial forward-scatter sensor (estimate, unverified).

## 8. Sources
- MoRTH, *Road Accidents in India 2023*: https://morth.gov.in/backend/documents/uploaded/Road-Accident-in-India-2023-Publications.pdf (Table 3.8: foggy and misty, 34,266 crashes, 14,617 killed, 30,646 injured in 2023)
- Mathura pile-up, 16 Dec 2025: https://thefederal.com/category/news/severe-fog-sparks-deadly-chain-collision-on-yamuna-expressway-several-feared-dead-220906
- Yamuna Expressway fog speed cap: https://www.oneindia.com/india/speed-limit-on-yamuna-expressway-to-be-reduced-to-75-kmph-during-foggy-conditions-8269307.html
- NHAI fog measures: https://www.businesstoday.in/india/story/after-fog-related-crashes-nhai-steps-up-safety-drive-enhances-visibility-measures-across-national-highways-506744-2025-12-15
- Dutch A16 fog system evaluation (SWOV): https://swov.nl/en/publicatie/evaluatie-proef-mistdetectie-en-waarschuwingssysteem-op-de-a16-verslag-0
- China fog-zone guidance study: https://mdpi.com/2076-3417/15/1/407
- India cell broadcast (C-DOT / SACHET): https://informatics.nic.in/files/websites/april-2026/india-launches-nationwide-cell-broadcast-system-for-disaster-alerts.php
- Phone pothole detection accuracy: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7013573/
- LiDAR and radar in fog: https://arxiv.org/abs/2405.12736
- EU ISA limitations: https://www.fleetnews.co.uk/news/regulatory-gap-affecting-intelligent-speed-assist-performance
- Treiber, Hennecke, Helbing (2000), Intelligent Driver Model. Rosén & Sander (2009), pedestrian fatality risk. Joksch (1993), delta-V fatality risk. He, Sun, Tang (2009), dark channel prior.
- Data: OpenStreetMap contributors (ODbL), Open-Meteo, Iowa Environmental Mesonet ASOS/METAR archive.

AI tools (Claude) were used to help write code and documents. All numbers in this README come from the code and data in this repo or from the cited sources.
