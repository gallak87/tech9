import { createNacreThunderBuffer } from '../../../audio/nacre-thunder.js';

const turn = Math.PI * 2;
const { sin, exp, min, max, abs } = Math;

// Build once at unlock, outside the frame loop. The procedural layers have
// little above 6 kHz. Keep the decoded recordings at their native rates.
export function createPrairieSounds(context) {
  const rate = min(context.sampleRate, 24000);
  let seed = 71;
  function render(duration, wave) {
    const n = Math.round(rate * duration);
    const buffer = context.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const edge = min(1, i / (rate * 0.004), (n - i) / (rate * 0.009));
      data[i] = wave(i / rate, seed / 2147483648 - 1) * edge;
      peak = max(peak, abs(data[i]));
    }
    for (let i = 0; i < n; i++) data[i] *= 0.82 / peak;
    return buffer;
  }
  function lowpass(hz) {
    let last = 0;
    const response = 1 - exp((-turn * hz) / rate);
    return (v) => (last += (v - last) * response);
  }

  // Keep the upwind hiss distinct from the funnel. Its deep flutter is
  // deliberately centred, with the faster air circulating around it.
  const bass = lowpass(115),
    treble = lowpass(1640);
  const gust = render(3, (_, v) => bass(v) * 2.7 + treble(v) * 0.33);
  const body = lowpass(104),
    floor = lowpass(26);
  const pressure = render(3.8, (t, v) => {
    const air = body(v) - floor(v);
    const throb = 0.8 + 0.13 * sin(19 * t + sin(t * 5)) + 0.1 * sin(8 * t);
    return (air + 0.034 * sin(turn * 51 * t + 2.7 * sin(t * 7))) * throb;
  });
  const broad = lowpass(2700),
    mid = lowpass(360);
  const swirl = render(
    3.3,
    (t, v) =>
      (broad(v) - mid(v)) * (0.78 + 0.22 * sin(11 * t + 2 * sin(3 * t))),
  );

  // Two bogies per car. Stagger the joint hits and leave a short resonant
  // tail on each axle. The live playback rate follows the closing speed.
  const rails = lowpass(940);
  const clatter = render(1.76, (t, v) => {
    const car = t % 0.88;
    const u = car < 0.626 ? car : car - 0.626;
    const hit = u < 0.083 ? u : u - 0.083;
    const joint = (v + 2.5 * rails(v)) * exp(-60 * hit);
    const ring = sin(turn * hit * 783) + sin(turn * hit * 1482) * 0.6;
    const wheel = sin(turn * hit * 114) + 0.37 * ring;
    return (joint + wheel * exp(-24 * hit)) * (car < 0.626 ? 1 : 0.77);
  });

  // A breathy five-bell freight chord. The reeds come up to pressure at
  // different rates, waver independently, then sag as the valve closes.
  const reeds = [233.4, 277, 311.6, 369, 465.1];
  const breath = lowpass(1300);
  const horn = render(2.1, (t, v) => {
    let sound = 0.38 * breath(v);
    const drop = max(0, t - 1.26);
    for (let k = 0; k < reeds.length; k++) {
      const rise = 1 - exp(-t * (20 + 3 * k));
      const time = t - 0.003 * rise - 0.014 * drop ** 2;
      const phase = turn * reeds[k] * time + 0.19 * sin(t * (17 + k));
      const tone = sin(phase) + 0.39 * sin(2 * phase) + 0.16 * sin(3 * phase);
      sound += (tone * rise * exp(-drop * (6 + k))) / (1 + 0.32 * k);
    }
    return sound * (0.89 + 0.1 * sin(t * 7)) * exp(-drop * 1.4);
  });

  // Scattered impacts, the softer wood beneath a roof panel, then the
  // pitched whip of successive spans of taut wire losing tension.
  const splinters = lowpass(640);
  const debris = render(1.22, (t, v) => {
    const u = t % 0.38;
    const hit = u < 0.066 ? u : u < 0.23 ? u - 0.066 : u - 0.23;
    const clink = sin(turn * hit * (1304 - 135 * t)) * exp(-hit * 34);
    return (clink * 0.4 + (v + splinters(v)) * exp(-hit * 58)) * exp(-t * 1.7);
  });
  const timber = lowpass(560);
  const roof = render(2.55, (t, v) => {
    const u = t < 0.38 ? t : (t - 0.38) % 0.27;
    const ring = sin(turn * u * (284 - 52 * t)) + 0.45 * sin(turn * u * 739);
    const tear = exp(-u * 18) * (0.67 + 0.33 * sin(235 * u));
    return (
      (0.32 * ring * exp(-u * 7) + (4 * timber(v) + v) * tear) * exp(-0.94 * t)
    );
  });
  const wood = lowpass(465);
  const pole = render(2.48, (t, v) => {
    const k = min(4, Math.floor(t / 0.274));
    const u = t - k * 0.274;
    const twang = turn * (105 * u + (52 + 9 * k) * (1 - exp(-12 * u)));
    const snap = (v + wood(v) * 4) * exp(-41 * u);
    return (
      (snap + 0.24 * (sin(twang) + 0.46 * sin(2.11 * twang)) * exp(-10 * u)) *
      (1 - 0.085 * k)
    );
  });
  return {
    gust,
    pressure,
    swirl,
    clatter,
    horn,
    debris,
    roof,
    pole,
    thunder: createNacreThunderBuffer(context),
  };
}
