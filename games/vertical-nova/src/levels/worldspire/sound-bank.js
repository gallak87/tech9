const { min, exp, sin, PI, tanh } = Math;
const tau = 2 * PI;

// Stereo stone, chamber reflections and the enclosed-air bed are rendered
// once at unlock. Short staggered echoes give the wall a sense of depth.
export function chamberClips(context) {
  const rate = min(16000, context.sampleRate);
  let seed = 352913;
  function clip(seconds, cutoff, reflection, sample, loop = false) {
    const count = Math.round(seconds * rate);
    const buffer = context.createBuffer(2, count, rate);
    const pole = 1 - exp((-tau * cutoff) / rate);
    // Crossfade an extra slice over the head of the continuous bed.
    const overlap = loop ? Math.round(rate * 0.34) : 0;
    for (let ear = 0; ear < 2; ear++) {
      const out = buffer.getChannelData(ear);
      const delay = Math.round(rate * (reflection + 0.029 * ear));
      let grain = 0,
        air = 0,
        body = 0;
      for (let i = 0; i < count + overlap; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        grain += pole * (seed / 2147483648 - 1 - grain);
        air += pole * (grain - air);
        body += (520 / rate) * (air - body);
        const t = i / rate;
        const echo = i < delay ? 0 : out[(i - delay) % count] * 0.31;
        const value = tanh(sample(t, air, body) + echo);
        if (i >= count) {
          const j = i - count;
          out[j] += (value - out[j]) * (1 - j / overlap);
        } else
          out[i] = loop ? value : value * min(1, t * 120, (seconds - t) * 6);
      }
    }
    return buffer;
  }

  function crack(t, hz, drag) {
    if (t < 0) return 0;
    const bend = hz * tau * t + 7 * (1 - exp(-t * 29));
    return (
      min(1, t * 140) * exp(-drag * t) * (sin(bend) + 0.35 * sin(bend * 1.67))
    );
  }

  const split = clip(1.88, 610, 0.104, (t, air, body) => {
    const shock = 0.66 * crack(t, 71, 13) + 0.88 * crack(t - 0.18, 43, 7);
    const grit = 1 + 0.42 * sin(49 * t + 2.6 * sin(13 * t));
    const slide = min(1, t * 6) * exp(-2.7 * t);
    return shock + slide * (2 * grit * air + 3.1 * body);
  });
  const pressure = clip(3.64, 315, 0.245, (t, air, body) => {
    const swelling = min(1, t * 2.4) * exp(-1.04 * t);
    const modes = 0.36 * sin(tau * 44 * t) + 0.25 * sin(tau * 46.7 * t);
    return swelling * (modes + 0.68 * air + 4.9 * body);
  });
  const throat = clip(
    4.6,
    270,
    0.174,
    (t, air, body) =>
      (1 + 0.23 * sin(8.2 * t + sin(3.7 * t))) * (0.83 * air + 2.54 * body),
    true,
  );
  return { split, pressure, throat };
}
