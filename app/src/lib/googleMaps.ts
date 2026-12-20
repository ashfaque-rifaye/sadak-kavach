// Google Maps Platform base map for the control-room map: Google's own 2D road tiles (Map Tiles API), styled dark,
// under our MapLibre layers (km segments, 3D fog walls). The key is a browser key restricted by HTTP referrer
// (see .env.example). If Google refuses the key on this origin, or there is no key, we fall back to CARTO tiles.
import type { StyleSpecification } from 'maplibre-gl';

const BUILD_KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined) || '';
export const CARTO_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const NIGHT = [
  { stylers: [{ saturation: -60 }] },
  { elementType: 'geometry', stylers: [{ color: '#0d141c' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a96a3' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1016' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#243140' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a4a5c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#08263a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'poi.medical', elementType: 'geometry', stylers: [{ color: '#3a1d24' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

export type BaseMap = { style: string | StyleSpecification; google: boolean };

let cached: Promise<BaseMap> | null = null;
export function googleBaseMap(): Promise<BaseMap> {
  return (cached ??= (async () => {
    try {
      // build-time key (Vite .env) or, in production builds without one, the server's /api/maps
      const MAPS_KEY = BUILD_KEY || (await fetch('/api/maps').then((r) => r.json()).then((j) => j.key as string).catch(() => ''));
      if (!MAPS_KEY) return { style: CARTO_DARK, google: false };
      const r = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(MAPS_KEY)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapType: 'roadmap', language: 'en-IN', region: 'IN', scale: 'scaleFactor2x', highDpi: true, styles: NIGHT }),
        signal: AbortSignal.timeout(5000),
      });
      const j = await r.json();
      if (!r.ok || !j.session) throw new Error(j?.error?.message || 'no session');
      const style: StyleSpecification = {
        version: 8,
        sources: {
          google: {
            type: 'raster', tileSize: 256, maxzoom: 20,
            tiles: [`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${j.session}&key=${encodeURIComponent(MAPS_KEY)}`],
            attribution: 'Map data ©2026 Google',
          },
        },
        layers: [{ id: 'google', type: 'raster', source: 'google' }],
      };
      return { style, google: true };
    } catch (e) {
      console.info('Google map tiles unavailable on this origin, using CARTO:', (e as Error).message);
      return { style: CARTO_DARK, google: false };
    }
  })());
}
