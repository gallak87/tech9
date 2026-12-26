// At 140 BPM the trophy lands on beat two and the license stamps on beat four.
// Render one short stereo cue for the dialog, including its echoes and decay.
// A menu-only replay doesn't need to boot the race audio graph or sample bank.
const beat = 60 / 140;
const rate = 32000;
const tau = 2 * Math.PI;
function championFanfare() {
  const length = 4 * rate;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  function voice(start, seconds, gain, pan, sample) {
    const from = Math.round(start * beat * rate);
    const end = Math.min(length, from + Math.round(seconds * rate));
    for (let i = from; i < end; i++) {
      const t = (i - from) / rate;
      const value =
        gain * sample(t) * Math.min(1, t * 160, (end - i) / (0.05 * rate));
      left[i] += value * (1 - pan);
      right[i] += value * (1 + pan);
    }
  }
  // A glassy answer to the grid's D–F#–A–D, with alternating stereo echoes.
  function chime(at, pitch, level, pan) {
    const omega = tau * 440 * 2 ** ((pitch - 69) / 12);
    voice(
      at,
      1.3,
      level,
      pan,
      (t) =>
        Math.sin(omega * t + Math.exp(-12 * t) * Math.sin(2.01 * omega * t)) *
        Math.exp(-5 * t),
    );
  }
  [74, 78, 81, 86].forEach((pitch, i) =>
    chime(i * 0.5, pitch, 0.14, i % 2 ? 0.25 : -0.25),
  );
  [83, 81, 85, 88, 90, 86, 81, 86].forEach((pitch, i) =>
    chime(2 + i * 0.5, pitch, i === 4 ? 0.22 : 0.14, i % 2 ? -0.35 : 0.35),
  );

  // Short brass stabs resolve into a sustained D major ninth. A fast downward
  // pitch sweep under each chord gives the confetti cannons some weight.
  for (const [at, notes] of [
    [2, [43, 55, 59, 62, 69]],
    [3, [45, 57, 61, 64, 69]],
    [4, [38, 50, 57, 62, 66, 69, 76]],
  ]) {
    const last = at === 4;
    voice(
      at,
      0.48,
      0.55,
      0,
      (t) =>
        Math.sin(tau * (54 * t + 3.6 * (1 - Math.exp(-43 * t)))) *
        Math.exp(-9 * t),
    );
    notes.forEach((pitch, i) => {
      const omega = tau * 440 * 2 ** ((pitch - 69) / 12);
      const pan = i ? (i % 2 ? -0.28 : 0.28) : 0;
      voice(at, last ? 2 : 0.45, i === 0 ? 0.28 : 0.115, pan, (t) => {
        const phase = omega * t;
        const tone =
          Math.sin(phase) +
          0.4 * Math.sin(phase * 2.006) +
          0.18 * Math.sin(phase * 3);
        return tone * Math.min(t * 36, 1) * Math.exp(-(last ? 2.25 : 5.5) * t);
      });
    });
  }

  // A rising rush of air breaks into a bright spray on each downbeat.
  for (const channel of [left, right]) {
    let previous = 0;
    const delay = Math.round(rate * beat * (channel === left ? 0.75 : 0.5));
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const noise = Math.random() - 0.5;
      const rise = Math.min(1, t / (2 * beat));
      const spray =
        t < 2 * beat
          ? 0.1 * rise ** 3
          : 0.21 * Math.exp(-5 * (t - (t < 4 * beat ? 2 : 4) * beat));
      const echo = i < delay ? 0 : 0.19 * channel[i - delay];
      channel[i] =
        Math.tanh(channel[i] + (noise - previous) * spray + echo) *
        Math.min(1, (length - i) / (rate * 0.24));
      previous = noise;
    }
  }
  return [left, right];
}

// Keep synthesis off the animation thread. The dialog reuses this one render.
const channels = championFanfare();
self.postMessage(
  { channels, rate },
  channels.map((channel) => channel.buffer),
);
