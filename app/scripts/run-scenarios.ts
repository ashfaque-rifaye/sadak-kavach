// Headless run of every drive scenario × assist mode. Run: npx tsx scripts/run-scenarios.ts
// Writes public/data/scenario-results.json and prints a table (used in README).
import { readFileSync, writeFileSync } from 'node:fs';
import { SCENARIOS } from '../src/sim/scenarios';
import { DEFAULT_SENSORS, finishRoute, nearestStalledGap, newEgo, step, syntheticRoute, type AssistMode, type Route } from '../src/sim/world';
import { kmh } from '../src/engine/physics';

function route(id: string): Route {
  if (id === 'village' || id === 'city') return syntheticRoute(id);
  const j = JSON.parse(readFileSync(new URL(`../public/data/route-${id}.json`, import.meta.url), 'utf8'));
  return finishRoute(id, j.name, j.source, j.points);
}
const rows: any[] = [];
for (const base of SCENARIOS) {
  const r = route(base.routeId);
  for (const assist of ['off', 'advise', 'limiter'] as AssistMode[]) {
    const sc = structuredClone(base);
    const ego = newEgo(sc, assist);
    let t = 0, maxOver = 0, overSecs = 0, curveOver = 0;
    const endS = Math.min(r.length - 60, sc.startS + 10000);
    while (!ego.crashed && ego.s < endS && t < 900) {
      const tk = step(sc, r, ego, DEFAULT_SENSORS, t, 0.05);
      t += 0.05;
      const over = kmh(ego.v) - tk.advisory.safeKmh;
      if (over > 5) overSecs += 0.05; maxOver = Math.max(maxOver, over);
      // curve exceedance vs design curve speed
      const c = r.curves.find((c) => Math.abs(c.sMin - ego.s) < r.step);
      if (c) curveOver = Math.max(curveOver, kmh(ego.v) - Math.sqrt(127 * c.rMin * (sc.superelevation + 0.11)));
      if (ego.v < 0.05 && t > 30 && sc.hazards.some((h) => h.kind === 'stalled' && h.s > ego.s && h.s - ego.s < 100)) break;
    }
    // Gap to the NEAREST stalled vehicle ahead (fixed 20 Dec 2026: previously measured to the bus, but a car is stopped 9 m behind it).
    const gap = !ego.crashed && ego.v < 0.1 ? nearestStalledGap(sc, ego.s) : null;
    rows.push({
      scenario: base.id, assist, crashed: ego.crashed ?? '', km: ((ego.s - sc.startS) / 1000).toFixed(2), minutes: (t / 60).toFixed(1),
      stoppedGapM: gap ? Math.round(gap.gapM) : '', stoppedShortOf: gap ? gap.label : '',
      secondsOver5kmhAboveSafe: Math.round(overSecs), maxAboveSafeKmh: Math.round(maxOver), maxCurveExcessKmh: Math.round(Math.max(0, curveOver)),
      imuReports: ego.imuEvents.length,
    });
  }
}
writeFileSync(new URL('../public/data/scenario-results.json', import.meta.url), JSON.stringify(rows, null, 1));
console.table(rows);
