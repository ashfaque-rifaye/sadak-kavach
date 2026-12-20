// Hand-drawn canvas art for the "Can you stop in time?" game. Original characters, no external assets.
// Vehicles are drawn in metres (ctx scaled by S px per metre) with the origin on the ground.

export type Face = 'calm' | 'alert' | 'phew' | 'oops';

const TAU = Math.PI * 2;

/** The player's car: a friendly hatchback with a visible driver. Origin = front bumper on the ground; the car extends to x = −4.2. */
export function drawCar(c: CanvasRenderingContext2D, o: { wheelAngle: number; braking: boolean; face: Face; t: number; dash?: number | null }) {
  // ground shadow
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.beginPath(); c.ellipse(-2.1, 0.02, 2.3, 0.12, 0, 0, TAU); c.fill();

  // body
  const g = c.createLinearGradient(0, -1.5, 0, -0.25);
  g.addColorStop(0, '#5B9BEA'); g.addColorStop(0.45, '#2F6FC4'); g.addColorStop(1, '#1D4A8A');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-4.12, -0.32);
  c.quadraticCurveTo(-4.25, -0.62, -4.18, -0.95);
  c.quadraticCurveTo(-4.05, -1.38, -3.55, -1.44);
  c.lineTo(-2.0, -1.47);
  c.quadraticCurveTo(-1.65, -1.46, -1.42, -1.2);
  c.lineTo(-1.1, -0.95);
  c.quadraticCurveTo(-0.45, -0.9, -0.12, -0.78);
  c.quadraticCurveTo(0.04, -0.66, 0, -0.42);
  c.quadraticCurveTo(-0.02, -0.3, -0.18, -0.3);
  c.closePath();
  c.fill();
  // body highlight line
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.035;
  c.beginPath(); c.moveTo(-4.05, -0.82); c.quadraticCurveTo(-2.5, -0.86, -0.25, -0.76); c.stroke();
  // lower skirt
  c.fillStyle = '#163A6E';
  c.beginPath(); c.roundRect(-4.05, -0.42, 3.95, 0.14, 0.06); c.fill();

  // window interior
  c.fillStyle = '#0D1520';
  c.beginPath();
  c.moveTo(-3.6, -1.34); c.lineTo(-2.05, -1.37); c.quadraticCurveTo(-1.8, -1.36, -1.58, -1.12); c.lineTo(-1.35, -0.98); c.lineTo(-3.72, -0.97); c.quadraticCurveTo(-3.75, -1.25, -3.6, -1.34);
  c.fill();

  // the driver (seated at the front window)
  drawDriver(c, -1.98, -1.08, o.face, o.t, o.braking);

  // in-car display glow on the dash (round 2)
  if (o.dash != null) {
    c.fillStyle = 'rgba(244,243,239,0.95)';
    c.beginPath(); c.arc(-1.42, -1.03, 0.075, 0, TAU); c.fill();
    c.strokeStyle = '#D7261E'; c.lineWidth = 0.03; c.stroke();
  }

  // glass sheen + B-pillar
  const gl = c.createLinearGradient(-3.6, -1.36, -1.4, -0.98);
  gl.addColorStop(0, 'rgba(170,205,240,0.10)'); gl.addColorStop(0.5, 'rgba(170,205,240,0.22)'); gl.addColorStop(1, 'rgba(170,205,240,0.06)');
  c.fillStyle = gl;
  c.beginPath();
  c.moveTo(-3.6, -1.34); c.lineTo(-2.05, -1.37); c.quadraticCurveTo(-1.8, -1.36, -1.58, -1.12); c.lineTo(-1.35, -0.98); c.lineTo(-3.72, -0.97); c.quadraticCurveTo(-3.75, -1.25, -3.6, -1.34);
  c.fill();
  c.fillStyle = '#1D4A8A';
  c.fillRect(-2.72, -1.37, 0.09, 0.4);
  // door line and handle
  c.strokeStyle = 'rgba(10,25,50,0.6)'; c.lineWidth = 0.02;
  c.beginPath(); c.moveTo(-2.68, -0.96); c.lineTo(-2.7, -0.4); c.moveTo(-1.32, -0.95); c.lineTo(-1.3, -0.45); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.fillRect(-2.5, -0.86, 0.22, 0.04); c.fillRect(-3.45, -0.86, 0.22, 0.04);
  // mirror
  c.fillStyle = '#2F6FC4'; c.beginPath(); c.ellipse(-1.28, -1.0, 0.1, 0.06, -0.3, 0, TAU); c.fill();

  // headlight + tail light
  c.fillStyle = '#FFF6D6';
  c.beginPath(); c.ellipse(-0.1, -0.66, 0.08, 0.06, 0, 0, TAU); c.fill();
  c.fillStyle = o.braking ? '#FF3B2F' : '#8E1B16';
  c.beginPath(); c.roundRect(-4.22, -0.98, 0.12, 0.22, 0.04); c.fill();
  if (o.braking) {
    const rg = c.createRadialGradient(-4.2, -0.87, 0.02, -4.2, -0.87, 0.9);
    rg.addColorStop(0, 'rgba(255,60,40,0.75)'); rg.addColorStop(1, 'rgba(255,60,40,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(-4.2, -0.87, 0.9, 0, TAU); c.fill();
  }

  // wheels
  for (const wx of [-0.88, -3.3]) drawWheel(c, wx, -0.33, 0.33, o.wheelAngle);
}

function drawWheel(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  c.fillStyle = '#0A0C0E';
  c.beginPath(); c.arc(x, y, r + 0.04, 0, TAU); c.fill();
  c.fillStyle = '#16191C';
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  const hub = c.createRadialGradient(x - 0.05, y - 0.05, 0.02, x, y, r * 0.62);
  hub.addColorStop(0, '#E6E9EC'); hub.addColorStop(1, '#7C848C');
  c.fillStyle = hub;
  c.beginPath(); c.arc(x, y, r * 0.6, 0, TAU); c.fill();
  c.strokeStyle = '#4A5158'; c.lineWidth = 0.035;
  for (let i = 0; i < 5; i++) {
    const t = a + (i * TAU) / 5;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * r * 0.56, y + Math.sin(t) * r * 0.56); c.stroke();
  }
  c.fillStyle = '#2B3036'; c.beginPath(); c.arc(x, y, 0.05, 0, TAU); c.fill();
}

/** The driver: a young woman in a mustard kurta and dark hair in a bun. Expression follows the game. */
function drawDriver(c: CanvasRenderingContext2D, x: number, y: number, face: Face, t: number, braking: boolean) {
  const breathe = Math.sin(t * 2.2) * 0.008;
  const lean = braking ? 0.06 : 0;
  c.save();
  c.translate(x + lean, y + breathe);
  // torso
  c.fillStyle = '#D9A23A';
  c.beginPath(); c.moveTo(-0.24, 0.16); c.quadraticCurveTo(-0.26, -0.02, -0.08, -0.04); c.lineTo(0.1, -0.04); c.quadraticCurveTo(0.2, 0.02, 0.2, 0.16); c.closePath(); c.fill();
  // arm to the wheel
  c.strokeStyle = '#B9832A'; c.lineWidth = 0.07; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0.05, 0.02); c.quadraticCurveTo(0.25, 0.08, 0.42 - lean, 0.0); c.stroke();
  // steering wheel
  c.strokeStyle = '#22272C'; c.lineWidth = 0.035;
  c.beginPath(); c.ellipse(0.46 - lean, -0.01, 0.04, 0.13, 0.35, 0, TAU); c.stroke();
  // neck + head
  c.fillStyle = '#8A5A3C';
  c.fillRect(-0.03, -0.1, 0.07, 0.08);
  c.beginPath(); c.ellipse(0.01, -0.2, 0.13, 0.145, 0, 0, TAU); c.fill();
  // hair + bun
  c.fillStyle = '#1B1412';
  c.beginPath(); c.ellipse(-0.02, -0.27, 0.14, 0.09, -0.15, Math.PI, TAU); c.fill();
  c.beginPath(); c.arc(-0.13, -0.27, 0.065, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(-0.13, -0.27); c.quadraticCurveTo(-0.14, -0.15, -0.08, -0.1); c.lineTo(-0.11, -0.22); c.fill();
  // ear
  c.fillStyle = '#7A4E33'; c.beginPath(); c.ellipse(-0.04, -0.19, 0.025, 0.035, 0, 0, TAU); c.fill();
  // eye (profile, facing right)
  const blink = (t % 3.7) < 0.12 && face === 'calm';
  const wide = face === 'alert' || face === 'oops';
  c.fillStyle = '#FFFFFF';
  if (blink) {
    c.strokeStyle = '#1B1412'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.05, -0.21); c.lineTo(0.1, -0.21); c.stroke();
  } else {
    c.beginPath(); c.ellipse(0.075, -0.21, wide ? 0.034 : 0.026, wide ? 0.034 : 0.02, 0, 0, TAU); c.fill();
    c.fillStyle = '#20140E'; c.beginPath(); c.arc(0.088, -0.21, wide ? 0.016 : 0.013, 0, TAU); c.fill();
  }
  // brow
  c.strokeStyle = '#1B1412'; c.lineWidth = 0.016;
  c.beginPath();
  if (wide) { c.moveTo(0.04, -0.27); c.quadraticCurveTo(0.08, -0.29, 0.11, -0.265); }
  else { c.moveTo(0.045, -0.245); c.quadraticCurveTo(0.08, -0.255, 0.11, -0.24); }
  c.stroke();
  // nose
  c.strokeStyle = '#6E452D'; c.lineWidth = 0.014;
  c.beginPath(); c.moveTo(0.125, -0.2); c.quadraticCurveTo(0.15, -0.165, 0.125, -0.155); c.stroke();
  // mouth
  c.strokeStyle = '#4A2418'; c.lineWidth = 0.014; c.fillStyle = '#4A2418';
  c.beginPath();
  if (face === 'alert' || face === 'oops') { c.ellipse(0.1, -0.12, 0.018, 0.024, 0, 0, TAU); c.fill(); }
  else if (face === 'phew') { c.moveTo(0.07, -0.125); c.quadraticCurveTo(0.1, -0.1, 0.125, -0.125); c.stroke(); }
  else { c.moveTo(0.075, -0.12); c.quadraticCurveTo(0.1, -0.11, 0.12, -0.122); c.stroke(); }
  // small bindi
  c.fillStyle = '#B3261E'; c.beginPath(); c.arc(0.11, -0.255, 0.008, 0, TAU); c.fill();
  c.restore();
}

/** The stopped bus: a generic intercity bus (no livery). Origin = rear bumper on the ground; extends to x = +12. */
export function drawBus(c: CanvasRenderingContext2D, o: { hazardOn: boolean; t: number }) {
  c.fillStyle = 'rgba(0,0,0,0.45)';
  c.beginPath(); c.ellipse(6, 0.03, 6.3, 0.16, 0, 0, TAU); c.fill();
  const g = c.createLinearGradient(0, -3.3, 0, -0.3);
  g.addColorStop(0, '#E8E4D8'); g.addColorStop(0.55, '#CFC8B6'); g.addColorStop(0.56, '#2F7A6B'); g.addColorStop(1, '#22584D');
  c.fillStyle = g;
  c.beginPath(); c.roundRect(0, -3.25, 12, 2.95, [0.35, 0.5, 0.2, 0.2]); c.fill();
  // windows with passengers
  for (let i = 0; i < 6; i++) {
    const wx = 1.2 + i * 1.75;
    c.fillStyle = '#16212A';
    c.beginPath(); c.roundRect(wx, -2.85, 1.5, 0.95, 0.1); c.fill();
    if (i % 2 === 0 || i === 3) {
      const bob = Math.sin(o.t * 1.3 + i) * 0.02;
      c.fillStyle = '#2A3540';
      c.beginPath(); c.arc(wx + 0.55 + (i % 3) * 0.15, -2.15 + bob, 0.2, 0, TAU); c.fill();
      c.fillRect(wx + 0.3 + (i % 3) * 0.15, -2.0 + bob, 0.5, 0.2);
    }
    c.fillStyle = 'rgba(255,220,150,0.08)';
    c.beginPath(); c.roundRect(wx, -2.85, 1.5, 0.95, 0.1); c.fill();
  }
  // rear window
  c.fillStyle = '#16212A';
  c.beginPath(); c.roundRect(0.15, -2.85, 0.55, 0.95, 0.08); c.fill();
  // stripe
  c.fillStyle = '#F5A800'; c.fillRect(0, -1.66, 12, 0.08);
  // rear lights
  c.fillStyle = '#B3261E'; c.beginPath(); c.roundRect(0.02, -1.15, 0.14, 0.3, 0.05); c.fill();
  c.fillStyle = o.hazardOn ? '#FFB300' : '#6B4A00';
  c.beginPath(); c.roundRect(0.02, -1.5, 0.14, 0.22, 0.05); c.fill();
  c.beginPath(); c.roundRect(11.8, -1.5, 0.18, 0.22, 0.05); c.fill();
  // wheels
  for (const wx of [2.3, 9.4]) {
    c.fillStyle = '#0A0C0E'; c.beginPath(); c.arc(wx, -0.5, 0.56, 0, TAU); c.fill();
    c.fillStyle = '#6F767D'; c.beginPath(); c.arc(wx, -0.5, 0.26, 0, TAU); c.fill();
  }
}

/** A roadside pole. Kind 'node' = Sadak Kavach visibility node (design), 'lamp' = street lamp, 'sign' = posted limit sign, 'vms' = message board. */
export function drawPole(c: CanvasRenderingContext2D, kind: 'node' | 'lamp' | 'sign' | 'vms', o: { t: number; alarm?: boolean; text?: string[] }) {
  c.fillStyle = '#3A4148';
  if (kind === 'lamp') {
    c.fillRect(-0.06, -8, 0.12, 8);
    c.fillRect(-0.06, -8, 1.4, 0.1);
    c.fillStyle = '#FFE2A8'; c.beginPath(); c.roundRect(1.0, -7.95, 0.5, 0.16, 0.05); c.fill();
    return;
  }
  if (kind === 'sign') {
    c.fillRect(-0.05, -2.6, 0.1, 2.6);
    c.fillStyle = '#F4F3EF'; c.beginPath(); c.arc(0, -3.0, 0.48, 0, TAU); c.fill();
    c.strokeStyle = '#D7261E'; c.lineWidth = 0.12; c.stroke();
    c.fillStyle = '#111315'; c.font = '800 0.42px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('80', 0, -2.98);
    return;
  }
  if (kind === 'vms') {
    c.fillRect(-0.08, -5.2, 0.16, 5.2);
    c.fillStyle = '#050607'; c.beginPath(); c.roundRect(-2.2, -6.6, 4.4, 1.5, 0.12); c.fill();
    c.strokeStyle = '#3A4148'; c.lineWidth = 0.08; c.stroke();
    const lines = o.text ?? [];
    c.fillStyle = o.alarm ? '#FFB300' : '#5C4A10';
    c.font = '800 0.5px "JetBrains Mono", Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, 0, -6.2 + i * 0.66));
    return;
  }
  // node: slim pole, solar panel, sensor head, blinking LED
  c.fillRect(-0.05, -4.2, 0.1, 4.2);
  c.fillStyle = '#1F3550'; c.save(); c.translate(0, -4.3); c.rotate(-0.35); c.fillRect(-0.45, -0.06, 0.9, 0.1); c.restore();
  c.fillStyle = '#C9CCD0'; c.beginPath(); c.roundRect(-0.18, -3.7, 0.36, 0.5, 0.06); c.fill();
  c.fillStyle = '#111315'; c.beginPath(); c.arc(0.1, -3.45, 0.07, 0, TAU); c.fill();
  const on = o.alarm ? Math.floor(o.t * 4) % 2 === 0 : Math.floor(o.t * 1.2) % 3 === 0;
  c.fillStyle = on ? (o.alarm ? '#FF3B2F' : '#3DB37A') : '#20262B';
  c.beginPath(); c.arc(-0.08, -3.3, 0.05, 0, TAU); c.fill();
}

/** A cow resting on the verge: an original, simple cartoon, slowly flicking its tail. Origin = ground under its body. */
export function drawCow(c: CanvasRenderingContext2D, t: number) {
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(0, 0.02, 1.2, 0.1, 0, 0, TAU); c.fill();
  c.fillStyle = '#E9E4DA';
  c.beginPath(); c.ellipse(0, -0.55, 1.0, 0.42, 0, 0, TAU); c.fill();
  c.fillStyle = '#8B6A4E'; c.beginPath(); c.ellipse(-0.3, -0.7, 0.3, 0.18, 0.4, 0, TAU); c.fill();
  // legs folded
  c.fillStyle = '#D8D2C6'; c.fillRect(-0.7, -0.2, 0.5, 0.18); c.fillRect(0.3, -0.2, 0.5, 0.18);
  // head (bobbing slowly)
  const hb = Math.sin(t * 1.1) * 0.04;
  c.save(); c.translate(1.0, -0.75 + hb);
  c.fillStyle = '#E9E4DA'; c.beginPath(); c.ellipse(0.12, 0, 0.26, 0.2, 0.3, 0, TAU); c.fill();
  c.fillStyle = '#C9A88A'; c.beginPath(); c.ellipse(0.32, 0.08, 0.1, 0.08, 0, 0, TAU); c.fill();
  c.strokeStyle = '#CFC6B4'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(0.0, -0.15); c.quadraticCurveTo(-0.05, -0.32, 0.08, -0.36); c.stroke();
  c.fillStyle = '#111'; c.beginPath(); c.arc(0.18, -0.04, 0.03, 0, TAU); c.fill();
  c.restore();
  // tail
  const sw = Math.sin(t * 2.4) * 0.25;
  c.strokeStyle = '#CFC6B4'; c.lineWidth = 0.04;
  c.beginPath(); c.moveTo(-0.98, -0.62); c.quadraticCurveTo(-1.25, -0.4 + sw * 0.3, -1.2 + sw, -0.1); c.stroke();
}
