// Render the short mechanical voices once. Only gain, pan and playback speed
// need automation during a lap, even if three bumpers fire in quick succession.
const tau = 2 * Math.PI;
export const pitches = {
  spade: 523.25,
  heart: 659.25,
  diamond: 784,
  club: 880,
};

export function createVoices(context) {
  // All partials are below 7.2 kHz. Keep startup work and the noise floor
  // independent of high-rate audio devices.
  const rate = Math.min(context.sampleRate, 24000);
  const buffers = {};
  let seed = 841;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function voice(name, seconds) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    buffers[name] = buffer;
    return buffer.getChannelData(0);
  }

  // A damped mode. The extra pitch at contact relaxes as the material unloads.
  function ring(data, start, hz, level, decay, bend = 0, attack = 0.001) {
    if (hz > rate * 0.48) return;
    const from = Math.round(start * rate);
    const end = Math.min(data.length, from + 8 * decay * rate);
    const fall = Math.exp(-1 / (rate * decay));
    const relax = Math.exp(-3 / (rate * decay));
    let phase = 0;
    for (let i = from; i < end; i++) {
      data[i] +=
        Math.sin(phase) * level * Math.min(1, (i - from) / (attack * rate));
      phase += (tau * (hz + bend)) / rate;
      level *= fall;
      bend *= relax;
    }
  }
  function rush(data, start, level, attack, decay, low, high) {
    let dark = 0,
      bright = 0,
      closed = 0.78;
    const open = Math.exp(-1 / (attack * rate));
    const fall = Math.exp(-1 / (decay * rate));
    const lower = 1 - Math.exp((-tau * low) / rate);
    const upper = 1 - Math.exp((-tau * high) / rate);
    const from = Math.round(start * rate);
    for (let i = from; i < data.length; i++) {
      const t = (i - from) / rate;
      const air = noise();
      dark += (air - dark) * lower * (1 - closed);
      bright += (air - bright) * upper * (1 - closed);
      data[i] += (bright - dark) * level * Math.min(1, t / attack);
      level *= fall;
      closed *= open;
    }
  }

  // Rubber compresses before the plunger makes contact with its brass seat.
  const impact = voice('impact', 0.3);
  ring(impact, 0, 62, 0.215, 0.044, 144);
  ring(impact, 0, 147, 0.08, 0.024, 107);
  rush(impact, 0, 0.26, 0.002, 0.018, 160, 1700);
  rush(impact, 0.008, 0.19, 0.001, 0.005, 750, 6900);
  ring(impact, 0.008, 491, 0.063, 0.031);
  ring(impact, 0.008, 1262, 0.038, 0.053);
  ring(impact, 0.008, 2780, 0.046, 0.016);

  // Staggered modes travel up the spring and back down to the return stop.
  const spring = voice('spring', 0.42);
  for (const [i, hz] of [187, 419, 799, 1350, 2060].entries()) {
    ring(spring, 0.007 * i, hz, 0.065 / (1 + i), 0.075, -0.49 * hz);
    ring(spring, 0.093 - 0.008 * i, hz, 0.035 / (1 + i), 0.051, 0.36 * hz);
  }
  rush(spring, 0.094, 0.088, 0.001, 0.012, 600, 5300);
  const kick = voice('kick', 0.45);
  rush(kick, 0, 0.23, 0.033, 0.088, 75, 1500);
  rush(kick, 0.021, 0.074, 0.046, 0.058, 1500, 6050);
  ring(kick, 0, 143, 0.092, 0.083, -91, 0.019);
  ring(kick, 0.018, 317, 0.036, 0.076, -149, 0.032);

  for (const [suit, hz] of Object.entries(pitches)) {
    const chime = voice(suit, 0.65);
    ring(chime, 0, hz, 0.115, 0.077, 0, 0.004);
    ring(chime, 0, hz * 2.018, 0.05, 0.039);
    ring(chime, 0, hz * 4.21, 0.025, 0.017);
    ring(chime, 0.058, hz * 1.5, 0.075, 0.087, 0, 0.004);
  }
  // A short two-note answer on the second contact. A clean sweep earns
  // a scattering of coins that resolves to a high C.
  for (const [id, notes] of [
    ['accent', [1046.5, 1318.5]],
    ['coins', [1046.5, 1318.5, 1568, 1760, 2093]],
  ]) {
    const reward = voice(id, id === 'accent' ? 0.44 : 0.8);
    notes.forEach((hz, i) => {
      const at = i * 0.054 + i * i * 0.004;
      ring(reward, at, hz, 0.045, i === notes.length - 1 ? 0.082 : 0.039);
      ring(reward, at, hz * 2.32, 0.015, 0.021);
      rush(reward, at, 0.048, 0.001, 0.005, 2600, 7200);
    });
  }

  const clicks = voice('clicks', 0.16);
  ring(clicks, 0, 593, 0.081, 0.021, 74);
  ring(clicks, 0, 1738, 0.061, 0.012);
  ring(clicks, 0.005, 3043, 0.021, 0.022);
  rush(clicks, 0, 0.135, 0.001, 0.004, 1200, 6900);

  // A slow geared bearing under a much finer ceramic rolling contact.
  const motor = voice('motor', 2.5);
  const ball = voice('ball', 2.5);
  let rumble = 0,
    grain = 0,
    chatter = 0;
  // Surface imperfections excite the same ceramic mode as a pocket strike,
  // much more softly, as the ivory ball rolls over the running rails.
  const angle = (tau * 593) / rate;
  const damping = Math.exp((-tau * 56) / rate);
  const resonance = 2 * damping * Math.cos(angle);
  const drive = 0.02 * Math.sin(angle) * Math.sqrt(2 * (1 - damping ** 2));
  let a = 0,
    b = 0;
  for (let i = 0; i < motor.length; i++) {
    const t = (tau * i) / rate;
    const axle = 46 * t + 0.16 * Math.sin(t * 1.2);
    rumble += ((noise() - rumble) * 900) / rate;
    motor[i] =
      0.026 * Math.sin(axle) +
      0.017 * Math.sin(2 * axle) +
      (rumble * 0.095 + 0.011 * Math.sin(7 * axle)) *
        (0.85 + 0.15 * Math.sin(2.8 * t));
    const roughness = noise();
    grain += ((roughness - grain) * 9800) / rate;
    chatter += ((grain - chatter) * 1600) / rate;
    const rolling =
      drive * roughness ** 3 + resonance * a - damping * damping * b;
    b = a;
    a = rolling;
    ball[i] =
      (rolling + (grain - chatter) * 0.061) *
      (0.93 + 0.18 * Math.cos(1.1 * t) + 0.12 * Math.sin(12.7 * t));
  }
  // Continue each texture through its loop boundary with a short overlap.
  for (const data of [motor, ball]) {
    const fade = Math.round(rate * 0.04);
    for (let i = 0; i < fade; i++) {
      const j = data.length - fade + i;
      data[j] += (data[i] - data[j]) * (i / (fade - 1));
    }
  }
  return buffers;
}
