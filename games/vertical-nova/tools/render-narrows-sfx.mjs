// From the game directory, run node tools/render-narrows-sfx.mjs.
// These masters share one stereo mix and one deterministic noise stream.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const rate = 44100;
const base = new URL('../assets/audio/sfx/', import.meta.url);
const { cos, exp, min, max, round, sin, tanh, PI } = Math;
const tau = 2 * PI;
const stereo = (seconds) => new Float32Array(round(rate * seconds) * 2);

// The three project masters use the same canonical 16-bit PCM header.
function master(name) {
  const wav = readFileSync(new URL(name + '.wav', base));
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt32LE(24), rate);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  return wav;
}
const release = master('jump-land');
const touchdown = master('landing-catch');
const turbine = master('slipstream-activate');

function sample(wav, channel, seconds) {
  const frame = seconds * rate;
  const i = Math.floor(frame);
  const start = 44 + i * 4 + channel * 2;
  if (start + 6 > wav.length) return 0;
  const a = wav.readInt16LE(start);
  return (a + (wav.readInt16LE(start + 4) - a) * (frame - i)) / 32768;
}

function save(name, samples) {
  const file = Buffer.alloc(44 + samples.length * 2);
  release.copy(file, 0, 0, 44);
  file.writeUInt32LE(file.length - 8, 4);
  file.writeUInt32LE(file.length - 44, 40);
  // Preserve the relative levels of the approved mix, including overlaps.
  const gain = 10 ** (4.42 / 20);
  samples.forEach((value, i) => {
    const pcm = round(value * gain * 32768);
    assert.ok(Math.abs(pcm) < 32768, name);
    file.writeInt16LE(pcm, 44 + i * 2);
  });
  writeFileSync(new URL('circuits/narrows-' + name + '.wav', base), file);
}

let seed = 4711;
function airBand(low, high) {
  const a = 1 - exp((-tau * low) / rate);
  const b = 1 - exp((-tau * high) / rate);
  let l = 0,
    h = 0;
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const x = seed / 2147483648 - 1;
    l += (x - l) * a;
    h += (x - h) * b;
    return h - l;
  };
}
function ease(x) {
  const t = max(0, min(1, x));
  return t * t * (3 - 2 * t);
}
function edge(t, length, attack, fade) {
  return ease(t / attack) * ease((length - t) / fade);
}
function layer(out, start, length, signal) {
  for (let c = 0; c < 2; c++)
    for (let i = 0; i < length * rate; i++) {
      const t = i / rate;
      out[2 * (i + round(start * rate)) + c] +=
        signal(t, c) * edge(t, length, 0.001, 0.004);
    }
}

function latch(out, start, gain, pan, speed) {
  const band = airBand(700, 6200);
  const grit = airBand(130, 2300);
  layer(out, start, 0.24, (t, c) => {
    const u = t * speed;
    return (
      (1 + pan * (c * 2 - 1)) *
      gain *
      (0.14 * exp(-40 * u) * sin(tau * (118 * u + 0.92 * (1 - exp(-120 * u)))) +
        0.21 * exp(-82 * u) * band() +
        0.08 * exp(-24 * u) * grit() +
        0.038 * exp(-39 * u) * sin(tau * 354 * u + 1.1 * sin(tau * 118 * u)))
    );
  });
}

// Two relay strikes across the stereo field and a short pressure release.
const panel = stereo(0.45);
latch(panel, 0, 0.51, -0.29, 1.22);
latch(panel, 0.12, 0.66, 0.29, 0.89);
const valve = airBand(160, 3400);
const core = airBand(43, 430);
layer(
  panel,
  0,
  0.45,
  (t) =>
    0.09 * valve() * edge(t, 0.43, 0.035, 0.32) * exp(-4 * t) +
    0.09 * core() * edge(t, 0.39, 0.02, 0.24),
);
save('panel', panel);

// A hard breakaway followed by a broad pressure wave crossing the cockpit.
const shift = stereo(0.765);
layer(
  shift,
  0,
  0.41,
  (t, c) => 0.6 * sample(release, c, t * 0.84) * edge(t, 0.38, 0.001, 0.21),
);
const wind = airBand(140, 1800);
const mass = airBand(30, 370);
const steel = airBand(930, 6600);
layer(shift, 0, 0.765, (t, c) => {
  const u = t / 0.74;
  const phase = tau * (50 * t + 46 * t * t + 1.3 * (1 - exp(-28 * t)));
  const pressure = 0.58 * exp(-8 * t) + 0.78 * sin(PI * min(u, 1)) ** 2;
  const passing = 1 + (c * 2 - 1) * 0.57 * sin(tau * u + PI);
  return (
    edge(t, 0.764, 0.005, 0.055) *
    tanh(
      pressure *
        passing *
        (0.27 * wind() +
          0.24 * mass() +
          0.056 * sin(phase + 0.85 * sin(phase * 1.48))) +
        0.017 * steel() * ease((u - 0.63) / 0.35) +
        0.051 * sin(phase) * exp(-7 * t),
    )
  );
});
save('transfer', shift);

const lock = stereo(0.55);
layer(
  lock,
  0,
  0.55,
  (t, c) =>
    0.59 * sample(touchdown, c, 0.028 + t * 0.92) * edge(t, 0.55, 0.006, 0.1) +
    0.185 * sin(tau * (51 * t + 2.1 * (1 - exp(-75 * t)))) * exp(-14 * t) +
    0.203 * valve() * exp(-52 * t),
);
latch(lock, 0.031, 0.39, 0, 0.95);
save('lock', lock);

// Use only the steady airflow inside Slipstream Drive. The live wake supplies
// the envelope. Crossfade the next 20 ms into the head for a gapless loop.
const cycle = 1.36;
const draft = stereo(cycle);
const rumble = airBand(39, 155);
const air = (t, c) =>
  2.22 * sample(turbine, c, 1.03 + 0.93 * t) + 0.17 * rumble() + 0.018 * wind();
// Render through the wrap point on each channel. Its continuation becomes
// the first frame of the crossfade so the seam retains the noise phase.
const wrap = [];
for (let c = 0; c < 2; c++) {
  for (let i = c; i < draft.length; i += 2)
    draft[i] = air((i - c) / (2 * rate), c);
  wrap.push(air(cycle, c));
}
const overlap = round(0.02 * rate);
for (let i = 0; i < overlap; i++) {
  const angle = (PI * i) / (2 * overlap);
  for (let c = 0; c < 2; c++) {
    const j = i * 2 + c;
    const tail = i === 0 ? wrap[c] : air(cycle + i / rate, c);
    draft[j] = cos(angle) * tail + sin(angle) * draft[j];
  }
}
save('draft', draft);
