// Fog pile-up laboratory: a platoon of human drivers on one lane, a vehicle stops suddenly ahead.
// Car-following = Intelligent Driver Model (Treiber et al., 2000) with two human limits added:
//   1) drivers only perceive a leader that is inside the visibility distance (tail lights in fog), and
//   2) after a surprise (brake lights, or a stopped vehicle emerging from fog) they need a perception–reaction
//      time τ before braking hard (Gipps-style reaction to unexpected events).
// Sadak Kavach effects modelled:
//   a) advisory safe speed on signs / in-car (drivers who comply lower their desired speed),
//   b) connected "stopped traffic ahead" warning: equipped vehicles perceive the queue tail beyond visibility,
//      after a detection + network latency.
// All parameters are assumptions, shown in the UI and README. This is a comparative experiment, not a forecast.
import { kmh, ms, speedToStopWithin, occupantFatalityRisk, type Surface } from '../engine/physics';

export interface PileupParams {
  vehicles: number;
  visibilityM: number;
  surface: Surface;
  desiredMeanKmh: number; // what drivers choose in fog today (posted fog cap on Yamuna Expressway: 75)
  desiredSdKmh: number;
  headwayMeanS: number; // drivers tail-gate in fog to keep tail-lights in view
  headwaySdS: number;
  reactionMeanS: number;
  reactionSdS: number;
  system: {
    enabled: boolean;
    advisoryCompliance: number; // share of drivers who slow to the advisory safe speed
    connectedPenetration: number; // share of vehicles receiving the in-car / cell-broadcast queue warning
    latencyS: number; // detection + delivery
    warnRangeM: number;
  };
  seed: number;
  durationS: number;
  dt: number;
}

export const DEFAULT_PARAMS: PileupParams = {
  vehicles: 30,
  visibilityM: 50,
  surface: 'dry',
  desiredMeanKmh: 70,
  desiredSdKmh: 10,
  headwayMeanS: 1.4,
  headwaySdS: 0.4,
  reactionMeanS: 1.8, // surprise braking reaction, Green (2000) ~1.5 s typical with a long upper tail
  reactionSdS: 0.5,
  system: { enabled: false, advisoryCompliance: 0.6, connectedPenetration: 0.4, latencyS: 3, warnRangeM: 3000 },
  seed: 1,
  durationS: 180,
  dt: 0.05,
};

export interface Vehicle {
  id: number;
  x: number; // front bumper position (m)
  v: number; // m/s
  v0: number; // desired speed
  T: number; // desired time headway
  tau: number; // reaction time
  equipped: boolean;
  compliant: boolean;
  crashed: boolean;
  warnedAt: number | null;
  cueAt: number | null;
  len: number;
  bMax: number;
}

export interface Collision { t: number; follower: number; leader: number; closingKmh: number; riskFollower: number; riskLeader: number }

export interface Frame { t: number; xs: number[]; vs: number[]; crashed: boolean[]; warned: boolean[] }

export interface PileupResult {
  collisions: Collision[];
  vehiclesInvolved: number;
  maxClosingKmh: number;
  expectedFatalities: number; // sum of per-occupant Joksch risk (1 occupant per vehicle; buses would be far worse)
  stoppedSafely: number;
  frames: Frame[];
  advisoryKmh: number;
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hard-braking deceleration (m/s²) typical drivers actually achieve (not the tyre limit): cars ≈0.65 g dry;
 * loaded buses/trucks ≈0.45 g dry. Wet values scaled by the wet/dry friction ratio. Assumptions, see README.
 */
const CAR_DECEL: Record<Surface, number> = { dry: 6.5, wet: 4.5, heavyRain: 3.5 };
const HEAVY_DECEL: Record<Surface, number> = { dry: 4.5, wet: 3.3, heavyRain: 2.6 };

export function runPileup(p: PileupParams, recordFrames = false): PileupResult {
  const rnd = mulberry32(p.seed * 9973 + 17);
  const gauss = () => {
    const u = Math.max(1e-9, rnd()), v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const advisory = speedToStopWithin(p.visibilityM, p.surface);

  // Build platoon from the front (id 0 = the vehicle that will stop)
  const veh: Vehicle[] = [];
  let x = 0;
  let prevV = 0;
  for (let i = 0; i < p.vehicles; i++) {
    // Draw every random number for every vehicle regardless of settings (common random numbers),
    // so "today" and "with Sadak Kavach" runs face exactly the same drivers, vehicles and gaps.
    const v0 = ms(Math.max(35, p.desiredMeanKmh + p.desiredSdKmh * gauss()));
    const T = Math.max(0.6, p.headwayMeanS + p.headwaySdS * gauss());
    const tau = Math.max(0.7, p.reactionMeanS + p.reactionSdS * gauss());
    const rEquip = rnd(), rComply = rnd(), rBig = rnd();
    // Arrival headway: platoon (tail-gating, T) or a gap from free-flowing night traffic (shifted exponential)
    const rGap = rnd();
    const arrivalH = rGap < 0.5 ? T : 1.2 + -Math.log(Math.max(1e-6, rnd())) * 5;
    const equipped = p.system.enabled && rEquip < p.system.connectedPenetration;
    const compliant = p.system.enabled && rComply < p.system.advisoryCompliance;
    const v0eff = compliant ? Math.min(v0, advisory) : v0;
    const len = rBig < 0.15 ? 12 : 4.5; // ~15% buses/trucks
    if (i > 0) {
      // Spacing: arrival headway at own speed, plus room to settle if faster than the vehicle ahead.
      const dvInit = Math.max(0, v0eff - prevV);
      x -= len + 2 + v0eff * arrivalH + dvInit * tau + (dvInit * dvInit) / 2;
    }
    veh.push({ id: i, x, v: i === 0 ? v0eff : v0eff, v0: v0eff, T, tau, equipped, compliant, crashed: false, warnedAt: null, cueAt: null, len, bMax: len > 10 ? HEAVY_DECEL[p.surface] : CAR_DECEL[p.surface] });
    prevV = v0eff;
  }

  const steps = Math.round(p.durationS / p.dt);
  const collisions: Collision[] = [];
  const hitPairs = new Set<number>();
  const frames: Frame[] = [];
  const incidentT = 20.0; // the lead vehicle stops (breakdown / first crash) after a 20 s warm-up
  let queueTailX: number | null = null;
  let queueKnownAt: number | null = null;
  const accPrev = new Float64Array(veh.length);

  for (let k = 0; k < steps; k++) {
    const t = k * p.dt;

    // Queue tail = rear-most of the contiguous stopped vehicles from the front (what an equipped car / roadside unit reports)
    if (t >= incidentT) {
      let tail = veh[0].x - veh[0].len;
      for (let i = 1; i < veh.length; i++) {
        if (veh[i].v < 1.5) tail = veh[i].x - veh[i].len; else break;
      }
      if (queueKnownAt === null) queueKnownAt = t + p.system.latencyS;
      if (t >= queueKnownAt) queueTailX = tail;
    }

    const acc = new Float64Array(veh.length);
    if (k === 0) accPrev.fill(0);
    for (let i = 0; i < veh.length; i++) {
      const q = veh[i];
      if (i === 0) {
        acc[i] = t >= incidentT ? -CAR_DECEL[p.surface] * 1.2 : 0; // abrupt stop (breakdown / first impact)
        continue;
      }
      if (q.crashed) { acc[i] = -q.bMax; continue; }
      // Perception: the driver only sees a leader inside the visibility distance (tail lights in fog).
      const L = veh[i - 1];
      let gap = L.x - L.len - q.x;
      let dv = q.v - L.v;
      let sees = gap <= p.visibilityM;

      // Connected warning: equipped vehicles "see" the queue tail beyond visibility once warned.
      if (q.equipped && queueTailX !== null && queueTailX > q.x && queueTailX - q.x < p.system.warnRangeM) {
        if (q.warnedAt === null) { q.warnedAt = t; q.cueAt = q.cueAt ?? t; }
        const vg = queueTailX - q.x;
        if (!sees || vg < gap) { gap = vg; dv = q.v; sees = true; }
      }

      // Surprise cue: brake lights of a visible leader, or a visible (near-)stopped vehicle while we are fast.
      const cue = sees && ((accPrev[i - 1] < -3) || (L.v < 3 && q.v > 8) || dv > 3); // brake lights, stopped vehicle, or fast looming
      if (cue && q.cueAt === null) q.cueAt = t;

      // IDM
      const a = 1.0, b = 2.0, s0 = 2.0;
      const free = 1 - Math.pow(q.v / Math.max(1, q.v0), 4);
      let interact = 0;
      if (sees && gap > 0) {
        const sStar = s0 + Math.max(0, q.v * q.T + (q.v * dv) / (2 * Math.sqrt(a * b)));
        interact = (sStar / gap) ** 2;
      } else if (sees && gap <= 0) interact = 1e3;
      let ai = Math.max(-q.bMax, a * (free - interact));
      // Perception–reaction time: until τ has passed since the surprise cue, the driver brakes no harder than gently.
      const reacted = q.cueAt !== null && t - q.cueAt >= q.tau;
      if (!reacted) ai = Math.max(ai, -0.5); // foot off the accelerator, not yet braking
      acc[i] = ai;
    }

    accPrev.set(acc);
    // Integrate
    for (let i = 0; i < veh.length; i++) {
      const q = veh[i];
      const nv = Math.max(0, q.v + acc[i] * p.dt);
      q.x += (q.v + nv) * 0.5 * p.dt;
      q.v = nv;
    }
    // Collisions (follower front passes leader rear)
    for (let i = 1; i < veh.length; i++) {
      const L = veh[i - 1], F = veh[i];
      if (F.x > L.x - L.len) {
        const closing = F.v - L.v;
        const key = F.id * 1000 + L.id;
        if (closing > 0.3 && !hitPairs.has(key) && t >= incidentT) {
          hitPairs.add(key);
          const dvEach = kmh(closing) / 2; // equal-mass plastic impact
          collisions.push({
            t, follower: F.id, leader: L.id, closingKmh: kmh(closing),
            riskFollower: occupantFatalityRisk(dvEach), riskLeader: occupantFatalityRisk(dvEach),
          });
          const vc = (F.v + L.v) / 2;
          F.v = vc; L.v = vc; F.crashed = true; L.crashed = true;
        }
        F.x = L.x - L.len - 0.01;
      }
    }
    if (recordFrames && k % 4 === 0) {
      frames.push({ t, xs: veh.map((q) => q.x), vs: veh.map((q) => q.v), crashed: veh.map((q) => q.crashed || (q.id === 0 && t >= incidentT)), warned: veh.map((q) => q.warnedAt !== null) });
    }
  }

  const involved = new Set<number>();
  collisions.forEach((c) => { involved.add(c.follower); involved.add(c.leader); });
  return {
    collisions,
    vehiclesInvolved: involved.size,
    maxClosingKmh: collisions.reduce((m, c) => Math.max(m, c.closingKmh), 0),
    expectedFatalities: collisions.reduce((s, c) => s + c.riskFollower + c.riskLeader, 0),
    stoppedSafely: veh.length - involved.size,
    frames,
    advisoryKmh: kmh(advisory),
  };
}

export interface ExperimentRow {
  visibilityM: number; surface: Surface; label: string;
  meanCollisions: number; meanInvolved: number; meanMaxClosingKmh: number; meanExpectedFatalities: number;
  runsWithPileup: number; runs: number; advisoryKmh: number;
}

export function experiment(base: PileupParams, label: string, runs: number): ExperimentRow {
  let c = 0, inv = 0, mc = 0, ef = 0, withPile = 0, adv = 0;
  for (let s = 1; s <= runs; s++) {
    const r = runPileup({ ...base, seed: s });
    c += r.collisions.length; inv += r.vehiclesInvolved; mc += r.maxClosingKmh; ef += r.expectedFatalities;
    if (r.vehiclesInvolved >= 3) withPile++;
    adv = r.advisoryKmh;
  }
  return {
    visibilityM: base.visibilityM, surface: base.surface, label,
    meanCollisions: c / runs, meanInvolved: inv / runs, meanMaxClosingKmh: mc / runs,
    meanExpectedFatalities: ef / runs, runsWithPileup: withPile, runs, advisoryKmh: adv,
  };
}
