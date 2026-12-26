// Short, deterministic mono voices. The bell and horn include the quieter
// return from the opposite seawall, so no convolver runs during a race.
const tau = 2 * Math.PI;
const sin = Math.sin;
const unit = (v) => Math.min(1, Math.max(0, v));

export function createHarbourSounds(context) {
  const rate = Math.min(context.sampleRate, 24000);
  let seed = 7121;
  function noise() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }

  function shot(seconds, sound, echo) {
    const buffer = context.createBuffer(1, Math.round(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    const delay = Math.round(rate * echo);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const reflection = i < delay ? 0 : 0.26 * data[i - delay];
      data[i] = (sound(t) + reflection) * unit((seconds - t) * 16);
    }
    return buffer;
  }

  // A bronze bridge bell has a low hum and a sharp minor third above its
  // principal. Slight detuning of the two lips lets the ring beat slowly.
  const bell = shot(
    1.15,
    (t) => {
      const p = tau * 698.46 * t;
      return (
        unit(t * 560) *
        (0.045 * sin(p * 0.501) * Math.exp(-5 * t) +
          (0.102 * sin(p) + 0.058 * sin(p * 1.004)) * Math.exp(-4.3 * t) +
          0.056 * sin(p * 1.195) * Math.exp(-9 * t) +
          0.075 * sin(p * 2.053) * Math.exp(-12 * t) +
          0.048 * sin(p * 2.694) * Math.exp(-23 * t) +
          0.098 * noise() * Math.exp(-280 * t))
      );
    },
    0.093,
  );

  // Offset the entry of the liner's two air horns. Pressure climbs before
  // the fifth speaks, then both pitch down slightly as the valves shut.
  let breath = 0;
  const horn = shot(
    2.12,
    (t) => {
      breath += 0.23 * (noise() - breath);
      const close = Math.max(0, t - 1.08);
      const p =
        tau * (t - 0.003 * (1 - Math.exp(-19 * t)) - 0.019 * close * close);
      const low = p * 87.31 + 0.068 * sin(15 * t);
      const high = p * 130.55 + 0.05 * sin(19 * t);
      const body =
        0.136 * sin(low) +
        0.069 * sin(2 * low) +
        0.047 * sin(3 * low) +
        0.026 * sin(5 * low);
      const reply =
        0.082 * sin(high) + 0.042 * sin(2 * high) + 0.019 * sin(4 * high);
      return (
        unit(t * 11) *
        Math.exp(-6.6 * close) *
        (body + unit((t - 0.074) * 9) * reply + 0.046 * breath)
      );
    },
    0.184,
  );

  // Cross-fade the final 64 ms into the head. Looping begins *after*
  // that head, preserving the pressure hiss and the motor's phase.
  function bed(sound) {
    const buffer = context.createBuffer(1, Math.round(rate * 1.064), rate);
    const data = buffer.getChannelData(0);
    let bass = 0,
      mid = 0,
      air = 0;
    for (let i = 0; i < data.length; i++) {
      const n = noise();
      bass += (n - bass) * (230 / rate);
      mid += (n - mid) * (2240 / rate);
      air += (n - air) * (7540 / rate);
      const dry = sound((tau * i) / rate, mid - bass, air - mid);
      const mix = unit((i - rate) / (data.length - rate));
      data[i] = mix ? dry + mix * (data[i - rate] - dry) : dry;
    }
    return buffer;
  }

  const hydraulics = bed((p, rumble, hiss) => {
    const rotor = 71 * p + 0.14 * sin(3 * p);
    const pump =
      0.072 * sin(rotor) + 0.047 * sin(2 * rotor) + 0.036 * sin(7 * rotor);
    return pump + 0.21 * rumble + hiss * (0.17 + 0.054 * sin(13 * p));
  });
  const gallery = bed((p, rumble, hiss) => {
    // Seams in the covered lane pass in time with road speed.
    const seams = (0.5 + 0.5 * sin(9 * p)) ** 4;
    return (
      (0.56 * rumble + 0.11 * hiss) * (0.68 + 0.42 * seams) +
      seams * (0.084 * sin(86 * p) + 0.049 * sin(174 * p))
    );
  });
  return { bell, horn, hydraulics, gallery };
}
