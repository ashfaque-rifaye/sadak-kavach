// Turns raw OSM ways into one continuous route polyline per corridor, with curve radius per point.
// Run: node scripts/build-routes.mjs   (reads public/data/osm-*.json, writes public/data/route-*.json)
import { readFile, writeFile } from 'node:fs/promises';

const D = new URL('../public/data/', import.meta.url);
const R_EARTH = 6371000;

/** Chains ways that share end nodes into the longest continuous path. */
function chainWays(ways) {
  const key = (p) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
  const segs = ways.map((w) => w.geometry);
  // Adjacency between segment endpoints (respecting OSM direction for oneway roads is handled by caller).
  const byStart = new Map();
  segs.forEach((g, i) => {
    const k = key(g[0]);
    if (!byStart.has(k)) byStart.set(k, []);
    byStart.get(k).push(i);
  });
  let best = [];
  for (let start = 0; start < segs.length; start++) {
    const used = new Set([start]);
    let path = [...segs[start]];
    for (;;) {
      const nexts = (byStart.get(key(path[path.length - 1])) || []).filter((i) => !used.has(i));
      if (!nexts.length) break;
      // Prefer the longest continuation
      nexts.sort((a, b) => segs[b].length - segs[a].length);
      used.add(nexts[0]);
      path = path.concat(segs[nexts[0]].slice(1));
    }
    if (path.length > best.length) best = path;
  }
  return best;
}

/** Undirected chaining for two-way roads: greedily attaches segments at either end. */
function chainUndirected(ways) {
  const segs = ways.map((w) => w.geometry.map((p) => [p.lat, p.lon]));
  const eq = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
  segs.sort((a, b) => b.length - a.length);
  let path = segs.shift();
  let progress = true;
  while (progress && segs.length) {
    progress = false;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const head = path[0], tail = path[path.length - 1];
      if (eq(tail, s[0])) path = path.concat(s.slice(1));
      else if (eq(tail, s[s.length - 1])) path = path.concat(s.slice(0, -1).reverse());
      else if (eq(head, s[s.length - 1])) path = s.concat(path.slice(1));
      else if (eq(head, s[0])) path = s.slice(1).reverse().concat(path);
      else continue;
      segs.splice(i, 1);
      progress = true;
      break;
    }
  }
  return path;
}

/** Local equirectangular projection to metres, resample every `step` m, compute radius by 3-point circle over ±span. */
function enrich(latlon, step = 10, span = 3) {
  const lat0 = latlon[0][0] * Math.PI / 180;
  const pts = latlon.map(([la, lo]) => [
    (lo - latlon[0][1]) * Math.PI / 180 * R_EARTH * Math.cos(lat0),
    (la - latlon[0][0]) * Math.PI / 180 * R_EARTH,
  ]);
  // Resample at fixed spacing
  const out = [];
  let acc = 0;
  out.push({ x: pts[0][0], y: pts[0][1], s: 0, ll: latlon[0] });
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (seg === 0) continue;
    let d = step - carry;
    while (d <= seg) {
      const t = d / seg;
      acc += step;
      out.push({
        x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, s: acc,
        ll: [latlon[i - 1][0] + (latlon[i][0] - latlon[i - 1][0]) * t, latlon[i - 1][1] + (latlon[i][1] - latlon[i - 1][1]) * t],
      });
      d += step;
    }
    carry = seg - (d - step);
  }
  // Curvature from circumscribed circle of points i-span, i, i+span
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - span)], b = out[i], c = out[Math.min(out.length - 1, i + span)];
    const ab = Math.hypot(b.x - a.x, b.y - a.y), bc = Math.hypot(c.x - b.x, c.y - b.y), ca = Math.hypot(a.x - c.x, a.y - c.y);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const R = cross === 0 ? 1e5 : (ab * bc * ca) / (2 * Math.abs(cross));
    b.r = Math.min(1e5, Math.round(R));
  }
  return out.map((p) => ({ x: +p.x.toFixed(1), y: +p.y.toFixed(1), s: p.s, r: p.r, lat: +p.ll[0].toFixed(6), lon: +p.ll[1].toFixed(6) }));
}

// Yamuna Expressway: motorway carriageway heading Agra-bound (south-east). Pick ways whose overall bearing is SE.
{
  const j = JSON.parse(await readFile(new URL('osm-yamuna.json', D), 'utf8'));
  const ways = j.elements.filter((e) => e.tags.highway === 'motorway').filter((w) => {
    const a = w.geometry[0], b = w.geometry[w.geometry.length - 1];
    return (b.lon - a.lon) - (b.lat - a.lat) > 0; // net movement towards south-east (Agra)
  });
  const path = chainWays(ways).map((p) => [p.lat, p.lon]);
  const route = enrich(path, 10, 5);
  await writeFile(new URL('route-yamuna.json', D), JSON.stringify({
    name: 'Yamuna Expressway (Agra-bound), Mathura section', source: 'OpenStreetMap contributors (ODbL)', points: route,
  }));
  console.log('yamuna points', route.length, 'length km', (route[route.length - 1].s / 1000).toFixed(1),
    'start', route[0].lat, route[0].lon, 'end', route[route.length - 1].lat, route[route.length - 1].lon);
}

// Kalhatty ghat (MDR700): two-way road
{
  const j = JSON.parse(await readFile(new URL('osm-kalhatty.json', D), 'utf8'));
  const path = chainUndirected(j.elements);
  // Orient downhill-ish: start from Kalhatty (south/east end, higher) to Masinagudi side (north/west)
  const oriented = path[0][0] > path[path.length - 1][0] ? path.reverse() : path;
  const route = enrich(oriented, 5, 3);
  const tight = route.filter((p) => p.r < 30).length;
  await writeFile(new URL('route-kalhatty.json', D), JSON.stringify({
    name: 'Kalhatty ghat road (MDR700), Nilgiris', source: 'OpenStreetMap contributors (ODbL)', points: route,
  }));
  console.log('kalhatty points', route.length, 'length km', (route[route.length - 1].s / 1000).toFixed(1), 'points with R<30m', tight);
}
