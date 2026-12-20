// Sadak Kavach AI API: the HTTP layer between the browser and Google AI (Gemini 3 Flash on Vertex AI, Chirp 3 HD).
// Mounted as Connect middleware by the `sadak-kavach-ai` plugin in vite.config.ts, so `npm run dev` and
// `npm run preview` both serve it. Secrets stay on the server: the browser only ever sees text and audio.
//
// Safety rule: the safe-speed NUMBER always comes from the deterministic engine (src/engine/safeSpeed.ts).
// Gemini only words the reason. Any Gemini answer that states a number the engine did not give is rejected,
// and every route has a rules-based fallback, so the app keeps working with no network or no credentials.
import { gemini as realGemini, chirpSpeak as realChirp, aiStats, geminiReady, voiceReady } from './googleai.mjs';

// Swappable for tests.
const deps = { gemini: realGemini, chirpSpeak: realChirp };
export function _setDeps(d) { Object.assign(deps, d); }

const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const words = (s, n) => { const w = String(s ?? '').trim().split(/\s+/).filter(Boolean); return w.length > n ? `${w.slice(0, n).join(' ').replace(/[,;:.]$/, '')}…` : w.join(' '); };
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

/** Every number in `text` must be one of `allowed` (rounded). Stops the model inventing a speed or distance. */
export function numbersOk(text, allowed) {
  const ok = new Set(allowed.filter((v) => Number.isFinite(v)).map((v) => Math.round(v)));
  // Devanagari digits → ASCII, then check every run of digits.
  const ascii = toAscii(text);
  return (ascii.match(/\d+(?:\.\d+)?/g) || []).every((n) => ok.has(Math.round(+n)) || ok.has(+n));
}

const toAscii = (t) => String(t).replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)));
export const hasNumber = (text, n) => (toAscii(text).match(/\d+/g) || []).some((x) => +x === Math.round(n));

// ---------------------------------------------------------------------------------------------- explain
const EXPLAIN_SYSTEM = `You word in-car safety advice for Sadak Kavach, an Indian road-safety assistant.
A deterministic physics engine has ALREADY computed the safe speed. You never change it, never suggest another speed,
and never mention any number that is not in the input. Write for a driver at speed: calm, short, plain words.
Return JSON: "driver" is one instruction of at most 12 words that includes the safe speed; "why" is one sentence
(at most 25 words) explaining the binding reason in everyday words. Write both in the requested language
(en = English, hi = Hindi in Devanagari). No emoji, no exclamation marks.`;

const EXPLAIN_SCHEMA = {
  type: 'object',
  properties: { driver: { type: 'string' }, why: { type: 'string' } },
  required: ['driver', 'why'],
};

export function explainFallback(state = {}) {
  const lang = state.lang === 'hi' ? 'hi' : 'en';
  const safe = Math.round(num(state.safeKmh, 0));
  const reason = state.bindingText || state.binding || '';
  const driver = lang === 'hi' ? (state.hi || `गति ${safe} किमी/घंटा रखें।`) : (state.en || `Keep to ${safe} km/h.`);
  const why = lang === 'hi'
    ? `इंजन ने सबसे सख़्त सीमा चुनी: ${reason || 'गति सीमा'}।`
    : `The engine picked the tightest limit: ${reason || 'the speed limit'}.`;
  return { driver: words(driver, 12), why: clip(why, 200), source: 'rules', safeKmh: safe };
}

const explainCache = new Map();
export async function explain(state = {}) {
  const fb = explainFallback(state);
  const lang = state.lang === 'hi' ? 'hi' : 'en';
  const safe = fb.safeKmh;
  const hazards = (Array.isArray(state.hazards) ? state.hazards : []).slice(0, 4).map((h) => ({
    kind: String(h.kind ?? ''), limitKmh: Math.round(num(h.limitKmh)), distM: Math.round(num(h.distM)), text: clip(h.en ?? h.text ?? '', 80),
  }));
  const vis = Math.round(num(state.visibilityM, 0));
  const speed = Math.round(num(state.speedKmh, 0));
  const key = JSON.stringify([lang, safe, state.binding, state.level, Math.round(vis / 10), hazards.map((h) => [h.kind, Math.round(h.distM / 50)])]);
  if (explainCache.has(key)) return { ...explainCache.get(key), cached: true };
  const user = JSON.stringify({
    language: lang, safeSpeedKmh: safe, currentSpeedKmh: speed, level: state.level, bindingConstraint: state.binding,
    bindingText: state.bindingText, visibilityM: vis, hazards,
  });
  try {
    const r = await deps.gemini({ system: EXPLAIN_SYSTEM, user, schema: EXPLAIN_SCHEMA, maxTokens: 2048, timeoutMs: 10000 });
    const driver = words(r.json?.driver, 12), why = clip(r.json?.why, 220);
    const allowed = [safe, speed, vis, ...hazards.flatMap((h) => [h.limitKmh, h.distM, Math.round(h.distM / 10) * 10]), 1, 2, 3];
    if (!driver || !why) throw new Error('empty');
    if (!numbersOk(driver, allowed) || !numbersOk(why, allowed)) throw new Error('model stated a number the engine did not give');
    if (!hasNumber(driver, safe)) throw new Error('driver line lost the safe speed');
    const out = { driver, why, source: 'gemini', model: r.model, ms: r.ms, safeKmh: safe };
    if (explainCache.size > 300) explainCache.delete(explainCache.keys().next().value);
    explainCache.set(key, out);
    return out;
  } catch (e) {
    return { ...fb, error: String(e.message || e) };
  }
}

// ------------------------------------------------------------------------------------------------ alert
const ALERT_SYSTEM = `You draft cell-broadcast (CAP 1.2) public alerts for an Indian highway control room.
A human operator reviews and approves every alert; you only draft. Use only facts in the input. Never invent
speeds, distances, places or casualties. Return JSON with: "en" (English, at most 160 characters), "hi" (Hindi in
Devanagari, at most 160 characters, same meaning), "headline" (English, at most 70 characters), "severity" (one of
Extreme, Severe, Moderate, Minor), "area" (a short area description taken from the input), and "instruction"
(English, at most 90 characters: what drivers should do). Plain words, no emoji.`;

const ALERT_SCHEMA = {
  type: 'object',
  properties: {
    en: { type: 'string' }, hi: { type: 'string' }, headline: { type: 'string' },
    severity: { type: 'string', enum: ['Extreme', 'Severe', 'Moderate', 'Minor'] },
    area: { type: 'string' }, instruction: { type: 'string' },
  },
  required: ['en', 'hi', 'headline', 'severity', 'area', 'instruction'],
};

export function alertFallback(inc = {}) {
  const minSafe = Math.round(num(inc.minSafeKmh, 75));
  const vis = Math.round(num(inc.minVisibilityM, 0));
  const area = clip(inc.area || 'Yamuna Expressway, Agra-bound, Mathura section', 100);
  const stopped = !!inc.stoppedTraffic;
  return {
    en: clip(`${stopped ? 'Stopped traffic and dense fog' : 'Dense fog'} on ${area.split(',')[0]}. ${vis ? `Visibility about ${vis} m. ` : ''}Keep below ${minSafe} km/h. Hazard lights on.`, 160),
    hi: clip(`${area.split(',')[0]}: घना कोहरा${stopped ? ', आगे ट्रैफ़िक रुका है' : ''}। गति ${minSafe} किमी/घंटा से कम रखें। हैज़र्ड लाइट जलाएँ।`, 160),
    headline: clip(inc.title || `${area.split(',')[0]}: dense fog`, 70),
    severity: stopped || minSafe <= 40 ? 'Severe' : 'Moderate',
    area,
    instruction: `Keep below ${minSafe} km/h and switch on hazard lights.`,
    source: 'rules',
  };
}

export async function alert(inc = {}) {
  const fb = alertFallback(inc);
  const facts = {
    title: clip(inc.title, 120), area: fb.area, minSafeKmh: Math.round(num(inc.minSafeKmh, 75)),
    minVisibilityM: Math.round(num(inc.minVisibilityM, 0)), stoppedTraffic: !!inc.stoppedTraffic,
    kmAffected: (Array.isArray(inc.kms) ? inc.kms : []).slice(0, 12).map((k) => ({ km: Math.round(num(k.km)), safeKmh: Math.round(num(k.safeKmh)), visibilityM: Math.round(num(k.visibilityM)), reason: clip(k.reason, 60) })),
    postedLimitKmh: 75,
  };
  try {
    const r = await deps.gemini({ system: ALERT_SYSTEM, user: JSON.stringify(facts), schema: ALERT_SCHEMA, maxTokens: 3072, timeoutMs: 12000 });
    const j = r.json || {};
    const allowed = [facts.minSafeKmh, facts.minVisibilityM, facts.postedLimitKmh, ...facts.kmAffected.flatMap((k) => [k.km, k.safeKmh, k.visibilityM]), 1, 2, 3, 112];
    const en = clip(j.en, 160), hi = clip(j.hi, 160);
    if (!en || !hi) throw new Error('empty');
    if (!numbersOk(`${en} ${hi} ${j.headline} ${j.instruction}`, allowed)) throw new Error('model stated a number not in the incident');
    return {
      en, hi, headline: clip(j.headline, 70), severity: ALERT_SCHEMA.properties.severity.enum.includes(j.severity) ? j.severity : fb.severity,
      area: clip(j.area || fb.area, 100), instruction: clip(j.instruction, 90), source: 'gemini', model: r.model, ms: r.ms,
    };
  } catch (e) {
    return { ...fb, error: String(e.message || e) };
  }
}

// -------------------------------------------------------------------------------------------------- ask
export const APP_FACTS = `Facts about Sadak Kavach (a hackathon prototype for the IIT Madras Road Safety Hackathon):
- It gives the driver ONE number: the survivable speed for this place, right now. A deterministic physics engine
  (src/engine/safeSpeed.ts) takes the minimum over independent constraints: stop within what you can see
  (visibility), curve speed sqrt(127*R*(e+f)), Safe-System speeds near people and animals, village zones, potholes,
  speed breakers, stopped traffic ahead, and the legal limit. Each constraint has a plain-language reason.
- Inputs: phone camera and GPS, a dash pod design (Raspberry Pi, camera, IMU, BME280, optional radar), roadside nodes
  (design only), connected reports, and a weather forecast. Visibility from several sources is fused conservatively.
- It advises by voice in English and Hindi. On EVs it could cap speed through regen (design). It never brakes for you.
- Stopped-traffic warning: vehicles up to 3 km behind a stop are told "Stopped traffic ahead".
- The control room (Ops screen) shows a km strip of the Yamuna Expressway and drafts a CAP 1.2 cell-broadcast alert
  for an authority to approve. India's cell broadcast (C-DOT with NDMA's SACHET) accepts CAP. The demo sends nothing.
- Case study: the 16 Dec 2025 fog pile-up on the Yamuna Expressway near Mathura. The archived forecast said 8.8-9.7 km
  visibility all night; local fog was far worse. Road sensing catches what forecasts miss.
- Screens: Start here (home, with a "Can you stop in time?" game), Replay, Drive (simulator with real OSM road
  geometry), Lab (pile-up simulation and Monte Carlo), Ops (control room), Device (phone as a sensor pod),
  Hardware (dash pod, roadside node, bill of materials about Rs 12,000), and a full-screen driver display.
- Honesty: traffic, hazards and sensors are simulated and labelled; hardware is a design, not built or tested.
- AI: Gemini 3 Flash on Vertex AI words the reasons and drafts alerts; Google Chirp 3 HD speaks the advice.
  AI never sets the speed number.
- Road-safety basics you may explain: stopping distance = reaction distance + braking distance; in fog, slow so you can
  stop within the distance you can see; use low beams and fog lamps, not high beams; keep a long gap; switch on hazard
  lights only when stopped or as the alert instructs; wear seat belts and helmets; call 112 in an emergency.`;

const ASK_SYSTEM = `You are Asha, a friendly road-safety engineer who guides visitors through the Sadak Kavach demo app.
Answer ONLY from the facts below and general road-safety basics listed there. If the question is outside them, or you
are not sure, set "inScope" to false and answer exactly "I don't know. I can answer questions about Sadak Kavach and
road safety." Never give medical, legal or financial advice. Never invent numbers, studies or features. Answer in the
language of the question (English or Hindi). At most 80 words, plain text, no markdown, no emoji.

${APP_FACTS}`;

const ASK_SCHEMA = { type: 'object', properties: { answer: { type: 'string' }, inScope: { type: 'boolean' } }, required: ['answer', 'inScope'] };

const FAQ = [
  [/speed|number|engine|calculat|गति/i, 'Sadak Kavach shows one number: the speed you can survive here, right now. The engine takes the lowest of several physics limits (visibility, curves, people, stopped traffic, the legal limit) and tells you which one is binding.'],
  [/fog|visib|कोहरा/i, 'In fog, drive slow enough to stop within the distance you can see. Sadak Kavach fuses roadside, camera and forecast visibility and keeps the most cautious reading.'],
  [/alert|cell|broadcast|cap|ops|control/i, 'The control room drafts a CAP 1.2 cell-broadcast alert for an authority to approve. The demo sends nothing.'],
  [/hardware|pod|sensor|node/i, 'The dash pod and roadside node are designs (Raspberry Pi, camera, IMU, BME280, optional radar). None has been built or tested.'],
];
export function askFallback(question = '') {
  const hit = FAQ.find(([re]) => re.test(question));
  return { answer: hit ? hit[1] : "I don't know. My AI link is offline right now, and I can only answer simple questions about Sadak Kavach.", inScope: !!hit, source: 'rules' };
}

export async function ask({ question = '', page = '' } = {}) {
  const q = clip(question, 400);
  if (!q) return { answer: 'Ask me anything about Sadak Kavach or driving in fog.', inScope: true, source: 'rules' };
  try {
    const r = await deps.gemini({ system: ASK_SYSTEM, user: `Screen the visitor is on: ${clip(page, 40) || 'home'}\nQuestion: ${q}`, schema: ASK_SCHEMA, maxTokens: 2048, timeoutMs: 10000, temperature: 0.3 });
    const answer = words(String(r.json?.answer ?? '').replace(/[*#`]/g, ''), 80);
    if (!answer) throw new Error('empty');
    return { answer, inScope: r.json?.inScope !== false, source: 'gemini', model: r.model, ms: r.ms };
  } catch (e) {
    return { ...askFallback(q), error: String(e.message || e) };
  }
}

// -------------------------------------------------------------------------------------------------- tts
const TTS_PER_MIN = 30;
const hits = new Map(); // ip -> { n, t0 }
export function rateOk(ip, now = Date.now()) {
  const h = hits.get(ip);
  if (!h || now - h.t0 > 60_000) { hits.set(ip, { n: 1, t0: now }); if (hits.size > 5000) hits.clear(); return true; }
  h.n++;
  return h.n <= TTS_PER_MIN;
}

export async function tts({ text = '', lang = 'en' } = {}) {
  const t = String(text).replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) throw Object.assign(new Error('no text'), { status: 400 });
  const started = Date.now();
  const buf = await deps.chirpSpeak(t, lang === 'hi' ? 'hi' : 'en', 'Kore');
  return { buf, ms: Date.now() - started };
}

// ------------------------------------------------------------------------------------------- middleware
function readJson(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('bad JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}
const send = (res, status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };

/** Connect middleware for /api/*. */
export function aiMiddleware() {
  return async (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    if (!url.startsWith('/api/')) return next();
    try {
      // Google Maps browser key (public by design, HTTP-referrer restricted in the Cloud console).
      if (req.method === 'GET' && url === '/api/maps') return send(res, 200, { key: process.env.GOOGLE_MAPS_BROWSER_KEY || process.env.VITE_GOOGLE_MAPS_KEY || '' });
      if (req.method === 'GET' && url === '/api/ai/status') return send(res, 200, { ...aiStats(), gemini: geminiReady(), chirp: voiceReady() });
      if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
      const body = await readJson(req);
      if (url === '/api/ai/explain') return send(res, 200, await explain(body.state || {}));
      if (url === '/api/ai/alert') return send(res, 200, await alert(body.incident || {}));
      if (url === '/api/ai/ask') return send(res, 200, await ask({ question: body.question, page: body.page }));
      if (url === '/api/tts') {
        const ip = req.socket?.remoteAddress || 'x';
        if (!rateOk(ip)) return send(res, 429, { error: 'Too many voice requests. Using the browser voice.' });
        if (!voiceReady()) return send(res, 503, { error: 'Chirp 3 not configured' });
        const { buf, ms } = await tts(body);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', String(buf.length));
        res.setHeader('X-Voice', 'Google Chirp 3 HD');
        res.setHeader('X-AI-Ms', String(ms));
        res.setHeader('Cache-Control', 'no-store');
        return res.end(buf);
      }
      return send(res, 404, { error: 'unknown API route' });
    } catch (e) {
      return send(res, e.status || 502, { error: String(e.message || e) });
    }
  };
}
