// The guided "Start here" path: six steps, each with what you are looking at and what to do next.
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface Step { route: string; href: string; title: string; nav: string; short: string; what: string; todo: string }

export const STEPS: Step[] = [
  {
    route: 'replay', href: '#/replay', title: 'See the problem', nav: 'Mathura replay', short: 'Replay',
    what: 'Real archived weather data for the night of the Mathura pile-up, 15–16 Dec 2025 (13 dead).',
    todo: 'Compare the dashed forecast line (8.8–9.7 km all night) with the airport fog observations inside the red crash window.',
  },
  {
    route: 'drive', href: '#/drive?sc=yamuna-fog', title: 'Try it', nav: 'Drive simulator', short: 'Simulator',
    what: 'A simulated car on the real Yamuna Expressway geometry, driving into 40 m fog towards a stalled bus.',
    todo: 'Press "Run without help" and watch the outcome. Then press "Run with Sadak Kavach" and compare.',
  },
  {
    route: 'lab', href: '#/lab', title: 'The evidence', nav: 'Pile-up lab', short: 'Pile-up lab',
    what: 'Two identical lanes of traffic in fog: today (top) and with Sadak Kavach (bottom). Simulated.',
    todo: 'Watch the "vehicles hit" counters, then read the 100-run bar chart below. Try the visibility slider.',
  },
  {
    route: 'ops', href: '#/ops', title: 'The control room', nav: 'Control room', short: 'Control room',
    what: 'What a highway operator would see: safe speed per km, live alerts, and roadside sign text. Simulated sensor network.',
    todo: 'Click an alert, a coloured km on the strip or a fog wall on the 3D map, then press "Draft cell-broadcast alert".',
  },
  {
    route: 'device', href: '#/device', title: 'Use your phone as the sensor', nav: 'Phone sensor pod', short: 'Phone pod',
    what: 'Your phone\'s own camera, motion sensor and GPS feeding the same safe-speed engine. Haze reading is uncalibrated.',
    todo: 'Press "Start sensors" and allow camera and motion. On a laptop, use the manual speed slider and "Test bump".',
  },
  {
    route: 'hardware', href: '#/hardware', title: 'Hardware and what works today', nav: 'Device & tech', short: 'Hardware',
    what: 'The dash pod, the roadside node, the parts list, and an honest table of what works and what does not.',
    todo: 'Read the "What works today vs what does not" table. That is the end of the tour.',
  },
];

export const stepIndex = (route: string) => STEPS.findIndex((s) => s.route === route);

export function StepStrip({ route }: { route: string }) {
  const i = stepIndex(route);
  if (i < 0) return null;
  const s = STEPS[i], prev = STEPS[i - 1], next = STEPS[i + 1];
  return (
    <section className="stepstrip" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
      <div className="stepstrip-num" aria-hidden>{i + 1}</div>
      <div className="stepstrip-text">
        <div><span className="stepstrip-kicker"><span className="of">Step {i + 1} of {STEPS.length}</span>{s.title}.</span> <span className="muted">{s.what}</span></div>
        <div className="stepstrip-todo"><span className="stepstrip-label">What to do</span> {s.todo}</div>
      </div>
      <nav className="stepstrip-nav" aria-label="Guided tour">
        <a className="btn" href={prev ? prev.href : '#/'}><ChevronLeft size={16} aria-hidden /> {prev ? 'Back' : 'Start'}</a>
        {next
          ? <a className="btn primary" href={next.href}>Next: {next.title} <ChevronRight size={16} aria-hidden /></a>
          : <a className="btn primary" href="#/">Back to start <ChevronRight size={16} aria-hidden /></a>}
      </nav>
    </section>
  );
}
