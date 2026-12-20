import { lazy, Suspense, useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { relay } from './lib/relay';
import { LangVoice } from './components/LangVoice';
import { STEPS, StepStrip } from './components/Guide';
import { BrandMark } from './components/Sign';
import { GuideBuddy } from './components/characters/Characters';
import { AiPill } from './components/Ai';
import { RoadJourney } from './components/RoadJourney';

const Home = lazy(() => import('./views/Home'));
const Drive = lazy(() => import('./views/Drive'));
const Lab = lazy(() => import('./views/Lab'));
const Ops = lazy(() => import('./views/Ops'));
const Device = lazy(() => import('./views/Device'));
const Replay = lazy(() => import('./views/Replay'));
const Hardware = lazy(() => import('./views/Hardware'));
const ClusterScreen = lazy(() => import('./views/ClusterScreen'));

const parse = () => {
  const full = location.hash.replace(/^#\/?/, '');
  return { route: full.split('?')[0], full };
};

function useHash() {
  const [h, setH] = useState(parse);
  useEffect(() => {
    const f = () => setH(parse());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return h;
}

export default function App() {
  const { route, full } = useHash();
  const [online, setOnline] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { const i = setInterval(() => setOnline(relay.status === 'online'), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { setMenu(false); document.querySelector('main')?.scrollTo(0, 0); }, [route]);

  if (route === 'cluster') return <Suspense fallback={null}><ClusterScreen /></Suspense>;

  const View = { '': Home, drive: Drive, lab: Lab, ops: Ops, device: Device, replay: Replay, hardware: Hardware }[route] ?? Home;
  // Remount the simulator when its deep-link query changes (e.g. #/drive?sc=kalhatty-rain → ?sc=village-night).
  const viewKey = route === 'drive' ? full : route;
  const links: [string, string, string, string][] = [['', '#/', 'Start here', 'Start here'], ...STEPS.map((s, i) => [s.route, s.href, `${i + 1}. ${s.nav}`, `${i + 1} ${s.short}`] as [string, string, string, string])];
  return (
    <div className={`shell route-${route || 'home'}`}>
      <header className="topbar">
        <a href="#/" className="brand">
          <BrandMark size={28} /> <span>Sadak Kavach</span>
        </a>
        <nav className="nav" aria-label="Screens">
          {links.map(([r, href, label, short]) => <a key={r} href={href} title={label} className={route === r ? 'active' : ''} aria-current={route === r ? 'page' : undefined}>{short}</a>)}
        </nav>
        <div className="topbar-right">
          <LangVoice />
          {/* AI status. The star may twinkle only on Home, Ops, Lab and Hardware: never on driver-facing screens. */}
          <AiPill twinkle={['', 'ops', 'lab', 'hardware'].includes(route)} />
          <span className="status-pill" title="Realtime link between simulator, phone pods, driver display and control room"><span className={`dot ${online ? 'on' : ''}`} /> <span className="status-text">relay {online ? 'online' : 'offline'}</span></span>
          <button className="btn icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu">{menu ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </header>
      {menu && (
        <div className="menu-sheet" onClick={() => setMenu(false)}>
          <nav className="menu-panel" aria-label="Screens" onClick={(e) => e.stopPropagation()}>
            {links.map(([r, href, label]) => <a key={r} href={href} className={route === r ? 'active' : ''}>{label}</a>)}
            <a href="#/cluster">Driver display (full screen)</a>
            <div className="menu-status"><span className={`dot ${online ? 'on' : ''}`} /> Realtime relay {online ? 'online' : 'offline'}</div>
          </nav>
        </div>
      )}
      <main>
        <StepStrip route={route} />
        {/* the road-journey guide (compact). Never on driver screens: not on #/drive, #/device or #/cluster. */}
        {['replay', 'lab', 'ops', 'hardware'].includes(route) && <RoadJourney route={route} />}
        {/* the tour guide character: never on a driver display (#/device, #/cluster) */}
        {route !== 'device' && <GuideBuddy route={route} />}
        <Suspense fallback={<div className="page muted">Loading…</div>}><View key={viewKey} /></Suspense>
      </main>
    </div>
  );
}
