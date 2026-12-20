import { useEffect, useState } from 'react';
import type { ExperimentRow } from '../sim/pileup';
import { STEPS } from '../components/Guide';
import { DriverDisplay, Icon, Label, Roundel, useDemoDrive } from '../components/Sign';
import { DriverEye } from '../components/DriverEye';
import { StopGame } from '../components/characters/StopGame';
import { HowStrip, StepGlyph } from '../components/characters/Characters';
import { AiCluster, AiStar, AskAsha } from '../components/Ai';
import { Render3D } from '../components/Render3D';
import { RoadJourney } from '../components/RoadJourney';
import { CountUp, FogBand, StopRibbon } from '../components/Fx';

export default function Home() {
  const [rows, setRows] = useState<ExperimentRow[]>([]);
  useEffect(() => { fetch('./data/experiments.json').then((r) => r.json()).then((j) => setRows(j.rows)).catch(() => {}); }, []);
  const today = rows.find((r) => r.visibilityM === 50 && r.surface === 'dry' && r.label.startsWith('Today'));
  const sk = rows.find((r) => r.visibilityM === 50 && r.surface === 'dry' && r.label.startsWith('Sadak Kavach: 60%'));
  const demo = useDemoDrive(true, 2);
  const narrow = typeof innerWidth !== 'undefined' && innerWidth < 560;
  const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // #/?play=auto (video recording): bring the game into view straight away
  useEffect(() => {
    if (!/[?&]play=auto\b/.test(location.hash)) return;
    // repeat a few times: the hero and the demo drive above it can change height while they load
    const go = () => document.querySelector('.sg-stage')?.scrollIntoView({ block: 'center' });
    const ids = [400, 1200, 2200].map((ms) => setTimeout(go, ms));
    return () => ids.forEach(clearTimeout);
  }, []);

  return (
    <div className="home">
      {/* hero: the Blender fly-through as a full-bleed loop under a dark gradient (still image with reduced motion) */}
      <section className="hero-band hero-x">
        {still
          ? <img className="hero-img" src="./img/hero-fog-road.jpg" alt="" decoding="async" />
          : <video className="hero-video" src="./img/3d/sk-flythrough.mp4" poster="./img/3d/sk-fog-highway.jpg" autoPlay muted loop playsInline aria-hidden />}
        <div className="hero-shade" aria-hidden />
        <div className="hero-grain" aria-hidden />
        <div className="hero-inner home-hero">
          <div className="hero-copy">
            <div className="row hero-tags">
              <span className="tag">Theme 1 · Safer speeds on rural roads and highways</span>
              <span className="tag">IIT Madras CoERS Road Safety Hackathon 2027</span>
            </div>
            <h1 className="hero-h1">The speed limit sign doesn't know it's <span className="fogword">foggy.</span></h1>
            <p className="home-lede">
              Sadak Kavach gives every driver one live number: the speed they can survive <i>here, right now</i>. It accounts for fog, rain,
              hairpin bends, potholes, people and cattle, and stopped traffic hidden ahead. It runs on a phone, a ₹12k dash pod or an EV,
              and it warns the vehicles behind before a pile-up starts.
            </p>
            <div className="row" style={{ marginTop: 28, gap: 12 }}>
              <a className="btn primary big" href={STEPS[0].href}>Start the 5-minute tour <Icon name="arrow" size={18} /></a>
              <a className="btn big ghost" href="#/drive?sc=yamuna-fog">Skip to the simulator</a>
            </div>
            {!still && <div className="hero-badge3d"><span className="r3d-badge">3D</span> Fly-through: 3D render of the design (Blender)</div>}
          </div>
          <div className="home-demo glass" aria-label="Live demo of the driver display">
            {demo ? (
              <DriverDisplay
                advisory={demo.advisory} speedKmh={demo.speedKmh} size={narrow ? 160 : 184} showActions={false}
                place="Yamuna Expressway" sub={`km ${demo.km.toFixed(1)} · towards Agra · 4 am`} label={<Label kind="sim">Simulated drive</Label>}
                extra={<>
                  <FogBand visM={demo.visM} label="Visibility here (simulated)" compact />
                  <a className="btn" href="#/cluster" style={{ alignSelf: 'flex-start' }}>Open the full driver display <Icon name="arrow" size={16} /></a>
                </>}
              />
            ) : (
              <div style={{ display: 'grid', justifyItems: 'center', gap: 16, padding: 24 }}>
                <Roundel kmhValue={75} size={184} />
                <div className="muted">Loading the demo drive…</div>
              </div>
            )}
          </div>
        </div>
        <div className="hero-stats">
          <div><b><CountUp to={14617} /></b><span>people died in fog or mist crashes in India in 2023 <i>(MoRTH, Table 3.8)</i></span></div>
          <div><b><CountUp to={13} /></b><span>died at Mathura on 16 Dec 2025 under a fixed 75 km/h fog cap <i>(news reports)</i></span></div>
          <div><b><CountUp to={8.8} decimals={1} />–9.7 km</b><span>visibility the archived forecast promised that night</span></div>
        </div>
      </section>

      <div className="home-body">
        <RoadJourney route="" variant="big" />
        <section>
          <p className="home-fact">
            A fixed fog cap cannot see the fog. A live safe speed can.
            {today && sk && <> In our 100-run simulation at 50 m fog, the average number of vehicles involved per incident falls from <b>{today.meanInvolved.toFixed(1)}</b> to <b>{sk.meanInvolved.toFixed(1)}</b> <span className="muted" style={{ fontSize: 14 }}>(simulated; runs with no crash count as zero)</span>.</>}
          </p>
        </section>

        <section aria-labelledby="game" id="game-sec">
          <div className="kicker" style={{ marginBottom: 8 }}>Game · can you stop in time?</div>
          <h2 id="game" className="sec-h" style={{ margin: '0 0 8px' }}>Try to stop before the bus in the fog.</h2>
          <p className="sec-p" style={{ margin: '0 0 16px' }}>Hold the brake (Space, ↓ or the red button). Round 1 has no help. Round 2 has Sadak Kavach. It plays by itself until you press a key.</p>
          <StopGame />
          {/* the round-1 physics as a ribbon: 80 km/h, 1.5 s reaction, 6 m/s² braking, 40 m of fog */}
          <div className="card" style={{ marginTop: 12, display: 'grid', gap: 8 }}>
            <StopRibbon visM={40} stopM={(80 / 3.6) * 1.5 + (80 / 3.6) ** 2 / (2 * 6)} speedKmh={80} />
            <span className="muted" style={{ fontSize: 12.5 }}>Round 1 physics (game · simulated): 1.5 s to react, then braking at 6 m/s², in 40 m of fog.</span>
          </div>
        </section>

        <section className="split" aria-labelledby="seat">
          <div>
            {demo
              ? <DriverEye state={{ visM: demo.visTrue, speedKmh: demo.speedKmh, safeKmh: demo.advisory.safeKmh, stoppedGapM: demo.gapM, night: demo.night, lit: true }} roundelSize={narrow ? 64 : 88} caption="Simulation" />
              : <div className="eye" />}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="kicker">From the driver's seat</div>
            <h2 id="seat" className="sec-h">You can't brake for what you can't see.</h2>
            <p className="sec-p">
              At 40 m of fog, a car at 72 km/h needs more road to stop than the driver can see. The sign on the right of the view drops to the
              speed at which you can still stop inside what you can see, before the tail lights of the stopped queue come out of the fog.
            </p>
            <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>Drawn live from the same simulator and engine as the Drive screen: real Yamuna geometry, simulated fog and traffic.</p>
          </div>
        </section>

        <section className="split rev" aria-labelledby="how">
          <Render3D src="./img/3d/sk-corridor-diorama.jpg" alt="3D render of an expressway corridor at night: roadside nodes, glowing safe-speed numbers that fall from 80 to 35, a gantry sign and a bus stopped inside a fog bank" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="kicker">How it works</div>
            <h2 id="how" className="sec-h">Sense the road. Compute one number. Warn the ones behind.</h2>
            <ol className="how">
              <li><b>Sense.</b> The car's camera, motion sensor and GPS, plus roadside visibility nodes at fog hotspots. The forecast gets a low weight on purpose.</li>
              <li><b>Compute.</b> The safe speed is the lowest of every limit: stop within what you can see, the bend, the surface, people and cattle, the queue ahead.</li>
              <li><b>Warn.</b> The driver hears and sees it. Vehicles up to 3 km behind a stop get "Stopped traffic ahead", and the control room drafts a cell-broadcast alert for an authority to send.</li>
            </ol>
            <div className="row"><Label kind="design">Design · untested</Label><span className="muted" style={{ fontSize: 13 }}>Roadside nodes and the dash pod are designs; see the hardware step.</span></div>
          </div>
        </section>

        <section aria-label="How it works, animated">
          <HowStrip />
          <p className="muted" style={{ fontSize: 12.5, margin: '8px 0 0' }}>Animation: a roadside node senses fog, the engine turns it into one number, and a truck driver behind the stop is warned and slows. Illustration, not real data.</p>
        </section>

        <section aria-labelledby="ask" className="card ask-card ai-card">
          <AiCluster />
          <div className="kicker" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><AiStar twinkle size={13} /> Ask Asha · Gemini 3 Flash</div>
          <h2 id="ask" className="sec-h" style={{ margin: '0 0 8px' }}>Questions about the app or driving in fog?</h2>
          <p className="sec-p" style={{ margin: '0 0 12px' }}>Asha, our road-safety guide, answers from what this app does and basic road-safety rules. Outside that she says "I don't know". She never sets a speed: the number always comes from the physics engine.</p>
          <AskAsha page="home" />
        </section>

        <section aria-labelledby="start-here">
          <div className="kicker" style={{ marginBottom: 8 }}>Start here · about five minutes</div>
          <h2 id="start-here" className="sec-h" style={{ margin: '0 0 24px' }}>Six short steps</h2>
          <ol className="path">
            {STEPS.map((st, i) => (
              <li key={st.route}>
                <a href={st.href} className={`path-step ${i === 0 ? 'first' : ''}`}>
                  <span className="n" aria-hidden>{i + 1}</span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                    <span className="t">{st.title}</span>
                    <span className="d">{st.nav}. {st.what}</span>
                  </span>
                  <span className="go"><StepGlyph i={i} />{i === 0 ? 'Start here' : 'Open'} <Icon name="arrow" size={16} /></span>
                </a>
              </li>
            ))}
          </ol>
          <p className="muted" style={{ fontSize: 14, marginTop: 16 }}>
            Extra: the <a href="#/cluster">full-screen driver display</a> mirrors the simulator or a phone pod. Open it on a tablet or a second phone while the simulator runs.
          </p>
        </section>

        <p className="muted" style={{ fontSize: 12.5, margin: 0, lineHeight: 1.8 }}>
          <Label kind="real">Real data</Label> Road geometry © OpenStreetMap contributors (ODbL). Weather: Open-Meteo historical forecast API; airport observations via Iowa Environmental Mesonet.{' '}
          <Label kind="sim" /> Traffic, hazards and sensors are simulated and labelled on every screen. Team Stormbreakers (solo entry).
        </p>
      </div>
    </div>
  );
}
