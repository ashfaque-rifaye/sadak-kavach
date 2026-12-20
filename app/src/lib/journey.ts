// Tiny shared store for the road-journey guide: the game and the simulator report real outcomes here,
// and the journey strip reacts (green check or red flash). Nothing leaves the browser.

export interface JourneyEvent {
  source: 'game' | 'drive';
  kind: 'stopped' | 'hit';
  text: string;        // e.g. "Stopped 34 m short", "Hit at 73 km/h"
  withKavach: boolean;
  demo?: boolean;      // the game's self-playing attract mode
  at: number;
}

let last: JourneyEvent | null = null;
const subs = new Set<(e: JourneyEvent) => void>();

export function emitJourney(e: Omit<JourneyEvent, 'at'>) {
  last = { ...e, at: Date.now() };
  subs.forEach((f) => f(last!));
}
export function onJourney(f: (e: JourneyEvent) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}
export const lastJourney = () => last;
