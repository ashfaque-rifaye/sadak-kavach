// Original cartoon characters and small animated scenes (hand-built SVG + CSS). No external assets.
// Safety rule: none of these are ever shown on a driver display (#/cluster, #/device, or the driver display on #/drive).
import { useEffect, useRef, useState } from 'react';
import { AiStar, AskAsha } from '../Ai';
import { usePrefs } from '../../lib/i18n';

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- Asha, the tour guide (a road-safety engineer) ---------------- */
export function AshaSvg({ arm }: { arm: 'wave' | 'point' }) {
  return (
    <svg viewBox="0 0 100 130" width="100%" height="100%" aria-hidden>
      <ellipse cx="50" cy="126" rx="26" ry="4" fill="rgba(0,0,0,0.35)" />
      <g className="b-body">
        {/* legs */}
        <rect x="38" y="96" width="10" height="28" rx="4" fill="#25324A" />
        <rect x="52" y="96" width="10" height="28" rx="4" fill="#25324A" />
        <rect x="35" y="120" width="15" height="6" rx="3" fill="#15181B" />
        <rect x="51" y="120" width="15" height="6" rx="3" fill="#15181B" />
        {/* torso: navy shirt + hi-vis vest */}
        <path d="M30 64 Q30 54 40 53 L60 53 Q70 54 70 64 L68 100 L32 100 Z" fill="#2C3E66" />
        <path d="M33 60 Q34 55 41 54 L46 54 L46 100 L33 100 Z" fill="#F28C28" />
        <path d="M67 60 Q66 55 59 54 L54 54 L54 100 L67 100 Z" fill="#F28C28" />
        <rect x="33" y="78" width="13" height="4" fill="#E8EDF2" opacity=".9" />
        <rect x="54" y="78" width="13" height="4" fill="#E8EDF2" opacity=".9" />
        <rect x="33" y="88" width="13" height="4" fill="#E8EDF2" opacity=".9" />
        <rect x="54" y="88" width="13" height="4" fill="#E8EDF2" opacity=".9" />
        {/* left arm holding a tablet */}
        <path d="M33 60 Q24 72 30 84" stroke="#2C3E66" strokeWidth="9" strokeLinecap="round" fill="none" />
        <rect x="24" y="78" width="16" height="12" rx="2" fill="#1E2226" stroke="#C9CCD0" strokeWidth="1" transform="rotate(-12 32 84)" />
        <circle cx="31" cy="84" r="3.5" fill="#F4F3EF" stroke="#D7261E" strokeWidth="1.6" transform="rotate(-12 32 84)" />
        <circle cx="31" cy="87" r="4" fill="#8A5A3C" />
        {/* neck + head */}
        <rect x="45" y="44" width="10" height="10" rx="3" fill="#7E5034" />
        <ellipse cx="50" cy="36" rx="14" ry="15" fill="#8A5A3C" />
        {/* hair: dark, tied back, under the hard hat */}
        <path d="M36 34 Q36 22 50 21 Q64 22 64 34 Q60 28 50 28 Q40 28 36 34 Z" fill="#1B1412" />
        <path d="M36 34 Q33 44 38 50 L40 40 Z" fill="#1B1412" />
        {/* ears + small earrings */}
        <ellipse cx="36" cy="38" rx="2.5" ry="3.5" fill="#7A4E33" />
        <ellipse cx="64" cy="38" rx="2.5" ry="3.5" fill="#7A4E33" />
        <circle cx="36" cy="43" r="1.2" fill="#F5A800" /><circle cx="64" cy="43" r="1.2" fill="#F5A800" />
        {/* face */}
        <g className="b-eyes">
          <ellipse cx="44.5" cy="37" rx="2.6" ry="3" fill="#FFFFFF" />
          <ellipse cx="55.5" cy="37" rx="2.6" ry="3" fill="#FFFFFF" />
          <circle cx="45" cy="37.5" r="1.6" fill="#20140E" />
          <circle cx="56" cy="37.5" r="1.6" fill="#20140E" />
          <circle cx="45.6" cy="36.8" r=".5" fill="#FFFFFF" /><circle cx="56.6" cy="36.8" r=".5" fill="#FFFFFF" />
        </g>
        <path d="M41.5 32.5 Q44.5 31 47 32.3 M53 32.3 Q55.5 31 58.5 32.5" stroke="#1B1412" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M50 38.5 Q51.5 42 49.5 42.5" stroke="#6E452D" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M45 45 Q50 49 55 45" stroke="#5A2A1C" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="41" cy="43" rx="2.5" ry="1.4" fill="#C96B5A" opacity=".35" />
        <ellipse cx="59" cy="43" rx="2.5" ry="1.4" fill="#C96B5A" opacity=".35" />
        {/* hard hat */}
        <path d="M34 27 Q34 13 50 12 Q66 13 66 27 Z" fill="#F4F3EF" />
        <rect x="31" y="25.5" width="38" height="4" rx="2" fill="#E2E0DA" />
        <rect x="48" y="12.5" width="4" height="14" rx="2" fill="#E2E0DA" />
        {/* right arm: waves or points up-right at the control */}
        <g className={`b-arm ${arm}`}>
          <path d={arm === 'wave' ? 'M66 62 Q78 54 80 40' : 'M66 62 Q80 56 90 44'} stroke="#2C3E66" strokeWidth="9" strokeLinecap="round" fill="none" />
          {arm === 'wave'
            ? <g><circle cx="80" cy="36" r="5" fill="#8A5A3C" /><rect x="77" y="27" width="2.6" height="7" rx="1.3" fill="#8A5A3C" /><rect x="80.5" y="27" width="2.6" height="7" rx="1.3" fill="#8A5A3C" /></g>
            : <g><circle cx="91" cy="43" r="4.5" fill="#8A5A3C" /><rect x="91" y="35" width="2.6" height="8" rx="1.3" fill="#8A5A3C" transform="rotate(40 92 40)" /></g>}
        </g>
      </g>
    </svg>
  );
}

interface Tip { en: string; hi: string; arm: 'wave' | 'point'; target?: string }
const TIPS: Record<string, Tip> = {
  replay: { en: 'This is real weather data from the crash night. Look at the red window: the forecast said clear, the airport saw fog.', hi: 'यह हादसे की रात का असली मौसम डेटा है। लाल हिस्सा देखिए: पूर्वानुमान साफ़ था, हवाई अड्डे पर कोहरा था।', arm: 'wave' },
  drive: { en: 'Press "Run without help" first. Then run it again with Sadak Kavach and compare.', hi: 'पहले "Run without help" दबाइए। फिर Sadak Kavach के साथ चलाकर तुलना कीजिए।', arm: 'point', target: '.run-btn.off' },
  lab: { en: 'Two lanes, same fog. The top lane has no warning. Watch the "vehicles hit" counters.', hi: 'दो लेन, एक जैसा कोहरा। ऊपर वाली लेन में कोई चेतावनी नहीं। "vehicles hit" गिनती देखिए।', arm: 'wave' },
  ops: { en: 'Tap a coloured km on the strip, then draft an alert. Nothing is sent from this demo.', hi: 'पट्टी पर किसी रंगीन किमी को दबाइए, फिर अलर्ट का मसौदा बनाइए। इस डेमो से कुछ नहीं भेजा जाता।', arm: 'point', target: '.km-strip' },
  hardware: { en: 'These parts are a design, not built yet. The table shows what works today and what does not.', hi: 'ये पुर्ज़े अभी डिज़ाइन हैं, बने नहीं हैं। तालिका बताती है कि आज क्या काम करता है और क्या नहीं।', arm: 'wave' },
};
const K_BUDDY = 'sk.buddy';

/** The tour guide. Shown on the tour steps, never on a driver display (#/device, #/cluster), and not on #/drive on narrow screens. */
export function GuideBuddy({ route }: { route: string }) {
  const { lang } = usePrefs();
  const [off, setOff] = useState(() => { try { return localStorage.getItem(K_BUDDY) === 'off'; } catch { return false; } });
  const [open, setOpen] = useState(true);
  const [asking, setAsking] = useState(false);
  const tip = TIPS[route];
  // "Ask Asha" (Gemini) everywhere she appears except the simulator, whose right side is a driver view.
  const canAsk = route !== 'drive';
  const narrow = typeof innerWidth !== 'undefined' && innerWidth < 900;
  const hidden = off || !tip || (route === 'drive' && narrow);

  useEffect(() => { setOpen(true); setAsking(false); }, [route]);
  useEffect(() => {
    if (hidden || !tip?.target || !open) return;
    let el: Element | null = null;
    const id = setTimeout(() => { el = document.querySelector(tip.target!); el?.classList.add('buddy-target'); }, 600);
    const stop = setTimeout(() => el?.classList.remove('buddy-target'), 9000);
    return () => { clearTimeout(id); clearTimeout(stop); el?.classList.remove('buddy-target'); };
  }, [hidden, tip, open]);
  // the bubble folds away after a while (sooner on phones) so it does not cover the page; tap Asha to see it again
  useEffect(() => { if (!open || asking) return; const id = setTimeout(() => setOpen(false), narrow ? 10000 : 16000); return () => clearTimeout(id); }, [narrow, open, route, asking]);

  if (hidden) return null;
  const dismiss = () => { setOff(true); try { localStorage.setItem(K_BUDDY, 'off'); } catch { /* private mode */ } };
  return (
    <aside className="buddy" aria-label="Tour guide">
      <button className="buddy-fig" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Hide the guide\'s tip' : 'Show the guide\'s tip'}>
        <AshaSvg arm={tip.arm} />
      </button>
      {open && (
        <div className="buddy-bubble" role="status">
          <b>Asha · tour guide</b>
          <p lang={lang === 'hi' ? 'hi' : undefined}>{lang === 'hi' ? tip.hi : tip.en}</p>
          {canAsk && (asking
            ? <AskAsha page={route} compact twinkle={['ops', 'lab', 'hardware'].includes(route)} />
            : <button className="btn chip" style={{ marginTop: 6 }} onClick={() => setAsking(true)}><AiStar size={11} twinkle={['ops', 'lab', 'hardware'].includes(route)} /> Ask Asha</button>)}
          <button className="buddy-x" onClick={dismiss} aria-label="Dismiss the guide for good">×</button>
        </div>
      )}
    </aside>
  );
}

/* ---------------- Home, "How it works": a sensor pole, data packets and a truck driver who slows ---------------- */
export function HowStrip() {
  const anim = !reduced();
  const pkt = 'M128 70 C 180 10, 250 10, 300 40 C 350 70, 380 70, 420 84';
  return (
    <div className="howstrip" role="img" aria-label="Animation: a roadside sensor pole measures fog and sends data to the safe-speed engine. A truck driver gets the alert and slows before a stopped car in the fog. Illustration, not real data.">
      <svg viewBox="0 0 600 170">
        <defs>
          <linearGradient id="hsSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070B12" /><stop offset="1" stopColor="#18222E" /></linearGradient>
          <filter id="hsBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10" /></filter>
          <linearGradient id="hsFog" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#9AA3AD" stopOpacity="0" /><stop offset=".35" stopColor="#9AA3AD" stopOpacity=".55" /><stop offset="1" stopColor="#9AA3AD" stopOpacity=".8" /></linearGradient>
        </defs>
        <rect width="600" height="170" fill="url(#hsSky)" />
        <rect y="118" width="600" height="52" fill="#1E2226" />
        <rect y="120" width="600" height="2" fill="#C9CCD0" opacity=".7" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={i * 80 + 10} y="143" width="40" height="3" fill="#F4F3EF" opacity=".55" />)}
        {/* stopped car with hazards, in the fog */}
        <g transform="translate(520 132)">
          <rect x="0" y="-20" width="52" height="16" rx="5" fill="#8A1F18" />
          <path d="M8 -20 Q14 -32 24 -32 L38 -32 Q44 -30 46 -20 Z" fill="#6E1813" />
          <circle cx="12" cy="-3" r="6" fill="#0A0C0E" /><circle cx="42" cy="-3" r="6" fill="#0A0C0E" />
          <circle cx="2" cy="-14" r="3" fill="#FFB300" className="hs-led" />
        </g>
        {/* the fog bank */}
        <rect x="380" y="10" width="260" height="150" rx="40" fill="url(#hsFog)" filter="url(#hsBlur)" className={anim ? 'hs-fog' : undefined} />
        {/* 1 · sensor pole */}
        <g transform="translate(120 120)">
          <rect x="-2" y="-62" width="4" height="62" fill="#3A4148" />
          <rect x="-16" y="-72" width="26" height="5" fill="#1F3550" transform="rotate(-18 -3 -70)" />
          <rect x="-7" y="-56" width="14" height="18" rx="3" fill="#C9CCD0" />
          <circle cx="0" cy="-47" r="3" fill="#3DB37A" className={anim ? 'hs-led' : undefined} />
          {anim && <circle cx="0" cy="-47" r="10" fill="none" stroke="#5AA7E6" strokeWidth="1.5" className="hs-ring" />}
        </g>
        {/* 2 · the engine */}
        <g transform="translate(300 40)">
          <circle r="20" fill="#F4F3EF" stroke="#D7261E" strokeWidth="6" />
          <text y="5" textAnchor="middle" fontSize="15" fontWeight="800" fill="#111315" fontFamily="Inter, system-ui">35</text>
        </g>
        {/* data packets along the path */}
        <path d={pkt} fill="none" stroke="#5AA7E6" strokeOpacity=".25" strokeDasharray="3 5" />
        {anim && [0, 1, 2].map((i) => (
          <rect key={i} x="-4" y="-4" width="8" height="8" rx="2" fill="#5AA7E6">
            <animateMotion dur="3s" begin={`${i}s`} repeatCount="indefinite" path={pkt} />
          </rect>
        ))}
        {/* 3 · the truck and its driver */}
        <g className={anim ? 'hs-truck' : undefined} transform={anim ? undefined : 'translate(300 0)'}>
          <g transform="translate(40 128)">
            <rect x="-62" y="-40" width="60" height="34" rx="3" fill="#C9CCD0" />
            <rect x="-62" y="-40" width="60" height="6" fill="#F5A800" />
            <path d="M0 -6 L0 -34 Q0 -38 4 -38 L20 -38 Q26 -38 28 -30 L32 -16 L32 -6 Z" fill="#2F6FC4" />
            <path d="M6 -33 L19 -33 Q23 -33 24 -28 L26 -20 L6 -20 Z" fill="#0D1520" />
            {/* driver: cap, face, hands on the wheel */}
            <circle cx="14" cy="-25" r="4.6" fill="#7E5034" />
            <path d="M9 -27 Q14 -33 19 -27 L21 -26 L9 -26 Z" fill="#2C3E66" />
            <circle cx="16" cy="-25.5" r=".9" fill="#111" />
            <circle cx="-48" cy="-3" r="6" fill="#0A0C0E" /><circle cx="-16" cy="-3" r="6" fill="#0A0C0E" /><circle cx="20" cy="-3" r="6" fill="#0A0C0E" />
            <circle cx="-48" cy="-3" r="2.5" fill="#6F767D" className={anim ? 'hs-wheel' : undefined} />
            <circle cx="-16" cy="-3" r="2.5" fill="#6F767D" className={anim ? 'hs-wheel' : undefined} />
            <circle cx="20" cy="-3" r="2.5" fill="#6F767D" className={anim ? 'hs-wheel' : undefined} />
            <rect x="30" y="-14" width="3" height="4" fill="#FFF6D6" />
            {/* the alert the driver gets */}
            <g className={anim ? 'hs-alert' : undefined}>
              <path d="M18 -46 L10 -52 L-8 -52 Q-14 -52 -14 -58 L-14 -76 Q-14 -82 -8 -82 L48 -82 Q54 -82 54 -76 L54 -58 Q54 -52 48 -52 L26 -52 Z" fill="#F4F3EF" />
              <circle cx="2" cy="-67" r="10" fill="#F4F3EF" stroke="#D7261E" strokeWidth="3.5" />
              <text x="2" y="-63.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#111315" fontFamily="Inter, system-ui">35</text>
              <text x="16" y="-69" fontSize="7.5" fontWeight="700" fill="#111315" fontFamily="Inter, system-ui">Stopped</text>
              <text x="16" y="-60" fontSize="7.5" fontWeight="700" fill="#111315" fontFamily="Inter, system-ui">traffic</text>
            </g>
          </g>
        </g>
        {/* step labels */}
        <g fontFamily="Inter, system-ui" fontSize="12" fontWeight="700" fill="#C9CCD0">
          <text x="92" y="164">1 · Sense</text>
          <text x="268" y="90">2 · Compute</text>
          <text x="440" y="164">3 · Warn the ones behind</text>
        </g>
      </svg>
    </div>
  );
}

/* ---------------- #/ops: little vehicles moving along the km strip, slowing in fog ---------------- */
export function KmTraffic({ speeds }: { speeds: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const sp = useRef(speeds); sp.current = speeds;
  useEffect(() => {
    const el = ref.current!;
    const items = Array.from(el.querySelectorAll('svg')) as SVGElement[];
    const u = items.map((_, i) => i / items.length);
    const place = () => { const w = el.clientWidth; items.forEach((it, i) => { it.style.transform = `translateX(${u[i] * (w + 30) - 30}px)`; }); };
    place();
    if (reduced()) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = sp.current, n = s.length || 1;
      for (let i = 0; i < u.length; i++) {
        const cell = Math.max(0, Math.min(n - 1, Math.floor(u[i] * n)));
        const v = s[cell] ?? 75; // km/h; faster where the safe speed is higher
        u[i] = (u[i] + dt * (v / 75) * 0.045) % 1;
      }
      place();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const kinds = ['car', 'truck', 'car', 'bus', 'car'];
  return (
    <div className="km-traffic" ref={ref} aria-hidden>
      {kinds.map((k, i) => (
        <svg key={i} width={k === 'car' ? 26 : 34} height="14" viewBox={k === 'car' ? '0 0 26 14' : '0 0 34 14'}>
          {k === 'car'
            ? <><rect x="1" y="5" width="24" height="6" rx="2" fill={['#5B9BEA', '#E6E2D6', '#3DB37A'][i % 3]} /><path d="M6 5 Q8 1 12 1 L17 1 Q20 1 21 5 Z" fill="#9CC8F0" /><circle cx="6" cy="11.5" r="2.3" fill="#0A0C0E" /><circle cx="20" cy="11.5" r="2.3" fill="#0A0C0E" /><rect x="24" y="6" width="2" height="2" fill="#FFF6D6" /></>
            : <><rect x="1" y="1" width="24" height="10" rx="1.5" fill={k === 'bus' ? '#2F7A6B' : '#C9CCD0'} /><rect x="25" y="4" width="8" height="7" rx="1.5" fill="#2F6FC4" /><circle cx="7" cy="11.5" r="2.3" fill="#0A0C0E" /><circle cx="28" cy="11.5" r="2.3" fill="#0A0C0E" /></>}
        </svg>
      ))}
    </div>
  );
}

/* ---------------- #/hardware: a technician installing a roadside node (design, untested) ---------------- */
export function Technician() {
  return (
    <svg className="tech" viewBox="0 0 300 220" role="img" aria-label="Cartoon: a technician on a ladder fits a roadside visibility node to a pole. A design; no node has been built or tested.">
      <rect width="300" height="220" fill="#0B1016" rx="12" />
      <rect y="186" width="300" height="34" fill="#1E2226" />
      <rect y="188" width="300" height="2" fill="#C9CCD0" opacity=".6" />
      {/* pole and node */}
      <rect x="196" y="30" width="7" height="158" fill="#3A4148" />
      <rect x="176" y="22" width="44" height="8" rx="2" fill="#1F3550" transform="rotate(-14 198 26)" />
      <rect x="182" y="78" width="30" height="34" rx="5" fill="#C9CCD0" />
      <circle cx="205" cy="92" r="5" fill="#111315" />
      <circle cx="189" cy="104" r="3" fill="#3DB37A" className="t-led" />
      {/* ladder */}
      <g stroke="#9AA0A6" strokeWidth="4" strokeLinecap="round">
        <line x1="120" y1="188" x2="178" y2="52" /><line x1="140" y1="188" x2="196" y2="58" />
        {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={126 + i * 9} y1={174 - i * 21} x2={145 + i * 8.6} y2={176 - i * 21} strokeWidth="3" />)}
      </g>
      {/* technician */}
      <g className="t-body">
        <rect x="140" y="138" width="9" height="30" rx="4" fill="#25324A" transform="rotate(14 144 150)" />
        <rect x="153" y="132" width="9" height="28" rx="4" fill="#25324A" transform="rotate(-8 157 146)" />
        <path d="M136 96 Q136 86 146 85 L160 85 Q170 86 170 96 L168 138 L138 138 Z" fill="#2C3E66" />
        <path d="M139 92 Q140 87 146 86 L150 86 L150 138 L139 138 Z" fill="#F28C28" />
        <path d="M167 92 Q166 87 160 86 L156 86 L156 138 L167 138 Z" fill="#F28C28" />
        <rect x="139" y="116" width="11" height="3" fill="#E8EDF2" /><rect x="156" y="116" width="11" height="3" fill="#E8EDF2" />
        <rect x="148" y="76" width="9" height="10" rx="3" fill="#6E452D" />
        <ellipse cx="152" cy="67" rx="12" ry="13" fill="#7E5034" />
        <path d="M140 64 Q140 50 152 50 Q164 50 164 64 Z" fill="#F5A800" />
        <rect x="137" y="62" width="30" height="4" rx="2" fill="#D99500" />
        <g className="t-eyes"><circle cx="157" cy="69" r="1.8" fill="#111" /><circle cx="150" cy="69" r="1.8" fill="#111" /></g>
        <path d="M149 75 Q153 78 157 75" stroke="#4A2418" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <path d="M140 96 Q130 120 142 150" stroke="#2C3E66" strokeWidth="8" strokeLinecap="round" fill="none" />
        <g className="t-arm">
          <path d="M164 96 Q176 98 182 92" stroke="#2C3E66" strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle cx="184" cy="91" r="4.5" fill="#7E5034" />
          <rect x="183" y="80" width="4" height="16" rx="2" fill="#C9CCD0" transform="rotate(30 185 88)" />
        </g>
      </g>
      <text x="16" y="28" fill="#C9CCD0" fontSize="12" fontWeight="700" fontFamily="Inter, system-ui">Fitting a roadside node</text>
      <text x="16" y="44" fill="#9AA0A6" fontSize="11" fontFamily="Inter, system-ui">Design only. Not built or tested.</text>
    </svg>
  );
}

/* ---------------- tiny animated scenes for the six "Start here" steps (decorative) ---------------- */
export function StepGlyph({ i }: { i: number }) {
  const p = { width: 72, height: 36, viewBox: '0 0 72 36', 'aria-hidden': true, className: 'sglyph' } as const;
  switch (i) {
    case 0: // replay: a forecast line that stays flat while the observed fog dips into the red window
      return <svg {...p}><rect x="34" y="4" width="16" height="28" fill="#3A1210" /><path d="M2 10 H70" stroke="#9AA0A6" strokeDasharray="3 3" /><path className="sg-draw" d="M2 12 L20 13 L34 20 L42 30 L50 26 L70 14" stroke="#F5A800" strokeWidth="2" fill="none" /></svg>;
    case 1: // drive: a little car driving into fog, brake lights on
      return <svg {...p}><rect y="28" width="72" height="8" fill="#2C3135" /><rect x="44" y="0" width="28" height="30" fill="#9AA3AD" opacity=".5" /><g className="sg-car"><rect x="4" y="18" width="20" height="8" rx="3" fill="#5B9BEA" /><path d="M8 18 Q10 13 14 13 L18 13 Q21 13 22 18 Z" fill="#9CC8F0" /><circle cx="9" cy="27" r="2.5" fill="#0A0C0E" /><circle cx="20" cy="27" r="2.5" fill="#0A0C0E" /><rect x="3" y="20" width="2" height="3" fill="#FF3B2F" /></g></svg>;
    case 2: // lab: two lanes; the top one bunches up, the bottom one keeps a gap
      return <svg {...p}><rect y="6" width="72" height="10" fill="#2C3135" /><rect y="22" width="72" height="10" fill="#2C3135" />{[0, 1, 2].map((k) => <rect key={k} className="sg-bunch" style={{ animationDelay: `${k * 0.15}s` }} x={8 + k * 16} y="8" width="10" height="6" rx="1.5" fill="#D7261E" />)}{[0, 1, 2].map((k) => <rect key={k} x={6 + k * 22} y="24" width="10" height="6" rx="1.5" fill="#3DB37A" />)}</svg>;
    case 3: // control room: a screen with a blinking critical km
      return <svg {...p}><rect x="10" y="3" width="52" height="26" rx="3" fill="#0E1012" stroke="#3A3F44" />{[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={14 + k * 7.5} y="16" width="6" height="8" fill={k === 4 ? '#D7261E' : k === 3 ? '#F5A800' : '#1F4E7A'} className={k === 4 ? 'hs-led' : undefined} />)}<path d="M14 11 H40" stroke="#C9CCD0" strokeWidth="2" /><rect x="30" y="29" width="12" height="4" fill="#3A3F44" /></svg>;
    case 4: // phone pod: a phone with a pulsing sensor ring
      return <svg {...p}><rect x="28" y="2" width="16" height="32" rx="3" fill="#1E2226" stroke="#9AA0A6" /><circle cx="36" cy="16" r="5" fill="#F4F3EF" stroke="#D7261E" strokeWidth="2" /><circle cx="36" cy="16" r="9" fill="none" stroke="#5AA7E6" className="hs-ring" /></svg>;
    default: // hardware: a wrench turning a bolt on the node
      return <svg {...p}><rect x="32" y="2" width="4" height="32" fill="#3A4148" /><rect x="24" y="8" width="20" height="14" rx="3" fill="#C9CCD0" /><circle cx="29" cy="18" r="2" fill="#3DB37A" className="hs-led" /><g className="sg-wrench"><rect x="46" y="12" width="18" height="4" rx="2" fill="#9AA0A6" /><circle cx="46" cy="14" r="4" fill="none" stroke="#9AA0A6" strokeWidth="2.5" /></g></svg>;
  }
}
