// Driver's-eye view: a hand-written 2D-canvas perspective road. Fog density follows the simulator's visibility,
// the tail lights of stopped traffic appear out of the fog as the car closes in, and the safe-speed roundel sits on
// top. Light on purpose: one canvas, ~30 fps, DPR capped, static frames under prefers-reduced-motion.
import { useEffect, useRef } from 'react';
import { Label, Roundel } from './Sign';

export interface EyeState {
  visM: number;          // true visibility (m)
  speedKmh: number;
  safeKmh: number;
  stoppedGapM: number | null; // distance to the nearest stopped vehicle ahead
  night: boolean;
  lit?: boolean;        // street lights along the road (Yamuna: yes)
  curvature?: number;   // 1/R, bends the drawn road
}

const FAR = 320; // metres drawn
const EYE_H = 1.3; // camera height (m)

export function DriverEye({ state, roundelSize = 96, caption = 'Simulation' }: { state: EyeState; roundelSize?: number; caption?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef(state);
  st.current = state;
  const travelled = useRef(0);

  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const g = cv.getContext('2d'); if (!g) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = performance.now(), lastDraw = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const s = st.current;
      if (!reduce) travelled.current += (s.speedKmh / 3.6) * dt;
      if (now - lastDraw >= (reduce ? 500 : 33)) {
        lastDraw = now;
        const dpr = Math.min(1.5, devicePixelRatio || 1);
        const W = cv.clientWidth, H = cv.clientHeight;
        if (!W || !H) { raf = requestAnimationFrame(draw); return; } // hidden or not laid out yet: avoids NaN gradient stops
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const hor = H * 0.42, cx = W / 2, f = H * 0.9; // focal length in px
        const yAt = (z: number) => hor + (EYE_H * f) / z;
        const bend = Math.max(-0.004, Math.min(0.004, s.curvature ?? 0));
        const xAt = (x: number, z: number) => cx + ((x + (bend * z * z) / 2) * f) / z;
        const vis = Math.max(5, s.visM);
        const fogA = (z: number) => 1 - Math.exp((-3 * z) / vis); // 5 % contrast at the visibility distance
        const fogRGB = s.night ? '96,98,100' : '176,180,182';

        // sky and ground
        g.fillStyle = s.night ? '#0B0D10' : '#5E6468'; g.fillRect(0, 0, W, hor + 1);
        g.fillStyle = s.night ? '#0A0B0C' : '#2A2E2A'; g.fillRect(0, hor, W, H - hor);
        // road surface in depth slices (near to far), each blended into the fog
        const LANE = 3.6, HALF = LANE * 1.5;
        for (let z = 2; z < FAR; z *= 1.08) {
          const z2 = z * 1.08;
          const a = fogA(z);
          const fr = s.night ? 74 : 176;
          g.fillStyle = `rgb(${Math.round(52 + (fr - 52) * a)},${Math.round(56 + (fr - 52) * a)},${Math.round(60 + (fr - 52) * a)})`;
          g.beginPath();
          g.moveTo(xAt(-HALF, z), yAt(z)); g.lineTo(xAt(HALF, z), yAt(z)); g.lineTo(xAt(HALF, z2), yAt(z2)); g.lineTo(xAt(-HALF, z2), yAt(z2));
          g.closePath(); g.fill();
        }
        // edge lines and lane dashes (dashes scroll with distance travelled)
        const dash = 6, gap = 9, period = dash + gap;
        const off = travelled.current % period;
        for (const lx of [-HALF + 0.15, HALF - 0.15]) {
          g.strokeStyle = 'rgba(244,243,239,0.75)'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(xAt(lx, 2), yAt(2)); g.lineTo(xAt(lx, FAR), yAt(FAR)); g.stroke();
        }
        for (const lx of [-LANE / 2, LANE / 2]) {
          for (let z0 = 2 - off; z0 < FAR; z0 += period) {
            const za = Math.max(2, z0), zb = z0 + dash; if (zb <= 2) continue;
            const a = 1 - fogA(za);
            g.strokeStyle = `rgba(244,243,239,${(0.85 * a).toFixed(3)})`;
            g.lineWidth = Math.min(5, Math.max(1, (0.15 * f) / za));
            g.beginPath(); g.moveTo(xAt(lx, za), yAt(za)); g.lineTo(xAt(lx, zb), yAt(zb)); g.stroke();
          }
        }
        // roadside reflector posts every 25 m, fading into the fog
        for (let z0 = 25 - (travelled.current % 25); z0 < FAR; z0 += 25) {
          if (z0 < 3) continue;
          const a = 1 - fogA(z0), hgt = (1.0 * f) / z0, wdt = Math.max(1, (0.12 * f) / z0);
          for (const side of [-1, 1]) {
            const x = xAt(side * (HALF + 1.2), z0), yb = yAt(z0);
            g.fillStyle = `rgba(200,204,208,${(0.8 * a).toFixed(3)})`; g.fillRect(x - wdt / 2, yb - hgt, wdt, hgt);
            g.fillStyle = `rgba(245,168,0,${a.toFixed(3)})`; g.fillRect(x - wdt / 2, yb - hgt, wdt, hgt * 0.18);
          }
        }
        // a fog veil over everything, thickest at the horizon
        const veil = g.createLinearGradient(0, 0, 0, H);
        const k = Math.min(1, 60 / vis);
        veil.addColorStop(0, `rgba(${fogRGB},${(0.85 * Math.min(1, 200 / vis + 0.1)).toFixed(3)})`);
        veil.addColorStop(hor / H, `rgba(${fogRGB},${(0.8 * Math.min(1, 150 / vis)).toFixed(3)})`);
        veil.addColorStop(Math.min(0.99, hor / H + 0.18), `rgba(${fogRGB},${(0.3 * Math.min(1, 150 / vis)).toFixed(3)})`);
        veil.addColorStop(1, `rgba(${fogRGB},${(0.08 * k).toFixed(3)})`);
        g.fillStyle = veil; g.fillRect(0, 0, W, H);
        // street lights on the median every 40 m: poles plus a lamp glow that the fog spreads and then swallows
        if (s.lit) {
          for (let z0 = 40 - (travelled.current % 40); z0 < 260; z0 += 40) {
            if (z0 < 4) continue;
            const a = 1 - fogA(z0 * 0.3);
            const x = xAt(-HALF - 0.8, z0), yb = yAt(z0), top = hor + ((EYE_H - 10) * f) / z0;
            g.strokeStyle = `rgba(150,154,158,${(0.7 * (1 - fogA(z0))).toFixed(3)})`; g.lineWidth = Math.max(1, (0.2 * f) / z0);
            g.beginPath(); g.moveTo(x, yb); g.lineTo(x, top); g.lineTo(x + (1.6 * f) / z0, top); g.stroke();
            const lx = x + (1.6 * f) / z0, rr = Math.max(6, (9 * f) / z0);
            const glow = g.createRadialGradient(lx, top, 0, lx, top, rr);
            glow.addColorStop(0, `rgba(255,236,200,${(0.9 * a).toFixed(3)})`); glow.addColorStop(0.15, `rgba(255,226,180,${(0.45 * a).toFixed(3)})`); glow.addColorStop(1, 'rgba(255,226,180,0)');
            g.fillStyle = glow; g.fillRect(lx - rr, top - rr, rr * 2, rr * 2);
          }
        }
        // stopped traffic: a car 9 m before the bus, both in our lane; tail lights fade in through the fog
        const gap0 = s.stoppedGapM;
        if (gap0 !== null && gap0 < FAR) {
          const veh = [{ z: gap0 + 4, w: 1.8, h: 1.5 }, { z: gap0 + 13, w: 2.5, h: 3.2 }];
          for (const v of veh.reverse()) {
            if (v.z < 2.5 || v.z > FAR) continue;
            const a = 1 - fogA(v.z);
            const x0 = xAt(-v.w / 2, v.z), x1 = xAt(v.w / 2, v.z);
            const yb = yAt(v.z), yt = hor + ((EYE_H - v.h) * f) / v.z;
            g.fillStyle = `rgba(20,22,24,${a.toFixed(3)})`; g.fillRect(x0, yt, x1 - x0, yb - yt);
            // tail lights carry further than the body: they are bright
            const la = Math.min(1, (1 - fogA(v.z * 0.3)) * 1.2);
            const r = Math.max(2.5, (0.14 * f) / v.z);
            const ly = yb - (yb - yt) * 0.35;
            for (const lx of [x0 + r * 1.4, x1 - r * 1.4]) {
              const halo = g.createRadialGradient(lx, ly, 0, lx, ly, r * 5);
              halo.addColorStop(0, `rgba(255,60,40,${(0.45 * la).toFixed(3)})`); halo.addColorStop(1, 'rgba(255,60,40,0)');
              g.fillStyle = halo; g.fillRect(lx - r * 5, ly - r * 5, r * 10, r * 10);
              g.fillStyle = `rgba(255,70,50,${la.toFixed(3)})`; g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fill();
            }
          }
        }
        // headlight pool on the road just ahead
        const pool = g.createRadialGradient(cx, H, 10, cx, H, H * 0.75);
        pool.addColorStop(0, 'rgba(255,246,220,0.22)'); pool.addColorStop(1, 'rgba(255,246,220,0)');
        g.fillStyle = pool; g.fillRect(0, hor, W, H - hor);
        // dashboard edge
        g.fillStyle = '#0A0B0C'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.93); g.quadraticCurveTo(cx, H * 0.86, W, H * 0.93); g.lineTo(W, H); g.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const over = state.speedKmh > state.safeKmh + 3;
  return (
    <div className="eye">
      <canvas ref={ref} className="eye-canvas" aria-label={`Driver's view, simulated. Visibility ${Math.round(state.visM)} metres.${state.stoppedGapM !== null && state.stoppedGapM < 300 ? ` Stopped traffic ${Math.round(state.stoppedGapM)} metres ahead.` : ''}`} role="img" />
      <div className="eye-label"><Label kind="sim">{caption}</Label></div>
      <div className="eye-roundel"><Roundel kmhValue={state.safeKmh} size={roundelSize} over={over} /></div>
      <div className="eye-speed"><b>{Math.round(state.speedKmh)}</b> km/h</div>
    </div>
  );
}
