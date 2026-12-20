// Language + voice preferences, shared by every screen. English is the default; Hindi is an option.
// No dependency: a tiny store on top of localStorage + useSyncExternalStore.
import { useSyncExternalStore } from 'react';
import { chirpAudio } from './ai';

export type Lang = 'en' | 'hi';

/** Languages the app can show and speak. Advisory text for each comes from the engine (Advisory.en / Advisory.hi). */
export const LANGS: { id: Lang; label: string; speech: string }[] = [
  { id: 'en', label: 'English', speech: 'en-IN' },
  { id: 'hi', label: 'हिन्दी (Hindi)', speech: 'hi-IN' },
];

/**
 * Small UI strings that change with the language picker. Everything else in the UI stays English
 * (the primary language). Hindi entries here are listed in UI-CHANGES.md for native-speaker review.
 */
const DICT = {
  en: {
    voiceOn: 'Voice on',
    voiceOff: 'Voice off',
    voiceTest: 'Voice on. Safe speed alerts will be spoken.',
    language: 'Language',
    noHazards: 'No hazards in range.',
  },
  hi: {
    voiceOn: 'आवाज़ चालू',
    voiceOff: 'आवाज़ बंद',
    voiceTest: 'आवाज़ चालू है। सुरक्षित गति की चेतावनी बोली जाएगी।',
    language: 'भाषा',
    noHazards: 'आगे कोई ख़तरा नहीं।',
  },
} satisfies Record<Lang, Record<string, string>>;

export type StrKey = keyof typeof DICT.en;
export const t = (lang: Lang, k: StrKey): string => DICT[lang][k] ?? DICT.en[k];

// ---- store ----
const K_LANG = 'sk.lang', K_VOICE = 'sk.voice';
function read<T>(k: string, ok: (v: string) => boolean, d: T): T {
  try { const v = localStorage.getItem(k); return v !== null && ok(v) ? (v as unknown as T) : d; } catch { return d; }
}
let state: { lang: Lang; voice: boolean } = {
  lang: read<Lang>(K_LANG, (v) => v === 'en' || v === 'hi', 'en'),
  voice: read<string>(K_VOICE, (v) => v === '1' || v === '0', '0') === '1',
};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function setLang(lang: Lang) {
  state = { ...state, lang };
  try { localStorage.setItem(K_LANG, lang); } catch { /* private mode */ }
  emit();
}

/** Call only from a click handler: browsers allow speech only after a user gesture. */
export function setVoice(voice: boolean) {
  state = { ...state, voice };
  try { localStorage.setItem(K_VOICE, voice ? '1' : '0'); } catch { /* private mode */ }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  if (voice) speak(t(state.lang, 'voiceTest'), state.lang, true); // also unlocks audio on iOS
  emit();
}

export function usePrefs() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
}

/** Browser (system) speech: the fallback when Chirp 3 is unavailable. */
function speakBrowser(text: string, lang: Lang, interrupt: boolean) {
  if (typeof speechSynthesis === 'undefined' || !text) return;
  const code = LANGS.find((l) => l.id === lang)!.speech;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code;
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang.replace('_', '-') === code) ?? voices.find((x) => x.lang.startsWith(lang)) ?? null;
  if (v) u.voice = v;
  u.rate = 1.05;
  if (interrupt) speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/** Which engine spoke last: 'chirp' (Google Chirp 3 HD via /api/tts) or 'browser'. */
export let lastVoiceEngine: 'chirp' | 'browser' | null = null;
let current: HTMLAudioElement | null = null;
let queue: Promise<void> = Promise.resolve();
let generation = 0;

/**
 * Speak one line in the chosen language. Uses Google Chirp 3 HD (server /api/tts) and falls back to the
 * browser's own voice if the server, the network or audio playback fails. `interrupt` cuts off what is playing.
 */
export function speak(text: string, lang: Lang, interrupt = false) {
  if (!text) return;
  if (typeof Audio === 'undefined' || typeof fetch === 'undefined') { speakBrowser(text, lang, interrupt); return; }
  if (interrupt) {
    generation++;
    current?.pause(); current = null;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    queue = Promise.resolve();
  }
  const gen = generation;
  queue = queue.then(async () => {
    if (gen !== generation) return;
    const blob = await chirpAudio(text, lang);
    if (gen !== generation) return;
    if (!blob) { lastVoiceEngine = 'browser'; speakBrowser(text, lang, false); return; }
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    current = a;
    try {
      await a.play();
      lastVoiceEngine = 'chirp';
      await new Promise<void>((res) => { a.onended = () => res(); a.onpause = () => res(); a.onerror = () => res(); });
    } catch {
      lastVoiceEngine = 'browser';
      speakBrowser(text, lang, false);
    } finally {
      URL.revokeObjectURL(url);
      if (current === a) current = null;
    }
  }).catch(() => {});
}

/**
 * Voice is "remembered" across visits, but browsers block speech until the user has interacted with the
 * page. Until the first tap/click/key on this page load, we stay silent even if voice was saved as on.
 */
let gestured = false;
if (typeof window !== 'undefined') {
  const mark = () => { gestured = true; removeEventListener('pointerdown', mark); removeEventListener('keydown', mark); };
  addEventListener('pointerdown', mark); addEventListener('keydown', mark);
}
export const hasGesture = () => gestured;
