// Tiny client for the /relay WebSocket room plus a same-browser BroadcastChannel fallback.
export type RelayMsg =
  | { type: 'tick'; from: string; scenario: string; s: number; lat: number; lon: number; speedKmh: number; safeKmh: number; level: string; en: string; hi: string; visM: number; visSource: string; constraints: { kind: string; limitKmh: number; distM: number; en: string; hi?: string }[] }
  | { type: 'hazard'; from: string; kind: string; lat: number; lon: number; s?: number; detail: string; t: number }
  | { type: 'device'; from: string; lat?: number; lon?: number; speedKmh?: number; visM?: number; peakG?: number; detections?: string[]; safeKmh?: number; level?: string; en?: string }
  | { type: 'broadcast'; from: string; cap: string; area: string; headline: string };

type Handler = (m: RelayMsg) => void;

const RELAY_CLOUD = (import.meta.env.VITE_RELAY_HOST as string | undefined) || 'sadak-kavach-upm6wwty7q-el.a.run.app';

class Relay {
  private ws: WebSocket | null = null;
  private bc = new BroadcastChannel('sadak-kavach');
  private handlers = new Set<Handler>();
  status: 'connecting' | 'online' | 'offline' = 'connecting';

  constructor() {
    this.bc.onmessage = (e) => this.handlers.forEach((h) => h(e.data));
    this.connect();
  }

  private connect() {
    try {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      // On Vercel (static front end, no WebSockets) the relay room lives on the Cloud Run service.
      const host = location.hostname.endsWith('.vercel.app') ? RELAY_CLOUD : location.host;
      this.ws = new WebSocket(`${proto}://${host}/relay`);
      this.ws.onopen = () => { this.status = 'online'; };
      this.ws.onclose = () => { this.status = 'offline'; setTimeout(() => this.connect(), 2000); };
      this.ws.onerror = () => { this.status = 'offline'; };
      this.ws.onmessage = (e) => { try { const m = JSON.parse(e.data); this.handlers.forEach((h) => h(m)); } catch { /* ignore */ } };
    } catch { this.status = 'offline'; }
  }

  send(m: RelayMsg) {
    // WebSocket reaches every device; BroadcastChannel is the offline fallback between tabs of one browser.
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
    else this.bc.postMessage(m);
  }

  on(h: Handler) { this.handlers.add(h); return () => { this.handlers.delete(h); }; }
}

export const relay = new Relay();
