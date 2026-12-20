import { Label } from '../components/Sign';
import { Technician } from '../components/characters/Characters';
import { Render3D } from '../components/Render3D';

const BOM: [string, string, string, string][] = [
  ['Compute', 'Raspberry Pi 5 (4 GB) or the driver\'s Android phone', '₹6,500 (or ₹0 with a phone)', 'Runs the same safe-speed engine as this web app'],
  ['Forward camera', 'Pi Camera Module 3 (wide) / phone camera', '₹2,800', 'Objects, potholes, haze index'],
  ['IMU', 'MPU-6050 accelerometer + gyro', '₹150', 'Potholes/breakers felt → crowd map; lateral g on curves'],
  ['GNSS', 'u-blox NEO-6M / phone GPS', '₹450', 'Speed, chainage on mapped corridors'],
  ['Environment', 'BME280 (humidity, temp, dew point) + rain sensor', '₹450', 'Fog-risk (dew-point spread), wet-road flag'],
  ['Alerts', 'Speaker + LED bar + 1.3" OLED', '₹500', 'Voice in Hindi/English, colour-blind-safe light bar'],
  ['Connectivity', '4G USB dongle / phone hotspot', '₹1,200', 'Queue warnings, crowd map, control room'],
  ['Upgrade (fog)', '77 GHz mmWave radar module (e.g., TI IWR6843 board)', '₹9,000–15,000', 'Sees vehicles through fog — the only sensor that truly does'],
  ['Upgrade (night)', 'Thermal camera (e.g., FLIR Lepton 3.5)', '₹18,000+', 'People/cattle at night & in fog. Future work.'],
  ['EV integration', 'CAN-bus adapter (read-only for pilot)', '₹1,500', 'Speed from vehicle; production: cap torque/regen (ISA-style)'],
];

const WORKS: [string, string, string][] = [
  ['Fog visibility', 'Roadside forward-scatter sensors (calibrated). Radar keeps detecting vehicles in fog. Crowd reports from many vehicles.', 'Cameras and LiDAR degrade in fog. Weather forecasts miss local radiation fog — the Mathura forecast said 8.8–9.7 km all night.'],
  ['Wet road', 'Rain flag (wipers / rain sensor) + published wet-friction values in the stopping-distance formula.', 'No cheap sensor measures friction directly. We never claim a measured friction.'],
  ['Curves & ghat roads', 'GPS + map geometry: radius → curve speed (√(127·R·(e+f))). IMU confirms lateral g.', 'Camera lane-reading fails without markings (most hill roads). Map errors on poorly mapped roads.'],
  ['Potholes & breakers', 'Phone/IMU detection after impact (94–96% in controlled papers) → shared crowd map warns the next vehicles.', 'IMU only knows after you hit it. Camera fails on water-filled potholes and at night.'],
  ['People & cattle', 'Camera + AI in daylight; roadside node at known crossings; radar for large animals.', 'Night on unlit roads: camera sees ~60 m. Our own simulator shows the car still hits a cow at 20–28 km/h without radar.'],
  ['Stopped traffic / pile-ups', 'Connected warning from vehicles/roadside units ahead (cellular). Cell broadcast reaches every phone (authority-operated).', 'Radar systems often filter stationary objects. C-V2X: spectrum allocated in India, ecosystem not deployed.'],
];

function DashPod() {
  return (
    <svg viewBox="0 0 420 240" style={{ width: '100%' }}>
      <defs>
        <linearGradient id="podg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2C3135" /><stop offset="1" stopColor="#0E1012" /></linearGradient>
        
        <radialGradient id="lens" cx=".4" cy=".35"><stop offset="0" stopColor="#5b7a99" /><stop offset=".5" stopColor="#0E1012" /><stop offset="1" stopColor="#000" /></radialGradient>
      </defs>
      <ellipse cx="210" cy="205" rx="170" ry="14" fill="#000" opacity=".5" />
      <path d="M70 190 L110 70 Q115 58 128 58 L300 58 Q313 58 318 70 L352 190 Z" fill="url(#podg)" stroke="#3A3F44" />
      <rect x="128" y="64" width="172" height="8" rx="4" fill="#F5A800" />
      <circle cx="214" cy="125" r="30" fill="url(#lens)" stroke="#3A3F44" strokeWidth="3" />
      <circle cx="205" cy="116" r="6" fill="#9fc3e6" opacity=".5" />
      <rect x="275" y="105" width="44" height="40" rx="6" fill="#262B30" stroke="#C9CCD0" strokeOpacity=".6" />
      <text x="297" y="129" fill="#C9CCD0" fontSize="9" textAnchor="middle" fontFamily="Inter">RADAR</text>
      <circle cx="135" cy="120" r="4" fill="#3DB37A" /><text x="145" y="124" fill="#9AA0A6" fontSize="10" fontFamily="Inter">BME280</text>
      <text x="210" y="226" fill="#9AA0A6" fontSize="12" textAnchor="middle" fontFamily="Inter">Dash pod · ~90×60×30 mm · USB-C · 3M mount</text>
    </svg>
  );
}

function RoadsideNode() {
  return (
    <svg viewBox="0 0 300 300" style={{ width: '100%' }}>
      <rect x="146" y="70" width="8" height="210" fill="#3A3F44" />
      <rect x="110" y="40" width="80" height="12" fill="#1f6d55" transform="rotate(-12 150 46)" />
      <rect x="118" y="58" width="64" height="44" rx="6" fill="#1E2226" stroke="#3DB37A" />
      <circle cx="136" cy="80" r="9" fill="#05080b" stroke="#3A3F44" />
      <rect x="152" y="70" width="22" height="22" rx="3" fill="#262B30" stroke="#C9CCD0" strokeOpacity=".6" />
      <rect x="95" y="130" width="110" height="60" rx="6" fill="#050505" stroke="#333" strokeWidth="3" />
      <text x="150" y="157" fill="#FFB300" fontSize="15" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="600">FOG 40 M</text>
      <text x="150" y="178" fill="#FFB300" fontSize="15" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="600">MAX 35</text>
      <text x="150" y="296" fill="#9AA0A6" fontSize="12" textAnchor="middle" fontFamily="Inter">Roadside node · solar · camera + radar + visibility</text>
    </svg>
  );
}

export default function Hardware() {
  return (
    <div className="page grid" style={{ maxWidth: 1250, margin: '0 auto', alignContent: 'start' }}>
      <section className="hw-hero" aria-labelledby="hw-h">
        <div className="hw-hero-head">
          <div>
            <div className="kicker" style={{ marginBottom: 8 }}>Hardware · the product</div>
            <h1 id="hw-h">A roadside node and a dash pod.</h1>
          </div>
          <div className="row"><Label kind="design">Design · untested</Label><span className="muted" style={{ fontSize: 13 }}>Neither has been built or tested.</span></div>
        </div>
        <Render3D src="./img/3d/sk-hardware.jpg" ratio="16 / 9" tilt={4}
          alt="3D render of the two designs: a roadside visibility node on a pole with a solar panel, two sensor heads and a white box with a status LED; and a dash pod with a camera on top and an amber display showing 35"
          caption="3D render of the design (Blender). The roadside node and the dash pod are designs: none has been built or tested.">
          <span className="callout" style={{ left: '31.5%', top: '48.8%' }}><span className="callout-dot" /><span className="callout-line" /><span className="callout-box"><b>Roadside visibility node</b>solar, forward-scatter sensor, status LED</span></span>
          <span className="callout left" style={{ left: '70.5%', top: '37.5%' }}><span className="callout-dot" /><span className="callout-line" /><span className="callout-box"><b>Dash pod</b>camera + amber display</span></span>
        </Render3D>
        <ul className="callout-list">
          <li><b>Roadside visibility node:</b> solar, forward-scatter sensor, status LED</li>
          <li><b>Dash pod:</b> camera + amber display</li>
        </ul>
      </section>

      <div className="hw-top">
        <div className="card">
          <h3>The product</h3>
          <div className="h-display" style={{ fontSize: 24, lineHeight: 1.25 }}>One number for the driver: the speed you can survive here, right now.</div>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.6 }}>
            Sadak Kavach fuses whatever sensing is available into one live safe speed: a phone, a ₹12k dash pod, an EV's own sensors, roadside nodes and connected reports.
            It covers fog, rain, curves and ghat roads, potholes, people and cattle, and stopped traffic. Every constraint is a published physics formula with a plain-language reason.
            It <b>advises</b> by voice in Hindi and English. On EVs it can <b>limit</b> speed through regen, like the EU's Intelligent Speed Assistance but hazard-aware. It never takes over emergency braking.
          </p>
        </div>
        <div className="card"><div className="row" style={{ marginBottom: 8 }}><Label kind="design">Design · untested</Label></div><DashPod /></div>
        <div className="card"><div className="row" style={{ marginBottom: 8 }}><Label kind="design">Design · untested</Label></div><RoadsideNode /><div style={{ marginTop: 12 }}><Technician /></div></div>
      </div>

      <section className="card" aria-labelledby="pieces">
        <h3 id="pieces">Where the pieces sit</h3>
        <Render3D src="./img/3d/sk-corridor-diorama.jpg" ratio="2 / 1" tilt={4}
          alt="3D render of an expressway corridor at night: roadside nodes along the verge, safe-speed numbers that fall from 80 to 35 towards a fog bank, a gantry sign, and a bus stopped inside the fog"
          caption="3D render of the design (Blender). Roadside nodes are a design; none has been built or tested." />
      </section>

      <div className="card">
        <h3>Architecture</h3>
        <svg viewBox="0 0 1180 470" style={{ width: '100%' }} role="img" aria-label="Architecture: sensing, fusion, safe-speed engine and outputs on the device; a realtime relay links the screens; a server AI layer with Gemini 3 Flash and Chirp 3 words the reason and speaks it, but never sets the number.">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#9AA0A6" /></marker>
            <marker id="arrAi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#A78BFA" /></marker>
          </defs>
          <text x={20} y={14} fill="#9AA0A6" fontSize={12} fontFamily="Inter" letterSpacing="1.5">ON THE DEVICE (PHONE / DASH POD) · DETERMINISTIC</text>
          {[
            [20, 'Sensing', ['Camera + on-device AI', 'IMU · GNSS · BME280', 'Radar (upgrade)', 'EV CAN speed']],
            [300, 'Fusion (on device)', ['Visibility fusion (conservative)', 'Hazard tracker', 'Map: curves · villages', 'Crowd pothole map']],
            [580, 'Safe-speed engine', ['min over constraints', 'stop-within-sight · curve', 'Safe-System VRU speeds', 'reason + level → THE NUMBER']],
            [860, 'Outputs', ['Voice HI/EN · light bar', 'EV regen limiter', 'Queue warning → vehicles behind', 'Control room · VMS · CAP alert']],
          ].map(([x, title, items]) => (
            <g key={title as string}>
              <rect x={x as number} y={24} width={260} height={190} rx={14} fill="#141B24" stroke="#243040" />
              <text x={(x as number) + 16} y={52} fill="#2DD4BF" fontSize={15} fontFamily="Inter" fontWeight={700}>{title as string}</text>
              {(items as string[]).map((it, i) => <text key={it} x={(x as number) + 16} y={86 + i * 32} fill="#E8EEF4" fontSize={13.5} fontFamily="Inter">• {it}</text>)}
            </g>
          ))}
          {[280, 560, 840].map((x) => <path key={x} d={`M ${x} 119 l 16 0 m -6 -6 l 6 6 l -6 6`} stroke="#9AA0A6" strokeWidth={2} fill="none" />)}

          {/* relay */}
          <rect x={20} y={290} width={520} height={160} rx={14} fill="#141B24" stroke="#243040" />
          <text x={36} y={318} fill="#2DD4BF" fontSize={15} fontFamily="Inter" fontWeight={700}>Realtime relay · WebSocket /relay</text>
          {['Simulator → driver display · phone pod · control room', 'Ticks every 250 ms (about 4 Hz); UI redraw at 30 fps', 'Runs inside the Vite server (vite.config.ts)', 'Production: MQTT broker + CAP / SACHET gateway'].map((it, i) => <text key={it} x={36} y={350 + i * 26} fill="#E8EEF4" fontSize={13} fontFamily="Inter">• {it}</text>)}

          {/* AI layer */}
          <rect x={580} y={290} width={580} height={160} rx={14} fill="#17142A" stroke="#A78BFA" strokeOpacity={0.6} />
          <path transform="translate(596 302) scale(0.75)" d="M12 0 C12.9 6.6 17.4 11.1 24 12 C17.4 12.9 12.9 17.4 12 24 C11.1 17.4 6.6 12.9 0 12 C6.6 11.1 11.1 6.6 12 0 Z" fill="#A78BFA" />
          <text x={624} y={318} fill="#A78BFA" fontSize={15} fontFamily="Inter" fontWeight={700}>AI layer · server /api (Cloud Run in production)</text>
          {['Gemini 3 Flash (Vertex AI): words the reason, drafts the CAP alert, Ask Asha', 'Chirp 3 HD (Cloud TTS): speaks the advice, en-IN / hi-IN', 'Timeouts 6–15 s → falls back to the rules-engine text and browser voice', 'Never sets or changes the speed number (numbers are checked)'].map((it, i) => <text key={it} x={596} y={350 + i * 26} fill="#E8EEF4" fontSize={13} fontFamily="Inter">• {it}</text>)}

          {/* flows */}
          <path d="M 430 214 L 430 286" stroke="#9AA0A6" strokeWidth={2} fill="none" markerEnd="url(#arr)" markerStart="url(#arr)" />
          <text x={438} y={256} fill="#9AA0A6" fontSize={12} fontFamily="Inter">ticks</text>
          <path d="M 710 214 L 710 286" stroke="#A78BFA" strokeWidth={2} fill="none" markerEnd="url(#arrAi)" strokeDasharray="5 4" />
          <text x={718} y={248} fill="#A78BFA" fontSize={12} fontFamily="Inter">engine result</text>
          <text x={718} y={264} fill="#A78BFA" fontSize={12} fontFamily="Inter">(number fixed)</text>
          <path d="M 990 286 L 990 214" stroke="#A78BFA" strokeWidth={2} fill="none" markerEnd="url(#arrAi)" strokeDasharray="5 4" />
          <text x={998} y={248} fill="#A78BFA" fontSize={12} fontFamily="Inter">words · voice ·</text>
          <text x={998} y={264} fill="#A78BFA" fontSize={12} fontFamily="Inter">alert draft</text>
        </svg>
        <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>The same TypeScript engine (<code>src/engine/</code>) runs in the simulator, on the phone pod and in the control room, so what the video shows is the code that would ship. The AI layer (<code>server/aiApi.mjs</code>) only explains and speaks; if it is offline the number and the warnings are unchanged. Full write-up: <code>docs/ARCHITECTURE.md</code>.</p>
      </div>

      <div className="card">
        <h3>What works today vs what does not (so we build on what is proven)</h3>
        <div className="table-wrap"><table style={{ minWidth: 560 }}>
          <thead><tr><th style={{ width: 170 }}>Hazard</th><th>Works today</th><th>Does not work / we do not claim</th></tr></thead>
          <tbody>{WORKS.map(([h, w, n]) => <tr key={h}><td><b>{h}</b></td><td>{w}</td><td className="muted">{n}</td></tr>)}</tbody>
        </table></div>
      </div>

      <div className="card">
        <h3>Prototype bill of materials (indicative Indian retail prices, Dec 2026, unverified)</h3>
        <div className="table-wrap"><table style={{ minWidth: 620 }}>
          <thead><tr><th>Part</th><th>Choice</th><th>Price</th><th>Role</th></tr></thead>
          <tbody>{BOM.map(([a, b, c, d]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td><td className="mono">{c}</td><td className="muted">{d}</td></tr>)}</tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>Base kit ≈ ₹12,000 (or a phone + ₹1,000 of sensors). Firmware sketch for the ESP32/BME280/MPU-6050 sensor board is in <code>hardware/</code>; it is untested on hardware.</p>
      </div>
    </div>
  );
}
