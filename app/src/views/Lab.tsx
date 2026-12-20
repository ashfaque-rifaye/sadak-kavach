import { useEffect, useMemo, useRef, useState } from 'react';
import { useExplain } from '../lib/ai';
import { usePrefs } from '../lib/i18n';
import { AiReason } from '../components/Ai';
import { FogBand } from '../components/Fx';
import { computeAdvisory } from '../engine/safeSpeed';
import { DEFAULT_PARAMS, runPileup, type ExperimentRow, type PileupParams, type PileupResult } from '../sim/pileup';

function Lane({ res, frameIdx, vis, title, accent }: { res: PileupResult; frameIdx: number; vis: number; title: string; accent: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = cv.clientWidth, H = 150, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const f = res.frames[Math.min(frameIdx, res.frames.length - 1)];
    // view window: from incident (x≈ lead position) back 700 m
    const lead = f.xs[0];
    const span = 600, k = (W - 40) / span;
    const X = (x: number) => W - 20 - (lead - x) * k;
    g.fillStyle = '#0E1012'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2b3138'; g.fillRect(0, 50, W, 56);
    g.strokeStyle = 'rgba(240,240,220,0.5)'; g.setLineDash([10, 14]); g.beginPath(); g.moveTo(0, 78); g.lineTo(W, 78); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < f.xs.length; i++) {
      const x = X(f.xs[i]); if (x < -20) continue;
      const len = (res.frames[0].xs[i] !== undefined ? 1 : 1) * (i === 0 ? 12 : 5) * k;
      g.fillStyle = f.crashed[i] ? '#D7261E' : f.warned[i] ? '#5AA7E6' : '#c9d4de';
      g.fillRect(x - Math.max(4, len), 62, Math.max(4, len), 10);
      if (f.crashed[i]) { g.fillStyle = 'rgba(215,38,30,0.25)'; g.beginPath(); g.arc(x, 67, 14, 0, 7); g.fill(); }
    }
    // fog: each driver sees only `vis` metres — draw fog density as a gradient band legend
    g.fillStyle = 'rgba(205,212,218,0.10)'; g.fillRect(0, 50, W, 56);
    // scale bar = visibility
    g.fillStyle = '#9AA0A6'; g.font = '11px JetBrains Mono';
    g.fillRect(20, 122, vis * k, 3); g.fillText(`visibility ${vis} m`, 20 + vis * k + 8, 126);
    g.fillText(`t = ${f.t.toFixed(0)} s`, W - 90, 20);
    g.fillStyle = accent; g.font = '600 13px Inter'; g.fillText(title, 20, 24);
    const crashedNow = f.crashed.filter(Boolean).length - 1;
    g.fillStyle = crashedNow > 0 ? '#D7261E' : '#5AA7E6'; g.font = '800 22px Inter';
    g.fillText(`${Math.max(0, crashedNow)} vehicles hit`, 20, 44 + 0);
  }, [res, frameIdx, vis, title, accent]);
  return <canvas ref={ref} style={{ width: '100%', height: 150, display: 'block', borderRadius: 12, border: '1px solid var(--border)' }} />;
}

function Bars({ rows, vis }: { rows: ExperimentRow[]; vis: number }) {
  const sel = rows.filter((r) => r.visibilityM === vis && r.surface === 'dry');
  const max = Math.max(1, ...sel.map((r) => r.meanInvolved));
  return (
    <div className="grid" style={{ gap: 8 }}>
      {sel.map((r) => (
        <div key={r.label} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <div style={{ height: 14, background: '#262B30', borderRadius: 7, overflow: 'hidden' }}>
            <div style={{ width: `${(r.meanInvolved / max) * 100}%`, height: '100%', background: r.label.startsWith('Today') ? 'var(--critical)' : r.label.startsWith('Sadak') ? 'var(--safe)' : 'var(--warning)', transition: 'width .4s' }} />
          </div>
          <span className="digits" style={{ fontSize: 18, textAlign: 'right' }}>{r.meanInvolved.toFixed(1)}</span>
        </div>
      ))}
    </div>
  );
}

export default function Lab() {
  const [vis, setVis] = useState(50);
  const [comply, setComply] = useState(0.6);
  const [pen, setPen] = useState(0.4);
  const [seed, setSeed] = useState(11);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [exp, setExp] = useState<{ rows: ExperimentRow[]; runsPerCell: number } | null>(null);

  useEffect(() => { fetch('./data/experiments.json').then((r) => r.json()).then(setExp).catch(() => {}); }, []);

  const base: PileupParams = useMemo(() => ({ ...DEFAULT_PARAMS, visibilityM: vis, seed, durationS: 150 }), [vis, seed]);
  const today = useMemo(() => runPileup({ ...base, system: { ...base.system, enabled: false } }, true), [base]);
  const kavach = useMemo(() => runPileup({ ...base, system: { ...base.system, enabled: true, advisoryCompliance: comply, connectedPenetration: pen } }, true), [base, comply, pen]);
  useEffect(() => { setFrame(0); }, [today, kavach]);
  // The lab's advisory number comes from the pile-up model. For the words, run the same deterministic engine on this
  // fog and the stalled queue; Gemini only explains that engine result (never changes it).
  const { lang } = usePrefs();
  const labAdv = useMemo(() => computeAdvisory({
    speedKmh: 75, legalLimitKmh: 75, visibilityM: vis, visibilitySource: 'roadside', night: true, streetLit: false, rainMmH: 0, grade: 0, superelevation: 0,
    hazards: [{ kind: 'stoppedTraffic', distM: 400, source: 'v2x', confidence: 0.9 }],
  }), [vis]);
  const why = useExplain(labAdv, 75, vis, lang, 600);
  useEffect(() => {
    if (!playing) return;
    const i = setInterval(() => setFrame((f) => (f + 1 >= today.frames.length ? 0 : f + 1)), 50);
    return () => clearInterval(i);
  }, [playing, today]);

  return (
    <div className="page lab">
      <div className="grid">
        <div className="card">
          <h3>Same fog, same drivers, same stalled bus</h3>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, marginTop: 0 }}>
            30 vehicles (15% buses/trucks) on one lane at night. At t = 20 s the front vehicle stops abruptly, like the first impact at Mathura.
            Drivers follow the Intelligent Driver Model. They see a vehicle only inside the visibility distance and need 1.8 ± 0.5 s to react to a surprise.
            Both lanes use identical random drivers (common random numbers).
          </p>
          <label className="muted" style={{ fontSize: 12 }}>Visibility: {vis} m</label>
          <input type="range" min={20} max={200} step={10} value={vis} onChange={(e) => setVis(+e.target.value)} />
          <FogBand visM={vis} label="Fog density (simulated)" compact />
          <label className="muted" style={{ fontSize: 12 }}>Drivers who follow the advisory speed: {Math.round(comply * 100)}%</label>
          <input type="range" min={0} max={1} step={0.05} value={comply} onChange={(e) => setComply(+e.target.value)} />
          <label className="muted" style={{ fontSize: 12 }}>Vehicles reached by queue warning: {Math.round(pen * 100)}%</label>
          <input type="range" min={0} max={1} step={0.05} value={pen} onChange={(e) => setPen(+e.target.value)} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn primary" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
            <button className="btn" onClick={() => setSeed(seed + 1)}>New traffic (seed {seed})</button>
          </div>
        </div>
        <div className="card">
          <h3>This run</h3>
          <table><tbody>
            <tr><th></th><th>Today</th><th>Sadak Kavach</th></tr>
            <tr><td>Vehicles hit</td><td className="digits" style={{ fontSize: 18, color: 'var(--critical)' }}>{today.vehiclesInvolved}</td><td className="digits" style={{ fontSize: 18, color: 'var(--safe)' }}>{kavach.vehiclesInvolved}</td></tr>
            <tr><td>Worst impact speed</td><td>{today.maxClosingKmh.toFixed(0)} km/h</td><td>{kavach.maxClosingKmh.toFixed(0)} km/h</td></tr>
            <tr><td>Advisory speed</td><td className="muted">fixed 75 sign</td><td>{today.advisoryKmh.toFixed(0)} km/h</td></tr>
          </tbody></table>
          {why && (
            <div style={{ marginTop: 12 }}>
              <AiReason driver={why.driver} why={why.why} source={why.source} ms={why.ms} twinkle>
                <div className="muted" style={{ fontSize: 11.5 }}>Engine number for {vis} m fog with a stopped queue 400 m ahead: <b className="digits">{labAdv.safeKmh} km/h</b> (deterministic). AI words it; it never sets it.</div>
              </AiReason>
            </div>
          )}
        </div>
      </div>
      <div className="grid">
        <Lane res={today} frameIdx={frame} vis={vis} title="TODAY · fixed 75 km/h fog sign, no warning" accent="#F5A800" />
        <Lane res={kavach} frameIdx={frame} vis={vis} title="SADAK KAVACH · live safe speed + stopped-traffic warning" accent="#5AA7E6" />
        <div className="row muted" style={{ fontSize: 12 }}>
          <span><span className="dot" style={{ background: '#c9d4de' }} /> driving</span>
          <span><span className="dot" style={{ background: '#5AA7E6' }} /> warned (in-car / cell broadcast)</span>
          <span><span className="dot" style={{ background: '#D7261E' }} /> crashed</span>
        </div>
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0 }}>Monte Carlo: average vehicles involved per simulated incident ({exp?.runsPerCell ?? '…'} runs per bar, dry road; runs with no crash count as zero)</h3>
            <div className="seg">{[30, 50, 100, 200].map((v) => <button key={v} className={vis === v ? 'on' : ''} onClick={() => setVis(v)}>{v} m</button>)}</div>
          </div>
          <div style={{ height: 12 }} />
          {exp ? <Bars rows={exp.rows} vis={[30, 50, 100, 200].includes(vis) ? vis : 50} /> : <span className="muted">Run <code>npx tsx scripts/run-experiments.ts</code> to generate.</span>}
          <p className="muted" style={{ fontSize: 12, lineHeight: 1.5, marginBottom: 0 }}>
            Honest reading: this is a comparative simulation with stated assumptions, not a prediction of real crash counts.
            At 100–200 m visibility the advisory alone does not help, and partial compliance can slightly raise collisions because
            it mixes slow and fast drivers. The gain comes in dense fog (≤ 50 m) and from the stopped-traffic warning.
          </p>
        </div>
      </div>
    </div>
  );
}
