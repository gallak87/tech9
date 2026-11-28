import { Buffer } from 'node:buffer';
import { log } from 'node:console';
import { writeFile, rename } from 'node:fs/promises';
import { pid } from 'node:process';
import { URL } from 'node:url';

// Offline source for Ionwake. All onsets and delays use the same sixteenth-note
// grid. Synthesis, mixing and encoding are separate from game playback.
const rate = 48_000;
const bpm = 134;
const bars = 64;
const step = 60 / bpm / 4;
const tau = 2 * Math.PI;
const frames = Math.round(bars * 16 * step * rate);
const left = new Float32Array(frames);
const right = new Float32Array(frames);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const sin = (cycles) => Math.sin(tau * cycles);
const ramp = (t, duration) => Math.max(0, Math.min(1, t / duration));
const fade = (t, duration, attack, release) =>
  ramp(t, attack) * ramp(duration - t, release);

function noiseSource(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2 ** 31 - 1;
  };
}

function synth(seconds, sample) {
  return Float32Array.from({ length: Math.round(seconds * rate) }, (_, index) =>
    sample(index / rate),
  );
}

function mix(wave, tick, level, pan = 0) {
  const onset = Math.round(tick * step * rate);
  const l = level * Math.sqrt(1 - pan);
  const r = level * Math.sqrt(1 + pan);
  const end = Math.min(wave.length, frames - onset);
  for (let i = 0; i < end; i++) {
    left[onset + i] += wave[i] * l;
    right[onset + i] += wave[i] * r;
  }
}

function delay(wave, tick, level, pan) {
  mix(wave, tick, level, pan);
  mix(wave, tick + 3, level * 0.31, -0.72);
  mix(wave, tick + 6, level * 0.18, 0.69);
  mix(wave, tick + 9, level * 0.09, -0.48);
}

const kick = synth(0.29, (t) => {
  const pitchSweep = 47 * t + 1.9 * (1 - Math.exp(-t / 0.014));
  const body = Math.tanh(1.4 * (sin(pitchSweep) + 0.13 * sin(2 * pitchSweep)));
  return (
    fade(t, 0.29, 0.002, 0.025) *
    (body * Math.exp(-t / 0.089) + 0.1 * sin(1430 * t) * Math.exp(-t / 0.006))
  );
});

function percussion(seconds, seed, decay, cutoff, metal = 0) {
  const noise = noiseSource(seed);
  let low = 0;
  let band = 0;
  return synth(seconds, (t) => {
    const raw = noise();
    low += cutoff * (raw - low);
    band += 0.63 * (raw - low - band);
    return (
      fade(t, seconds, 0.0015, 0.012) *
      Math.exp(-t / decay) *
      (band +
        metal * (sin(4291 * t) + 0.7 * sin(6839 * t) + 0.5 * sin(8783 * t)))
    );
  });
}

const closedHat = percussion(0.069, 127, 0.018, 0.6, 0.14);
const openHat = percussion(0.19, 199, 0.063, 0.49, 0.1);
const rimNoise = percussion(0.1, 73, 0.026, 0.31);
const rim = synth(
  0.1,
  (t) =>
    rimNoise[Math.floor(t * rate + 0.5)] * 0.53 +
    sin(732 * t) * Math.exp(-t / 0.016) * fade(t, 0.1, 0.001, 0.01) * 0.46,
);
const clapNoise = percussion(0.24, 217, 0.1, 0.17);
const clap = synth(0.24, (t) => {
  const cluster =
    0.27 +
    0.31 * Math.exp(-((t - 0.011) ** 2) / 0.000019) +
    0.38 * Math.exp(-((t - 0.024) ** 2) / 0.000052);
  return (
    clapNoise[Math.floor(t * rate + 0.5)] * cluster +
    0.15 *
      sin(168 * t + 0.35 * (1 - Math.exp(-t / 0.015))) *
      fade(t, 0.24, 0.003, 0.02) *
      Math.exp(-t / 0.037)
  );
});

const colorNoise = noiseSource(113);
let washLow = 0;
let washMid = 0;
const swell = synth(16 * step, (t) => {
  const position = t / (16 * step);
  washLow += (0.04 + 0.3 * position ** 4) * (colorNoise() - washLow);
  washMid += 0.013 * (washLow - washMid);
  return (washLow - washMid) * position ** 2 * ramp(16 * step - t, 0.025);
});
const downwash = percussion(1.45, 902, 0.39, 0.29);

const bassCache = new Map();
function bass(note, length, bright) {
  const key = `${note}/${length}/${bright}`;
  if (!bassCache.has(key)) {
    const frequency = hz(note);
    const seconds = length * step;
    bassCache.set(
      key,
      synth(seconds, (t) => {
        const phase = frequency * t;
        const bite = (bright ? 0.34 : 0.2) * Math.exp(-t / 0.1);
        const core =
          0.74 * sin(phase) +
          0.16 * sin(2 * phase) +
          bite *
            (sin(3 * phase) + 0.51 * sin(5 * phase) + 0.27 * sin(8 * phase));
        return Math.tanh(core) * fade(t, seconds, 0.008, 0.021);
      }),
    );
  }
  return bassCache.get(key);
}

// Two bars per chord. The bass states the roots while the upper voices hold
// the ninths and sevenths across changes, leaving room for the short lead.
const harmony = [
  { root: 38, upper: [57, 60, 64, 65, 69] }, // Dm9
  { root: 34, upper: [57, 60, 62, 65, 69] }, // Bbmaj9
  { root: 41, upper: [55, 57, 60, 65, 67] }, // Fadd9
  { root: 36, upper: [55, 60, 62, 64, 67] }, // Cadd9
];
const alternate = { root: 31, upper: [53, 57, 58, 62, 69] }; // Gm9
const chordAt = (bar) =>
  bar >= 48 && bar % 8 >= 4 && bar % 8 < 6
    ? alternate
    : harmony[Math.floor(bar / 2) % harmony.length];

function pad(chord, tick, level, bright) {
  const seconds = 34 * step;
  for (const [index, note] of chord.upper.entries()) {
    const frequency = hz(note);
    for (const hand of [-1, 1]) {
      const detune = 2 ** ((hand * (3 + index)) / 1200);
      const voice = synth(seconds, (t) => {
        const phase = t * frequency * detune + 0.11 * index;
        const breath = 0.76 + 0.24 * sin(0.28 * t + 0.17 * hand);
        const sheen = bright * (0.48 + 0.52 * ramp(t, seconds - 1));
        const tone =
          sin(phase) +
          0.25 * sin(2 * phase) +
          sheen * (0.4 * sin(3 * phase) + 0.2 * sin(5 * phase));
        const beatPhase = (tick + t / step) % 4;
        const duck = 1 - 0.67 * Math.exp((-beatPhase * step) / 0.1);
        return tone * breath * duck * fade(t, seconds, 0.24, 0.29);
      });
      mix(voice, tick, level, hand * (0.28 + 0.09 * index));
    }
  }
}

const leadCache = new Map();
function lead(note, length, bright) {
  const key = `${note}/${length}/${bright}`;
  if (!leadCache.has(key)) {
    const seconds = length * step;
    const frequency = hz(note);
    leadCache.set(
      key,
      synth(seconds, (t) => {
        const phase = frequency * t + 0.034 * sin(4.8 * t) * ramp(t, 0.22);
        const partials = (bright ? 0.49 : 0.33) * Math.exp(-t / 0.32);
        const tone =
          0.6 * sin(phase + 0.13 * Math.exp(-t / 0.12) * sin(2 * phase)) +
          partials *
            (sin(2 * phase) + 0.67 * sin(3 * phase) + 0.35 * sin(5 * phase));
        return tone * fade(t, seconds, 0.027, 0.12) * Math.exp(-t / 0.74);
      }),
    );
  }
  return leadCache.get(key);
}

// Each phrase has a call, a little space, then a different answer. A handful
// of notes carry through the breakdown into the busier return.
const motif = [
  [
    [0, 69, 4],
    [7, 72, 3],
    [12, 74, 7],
  ],
  [
    [2, 65, 5],
    [10, 64, 3],
    [14, 62, 5],
  ],
  [
    [0, 69, 6],
    [10, 67, 3],
    [14, 65, 5],
  ],
  [
    [4, 67, 3],
    [8, 64, 4],
    [14, 62, 2],
  ],
];

for (let bar = 0; bar < bars; bar++) {
  const tick = bar * 16;
  const breakdown = bar >= 32 && bar < 40;
  const drop = (bar >= 16 && bar < 32) || (bar >= 40 && bar < 56);
  const build = (bar >= 8 && bar < 16) || (bar >= 36 && bar < 40);
  const outro = bar >= 56;
  const chord = chordAt(bar);
  const drive = drop ? 1 : build ? 0.83 : 0.77;

  for (let beat = 0; beat < 4; beat++) {
    const at = tick + 4 * beat;
    // The breakdown keeps a filtered-feeling quarter pulse under the chords.
    mix(kick, at, breakdown ? 0.16 + (bar - 32) * 0.026 : 0.46 * drive);
    if (!breakdown || bar >= 38) {
      const root = beat === 3 && bar % 4 === 3 ? chord.root + 7 : chord.root;
      mix(bass(root, 1.78, drop), at + 2, 0.36 * drive);
      if (drop && (beat === 1 || (beat === 3 && bar % 2 === 0))) {
        mix(bass(chord.root + 12, 0.73, true), at + 1, 0.14);
      }
    }
    if (!breakdown || bar >= 36) {
      mix(
        beat % 2 === 0 && !outro ? openHat : closedHat,
        at + 2,
        drop ? 0.16 : 0.105,
        beat % 2 === 0 ? 0.38 : -0.31,
      );
      if (beat % 2 || drop) mix(closedHat, at, 0.06 * drive, -0.43);
      if (drop && beat % 2 === 0) mix(closedHat, at + 3, 0.078, 0.48);
    }
    if (beat % 2 && (!breakdown || bar >= 38)) mix(clap, at, 0.39 * drive);
  }

  if (bar % 2 === 0) {
    pad(
      chord,
      tick,
      breakdown ? 0.065 : drop ? 0.041 : 0.032,
      drop ? 0.87 : 0.51,
    );
  }
  if (drop || (build && bar < 16)) {
    delay(rim, tick + (bar % 2 ? 11 : 7), drop ? 0.135 : 0.08, 0.38);
    if (bar % 4 === 3) mix(rim, tick + 14, 0.11, -0.57);
  }
  if (drop || (breakdown && bar < 36) || (outro && bar < 60)) {
    const phrasePosition = bar % 8;
    const phraseIndex = Math.floor(phrasePosition / 2);
    const answer = phrasePosition % 2 === 1;
    if (answer === (phraseIndex % 2 === 1)) {
      for (const [position, note, length] of motif[phraseIndex]) {
        const pitch = bar >= 48 && (note === 64 || note === 65) ? 62 : note;
        delay(
          lead(pitch, length, drop),
          tick + position,
          breakdown ? 0.13 : outro ? 0.07 : 0.12,
          answer ? -0.18 : 0.18,
        );
      }
    }
  }

  if ([7, 15, 31, 39, 55].includes(bar)) {
    mix(swell, tick, 0.36, -0.4);
    mix(swell, tick + 1, 0.25, 0.5);
    for (const position of [10, 12, 14, 15])
      mix(
        clap,
        tick + position,
        (position - 8) * 0.026,
        position % 2 ? 0.29 : -0.23,
      );
  }
  if ([0, 16, 32, 40, 56].includes(bar)) {
    mix(downwash, tick, bar === 32 ? 0.22 : 0.3, 0.3);
    mix(downwash, tick + 1, 0.14, -0.47);
  }
}

// Mild saturation rounds off coincident peaks. Match the playlist's listening
// level and leave a short fade ahead of the next track's downbeat.
let peak = 0;
for (let i = 0; i < frames; i++) {
  const envelope = fade(i / rate, frames / rate, 0.004, 0.06);
  left[i] = Math.tanh(left[i] * 1.22) * envelope;
  right[i] = Math.tanh(right[i] * 1.22) * envelope;
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
}
if (!Number.isFinite(peak) || peak < 0.01) throw new Error('Invalid mix');
const gain = (32767 * 10 ** (-3.9 / 20)) / peak;
const bodySize = frames * 4;
const wav = Buffer.allocUnsafe(44 + bodySize);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(bodySize, 40);
for (let i = 0; i < frames; i++) {
  wav.writeInt16LE(Math.round(left[i] * gain), 44 + 4 * i);
  wav.writeInt16LE(Math.round(right[i] * gain), 46 + 4 * i);
}

const output = new URL('ionwake.wav', import.meta.url);
const temporary = new URL(`.ionwake-${pid}.wav`, import.meta.url);
await writeFile(temporary, wav);
await rename(temporary, output);
log(
  `Ionwake: ${bars} bars at ${bpm} BPM, ${(frames / rate).toFixed(2)} seconds`,
);
