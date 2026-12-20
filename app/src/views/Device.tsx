// Phone as the sensor pod: real accelerometer, GPS and camera on the device running this page.
// Open over HTTPS on a phone (npm run dev:https) — browsers expose motion, GPS and camera only on secure origins.
import { useEffect, useRef, useState } from 'react';
import { computeAdvisory, type Advisory, type Hazard } from '../engine/safeSpeed';
import { HazardStack, useVoice } from '../components/Cluster';
import { DriverDisplay, Label } from '../components/Sign';
import { finishRoute, type Route } from '../sim/world';
import { relay } from '../lib/relay';
import { usePrefs } from '../lib/i18n';
import { LangVoice } from '../components/LangVoice';

type Det = { cls: string; score: number; distM: number };
const HAZARD_CLASSES: Record<string, { kind: Hazard['kind']; heightM: number }> = {
  person: { kind: 'pedestrian', heightM: 1.65 }, bicycle: { kind: 'pedestrian', heightM: 1.6 },
  cow: { kind: 'animal', heightM: 1.4 }, horse: { kind: 'animal', heightM: 1.6 }, sheep: { kind: 'animal', heightM: 0.9 }, dog: { kind: 'animal', heightM: 0.6 },
  car: { kind: 'stoppedTraffic', heightM: 1.5 }, truck: { kind: 'stoppedTraffic', heightM: 3.2 }, bus: { kind: 'stoppedTraffic', heightM: 3.1 }, motorcycle: { kind: 'stoppedTraffic', heightM: 1.4 },
};

/** Dark-channel haze index (He et al., 2009) on a downsampled frame: 0 = clear, 1 = opaque haze. Uncalibrated proxy. */
function hazeIndex(img: ImageData): { haze: number; lum: number; contrast: number } {
  const { data, width, height } = img;
  const patch = 8;
  let darkSum = 0, n = 0, lumSum = 0, lumSq = 0, px = 0;
  for (let by = 0; by < height; by += patch) for (let bx = 0; bx < width; bx += patch) {
    let mn = 255;
    for (let y = by; y < Math.min(height, by + patch); y++) for (let x = bx; x < Math.min(width, bx + patch); x++) {
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      mn = Math.min(mn, r, g, b);
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b; lumSum += L; lumSq += L * L; px++;
    }
    darkSum += mn; n++;
  }
  const lum = lumSum / px;
  const contrast = Math.sqrt(Math.max(0, lumSq / px - lum * lum)) / 255;
  return { haze: Math.min(1, (darkSum / n) / 255 / Math.max(0.15, lum / 255) * 0.9), lum, contrast };
}

/** Illustrative mapping from haze index + contrast to visibility (m). Not calibrated — see README. */
function visFromHaze(haze: number, contrast: number, lum: number): number {
  if (lum < 35) return 60; // night: camera sees about headlight range
  const clarity = Math.max(0.02, (1 - haze) * 0.6 + Math.min(1, contrast * 4) * 0.4);
  return Math.round(Math.min(2000, 20 + 1980 * Math.pow(clarity, 2.2)));
}

export default function Device() {
  const [started, setStarted] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [accTrace, setAccTrace] = useState<number[]>([]);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [manualSpeed, setManualSpeed] = useState(60);
  const [gpsOk, setGpsOk] = useState(false);
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [vis, setVis] = useState<{ m: number; haze: number; lum: number } | null>(null);
  const [dets, setDets] = useState<Det[]>([]);
  const [bumps, setBumps] = useState<{ t: number; g: number }[]>([]);
  const [rain, setRain] = useState(0);
  const [advisory, setAdvisory] = useState<Advisory | null>(null);
  const { lang, voice } = usePrefs();
  const [modelState, setModelState] = useState('not loaded');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const routes = useRef<Route[]>([]);
  const lastBump = useRef(0);
  const posRef = useRef<{ lat: number; lon: number } | null>(null);
  useEffect(() => { posRef.current = pos; }, [pos]);

  const log = (s: string) => setMsg((m) => [`${new Date().toLocaleTimeString('en-IN', { hour12: false })} ${s}`, ...m].slice(0, 8));

  useEffect(() => {
    Promise.all(['yamuna', 'kalhatty'].map((id) => fetch(`./data/route-${id}.json`).then((r) => r.json()).then((j) => finishRoute(id, j.name, j.source, j.points))))
      .then((r) => { routes.current = r; }).catch(() => {});
  }, []);

  async function start() {
    setStarted(true);
    // Motion (iOS needs explicit permission from a user gesture)
    try {
      const DME = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof DME.requestPermission === 'function') await DME.requestPermission();
      addEventListener('devicemotion', (e) => {
        const a = e.accelerationIncludingGravity; if (!a || a.x === null) return;
        const g = Math.sqrt((a.x ?? 0) ** 2 + (a.y ?? 0) ** 2 + (a.z ?? 0) ** 2) / 9.81;
        setAccTrace((t) => [...t.slice(-120), g]);
        const dev = Math.abs(g - 1);
        const now = performance.now();
        if (dev > 0.55 && now - lastBump.current > 1500) {
          lastBump.current = now;
          setBumps((b) => [...b.slice(-9), { t: Date.now(), g }]);
          log(`Bump ${g.toFixed(2)} g → crowd pothole report`);
          relay.send({ type: 'hazard', from: 'phone sensor pod', kind: 'pothole', lat: posRef.current?.lat ?? 0, lon: posRef.current?.lon ?? 0, detail: `Pothole/breaker felt (${g.toFixed(2)} g)`, t: Date.now() });
        }
      });
      log('Motion sensor on');
    } catch { log('Motion sensor unavailable'); }
    // GPS
    if ('geolocation' in navigator) {
      navigator.geolocation.watchPosition((p) => {
        setGpsOk(true); setPos({ lat: p.coords.latitude, lon: p.coords.longitude });
        if (p.coords.speed !== null) setSpeedKmh(p.coords.speed * 3.6);
      }, () => log('GPS denied/unavailable · using manual speed'), { enableHighAccuracy: true });
    }
    // Camera
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 640, height: 480 }, audio: false });
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      log('Camera on');
    } catch { log('Camera unavailable'); }
    // Object detector (COCO-SSD, runs on-device)
    try {
      setModelState('loading…');
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const coco = await import('@tensorflow-models/coco-ssd');
      const model = await coco.load({ base: 'lite_mobilenet_v2' });
      setModelState(`on-device (${tf.getBackend()})`);
      const loop = async () => {
        const v = videoRef.current;
        if (v && v.readyState >= 2) {
          const preds = await model.detect(v, 10, 0.45);
          const focal = v.videoWidth * 0.9;
          setDets(preds.filter((p) => HAZARD_CLASSES[p.class]).map((p) => ({ cls: p.class, score: p.score, distM: Math.round((focal * HAZARD_CLASSES[p.class].heightM) / Math.max(8, p.bbox[3])) })));
        }
        setTimeout(loop, 400);
      };
      loop();
    } catch (e) { setModelState('unavailable (needs internet once to fetch model)'); log(String(e).slice(0, 80)); }
  }

  // Haze/visibility loop
  useEffect(() => {
    if (!started) return;
    const i = setInterval(() => {
      const v = videoRef.current, c = canvasRef.current;
      if (!v || !c || v.readyState < 2) return;
      c.width = 160; c.height = 120;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(v, 0, 0, 160, 120);
      const h = hazeIndex(g.getImageData(0, 0, 160, 120));
      setVis({ m: visFromHaze(h.haze, h.contrast, h.lum), haze: h.haze, lum: h.lum });
    }, 500);
    return () => clearInterval(i);
  }, [started]);

  // Advisory
  useEffect(() => {
    const v = gpsOk && speedKmh > 3 ? speedKmh : manualSpeed;
    // Vehicles matter only when close (a moving car far ahead is not a hazard by itself; monocular range is rough)
    const hazards: Hazard[] = dets.filter((d) => HAZARD_CLASSES[d.cls].kind !== 'stoppedTraffic' || d.distM < 25)
      .map((d) => ({ kind: HAZARD_CLASSES[d.cls].kind, distM: d.distM, source: 'camera', confidence: d.score }));
    // Curves ahead if the phone is on a mapped corridor
    if (pos) for (const r of routes.current) {
      let best = -1, bd = 1e9;
      r.points.forEach((p, i) => { const d = (p.lat - pos.lat) ** 2 + (p.lon - pos.lon) ** 2; if (d < bd) { bd = d; best = i; } });
      if (best >= 0 && Math.sqrt(bd) * 111000 < 80) {
        const s = r.points[best].s;
        for (const c of r.curves) if (c.sMin > s && c.sMin - s < 600) hazards.push({ kind: 'curve', distM: c.sMin - s, radiusM: c.rMin, source: 'map', confidence: 0.9 });
      }
    }
    const a = computeAdvisory({
      speedKmh: v, legalLimitKmh: 80, visibilityM: vis?.m ?? 5000, visibilitySource: 'camera', night: (vis?.lum ?? 128) < 35, streetLit: false,
      rainMmH: rain, grade: 0, superelevation: 0.04, hazards,
    });
    setAdvisory(a);
  }, [dets, vis, speedKmh, manualSpeed, gpsOk, rain, pos]);

  useEffect(() => {
    if (!advisory) return;
    const t = setTimeout(() => relay.send({ type: 'device', from: 'phone sensor pod', lat: pos?.lat, lon: pos?.lon, speedKmh: gpsOk ? speedKmh : manualSpeed, visM: vis?.m, safeKmh: advisory.safeKmh, level: advisory.level, en: advisory.en, detections: dets.map((d) => d.cls) }), 300);
    return () => clearTimeout(t);
  }, [advisory]); // eslint-disable-line

  useVoice(advisory, voice && started, lang);

  return (
    <div className="page device">
      {!started && (
        <div className="card device-start" style={{ textAlign: 'center', padding: '24px 18px' }}>
          <div className="h-display" style={{ fontSize: 26, lineHeight: 1.2 }}>Turn this phone into the Sadak Kavach sensor pod</div>
          <p className="muted" style={{ maxWidth: 640, margin: '10px auto 18px', lineHeight: 1.6 }}>
            Uses this device's real accelerometer (bumps and potholes), GPS (speed, and curves ahead on mapped corridors) and camera
            (an on-device AI that detects people, cattle and vehicles, plus a haze index). Nothing leaves the phone except alerts to the control room.
            Mount it on the dashboard, facing the road.
          </p>
          <div className="row" style={{ justifyContent: 'center', marginBottom: 16 }}><Label kind="live">Live: this phone's sensors</Label><Label kind="untested">Haze index uncalibrated</Label></div>
          <button className="btn primary big" onClick={start}>Start sensors</button>
          <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>Voice and language are in the header (speaker icon, language menu). Turn voice on to hear the safe speed.</p>
          <p className="muted" style={{ fontSize: 12, marginTop: 14 }}>Phones only allow motion, GPS and camera on HTTPS. Run <code>npm run dev:https</code> and open the network URL.</p>
        </div>
      )}
      <div className="grid" style={{ alignContent: 'start' }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden', position: 'relative', aspectRatio: '4/3', background: '#05080b', display: started ? 'block' : 'none' }}>
          <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: started ? 'block' : 'none' }} />
          <canvas ref={canvasRef} style={{ display: 'none' }} />
          <div style={{ position: 'absolute', top: 10, left: 10, display: 'grid', gap: 6 }}>
            {dets.map((d, i) => <span key={i} className="tag" style={{ background: 'rgba(11,15,20,.8)', color: '#fff', borderColor: 'var(--warning)' }}>{d.cls} · ~{d.distM} m · {(d.score * 100).toFixed(0)}%</span>)}
          </div>
          <div style={{ position: 'absolute', bottom: 10, left: 10 }} className="tag">AI: {modelState}</div>
        </div>
        <div className="card">
          <h3>Sensors</h3>
          <table><tbody>
            <tr><td>Speed</td><td className="mono">{gpsOk ? `${speedKmh.toFixed(0)} km/h (GPS)` : `${manualSpeed} km/h (manual)`}</td></tr>
            <tr><td>Haze index</td><td className="mono">{vis ? `${vis.haze.toFixed(2)} → ~${vis.m} m visibility (uncalibrated)` : '–'}</td></tr>
            <tr><td>Light</td><td className="mono">{vis ? (vis.lum < 35 ? 'night' : 'day') + ` (brightness ${vis.lum.toFixed(0)}/255)` : '–'}</td></tr>
            <tr><td>Bumps felt</td><td className="mono">{bumps.length}</td></tr>
            <tr><td>Position</td><td className="mono">{pos ? `${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}` : '–'}</td></tr>
          </tbody></table>
          <svg viewBox="0 0 240 50" style={{ width: '100%', height: 50, marginTop: 8 }}>
            <line x1={0} x2={240} y1={25} y2={25} stroke="#1f2a36" />
            <polyline fill="none" stroke="var(--sensor)" strokeWidth={1.5} points={accTrace.map((g, i) => `${i * 2},${25 - (g - 1) * 30}`).join(' ')} />
          </svg>
          {!gpsOk && <><label className="muted" style={{ fontSize: 12 }}>Manual speed (no GPS): {manualSpeed} km/h</label><input type="range" min={0} max={120} value={manualSpeed} onChange={(e) => setManualSpeed(+e.target.value)} /></>}
          <div className="row" style={{ marginTop: 6 }}>
            <button className={`btn ${rain > 0 ? 'on' : ''}`} onClick={() => setRain(rain > 0 ? 0 : 10)}>Raining (wiper input)</button>
            <button className="btn" onClick={() => { setBumps((b) => [...b, { t: Date.now(), g: 1.8 }]); relay.send({ type: 'hazard', from: 'phone sensor pod', kind: 'pothole', lat: pos?.lat ?? 0, lon: pos?.lon ?? 0, detail: 'Pothole felt (test tap)', t: Date.now() }); log('Test bump sent'); }}>Test bump</button>
          </div>
        </div>
      </div>
      <div className="grid device-right" style={{ alignContent: 'start' }}>
        {advisory && (
          <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <DriverDisplay advisory={advisory} speedKmh={gpsOk ? speedKmh : manualSpeed} size={Math.min(220, innerWidth - 120)} place="This phone" sub={gpsOk ? 'Speed from GPS' : 'Speed from the manual slider (no GPS)'} label={<Label kind="live">Live sensors</Label>} showActions={false} />
            <LangVoice compact />
          </div>
        )}
        {advisory && <div className="card"><h3>Why this speed</h3><HazardStack constraints={advisory.constraints} lang={lang} /></div>}
        <a className="btn" href="#/cluster" target="_blank" rel="noreferrer">Open the driver display on another screen ↗</a>
        <div className="card"><h3>Log</h3>{msg.length === 0 && <div className="muted" style={{ fontSize: 12 }}>Sensor events appear here.</div>}{msg.map((m, i) => <div key={i} className="mono muted" style={{ fontSize: 12 }}>{m}</div>)}</div>
      </div>
    </div>
  );
}
