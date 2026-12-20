// Road-safety physics used by the safe-speed engine.
// Every constant is an explicit, documented assumption so judges can audit it.

export const G = 9.81; // m/s²

export const kmh = (ms: number) => ms * 3.6;
export const ms = (kmh: number) => kmh / 3.6;

/**
 * Longitudinal friction (braking) by surface state.
 * Dry design value 0.35 follows the IRC:66 / IRC:SP:84 stopping-sight-distance convention (to verify clause).
 * Wet 0.25 and heavy rain 0.18 are conservative assumptions, not measurements.
 */
export const BRAKE_FRICTION = { dry: 0.35, wet: 0.25, heavyRain: 0.18 } as const;

/** Lateral (side) friction for curve speed. IRC uses 0.15 for design; wet reduction is our assumption. */
export const SIDE_FRICTION = { dry: 0.15, wet: 0.11, heavyRain: 0.08 } as const;

export type Surface = keyof typeof BRAKE_FRICTION;

/** Perception–reaction time. IRC:66 uses 2.5 s for design; fog and night drivers are slower, never faster. */
export const REACTION_S = 2.5;

/** Stopping distance (m) from speed v (m/s): reaction distance + braking distance on grade (+ uphill, − downhill). */
export function stoppingDistance(v: number, surface: Surface = 'dry', grade = 0, reaction = REACTION_S): number {
  const a = G * Math.max(0.05, BRAKE_FRICTION[surface] + grade);
  return v * reaction + (v * v) / (2 * a);
}

/**
 * Highest speed (m/s) at which a driver can stop within `dist` metres.
 * Solves v·t + v²/(2a) = d  →  v = a·(−t + √(t² + 2d/a)).
 */
export function speedToStopWithin(dist: number, surface: Surface = 'dry', grade = 0, reaction = REACTION_S): number {
  if (dist <= 0) return 0;
  const a = G * Math.max(0.05, BRAKE_FRICTION[surface] + grade);
  return a * (-reaction + Math.sqrt(reaction * reaction + (2 * dist) / a));
}

/**
 * Highest speed (m/s) now so that after reacting, comfortable braking at `decel` reaches `vTarget` by `dist` metres.
 * Solves v·t + (v² − vT²)/(2b) = d.
 */
export function speedToSlowWithin(dist: number, vTarget: number, decel = 2.5, reaction = 1.5): number {
  if (dist <= 0) return vTarget;
  const b = decel;
  const t = reaction;
  // v² + 2bt·v − (vT² + 2bd) = 0
  const disc = (b * t) ** 2 + vTarget * vTarget + 2 * b * dist;
  return Math.max(vTarget, -b * t + Math.sqrt(disc));
}

/**
 * Maximum comfortable curve speed (km/h): v = √(127·R·(e + f)) — the standard AASHTO/IRC relation.
 * e = superelevation (fraction), f = side friction.
 */
export function curveSpeedKmh(radius: number, surface: Surface = 'dry', superelevation = 0.04): number {
  return Math.sqrt(127 * radius * (superelevation + SIDE_FRICTION[surface]));
}

/**
 * Pedestrian fatality risk vs impact speed (km/h). Logistic fit from Rosén & Sander (2009), Accid. Anal. Prev. 41(3):
 * P = 1 / (1 + exp(6.9 − 0.090·v)).
 */
export function pedestrianFatalityRisk(impactKmh: number): number {
  return 1 / (1 + Math.exp(6.9 - 0.09 * impactKmh));
}

/**
 * Occupant fatality risk vs delta-V (km/h), Joksch (1993) power form: P = (Δv / 71 mph)^4, capped at 1.
 * Used only for comparing simulated pile-ups with/without warnings, never as a prediction for a real crash.
 */
export function occupantFatalityRisk(deltaVKmh: number): number {
  const mph = deltaVKmh / 1.609;
  return Math.min(1, (mph / 71) ** 4);
}

/** Visibility in rain (m) – rough Koschmieder-style relation used in road-weather literature; an assumption. */
export function rainVisibility(mmPerHour: number): number {
  if (mmPerHour <= 0) return 10000;
  return Math.max(60, Math.min(10000, 2700 * Math.pow(mmPerHour, -0.6)));
}

export function surfaceFor(rainMmH: number): Surface {
  if (rainMmH >= 15) return 'heavyRain';
  if (rainMmH > 0.2) return 'wet';
  return 'dry';
}
