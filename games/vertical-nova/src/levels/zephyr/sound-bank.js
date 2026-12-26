// Short cues synthesized on the shared effects context at unlock.
// The two ears share stone and hull transients, with independent water and
// staggered early reflections from the gallery walls.
const { sin, exp, min, max, PI } = Math;
const tau = PI * 2;

export function basilicaClips(context) {
  const rate = min(context.sampleRate, 12000);
  let seed = 70819;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function clip(channels, duration, cutoff, echo, sample) {
    const length = Math.round(rate * duration);
    const buffer = context.createBuffer(channels, length, rate);
    const pole = 1 - exp((-tau * cutoff) / rate);
    for (let ear = 0; ear < channels; ear++) {
      const channel = buffer.getChannelData(ear);
      const delay = Math.round(rate * (echo + ear * 0.017));
      let air = 0,
        mist = 0,
        deep = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        air += pole * (2 * random() - 1 - air);
        mist += pole * (air - mist);
        deep += (570 / rate) * (mist - deep);
        const reflection = i >= delay ? 0.28 * channel[i - delay] : 0;
        const edge = min(1, t * 250, (duration - t) * 8);
        channel[i] = edge * Math.tanh(sample(t, mist, deep) + reflection);
      }
    }
    return buffer;
  }

  function knock(t, hz, decay) {
    if (t < 0) return 0;
    const p = tau * (hz * t + 0.81 * (1 - exp(-41 * t)));
    return min(1, t * 270) * exp(-decay * t) * (sin(p) + 0.26 * sin(1.74 * p));
  }

  const tower = clip(1, 3.15, 470, 0.19, (t, mist, deep) => {
    const shear = 0.72 * knock(t, 59, 9) + knock(t - 0.28, 37, 4);
    const grit = 0.78 + 0.57 * sin(27 * t + 2 * sin(7 * t));
    const slide = min(1, t * 4) * exp(-1.6 * max(0, t - 0.83));
    return shear + slide * (grit * mist + 3.6 * deep);
  });
  const split = clip(1, 1.92, 680, 0.11, (t, mist, deep) => {
    const stones = knock(t, 72, 16) + 0.8 * knock(t - 0.12, 54, 10);
    return stones + min(1, t * 9) * exp(-1.85 * t) * (2.1 * mist + 3.1 * deep);
  });
  const cistern = clip(2, 3.48, 375, 0.24, (t, mist, deep) => {
    const swell = min(1, t * 6) * exp(-0.97 * t);
    const eddy = 1 + 0.32 * sin(14 * t + sin(9 * t));
    return 0.79 * knock(t, 41, 6) + swell * (mist * eddy + 6.3 * deep);
  });
  const vane = clip(1, 0.75, 510, 0.086, (t, mist, deep) => {
    const shoe = knock(t, 98, 24) + 0.82 * knock(t - 0.106, 68, 14);
    return shoe * (0.84 + mist) + (mist + 2 * deep) * exp(-6.7 * t);
  });

  // Seconds after impact, individual rivulets still break up against the hull.
  function splash(heavy) {
    let next, start, hz, force;
    return clip(
      2,
      heavy ? 3.2 : 2.65,
      heavy ? 625 : 490,
      0.073,
      (t, mist, deep) => {
        if (!t || t >= next) {
          start = t;
          next = t + 0.022 + random() ** 2 * (0.06 + 0.07 * t);
          hz = 77 + random() * 118;
          force = 0.1 + random() * 0.2;
        }
        const age = t - start;
        const drop =
          sin(tau * hz * age * (1 + 4 * age)) *
          min(1, age * 360, (next - t) * 360) *
          exp(-70 * age);
        const pressure = heavy
          ? knock(t, 54, 11) + 0.48 * knock(t - 0.071, 39, 8)
          : 0.4 * knock(t, 83, 18);
        const slap = (1.88 * mist + (heavy ? 4.2 : 1.8) * deep) * exp(-4.4 * t);
        return pressure + slap + exp(-0.91 * t) * (0.64 * mist + force * drop);
      },
    );
  }
  return {
    tower,
    split,
    cistern,
    vane,
    veil: splash(false),
    hit: splash(true),
  };
}
