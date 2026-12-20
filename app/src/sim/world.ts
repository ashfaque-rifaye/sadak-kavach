// Driving world: real route geometry (OSM) or a synthetic road, weather, hazards, sensors and the ego vehicle.
import { computeAdvisory, fuseVisibility, type Advisory, type Hazard, type SensorSource } from '../engine/safeSpeed';
import { kmh, ms, rainVisibility } from '../engine/physics';

export interface RoutePoint { x: number; y: number; s: number; r: number; lat: number; lon: number }
export interface Route { id: string; name: string; source: string; points: RoutePoint[]; length: number; step: number; curves: Curve[] }
export interface Curve { s0: number; s1: number; sMin: number; rMin: number }

export type WorldHazardKind = 'pothole' | 'speedBreaker' | 'pedestrian' | 'animal' | 'stalled';
export interface WorldHazard {
  id: string; kind: WorldHazardKind; s: number;
  crowdKnown?: boolean; // already in the crowd map (from earlier IMU hits)
  lit?: boolean; // e.g., hazard lights on
  cleared?: boolean; // person / animal has left the road
  waitedS?: number;
  label?: string;
}

export interface FogBank { s0: number; s1: number; visM: number }

export interface Scenario {
  id: string; title: string; subtitle: string; routeId: 'yamuna' | 'kalhatty' | 'village' | 'city';
  startS: number; legalLimitKmh: number; superelevation: number;
  fog: FogBank[]; rainMmH: number; night: boolean; streetLit: boolean;
  forecastVisM: number; // what the weather model says (Mathura: forecast missed the fog)
  roadsideNodes: { s: number; rangeM: number }[];
  villageZones: { s0: number; s1: number }[];
  hazards: WorldHazard[];
  humanDesiredKmh: number;
  gradeDownhill?: number;
}

export interface SensorConfig { camera: boolean; radar: boolean; imu: boolean; map: boolean; v2x: boolean; roadside: boolean; weather: boolean }
export const DEFAULT_SENSORS: SensorConfig = { camera: true, radar: false, imu: true, map: true, v2x: true, roadside: true, weather: true };

export type AssistMode = 'off' | 'advise' | 'limiter';

export interface Detection { hazardId: string; kind: WorldHazardKind | 'curve' | 'villageZone'; distM: number; source: SensorSource; confidence: number; radiusM?: number }

export interface EgoState {
  s: number; v: number; // m/s
  assist: AssistMode;
  driver: 'human' | 'manual';
  manualTargetKmh: number;
  sawAt: Record<string, number>; // human driver notices a hazard (sim time)
  crashed: string | null;
  imuEvents: { s: number; t: number; kind: string; peakG: number }[];
  adviceLog: [number, number][];
}

export interface Tick {
  t: number; ego: EgoState; advisory: Advisory; detections: Detection[];
  visTrue: number; visFused: { m: number; source: SensorSource }; visReadings: { m: number; confidence: number; source: SensorSource }[];
  cameraRange: number; radarRange: number; curvatureNow: number;
}

// ---------- routes ----------
export async function loadRoute(id: Scenario['routeId']): Promise<Route> {
  if (id === 'village' || id === 'city') return syntheticRoute(id);
  const j = await (await fetch(`${import.meta.env.BASE_URL}data/route-${id}.json`)).json();
  return finishRoute(id, j.name, j.source, j.points);
}

export function finishRoute(id: string, name: string, source: string, points: RoutePoint[]): Route {
  const step = points.length > 1 ? points[1].s - points[0].s : 10;
  const curves: Curve[] = [];
  let cur: Curve | null = null;
  for (const p of points) {
    if (p.r < 350) {
      if (!cur) cur = { s0: p.s, s1: p.s, sMin: p.s, rMin: p.r };
      cur.s1 = p.s;
      if (p.r < cur.rMin) { cur.rMin = p.r; cur.sMin = p.s; }
    } else if (cur) { if (cur.s1 - cur.s0 >= step * 2) curves.push(cur); cur = null; }
  }
  return { id, name, source, points, length: points[points.length - 1].s, step, curves };
}

/** Deterministic synthetic two-lane road with gentle curves (illustrative, labelled as synthetic in the UI). */
export function syntheticRoute(id: 'village' | 'city'): Route {
  const pts: RoutePoint[] = [];
  let x = 0, y = 0, h = Math.PI / 2;
  const step = 5;
  const len = id === 'village' ? 12000 : 6000;
  for (let s = 0; s <= len; s += step) {
    const k = id === 'village'
      ? (Math.sin(s / 900) * 0.0018 + (s > 4200 && s < 4500 ? 0.006 : 0) + (s > 8000 && s < 8250 ? -0.008 : 0))
      : (Math.sin(s / 400) * 0.002 + (Math.floor(s / 700) % 3 === 0 && s % 700 < 60 ? 0.025 : 0));
    h += k * step;
    x += Math.cos(h) * step; y += Math.sin(h) * step;
    pts.push({ x, y, s, r: Math.min(1e5, Math.abs(1 / (k || 1e-6))), lat: 0, lon: 0 });
  }
  return finishRoute(id, id === 'village' ? 'Synthetic two-lane state highway through villages (illustrative)' : 'Synthetic city arterial (illustrative)', 'synthetic', pts);
}

export function pointAt(route: Route, s: number) {
  const ss = Math.max(0, Math.min(route.length - 0.01, s));
  const i = Math.min(route.points.length - 2, Math.floor(ss / route.step));
  const a = route.points[i], b = route.points[i + 1];
  const t = (ss - a.s) / (b.s - a.s || 1);
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
    heading: Math.atan2(b.y - a.y, b.x - a.x), r: Math.min(a.r, b.r),
    lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t,
  };
}

/** Nearest route chainage to a lat/lon (used to place the Mathura pile-up site). */
export function chainageOf(route: Route, lat: number, lon: number): number {
  let best = 0, bd = Infinity;
  for (const p of route.points) {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < bd) { bd = d; best = p.s; }
  }
  return best;
}

// ---------- weather ----------
export function trueVisibility(sc: Scenario, s: number): number {
  let v = rainVisibility(sc.rainMmH);
  for (const f of sc.fog) {
    const edge = 400; // fog banks thicken over 400 m
    if (s >= f.s0 - edge && s <= f.s1 + edge) {
      const inside = s < f.s0 ? (s - (f.s0 - edge)) / edge : s > f.s1 ? ((f.s1 + edge) - s) / edge : 1;
      const vis = Math.exp(Math.log(8000) * (1 - inside) + Math.log(f.visM) * inside);
      v = Math.min(v, vis);
    }
  }
  return v;
}

// ---------- sensors ----------
let noiseSeed = 7;
const noise = () => { noiseSeed = (noiseSeed * 16807) % 2147483647; return noiseSeed / 2147483647 - 0.5; };

export function sense(sc: Scenario, route: Route, ego: EgoState, cfg: SensorConfig) {
  const visTrue = trueVisibility(sc, ego.s);
  const nightRange = sc.night ? (sc.streetLit ? 110 : 60) : 160;
  const rainFactor = sc.rainMmH > 10 ? 0.7 : sc.rainMmH > 2 ? 0.85 : 1;
  const cameraRange = cfg.camera ? Math.min(visTrue, nightRange) * rainFactor : 0;
  const radarRange = cfg.radar ? 160 : 0; // 77 GHz radar is largely unaffected by fog
  const det: Detection[] = [];

  // Visibility readings
  const readings: { m: number; confidence: number; source: SensorSource }[] = [];
  if (cfg.camera) readings.push({ m: Math.max(15, visTrue * (1 + noise() * 0.3)), confidence: sc.night ? 0.45 : 0.6, source: 'camera' });
  if (cfg.roadside) for (const n of sc.roadsideNodes) {
    if (Math.abs(n.s - ego.s) < n.rangeM) readings.push({ m: Math.max(10, trueVisibility(sc, n.s) * (1 + noise() * 0.1)), confidence: 0.9, source: 'roadside' });
  }
  if (cfg.weather) readings.push({ m: sc.forecastVisM, confidence: 0.2, source: 'weather' });
  if (cfg.v2x) {
    // Vehicles ~1 km ahead report what their camera sees (crowd visibility)
    const ahead = trueVisibility(sc, ego.s + 800);
    if (ahead < 1000) readings.push({ m: ahead * (1 + noise() * 0.3), confidence: 0.5, source: 'v2x' });
  }
  const visFused = fuseVisibility(readings);

  for (const h of sc.hazards) {
    if (h.cleared) continue;
    const d = h.s - ego.s;
    if (d < -5 || d > 3500) continue;
    // camera
    const camR = h.kind === 'pothole' || h.kind === 'speedBreaker' ? Math.min(cameraRange, sc.night ? 25 : 45) : (h.lit ? Math.min(cameraRange * 1.5, nightRange * 1.5) : cameraRange);
    if (cfg.camera && d <= camR) det.push({ hazardId: h.id, kind: h.kind, distM: d, source: 'camera', confidence: 0.8 });
    // radar: vehicles and (weakly) large animals
    if (cfg.radar && (h.kind === 'stalled' || h.kind === 'animal') && d <= radarRange) det.push({ hazardId: h.id, kind: h.kind, distM: d, source: 'radar', confidence: h.kind === 'stalled' ? 0.6 : 0.4 });
    // crowd map of potholes / breakers learnt from earlier IMU hits
    if (cfg.map && h.crowdKnown && (h.kind === 'pothole' || h.kind === 'speedBreaker') && d <= 400) det.push({ hazardId: h.id, kind: h.kind, distM: d, source: 'crowd', confidence: 0.7 });
    // connected queue warning (stalled vehicles broadcast / roadside unit sees them)
    if (cfg.v2x && h.kind === 'stalled' && d <= 3000) det.push({ hazardId: h.id, kind: h.kind, distM: d, source: 'v2x', confidence: 0.85 });
    // roadside node camera at crossings
    if (cfg.roadside && (h.kind === 'pedestrian' || h.kind === 'animal')) {
      for (const n of sc.roadsideNodes) if (Math.abs(n.s - h.s) < 60 && d <= 600) det.push({ hazardId: h.id, kind: h.kind, distM: d, source: 'roadside', confidence: 0.8 });
    }
  }
  // map: curves and village zones ahead
  if (cfg.map) {
    for (const c of route.curves) {
      const d = c.sMin - ego.s;
      if (d > -20 && d < 700) det.push({ hazardId: `curve-${c.sMin}`, kind: 'curve', distM: Math.max(0, d), source: 'map', confidence: 0.9, radiusM: c.rMin });
    }
    for (const z of sc.villageZones) {
      const d = z.s0 - ego.s;
      if (ego.s <= z.s1 && d < 600) det.push({ hazardId: `village-${z.s0}`, kind: 'villageZone', distM: Math.max(0, d), source: 'map', confidence: 0.9 });
    }
  }
  return { det, visTrue, visFused, readings, cameraRange, radarRange };
}

function toEngineHazards(det: Detection[]): Hazard[] {
  const best = new Map<string, Detection>();
  for (const d of det) {
    const b = best.get(d.hazardId);
    if (!b || d.confidence > b.confidence) best.set(d.hazardId, d);
  }
  // A queue is one hazard: keep only the nearest stopped vehicle (the tail)
  const stalled = [...best.values()].filter((d) => d.kind === 'stalled').sort((a, b) => a.distM - b.distM);
  for (const d of stalled.slice(1)) best.delete(d.hazardId);
  return [...best.values()].map((d) => ({
    kind: d.kind === 'stalled' ? 'stoppedTraffic' : d.kind,
    distM: d.distM, source: d.source, confidence: d.confidence, radiusM: d.radiusM, id: d.hazardId,
  }));
}

// ---------- step ----------
export function step(sc: Scenario, route: Route, ego: EgoState, cfg: SensorConfig, t: number, dt: number): Tick {
  const { det, visTrue, visFused, readings, cameraRange, radarRange } = sense(sc, route, ego, cfg);
  const here = pointAt(route, ego.s);
  const inVillage = sc.villageZones.some((z) => ego.s >= z.s0 - 300 && ego.s <= z.s1);
  const advisory = computeAdvisory({
    speedKmh: kmh(ego.v), legalLimitKmh: sc.legalLimitKmh,
    visibilityM: visFused.m, visibilitySource: visFused.source,
    night: sc.night, streetLit: sc.streetLit || !inVillage, rainMmH: sc.rainMmH,
    grade: sc.gradeDownhill ?? 0, superelevation: sc.superelevation,
    hazards: toEngineHazards(det),
  });

  // Driver model
  let target: number;
  if (ego.driver === 'manual') target = ms(ego.manualTargetKmh);
  else {
    // Human: drives at a habitual speed, slows for curves they can see and for hazards they have noticed (after reaction time).
    target = ms(Math.min(sc.humanDesiredKmh, sc.legalLimitKmh + 5));
    const visibleR = Math.min(visTrue, sc.night ? (sc.streetLit ? 110 : 60) : 200);
    for (const h of sc.hazards) {
      if (h.cleared) continue;
      const d = h.s - ego.s;
      if (d < 0 || d > visibleR * (h.lit ? 1.5 : 1)) continue;
      if (ego.sawAt[h.id] === undefined) ego.sawAt[h.id] = t;
      if (t - ego.sawAt[h.id] < 1.6) continue; // perception–reaction
      const want = h.kind === 'stalled' || h.kind === 'pedestrian' || h.kind === 'animal' ? 0 : 25;
      const decel = 6.5;
      const allowed = Math.sqrt(Math.max(0, ms(want) ** 2 + 2 * decel * Math.max(0, d - 8)));
      target = Math.min(target, allowed);
    }
    for (const c of route.curves) {
      const d = c.sMin - ego.s;
      if (d < -10 || d > visibleR) continue;
      const vc = Math.sqrt(127 * c.rMin * (sc.superelevation + 0.17)) / 3.6; // humans take curves a bit faster than design
      target = Math.min(target, Math.sqrt(vc * vc + 2 * 3 * Math.max(0, d)));
    }
  }
  // Advice history so a driver following the voice reacts with a human delay (1.2 s), not instantly.
  ego.adviceLog.push([t, advisory.safeKmh]);
  while (ego.adviceLog.length > 2 && ego.adviceLog[1][0] <= t - 1.2) ego.adviceLog.shift();
  const heardKmh = ego.adviceLog[0][1];
  let limiterBinding = false;
  if (ego.assist === 'limiter' && ms(advisory.safeKmh) < target) { target = ms(advisory.safeKmh); limiterBinding = true; }
  if (ego.assist === 'advise' && ego.driver === 'human') target = Math.min(target, ms(heardKmh + 3));
  // EV limiter acts instantly but only with regen-level deceleration; emergency braking stays with the driver.
  const maxAcc = 1.5, maxDec = limiterBinding ? 3.0 : 6.5;
  const dv = Math.max(-maxDec * dt, Math.min(maxAcc * dt, target - ego.v));
  ego.v = Math.max(0, ego.v + dv);
  const prevS = ego.s;
  ego.s += ego.v * dt;

  // People and animals leave the road after the vehicle has waited near them for a few seconds
  for (const h of sc.hazards) {
    if ((h.kind === 'pedestrian' || h.kind === 'animal') && !h.cleared && h.s - ego.s < 70 && h.s > ego.s && ego.v < 1) {
      h.waitedS = (h.waitedS ?? 0) + dt;
      if (h.waitedS > (h.kind === 'animal' ? 6 : 4)) h.cleared = true;
    }
  }
  // IMU: passing a pothole / breaker produces a vertical spike → crowd report (pothole known for everyone next time)
  for (const h of sc.hazards) {
    if ((h.kind === 'pothole' || h.kind === 'speedBreaker') && prevS < h.s && ego.s >= h.s && cfg.imu) {
      const peakG = Math.min(3, 0.4 + kmh(ego.v) / 40);
      ego.imuEvents.push({ s: h.s, t, kind: h.kind, peakG });
      h.crowdKnown = true;
    }
    if ((h.kind === 'stalled' || h.kind === 'pedestrian' || h.kind === 'animal') && !h.cleared && !ego.crashed && prevS < h.s - 4 && ego.s >= h.s - 4) {
      if (kmh(ego.v) > 8) ego.crashed = `${h.kind} at ${Math.round(kmh(ego.v))} km/h`;
      ego.v = 0; ego.s = h.s - 4.01;
    }
  }
  return { t, ego, advisory, detections: det, visTrue, visFused, visReadings: readings, cameraRange, radarRange, curvatureNow: here.r };
}

export function newEgo(sc: Scenario, assist: AssistMode): EgoState {
  return { s: sc.startS, v: ms(Math.min(sc.humanDesiredKmh, sc.legalLimitKmh)), assist, driver: 'human', manualTargetKmh: 60, sawAt: {}, crashed: null, imuEvents: [], adviceLog: [] };
}

/**
 * Gap (m) from the ego's front to the nearest stalled vehicle still ahead of it, using the same 4 m contact
 * offset as the collision check in `step`. Measures to the nearest vehicle, not the first one listed: in the
 * Yamuna scenario a car is stopped 9 m behind the bus, so the car is the obstacle the driver stops short of.
 */
export function nearestStalledGap(sc: Scenario, egoS: number): { gapM: number; label: string } | null {
  const ahead = sc.hazards.filter((h) => h.kind === 'stalled' && h.s - 4 >= egoS - 0.5).sort((a, b) => a.s - b.s)[0];
  return ahead ? { gapM: ahead.s - egoS - 4, label: ahead.label ?? 'stalled vehicle' } : null;
}
