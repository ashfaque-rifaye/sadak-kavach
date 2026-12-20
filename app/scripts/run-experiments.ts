// Reproducible pile-up experiment. Run: npx tsx scripts/run-experiments.ts
// Writes public/data/experiments.json (shown in the Evidence view and README).
import { writeFileSync } from 'node:fs';
import { DEFAULT_PARAMS, experiment, type PileupParams } from '../src/sim/pileup';

const RUNS = 100;
const rows = [];
const configs: [string, Partial<PileupParams['system']> & { enabled: boolean }][] = [
  ['Today (fixed fog cap, no warning)', { enabled: false }],
  ['Advisory speed only (60% comply)', { enabled: true, advisoryCompliance: 0.6, connectedPenetration: 0 }],
  ['Queue warning only (40% equipped)', { enabled: true, advisoryCompliance: 0, connectedPenetration: 0.4 }],
  ['Sadak Kavach: 60% comply + 40% equipped', { enabled: true, advisoryCompliance: 0.6, connectedPenetration: 0.4 }],
  ['Sadak Kavach: cell broadcast reach 90% + 60% comply', { enabled: true, advisoryCompliance: 0.6, connectedPenetration: 0.9 }],
];
for (const vis of [30, 50, 100, 200]) {
  for (const surface of ['dry', 'wet'] as const) {
    for (const [label, sys] of configs) {
      const p: PileupParams = { ...DEFAULT_PARAMS, visibilityM: vis, surface, system: { ...DEFAULT_PARAMS.system, ...sys } };
      rows.push(experiment(p, label, RUNS));
    }
  }
}
writeFileSync(new URL('../public/data/experiments.json', import.meta.url), JSON.stringify({ generated: new Date().toISOString(), runsPerCell: RUNS, params: DEFAULT_PARAMS, rows }, null, 1));
for (const r of rows.filter((r) => r.surface === 'dry')) {
  console.log(`${String(r.visibilityM).padStart(4)}m  ${r.label.padEnd(52)} collisions ${r.meanCollisions.toFixed(2).padStart(5)}  involved ${r.meanInvolved.toFixed(1).padStart(4)}  maxClosing ${r.meanMaxClosingKmh.toFixed(0).padStart(3)} km/h  E[deaths] ${r.meanExpectedFatalities.toFixed(3)}  pileups ${r.runsWithPileup}/${r.runs}  advisory ${r.advisoryKmh.toFixed(0)}`);
}
