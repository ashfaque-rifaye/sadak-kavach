// The visual language of the rebuild: the Indian speed-limit roundel, the honesty labels, inline SVG icons,
// and the driver display (design-canvas/SK-Driver.dc.html). Also a small in-page demo drive, so no driver
// screen ever opens on an empty "waiting" card.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Advisory, Constraint } from '../engine/safeSpeed';
import { kmh } from '../engine/physics';
import { SCENARIOS } from '../sim/scenarios';
import { DEFAULT_SENSORS, loadRoute, nearestStalledGap, newEgo, step, type Route, type Scenario } from '../sim/world';
import { setVoice, t, usePrefs, type Lang } from '../lib/i18n';

/* ---------------- honesty labels ---------------- */
export type LabelKind = 'real' | 'live' | 'sim' | 'design' | 'untested';
const LABEL_TEXT: Record<LabelKind, string> = { real: 'Real data', live: 'Live', sim: 'Simulated', design: 'Design · untested', untested: 'Untested' };
/** One label component, neutral colours, always the same shapes: REAL DATA, LIVE, SIMULATED (dashed), DESIGN · UNTESTED. */
export function Label({ kind, children }: { kind: LabelKind; children?: ReactNode }) {
  return <span className={`label ${kind}`}>{children ?? LABEL_TEXT[kind]}</span>;
}

/* ---------------- icons (inline SVG, no emoji) ---------------- */
type IconProps = { size?: number; color?: string };
export function Icon({ name, size = 22, color = 'currentColor' }: IconProps & { name: string }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'fog': case 'visibility': return <svg {...p}><path d="M3 8h13M5 12h15M3 16h12" /></svg>;
    case 'headlights': return <svg {...p}><path d="M10 6a6 6 0 0 0 0 12V6Z" /><path d="M14 8h7M14 12h7M14 16h7" /></svg>;
    case 'curve': return <svg {...p}><path d="M6 20V12a5 5 0 0 1 5-5h7" /><path d="m15 4 3 3-3 3" /></svg>;
    case 'pothole': return <svg {...p}><path d="M3 15h4l2-3h6l2 3h4" /><path d="M3 19h18" /></svg>;
    case 'speedBreaker': return <svg {...p}><path d="M2 17h4c2 0 2-5 6-5s4 5 6 5h4" /></svg>;
    case 'pedestrian': return <svg {...p}><circle cx="12" cy="4.5" r="1.8" /><path d="m9 21 2-6 3 3v3M10 9l2-2 3 4 3 1M12 7l-1 5" /></svg>;
    case 'animal': return <svg {...p}><path d="M5 9h11l3 2v3h-2v5M7 9v10M16 14H7M5 9 3 7M19 11l2-2" /></svg>;
    case 'stoppedTraffic': return <svg {...p}><rect x="4" y="7" width="16" height="9" rx="2" /><path d="M7 16v3M17 16v3M4 12h16" /></svg>;
    case 'villageZone': return <svg {...p}><path d="M3 11 9 6l6 5v9H3v-9ZM15 13l3-3 3 3v7h-6" /></svg>;
    case 'legal': return <svg {...p}><circle cx="12" cy="12" r="8" /></svg>;
    case 'check': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>;
    case 'speaker': return <svg {...p}><path d="M11 5 6 9H3v6h3l5 4V5ZM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" /></svg>;
    case 'mute': return <svg {...p}><path d="M11 5 6 9H3v6h3l5 4V5ZM22 9l-6 6M16 9l6 6" /></svg>;
    case 'play': return <svg {...p}><path d="M7 5v14l12-7L7 5Z" /></svg>;
    case 'restart': return <svg {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>;
    case 'arrow': return <svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case 'back': return <svg {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
    default: return <svg {...p}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17v.5" /></svg>;
  }
}
/** Red warning triangle, the Indian hazard-sign shape. */
export function HazardSign({ size = 40 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M12 2 1 21h22L12 2Z" fill="#D7261E" /><path d="M12 9v5M12 17.5v.5" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" /></svg>;
}
/** The Sadak Kavach mark: a shield whose road vanishes into fog under a live speed roundel (public/brand/sk-mark.svg). */
export function BrandMark({ size = 28 }: { size?: number }) {
  return <img src="./brand/sk-mark.svg" width={size} height={size} alt="" aria-hidden="true" style={{ display: 'block', flex: 'none' }} />;
}

/* ---------------- the roundel ---------------- */
/** The safe speed as an Indian speed-limit sign. When the driver is over it, the sign itself flashes and grows (no banner). */
export function Roundel({ kmhValue, size = 232, over = false, label }: { kmhValue: number; size?: number; over?: boolean; label?: string }) {
  const v = Math.round(kmhValue);
  return (
    <div className={`roundel ${v >= 100 ? 'n3' : ''} ${over ? 'over' : ''}`} style={{ ['--size' as string]: `${size}px` }} role="img" aria-label={label ?? `Safe speed ${v} kilometres per hour${over ? ', you are over it' : ''}`}>
      <span className="roundel-num">{v}</span>
    </div>
  );
}

/* ---------------- plain-language pieces of the driver display ---------------- */
const SHORT: Record<string, string> = {
  legal: 'Limit', visibility: 'Fog', headlights: 'Headlights', curve: 'Curve', pothole: 'Pothole', speedBreaker: 'Breaker',
  pedestrian: 'People', animal: 'Animal', stoppedTraffic: 'Stopped traffic', villageZone: 'Village',
};
const ACTION: Record<string, string> = {
  stoppedTraffic: 'brake gently now', pedestrian: 'slow down, be ready to stop', animal: 'slow down, be ready to stop',
  curve: 'ease off before the bend', pothole: 'slow down, hold the wheel straight', speedBreaker: 'slow down for the breaker',
  villageZone: 'watch for people on the road', visibility: 'slow to the safe speed, low beam and fog lamps on',
  headlights: 'low beams show only about 60 m', legal: 'keep to the posted limit',
};
const SOURCE: Record<string, string> = {
  v2x: 'Warned by a car ahead', roadside: 'Roadside sensor', camera: 'Seen by the camera', radar: 'Radar', imu: 'Felt by the motion sensor',
  map: 'From the map', crowd: 'Reported by other drivers', weather: 'Weather feed', law: 'Posted limit',
};
const fmtD = (d: number) => (d < 1 ? 'here' : d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);

export function causeLine(a: Advisory, lang: Lang) {
  const b = a.binding;
  if (b.kind === 'legal') return lang === 'hi' ? `रास्ता साफ़ · सीमा ${a.safeKmh}` : `Clear road · limit ${a.safeKmh}`;
  if (lang === 'hi' && b.hi) return b.hi;
  return b.en;
}

/** The one alert to show now: the nearest-limiting hazard ahead, otherwise the binding constraint. */
export function pickAlert(a: Advisory): Constraint | null {
  const list = a.constraints.filter((c) => c.kind !== 'legal' && c.limitKmh < 150);
  if (!list.length) return null;
  // The cause line under the sign already names a fog/headlight limit, so the card shows the next hazard ahead if there is one.
  if (a.binding.kind === 'visibility' || a.binding.kind === 'headlights') return list.find((c) => c.distM > 1 && c.kind !== a.binding.kind) ?? list[0];
  return list[0];
}

export function AlertCard({ advisory, lang }: { advisory: Advisory; lang: Lang }) {
  const c = pickAlert(advisory);
  if (!c) {
    return (
      <div className="alert-card" role="status">
        <Icon name="check" size={36} color="#7FD3A2" />
        <div><div className="t">{t(lang, 'noHazards')}</div><div className="a">{lang === 'hi' ? 'सामान्य गति सीमा लागू' : 'The posted limit applies'}</div></div>
      </div>
    );
  }
  const sev = advisory.level === 'critical' || c.kind === 'stoppedTraffic' ? 'critical' : 'caution';
  const head = lang === 'hi' && c.hi ? c.hi : c.distM > 1 ? `${SHORT[c.kind] ?? c.en} in ${fmtD(c.distM)}` : c.en;
  return (
    <div className={`alert-card ${sev}`} role="status">
      {sev === 'critical' ? <HazardSign size={40} /> : <span style={{ color: 'var(--caution-o)', flex: 'none' }}><Icon name={c.kind} size={36} /></span>}
      <div style={{ minWidth: 0 }}>
        <div className="t" lang={lang === 'hi' && c.hi ? 'hi' : 'en'}>{head}</div>
        <div className="a">{SOURCE[c.source] ?? c.source} · {ACTION[c.kind] ?? `slow to ${Math.round(c.limitKmh)}`}</div>
      </div>
    </div>
  );
}

export function LimitChips({ advisory }: { advisory: Advisory }) {
  const list = advisory.constraints.filter((c) => c.limitKmh < 150).slice(0, 5);
  return (
    <div className="chips" aria-label="Limit for each hazard">
      {list.map((c) => (
        <span key={c.id} className={`chip ${c.id === advisory.binding.id ? 'bind' : ''}`}>
          {SHORT[c.kind] ?? c.kind}{c.kind === 'visibility' ? ` ${c.en.match(/(\d+) m/)?.[1] ?? ''} m` : c.distM > 1 ? ` ${fmtD(c.distM)}` : ''} → {Math.round(c.limitKmh)}
        </span>
      ))}
    </div>
  );
}

export function SpeedGap({ safeKmh, speedKmh }: { safeKmh: number; speedKmh: number }) {
  const sp = Math.round(speedKmh), gap = sp - safeKmh, over = gap > 3;
  const fill = Math.max(4, Math.min(100, (sp / Math.max(1, safeKmh)) * 50));
  return (
    <div className="dd-speed">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="muted" style={{ fontSize: 13 }}>Your speed</div>
        <div className="dd-speed-num">{sp}<small> km/h</small></div>
      </div>
      <div className="dd-gap">
        <div className={`dd-gap-text ${over ? 'over' : 'ok'}`}>{over ? `Slow down by ${gap}` : sp < 2 ? 'Stopped' : 'Within the safe speed'}</div>
        <div className={`dd-bar ${over ? '' : 'ok'}`} aria-hidden><div style={{ width: `${fill}%` }} /></div>
      </div>
    </div>
  );
}

/**
 * The driver display. `wide` lays it out in two columns (sign on the left) for a tablet or laptop;
 * otherwise it is the phone layout from SK-Driver.dc.html.
 */
export function DriverDisplay({ advisory, speedKmh, place, sub, label, size = 232, wide = false, showHead = true, showActions = true, extra }: {
  advisory: Advisory; speedKmh: number; place?: string; sub?: string; label?: ReactNode; size?: number; wide?: boolean; showHead?: boolean; showActions?: boolean; extra?: ReactNode;
}) {
  const { lang, voice } = usePrefs();
  const over = speedKmh > advisory.safeKmh + 3;
  const other = lang === 'hi' ? advisory.en : advisory.hi;
  const hero = (
    <div className="dd-hero">
      <div className="kicker">{lang === 'hi' ? 'यहाँ सुरक्षित गति' : 'Safe speed here'}</div>
      <Roundel kmhValue={advisory.safeKmh} size={size} over={over} />
      <div className={`dd-cause c-${advisory.binding.kind === 'legal' ? 'clear' : advisory.level === 'advisory' || advisory.level === 'clear' ? 'caution' : advisory.level}`} lang={lang}>
        {advisory.binding.kind !== 'legal' && <Icon name={advisory.binding.kind} size={22} />}
        <span>{causeLine(advisory, lang)}</span>
      </div>
      {other && <div className={lang === 'hi' ? '' : 'dd-hi'} lang={lang === 'hi' ? 'en' : 'hi'} style={lang === 'hi' ? { fontSize: 15, color: '#C9CCD0' } : undefined}>{other}</div>}
    </div>
  );
  const head = showHead && (place || label) ? (
    <div className="dd-head">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        {place && <div className="dd-place">{place}</div>}
        {sub && <div className="dd-sub">{sub}</div>}
      </div>
      {label}
    </div>
  ) : null;
  const rest = (
    <>
      <SpeedGap safeKmh={advisory.safeKmh} speedKmh={speedKmh} />
      <AlertCard advisory={advisory} lang={lang} />
      <LimitChips advisory={advisory} />
      {showActions && (
        <div className="dd-actions">
          <button className={`btn ${voice ? 'primary' : ''}`} style={{ flex: 1 }} onClick={() => setVoice(!voice)} aria-pressed={voice}>
            <Icon name={voice ? 'speaker' : 'mute'} size={20} /> {voice ? t(lang, 'voiceOn') : t(lang, 'voiceOff')} · {lang === 'hi' ? 'हिन्दी' : 'English'}
          </button>
        </div>
      )}
      {extra}
    </>
  );
  if (wide) {
    return (
      <div className="dd" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 32, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{head}{hero}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{rest}</div>
      </div>
    );
  }
  return <div className="dd">{head}{hero}{rest}</div>;
}

/* ---------------- in-page demo drive ---------------- */
export interface DemoState { advisory: Advisory; speedKmh: number; km: number; visM: number; visTrue: number; gapM: number | null; night: boolean; title: string; outcome: string | null }

/**
 * Runs the Yamuna fog scenario in this page (no relay, nothing sent anywhere): the same simulator and engine as
 * the Drive screen, with the driver following the safe speed. Loops when the run ends.
 */
export function useDemoDrive(enabled: boolean, speed = 2): DemoState | null {
  const [st, setSt] = useState<DemoState | null>(null);
  const route = useRef<Route | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0, alive = true, last = performance.now(), lastUi = 0, endAt = 0, tSim = 0;
    let sc: Scenario = structuredClone(SCENARIOS[0]);
    let ego = newEgo(sc, 'advise');
    const reset = () => { sc = structuredClone(SCENARIOS[0]); ego = newEgo(sc, 'advise'); ego.s += 2800; tSim = 0; endAt = 0; };
    reset();
    const go = (r: Route) => {
      const loop = (now: number) => {
        if (!alive) return;
        const dtReal = Math.min(0.25, (now - last) / 1000); last = now;
        const sub = Math.max(1, Math.ceil((dtReal * speed) / 0.02));
        let tk = null;
        for (let i = 0; i < sub; i++) { const dt = (dtReal * speed) / sub; tSim += dt; tk = step(sc, r, ego, DEFAULT_SENSORS, tSim, dt); }
        const done = !!ego.crashed || ego.s > r.length - 60 || (ego.v < 0.3 && (nearestStalledGap(sc, ego.s)?.gapM ?? 999) < 80);
        if (done && !endAt) endAt = now;
        if (endAt && now - endAt > 4000) reset();
        if (tk && now - lastUi > 66) {
          lastUi = now;
          const g = nearestStalledGap(sc, ego.s);
          setSt({
            advisory: tk.advisory, speedKmh: kmh(ego.v), km: ego.s / 1000, visM: tk.visFused.m, visTrue: tk.visTrue, gapM: g ? g.gapM : null, night: sc.night, title: sc.title,
            outcome: ego.crashed ? `Collision: ${ego.crashed}` : done && g ? `Stopped safely ${Math.round(g.gapM)} m short of the ${g.label.toLowerCase()}` : null,
          });
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    };
    if (route.current) go(route.current);
    else loadRoute(sc.routeId).then((r) => { route.current = r; if (alive) go(r); }).catch(() => { /* offline: no demo */ });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [enabled, speed]);
  return enabled ? st : null;
}
