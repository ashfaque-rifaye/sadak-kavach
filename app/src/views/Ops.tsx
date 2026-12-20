import { KmTraffic } from '../components/characters/Characters';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { finishRoute, trueVisibility, type Route } from '../sim/world';
import { SCENARIOS, MATHURA_CRASH_S } from '../sim/scenarios';
import { computeAdvisory } from '../engine/safeSpeed';
import { relay, type RelayMsg } from '../lib/relay';
import { Icon, Label, Roundel } from '../components/Sign';
import { aiAlert, type AlertDraft, type Incident } from '../lib/ai';
import { AiTag, AiStar } from '../components/Ai';
import { FogBand } from '../components/Fx';
import { googleBaseMap, type BaseMap } from '../lib/googleMaps';

const SC = SCENARIOS[0];
const levelColor: Record<string, string> = { clear: '#2DD4BF', advisory: '#2DD4BF', caution: '#F2A900', warning: '#F2A900', critical: '#FF4D4F' };

interface KmCell { km: number; s: number; vis: number; safe: number; level: string; lat: number; lon: number; reason: string }

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The incident facts the AI may use. Numbers come from the engine's km cells only. */
function incidentOf(cells: KmCell[], title: string): Incident {
  const bad = cells.filter((c) => c.safe < 75);
  return {
    title, area: 'Yamuna Expressway, Agra-bound, Mathura section',
    minSafeKmh: Math.min(...bad.map((c) => c.safe), 75),
    minVisibilityM: Math.round(Math.min(...bad.map((c) => c.vis), 5000)),
    stoppedTraffic: cells.some((c) => c.level === 'critical'),
    kms: bad.slice(0, 12).map((c) => ({ km: c.km, safeKmh: c.safe, visibilityM: Math.round(c.vis), reason: c.reason })),
  };
}

function buildCap(cells: KmCell[], headline: string, ai?: AlertDraft | null): string {
  const bad = cells.filter((c) => c.safe < 75);
  const lats = bad.map((c) => c.lat), lons = bad.map((c) => c.lon);
  const pad = 0.02;
  const poly = bad.length
    ? `${Math.min(...lats) - pad},${Math.min(...lons) - pad} ${Math.min(...lats) - pad},${Math.max(...lons) + pad} ${Math.max(...lats) + pad},${Math.max(...lons) + pad} ${Math.max(...lats) + pad},${Math.min(...lons) - pad} ${Math.min(...lats) - pad},${Math.min(...lons) - pad}`
    : '';
  const now = new Date();
  const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, '+00:00');
  const minSafe = Math.min(...bad.map((c) => c.safe), 75);
  return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>SK-YEW-${now.getTime()}</identifier>
  <sender>sadak-kavach-demo@example.invalid</sender>
  <sent>${iso(now)}</sent>
  <status>Exercise</status>
  <msgType>Alert</msgType>
  <scope>Public</scope>
  <info>
    <language>hi-IN</language>
    <category>Transport</category>
    <event>घना कोहरा और रुका हुआ ट्रैफ़िक</event>
    <urgency>Immediate</urgency><severity>${ai?.severity || 'Severe'}</severity><certainty>Observed</certainty>
    <expires>${iso(new Date(now.getTime() + 45 * 60e3))}</expires>
    <headline>यमुना एक्सप्रेसवे: घना कोहरा, आगे ट्रैफ़िक रुका है</headline>
    <description>${ai ? xml(ai.hi) : `दृश्यता 40 मीटर। गति ${minSafe} किमी/घंटा से कम रखें। हैज़र्ड लाइट जलाएँ।`}</description>
    <area><areaDesc>Yamuna Expressway, Agra-bound, Mathura section</areaDesc><polygon>${poly}</polygon></area>
  </info>
  <info>
    <language>en-IN</language>
    <category>Transport</category>
    <event>Dense fog and stopped traffic</event>
    <urgency>Immediate</urgency><severity>${ai?.severity || 'Severe'}</severity><certainty>Observed</certainty>
    <headline>${xml(ai?.headline || headline)}</headline>
    <description>${ai ? xml(ai.en) : `Visibility about 40 m. Keep below ${minSafe} km/h. Switch on hazard lights. Stopped traffic ahead.`}</description>${ai?.instruction ? `
    <instruction>${xml(ai.instruction)}</instruction>` : ''}
    <area><areaDesc>Yamuna Expressway, Agra-bound, Mathura section</areaDesc><polygon>${poly}</polygon></area>
  </info>
</alert>`;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A slab polygon hugging the road between chainages s0 and s1: the line offset `halfW` metres to each side. */
function slab(route: Route, s0: number, s1: number, halfW: number): number[][] {
  const pts = route.points.filter((p, i) => p.s >= s0 && p.s <= s1 && i % 4 === 0);
  if (pts.length < 2) return [];
  const left: number[][] = [], right: number[][] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const k = 111320 * Math.cos((p.lat * Math.PI) / 180);
    const dx = (b.lon - a.lon) * k, dy = (b.lat - a.lat) * 110540, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len; // unit normal in metres
    left.push([p.lon + (nx * halfW) / k, p.lat + (ny * halfW) / 110540]);
    right.push([p.lon - (nx * halfW) / k, p.lat - (ny * halfW) / 110540]);
  });
  const ring = [...left, ...right.reverse()];
  ring.push(ring[0]);
  return ring;
}

export default function Ops() {
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const vehMarker = useRef<maplibregl.Marker | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [feed, setFeed] = useState<{ t: string; level: string; text: string; src: string }[]>([]);
  const [live, setLive] = useState<RelayMsg | null>(null);
  const [selected, setSelected] = useState<KmCell | null>(null);
  const [cap, setCap] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<AlertDraft | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [mapOk, setMapOk] = useState(true);
  const [base, setBase] = useState<BaseMap | null>(null);
  useEffect(() => { googleBaseMap().then(setBase); }, []);
  const [view3d, setView3d] = useState(true);
  const [narrow, setNarrow] = useState(() => innerWidth < 600);
  useEffect(() => { const f = () => setNarrow(innerWidth < 600); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const [winStart, setWinStart] = useState<number | null>(null);

  useEffect(() => {
    fetch('./data/route-yamuna.json').then((r) => r.json()).then((j) => setRoute(finishRoute('yamuna', j.name, j.source, j.points)));
  }, []);

  // Network state per km: fused roadside/vehicle visibility and the queue at the crash site
  const cells: KmCell[] = useMemo(() => {
    if (!route) return [];
    const out: KmCell[] = [];
    for (let s = 0; s < route.length; s += 1000) {
      const vis = trueVisibility(SC, s + 500);
      const distToQueue = MATHURA_CRASH_S - (s + 500);
      const adv = computeAdvisory({
        speedKmh: 72, legalLimitKmh: 75, visibilityM: vis, visibilitySource: 'roadside', night: true, streetLit: true, rainMmH: 0, grade: 0, superelevation: 0.05,
        hazards: distToQueue > 0 && distToQueue < 3000 ? [{ kind: 'stoppedTraffic', distM: distToQueue, source: 'v2x', confidence: 0.85 }] : [],
      });
      const p = route.points[Math.min(route.points.length - 1, Math.round((s + 500) / route.step))];
      const queueHere = MATHURA_CRASH_S >= s && MATHURA_CRASH_S < s + 1000; // the km holding the (simulated) stopped queue
      out.push({ km: s / 1000, s, vis, safe: adv.safeKmh, level: queueHere || adv.safeKmh <= 30 ? 'critical' : adv.level === 'clear' ? 'clear' : adv.safeKmh <= 50 ? 'warning' : adv.safeKmh < 75 ? 'caution' : 'clear', lat: p.lat, lon: p.lon, reason: queueHere ? `Stopped traffic ahead (simulated); ${adv.binding.en}` : adv.binding.en });
    }
    return out;
  }, [route]);

  // Map
  useEffect(() => {
    if (!mapEl.current || !route || map.current || !base) return;
    try {
      const m = new maplibregl.Map({
        container: mapEl.current,
        style: base.style,
        center: [77.82, 27.48], zoom: 9.6, pitch: view3d ? 55 : 0, bearing: view3d ? -20 : 0, maxPitch: 70, attributionControl: false,
      });
      map.current = m;
      m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
      let loaded = false;
      m.on('error', (e) => { if (!loaded) { console.warn('map', (e as unknown as { error?: Error }).error?.message); setMapOk(false); } });
      m.on('load', () => {
        loaded = true; setMapOk(true);
        const features = cells.map((c, i) => ({
          type: 'Feature' as const,
          properties: { color: levelColor[c.level], i },
          geometry: { type: 'LineString' as const, coordinates: route.points.filter((p) => p.s >= c.s && p.s <= c.s + 1000).map((p) => [p.lon, p.lat]) },
        }));
        m.addSource('km', { type: 'geojson', data: { type: 'FeatureCollection', features } });
        // glow: a wide blurred copy of each km segment under the crisp line
        m.addLayer({ id: 'km-glow', type: 'line', source: 'km', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 18, 'line-blur': 12, 'line-opacity': 0.55 } });
        m.addLayer({ id: 'km', type: 'line', source: 'km', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
        // 3D: translucent "fog walls" over every km with a reduced safe speed (taller = slower), and an extruded block for the stopped bus.
        const walls = cells.map((c, i) => ({ c, i })).filter(({ c }) => c.level !== 'clear').map(({ c, i }) => ({
          type: 'Feature' as const,
          properties: { color: c.level === 'critical' ? '#FF4D4F' : '#F2A900', h: 250 + (75 - c.safe) * 14, i },
          geometry: { type: 'Polygon' as const, coordinates: [slab(route, c.s, c.s + 1000, 260)] },
        })).filter((f) => f.geometry.coordinates[0].length > 3);
        const busRing = slab(route, MATHURA_CRASH_S - 90, MATHURA_CRASH_S + 90, 90);
        m.addSource('walls', { type: 'geojson', data: { type: 'FeatureCollection', features: walls } });
        m.addLayer({ id: 'walls', type: 'fill-extrusion', source: 'walls', paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.42 } });
        if (busRing.length > 3) {
          m.addSource('bus', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [busRing] } } });
          m.addLayer({ id: 'bus', type: 'fill-extrusion', source: 'bus', paint: { 'fill-extrusion-color': '#FF4D4F', 'fill-extrusion-height': 900, 'fill-extrusion-opacity': 0.95 } });
        }
        m.on('click', 'walls', (e: maplibregl.MapLayerMouseEvent) => { const i = e.features?.[0]?.properties?.i; if (i !== undefined) { setSelected(cells[i]); setWinStart(null); } });
        m.on('click', 'km', (e: maplibregl.MapLayerMouseEvent) => { const i = e.features?.[0]?.properties?.i; if (i !== undefined) { setSelected(cells[i]); setWinStart(null); } });
        const focus = route.points.filter((p) => Math.abs(p.s - MATHURA_CRASH_S) < 9000);
        if (focus.length) {
          const lons = focus.map((p) => p.lon), lats = focus.map((p) => p.lat);
          m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 40, bottom: innerWidth > 900 ? 170 : 30, left: 40, right: 40 }, duration: 0 });
        }
        const crash = route.points[Math.round(MATHURA_CRASH_S / route.step)];
        const el = document.createElement('div');
        el.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#FF4D4F;border:3px solid #fff;box-shadow:0 0 18px #FF4D4F;box-sizing:border-box;width:24px;height:24px;';
        new maplibregl.Marker({ element: el }).setLngLat([crash.lon, crash.lat]).setPopup(new maplibregl.Popup().setText('Stopped traffic (simulated) · 16 Dec 2025 pile-up site (approx.)')).addTo(m);
        const ve = document.createElement('div');
        ve.style.cssText = 'width:14px;height:14px;border-radius:50%;background:#F4F3EF;border:3px solid #111315;box-sizing:border-box;width:18px;height:18px;';
        vehMarker.current = new maplibregl.Marker({ element: ve }).setLngLat([crash.lon, crash.lat]).addTo(m);
      });
    } catch { setMapOk(false); }
  }, [route, cells, base]);

  // Escape closes the CAP draft
  useEffect(() => {
    if (!cap) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setCap(null); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, [cap]);
  // Pitch toggle (2D / 3D)
  useEffect(() => {
    const m = map.current; if (!m) return;
    m.easeTo({ pitch: view3d ? 55 : 0, bearing: view3d ? -20 : 0, duration: reducedMotion() ? 0 : 900 });
  }, [view3d]);
  // Fly to the selected km
  useEffect(() => {
    const m = map.current; if (!m || !selected) return;
    m.flyTo({ center: [selected.lon, selected.lat], zoom: 12, padding: { top: 0, left: 0, right: 0, bottom: narrow ? 0 : 150 }, pitch: view3d ? 55 : 0, bearing: view3d ? -20 : 0, duration: reducedMotion() ? 0 : 1400, essential: false });
  }, [selected]); // eslint-disable-line

  // Live feed from simulator / phone pods
  useEffect(() => relay.on((m) => {
    const time = new Date().toLocaleTimeString('en-IN', { hour12: false });
    if (m.type === 'tick') {
      setLive(m);
      if (m.lat && vehMarker.current) vehMarker.current.setLngLat([m.lon, m.lat]);
      if (m.level === 'warning' || m.level === 'critical') setFeed((f) => (f[0]?.text === m.en ? f : [{ t: time, level: m.level, text: m.en, src: 'vehicle · simulator' }, ...f].slice(0, 40)));
    }
    if (m.type === 'device') {
      setLive((l) => l);
      if (m.en && m.level && m.level !== 'clear') setFeed((f) => (f[0]?.text === m.en ? f : [{ t: time, level: m.level!, text: m.en!, src: 'phone sensor pod' }, ...f].slice(0, 40)));
    }
    if (m.type === 'hazard') setFeed((f) => [{ t: time, level: 'caution', text: m.detail, src: m.from }, ...f].slice(0, 40));
  }), []);

  const TITLE = 'Yamuna Expressway: dense fog, stopped traffic ahead';
  const draftAlert = async () => {
    setAiDraft(null); setAiBusy(true);
    setCap(buildCap(cells, TITLE)); // template first, instantly
    const d = await aiAlert(incidentOf(cells, TITLE));
    setAiBusy(false);
    setAiDraft(d);
    if (d.source === 'gemini') setCap((c) => (c ? buildCap(cells, TITLE, d) : c)); // do not reopen if the operator closed it
  };
  const worst = cells.reduce((a, c) => (c.safe < a ? c.safe : a), 75);
  const sel = selected ?? cells.find((c) => c.safe === worst) ?? null;
  const selIdx = sel ? cells.indexOf(sel) : 0;
  const WIN = narrow ? 6 : 16;
  const start = Math.max(0, Math.min(cells.length - WIN, winStart ?? selIdx - Math.floor(WIN / 2)));
  const win = cells.slice(start, start + WIN);

  // Severity tiers for the alert rail, derived from the simulated network state (HERE-style levels).
  const fogCells = cells.filter((c) => c.vis < 1000);
  const critCells = cells.filter((c) => c.level === 'critical');
  const fogMin = fogCells.length ? Math.min(...fogCells.map((c) => c.safe)) : null;
  const lastFog = fogCells[fogCells.length - 1];
  const tiers: { sev: 'critical' | 'caution' | 'info'; head: string; detail: string; km?: KmCell }[] = [];
  if (critCells.length) tiers.push({ sev: 'critical', head: `Stopped traffic at km ${(MATHURA_CRASH_S / 1000).toFixed(1)}`, detail: 'Bus stalled at the 16 Dec 2025 pile-up site (approx.) · vehicles upstream warned', km: critCells[critCells.length - 1] });
  if (fogCells.length) tiers.push({ sev: 'caution', head: `Dense fog km ${fogCells[0].km}–${lastFog.km + 1}`, detail: `Visibility about ${Math.round(Math.min(...fogCells.map((c) => c.vis)))} m · safe speed ${fogMin}`, km: fogCells[0] });
  if (lastFog) tiers.push({ sev: 'info', head: `Fog clears after km ${lastFog.km + 1}`, detail: 'Safe speed back to the posted 75', km: cells[cells.indexOf(lastFog) + 1] });

  const vms = !sel ? '' : sel.level === 'critical' ? `STOPPED TRAFFIC\nMAX ${sel.safe} KM/H` : sel.vis < 1000 ? `FOG AHEAD\nMAX ${sel.safe} KM/H` : 'DRIVE SAFELY\nLIMIT 75 KM/H';
  const cellBg = (c: KmCell) => (c.level === 'critical' ? '#FF4D4F' : c.level === 'clear' ? '#0F5E58' : '#F2A900');

  return (
    <div className="ops2">
      <div className="ops2-top strip" style={{ backgroundImage: 'linear-gradient(90deg, rgba(8,11,15,.96) 0%, rgba(8,11,15,.78) 40%, rgba(8,11,15,.25) 100%), linear-gradient(0deg, rgba(8,11,15,.85), rgba(8,11,15,0) 60%), url(./img/3d/sk-corridor-diorama.jpg)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="kicker">Control room · 3D render header (Blender)</span>
          <div className="ops2-title">Yamuna Expressway · Mathura section</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Label kind="real">Real road geometry</Label>
          <Label kind="sim">Simulated sensors</Label>
          <span className="muted" style={{ fontSize: 13, marginLeft: 4 }}>Operator: demo account</span>
        </div>
      </div>

      <div className="ops2-body">
        <aside className="ops2-rail" aria-label="Active alerts">
          <div className="kicker">Active alerts · {tiers.filter((x) => x.sev !== 'info').length}</div>
          {tiers.map((x) => (
            <button key={x.head} className={`sev ${x.sev}`} style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }} onClick={() => { if (x.km) { setSelected(x.km); setWinStart(null); } }}>
              <span className="s"><b className="sev-chip">{x.sev.toUpperCase()}</b><span className="label sim">Simulated</span></span>
              <span className="h">{x.head}</span>
              <span className="d">{x.detail}</span>
            </button>
          ))}
          <div className="kicker" style={{ marginTop: 12 }}>Live feed</div>
          {feed.length === 0 && <div className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>Open the Drive simulator or a phone sensor pod. Their warnings stream in here.</div>}
          {feed.map((f, i) => (
            <div key={i} className={`sev ${f.level === 'critical' ? 'critical' : f.level === 'clear' || f.level === 'advisory' ? 'info' : 'caution'}`}>
              <span className="s"><b className="sev-chip">{f.level.toUpperCase()}</b><span>{f.t}</span></span>
              <span className="d" style={{ color: '#F4F3EF', fontSize: 14 }}>{f.text}</span>
              <span className="d">{f.src}</span>
            </div>
          ))}
        </aside>

        <section className="ops2-map" aria-label="Map">
          <div ref={mapEl} className="map-canvas" style={{ position: 'absolute', inset: 0 }} />
          {base?.google && <div className="gmaps-badge">Base map: Google Maps</div>}
          {!mapOk && <div className="muted" style={{ position: 'absolute', top: 120, left: 16, fontSize: 13, zIndex: 2 }}>Base map tiles are unavailable offline; the km strip below still works.</div>}
          <div className="map-legend">
            <div className="seg" role="group" aria-label="Map view" style={{ marginBottom: 4 }}>
              <button className={!view3d ? 'on' : ''} aria-pressed={!view3d} onClick={() => setView3d(false)}>2D</button>
              <button className={view3d ? 'on' : ''} aria-pressed={view3d} onClick={() => setView3d(true)}>3D</button>
            </div>
            <div><span className="sw" style={{ background: '#2DD4BF', boxShadow: '0 0 8px #2DD4BF' }} />Clear · up to 75</div>
            <div><span className="sw" style={{ background: '#F2A900', boxShadow: '0 0 8px #F2A900' }} />Reduced · fog or curve</div>
            <div><span className="sw" style={{ background: '#FF4D4F', boxShadow: '0 0 8px #FF4D4F' }} />Danger · stopped traffic</div>
            {view3d && <div className="muted" style={{ fontSize: 12, maxWidth: 200 }}>Walls: taller means a lower safe speed</div>}
          </div>
          {live && live.type === 'tick' && (
            <div className="live-veh">
              <div className="row" style={{ justifyContent: 'space-between' }}><Label kind="live">Live vehicle</Label><span className="muted" style={{ fontSize: 12 }}>{live.from}</span></div>
              <div className="row" style={{ gap: 16, marginTop: 6 }}>
                <div className="digits" style={{ fontSize: 28 }}>{Math.round(live.speedKmh)}<span className="muted" style={{ fontSize: 13, fontWeight: 500 }}> km/h</span></div>
                <div className="digits" style={{ fontSize: 28 }}>{live.safeKmh}<span className="muted" style={{ fontSize: 13, fontWeight: 500 }}> safe</span></div>
              </div>
              <div style={{ fontSize: 13, color: '#C9CCD0' }}>{live.en}</div>
            </div>
          )}
          <div className="km-strip">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span className="kicker">Safe speed by km · {win[0]?.km ?? 0} → {(win[win.length - 1]?.km ?? 0) + 1}</span>
              <span className="row" style={{ gap: 6 }}>
                <button className="btn" aria-label="Earlier kilometres" onClick={() => setWinStart(Math.max(0, start - Math.ceil(WIN / 2)))}><Icon name="back" size={16} /></button>
                <button className="btn" aria-label="Later kilometres" onClick={() => setWinStart(Math.min(cells.length - WIN, start + Math.ceil(WIN / 2)))}><Icon name="arrow" size={16} /></button>
              </span>
            </div>
            <KmTraffic speeds={win.map((c) => c.safe)} />
            <div className="km-cells" style={{ gridTemplateColumns: `repeat(${win.length || 1}, minmax(0, 1fr))` }}>
              {win.map((c) => (
                <button key={c.km} className={`km-cell ${sel === c ? 'sel' : ''}`} aria-label={`km ${c.km}: ${c.safe} km/h`} aria-pressed={sel === c} title={`km ${c.km}: ${c.safe} km/h · ${c.reason}`} onClick={() => setSelected(c)} style={{ background: cellBg(c), color: c.level === 'clear' ? '#E8EEF4' : '#0B0F14', boxShadow: c.level === 'clear' ? undefined : `0 0 14px ${cellBg(c)}66` }}>
                  {c.safe}
                </button>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>Tap a km or the map to inspect it.</div>
          </div>
        </section>

        <aside className="ops2-side" aria-label="Segment detail">
          {sel && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="kicker">Segment km {sel.km}–{sel.km + 1}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                <Roundel kmhValue={sel.safe} size={96} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{sel.level === 'clear' ? 'Clear' : sel.level === 'critical' ? 'Stopped traffic in this km' : `Limited by ${sel.reason.split(':')[0].toLowerCase()}`}</div>
                  <div style={{ fontSize: 14, color: '#C9CCD0' }}>Visibility {Math.round(sel.vis) >= 5000 ? 'over 5 km' : `${Math.round(sel.vis)} m`} (fused)</div>
                  <div className="muted" style={{ fontSize: 13 }}>Posted fog limit 75 km/h</div>
                </div>
              </div>
              <FogBand visM={Math.min(sel.vis, 5000)} label="Fog density · simulated sensors" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="kv"><span>Roadside node</span><span>weight 0.9</span></div>
                <div className="kv"><span>Vehicle cameras</span><span>weight 0.5–0.6</span></div>
                <div className="kv"><span>Forecast (real archive)</span><span>9,740 m · weight 0.2</span></div>
                <div className="kv"><span>Binding limit</span><span style={{ textAlign: 'right' }}>{sel.reason}</span></div>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="kicker">Roadside sign preview</div>
            <div className="vms" style={{ whiteSpace: 'pre-line' }}>{vms}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="btn primary big" onClick={draftAlert}><AiStar twinkle size={14} /> Draft cell-broadcast alert</button>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>Gemini drafts the English and Hindi text from the engine's km readings; an operator approves. Drafts only. Nothing is sent to phones or signs from this demo.</div>
          </div>
        </aside>
      </div>

      {cap && (
        <div onClick={() => setCap(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', display: 'grid', placeItems: 'center', zIndex: 50, padding: 16 }}>
          <div className="card" role="dialog" aria-label="CAP alert draft" onClick={(e) => e.stopPropagation()} style={{ width: 'min(820px, 100%)', maxHeight: '86vh', overflow: 'auto', background: '#111315' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8 }}><h3 style={{ margin: 0 }}>CAP 1.2 alert draft</h3><Label kind="sim">Status "Exercise" · not sent</Label></div>
              <div className="row"><button className="btn" onClick={() => navigator.clipboard?.writeText(cap)}>Copy XML</button><button className="btn" onClick={() => setCap(null)}>Close</button></div>
            </div>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.55 }}>India's cell broadcast system (C-DOT, integrated with NDMA's CAP-based SACHET platform) accepts alerts in this international format. Only authorities can send through it, so Sadak Kavach drafts the geo-targeted alert for an operator to approve. Production path, not a claim of integration.</p>
            <div className="ai-draft" aria-live="polite">
              <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <b>Cell-broadcast text · for operator approval</b>
                {aiBusy ? <span className="ai-tag"><AiStar size={11} twinkle /> Gemini is drafting…</span> : aiDraft && <AiTag source={aiDraft.source} twinkle ms={aiDraft.ms} label="Gemini 3 Flash" />}
              </div>
              {aiDraft ? (
                <>
                  <div className="kv"><span>Severity</span><span>{aiDraft.severity}</span></div>
                  <div className="kv"><span>Area</span><span>{aiDraft.area}</span></div>
                  <div className="kv"><span>English ({aiDraft.en.length}/160)</span><span lang="en">{aiDraft.en}</span></div>
                  <div className="kv"><span>Hindi ({aiDraft.hi.length}/160)</span><span lang="hi">{aiDraft.hi}</span></div>
                  <div className="muted" style={{ fontSize: 12 }}>{aiDraft.source === 'gemini' ? 'Drafted by Gemini from the engine\'s km readings; numbers are checked against them. The XML below uses this text. A human must approve before anything is sent.' : 'AI unavailable: template text from the rules engine. A human must approve before anything is sent.'}</div>
                </>
              ) : <div className="muted" style={{ fontSize: 12 }}>Template draft shown below while Gemini writes the public text.</div>}
            </div>
            <pre className="mono" style={{ fontSize: 11.5, background: '#0A0C0E', border: '1px solid #2C3135', padding: 12, borderRadius: 10, whiteSpace: 'pre-wrap' }}>{cap}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
