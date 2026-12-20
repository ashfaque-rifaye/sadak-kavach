import type { Scenario } from './world';

/** Approximate chainage of the 16 Dec 2025 pile-up site on our Yamuna route (milestone ~127, Baldeo area; approximate). */
export const MATHURA_CRASH_S = 38630;

export const SCENARIOS: Scenario[] = [
  {
    id: 'yamuna-fog',
    title: 'Yamuna Expressway · dense fog, 4 am',
    subtitle: 'Real road geometry (OSM). Fog bank and stalled bus at the 16 Dec 2025 Mathura pile-up site (approximate location). The archived weather forecast for that night said 8.8–9.7 km visibility all night.',
    routeId: 'yamuna', startS: MATHURA_CRASH_S - 4200, legalLimitKmh: 75, superelevation: 0.05,
    fog: [{ s0: MATHURA_CRASH_S - 2500, s1: MATHURA_CRASH_S + 3000, visM: 40 }],
    rainMmH: 0, night: true, streetLit: true, forecastVisM: 9740,
    roadsideNodes: [{ s: MATHURA_CRASH_S - 1500, rangeM: 1200 }],
    villageZones: [],
    hazards: [
      { id: 'bus', kind: 'stalled', s: MATHURA_CRASH_S, label: 'Stalled bus (first impact)' },
      { id: 'car2', kind: 'stalled', s: MATHURA_CRASH_S - 9, label: 'Car stopped behind' },
    ],
    humanDesiredKmh: 72,
  },
  {
    id: 'kalhatty-rain',
    title: 'Kalhatty ghat · monsoon rain, hairpins',
    subtitle: 'Real geometry of the Kalhatty ghat road (MDR700, Nilgiris), known for its 36 hairpin bends. Curve radii computed from OSM; wet-road friction; a stray buffalo and a pothole.',
    routeId: 'kalhatty', startS: 900, legalLimitKmh: 40, superelevation: 0.02,
    fog: [{ s0: 3000, s1: 3600, visM: 70 }],
    rainMmH: 12, night: false, streetLit: false, forecastVisM: 3000,
    roadsideNodes: [],
    villageZones: [{ s0: 4200, s1: 4700 }],
    hazards: [
      { id: 'pothole1', kind: 'pothole', s: 1650 },
      { id: 'buffalo', kind: 'animal', s: 2350, label: 'Buffalo on road' },
      { id: 'pothole2', kind: 'pothole', s: 3900, crowdKnown: true },
    ],
    humanDesiredKmh: 45,
    gradeDownhill: -0.06,
  },
  {
    id: 'village-night',
    title: 'State highway · village crossing at night',
    subtitle: 'Synthetic two-lane road (illustrative). Unlit villages, people crossing to a bus stop, cattle, an unmarked speed breaker. A roadside node watches the crossing.',
    routeId: 'village', startS: 500, legalLimitKmh: 80, superelevation: 0.04,
    fog: [], rainMmH: 0, night: true, streetLit: false, forecastVisM: 10000,
    roadsideNodes: [{ s: 3100, rangeM: 500 }],
    villageZones: [{ s0: 2700, s1: 3500 }, { s0: 7600, s1: 8300 }],
    hazards: [
      { id: 'ped1', kind: 'pedestrian', s: 3100, label: 'People crossing to bus stop' },
      { id: 'breaker', kind: 'speedBreaker', s: 7800, label: 'Unmarked speed breaker' },
      { id: 'cow', kind: 'animal', s: 9300, label: 'Cow on road' },
    ],
    humanDesiredKmh: 75,
  },
  {
    id: 'city-rain',
    title: 'City arterial · heavy rain, potholes',
    subtitle: 'Synthetic arterial (illustrative). Heavy rain cuts visibility and friction; potholes hidden under water are learnt by the crowd map after the first IMU hit.',
    routeId: 'city', startS: 200, legalLimitKmh: 50, superelevation: 0.02,
    fog: [], rainMmH: 25, night: false, streetLit: true, forecastVisM: 1500,
    roadsideNodes: [],
    villageZones: [{ s0: 2400, s1: 2800 }],
    hazards: [
      { id: 'ph1', kind: 'pothole', s: 900 },
      { id: 'ph2', kind: 'pothole', s: 1900, crowdKnown: true },
      { id: 'ped', kind: 'pedestrian', s: 2600, label: 'Pedestrian crossing mid-block' },
      { id: 'sb', kind: 'speedBreaker', s: 3600 },
    ],
    humanDesiredKmh: 50,
  },
];
