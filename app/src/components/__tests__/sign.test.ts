// Tests for the driver-display helpers added in the 20 Dec UI rebuild.
import { describe, expect, it } from 'vitest';
import { computeAdvisory, type DrivingContext } from '../../engine/safeSpeed';
import { causeLine, pickAlert } from '../Sign';

const base: DrivingContext = { speedKmh: 70, legalLimitKmh: 75, visibilityM: 10000, visibilitySource: 'camera', night: false, streetLit: true, rainMmH: 0, grade: 0, superelevation: 0.04, hazards: [] };

describe('driver display helpers', () => {
  it('a clear road shows no alert card and a "clear road" cause line', () => {
    const a = computeAdvisory(base);
    expect(pickAlert(a)).toBeNull();
    expect(causeLine(a, 'en')).toMatch(/Clear road/);
  });
  it('in fog with stopped traffic ahead, the alert card shows the queue (the fog is already in the cause line)', () => {
    const a = computeAdvisory({ ...base, visibilityM: 40, hazards: [{ kind: 'stoppedTraffic', distM: 300, source: 'v2x', confidence: 0.9 }] });
    expect(a.binding.kind).toBe('visibility');
    expect(causeLine(a, 'en')).toMatch(/visibility 40 m/);
    expect(pickAlert(a)?.kind).toBe('stoppedTraffic');
  });
  it('the cause line follows the language picker', () => {
    const a = computeAdvisory({ ...base, visibilityM: 40 });
    expect(causeLine(a, 'hi')).toMatch(/दृश्यता/);
  });
});
