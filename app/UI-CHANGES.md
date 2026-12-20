# Redesign "night road, calm cockpit" + road-journey guide: 20 Dec 2026, ~19:40–20:05 IST

Direction A from `../../DESIGN-INSPIRATION-2.md`. Backups of every changed file: `kohra-kavach/_backup-redesign/`.

## Look
- **Fonts self-hosted** (`public/fonts/fonts.css`, linked from `index.html`); the Google Fonts `<link>`s are gone. Space Grotesk display, Inter UI, JetBrains Mono / tabular numbers. Hindi falls back to the system Devanagari font (Nirmala UI / Mangal).
- **Palette:** asphalt #0B0F14, panel #141B24, line #243040, fog white #E8EEF4, amber #F2A900 (safe-speed number only; caution text/cards now orange #FF9F43), hazard red #FF4D4F, safe teal #2DD4BF, AI violet #A78BFA. Glass cards, blurred top bar. All in the "REDESIGN" block at the end of `src/index.css`.
- **Roundel:** one big Space Grotesk number (amber) in a thin red ring on a dark disc. The old flashing/scaling "over" state is now a 200 ms colour fade only. `#/cluster` number is larger (up to 460 px).
- **Blender renders** (`public/img/3d/`): Home hero = `sk-flythrough.mp4` full-bleed loop (poster `sk-fog-highway.jpg`; `hero-fog-road.jpg` when reduced motion is on) with a giant headline and tick-up stats; Home "How it works" and Hardware "Where the pieces sit" = `sk-corridor-diorama.jpg` in `Render3D`; Hardware top = `sk-hardware.jpg` product shot with callouts ("Roadside visibility node: solar, forward-scatter sensor, status LED", "Dash pod: camera + amber display") and "Design · untested"; Ops header strip = diorama. `RENDER_CAPTION` = "3D render of the design (Blender)". No "AI-generated" captions.
- **New components** (`src/components/Fx.tsx`): `CountUp` (Home stats), `FogBand` (Home demo, Drive, Lab, Ops segment), `StopRibbon` (Drive left column, under the Home game with the round-1 physics).
- **Ops:** alert rail cards with a severity chip and a "Simulated" tag, glowing left edge; glass legend/km strip; map segments teal/amber/red with a blurred glow layer (`km-glow`). maplibre and the 3D fill-extrusion are unchanged otherwise.
- **AI marks** (`src/components/Ai.tsx`): violet 4-point sparkle with a faint 2-star cluster, `AiCluster` in AI card corners, violet hairline, label "Gemini". Small stars twinkle only off driver screens; static on `#/cluster`, `#/device`, the Drive driver column.

## Road-journey guide (`src/components/RoadJourney.tsx`, store `src/lib/journey.ts`)
- A road with five clickable stops (Mathura 2025, Try the drive, The evidence, Control room, The hardware), each with a one-line caption. The car and Asha (`AshaSvg`, now exported from `characters/Characters.tsx`) drive to the current page's stop on route change.
- Motion: fog rolling over the Mathura stretch, roadside sign 75 → 35 when the car is in the fog, brake lights, a "Stopped traffic ahead" bus, a "Gemini explains" sparkle by the sign, a travelling safe-speed chip.
- Reacts to real outcomes: `StopGame` and `Drive` call `emitJourney()`; the strip shows a green check or a red flash with the outcome text for 6 s (game attract rounds are marked "(demo)").
- Placement: Home (big, with the fly-through clip behind it; tours the stops by itself while on screen), compact under the step strip on Replay, Lab, Ops and Hardware. **Never on `#/drive`, `#/device`, `#/cluster`.** Reduced motion: static positions, no animation.

## Checks
- `npx vitest run` 31/31; `npm run build` clean. No console errors on Home, Ops, Hardware, Lab, Replay, Device, Drive (`?sc=yamuna-fog&at=2600&assist=advise`), Cluster at 1440×900 and 375×812 (headless Chrome).

---

# Real Google AI: 20 Dec 2026, night (Gemini 3 Flash + Chirp 3 HD)

Backups of every changed file: `kohra-kavach/_backup-ai/` (the root README is `_backup-ai/ROOT-README.md`). Architecture write-up: `../docs/ARCHITECTURE.md`.

## The rule
The safe-speed **number** always comes from the deterministic engine (`src/engine/safeSpeed.ts`). Gemini only words the reason, drafts alert text and answers questions; the server rejects any AI text that states a number the engine did not give, and the browser never reads a number from an AI response. Every call has a timeout and a rules-based fallback.

## Server (`server/aiApi.mjs`, mounted by the `sadak-kavach-ai` plugin in `vite.config.ts`, dev and preview)
- `POST /api/ai/explain`, `POST /api/ai/alert`, `POST /api/ai/ask`, `POST /api/tts`, `GET /api/ai/status`. Details and limits in `../docs/ARCHITECTURE.md`.
- `app/.env` is loaded on the server only. Nothing is `VITE_`-prefixed; the built `dist/` contains no key (checked by grep).
- `npm run ai:live` (`scripts/ai-live.mjs`): one live call each, prints model, ms and output, never keys.

## UI
- **Header pill** "AI live · Gemini 3 Flash · Chirp 3" (grey "AI offline · rules engine" when unavailable). Hidden text below 760 px.
- **Voice = Google Chirp 3.** `speak()` in `src/lib/i18n.ts` now fetches `/api/tts` (Chirp 3 HD, en-IN / hi-IN Kore) and plays the MP3; it falls back to the browser voice. This covers every place the app speaks: Drive, `#/cluster`, `#/device`, the game and the voice-on test line. The voice controls say "Voice: Google Chirp 3" (or "Voice: browser").
- **Drive:** "Why, in words" under the driver display: the Gemini-worded line and reason next to the engine's number (static star).
- **Lab:** the same, for the engine's number at the chosen fog with a stopped queue 400 m ahead.
- **Ops:** "Draft cell-broadcast alert" shows the template at once, then Gemini's EN + HI text (with counts out of 160), severity and area; the CAP XML takes the Gemini text and an `<instruction>`. Still "Exercise · not sent"; a human approves.
- **Ask Asha:** a card on Home (with three sample questions) and an "Ask Asha" button in Asha's bubble on Replay, Lab, Ops and Hardware (not on Drive).
- **AI stars:** a 4-point sparkle plus "Gemini" on every AI-produced element; "Rules engine" when the fallback was used. Twinkle only on Home, Ops, Lab and Hardware. **Driver-facing screens (`#/cluster`, `#/device`, the driver column of `#/drive`) get a static star, no animation, no characters**, enforced in CSS as well. `prefers-reduced-motion` stops the twinkle.
- **Removed** every "Illustration (AI-generated)…" caption: the Home hero caption, the Home "How it works" figcaption, the "Photos on this page are AI-generated illustrations" sentence, and the Hardware figcaption (it keeps "Roadside nodes are a design; none has been built or tested."). Alt text and the Simulated / Design · untested labels are unchanged. `Render3D.tsx` and the `.r3d*` CSS were not touched (the AI CSS block sits just above them).
- **Hardware architecture SVG** now has a second row: the realtime relay (4 Hz ticks) and the AI layer (Gemini 3 Flash, Chirp 3 HD, timeouts and fallbacks, "never sets the number").

## Tests
- `npx vitest run`: **31/31** (10 new: `server/__tests__/aiApi.test.mjs` for explain/alert/ask fallbacks, the wrong-number rejection, the 12-word cap, Devanagari digits, the TTS rate limit and the 503 when Chirp is off; `src/lib/__tests__/ai.test.ts` for the browser fallbacks with fetch failing, and that the number is never taken from the AI).
- `npm run build`: clean.

## Not done / notes
- The user's dev server on 5173 must be restarted to serve `/api/*` (plugins load at start). Until then the pill there reads "AI offline · rules engine" and everything falls back.
- Gemini sometimes writes a number as a word ("forty meters"); the number check only covers digits.
- Gemini latency is 3–7 s, so on Drive the template shows first and the Gemini wording replaces it when it matches what the engine still shows.
- Hindi AI text needs a native-speaker check.

---

# Characters and game: 20 Dec 2026, evening

Hand-built SVG, CSS and `<canvas>` only. No npm packages, no external images, no copied characters. Backups of every file changed are in `kohra-kavach/_backup-chars/` (outside `app/`).

## Safety rule: no characters on a driver display
Characters and game elements are **never** shown on a driver-facing screen: `#/cluster`, `#/device`, or the driver display on `#/drive`. A driver display must stay free of distraction. In code: `GuideBuddy` is not rendered on `#/device` (`App.tsx`), `#/cluster` has its own shell with no characters, and on `#/drive` the guide sits bottom-left, away from the driver-display column, and is not shown at all below 900 px wide, where the layout stacks.

## What was added
- **Home `#/`: "Can you stop in time?" game** (`src/components/characters/StopGame.tsx`, art in `gameArt.ts`, logic in `gameLogic.ts`).
  - Side-view night scene on an expressway: a cartoon hatchback with a visible driver (her face changes: calm, alarmed, relieved, "oops"), a stopped bus with blinking hazards hidden in fog, street lamps, a posted 80 sign, a cow resting on the verge, a roadside node (design) and a message board.
  - Fog is a wall at the 40 m visibility edge. The bus's hazard and tail lights glow through the fog before its body appears. The headlight beam lights the fog.
  - Round 1, "Without Sadak Kavach": no warning; the bus appears at 40 m. Round 2, "With Sadak Kavach": the roadside node sees the stopped bus, data packets travel to the message board and the car, the board shows "BUS STOPPED AHEAD · N", the in-car red-ring roundel appears with the safe speed, and a text cue (and voice, if voice is on and the user has tapped the page) says "Stopped bus ahead. Slow to N."
  - Controls: hold Space or ↓, or press and hold the red on-screen button (96×60 px; 80×56 px on phones). Pointer capture keeps the brake on while the finger is down.
  - Numbers are honest: the safe speed in round 2 is computed by the app's real engine (`computeAdvisory` in `src/engine/safeSpeed.ts`) with 40 m fog and a stopped-traffic hazard from a roadside source. Physics: 1.5 s reaction and 6 m/s² braking for the demo driver, 3 m/s² when it slows to the sign. With those, round 1 ends "Would have hit at 73–74 km/h" and round 2 "Stopped 34 m short".
  - Labelled "Game · simulated, not real data" on the stage, with the assumptions written under it.
  - **Attract mode:** when idle it plays both rounds by itself, labelled "Demo playing", and loops. Pressing Space/↓ or the button while the game is on screen switches to player mode. It pauses when scrolled off screen.
  - **`#/?play=auto`:** runs both rounds automatically, scrolls the game into view, and keeps running even if off screen. Sequence: intro 2.6 s → round 1 about 12 s → result 3.8 s → intro 2.6 s → round 2 about 20 s → result 3.8 s → summary 7 s, then it loops. About 52 s per loop.
  - Scales to the container (12:5 on laptops, 7:6 on phones); device pixel ratio capped at 1.5.
- **Tour guide "Asha", a road-safety engineer** (`GuideBuddy` in `src/components/characters/Characters.tsx`, rendered from `App.tsx`).
  - Original SVG character: white hard hat, hi-vis vest, tablet showing a roundel. She breathes and blinks (CSS), and waves or points.
  - Shown on `#/replay`, `#/drive` (wide screens only), `#/lab`, `#/ops` and `#/hardware`, in the bottom-left corner, with a one-line tip in English or Hindi (follows the language picker).
  - On `#/drive` and `#/ops` she points, and the key control gets a pulsing amber outline for 9 s ("Run without help", the km strip).
  - The tip folds away after 16 s (10 s on phones); tap Asha to see it again. The × dismisses her for good (`localStorage` key `sk.buddy` = `off`; delete it to bring her back).
- **Home, "How it works" animation** (`HowStrip`): a sensor pole blinks and pings, data packets travel to the engine roundel, and a truck driver behind the stop gets a "35 · Stopped traffic" bubble, slows and stops before a car with hazards in the fog. Labelled as an illustration.
- **`#/ops`: traffic on the km strip** (`KmTraffic`): five small vehicles drive along the strip; each moves at a speed proportional to the safe speed of the km it is in, so they visibly slow in fog and at the stopped queue.
- **`#/hardware`: technician** (`Technician`): a technician on a ladder fits a roadside node, wrench moving, LED blinking, captioned "Design only. Not built or tested." under the DESIGN · UNTESTED roadside-node card.
- **Fix:** `DriverEye` no longer throws "addColorStop … non-finite" when its canvas has zero size (hidden or not laid out yet).

## Motion and performance
- `prefers-reduced-motion`: CSS animations stop (existing global rule), the strip vehicles stand still, `HowStrip` drops its SMIL packets, and the game draws one still frame of round 2 with a "Play" button instead of auto-playing.
- The game draws at display refresh with the canvas capped at 1.5× pixel ratio and pauses when off screen (except in `?play=auto`). Nothing needs a user gesture to start except speech.

## Tests and checks
- `npx vitest run`: **21/21** (6 new tests in `src/components/__tests__/stopGame.test.ts`: stopping distance, impact speed, round 1 hits, round 2 stops short, the engine's safe speed falls as the bus gets closer, holding the brake always stops).
- `npm run build`: clean (the existing chunk-size notes only).
- Checked in the in-app browser on port 5174 at 1366×768 and 375×812: `#/?play=auto` both rounds and summary, player mode via key and button, `#/ops`, `#/hardware`, `#/drive`. No horizontal scroll at 375 px. No console errors from the new code.

## Not done
- Reduced-motion was checked by reading the code paths, not by emulating the media query in the browser.
- The cow is scenery; there is no cow-crossing or pothole round.
- No sound effects (only the existing speech voice, which needs a tap first).
- Hindi tips for Asha need a native-speaker check.
- No mini-characters on the six numbered "Start here" steps; the animation is the single "How it works" strip.

---

# UI rebuild: 20 Dec 2026, evening ("a road sign, not a dashboard")

Follows `project/REBUILD-BRIEF.md` and the design canvas (`Main`, `SK-Driver`, `SK-Ops`, `Picks`). The earlier notes from this morning are kept below.

Status at hand-off: `npx vitest run` passes **15/15** (12 engine tests + 3 new driver-display tests in `src/components/__tests__/sign.test.ts`). `npm run build` (tsc + vite) is clean. No route or URL parameter was removed or renamed: `#/`, `#/replay`, `#/drive?sc=…&at=…&assist=…`, `#/lab`, `#/ops`, `#/device`, `#/hardware`, `#/cluster`. No npm packages added.

Backup of the pre-rebuild code: `kohra-kavach/_backup-rebuild/` (outside `app/`, so vitest does not scan it).

## What was rebuilt
- **Visual language (`src/index.css`, fully rewritten).**
  - Asphalt #111315, panel #1E2226, sign red #D7261E, fog amber #F5A800, NH green #1F7A4D.
  - Inter with tabular numerals, plus Noto Sans Devanagari for Hindi. Both load through a Google Fonts `<link>` in `index.html`, with system fallbacks (Nirmala UI, Mangal, Segoe UI).
  - Removed: Rajdhani and Space Grotesk, the radial page gradient, gradient cards, glow shadows, the pulse glow, the backdrop blur, emoji hazard icons, the map glow layer and the rainbow bar on the dash pod.
  - Hairline borders on an 8 px grid; primary buttons are sign-white.
- **Shared parts (`src/components/Sign.tsx`, new).**
  - `Roundel`: the Indian speed-limit sign. When the driver is more than 3 km/h over the safe speed, the sign itself flashes red and grows (Polestar/Tesla). There is no banner.
  - `Label`: the honesty labels REAL DATA, LIVE, SIMULATED (dashed), DESIGN · UNTESTED. They use neutral colours and never alarm red. The old `.tag.real` and `.tag.sim` classes render the same way.
  - Inline SVG icons for every hazard, the red hazard triangle and a roundel brand mark.
  - `DriverDisplay`, following `SK-Driver.dc.html`. From top to bottom:
    - the roundel hero;
    - the cause line in the chosen language, with the other language under it;
    - "Your speed" and the gap ("Slow down by N"), with a bar;
    - **one** alert card (cause plus action plus source);
    - the per-limit chips;
    - the voice toggle.
  - `useDemoDrive`: runs the real simulator and engine in the page (Yamuna fog scenario, driver follows the advice) and loops. Nothing is sent over the relay.
- **Driver display `#/cluster`.**
  - It no longer opens on an empty "waiting" card.
  - With nothing connected, it runs the in-page demo drive, labelled SIMULATED DRIVE, with "Stop demo" and "Open the Drive simulator".
  - When the simulator or a pod sends ticks, it switches to LIVE · <source> and mirrors them. This was checked with a second tab running `#/drive`.
  - If the feed stops, it keeps the last known state, labelled "Last known · simulated", with a "Start demo drive" button.
  - Layout: two columns on a laptop or tablet in landscape, the phone layout below 900 px.
- **Control room `#/ops`**, following `SK-Ops.dc.html`.
  - Top bar with REAL ROAD GEOMETRY, SIMULATED SENSORS and "Operator: demo account".
  - Left rail: severity tiers (CRITICAL / CAUTION / INFO, from the simulated network), then the live feed.
  - Centre: the map, with the legend and the km strip overlaid at the bottom. The strip shows 16 km at a time (6 on phones, so each cell is at least 44 px), with ‹ › paging.
  - Right: segment detail with a roundel, fusion weights, the roadside-sign preview and "Draft cell-broadcast alert", plus "Drafts only. Nothing is sent to phones or signs from this demo."
  - The CAP modal is labelled "Status Exercise · not sent" and now closes with Escape.
  - The km holding the simulated stopped queue is marked critical (red).
- **3D control-room map** (MapLibre only, no new packages).
  - Opens pitched at 55° with a 2D/3D toggle.
  - Translucent `fill-extrusion` fog walls over every km with a reduced safe speed: amber, or red for the queue. A taller wall means a lower safe speed.
  - A red extruded block marks the stopped bus.
  - Selecting an alert, a strip cell, a map segment or a wall flies to it.
  - Under `prefers-reduced-motion` the camera moves have zero duration.
- **Driver's-eye view (`src/components/DriverEye.tsx`, new).** A hand-written 2D-canvas perspective road.
  - Lane dashes, reflector posts and street lights (on lit roads) scroll with speed; the lamp glows spread in the fog.
  - Fog density follows the simulator's true visibility.
  - The car stopped behind the bus, and then the bus, come out of the fog with tail lights that carry further than the bodies.
  - The roundel is overlaid, and the view is labelled "Simulation".
  - It draws at about 30 fps with device pixel ratio capped at 1.5, and at 2 fps with no motion under reduced motion.
  - It is used on `#/drive` (a "Top view / Driver's view" toggle on the road panel; the default stays Top view) and in the home page's "From the driver's seat" section.
- **Home `#/`.**
  - The KPI-tile grid is gone.
  - Hero: the AI illustration `img/hero-fog-road.jpg` under a dark scrim, the headline and CTAs, and the live roundel demo (`DriverDisplay` running the demo drive). The caption reads "Illustration (AI-generated), not a photo of a real event".
  - The 14,617 figure (MoRTH 2023, Table 3.8), Mathura's 13 deaths (news reports), the 8.8–9.7 km forecast and the simulated 10.2 → 0.7 result are now one paragraph with their sources.
  - "From the driver's seat" (the live driver's-eye view), then "How it works" with `img/sensor-diorama.jpg` and the same AI caption, and the DESIGN · UNTESTED label.
  - The 6-step path is a clean numbered list.
- **Step strip:** slimmer, as a full-width bar under the header: "Step N of 6 · title", what you see, what to do, and Back / Next.
- **Drive `#/drive`.**
  - The right column uses the new `DriverDisplay` in place of the old arc gauge.
  - It still opens paused on "Run without help", and the run buttons are above the fold at 1366×768.
  - Scenario labels use the label component.
  - The outcome and start overlays are restyled.
- **Device `#/device`:** `DriverDisplay` with the LIVE SENSORS label; the start card has LIVE and HAZE INDEX UNCALIBRATED labels.
- **Hardware `#/hardware`:** DESIGN · UNTESTED labels on the dash pod and the roadside node, and the diorama figure with the AI caption ("Roadside nodes are a design; none has been built or tested").
- **Replay and Lab:** the new palette (canvas colours re-mapped) and label component; the content is unchanged.
- The language picker and voice toggle are kept everywhere; English is still the default. The manifest and theme colour are now #111315.

## Checked in the browser (port 5174, in-app browser)
- **1366×768:** `#/`, `#/replay`, `#/drive` (including the driver's view and a deep link with `at=` and `assist=`), `#/lab`, `#/ops` (3D walls, flyTo, CAP modal), `#/device`, `#/hardware`, `#/cluster` (demo, English and Hindi, live mirroring from a second tab).
- **375×812:** every route was checked by script.
  - No horizontal page scroll; `scrollWidth` is 375 on every route.
  - Every button, select and link-button is at least 44 px high and wide. The only smaller items are inline text links and MapLibre's own attribution control.
  - Screenshots were taken of `#/cluster`, `#/`, `#/drive` and `#/ops`.
- **Console:** no errors on any route. The only messages are Vite's fast-refresh notices.

## Not done
- No other screen got a driver's-eye view; it is on `#/drive` (toggle) and the home page only.
- On `#/ops`, the INFO and CRITICAL alerts are derived from the simulated network state; they have no real timestamps. The live feed has real clock times.
- The driver's-eye view is a stylised canvas drawing, not a 3D engine. It draws only stopped vehicles (no pedestrians or cattle) and does not follow the road's curves.
- The animation was only partly reviewed: the in-app browser throttles background tabs, so the demo drives ran slowly while being checked. The geometry and the fog maths were checked in the browser.
- Lab and Replay keep their old layouts, only restyled; they were not redesigned against a mock-up because none exists for them.
- Hindi strings added in the rebuild ("यहाँ सुरक्षित गति", "रास्ता साफ़ · सीमा", "सामान्य गति सीमा लागू") need a native-speaker check.

---

# UI changes: 20 Dec 2026

Status at the hard stop (11:32 IST): `npm test` passes (12/12) and `npm run build` (tsc + vite) is clean. No route was removed or renamed. The video-script URLs still work: `#/drive?sc=…&at=…&assist=…`, `#/replay`, `#/lab`, `#/ops`, `#/device`, `#/cluster`.

Test count: 12 tests. An earlier "24" was double-counted because vitest also ran the temporary `src.bak-20dec/` copy, which has since been deleted.

## Done

### Forecast wording (Codex lead #5)
The archived forecast was 9,740 m from 20:00 to 04:00, then 8,800–8,820 m. These places now say "8.8–9.7 km all night":
- the Drive scenario subtitle
- the Drive visibility-fusion note
- the Overview stat
- the step-1 strip
- the Hardware table

The Replay card is computed from the data at 04:00 (9,740 m) and is unchanged.

### Codex leads
- **#1 Stopping gap (confirmed and fixed).** The gap was measured to the bus, the first stalled hazard in the list. But a car is stopped 9 m behind the bus, so the car is the real obstacle.
  - The new `nearestStalledGap()` in `src/sim/world.ts` measures to the nearest stalled vehicle ahead.
  - It is used by the Drive overlay and by `scripts/run-scenarios.ts`. That script has been re-run, and `public/data/scenario-results.json` has a new `stoppedShortOf` column.
  - Yamuna fog with advise or limiter: the car stops **4 m short of the car stopped behind the bus**, not "13 m short of the bus".
  - No physics changed.
- **#4 Wording (fixed).** The Overview stat and the Lab chart now say "average vehicles involved per simulated incident; runs with no crash count as zero". The numbers are unchanged.
- **#6 Autoplay (fixed).**
  - `#/drive` with no `assist=` in the URL now starts on "Run without help", paused, with a prompt over the road.
  - Deep links that carry `assist=` (the video URLs) still autoplay as before.
  - The two run buttons sit above the road on every screen size.

### Language and voice
- English (en-IN) is the default.
- The header has a language picker (English, हिन्दी) and a voice on/off toggle. Both are saved in localStorage (`sk.lang`, `sk.voice`).
- The picker switches both the on-screen advisory (caption and "why this speed" list) and the spoken voice. The existing Hindi advisory lines from the engine are used unchanged.
- Speech starts only after a user gesture. Turning voice on speaks a confirmation line, which also unlocks speech on iOS.
- Strings live in `src/lib/i18n.ts`. No dependency was added.
- The same picker and toggle appear on `#/device` and on the full-screen `#/cluster`, which used to have their own toggles. `#/device` used to default to Hindi with voice on; it now follows the global setting.

### Guided path
The Overview is now a "Start here" path with numbered steps. Every step screen has a strip at the top: "Step N of 6", what you are looking at, what to do, and Back / Next.

| Step | Title | Route |
|---|---|---|
| 1 | See the problem | `#/replay` |
| 2 | Try it | `#/drive?sc=yamuna-fog` |
| 3 | The evidence | `#/lab` |
| 4 | The control room | `#/ops` |
| 5 | Use your phone as the sensor | `#/device` |
| 6 | Hardware and what works today | `#/hardware` |

The driver display, `#/cluster`, is linked from the Overview, the Drive screen, the phone pod and the menu.

### Drive simulator
- **Primary action:** big buttons for "1 · Run without help" and "2 · Run with Sadak Kavach".
- **Advanced panel:** assist mode (including the EV limiter), fog, night, rain, sensors, simulation speed and zoom are in a collapsible "Advanced controls" panel.
- **Outcome overlay:** it tells you what to do next. After a crash with no help, it offers "Run with Sadak Kavach". After a safe stop, it points to the Lab.
- **Labels:** numbers carry units, and the hazard limits show km/h.

### Layout and mobile
- **Navigation:** shortened nav on wide screens. Below 1240 px wide, a menu button opens a full-width list of screens.
- **375×812 check:** every route was checked by script at this size. There is no horizontal page scroll. Wide tables scroll inside their own box. Every app tap target is at least 44 px; the only smaller targets are MapLibre's own attribution links.
- **Stacking:** on phones the Drive screen stacks as road → gauge → telemetry → scenario → advanced. On `#/device`, the Start card comes first and then the gauge.
- **Driver display:** `#/cluster` stacks vertically on phones and sizes the gauge to the screen. It now has a "Back to the app" button.
- **Honesty labels:** all kept ("simulated", "uncalibrated", "real archived data", failure cases). The source line for 14,617 now reads "MoRTH, Road Accidents in India 2023, Table 3.8". The footer credits "Team Stormbreakers (solo entry)".

### Installable PWA
- **Manifest:** `public/manifest.webmanifest`
  - name "Sadak Kavach", `display: standalone`, theme and background `#0b0f14`
  - icons: 192 and 512 PNG, maskable 192 and 512, plus the SVG
  - shortcuts to `#/device` and `#/cluster`
- **Icons:** in `public/icons/`, generated by `node scripts/make-icons.mjs` (Node built-ins only: zlib PNG encoder plus a small rasteriser of the favicon shapes). This also makes `apple-touch-icon.png` (180 px).
- **Service worker:** `public/sw.js`
  - Cache-first for the app shell (index.html, hashed `assets/`, icons, manifest) and for `data/*.json` and `data/*.csv`.
  - Network-first, with cache fallback, for other same-origin GETs.
  - Cross-origin requests and `/relay` are not touched.
  - Registered only when `import.meta.env.PROD`, so it does not affect HMR.
- **`index.html`:** manifest link, theme-color, apple-touch-icon and the Apple standalone meta tags.

## How to install on a phone
1. On the laptop, run `npm run dev:https`. For a built copy, run `npm run build`, then `npx cross-env HTTPS=1 vite preview`; this has not been tried. Or serve `dist/` from any HTTPS host.
2. On a phone on the same Wi-Fi, open the "Network" URL that Vite prints and accept the self-signed certificate warning.
3. Install:
   - **Android Chrome:** ⋮ menu → Install app (or Add to Home screen).
   - **iPhone Safari:** Share → Add to Home Screen.
4. Long-press the installed icon for the shortcuts to "Phone sensor pod" and "Driver display".

## Strings that need native-speaker review (Hindi)
All in `src/lib/i18n.ts`:
- आवाज़ चालू (Voice on)
- आवाज़ बंद (Voice off)
- आवाज़ चालू है। सुरक्षित गति की चेतावनी बोली जाएगी। (Voice on. Safe speed alerts will be spoken.)
- भाषा (Language)
- आगे कोई ख़तरा नहीं। (No hazards in range.)

The advisory lines themselves come from `src/engine/safeSpeed.ts` and are unchanged. They should get the same review.

## Not done / known limits
- **Service worker not verified in a browser.** The in-app browser pane refuses every service-worker script fetch (the request never reaches the server). The SW logic was checked with a Node harness using mocked `caches` and `fetch`: shell and data are served cache-first, other files network-first, and the app works offline after the first visit. It still needs a check in desktop Chrome: DevTools → Application → Manifest and Service workers.
- **Pre-existing production-build bug: the control-room map.** MapLibre's worker file (`maplibre-gl-worker.mjs`) is not emitted by `vite build`, so on `npm run preview` or `dist/` the map in `#/ops` fails ("Worker failed to load"). It works on the dev server, which is what the demo and video use. Not fixed in this window.
- **No Hindi voice installed on this PC.** Only en-IN voices were found. In Hindi, speech falls back to the OS default voice with `lang=hi-IN`, which may read Devanagari badly. Android phones usually have a Hindi voice.
- **Scope added mid-morning, not started (stopped at the deadline):**
  - full visual redesign
  - demo sign-in for roles
  - the unified badge system (REAL DATA / LIVE / SIMULATED / …)
  - "join from another device" panel with the LAN URL and presence
  - 3D views
- **No first-visit tour overlay.** The step strip covers the guidance instead.
- **Out of my scope.** `README.md`, the deck and the video script still say "13 m short of the bus" and "vehicles per pile-up". The coordinator owns those files.
