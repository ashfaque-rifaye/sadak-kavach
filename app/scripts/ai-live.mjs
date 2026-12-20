// Live check of the AI layer: calls Gemini (explain, alert, ask) and Chirp 3 (TTS) once each and prints
// model, latency and output. Never prints keys. Run: npm run ai:live
import { fileURLToPath } from 'node:url';
import { loadEnv, aiStats } from '../server/googleai.mjs';
import { explain, alert, ask, tts } from '../server/aiApi.mjs';

loadEnv(fileURLToPath(new URL('../.env', import.meta.url)));
const line = (k, r) => console.log(`\n== ${k}: source=${r.source}${r.model ? ` model=${r.model}` : ''}${r.ms != null ? ` ${r.ms} ms` : ''}${r.error ? ` (fallback reason: ${r.error})` : ''}`);

const st = aiStats();
console.log('status:', JSON.stringify({ gemini: st.gemini, chirp: st.chirp, model: st.model, project: st.project }));

const state = { lang: 'en', safeKmh: 35, speedKmh: 72, level: 'critical', binding: 'stoppedTraffic', bindingText: 'Stopped traffic in 420 m',
  visibilityM: 40, hazards: [{ kind: 'stoppedTraffic', limitKmh: 35, distM: 420, en: 'Stopped traffic in 420 m' }, { kind: 'visibility', limitKmh: 45, distM: 0, en: 'Fog: visibility 40 m' }] };
let r = await explain(state); line('explain (en)', r); console.log(`   driver: ${r.driver}\n   why:    ${r.why}\n   engine safe speed (unchanged): ${r.safeKmh}`);
r = await explain({ ...state, lang: 'hi' }); line('explain (hi)', r); console.log(`   driver: ${r.driver}\n   why:    ${r.why}`);

r = await alert({ title: 'Yamuna Expressway: dense fog, stopped traffic ahead', area: 'Yamuna Expressway, Agra-bound, Mathura section', minSafeKmh: 35, minVisibilityM: 40, stoppedTraffic: true,
  kms: [{ km: 118, safeKmh: 45, visibilityM: 60, reason: 'Fog' }, { km: 119, safeKmh: 35, visibilityM: 40, reason: 'Stopped traffic' }] });
line('alert', r); console.log(`   severity: ${r.severity} | area: ${r.area}\n   headline: ${r.headline}\n   en (${r.en.length}): ${r.en}\n   hi (${r.hi.length}): ${r.hi}\n   instruction: ${r.instruction}`);

r = await ask({ question: 'Why does the speed drop to 35 in fog?', page: 'drive' }); line('ask (in scope)', r); console.log(`   ${r.answer}`);
r = await ask({ question: 'Who will win the cricket world cup?', page: 'home' }); line('ask (out of scope)', r); console.log(`   inScope=${r.inScope}: ${r.answer}`);

try { const t = await tts({ text: 'Stopped traffic ahead. Slow to 35.', lang: 'en' }); console.log(`\n== tts (Chirp 3 HD, en-IN Kore): ${t.buf.length} bytes audio/mpeg, ${t.ms} ms`); }
catch (e) { console.log(`\n== tts failed: ${e.message}`); }
try { const t = await tts({ text: 'आगे ट्रैफ़िक रुका है। गति 35 करें।', lang: 'hi' }); console.log(`== tts (Chirp 3 HD, hi-IN Kore): ${t.buf.length} bytes audio/mpeg, ${t.ms} ms`); }
catch (e) { console.log(`== tts (hi) failed: ${e.message}`); }
