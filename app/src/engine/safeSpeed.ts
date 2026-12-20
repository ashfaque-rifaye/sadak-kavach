// The Sadak Kavach safe-speed engine: one number, "the survivable speed for this place, this moment",
// computed as the minimum over independent physical constraints, each with a plain-language reason.
import {
  curveSpeedKmh, kmh, ms, speedToSlowWithin, speedToStopWithin, stoppingDistance, surfaceFor, type Surface,
} from './physics';

export type HazardKind =
  | 'curve' | 'pothole' | 'speedBreaker' | 'pedestrian' | 'animal' | 'stoppedTraffic' | 'villageZone';

export type SensorSource = 'camera' | 'radar' | 'imu' | 'map' | 'v2x' | 'roadside' | 'weather' | 'crowd';

export interface Hazard {
  kind: HazardKind;
  distM: number; // distance ahead along the road (0 = here)
  source: SensorSource;
  confidence: number; // 0..1
  radiusM?: number; // curves
  id?: string;
}

export interface DrivingContext {
  speedKmh: number;
  legalLimitKmh: number;
  visibilityM: number; // fused meteorological visibility
  visibilitySource: SensorSource;
  night: boolean;
  streetLit: boolean;
  rainMmH: number;
  grade: number; // + uphill, − downhill (fraction)
  superelevation: number;
  hazards: Hazard[];
}

export type Level = 'clear' | 'advisory' | 'caution' | 'warning' | 'critical';

export interface Constraint {
  id: string;
  kind: HazardKind | 'legal' | 'visibility' | 'headlights';
  limitKmh: number;
  distM: number;
  source: SensorSource | 'law';
  en: string;
  hi: string;
}

export interface Advisory {
  safeKmh: number;
  binding: Constraint;
  constraints: Constraint[];
  level: Level;
  surface: Surface;
  stoppingDistM: number; // at current speed
  en: string;
  hi: string;
}

const roundDown5 = (v: number) => Math.max(10, Math.floor(v / 5) * 5);
const fmtDist = (d: number) => (d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);
const fmtDistHi = (d: number) => (d >= 1000 ? `${(d / 1000).toFixed(1)} किमी` : `${Math.round(d / 10) * 10} मीटर`);

/** Low-beam headlight detection distance for an unlit, dark-clothed pedestrian (m). Assumption from night-visibility studies. */
export const LOW_BEAM_DETECTION_M = 60;

export function computeAdvisory(ctx: DrivingContext): Advisory {
  const surface = surfaceFor(ctx.rainMmH);
  const out: Constraint[] = [];

  out.push({
    id: 'legal', kind: 'legal', limitKmh: ctx.legalLimitKmh, distM: 0, source: 'law',
    en: `Speed limit ${ctx.legalLimitKmh}`, hi: `गति सीमा ${ctx.legalLimitKmh}`,
  });

  // 1. Visibility: you must be able to stop within what you can see.
  if (ctx.visibilityM < 1000) {
    const v = kmh(speedToStopWithin(ctx.visibilityM, surface, ctx.grade));
    const fog = ctx.rainMmH > 2 ? 'Heavy rain' : 'Fog';
    const fogHi = ctx.rainMmH > 2 ? 'तेज़ बारिश' : 'कोहरा';
    out.push({
      id: 'visibility', kind: 'visibility', limitKmh: v, distM: 0, source: ctx.visibilitySource,
      en: `${fog}: visibility ${Math.round(ctx.visibilityM)} m`, hi: `${fogHi}: दृश्यता ${Math.round(ctx.visibilityM)} मीटर`,
    });
  }

  const inVillage = ctx.hazards.some((h) => h.kind === 'villageZone' && h.distM < 300);
  // 2. Unlit roads at night where people walk: do not out-drive your headlights.
  if (ctx.night && !ctx.streetLit && inVillage) {
    const v = kmh(speedToStopWithin(LOW_BEAM_DETECTION_M, surface, ctx.grade));
    out.push({
      id: 'headlights', kind: 'headlights', limitKmh: v, distM: 0, source: 'map',
      en: 'Unlit village road at night', hi: 'रात में बिना रोशनी वाला गाँव का रास्ता',
    });
  }

  for (const h of ctx.hazards) {
    const d = Math.max(0, h.distM);
    let target: number; // km/h at the hazard
    let en: string, hi: string;
    switch (h.kind) {
      case 'curve': {
        target = curveSpeedKmh(h.radiusM ?? 1000, surface, ctx.superelevation);
        if (target > ctx.legalLimitKmh) continue;
        en = `Sharp curve ${d < 20 ? 'now' : 'in ' + fmtDist(d)} (R ${Math.round(h.radiusM ?? 0)} m)`;
        hi = `${d < 20 ? 'अभी' : fmtDistHi(d) + ' पर'} तीखा मोड़`;
        break;
      }
      case 'pothole':
        target = 20; en = `Pothole in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर गड्ढा`; break;
      case 'speedBreaker':
        target = 20; en = `Speed breaker in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर स्पीड ब्रेकर`; break;
      case 'pedestrian':
        target = 15; en = `Person on road in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर सड़क पर व्यक्ति`; break;
      case 'animal':
        target = 15; en = `Animal on road in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर सड़क पर जानवर`; break;
      case 'stoppedTraffic':
        target = 0; en = `Stopped traffic in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर ट्रैफ़िक रुका है`; break;
      case 'villageZone':
        target = ctx.night ? 40 : 50; en = `Village / crossing zone in ${fmtDist(d)}`; hi = `${fmtDistHi(d)} पर गाँव / क्रॉसिंग`; break;
    }
    // Braking margin before a hazard you must stop for
    const margin = h.kind === 'stoppedTraffic' ? 30 : h.kind === 'pedestrian' || h.kind === 'animal' ? 10 : 0;
    const limit = kmh(speedToSlowWithin(Math.max(0, d - margin), ms(target), surface === 'dry' ? 2.5 : 2.0));
    out.push({ id: h.id ?? `${h.kind}-${Math.round(d)}`, kind: h.kind, limitKmh: limit, distM: d, source: h.source, en, hi });
  }

  out.sort((a, b) => a.limitKmh - b.limitKmh);
  const binding = out[0];
  const safeKmh = Math.min(ctx.legalLimitKmh, roundDown5(binding.limitKmh));

  // Severity: how far above the safe speed, and whether an emergency stop is still possible for "must-stop" hazards.
  const stopDist = stoppingDistance(ms(ctx.speedKmh), surface, ctx.grade, 1.5);
  const mustStop = ctx.hazards.filter((h) => h.kind === 'stoppedTraffic' || h.kind === 'pedestrian' || h.kind === 'animal');
  const emergency = mustStop.some((h) => stopDist > h.distM - 5);
  const over = ctx.speedKmh - safeKmh;
  const level: Level = emergency ? 'critical'
    : over > 30 ? 'critical'
    : over > 15 ? 'warning'
    : over > 5 ? 'caution'
    : binding.kind === 'legal' ? 'clear' : 'advisory';

  const action = level === 'critical' && emergency ? 'BRAKE NOW' : `Slow to ${safeKmh}`;
  const actionHi = level === 'critical' && emergency ? 'तुरंत ब्रेक लगाएँ' : `गति ${safeKmh} करें`;
  return {
    safeKmh, binding, constraints: out, level, surface, stoppingDistM: stopDist,
    en: binding.kind === 'legal' ? `Clear road. Limit ${safeKmh}` : `${binding.en}. ${action}`,
    hi: binding.kind === 'legal' ? `रास्ता साफ़। सीमा ${safeKmh}` : `${binding.hi}। ${actionHi}`,
  };
}

/**
 * Fuses visibility estimates conservatively: confidence-weighted geometric mean, but never above
 * any single high-confidence (≥0.7) reading. Coarse sources (forecast) get low weight on purpose —
 * the 16 Dec 2025 Mathura replay shows the forecast missed the fog entirely.
 */
export function fuseVisibility(readings: { m: number; confidence: number; source: SensorSource }[]): { m: number; source: SensorSource } {
  const valid = readings.filter((r) => r.m > 0 && r.confidence > 0);
  if (!valid.length) return { m: 10000, source: 'weather' };
  const wsum = valid.reduce((a, r) => a + r.confidence, 0);
  let m = Math.exp(valid.reduce((a, r) => a + r.confidence * Math.log(r.m), 0) / wsum);
  let source = valid.slice().sort((a, b) => b.confidence - a.confidence)[0].source;
  for (const r of valid) if (r.confidence >= 0.7 && r.m < m) { m = r.m; source = r.source; }
  return { m, source };
}
