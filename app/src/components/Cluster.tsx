import { useEffect, useRef } from 'react';
import type { Advisory, Constraint } from '../engine/safeSpeed';
import { hasGesture, speak, t, type Lang } from '../lib/i18n';
import { Icon } from './Sign';

const MAX = 140;
const A0 = 135, SWEEP = 270;
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const arc = (cx: number, cy: number, r: number, d0: number, d1: number) => {
  const [x0, y0] = polar(cx, cy, r, d0), [x1, y1] = polar(cx, cy, r, d1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
const deg = (kmh: number) => A0 + (Math.max(0, Math.min(MAX, kmh)) / MAX) * SWEEP;


const LEVEL_LABEL: Record<string, string> = { clear: 'CLEAR', advisory: 'ADVISORY', caution: 'CAUTION', warning: 'WARNING', critical: 'CRITICAL' };

export function Gauge({ advisory, speedKmh, size = 300 }: { advisory: Advisory; speedKmh: number; size?: number }) {
  const c = size / 2, r = size * 0.42;
  const lvColor = `var(--${advisory.level === 'clear' || advisory.level === 'advisory' ? 'safe' : advisory.level})`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: 'visible' }}>
      <path d={arc(c, c, r, A0, A0 + SWEEP)} stroke="#262B30" strokeWidth={size * 0.05} fill="none" strokeLinecap="round" />
      {Array.from({ length: 15 }, (_, i) => {
        const d = A0 + (i / 14) * SWEEP;
        const [x0, y0] = polar(c, c, r - size * 0.06, d), [x1, y1] = polar(c, c, r - size * (i % 2 ? 0.075 : 0.095), d);
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#3A3F44" strokeWidth={i % 2 ? 1 : 2} />;
      })}
      {[0, 20, 40, 60, 80, 100, 120, 140].map((v) => {
        const [x, y] = polar(c, c, r - size * 0.15, deg(v));
        return <text key={v} x={x} y={y} fill="#6B7076" fontSize={size * 0.04} textAnchor="middle" dominantBaseline="middle" fontFamily="Inter">{v}</text>;
      })}
      <path d={arc(c, c, r, A0, deg(advisory.safeKmh))} stroke="var(--safe)" strokeWidth={size * 0.05} fill="none" strokeLinecap="round" style={{ transition: 'd 250ms ease' }} />
      {speedKmh > advisory.safeKmh + 1 && (
        <path d={arc(c, c, r, deg(advisory.safeKmh), deg(speedKmh))} stroke={lvColor} strokeWidth={size * 0.05} fill="none" />
      )}
      {(() => {
        const [x0, y0] = polar(c, c, r - size * 0.05, deg(speedKmh)), [x1, y1] = polar(c, c, r + size * 0.05, deg(speedKmh));
        return <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#fff" strokeWidth={4} strokeLinecap="round" />;
      })()}
      <text x={c} y={c - size * 0.16} textAnchor="middle" fill="var(--muted)" fontSize={size * 0.045} fontFamily="Inter" letterSpacing="2">SAFE SPEED</text>
      <text x={c} y={c + size * 0.06} textAnchor="middle" fill={lvColor} fontSize={size * 0.3} fontFamily="Inter" fontWeight={700}>{advisory.safeKmh}</text>
      <text x={c} y={c + size * 0.17} textAnchor="middle" fill="var(--text)" fontSize={size * 0.06} fontFamily="Inter" fontWeight={600}>
        {Math.round(speedKmh)} <tspan fill="var(--muted)" fontSize={size * 0.04}>km/h now</tspan>
      </text>
      <text x={c} y={c + size * 0.29} textAnchor="middle" fill={lvColor} fontSize={size * 0.045} fontFamily="Inter" fontWeight={700} letterSpacing="3">{LEVEL_LABEL[advisory.level]}</text>
    </svg>
  );
}

function fmtD(d: number) { return d < 1 ? 'now' : d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`; }

export function HazardStack({ constraints, max = 4, lang = 'en' }: { constraints: Constraint[]; max?: number; lang?: Lang }) {
  const list = constraints.filter((c) => c.kind !== 'legal').slice(0, max);
  if (!list.length) return <div className="muted" style={{ fontSize: 13, padding: '8px 2px' }}>{t(lang, 'noHazards')}</div>;
  return (
    <div className="grid" style={{ gap: 8 }}>
      {list.map((c, i) => (
        <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '34px 1fr auto', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: i === 0 ? '#262B30' : 'transparent', border: `1px solid ${i === 0 ? '#3A3F44' : 'transparent'}` }}>
          <div style={{ display: 'grid', placeItems: 'center', color: i === 0 ? 'var(--caution-o)' : '#8B98A8' }}><Icon name={c.kind} size={22} /></div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{lang === 'hi' && c.hi ? c.hi : c.en}</div>
            <div className="muted" style={{ fontSize: 12 }}>via {c.source} · {fmtD(c.distM)}</div>
          </div>
          <div className="digits" style={{ fontSize: 22, fontFamily: 'Inter', color: i === 0 ? 'var(--text)' : 'var(--muted)', textAlign: 'right' }}>{c.limitKmh > 150 ? '—' : Math.round(c.limitKmh)}<div className="muted" style={{ fontSize: 10, fontFamily: 'Inter', fontWeight: 500 }}>km/h</div></div>
        </div>
      ))}
    </div>
  );
}

/** Speaks the advisory when it changes meaningfully (new binding hazard or escalation). Silent until the user has tapped the page. */
export function useVoice(advisory: Advisory | null, enabled: boolean, lang: Lang) {
  const last = useRef<{ key: string; t: number }>({ key: '', t: 0 });
  useEffect(() => {
    if (!enabled || !advisory || !hasGesture()) return;
    if (advisory.level === 'clear') return;
    const key = `${advisory.binding.kind}-${advisory.level}-${advisory.safeKmh}-${lang}`;
    const now = performance.now();
    const escalate = advisory.level === 'critical' && !last.current.key.includes('critical');
    if (key === last.current.key || (!escalate && now - last.current.t < 4500)) return;
    last.current = { key, t: now };
    speak(lang === 'hi' && advisory.hi ? advisory.hi : advisory.en, lang === 'hi' && advisory.hi ? 'hi' : 'en', escalate);
  }, [advisory, enabled, lang]);
}

export function Caption({ advisory, lang }: { advisory: Advisory; lang: Lang }) {
  const hi = lang === 'hi' && !!advisory.hi;
  return (
    <div className={`lv-${advisory.level}`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: '#1E2226', border: '1px solid var(--border)', borderLeft: '4px solid var(--lv)' }}>
      <span className="tag">{hi ? 'हिन्दी' : 'EN'}</span>
      <span style={{ fontSize: 16, fontWeight: 600 }} lang={hi ? 'hi' : 'en'}>{hi ? advisory.hi : advisory.en}</span>
    </div>
  );
}
