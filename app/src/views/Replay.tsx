import { useEffect, useState } from 'react';
import { Label } from '../components/Sign';
import { speedToStopWithin, kmh } from '../engine/physics';

interface Series { label: string; color: string; pts: { t: number; m: number }[]; dash?: string; note: string }

const T0 = Date.parse('2025-12-15T12:00:00+05:30');
const T1 = Date.parse('2025-12-16T12:00:00+05:30');

function parseMetar(csv: string, label: string, color: string, note: string): Series {
  const pts = csv.trim().split('\n').slice(1).map((l) => l.split(',')).filter((c) => c[4] && c[4] !== 'M')
    .map((c) => ({ t: Date.parse(c[1].replace(' ', 'T') + ':00+05:30'), m: Math.max(20, parseFloat(c[4]) * 1609) }))
    .filter((p) => p.t >= T0 && p.t <= T1);
  return { label, color, pts, note };
}

export default function Replay() {
  const [series, setSeries] = useState<Series[]>([]);
  useEffect(() => {
    (async () => {
      const om = await (await fetch('./data/openmeteo-mathura-2025-12.json')).json();
      const fc: Series = {
        label: 'Forecast visibility at the crash site (Open-Meteo archived model run)', color: '#C9CCD0', dash: '6 5',
        note: 'What a weather-feed-only system would have used',
        pts: om.hourly.time.map((t: string, i: number) => ({ t: Date.parse(t + ':00+05:30'), m: Math.max(20, om.hourly.visibility[i]) })).filter((p: { t: number }) => p.t >= T0 && p.t <= T1),
      };
      const lk = parseMetar(await (await fetch('./data/metar-VILK-2025-12.csv')).text(), 'Observed: Lucknow airport (METAR)', '#F5A800', '~300 km east');
      const dl = parseMetar(await (await fetch('./data/metar-VIDP-2025-12.csv')).text(), 'Observed: Delhi airport (METAR)', '#5AA7E6', '~140 km north');
      setSeries([fc, lk, dl]);
    })().catch(() => {});
  }, []);

  const W = 900, H = 320, L = 60, R = 20, TT = 20, B = 40;
  const x = (t: number) => L + ((t - T0) / (T1 - T0)) * (W - L - R);
  const y = (m: number) => TT + (1 - (Math.log10(m) - 1) / (Math.log10(20000) - 1)) * (H - TT - B);
  const crash0 = Date.parse('2025-12-16T03:00:00+05:30'), crash1 = Date.parse('2025-12-16T06:30:00+05:30');
  const fcAtCrash = series[0]?.pts.find((p) => p.t >= Date.parse('2025-12-16T04:00:00+05:30'))?.m ?? 9740;

  return (
    <div className="page grid" style={{ maxWidth: 1200, margin: '0 auto', alignContent: 'start' }}>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div className="h-display" style={{ fontSize: 24, lineHeight: 1.25 }}>Mathura, Yamuna Expressway · night of 15–16 Dec 2025</div>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>Buses and cars piled up and caught fire near milestone 127 in dense fog. 13 people died. The posted fog limit was 75 km/h.</div>
          </div>
          <div className="row"><Label kind="real">Real archived data</Label><Label kind="sim">Crash window approximate</Label></div>
        </div>
      </div>
      <div className="card">
        <h3>What the data says about visibility that night</h3>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
          <rect x={x(crash0)} y={TT} width={x(crash1) - x(crash0)} height={H - TT - B} fill="rgba(215,38,30,0.12)" />
          <text x={x(crash0) + 6} y={TT + 14} fill="#D7261E" fontSize={12}>reported crash window (early morning)</text>
          {[10, 50, 100, 500, 1000, 5000, 10000].map((m) => (
            <g key={m}><line x1={L} x2={W - R} y1={y(m)} y2={y(m)} stroke="#262B30" /><text x={L - 8} y={y(m) + 4} fill="#6B7076" fontSize={11} textAnchor="end">{m >= 1000 ? `${m / 1000} km` : `${m} m`}</text></g>
          ))}
          {Array.from({ length: 9 }, (_, i) => T0 + i * 3 * 3600e3).map((t) => (
            <text key={t} x={x(t)} y={H - 16} fill="#6B7076" fontSize={11} textAnchor="middle">{new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hour12: false })}</text>
          ))}
          {series.map((s) => (
            <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2.2} strokeDasharray={s.dash} points={s.pts.map((p) => `${x(p.t)},${y(p.m)}`).join(' ')} />
          ))}
          <line x1={L} x2={W - R} y1={y(50)} y2={y(50)} stroke="#D7261E" strokeDasharray="2 4" />
          <text x={W - R - 4} y={y(50) - 6} fill="#D7261E" fontSize={11} textAnchor="end">dense fog (≤ 50 m)</text>
        </svg>
        <div className="row" style={{ gap: 18 }}>
          {series.map((s) => <span key={s.label} style={{ fontSize: 12.5 }}><span style={{ display: 'inline-block', width: 18, height: 3, background: s.color, verticalAlign: 'middle', marginRight: 6 }} />{s.label} <span className="muted">· {s.note}</span></span>)}
        </div>
      </div>
      <div className="cols-3">
        <div className="card" style={{ borderColor: '#3A3F44' }}>
          <h3>Forecast-only system</h3>
          <div className="digits" style={{ fontSize: 48, color: 'var(--accent)' }}>75 <span style={{ fontSize: 18 }}>km/h</span></div>
          <p className="muted" style={{ fontSize: 13 }}>The archived forecast for the crash site said <b style={{ color: 'var(--text)' }}>{Math.round(fcAtCrash).toLocaleString('en-IN')} m</b> visibility at 4 am. A system built only on forecasts would have stayed silent.</p>
        </div>
        <div className="card" style={{ borderColor: '#3A3F44' }}>
          <h3>On-road sensing (vehicle + roadside)</h3>
          <div className="digits" style={{ fontSize: 48, color: 'var(--safe)' }}>{Math.floor(kmh(speedToStopWithin(40)) / 5) * 5} <span style={{ fontSize: 18 }}>km/h</span></div>
          <p className="muted" style={{ fontSize: 13 }}>If cameras and roadside sensors measure ~40 m of fog, the stop-within-sight speed is {Math.round(kmh(speedToStopWithin(40)))} km/h on a dry road (2.5 s reaction, IRC design friction). The fixed sign allowed 75.</p>
        </div>
        <div className="card" style={{ borderColor: '#3A3F44' }}>
          <h3>Stopped-traffic warning</h3>
          <div className="digits" style={{ fontSize: 48, color: 'var(--warning)' }}>3 <span style={{ fontSize: 18 }}>km</span></div>
          <p className="muted" style={{ fontSize: 13 }}>Every vehicle within 3 km behind the first impact gets "Stopped traffic ahead" in Hindi and English: in-car, on VMS signs, and as a geo-targeted CAP alert for the cell broadcast system (production path, authority-operated).</p>
        </div>
      </div>
      <div className="card">
        <h3>Honest limits of this replay</h3>
        <ul className="muted" style={{ fontSize: 13, lineHeight: 1.7, margin: 0 }}>
          <li>We have no visibility measurement at the crash site itself. Airport METARs are 140–300 km away and show fog/mist developing that night; news reports describe dense fog at the site.</li>
          <li>The finding we can stand behind: the <b>model forecast missed the fog at Mathura</b>. That is why Sadak Kavach weights on-road sensing far above weather feeds.</li>
          <li>This replay shows what the system would have computed. It does not prove that lives would have been saved.</li>
        </ul>
      </div>
    </div>
  );
}
