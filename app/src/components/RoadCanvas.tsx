import { useEffect, useRef } from 'react';
import { pointAt, type Route, type Scenario, type Tick } from '../sim/world';
import { kmh } from '../engine/physics';

const HAZ_EMOJI: Record<string, string> = { pothole: '🕳️', speedBreaker: '〰️', pedestrian: '🚶', animal: '🐄', stalled: '🚌' };

interface Props { route: Route; scenario: Scenario; tick: Tick | null; zoom: number; showSensors: boolean; height?: number }

export function RoadCanvas({ route, scenario, tick, zoom, showSensors }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rain = useRef<{ x: number; y: number; l: number }[]>([]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !tick) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ego = tick.ego;
    const here = pointAt(route, ego.s);
    const ex = W / 2, ey = H * 0.74;
    const k = zoom; // px per metre
    const phi = here.heading - Math.PI / 2;
    const cs = Math.cos(phi), sn = Math.sin(phi);
    const toScreen = (x: number, y: number): [number, number] => {
      const u = x - here.x, v = -(y - here.y);
      return [ex + (u * cs - v * sn) * k, ey + (u * sn + v * cs) * k];
    };

    // background terrain
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, scenario.night ? '#070a0e' : '#121a14');
    bg.addColorStop(1, scenario.night ? '#0a0f13' : '#16201a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // subtle grid
    g.strokeStyle = 'rgba(255,255,255,0.025)'; g.lineWidth = 1;
    for (let i = 0; i < W; i += 40) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
    for (let i = 0; i < H; i += 40) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }

    const behind = (H - ey) / k + 30, ahead = ey / k + 60;
    const roadPath = () => {
      g.beginPath();
      let first = true;
      for (let s = Math.max(0, ego.s - behind * 1.5); s <= Math.min(route.length, ego.s + ahead * 1.6); s += route.step) {
        const p = pointAt(route, s); const [x, y] = toScreen(p.x, p.y);
        if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y);
      }
    };
    const laneW = route.id === 'yamuna' ? 11.5 : route.id === 'city' ? 10 : 7.5;
    g.lineJoin = 'round'; g.lineCap = 'round';
    roadPath(); g.strokeStyle = '#2b3138'; g.lineWidth = (laneW + 3) * k; g.stroke();
    roadPath(); g.strokeStyle = '#3a4048'; g.lineWidth = laneW * k; g.stroke();
    // edge lines
    roadPath(); g.strokeStyle = 'rgba(240,240,220,0.55)'; g.lineWidth = laneW * k; g.setLineDash([]); g.globalCompositeOperation = 'source-over';
    g.stroke();
    roadPath(); g.strokeStyle = '#3a4048'; g.lineWidth = (laneW - 0.5) * k; g.stroke();
    // centre dashes
    roadPath(); g.strokeStyle = 'rgba(240,240,220,0.6)'; g.lineWidth = Math.max(1, 0.15 * k); g.setLineDash([3 * k, 6 * k]); g.stroke(); g.setLineDash([]);

    // village zones (tinted)
    for (const z of scenario.villageZones) {
      g.beginPath(); let f = true;
      for (let s = z.s0; s <= z.s1; s += route.step) { const p = pointAt(route, s); const [x, y] = toScreen(p.x, p.y); if (f) { g.moveTo(x, y); f = false; } else g.lineTo(x, y); }
      g.strokeStyle = 'rgba(201,204,208,0.18)'; g.lineWidth = (laneW + 26) * k; g.stroke();
    }
    // curve markers (sharp curves from map geometry)
    for (const c of route.curves) {
      if (c.sMin < ego.s - behind || c.sMin > ego.s + ahead) continue;
      const p = pointAt(route, c.sMin); const [x, y] = toScreen(p.x, p.y);
      g.fillStyle = 'rgba(245,168,0,0.9)'; g.font = `${Math.max(10, 11)}px Inter`; g.textAlign = 'left';
      g.fillText(`R ${c.rMin} m`, x + laneW * k * 0.6 + 6, y);
    }

    // stopping envelope at current speed
    const stopD = tick.advisory.stoppingDistM;
    const bad = stopD > tick.visTrue;
    g.beginPath(); let f2 = true;
    for (let s = ego.s; s <= ego.s + stopD; s += Math.max(1, route.step / 2)) { const p = pointAt(route, s); const [x, y] = toScreen(p.x, p.y); if (f2) { g.moveTo(x, y); f2 = false; } else g.lineTo(x, y); }
    g.strokeStyle = bad ? 'rgba(215,38,30,0.35)' : 'rgba(90,167,230,0.22)'; g.lineWidth = (laneW * 0.45) * k; g.stroke();

    // sensor cones
    if (showSensors) {
      const cone = (range: number, halfDeg: number, color: string) => {
        if (range <= 0) return;
        g.beginPath(); g.moveTo(ex, ey);
        const a0 = -Math.PI / 2 - (halfDeg * Math.PI) / 180, a1 = -Math.PI / 2 + (halfDeg * Math.PI) / 180;
        g.arc(ex, ey, range * k, a0, a1); g.closePath();
        const gr = g.createRadialGradient(ex, ey, 0, ex, ey, range * k);
        gr.addColorStop(0, color.replace('A', '0.28')); gr.addColorStop(1, color.replace('A', '0.02'));
        g.fillStyle = gr; g.fill();
        g.strokeStyle = color.replace('A', '0.5'); g.lineWidth = 1; g.stroke();
      };
      cone(tick.cameraRange, 28, 'rgba(61,179,122,A)');
      cone(tick.radarRange, 9, 'rgba(201,204,208,A)');
    }

    // hazards
    for (const h of scenario.hazards) {
      if (h.cleared) continue;
      if (h.s < ego.s - behind || h.s > ego.s + ahead) continue;
      const p = pointAt(route, h.s); const [x, y] = toScreen(p.x, p.y);
      const detected = tick.detections.some((d) => d.hazardId === h.id);
      if (h.kind === 'stalled') {
        g.save(); g.translate(x, y); g.rotate(-(p.heading - here.heading));
        g.fillStyle = detected ? '#F5A800' : '#7a5a2a';
        const len = (h.id === 'bus' ? 12 : 4.5) * k, wid = 2.4 * k;
        g.fillRect(-wid / 2, -len / 2, wid, len);
        g.restore();
      }
      if (h.kind === 'pothole' || h.kind === 'speedBreaker') {
        g.fillStyle = h.kind === 'pothole' ? 'rgba(20,20,20,0.9)' : 'rgba(245,168,0,0.7)';
        g.beginPath(); g.ellipse(x, y, Math.max(3, 1.2 * k), Math.max(2, 0.8 * k), 0, 0, Math.PI * 2); g.fill();
      }
      g.font = `${Math.max(16, 3.2 * k)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(HAZ_EMOJI[h.kind], x + (h.kind === 'stalled' ? laneW * k * 0.7 + 10 : 0), y - (h.kind === 'pothole' ? 14 : 0));
      if (detected) {
        g.strokeStyle = 'rgba(90,167,230,0.9)'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, Math.max(14, 4 * k), 0, Math.PI * 2); g.stroke();
      }
      if (h.crowdKnown && (h.kind === 'pothole' || h.kind === 'speedBreaker')) {
        g.fillStyle = '#5AA7E6'; g.font = '10px Inter'; g.fillText('crowd map', x, y + 16);
      }
    }

    // roadside nodes
    for (const n of scenario.roadsideNodes) {
      if (n.s < ego.s - behind || n.s > ego.s + ahead) continue;
      const p = pointAt(route, n.s); const [x, y] = toScreen(p.x, p.y);
      const nx = x + (laneW * k) / 2 + 14;
      g.fillStyle = '#111315'; g.strokeStyle = '#3DB37A'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(nx - 8, y - 8, 16, 16, 4); g.fill(); g.stroke();
      g.fillStyle = '#3DB37A'; g.font = '10px Inter'; g.textAlign = 'left'; g.fillText('node', nx + 12, y + 3);
    }

    // ego vehicle (EV)
    g.save(); g.translate(ex, ey);
    const carL = 4.6 * k, carW = 1.9 * k;
    g.shadowBlur = 0;
    g.fillStyle = '#F4F3EF'; g.beginPath(); g.roundRect(-carW / 2, -carL / 2, carW, carL, carW * 0.35); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#111315'; g.fillRect(-carW * 0.36, -carL * 0.25, carW * 0.72, carL * 0.22);
    // headlights
    if (scenario.night) {
      const hl = g.createRadialGradient(0, -carL / 2, 0, 0, -carL / 2, 70 * k);
      hl.addColorStop(0, 'rgba(255,250,220,0.18)'); hl.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = hl; g.beginPath(); g.moveTo(0, -carL / 2); g.arc(0, -carL / 2, 70 * k, -Math.PI / 2 - 0.35, -Math.PI / 2 + 0.35); g.fill();
    }
    g.restore();

    // night overlay
    if (scenario.night) {
      const nr = g.createRadialGradient(ex, ey - 30 * k, 10, ex, ey - 30 * k, Math.max(W, H) * 0.8);
      nr.addColorStop(0, 'rgba(0,0,0,0.05)'); nr.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = nr; g.fillRect(0, 0, W, H);
    }
    // fog overlay: clear inside visibility radius, opaque beyond
    if (tick.visTrue < 1500) {
      const vr = tick.visTrue * k;
      const fr = g.createRadialGradient(ex, ey, Math.max(4, vr * 0.25), ex, ey, Math.max(8, vr * 1.15));
      const fc = scenario.night ? '150,160,170' : '205,212,218';
      fr.addColorStop(0, `rgba(${fc},0.22)`); fr.addColorStop(0.6, `rgba(${fc},0.62)`); fr.addColorStop(1, `rgba(${fc},0.96)`);
      g.fillStyle = fr; g.fillRect(0, 0, W, H);
    }
    // rain streaks
    if (scenario.rainMmH > 0) {
      const n = Math.min(500, scenario.rainMmH * 18);
      while (rain.current.length < n) rain.current.push({ x: Math.random() * W, y: Math.random() * H, l: 8 + Math.random() * 14 });
      g.strokeStyle = 'rgba(180,210,235,0.35)'; g.lineWidth = 1;
      g.beginPath();
      for (const d of rain.current.slice(0, n)) {
        d.y += 18 + kmh(ego.v) * 0.1; d.x -= 3;
        if (d.y > H) { d.y = -20; d.x = Math.random() * W; }
        g.moveTo(d.x, d.y); g.lineTo(d.x - 3, d.y + d.l);
      }
      g.stroke();
    }

    // HUD labels on canvas
    g.fillStyle = 'rgba(17,19,21,0.75)'; g.beginPath(); g.roundRect(12, H - 46, 300, 34, 8); g.fill();
    g.fillStyle = '#9AA0A6'; g.font = '12px JetBrains Mono'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`km ${(ego.s / 1000).toFixed(2)}  ·  vis ${Math.round(tick.visTrue)} m  ·  stop ${Math.round(stopD)} m`, 22, H - 29);
    if (bad) {
      g.fillStyle = 'rgba(215,38,30,0.92)'; g.beginPath(); g.roundRect(W / 2 - 170, 14, 340, 34, 8); g.fill();
      g.fillStyle = '#fff'; g.font = '600 13px Inter'; g.textAlign = 'center';
      g.fillText('Stopping distance is longer than you can see', W / 2, 31);
    }
  }, [route, scenario, tick, zoom, showSensors]);

  return <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block', borderRadius: 14 }} />;
}

export function MiniMap({ route, scenario, s }: { route: Route; scenario: Scenario; s: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = 220, H = 150; cv.width = W * 2; cv.height = H * 2;
    const g = cv.getContext('2d')!; g.setTransform(2, 0, 0, 2, 0, 0);
    const xs = route.points.map((p) => p.x), ys = route.points.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const sc = Math.min((W - 20) / (maxX - minX || 1), (H - 20) / (maxY - minY || 1));
    const tx = (x: number) => 10 + (x - minX) * sc + ((W - 20) - (maxX - minX) * sc) / 2;
    const ty = (y: number) => H - 10 - (y - minY) * sc - ((H - 20) - (maxY - minY) * sc) / 2;
    g.fillStyle = 'rgba(17,19,21,0.85)'; g.fillRect(0, 0, W, H);
    g.beginPath(); route.points.forEach((p, i) => (i ? g.lineTo(tx(p.x), ty(p.y)) : g.moveTo(tx(p.x), ty(p.y))));
    g.strokeStyle = '#3A3F44'; g.lineWidth = 2; g.stroke();
    for (const f of scenario.fog) {
      g.beginPath(); let first = true;
      for (const p of route.points) if (p.s >= f.s0 && p.s <= f.s1) { if (first) { g.moveTo(tx(p.x), ty(p.y)); first = false; } else g.lineTo(tx(p.x), ty(p.y)); }
      g.strokeStyle = 'rgba(205,212,218,0.8)'; g.lineWidth = 5; g.stroke();
    }
    for (const h of scenario.hazards) { const p = pointAt(route, h.s); g.fillStyle = '#F5A800'; g.beginPath(); g.arc(tx(p.x), ty(p.y), 3, 0, 7); g.fill(); }
    const e = pointAt(route, s); g.fillStyle = '#5AA7E6'; g.beginPath(); g.arc(tx(e.x), ty(e.y), 4.5, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  }, [route, scenario, s]);
  return <canvas ref={ref} style={{ width: 220, height: 150, borderRadius: 10, border: '1px solid var(--border)' }} />;
}
