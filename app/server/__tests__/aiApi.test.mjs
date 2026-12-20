// Fallback and safety paths of the AI API. No network: Gemini and Chirp are replaced with stubs.
import { describe, it, expect, beforeEach } from 'vitest';
import { _setDeps, explain, alert, ask, numbersOk, rateOk, aiMiddleware } from '../aiApi.mjs';

const state = { lang: 'en', safeKmh: 35, speedKmh: 72, level: 'critical', binding: 'stoppedTraffic', bindingText: 'Stopped traffic in 420 m',
  visibilityM: 40, en: 'Stopped traffic ahead. Slow to 35.', hi: 'आगे ट्रैफ़िक रुका है। 35 करें।', hazards: [{ kind: 'stoppedTraffic', limitKmh: 35, distM: 420, en: 'Stopped traffic in 420 m' }] };
const fail = async () => { throw new Error('offline'); };
const answer = (json) => async () => ({ text: JSON.stringify(json), json, model: 'stub', ms: 5 });

describe('AI API fallbacks', () => {
  beforeEach(() => _setDeps({ gemini: fail, chirpSpeak: fail }));

  it('explain falls back to the engine template when Gemini fails, keeping the engine number', async () => {
    const r = await explain(state);
    expect(r.source).toBe('rules');
    expect(r.safeKmh).toBe(35);
    expect(r.driver).toContain('35');
  });

  it('explain rejects a Gemini answer that states a different speed', async () => {
    _setDeps({ gemini: answer({ driver: 'Slow to 50 km/h now.', why: 'Traffic is stopped ahead.' }) });
    const r = await explain({ ...state, safeKmh: 35, binding: 'visibility' });
    expect(r.source).toBe('rules');
    expect(r.error).toMatch(/number/);
  });

  it('explain accepts a Gemini answer that keeps the engine number, and caps the driver line at 12 words', async () => {
    _setDeps({ gemini: answer({ driver: 'Stopped traffic 420 m ahead, slow to 35 now please, really do it right now', why: 'Cars are stopped 420 m ahead in 40 m fog.' }) });
    const r = await explain({ ...state, level: 'warning' });
    expect(r.source).toBe('gemini');
    expect(r.safeKmh).toBe(35);
    expect(r.driver.replace('…', '').trim().split(/\s+/).length).toBeLessThanOrEqual(12);
  });

  it('alert falls back to a template under 160 characters in both languages', async () => {
    const r = await alert({ title: 'Yamuna Expressway: dense fog', minSafeKmh: 35, minVisibilityM: 40, stoppedTraffic: true });
    expect(r.source).toBe('rules');
    expect(r.en.length).toBeLessThanOrEqual(160);
    expect(r.hi.length).toBeLessThanOrEqual(160);
    expect(r.severity).toBe('Severe');
  });

  it('ask says "I don\'t know" offline for out-of-scope questions', async () => {
    const r = await ask({ question: 'Who wins the cricket world cup?' });
    expect(r.source).toBe('rules');
    expect(r.answer).toMatch(/I don't know/);
  });

  it('numbersOk only allows numbers from the input (also Devanagari digits)', () => {
    expect(numbersOk('Slow to 35 for 420 m', [35, 420])).toBe(true);
    expect(numbersOk('Slow to 50', [35])).toBe(false);
    expect(numbersOk('गति ३५ रखें', [35])).toBe(true);
  });

  it('rate-limits TTS per IP', () => {
    const t0 = 1_000_000;
    let ok = 0;
    for (let i = 0; i < 40; i++) if (rateOk('1.2.3.4', t0)) ok++;
    expect(ok).toBe(30);
    expect(rateOk('1.2.3.4', t0 + 61_000)).toBe(true);
  });

  it('/api/tts answers 503 (client then uses the browser voice) when Chirp is off', async () => {
    const prev = process.env.AI_OFFLINE; process.env.AI_OFFLINE = '1';
    const res = await new Promise((resolve) => {
      const req = { url: '/api/tts', method: 'POST', socket: { remoteAddress: '9.9.9.9' }, on(ev, f) { if (ev === 'data') f(Buffer.from('{"text":"hi"}')); if (ev === 'end') f(); return this; }, destroy() {} };
      const out = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: String(b) }); } };
      aiMiddleware()(req, out, () => resolve({ status: 'next' }));
    });
    if (prev === undefined) delete process.env.AI_OFFLINE; else process.env.AI_OFFLINE = prev;
    expect(res.status).toBe(503);
  });
});
