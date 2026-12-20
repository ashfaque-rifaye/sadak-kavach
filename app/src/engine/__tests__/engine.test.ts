import { describe, expect, it } from 'vitest';
import { curveSpeedKmh, kmh, ms, pedestrianFatalityRisk, speedToSlowWithin, speedToStopWithin, stoppingDistance } from '../physics';
import { computeAdvisory, fuseVisibility, type DrivingContext } from '../safeSpeed';

const base: DrivingContext = { speedKmh: 70, legalLimitKmh: 75, visibilityM: 10000, visibilitySource: 'camera', night: false, streetLit: true, rainMmH: 0, grade: 0, superelevation: 0.04, hazards: [] };

describe('physics', () => {
  it('stopping distance and its inverse agree', () => {
    for (const d of [20, 50, 100, 300]) expect(stoppingDistance(speedToStopWithin(d))).toBeCloseTo(d, 3);
  });
  it('dense fog (40 m) gives ~37 km/h on a dry road with 2.5 s reaction', () => {
    expect(kmh(speedToStopWithin(40))).toBeGreaterThan(33);
    expect(kmh(speedToStopWithin(40))).toBeLessThan(41);
  });
  it('wet road lowers the stop-within-sight speed', () => {
    expect(speedToStopWithin(50, 'wet')).toBeLessThan(speedToStopWithin(50, 'dry'));
  });
  it('curve speed follows √(127R(e+f))', () => {
    expect(curveSpeedKmh(30, 'dry', 0.04)).toBeCloseTo(Math.sqrt(127 * 30 * 0.19), 6);
  });
  it('slow-within never returns below the target', () => {
    expect(speedToSlowWithin(0, ms(20))).toBeCloseTo(ms(20));
    expect(speedToSlowWithin(200, ms(20))).toBeGreaterThan(ms(20));
  });
  it('pedestrian fatality risk rises steeply with speed (Rosén & Sander)', () => {
    expect(pedestrianFatalityRisk(30)).toBeLessThan(0.03);
    expect(pedestrianFatalityRisk(70)).toBeGreaterThan(0.3);
  });
});

describe('advisory', () => {
  it('clear road → legal limit, level clear', () => {
    const a = computeAdvisory(base);
    expect(a.safeKmh).toBe(75); expect(a.level).toBe('clear');
  });
  it('fog binds and explains itself', () => {
    const a = computeAdvisory({ ...base, visibilityM: 40 });
    expect(a.binding.kind).toBe('visibility'); expect(a.safeKmh).toBeLessThanOrEqual(40); expect(a.level).toBe('critical');
    expect(a.hi).toContain('कोहरा');
  });
  it('stopped traffic inside stopping distance is an emergency', () => {
    const a = computeAdvisory({ ...base, hazards: [{ kind: 'stoppedTraffic', distM: 40, source: 'v2x', confidence: 0.9 }] });
    expect(a.level).toBe('critical'); expect(a.en).toContain('BRAKE NOW');
  });
  it('a hairpin ahead lowers the speed before you reach it', () => {
    const far = computeAdvisory({ ...base, legalLimitKmh: 60, hazards: [{ kind: 'curve', distM: 400, radiusM: 20, source: 'map', confidence: 0.9 }] });
    const near = computeAdvisory({ ...base, legalLimitKmh: 60, hazards: [{ kind: 'curve', distM: 50, radiusM: 20, source: 'map', confidence: 0.9 }] });
    expect(near.safeKmh).toBeLessThan(far.safeKmh);
  });
  it('unlit village at night caps speed by headlight range', () => {
    const a = computeAdvisory({ ...base, night: true, streetLit: false, hazards: [{ kind: 'villageZone', distM: 0, source: 'map', confidence: 0.9 }] });
    expect(a.safeKmh).toBeLessThanOrEqual(50);
  });
});

describe('visibility fusion', () => {
  it('a confident roadside reading overrides a wrong forecast', () => {
    const f = fuseVisibility([{ m: 9740, confidence: 0.2, source: 'weather' }, { m: 40, confidence: 0.9, source: 'roadside' }]);
    expect(f.m).toBeLessThanOrEqual(40); expect(f.source).toBe('roadside');
  });
});
