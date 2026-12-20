// "Can you stop in time?" — the pure logic behind the home-page mini-game. Simulated, not real data.
// One car on a foggy expressway at night, a bus stopped in the fog ahead. Round 1 has no help: the driver
// only learns about the bus when it comes out of the fog. Round 2 has Sadak Kavach: a roadside node measures
// the fog and sees the stopped bus, and the real safe-speed engine (src/engine) sets the number on the sign.
import { computeAdvisory } from '../../engine/safeSpeed';
import { kmh, ms } from '../../engine/physics';

/** Game assumptions. Stated in the UI next to the result, so the numbers can be checked. */
export const GAME = {
  startKmh: 80, // posted limit and starting speed
  legalKmh: 80,
  visM: 40, // fog visibility
  startGapM: 300, // car front to bus rear at the start
  cueGapM: 200, // round 2: the roadside node's warning reaches the car at this gap
  reactionS: 1.5, // the auto-driver's reaction time
  hardDecel: 6, // m/s², firm braking (the brake button)
  softDecel: 3, // m/s², the auto-driver slowing to the sign
} as const;

/** Distance (m) to stop from v (m/s): reaction distance plus braking distance. */
export function stopDistance(vMs: number, reactionS: number = GAME.reactionS, decel: number = GAME.hardDecel): number {
  return vMs * reactionS + (vMs * vMs) / (2 * decel);
}

/** Speed (m/s) left when hitting an obstacle `gapM` ahead while braking at `decel` from v. 0 if the car stops first. */
export function impactSpeed(vMs: number, gapM: number, decel: number = GAME.hardDecel): number {
  const v2 = vMs * vMs - 2 * decel * Math.max(0, gapM);
  return v2 > 0 ? Math.sqrt(v2) : 0;
}

/** The safe speed (km/h) the real engine gives for this game moment. Round 2 only: the roadside node supplies fog and the stopped bus. */
export function gameSafeKmh(gapM: number, speedKmh: number): number {
  const a = computeAdvisory({
    speedKmh, legalLimitKmh: GAME.legalKmh, visibilityM: GAME.visM, visibilitySource: 'roadside', night: true, streetLit: false,
    rainMmH: 0, grade: 0, superelevation: 0.04,
    hazards: [{ kind: 'stoppedTraffic', distM: Math.max(0, gapM), source: 'roadside', confidence: 0.9 }],
  });
  return a.safeKmh;
}

export type Outcome = { kind: 'stopped'; shortM: number } | { kind: 'hit'; kmh: number };

export interface GameState {
  kavach: boolean;
  t: number; // s since the round started
  x: number; // car front position (m)
  v: number; // m/s
  busX: number; // bus rear position (m)
  braking: 0 | 1 | 2; // 0 none, 1 soft (auto slowing to the sign), 2 hard
  cueT: number | null; // when the Sadak Kavach warning reached the car
  seenT: number | null; // when the bus came out of the fog
  safeKmh: number | null; // round 2: the sign's number
  outcome: Outcome | null;
}

export function newRound(kavach: boolean): GameState {
  return { kavach, t: 0, x: 0, v: ms(GAME.startKmh), busX: GAME.startGapM, braking: 0, cueT: null, seenT: null, safeKmh: null, outcome: null };
}

export const gapOf = (s: GameState) => s.busX - s.x;

/** The auto-driver: reacts 1.5 s after each cue. Slows softly to the sign, brakes hard once the bus is in sight. */
export function autoBrake(s: GameState): 0 | 1 | 2 {
  if (s.seenT !== null && s.t - s.seenT >= GAME.reactionS) return 2;
  if (s.kavach && s.cueT !== null && s.t - s.cueT >= GAME.reactionS && s.safeKmh !== null && kmh(s.v) > s.safeKmh + 0.5) return 1;
  return 0;
}

/** Advance the round by dt seconds. `brake`: 0 none, 1 soft, 2 hard. With no brake the car holds its speed (no throttle). */
export function stepRound(s: GameState, dt: number, brake: 0 | 1 | 2): GameState {
  if (s.outcome) return s;
  const n: GameState = { ...s, t: s.t + dt, braking: brake };
  const decel = brake === 2 ? GAME.hardDecel : brake === 1 ? GAME.softDecel : 0;
  const v0 = s.v;
  const v1 = Math.max(0, v0 - decel * dt);
  // distance this step, exact for constant deceleration (also when the car stops mid-step)
  const d = decel > 0 && v1 === 0 ? (v0 * v0) / (2 * decel) : ((v0 + v1) / 2) * dt;
  const gapBefore = s.busX - s.x;
  if (d >= gapBefore) {
    // contact this step: speed at the bus
    const vHit = decel > 0 ? impactSpeed(v0, gapBefore, decel) : v0;
    return { ...n, x: s.busX, v: 0, outcome: { kind: 'hit', kmh: Math.max(1, Math.round(kmh(vHit))) } };
  }
  n.x = s.x + d;
  n.v = v1;
  const gap = n.busX - n.x;
  if (n.seenT === null && gap <= GAME.visM) n.seenT = n.t;
  if (n.kavach && n.cueT === null && gap <= GAME.cueGapM) n.cueT = n.t;
  if (n.kavach && n.cueT !== null) n.safeKmh = gameSafeKmh(gap, kmh(n.v));
  if (n.v === 0) n.outcome = { kind: 'stopped', shortM: Math.max(0, Math.round(gap)) };
  return n;
}

/** Run a whole round with the auto-driver (used by attract mode and by the tests). */
export function autoRound(kavach: boolean, dt = 1 / 60): GameState {
  let s = newRound(kavach);
  for (let i = 0; i < 60 * 120 && !s.outcome; i++) s = stepRound(s, dt, autoBrake(s));
  return s;
}

export function outcomeText(o: Outcome): string {
  return o.kind === 'stopped' ? `Stopped ${o.shortM} m short` : `Would have hit at ${o.kmh} km/h`;
}
