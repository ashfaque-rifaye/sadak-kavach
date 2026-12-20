// "Can you stop in time?" — a small playable game on the home page. Simulated, not real data.
// Attract mode plays both rounds by itself when idle. #/?play=auto runs both rounds for video recording.
// The physics and the safe speed come from stopGame.ts, which calls the app's real engine.
import { useEffect, useRef, useState } from 'react';
import { kmh } from '../../engine/physics';
import { hasGesture, speak, usePrefs } from '../../lib/i18n';
import { Label, Roundel } from '../Sign';
import { drawBus, drawCar, drawCow, drawPole, type Face } from './gameArt';
import { emitJourney } from '../../lib/journey';
import { GAME, autoBrake, gapOf, newRound, outcomeText, stepRound, type GameState, type Outcome } from './gameLogic';

type Mode = 'attract' | 'auto' | 'player' | 'static';
type Phase = 'intro' | 'run' | 'result' | 'summary';
interface Hud { mode: Mode; phase: Phase; round: 1 | 2; speed: number; safe: number | null; cue: boolean; seen: boolean; braking: boolean; results: (Outcome | null)[]; count: number }

const INTRO_S = 2.6, RESULT_S = 3.8, SUMMARY_S = 7;
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const autoFromUrl = () => /[?&]play=auto\b/.test(location.hash);

export function StopGame() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cvsRef = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<{ start: () => void; next: () => void; brake: (on: boolean) => void } | null>(null);
  const prefs = usePrefs();
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const [hud, setHud] = useState<Hud>({ mode: 'attract', phase: 'intro', round: 1, speed: GAME.startKmh, safe: null, cue: false, seen: false, braking: false, results: [null, null], count: 3 });

  useEffect(() => {
    const cvs = cvsRef.current!, wrap = wrapRef.current!;
    const ctx = cvs.getContext('2d')!;
    let mode: Mode = autoFromUrl() ? 'auto' : reducedMotion() ? 'static' : 'attract';
    let phase: Phase = 'intro', phaseT = 0, round: 1 | 2 = 1;
    let s: GameState = newRound(false);
    let results: (Outcome | null)[] = [null, null];
    let input = false, shake = 0, visible = true, raf = 0, last = performance.now(), tt = 0, hudT = 0, spoke = false;
    let W = 0, H = 0;
    let skids: number[] = []; // world positions where the car braked hard (skid marks)

    const resize = () => {
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      W = wrap.clientWidth; H = wrap.clientHeight;
      cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(() => { resize(); if (mode === 'static') draw(); });
    ro.observe(wrap);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.05 });
    io.observe(wrap);

    const startRound = (r: 1 | 2) => { round = r; s = newRound(r === 2); skids = []; phase = 'intro'; phaseT = 0; spoke = false; shake = 0; };
    const pushHud = () => setHud({
      mode, phase, round, speed: Math.round(kmh(s.v)), safe: s.safeKmh, cue: s.cueT !== null, seen: s.seenT !== null,
      braking: s.braking > 0, results: [...results], count: Math.max(1, Math.ceil(INTRO_S - phaseT)),
    });

    ctl.current = {
      start: () => { mode = 'player'; results = [null, null]; startRound(1); pushHud(); if (!raf) loop(performance.now()); },
      next: () => { if (mode !== 'player') return; if (round === 1 && phase === 'result') startRound(2); else { results = [null, null]; startRound(1); } pushHud(); },
      brake: (on) => { input = on; },
    };

    const step = (dt: number) => {
      phaseT += dt;
      if (phase === 'intro') {
        if (phaseT >= INTRO_S) { phase = 'run'; phaseT = 0; }
        return;
      }
      if (phase === 'run') {
        const brake = mode === 'player' ? (input ? 2 : 0) : autoBrake(s);
        const prevCue = s.cueT;
        for (let k = 0; k < 4; k++) s = stepRound(s, dt / 4, brake);
        if (brake === 2 && s.v > 1 && (!skids.length || s.x - skids[skids.length - 1] > 0.4)) skids.push(s.x);
        if (s.kavach && prevCue === null && s.cueT !== null && !spoke && mode !== 'attract') {
          spoke = true;
          const p = prefsRef.current;
          if (p.voice && hasGesture()) speak(p.lang === 'hi' ? `आगे बस रुकी है। गति ${s.safeKmh} करें।` : `Stopped bus ahead. Slow to ${s.safeKmh}.`, p.lang, true);
        }
        if (s.outcome) {
          results[round - 1] = s.outcome; phase = 'result'; phaseT = 0;
          if (s.outcome.kind === 'hit') shake = 1;
          emitJourney({ source: 'game', kind: s.outcome.kind, text: outcomeText(s.outcome), withKavach: round === 2, demo: mode === 'attract' });
          pushHud();
        }
        return;
      }
      if (phase === 'result' && mode !== 'player' && phaseT >= RESULT_S) {
        if (round === 1) startRound(2); else { phase = 'summary'; phaseT = 0; }
        pushHud();
        return;
      }
      if (phase === 'summary' && mode !== 'player' && phaseT >= SUMMARY_S) { results = [null, null]; startRound(1); pushHud(); }
    };

    function draw() {
      const t = tt;
      const narrow = W < 640;
      const pxPerM = (W * (narrow ? 0.62 : 0.6)) / (narrow ? 46 : 62);
      const S = H / (narrow ? 10 : 11); // sprite scale (px per metre), larger than the road scale so the characters read
      const carSX = W * (narrow ? 0.41 : 0.3);
      const yG = H * 0.84, yR1 = H * 0.62, yR2 = H * 0.97, yHor = H * 0.5;
      const sx = (X: number) => carSX + (X - s.x) * pxPerM;
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 6 * shake);

      // sky, moon, stars
      const sky = ctx.createLinearGradient(0, 0, 0, yHor);
      sky.addColorStop(0, '#05080F'); sky.addColorStop(1, '#1A2433');
      ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, yHor + 20);
      for (let i = 0; i < 40; i++) {
        const x = ((i * 137.5) % 1) * 0 + ((i * 97) % 100) / 100 * W, y = ((i * 53) % 100) / 100 * yHor * 0.8;
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * Math.abs(Math.sin(t * 0.7 + i))})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
      const mx = W * (W < 640 ? 0.14 : 0.2), my = H * (W < 640 ? 0.42 : 0.2), mr = Math.max(10, H * 0.045);
      const mg = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4);
      mg.addColorStop(0, 'rgba(255,240,200,0.25)'); mg.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F2E8CF'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();

      // far hills and a tree line (parallax)
      ctx.fillStyle = '#111A25';
      ctx.beginPath(); ctx.moveTo(0, yHor);
      for (let x = 0; x <= W; x += 16) ctx.lineTo(x, yHor - H * 0.06 - Math.sin((x + s.x * pxPerM * 0.04) * 0.008) * H * 0.04 - Math.sin((x + s.x * pxPerM * 0.04) * 0.021) * H * 0.02);
      ctx.lineTo(W, yHor); ctx.fill();
      ctx.fillStyle = '#0B1218';
      const off = (s.x * pxPerM * 0.3) % 90;
      for (let x = -off - 90; x < W + 90; x += 90) {
        ctx.beginPath(); ctx.ellipse(x, yHor + 2, 34, 26, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 46, yHor + 4, 24, 18, 0, Math.PI, 0); ctx.fill();
      }
      // ground and verge
      const gr = ctx.createLinearGradient(0, yHor, 0, yR1);
      gr.addColorStop(0, '#0A110E'); gr.addColorStop(1, '#14211A');
      ctx.fillStyle = gr; ctx.fillRect(-20, yHor, W + 40, yR1 - yHor + 1);

      // roadside objects (world positions)
      const sp = (S + pxPerM) / 2; // pole scale
      const objs: { X: number; k: 'node' | 'lamp' | 'sign' | 'vms' | 'cow' }[] = [];
      for (let X = Math.floor((s.x - 60) / 45) * 45; X < s.x + 140; X += 45) objs.push({ X, k: 'lamp' });
      objs.push({ X: 25, k: 'sign' }, { X: s.busX - GAME.cueGapM + 30, k: 'vms' }, { X: s.busX - 22, k: 'node' }, { X: 95, k: 'cow' });
      for (const o of objs) {
        const x = sx(o.X);
        if (x < -200 || x > W + 200) continue;
        ctx.save(); ctx.translate(x, yR1 + 4);
        if (o.k === 'cow') { ctx.translate(0, -2); ctx.scale(S * 0.8, S * 0.8); drawCow(ctx, t); }
        else {
          ctx.scale(sp, sp);
          const alarm = s.kavach && s.cueT !== null;
          drawPole(ctx, o.k, { t, alarm: o.k === 'node' ? s.kavach : alarm, text: s.kavach ? (alarm ? ['BUS STOPPED', `AHEAD · ${s.safeKmh ?? ''}`] : ['FOG · DRIVE', 'SLOW']) : ['', ''] });
        }
        ctx.restore();
      }

      // road
      const rd = ctx.createLinearGradient(0, yR1, 0, yR2);
      rd.addColorStop(0, '#1B1E21'); rd.addColorStop(1, '#25292D');
      ctx.fillStyle = rd; ctx.fillRect(-20, yR1, W + 40, H - yR1 + 20);
      ctx.fillStyle = '#C9CCD0'; ctx.fillRect(-20, yR1 + 3, W + 40, 2);
      ctx.fillStyle = 'rgba(244,243,239,0.75)';
      const yM = (yR1 + yG) / 2 - 2;
      for (let X = Math.floor(s.x / 9) * 9 - 45; X < s.x + 160; X += 9) { const x = sx(X); ctx.fillRect(x, yM, 3 * pxPerM, 3); }
      ctx.fillStyle = 'rgba(244,243,239,0.55)'; ctx.fillRect(-20, H * 0.955, W + 40, 2);

      // skid marks where the car braked hard
      ctx.fillStyle = 'rgba(8,9,10,0.55)';
      for (const X of skids) { const x = sx(X); ctx.fillRect(x - 0.88 * S, yG - 3, 0.5 * pxPerM + 1, 3); ctx.fillRect(x - 3.3 * S, yG - 3, 0.5 * pxPerM + 1, 3); }

      // bus
      const bx = sx(s.busX);
      const hazardOn = Math.floor(t * 2.4) % 2 === 0;
      if (bx < W + 50) { ctx.save(); ctx.translate(bx, yG); ctx.scale(S, S); drawBus(ctx, { hazardOn, t }); ctx.restore(); }

      // car
      const braking = s.braking > 0 && !s.outcome && phase === 'run';
      const gap = gapOf(s);
      const face: Face = s.outcome ? (s.outcome.kind === 'hit' ? 'oops' : 'phew') : s.seenT !== null ? 'alert' : 'calm';
      ctx.save();
      const bob = phase === 'run' && s.v > 1 ? Math.sin(t * 18) * 0.6 : 0;
      ctx.translate(carSX, yG + bob);
      ctx.rotate(braking ? (s.braking === 2 ? 0.035 : 0.015) : 0);
      ctx.scale(S, S);
      drawCar(ctx, { wheelAngle: s.x / 0.33, braking: braking || (!!s.outcome && s.outcome.kind === 'stopped'), face, t, dash: s.kavach ? s.safeKmh : null });
      ctx.restore();

      // fog: light haze everywhere, then a wall from the edge of what the driver can see
      ctx.fillStyle = 'rgba(120,130,142,0.18)'; ctx.fillRect(-20, yHor - H * 0.2, W + 40, H);
      const f0 = carSX + GAME.visM * pxPerM * 0.8, f1 = carSX + GAME.visM * pxPerM * 1.12;
      const fog = ctx.createLinearGradient(f0, 0, f1, 0);
      fog.addColorStop(0, 'rgba(150,158,168,0)'); fog.addColorStop(1, 'rgba(150,158,168,0.97)');
      ctx.fillStyle = fog; ctx.fillRect(f0, -20, W - f0 + 40, H + 40);
      for (let i = 0; i < 7; i++) {
        const wx = ((i * 211 - t * 22 - s.x * pxPerM * 0.15) % (W + 300) + W + 300) % (W + 300) - 150;
        const wy = H * (0.35 + (i % 3) * 0.18);
        const wr = H * (0.25 + (i % 2) * 0.12);
        const wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, wr);
        wg.addColorStop(0, 'rgba(175,182,190,0.22)'); wg.addColorStop(1, 'rgba(175,182,190,0)');
        ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.fill();
      }

      // lights carry further than bodies: bus hazards and tail lights glow through the fog
      if (gap < GAME.visM * 2.6) {
        const a = Math.max(0, Math.min(1, (GAME.visM * 2.6 - gap) / (GAME.visM * 1.4)));
        const glow = (x: number, y: number, col: string, r: number) => {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, col.replace('A', String(0.85 * a))); g.addColorStop(1, col.replace('A', '0'));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        };
        if (hazardOn) glow(bx + 0.09 * S, yG - 1.39 * S, 'rgba(255,179,0,A)', S * 1.1);
        glow(bx + 0.09 * S, yG - 1.0 * S, 'rgba(255,50,40,A)', S * 0.8);
      }
      // the roadside node's LED shows through the fog too (round 2)
      if (s.kavach) {
        const nx = sx(s.busX - 22);
        if (nx < W + 20) {
          const on = s.cueT !== null ? Math.floor(t * 4) % 2 === 0 : true;
          if (on) {
            const ny = yR1 + 4 - 3.3 * sp;
            const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, 26);
            g.addColorStop(0, s.cueT !== null ? 'rgba(255,60,47,0.9)' : 'rgba(61,179,122,0.8)'); g.addColorStop(1, 'rgba(255,60,47,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(nx, ny, 26, 0, Math.PI * 2); ctx.fill();
          }
        }
        // data packets: node → message board → car, for 3 s after the warning
        if (s.cueT !== null && s.t - s.cueT < 3.2) {
          const p0x = sx(s.busX - 22), p1x = sx(s.busX - GAME.cueGapM + 30), y0 = yR1 + 4 - 3.4 * sp;
          const k = (s.t - s.cueT) / 3.2;
          for (let i = 0; i < 5; i++) {
            const u = (k * 1.6 + i * 0.12) % 1;
            const x = p0x + (carSX - 1.4 * S - p0x) * u;
            const y = y0 - Math.sin(u * Math.PI) * H * 0.12 + (yG - 1.1 * S - y0) * u;
            ctx.fillStyle = `rgba(90,167,230,${0.9 - i * 0.12})`;
            ctx.beginPath(); ctx.roundRect(x - 4, y - 4, 8, 8, 2); ctx.fill();
          }
          for (let r = 0; r < 3; r++) {
            const rr = ((s.t - s.cueT) * 60 + r * 22) % 70;
            ctx.strokeStyle = `rgba(90,167,230,${0.6 * (1 - rr / 70)})`; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(Math.min(W - 10, p1x), y0 - 2.2 * sp, rr, -2.4, -0.7); ctx.stroke();
          }
        }
      }
      // headlight beams light up the fog
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const hx = carSX - 0.1 * S, hy = yG - 0.66 * S + bob;
      const bl = GAME.visM * pxPerM * 1.05;
      const beam = ctx.createLinearGradient(hx, 0, hx + bl, 0);
      beam.addColorStop(0, 'rgba(255,240,200,0.32)'); beam.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(hx, hy - 3); ctx.lineTo(hx + bl, hy - S * 0.9); ctx.lineTo(hx + bl, yG + S * 0.2); ctx.lineTo(hx, hy + 3); ctx.fill();
      ctx.restore();

      // impact burst (a cartoon "bump", no injuries shown)
      if (s.outcome?.kind === 'hit' && phase !== 'intro') {
        const k = Math.min(1, phaseT * 3);
        ctx.save(); ctx.translate(carSX + 4, yG - S * 0.9); ctx.scale(k, k);
        ctx.fillStyle = '#FFD23F'; ctx.strokeStyle = '#111315'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = i % 2 ? S * 0.45 : S * 1.0; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function loop(now: number) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible && mode !== 'auto') return;
      tt += dt; shake = Math.max(0, shake - dt * 2.5);
      step(dt);
      hudT += dt;
      if (hudT > 0.12) { hudT = 0; pushHud(); }
      draw();
    }

    const key = (e: KeyboardEvent, on: boolean) => {
      if (e.code !== 'Space' && e.code !== 'ArrowDown') return;
      const el = e.target as HTMLElement | null, tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if ((tag === 'A' || tag === 'BUTTON') && !el!.closest('.sg')) return; // let Space activate other links and buttons
      if (!visible) return;
      e.preventDefault();
      if (on && mode !== 'player') { ctl.current!.start(); return; }
      if (on && mode === 'player' && (phase === 'result' || phase === 'summary') && !e.repeat) { ctl.current!.next(); return; }
      input = on;
    };
    const kd = (e: KeyboardEvent) => key(e, true), ku = (e: KeyboardEvent) => key(e, false);
    addEventListener('keydown', kd); addEventListener('keyup', ku);

    if (mode === 'static') {
      // reduced motion: one still frame of round 2 at the warning, no auto-play
      s = newRound(true);
      while (gapOf(s) > GAME.cueGapM - 60 && !s.outcome) s = stepRound(s, 1 / 30, autoBrake(s));
      phase = 'run'; draw(); pushHud(); raf = 0;
    } else {
      if (mode === 'auto') startRound(1);
      raf = requestAnimationFrame(loop);
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); ctl.current = null; };
  }, []);

  const playing = hud.mode === 'player';
  const kav = hud.round === 2;
  const res = hud.results[hud.round - 1];
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!playing) { ctl.current?.start(); return; }
    if (hud.phase === 'result' || hud.phase === 'summary') { ctl.current?.next(); return; }
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    ctl.current?.brake(true);
  };
  const up = () => ctl.current?.brake(false);

  return (
    <div className="sg">
      <div className="sg-stage" ref={wrapRef}>
        <canvas ref={cvsRef} className="sg-canvas" aria-label="Game: a car drives into fog towards a stopped bus. Simulated." role="img" />
        <div className="sg-top">
          <div className="sg-chips">
            <span className={`sg-round ${kav ? 'kav' : ''}`}>Round {hud.round} · {kav ? 'With Sadak Kavach' : 'Without Sadak Kavach'}</span>
            <Label kind="sim">Game · simulated, not real data</Label>
            {hud.mode === 'attract' && <span className="sg-demo">Demo playing</span>}
          </div>
          <div className="sg-dash">
            <div className="sg-speed"><b className="digits">{hud.speed}</b><span>km/h</span></div>
            {kav && hud.cue && hud.safe != null
              ? <div className="sg-roundel"><Roundel kmhValue={hud.safe} size={68} over={hud.speed > hud.safe + 3} /><span>In-car sign</span></div>
              : <div className="sg-nosign">{kav ? 'Waiting for road data' : 'No warning'}</div>}
          </div>
        </div>

        {hud.phase === 'run' && (kav && hud.cue && !hud.seen
          ? <div className="sg-cue kav">Roadside node: bus stopped about {GAME.cueGapM} m ahead in fog. Slow to {hud.safe}.</div>
          : hud.seen ? <div className="sg-cue">Bus in the fog, {GAME.visM} m ahead!</div>
            : <div className="sg-cue soft">Fog ahead. You can see {GAME.visM} m.</div>)}

        {hud.phase === 'intro' && (
          <div className="sg-card">
            <div className="kicker">Round {hud.round} of 2</div>
            <h3>{kav ? 'With Sadak Kavach' : 'Without Sadak Kavach'}</h3>
            <p>{kav ? 'A roadside node sees the fog and the stopped bus. The sign and the in-car display drop the safe speed early.' : 'Night, 80 km/h, 40 m of fog. A bus has stopped in your lane. You will not know until you see it.'}</p>
            {playing ? <p className="sg-count">Starting in {hud.count}… hold the brake to slow down.</p> : <p className="muted">The driver reacts in {GAME.reactionS} s and brakes at {GAME.hardDecel} m/s².</p>}
          </div>
        )}
        {hud.phase === 'result' && res && (
          <div className={`sg-card result ${res.kind}`}>
            <div className="kicker">Round {hud.round} · {kav ? 'with Sadak Kavach' : 'without help'}</div>
            <h3>{outcomeText(res)}</h3>
            <p>{res.kind === 'hit' ? `At ${GAME.startKmh} km/h a car needs about 75 m to react and stop. The fog showed ${GAME.visM} m.` : (kav ? 'Slowing early, before the bus was visible, left room to stop.' : 'You braked before the bus was visible. In real fog nothing tells a driver to do that.')}</p>
            {playing && <button className="btn primary" onClick={() => ctl.current?.next()}>{hud.round === 1 ? 'Round 2: with Sadak Kavach' : 'Play again'}</button>}
          </div>
        )}
        {hud.phase === 'summary' && (
          <div className="sg-card">
            <div className="kicker">Same driver, same fog</div>
            <div className="sg-sum">
              <div><span>Without help</span><b className={hud.results[0]?.kind}>{hud.results[0] ? outcomeText(hud.results[0]) : '–'}</b></div>
              <div><span>With Sadak Kavach</span><b className={hud.results[1]?.kind}>{hud.results[1] ? outcomeText(hud.results[1]) : '–'}</b></div>
            </div>
            <p className="muted">Game physics: {GAME.reactionS} s reaction, {GAME.hardDecel} m/s² braking. Safe speed from the app's engine. Simulated, not real data.</p>
          </div>
        )}
        {hud.mode === 'static' && hud.phase !== 'result' && (
          <div className="sg-card"><h3>Can you stop in time?</h3><p>Motion is reduced on this device, so the game does not play by itself.</p><button className="btn primary" onClick={() => ctl.current?.start()}>Play</button></div>
        )}

        <div className="sg-controls">
          <span className="sg-hint">{playing ? 'Hold Space or ↓ to brake' : 'Press Space or the button to play'}</span>
          <button
            className={`sg-brake ${hud.braking && playing ? 'on' : ''}`}
            onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onContextMenu={(e) => e.preventDefault()}
            aria-label={playing ? 'Brake (hold)' : 'Play the game'}
          >{playing ? (hud.phase === 'result' || hud.phase === 'summary' ? 'Next' : 'BRAKE') : 'Play'}</button>
        </div>
      </div>
      <p className="sg-note muted">
        Game assumptions: start at {GAME.startKmh} km/h, fog {GAME.visM} m, bus {GAME.startGapM} m ahead. The demo driver reacts in {GAME.reactionS} s and brakes at {GAME.hardDecel} m/s².
        In round 2 the number on the sign is computed by the same safe-speed engine as the simulator. Roadside nodes are a design, not deployed.
      </p>
    </div>
  );
}
