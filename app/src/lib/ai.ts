// Browser side of the AI layer. Talks only to our own server (/api/*, server/aiApi.mjs); no keys in the browser.
// Every call has a timeout and a rules-based fallback, so the app works offline and on a static host.
// The safe-speed NUMBER always comes from the engine; these helpers only fetch wording and audio.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Advisory } from '../engine/safeSpeed';
import type { Lang } from './i18n';

export type AiSource = 'gemini' | 'rules';
export interface Explain { driver: string; why: string; source: AiSource; model?: string; ms?: number; safeKmh: number }
export interface AlertDraft { en: string; hi: string; headline: string; severity: string; area: string; instruction: string; source: AiSource; model?: string; ms?: number }
export interface AskAnswer { answer: string; inScope: boolean; source: AiSource; model?: string; ms?: number }
export interface AiStatus { gemini: boolean; chirp: boolean; model?: string; ok?: number; failed?: number; lastMs?: number | null }

const api = (p: string) => `api/${p}`; // relative: works under any base path

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const r = await fetch(api(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

// ---------------------------------------------------------------- status (shared store, polled once a minute)
let status: AiStatus | null = null;
const subs = new Set<() => void>();
let polling = false;
export async function refreshAiStatus(): Promise<AiStatus> {
  try {
    const r = await fetch(api('ai/status'), { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    status = { gemini: !!j.gemini, chirp: !!j.chirp, model: j.model, ok: j.ok, failed: j.failed, lastMs: j.lastMs };
  } catch {
    status = { gemini: false, chirp: false };
  }
  subs.forEach((f) => f());
  return status;
}
export function useAiStatus(): AiStatus | null {
  useEffect(() => {
    if (polling) return;
    polling = true;
    refreshAiStatus();
    const i = setInterval(refreshAiStatus, 60_000);
    return () => { clearInterval(i); polling = false; };
  }, []);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => status, () => status);
}
export const aiStatusNow = () => status;

// ---------------------------------------------------------------- explain (engine number + Gemini-worded reason)
export function explainFallback(adv: Advisory, lang: Lang): Explain {
  const hi = lang === 'hi';
  return {
    driver: hi && adv.hi ? adv.hi : adv.en,
    why: hi ? `सबसे सख़्त सीमा: ${adv.binding.hi || adv.binding.en}` : `Tightest limit: ${adv.binding.en}`,
    source: 'rules', safeKmh: adv.safeKmh,
  };
}

export function advisoryState(adv: Advisory, speedKmh: number, visibilityM: number, lang: Lang) {
  return {
    lang, safeKmh: adv.safeKmh, speedKmh: Math.round(speedKmh), level: adv.level, binding: adv.binding.kind, bindingText: adv.binding.en,
    visibilityM: Math.round(visibilityM), en: adv.en, hi: adv.hi,
    hazards: adv.constraints.filter((c) => c.kind !== 'legal').slice(0, 4).map((c) => ({ kind: c.kind, limitKmh: Math.round(c.limitKmh), distM: Math.round(c.distM), en: c.en })),
  };
}

export async function aiExplain(state: ReturnType<typeof advisoryState>, fallback: Explain): Promise<Explain> {
  try {
    const r = await post<Explain>('ai/explain', { state }, 12_000);
    if (!r?.driver) return fallback;
    // The number shown is ALWAYS the engine's; never take one from the response.
    return { ...r, safeKmh: fallback.safeKmh };
  } catch {
    return fallback;
  }
}

/**
 * Gemini-worded reason for the current advisory. Asks again only when the meaning changes (binding hazard,
 * safe speed, language), debounced, so a 30 fps simulator makes a few calls per drive. A late answer is still
 * used if it matches what the engine shows now; otherwise the template text stays.
 */
export function useExplain(adv: Advisory | null | undefined, speedKmh: number, visibilityM: number, lang: Lang, debounceMs = 900): Explain | null {
  const [out, setOut] = useState<(Explain & { k: string }) | null>(null);
  const live = useRef({ speedKmh, visibilityM });
  live.current = { speedKmh, visibilityM };
  const key = adv ? `${adv.binding.kind}|${adv.safeKmh}|${lang}` : '';
  const keyRef = useRef(key);
  keyRef.current = key;
  const advRef = useRef(adv);
  advRef.current = adv;
  useEffect(() => {
    const a = advRef.current;
    if (!a) { setOut(null); return; }
    const k = key;
    const fb = { ...explainFallback(a, lang), k };
    setOut((o) => (o && o.k === k && o.source === 'gemini' ? o : fb));
    const t = setTimeout(async () => {
      const r = await aiExplain(advisoryState(a, live.current.speedKmh, live.current.visibilityM, lang), fb);
      // apply only if the engine still shows the same thing (the number is never taken from AI)
      if (keyRef.current === k) setOut({ ...r, k });
    }, debounceMs);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return out;
}

// ---------------------------------------------------------------- alert draft (Ops) and Ask Asha
export interface Incident { title: string; area: string; minSafeKmh: number; minVisibilityM: number; stoppedTraffic: boolean; kms: { km: number; safeKmh: number; visibilityM: number; reason: string }[] }
export function alertFallback(inc: Incident): AlertDraft {
  const road = inc.area.split(',')[0];
  return {
    en: `${inc.stoppedTraffic ? 'Stopped traffic and dense fog' : 'Dense fog'} on ${road}. Visibility about ${inc.minVisibilityM} m. Keep below ${inc.minSafeKmh} km/h. Hazard lights on.`.slice(0, 160),
    hi: `${road}: घना कोहरा${inc.stoppedTraffic ? ', आगे ट्रैफ़िक रुका है' : ''}। गति ${inc.minSafeKmh} किमी/घंटा से कम रखें। हैज़र्ड लाइट जलाएँ।`.slice(0, 160),
    headline: inc.title.slice(0, 70), severity: inc.stoppedTraffic ? 'Severe' : 'Moderate', area: inc.area,
    instruction: `Keep below ${inc.minSafeKmh} km/h and switch on hazard lights.`, source: 'rules',
  };
}
export async function aiAlert(inc: Incident): Promise<AlertDraft> {
  try { const r = await post<AlertDraft>('ai/alert', { incident: inc }, 15_000); return r?.en ? r : alertFallback(inc); }
  catch { return alertFallback(inc); }
}

export const ASK_OFFLINE = "I don't know right now: my AI link is offline. The app itself still works.";
export async function aiAsk(question: string, page: string): Promise<AskAnswer> {
  try { const r = await post<AskAnswer>('ai/ask', { question, page }, 14_000); return r?.answer ? r : { answer: ASK_OFFLINE, inScope: false, source: 'rules' }; }
  catch { return { answer: ASK_OFFLINE, inScope: false, source: 'rules' }; }
}

// ---------------------------------------------------------------- Chirp 3 voice
/** Fetch Chirp 3 HD speech as an MP3 Blob, or null (the caller then uses the browser voice). */
export async function chirpAudio(text: string, lang: Lang): Promise<Blob | null> {
  try {
    const r = await fetch(api('tts'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 300), lang }), signal: AbortSignal.timeout(6000) });
    if (!r.ok || !(r.headers.get('Content-Type') || '').includes('audio/mpeg')) return null;
    return await r.blob();
  } catch {
    return null;
  }
}
