import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Number that ticks up (600 ms ease-out) the first time it scrolls into view. Landing and Ops only, never on a driver screen. */
export function CountUp({ to, decimals = 0, ms = 600 }: { to: number; decimals?: number; ms?: number }) {
  const [v, setV] = useState(() => (reduced() ? to : 0));
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduced() || !el.current || typeof IntersectionObserver === 'undefined') { setV(to); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / ms);
        setV(to * (1 - Math.pow(1 - k, 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, ms]);
  return <span ref={el} className="countup">{v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>;
}

/** Position on a log scale from 10 m to 2 km. */
const logPos = (m: number) => Math.max(0, Math.min(1, (Math.log10(Math.max(10, m)) - 1) / (Math.log10(2000) - 1)));

/**
 * Fog-density band: a gradient strip from dense fog (left) to clear air (right), with a marker at the visibility.
 * Static: no animation, so it is safe next to a driver display.
 */
export function FogBand({ visM, label = 'Visibility', compact = false }: { visM: number; label?: string; compact?: boolean }) {
  const p = logPos(visM);
  const txt = visM >= 1000 ? `${(visM / 1000).toFixed(visM >= 10000 ? 0 : 1)} km` : `${Math.round(visM)} m`;
  return (
    <div className={`fogband${compact ? ' compact' : ''}`} role="img" aria-label={`${label}: ${txt}`}>
      <div className="fogband-head">
        <span className="kicker">{label}</span>
        <b className="fogband-val">{txt}</b>
      </div>
      <div className="fogband-strip">
        <span className="fogband-veil" style={{ width: `${p * 100}%` }} />
        <span className="fogband-mark" style={{ left: `${p * 100}%` }} />
      </div>
      {!compact && <div className="fogband-scale"><span>10 m · dense fog</span><span>100 m</span><span>1 km</span><span>clear</span></div>}
    </div>
  );
}

/**
 * Stopping-distance ribbon: the road you can see (teal) against the road you need to stop (white),
 * with the part you cannot see in red. Static, so it is fine on the simulator.
 */
export function StopRibbon({ visM, stopM, speedKmh }: { visM: number; stopM: number; speedKmh: number }) {
  const max = Math.max(60, Math.min(400, Math.max(visM, stopM) * 1.15));
  const vis = Math.min(visM, max) / max, stop = Math.min(stopM, max) / max;
  const short = stopM > visM + 1;
  return (
    <div className="stopribbon" role="img" aria-label={`At ${Math.round(speedKmh)} km/h you need ${Math.round(stopM)} m to stop and can see ${Math.round(visM)} m`}>
      <div className="stopribbon-head">
        <span className="kicker">Stopping distance at {Math.round(speedKmh)} km/h</span>
        <b className={short ? 'bad' : 'ok'}>{Math.round(stopM)} m {short ? `· ${Math.round(stopM - visM)} m past what you can see` : '· inside what you can see'}</b>
      </div>
      <div className="stopribbon-track">
        <span className="stopribbon-car" aria-hidden />
        <span className="stopribbon-seen" style={{ width: `${vis * 100}%` }} />
        <span className="stopribbon-need" style={{ width: `${stop * 100}%` }} />
        {short && <span className="stopribbon-red" style={{ left: `${vis * 100}%`, width: `${(stop - vis) * 100}%` }} />}
        <span className="stopribbon-wall" style={{ left: `${vis * 100}%` }} />
      </div>
      <div className="stopribbon-scale"><span>car</span><span>you can see {Math.round(visM)} m</span></div>
    </div>
  );
}
