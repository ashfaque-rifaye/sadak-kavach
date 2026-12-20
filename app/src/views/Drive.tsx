import { useEffect, useMemo, useRef, useState } from 'react';
import { SCENARIOS } from '../sim/scenarios';
import { DEFAULT_SENSORS, loadRoute, nearestStalledGap, newEgo, pointAt, step, type AssistMode, type Route, type Scenario, type SensorConfig, type Tick } from '../sim/world';
import { RoadCanvas, MiniMap } from '../components/RoadCanvas';
import { HazardStack, useVoice } from '../components/Cluster';
import { DriverDisplay, Label } from '../components/Sign';
import { DriverEye } from '../components/DriverEye';
import { kmh } from '../engine/physics';
import { relay } from '../lib/relay';
import { usePrefs } from '../lib/i18n';
import { useExplain } from '../lib/ai';
import { AiReason } from '../components/Ai';
import { FogBand, StopRibbon } from '../components/Fx';
import { emitJourney } from '../lib/journey';
import { Monitor, Pause, Play, RotateCcw } from 'lucide-react';

const SENSOR_LABEL: Record<keyof SensorConfig, [string, string]> = {
  camera: ['Camera + AI', 'Objects, potholes, visibility estimate. Degrades in fog, night, rain.'],
  radar: ['77 GHz radar', 'Sees vehicles through fog. Optional upgrade (not in base kit).'],
  imu: ['IMU (accelerometer)', 'Feels potholes/breakers on impact → crowd map for others.'],
  map: ['GPS + map geometry', 'Curve radii, villages, crowd potholes ahead.'],
  v2x: ['Connected alerts', 'Stopped-traffic & visibility reports from vehicles ahead (cellular).'],
  roadside: ['Roadside node', 'Calibrated visibility + crossing camera at hotspots.'],
  weather: ['Weather feed', 'Forecast visibility. Coarse; low weight on purpose.'],
};

// Deep link: #/drive?sc=yamuna-fog&at=3000&assist=off  (at = metres after the scenario start)
// Read when the view mounts (App remounts Drive whenever the query changes).
function readParams() {
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const a = params.get('assist');
  return {
    initIdx: Math.max(0, SCENARIOS.findIndex((s) => s.id === params.get('sc'))),
    initAt: +(params.get('at') ?? 0) || 0,
    // Guided default (no assist in the URL): start on "Run without help" and wait for the user. Deep links autoplay.
    initAssist: (a === 'off' || a === 'advise' || a === 'limiter' ? a : 'off') as AssistMode,
    autoplay: a !== null,
  };
}

const ASSIST_TEXT: Record<AssistMode, string> = {
  off: 'A typical driver: habitual speed, reacts only to what they can see, 1.6 s reaction.',
  advise: 'Same driver, but follows the spoken safe speed.',
  limiter: 'EV integration: safe speed caps motor torque, regen slows smoothly (like EU ISA, but hazard-aware).',
};

export default function Drive() {
  const [{ initIdx, initAt, initAssist, autoplay }] = useState(readParams);
  const [started, setStarted] = useState(autoplay);
  const { lang, voice } = usePrefs();
  const [scIdx, setScIdx] = useState(initIdx);
  const scenario: Scenario = useMemo(() => structuredClone(SCENARIOS[scIdx]), [scIdx]);
  const [route, setRoute] = useState<Route | null>(null);
  const [assist, setAssist] = useState<AssistMode>(initAssist);
  const [sensors, setSensors] = useState<SensorConfig>(DEFAULT_SENSORS);
  const [running, setRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1);
  const [zoom, setZoom] = useState(2.2);
  const [tick, setTick] = useState<Tick | null>(null);
  const [fogOverride, setFogOverride] = useState<number | null>(null);
  const [eyeView, setEyeView] = useState(false);
  const egoRef = useRef(newEgo(scenario, assist));
  const tRef = useRef(0);
  const runId = useRef(0);

  useEffect(() => { setRoute(null); loadRoute(scenario.routeId).then(setRoute); }, [scenario.routeId]);

  const restart = (a = assist) => {
    egoRef.current = newEgo(scenario, a);
    if (scIdx === initIdx && initAt) egoRef.current.s += initAt;
    tRef.current = 0;
    scenario.hazards.forEach((h, i) => { h.crowdKnown = SCENARIOS[scIdx].hazards[i]?.crowdKnown; h.cleared = false; h.waitedS = 0; });
    runId.current++;
    setRunning(true);
  };
  const first = useRef(true);
  useEffect(() => {
    restart();
    if (first.current) { first.current = false; if (!autoplay) setRunning(false); }
    /* eslint-disable-next-line */
  }, [scenario]);
  useEffect(() => { egoRef.current.assist = assist; }, [assist]);
  useEffect(() => {
    if (fogOverride === null) { scenario.fog = structuredClone(SCENARIOS[scIdx].fog); return; }
    scenario.fog = scenario.fog.length ? scenario.fog.map((f) => ({ ...f, visM: fogOverride })) : [{ s0: scenario.startS + 800, s1: scenario.startS + 6000, visM: fogOverride }];
  }, [fogOverride, scenario, scIdx]);

  // Simulation loop
  useEffect(() => {
    if (!route) return;
    let raf = 0, last = performance.now(), lastUi = 0, lastSend = 0;
    const loop = (now: number) => {
      const dtReal = Math.min(0.25, (now - last) / 1000); last = now;
      const ego = egoRef.current;
      let tk: Tick | null = null;
      if (running && !ego.crashed && ego.s < route.length - 50) {
        const sub = Math.max(1, Math.ceil((dtReal * simSpeed) / 0.02));
        for (let i = 0; i < sub; i++) {
          const dt = (dtReal * simSpeed) / sub;
          tRef.current += dt;
          tk = step(scenario, route, ego, sensors, tRef.current, dt);
        }
      } else {
        tk = step(scenario, route, ego, sensors, tRef.current, 0);
      }
      if (tk && now - lastUi > 33) { setTick({ ...tk, ego: { ...tk.ego } }); lastUi = now; }
      if (tk && now - lastSend > 250) {
        lastSend = now;
        const p = pointAt(route, ego.s);
        relay.send({
          type: 'tick', from: 'simulator', scenario: scenario.id, s: ego.s, lat: p.lat, lon: p.lon, speedKmh: kmh(ego.v),
          safeKmh: tk.advisory.safeKmh, level: tk.advisory.level, en: tk.advisory.en, hi: tk.advisory.hi,
          visM: tk.visFused.m, visSource: tk.visFused.source,
          constraints: tk.advisory.constraints.slice(0, 4).map((c) => ({ kind: c.kind, limitKmh: c.limitKmh, distM: c.distM, en: c.en, hi: c.hi })),
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [route, running, simSpeed, sensors, scenario]);

  useVoice(tick?.advisory ?? null, voice, lang);

  const adv = tick?.advisory;
  const ego = tick?.ego;
  // Gemini words the reason; the number on the display is the engine's and never comes from AI.
  const why = useExplain(adv, ego ? kmh(ego.v) : 0, tick?.visFused.m ?? 10000, lang);
  const outcome = ego?.crashed
    ? { cls: 'critical', text: `Collision: ${ego.crashed}` }
    : ego && ego.v < 0.3 && (() => { const g = nearestStalledGap(scenario, ego.s); return g && g.gapM < 80; })()
      ? (() => { const g = nearestStalledGap(scenario, ego.s)!; return { cls: 'safe', text: `Stopped safely ${Math.round(g.gapM)} m short of the ${g.label.toLowerCase()}` }; })()
      : null;

  // tell the road-journey strip how this run ended (it shows a green check or a red flash)
  const outcomeKey = outcome ? `${outcome.cls}|${outcome.text}` : '';
  useEffect(() => {
    if (!outcome) return;
    emitJourney({ source: 'drive', kind: outcome.cls === 'critical' ? 'hit' : 'stopped', text: outcome.text, withKavach: assist !== 'off' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcomeKey]);

  const isReal = scenario.routeId === 'yamuna' || scenario.routeId === 'kalhatty';
  const run = (m: AssistMode) => { setStarted(true); setAssist(m); restart(m); };
  const sk = assist !== 'off';

  return (
    <div className="page drive">
      {/* left: scenario + advanced controls */}
      <div className="drive-col drive-left">
        {tick && (
          <div className="card" style={{ display: 'grid', gap: 14 }}>
            <StopRibbon visM={tick.visTrue} stopM={tick.advisory.stoppingDistM} speedKmh={kmh(tick.ego.v)} />
            <FogBand visM={tick.visFused.m} label="Visibility the car measures" />
            <Label kind="sim">Simulated fog</Label>
          </div>
        )}
        <div className="card">
          <h3>Scenario</h3>
          <div className="grid" style={{ gap: 6 }}>
            {SCENARIOS.map((s, i) => (
              <button key={s.id} className={`btn ${i === scIdx ? 'on' : ''}`} style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => { setFogOverride(null); setScIdx(i); }} aria-pressed={i === scIdx}>
                {s.title}{i === 0 ? ' (start here)' : ''}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>{scenario.subtitle}</p>
          <div className="row">
            <Label kind={isReal ? 'real' : 'sim'}>{isReal ? 'Real road geometry · OSM' : 'Synthetic road'}</Label>
            <Label kind="sim">Simulated weather and hazards</Label>
          </div>
        </div>
        <details className="card adv">
          <summary>Advanced controls</summary>
          <div className="grid" style={{ gap: 16 }}>
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Assist mode</div>
              <div className="seg" role="group" aria-label="Assist mode">
                {(['off', 'advise', 'limiter'] as AssistMode[]).map((m) => (
                  <button key={m} className={assist === m ? 'on' : ''} onClick={() => run(m)} aria-pressed={assist === m}>
                    {m === 'off' ? 'Today (off)' : m === 'advise' ? 'Voice advice' : 'EV limiter'}
                  </button>
                ))}
              </div>
              <p className="muted" style={{ fontSize: 12, margin: '6px 0 0' }}>{ASSIST_TEXT[assist]}</p>
            </div>
            <div>
              <label className="muted" style={{ fontSize: 12 }} htmlFor="fog">Fog visibility: {fogOverride === null ? 'as in scenario' : `${fogOverride} m`}</label>
              <input id="fog" type="range" min={20} max={500} step={10} value={fogOverride ?? (scenario.fog[0]?.visM ?? 500)} onChange={(e) => setFogOverride(+e.target.value)} />
              <div className="row" style={{ marginTop: 6 }}>
                <button className={`btn ${scenario.night ? 'on' : ''}`} aria-pressed={scenario.night} onClick={() => { scenario.night = !scenario.night; setTick((t) => (t ? { ...t } : t)); }}>Night</button>
                <button className={`btn ${scenario.rainMmH > 0 ? 'on' : ''}`} aria-pressed={scenario.rainMmH > 0} onClick={() => { scenario.rainMmH = scenario.rainMmH > 0 ? 0 : 12; setTick((t) => (t ? { ...t } : t)); }}>Rain</button>
              </div>
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Sensors in the car (untick to see what fails)</div>
              {(Object.keys(SENSOR_LABEL) as (keyof SensorConfig)[]).map((k) => (
                <label key={k} title={SENSOR_LABEL[k][1]} className="check">
                  <input type="checkbox" checked={sensors[k]} onChange={(e) => setSensors({ ...sensors, [k]: e.target.checked })} />
                  <span>{SENSOR_LABEL[k][0]}</span>
                </label>
              ))}
            </div>
            <div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Simulation speed</div>
              <div className="seg">{[1, 2, 4].map((v) => <button key={v} className={simSpeed === v ? 'on' : ''} onClick={() => setSimSpeed(v)}>{v}×</button>)}</div>
            </div>
            <div>
              <label className="muted" style={{ fontSize: 12 }} htmlFor="zoom">Camera zoom: {zoom.toFixed(1)}×</label>
              <input id="zoom" type="range" min={0.6} max={6} step={0.1} value={zoom} onChange={(e) => setZoom(+e.target.value)} />
            </div>
          </div>
        </details>
      </div>

      {/* centre: the one primary action + road */}
      <div className="drive-centre">
        <div className="run-bar" role="group" aria-label="Run the demo">
          <button className={`run-btn off ${!sk ? 'on' : ''}`} onClick={() => run('off')} aria-pressed={!sk}>
            <b>1 · Run without help</b><span>A typical driver at the posted speed</span>
          </button>
          <button className={`run-btn sk ${sk ? 'on' : ''}`} onClick={() => run(assist === 'limiter' ? 'limiter' : 'advise')} aria-pressed={sk}>
            <b>2 · Run with Sadak Kavach</b><span>{assist === 'limiter' ? 'EV limiter caps the speed' : 'Same driver follows the safe speed'}</span>
          </button>
        </div>
        <div className="drive-road">
          {route && tick
            ? eyeView
              ? <DriverEye state={{ visM: tick.visTrue, speedKmh: kmh(tick.ego.v), safeKmh: tick.advisory.safeKmh, stoppedGapM: nearestStalledGap(scenario, tick.ego.s)?.gapM ?? null, night: scenario.night, lit: scenario.streetLit }} roundelSize={innerWidth < 600 ? 72 : 104} caption="Simulation · driver's view" />
              : <RoadCanvas route={route} scenario={scenario} tick={tick} zoom={zoom} showSensors />
            : <div className="muted" style={{ padding: 20 }}>Loading real road geometry…</div>}
          {route && tick && (
            <div className="seg view-toggle" role="group" aria-label="Road view">
              <button className={!eyeView ? 'on' : ''} aria-pressed={!eyeView} onClick={() => setEyeView(false)}>Top view</button>
              <button className={eyeView ? 'on' : ''} aria-pressed={eyeView} onClick={() => setEyeView(true)}>Driver's view</button>
            </div>
          )}
          {route && tick && !eyeView && <div className="minimap" style={{ position: 'absolute', bottom: 12, right: 12 }}><MiniMap route={route} scenario={scenario} s={tick.ego.s} /></div>}
          {!started && route && (
            <div role="status" className="overlay-card" style={{ borderColor: 'var(--amber)' }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>Start with a typical driver</div>
              <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Nothing is running yet. Press "Run without help" first, then run it again with Sadak Kavach.</div>
              <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}><button className="btn primary" onClick={() => run('off')}>Run without help</button></div>
            </div>
          )}
          {outcome && (
            <div role="status" className="overlay-card" style={{ borderColor: `var(--${outcome.cls})`, fontSize: 17, fontWeight: 700 }}>
              {outcome.text}
              <div className="muted" style={{ fontSize: 13, fontWeight: 500, marginTop: 6 }}>
                {outcome.cls === 'critical' && !sk ? 'Now run the same drive with Sadak Kavach.' : outcome.cls === 'critical' ? 'Even with the advisory, this one hit. See the failure cases in the README.' : 'Next: compare across 100 simulated pile-ups in the lab.'}
              </div>
              <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
                {outcome.cls === 'critical' && !sk
                  ? <button className="btn primary" onClick={() => run('advise')}>Run with Sadak Kavach</button>
                  : <a className="btn primary" href="#/lab">Next: the evidence →</a>}
                <button className="btn" onClick={() => restart()}>Run again</button>
              </div>
            </div>
          )}
        </div>
        <div className="row card" style={{ padding: '8px 12px' }}>
          <button className="btn" onClick={() => setRunning(!running)}>{running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />} {running ? 'Pause' : 'Play'}</button>
          <button className="btn" onClick={() => restart()}><RotateCcw size={16} aria-hidden /> Restart</button>
          <span className="muted" style={{ fontSize: 12 }}>{assist === 'off' ? 'Mode: today (no help)' : assist === 'advise' ? 'Mode: voice advice' : 'Mode: EV limiter'} · {simSpeed}× speed</span>
          <span style={{ marginLeft: 'auto' }} />
          <a className="btn" href="#/cluster" target="_blank" rel="noreferrer"><Monitor size={16} aria-hidden /> Driver display ↗</a>
        </div>
      </div>

      {/* right: cluster + telemetry */}
      <div className="drive-col drive-right">
        {adv && ego && (
          <div className="card" style={{ padding: 20 }}>
            <DriverDisplay advisory={adv} speedKmh={kmh(ego.v)} size={176} showActions={false} place="Driver display" sub={assist === 'off' ? 'Shown for reference; this driver ignores it' : assist === 'advise' ? 'Spoken to the driver' : 'Caps the motor torque'} label={<Label kind="sim" />} />
            {/* driver-facing: static star only, no animation */}
            {why && <div style={{ marginTop: 12 }}><AiReason driver={why.driver} why={why.why} source={why.source} ms={why.ms} twinkle={false} /></div>}
          </div>
        )}
        {adv && <div className="card"><h3>Why this speed (limit per hazard)</h3><HazardStack constraints={adv.constraints} lang={lang} /></div>}
        {tick && (
          <div className="card">
            <h3>Visibility fusion</h3>
            <table>
              <thead><tr><th>Source</th><th>Visibility</th><th>Weight</th></tr></thead>
              <tbody>
                {tick.visReadings.map((r, i) => (
                  <tr key={i}><td>{r.source}</td><td className="mono">{Math.round(r.m)} m</td><td className="muted">{r.confidence.toFixed(2)}</td></tr>
                ))}
                <tr><td><b>fused</b></td><td className="mono"><b>{Math.round(tick.visFused.m)} m</b></td><td className="muted">true {Math.round(tick.visTrue)} m</td></tr>
              </tbody>
            </table>
            {scenario.id === 'yamuna-fog' && <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>The forecast row uses the real archived forecast for this site (9,740 m at 4 am, 16 Dec 2025); it said 8.8–9.7 km all night. Sensing on the road is what catches the fog.</p>}
          </div>
        )}
        {ego && ego.imuEvents.length > 0 && (
          <div className="card">
            <h3>IMU → crowd map</h3>
            {ego.imuEvents.slice(-4).map((e, i) => <div key={i} className="mono" style={{ fontSize: 12 }}>{e.kind} at km {(e.s / 1000).toFixed(2)} · peak {e.peakG.toFixed(1)} g → shared</div>)}
          </div>
        )}
      </div>
    </div>
  );
}
