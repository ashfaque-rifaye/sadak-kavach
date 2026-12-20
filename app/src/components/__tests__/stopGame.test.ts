// Tests for the home-page mini-game maths ("Can you stop in time?"). Simulated, not real data.
import { describe, expect, it } from 'vitest';
import { GAME, autoRound, gameSafeKmh, impactSpeed, newRound, stepRound, stopDistance } from '../characters/gameLogic';

describe('stop-in-time game', () => {
  it('stopping distance at 80 km/h with 1.5 s reaction and 6 m/s² is about 74.5 m, more than 40 m of fog', () => {
    const d = stopDistance(80 / 3.6);
    expect(d).toBeCloseTo(74.5, 0);
    expect(d).toBeGreaterThan(GAME.visM);
  });

  it('impact speed is zero when the gap is long enough, and v² − 2ad otherwise', () => {
    expect(impactSpeed(10, 100)).toBe(0);
    expect(impactSpeed(20, 10)).toBeCloseTo(Math.sqrt(400 - 120), 6);
  });

  it('round 1 without help: the auto-driver hits the bus at a high speed', () => {
    const s = autoRound(false);
    expect(s.outcome?.kind).toBe('hit');
    if (s.outcome?.kind === 'hit') expect(s.outcome.kmh).toBeGreaterThan(60);
  });

  it('round 2 with Sadak Kavach: the same auto-driver stops short of the bus', () => {
    const s = autoRound(true);
    expect(s.outcome?.kind).toBe('stopped');
    if (s.outcome?.kind === 'stopped') expect(s.outcome.shortM).toBeGreaterThan(5);
  });

  it('the engine safe speed in 40 m fog is well below the 80 limit and falls as the bus gets closer', () => {
    const far = gameSafeKmh(180, 80);
    const near = gameSafeKmh(45, 30);
    expect(far).toBeLessThanOrEqual(40);
    expect(near).toBeLessThan(far);
  });

  it('holding the brake from the start always stops the car', () => {
    let s = newRound(false);
    for (let i = 0; i < 2000 && !s.outcome; i++) s = stepRound(s, 1 / 60, 2);
    expect(s.outcome?.kind).toBe('stopped');
  });
});
