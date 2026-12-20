// Browser-side AI helpers: with the server unreachable, every helper returns the rules-engine fallback.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiAlert, aiAsk, aiExplain, advisoryState, chirpAudio, explainFallback, refreshAiStatus, ASK_OFFLINE } from '../ai';
import { computeAdvisory } from '../../engine/safeSpeed';

const adv = computeAdvisory({ speedKmh: 72, legalLimitKmh: 75, visibilityM: 40, visibilitySource: 'roadside', night: true, streetLit: false, rainMmH: 0, grade: 0, superelevation: 0, hazards: [] });

afterEach(() => vi.unstubAllGlobals());

describe('AI client fallbacks (fetch fails)', () => {
  it('explain, alert, ask, tts and status all fall back', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const fb = explainFallback(adv, 'en');
    expect(await aiExplain(advisoryState(adv, 72, 40, 'en'), fb)).toEqual(fb);
    const a = await aiAlert({ title: 'Fog', area: 'Yamuna Expressway, Mathura', minSafeKmh: 35, minVisibilityM: 40, stoppedTraffic: true, kms: [] });
    expect(a.source).toBe('rules');
    expect(a.en).toContain('35');
    expect((await aiAsk('What is this?', 'home')).answer).toBe(ASK_OFFLINE);
    expect(await chirpAudio('Slow to 35', 'en')).toBeNull();
    expect((await refreshAiStatus()).gemini).toBe(false);
  });

  it('never takes the speed number from the AI response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ driver: 'Slow down', why: 'Fog', source: 'gemini', safeKmh: 99 }), { status: 200 })));
    const fb = explainFallback(adv, 'en');
    const r = await aiExplain(advisoryState(adv, 72, 40, 'en'), fb);
    expect(r.source).toBe('gemini');
    expect(r.safeKmh).toBe(adv.safeKmh);
  });
});
