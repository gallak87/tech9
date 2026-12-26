const { sin, exp, PI } = Math;
const tau = PI * 2;
const unit = (x) => Math.max(0, Math.min(x, 1));

// Print the early reflections into the buffers once at unlock. Shared low
// modes keep the impact centred, with independent turbulence at each ear.
export function blackstartClips(context) {
  const rate = Math.min(16000, context.sampleRate);
  let seed = 9173;
  function clip(seconds, width, cutoff, echo, sample) {
    const count = Math.round(seconds * rate);
    const sound = context.createBuffer(width, count, rate);
    const pole = 1 - exp((-tau * cutoff) / rate);
    for (let channel = 0; channel < width; channel++) {
      const data = sound.getChannelData(channel);
      const delay = Math.round(rate * (echo + channel * 0.023));
      let air = 0,
        wash = 0,
        body = 0;
      for (let i = 0; i < count; i++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        air += pole * (seed / 2147483648 - 1 - air);
        wash += pole * (air - wash);
        body += (640 / rate) * (wash - body);
        const t = i / rate;
        const reflected = i >= delay ? data[i - delay] * 0.23 : 0;
        data[i] =
          Math.min(1, t * 220, (seconds - t) * 7) *
          Math.tanh(sample(t, wash, body) + reflected);
      }
    }
    return sound;
  }

  function strike(t, hz, decay) {
    if (t < 0) return 0;
    const phase = tau * (hz * t + 1.2 * (1 - exp(-42 * t)));
    return (
      unit(t * 280) *
      exp(-decay * t) *
      (sin(phase) + 0.38 * sin(1.84 * phase) + 0.17 * sin(2.71 * phase))
    );
  }

  // The latch takes the load before the second, heavier contact seats.
  const breaker = clip(1.08, 1, 640, 0.096, (t, air, body) => {
    const metal = 0.63 * strike(t, 94, 20) + strike(t - 0.19, 51, 9);
    const shudder = exp(-19 * t) + exp(-14 * Math.abs(t - 0.19));
    return metal + (0.91 * air + 2.4 * body) * shudder;
  });
  const water = clip(3.5, 2, 670, 0.131, (t, air, body) => {
    const head = unit(t * 5) * exp(-0.93 * t);
    const foam = 1 + 0.19 * sin(16 * t + sin(31 * t));
    return 0.49 * strike(t, 47, 6) + head * (1.65 * air * foam + 4.7 * body);
  });
  const rotor = clip(4.2, 1, 350, 0.112, (t, air, body) => {
    // Increasing blade pass frequency and a slower beating shaft bearing.
    const phase = tau * (87 * t - 52 * (1 - exp(-t)));
    const blades = 0.86 + 0.14 * sin(phase / 9);
    const hum = 0.34 * sin(phase) + 0.13 * sin(2.01 * phase);
    const pass = unit(t * 1.24) * exp(-1.46 * Math.max(0, t - 2));
    return pass * (blades * (hum + 0.42 * air) + 1.23 * body);
  });
  const wheels = clip(2.8, 1, 680, 0.079, (t, air, body) => {
    // Two axles per bogie. Unequal spacings distinguish carriage joints
    // from a steady engine beat as the train runs across the gallery.
    const u = t % 0.62;
    const clack = (s) => strike(s, 96, 29) + 0.7 * strike(s - 0.077, 79, 24);
    const rail = clack(u) + 0.88 * clack(u - 0.39);
    const pass = sin((PI * t) / 2.8) ** 2;
    return pass * (rail * (0.65 + air) + 0.71 * air + 2.7 * body);
  });
  const horn = clip(3.3, 2, 320, 0.251, (t, air) => {
    // The deeper horn speaks first. Pressure then sags at the valve,
    // leaving two slightly different returns from the granite quays.
    const tail = Math.max(0, t - 1.76);
    const phase = tau * (t - 0.009 * (1 - exp(-14 * t)) - 0.018 * tail ** 2);
    const reed = (p) => sin(p) + 0.43 * sin(2 * p) + 0.17 * sin(3 * p);
    const low = reed(82.2 * phase + 0.12 * sin(12 * t));
    const swell = unit((t - 0.16) * 5) * reed(109.7 * phase);
    return (
      unit(t * 7) * exp(-4 * tail) * (0.38 * low + 0.24 * swell + 0.18 * air)
    );
  });
  return { breaker, water, rotor, wheels, horn };
}
