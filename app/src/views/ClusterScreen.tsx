// Full-screen driver display (tablet / second monitor / phone on the dash). Mirrors the simulator or a pod via
// the relay. With nothing connected it never shows an empty card: it runs a demo drive in this page, or keeps the
// last known state with a "Start demo drive" button.
import { useEffect, useState } from 'react';
import { relay, type RelayMsg } from '../lib/relay';
import { useVoice } from '../components/Cluster';
import { LangVoice } from '../components/LangVoice';
import { DriverDisplay, Icon, Label, useDemoDrive } from '../components/Sign';
import { usePrefs } from '../lib/i18n';
import type { Advisory, Constraint } from '../engine/safeSpeed';

type TickMsg = Extract<RelayMsg, { type: 'tick' }>;

function useViewport() {
  const [v, setV] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => { const f = () => setV({ w: innerWidth, h: innerHeight }); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return v;
}

function toAdvisory(m: TickMsg): Advisory {
  const constraints: Constraint[] = m.constraints.map((c, i) => ({ id: `${c.kind}-${i}`, kind: c.kind as Constraint['kind'], limitKmh: c.limitKmh, distM: c.distM, source: c.kind === 'stoppedTraffic' ? 'v2x' : c.kind === 'legal' ? 'law' : 'camera', en: c.en, hi: c.hi ?? '' }));
  const binding = constraints[0] ?? { id: 'b', kind: 'legal', limitKmh: m.safeKmh, distM: 0, source: 'law', en: m.en, hi: m.hi };
  return { safeKmh: m.safeKmh, level: m.level as Advisory['level'], en: m.en, hi: m.hi, surface: 'dry', stoppingDistM: 0, constraints, binding };
}

const SCENARIO_NAME: Record<string, [string, string]> = {
  'yamuna-fog': ['Yamuna Expressway', 'Mathura section · towards Agra'],
  'kalhatty-rain': ['Kalhatty ghat road', 'Nilgiris · downhill'],
  'village-night': ['Village road', 'Night · unlit'],
};

export default function ClusterScreen() {
  const [m, setM] = useState<TickMsg | null>(null);
  const [lastAt, setLastAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [demoOn, setDemoOn] = useState(true);
  const { lang, voice } = usePrefs();
  const { w, h } = useViewport();
  useEffect(() => relay.on((x) => { if (x.type === 'tick') { setM(x); setLastAt(Date.now()); setDemoOn(false); } }), []);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);

  const live = !!m && now - lastAt < 3000;
  const demo = useDemoDrive(demoOn && !live);
  const liveAdv = m ? toAdvisory(m) : null;
  const adv: Advisory | null = live ? liveAdv : demo ? demo.advisory : liveAdv;
  const speed = live ? m!.speedKmh : demo ? demo.speedKmh : m?.speedKmh ?? 0;
  useVoice(adv, voice, lang);

  const wide = w > 900 && h < w;
  const size = Math.round(wide ? Math.min(h * 0.6, 460) : Math.min(w - 96, 280));
  const place = live || (!demo && m) ? SCENARIO_NAME[m!.scenario]?.[0] ?? m!.scenario : 'Yamuna Expressway';
  const sub = live
    ? `${SCENARIO_NAME[m!.scenario]?.[1] ?? ''} · visibility ${Math.round(m!.visM)} m`
    : demo ? `km ${demo.km.toFixed(1)} · demo drive in this page` : m ? `Last update ${Math.round((now - lastAt) / 1000)} s ago` : 'Loading the demo drive…';
  const label = live ? <Label kind="live">Live · {m!.from}</Label> : <Label kind="sim">{demo ? 'Simulated drive' : 'Last known · simulated'}</Label>;

  const controls = (
    <div className="cluster-empty" style={{ marginTop: 8 }}>
      <div style={{ fontSize: 14, color: '#C9CCD0', lineHeight: 1.5 }}>
        {live
          ? 'Mirroring the simulator or phone pod over the relay.'
          : demo
            ? <>No simulator or phone pod is connected, so this is a demo drive running in this page: the real Yamuna geometry, simulated fog and a stalled bus. {demo.outcome && <b style={{ color: '#F4F3EF' }}>{demo.outcome}.</b>}</>
            : 'The connection stopped. This is the last state received.'}
      </div>
      <div className="row">
        {!live && (demo
          ? <button className="btn" onClick={() => setDemoOn(false)}>Stop demo</button>
          : <button className="btn primary big" onClick={() => setDemoOn(true)}><Icon name="play" size={18} /> Start demo drive</button>)}
        <a className="btn" href="#/drive?sc=yamuna-fog" target="_blank" rel="noreferrer">Open the Drive simulator</a>
      </div>
    </div>
  );

  return (
    <div className="cluster">
      <div style={{ width: '100%', maxWidth: wide ? 1120 : 440, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <a className="btn" href="#/"><Icon name="back" size={18} /> Back to the app</a>
          <LangVoice compact />
        </div>
        {adv ? (
          <DriverDisplay advisory={adv} speedKmh={speed} place={place} sub={sub} label={label} size={size} wide={wide} extra={controls} />
        ) : (
          <div className="cluster-empty">
            <div style={{ fontSize: 20, fontWeight: 800 }}>Driver display</div>
            <div className="muted" style={{ lineHeight: 1.6 }}>This screen mirrors the Drive simulator or a phone sensor pod. Nothing is connected yet.</div>
            <div className="row">
              <button className="btn primary big" onClick={() => setDemoOn(true)}><Icon name="play" size={18} /> Start demo drive</button>
              <a className="btn" href="#/drive?sc=yamuna-fog" target="_blank" rel="noreferrer">Open the Drive simulator</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
