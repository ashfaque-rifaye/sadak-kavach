// The road-journey guide: a horizontal expressway with one stop per tour step. A cartoon car and Asha drive to the
// stop for the current page; fog rolls over the Mathura stretch, the roadside sign drops 75 → 35 as the car enters it,
// a stopped bus appears ahead, and the strip reacts to real outcomes from the game and the simulator.
// SAFETY: never rendered on #/cluster, #/device or #/drive (driver views). Reduced motion: static positions.
import { useEffect, useRef, useState } from 'react';
import { AshaSvg } from './characters/Characters';
import { lastJourney, onJourney, type JourneyEvent } from '../lib/journey';

interface Stop { route: string; href: string; label: string; caption: string; x: number }
export const JOURNEY_STOPS: Stop[] = [
  { route: 'replay', href: '#/replay', label: 'Mathura 2025', caption: 'Real weather on the crash night', x: 0.12 },
  { route: 'drive', href: '#/drive?sc=yamuna-fog', label: 'Try the drive', caption: 'Drive into 40 m fog, then with help', x: 0.32 },
  { route: 'lab', href: '#/lab', label: 'The evidence', caption: '100 simulated pile-ups, side by side', x: 0.52 },
  { route: 'ops', href: '#/ops', label: 'Control room', caption: 'Safe speed per km; Gemini drafts the alert', x: 0.72 },
  { route: 'hardware', href: '#/hardware', label: 'The hardware', caption: 'Roadside node and dash pod (design)', x: 0.9 },
];
const START_X = 0.03;
const FOG0 = 0.17, FOG1 = 0.43;       // the Mathura fog stretch
const SIGN_X = 0.165, BUS_X = 0.415;

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// the car's position survives page changes, so it drives on from where it was
let carPos = START_X;

function Car({ braking, kavach }: { braking: boolean; kavach: boolean }) {
  return (
    <svg viewBox="0 0 64 30" width="100%" height="100%" aria-hidden>
      <ellipse cx="32" cy="28" rx="28" ry="2.5" fill="rgba(0,0,0,.45)" />
      <path d="M4 20 Q4 14 10 13 L20 12 L27 5 Q29 3 33 3 L44 3 Q48 3 50 6 L55 12 Q61 13 61 18 L61 21 Q61 23 59 23 L6 23 Q4 23 4 21 Z" fill="#3B7DD8" />
      <path d="M29 6 L33 5 L43 5 L48 11 L25 11 Z" fill="#BFD9F2" opacity=".85" />
      <line x1="36" y1="5" x2="35" y2="11" stroke="#3B7DD8" strokeWidth="1.5" />
      <circle cx="40" cy="9" r="2.4" fill="#8A5A3C" />
      <rect x="57" y="14" width="4" height="3" rx="1" fill="#FFF3C4" />
      <path d="M61 15 L80 10 L80 22 Z" fill="rgba(255,243,196,.18)" />
      <rect className={`jr-brake ${braking ? 'on' : ''}`} x="3" y="14" width="3.5" height="4" rx="1" />
      {kavach && <circle cx="47" cy="16" r="2.2" fill="#F2A900" />}
      <circle cx="16" cy="23" r="5" fill="#1A1F26" /><circle cx="16" cy="23" r="2" fill="#8B98A8" />
      <circle cx="49" cy="23" r="5" fill="#1A1F26" /><circle cx="49" cy="23" r="2" fill="#8B98A8" />
    </svg>
  );
}

function Spark({ size = 14 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M12 0 C12.9 6.6 17.4 11.1 24 12 C17.4 12.9 12.9 17.4 12 24 C11.1 17.4 6.6 12.9 0 12 C6.6 11.1 11.1 6.6 12 0 Z" fill="#A78BFA" /></svg>;
}

export function RoadJourney({ route, variant = 'compact' }: { route: string; variant?: 'compact' | 'big' }) {
  // On Home (no stop of its own) the big strip tours the road by itself: start → 1 → … → 5 → start, while on screen.
  const [tour, setTour] = useState(-1);
  const box = useRef<HTMLElement>(null);
  const touring = variant === 'big' && !JOURNEY_STOPS.some((s) => s.route === route);
  useEffect(() => {
    if (!touring || reduced() || !box.current) return;
    let id = 0, visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(box.current);
    id = window.setInterval(() => { if (visible) setTour((t) => (t + 1 >= JOURNEY_STOPS.length ? -1 : t + 1)); }, 3800);
    return () => { clearInterval(id); io.disconnect(); };
  }, [touring]);
  const shownRoute = touring && tour >= 0 ? JOURNEY_STOPS[tour].route : route;
  const target = JOURNEY_STOPS.find((s) => s.route === shownRoute)?.x ?? START_X;
  const [pos, setPos] = useState(() => (reduced() ? target : carPos));
  const [moving, setMoving] = useState(false);
  const [ev, setEv] = useState<JourneyEvent | null>(() => lastJourney());
  const [flash, setFlash] = useState(0);
  const raf = useRef(0);

  // drive to the stop for this page
  useEffect(() => {
    if (reduced()) { carPos = target; setPos(target); return; }
    const from = carPos, d = target - from;
    if (Math.abs(d) < 0.001) { setPos(target); return; }
    const dur = 900 + Math.abs(d) * 2200, t0 = performance.now();
    setMoving(true);
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // ease in-out
      carPos = from + d * e; setPos(carPos);
      if (k < 1) raf.current = requestAnimationFrame(step); else setMoving(false);
    };
    raf.current = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf.current); setMoving(false); };
  }, [target]);

  // react to real outcomes from the game and the simulator
  useEffect(() => onJourney((e) => { setEv(e); setFlash((f) => f + 1); }), []);
  const [, rerender] = useState(0);
  useEffect(() => { if (!flash) return; const id = setTimeout(() => rerender((x) => x + 1), 6100); return () => clearTimeout(id); }, [flash]);

  const inFog = pos > FOG0 && pos < FOG1;
  const speed = inFog ? 35 : 75;
  const braking = (moving && Math.abs(target - pos) < 0.06) || (pos > SIGN_X - 0.02 && pos < SIGN_X + 0.05 && moving);
  const busShown = pos > FOG0 - 0.01 || ev !== null;
  const recent = ev && Date.now() - ev.at < 6000;
  const pct = (x: number) => `${x * 100}%`;
  const here = JOURNEY_STOPS.find((s) => s.route === route);

  return (
    <nav ref={box} className={`journey ${variant}`} aria-label="Tour road: five stops">
      {variant === 'big' && !reduced() && (
        <video className="journey-video" src="./img/3d/sk-flythrough.mp4" poster="./img/3d/sk-fog-highway.jpg" autoPlay muted loop playsInline aria-hidden />
      )}
      {variant === 'big' && reduced() && <img className="journey-video" src="./img/3d/sk-fog-highway.jpg" alt="" aria-hidden />}
      <div className="journey-shade" aria-hidden />
      {variant === 'big' && (
        <div className="journey-head">
          <div>
            <div className="kicker">The tour road · five stops</div>
            <h2 className="sec-h" style={{ margin: '4px 0 0' }}>Ride along with Asha.</h2>
          </div>
          <span className="label sim">Animation · simulated</span>
        </div>
      )}
      <div className="journey-road">
        <svg className="journey-svg" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden>
          <rect x="0" y="14" width="1000" height="36" fill="#121A24" />
          <rect x="0" y="13" width="1000" height="2" fill="#3A4A60" />
          <rect x="0" y="49" width="1000" height="2" fill="#3A4A60" />
          <line x1="0" y1="32" x2="1000" y2="32" stroke="#5B6F88" strokeWidth="1.6" strokeDasharray="14 12" className="jr-dash" />
          {JOURNEY_STOPS.map((s) => <rect key={s.route} x={s.x * 1000 - 1} y="10" width="2" height="44" fill={s.route === shownRoute ? '#E8EEF4' : '#314157'} />)}
        </svg>
        {/* fog rolling over the Mathura stretch */}
        <div className="jr-fog" style={{ left: pct(FOG0), width: pct(FOG1 - FOG0) }} aria-hidden><span /><span /><span /></div>
        {/* roadside sign: 75 outside fog, 35 once the car is in it */}
        <div className={`jr-sign ${inFog ? 'fog' : ''}`} style={{ left: pct(SIGN_X) }} aria-hidden>
          <span className="jr-sign-face">{speed}</span><span className="jr-sign-pole" />
          <span className="jr-gemini" title="Gemini explains the speed in words; the number comes from the engine"><Spark size={11} /> Gemini explains</span>
        </div>
        {/* stopped traffic ahead */}
        {busShown && (
          <div className="jr-bus" style={{ left: pct(BUS_X) }} aria-hidden>
            <svg viewBox="0 0 70 30" width="100%" height="100%"><rect x="2" y="4" width="66" height="20" rx="4" fill="#C9D4E0" /><rect x="8" y="8" width="44" height="7" rx="1.5" fill="#2A3646" /><circle className="jr-hazard" cx="4" cy="20" r="2.4" fill="#FF9F43" /><circle cx="17" cy="25" r="4.5" fill="#1A1F26" /><circle cx="55" cy="25" r="4.5" fill="#1A1F26" /></svg>
            <span className="jr-bus-label">Stopped traffic ahead</span>
          </div>
        )}
        {/* the car, its safe-speed chip, and Asha riding along */}
        <div className={`jr-car ${moving ? 'moving' : ''} ${pos > 0.6 ? 'near-end' : ''} ${recent ? `ev-${ev!.kind}` : ''}`} style={{ left: pct(pos) }} key={recent ? `f${flash}` : 'car'}>
          <span className="jr-chip"><b>{speed}</b> km/h safe</span>
          <span className="jr-car-body"><Car braking={braking || inFog} kavach={shownRoute !== 'replay'} /></span>
          <span className="jr-asha"><AshaSvg arm="wave" /></span>
          {recent && <span className={`jr-result ${ev!.kind}`} role="status">{ev!.kind === 'stopped' ? '✓' : '✕'} {ev!.source === 'game' ? 'Game' : 'Drive'}{ev!.demo ? ' (demo)' : ''}: {ev!.text}</span>}
        </div>
      </div>
      <ol className="journey-stops">
        {JOURNEY_STOPS.map((s, i) => (
          <li key={s.route} style={{ left: pct(s.x) }} className={s.route === shownRoute ? 'here' : ''}>
            <a href={s.href} aria-current={s.route === route ? 'step' : undefined} title={s.caption}>
              <span className="n">{i + 1}</span>
              <span className="t">{s.label}</span>
              <span className="c">{s.caption}</span>
            </a>
          </li>
        ))}
      </ol>
      {variant === 'compact' && here && <div className="journey-here sr-only">You are at stop: {here.label}. {here.caption}</div>}
      {ev && !recent && variant === 'big' && (
        <div className={`journey-last ${ev.kind}`}>Last {ev.source === 'game' ? 'game' : 'drive'} round{ev.withKavach ? ' with Sadak Kavach' : ' without help'}: {ev.kind === 'stopped' ? '✓' : '✕'} {ev.text}</div>
      )}
    </nav>
  );
}
