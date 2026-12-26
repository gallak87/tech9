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
  // Keep startup work and the noise floor independent of high-rate devices.
  const rate = Math.min(context.sampleRate, 24000);
  const buffers = {};
  let seed = 841;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 2147483648 - 1;
  }
  function voice(name, seconds) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    buffers[name] = buffer;
    return buffer.getChannelData(0);
  }
  function scale(data, gain) {
    for (let i = 0; i < data.length; i++) data[i] *= gain;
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

  // Leave the bell in front of the recoil, especially in a fast chain.
  scale(impact, 0.84);
  scale(spring, 0.67);
  scale(kick, 0.31);

  // A solenoid strikes a brass bar, then retracts against its bracket.
  seed = 841;
  function bell(data, at, hz, level, decay) {
    rush(data, at, 0.125 * level, 0.0004, 0.006, 920, 6200);
    ring(data, at, 367, 0.062 * level, 0.009, 188, 0.00035);
    ring(data, at + 0.001, 1126, 0.037 * level, 0.008, 93, 0.0006);
    ring(data, at + 0.001, hz, 0.085 * level, decay, 0, 0.0008);
    ring(data, at + 0.002, hz * 1.007, 0.021 * level, decay * 0.68, 0, 0.0006);
    ring(data, at + 0.001, hz * 2.01, 0.042 * level, decay * 0.68);
    ring(data, at + 0.001, hz * 2.748, 0.038 * level, decay * 0.42);
    ring(data, at, hz * 5.32, 0.022 * level, decay * 0.18);
    ring(data, at, hz * 6.75, 0.014 * level, decay * 0.11);
    rush(data, at + 0.037, 0.063 * level, 0.00025, 0.004, 710, 3800);
    ring(data, at + 0.037, 589, 0.028 * level, 0.009, 99);
  }

  // The cabinet and coin tray have their own rattle and a short, fixed
  // pitch bend at contact. A zero frequency gives just the dry clack.
  let rattleSeed = 851;
  function rattle() {
    rattleSeed = (rattleSeed * 16807) % 2147483647;
    return rattleSeed / 1073741824 - 1;
  }
  function strike(data, at, hz, level, decay, bend = 0) {
    if (hz > rate * 0.48) return;
    const from = Math.round(at * rate);
    // Run the rattle through the full buffer so later strikes stay in sequence.
    const end = hz
      ? Math.min(data.length, from + 18 * decay * rate)
      : data.length;
    const fall = Math.exp(-1 / (rate * decay));
    const relax = Math.exp(-1 / (rate * 0.006));
    let phase = 0;
    for (let i = from; i < end; i++) {
      const attack = Math.min(1, (i - from) / (rate * 0.0008));
      const release = Math.min(1, (data.length - i) / (rate * 0.024));
      phase += (tau * (hz + bend)) / rate;
      data[i] += level * attack * release * (hz ? Math.sin(phase) : rattle());
      level *= fall;
      bend *= relax;
    }
  }
  for (const [suit, hz] of Object.entries(pitches)) {
    const chime = voice(suit, 0.65);
    bell(chime, 0, hz, 1, 0.116);
    strike(chime, 0, 2 * hz, 0.059, 0.127);
    strike(chime, 0.001, 2.012 * hz, 0.022, 0.14);
    strike(chime, 0, 3.96 * hz, 0.026, 0.062);
    strike(chime, 0, 1.001 * hz, 0.019, 0.107);
    strike(chime, 0.001, 6.1 * hz, 0.015, 0.041);
    strike(chime, 0, 312, 0.095, 0.015, 132);
    strike(chime, 0.071, 0, 0.043, 0.004);
    strike(chime, 0.071, 435, 0.031, 0.011, 156);
  }

  const accent = voice('accent', 0.44);
  bell(accent, 0, 1046.5, 0.5, 0.034);
  bell(accent, 0.091, 1318.5, 0.62, 0.065);

  // A clean sweep showers coins into the tray under a rising five-note answer.
  const coins = voice('coins', 0.8);
  for (const [at, hz, level] of [
    [0, 1860, 0.95],
    [0.019, 2927, 0.48],
    [0.076, 2484, 0.79],
    [0.088, 2220, 0.45],
    [0.131, 2088, 0.68],
    [0.168, 3074, 0.67],
    [0.205, 2244, 0.78],
    [0.219, 2068, 0.44],
    [0.243, 2774, 0.56],
    [0.318, 2240, 0.38],
    [0.362, 2373, 0.27],
    [0.454, 2710, 0.16],
  ]) {
    rush(coins, at, 0.068 * level, 0.0004, 0.007, 1450, 6900);
    ring(coins, at, hz, 0.029 * level, 0.019, 76, 0.0004);
    ring(coins, at, hz * 1.62, 0.02 * level, 0.012, 42, 0.0005);
    ring(coins, at, hz * 2.38, 0.018 * level, 0.016, 83, 0.0005);
    ring(coins, at, 448, 0.038 * level, 0.013, 207, 0.0005);
  }
  for (const [at, hz, level, decay] of [
    [0, 1046.5, 0.35, 0.042],
    [0.08, 1318.5, 0.29, 0.041],
    [0.134, 1568, 0.34, 0.041],
    [0.171, 1760, 0.31, 0.03],
    [0.255, 2093, 0.52, 0.098],
  ]) {
    bell(coins, at, hz, level, decay);
  }
  for (const [at, level] of [
    [0.004, 0.75],
    [0.053, 1],
    [0.108, 0.58],
    [0.148, 0.49],
    [0.18, 0.53],
    [0.223, 0.33],
    [0.302, 0.32],
    [0.348, 0.22],
    [0.415, 0.18],
  ]) {
    const hz = 480 + 90 * rattle();
    strike(coins, at, hz, 0.057 * level, 0.013, 142);
    strike(coins, at, hz * 2.56, 0.036 * level, 0.02, 87);
    strike(coins, at, hz * 6.84, 0.024 * level, 0.019, 71);
    strike(coins, at, 0, 0.039 * level, 0.008);
  }
  strike(coins, 0.256, 1046.5, 0.031, 0.099);
  strike(coins, 0.256, 2093, 0.014, 0.127);

  // Preserve the wheel's noise sequence independently of the bumper mix.
  seed = 1735695281;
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
