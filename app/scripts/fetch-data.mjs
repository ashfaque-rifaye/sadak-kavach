// Fetches real open data for the demo corridors and saves it to public/data/.
// Run: node scripts/fetch-data.mjs   (needs internet; outputs are committed so the demo runs offline)
import { writeFile, access } from 'node:fs/promises';

const OUT = new URL('../public/data/', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function overpass(query) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = MIRRORS[attempt % MIRRORS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'road-safety-hackathon-poc' },
        body: 'data=' + encodeURIComponent(query),
      });
      if (res.ok) { const t = await res.text(); try { return JSON.parse(t); } catch { console.warn(url, 'non-JSON reply'); } }
      console.warn(url, res.status);
    } catch (e) { console.warn(url, e.message); }
    await sleep(4000);
  }
  throw new Error('All Overpass mirrors failed');
}

const corridors = {
  // Yamuna Expressway around Mathura (site of the 16 Dec 2025 fog pile-up, ~milestone 127)
  yamuna: `[out:json][timeout:60];way["name"~"Yamuna Expressway",i]["highway"](27.30,77.45,27.75,78.05);out geom;`,
  // Kalhatty (Kallatti) ghat road, Ooty–Masinagudi, Nilgiris: 36 hairpin bends
  kalhatty: `[out:json][timeout:60];way["highway"]["ref"="MDR700"](11.40,76.55,11.62,76.75);out geom;`,
};

for (const [name, q] of Object.entries(corridors)) {
  try { await access(new URL(`osm-${name}.json`, OUT)); console.log(name, 'cached'); continue; } catch {}
  const j = await overpass(q);
  await writeFile(new URL(`osm-${name}.json`, OUT), JSON.stringify(j));
  console.log(name, 'ways:', j.elements.length);
  await sleep(3000);
}

// Archived NWP forecast visibility at the Mathura crash site (Open-Meteo historical forecast API)
const om = await (await fetch('https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=27.60&longitude=77.62&start_date=2025-12-14&end_date=2025-12-17&hourly=visibility,relative_humidity_2m,dew_point_2m,temperature_2m,wind_speed_10m&timezone=Asia%2FKolkata')).json();
await writeFile(new URL('openmeteo-mathura-2025-12.json', OUT), JSON.stringify(om));
console.log('open-meteo hours:', om.hourly.time.length);

// Observed airport visibility (METAR via Iowa Environmental Mesonet), vsby in statute miles
for (const st of ['VIDP', 'VILK']) {
  await sleep(4000);
  const csv = await (await fetch(`https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${st}&data=vsby&data=wxcodes&data=tmpf&data=dwpf&year1=2025&month1=12&day1=14&year2=2025&month2=12&day2=18&tz=Asia%2FKolkata&format=onlycomma&latlon=yes&missing=M&report_type=3&report_type=4`)).text();
  await writeFile(new URL(`metar-${st}-2025-12.csv`, OUT), csv);
  console.log(st, 'rows:', csv.split('\n').length - 2);
}
