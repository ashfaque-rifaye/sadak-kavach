import { Volume2, VolumeX } from 'lucide-react';
import { LANGS, setLang, setVoice, t, usePrefs, type Lang } from '../lib/i18n';
import { useAiStatus } from '../lib/ai';
import { AiStar } from './Ai';

/** Language picker + voice toggle + which voice speaks. Used in the header and on the driver displays (static star there). */
export function LangVoice({ compact = false }: { compact?: boolean }) {
  const { lang, voice } = usePrefs();
  const ai = useAiStatus();
  const chirp = !!ai?.chirp;
  return (
    <div className="langvoice">
      <label className="sr-only" htmlFor={compact ? 'lang-c' : 'lang'}>{t(lang, 'language')}</label>
      <select id={compact ? 'lang-c' : 'lang'} className="select" value={lang} onChange={(e) => setLang(e.target.value as Lang)} title="Language for advisories and voice">
        {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
      <button className={`btn icon-btn ${voice ? 'on' : ''}`} onClick={() => setVoice(!voice)} aria-pressed={voice} title={voice ? 'Turn voice off' : 'Turn voice on'}>
        {voice ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
        <span className="icon-btn-label">{voice ? t(lang, 'voiceOn') : t(lang, 'voiceOff')}</span>
      </button>
      <span className="voice-engine" title={chirp ? 'Spoken advice uses Google Chirp 3 HD (en-IN / hi-IN). Falls back to the browser voice if offline.' : 'Google Chirp 3 is unavailable: using the browser voice.'}>
        {chirp && <AiStar size={11} />}<span className="ve-text">{chirp ? 'Voice: Google Chirp 3' : 'Voice: browser'}</span>
      </span>
    </div>
  );
}

