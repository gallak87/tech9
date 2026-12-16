import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { musicTracks } from '../../src/audio/tracks.js';

const rate = 48000;
const samples = rate / 60;
const fade = (x) => Math.max(0, Math.min(1, x));

function decode(path, start, count) {
  // Tab audio starts after the first video frame. Align to the recorder's
  // zero and trim by sample instead of seeking between jittery Opus packets.
  const first = Math.round(start * rate);
  const bytes = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      '-xerror',
      '-i',
      path,
      '-vn',
      '-af',
      'aresample=48000:async=1:first_pts=0,atrim=start_sample=' +
        first +
        ':end_sample=' +
        (first + count),
      '-ac',
      '2',
      '-f',
      'f32le',
      'pipe:1',
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  if (bytes.length < count * 8) throw new Error('Short audio source: ' + path);
  return new Float32Array(bytes.buffer, bytes.byteOffset, count * 2);
}

// Hand-scored transients. A short downward sine chirp, a filtered air pass
// and a stereo metallic tail are independent of the car and device buses.
function accent(mix, { frame, hit = 0, air = 0, ring = 0, tone = 659.25 }) {
  let seed = frame + 427;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  const body = [0, 0],
    hiss = [0, 0];
  let phase = 0;
  for (let j = -rate / 2; j < rate * 1.75; j++) {
    const t = j / rate;
    const index = (frame * samples + j) * 2;
    if (index < 0 || index >= mix.length) continue;
    const envelope = Math.exp(t < 0 ? t * 11 : -t * 9);
    const bass =
      t < 0
        ? 0
        : hit *
          Math.exp(-t * 6.7) *
          Math.sin(2 * Math.PI * (42 * t + 3.5 * (1 - Math.exp(-49 * t))));
    phase += (2 * Math.PI * (80 + 580 * envelope)) / rate;
    for (let c = 0; c < 2; c++) {
      const pan = 0.68 + (c === 0 ? -1 : 1) * 0.31 * Math.tanh(t * 18);
      const n = random();
      body[c] += (n - body[c]) * (0.026 + 0.15 * envelope);
      hiss[c] += (n - hiss[c]) * 0.55;
      const rush =
        air *
        envelope *
        pan *
        (body[c] + 0.29 * hiss[c] + 0.09 * Math.sin(phase));
      const crack = t >= 0 ? hit * (hiss[c] - body[c]) * Math.exp(-t * 73) : 0;
      const shimmer =
        t >= 0
          ? ring *
            Math.exp(-t * 3.35) *
            Math.sin(2 * Math.PI * (tone + c * 1.25) * t) *
            (0.68 + 0.32 * Math.cos(Math.PI * tone * t))
          : 0;
      mix[index + c] += bass + crack + rush + shimmer;
    }
  }
}

// The recording runs a little faster than the catalogue tag. Play the
// additional bass drum and gated octave line on its measured pulse.
function overdub(mix, bpm) {
  const beat = 60 / bpm;
  const tau = 2 * Math.PI;
  const roots = [65.406, 61.735, 82.407, 82.407];
  const riff = [0, 12, 24, 19, 0, 12, 12, 24, 0, 19, 12, 24, 0, 12, 19, 24];
  const eighth = Math.round((beat * rate) / 2);
  const line = new Float32Array(mix.length / 2);
  for (let b = 0; b < 136; b++) {
    if ((b >= 8 && b < 12) || (b >= 46 && b < 51) || (b >= 70 && b < 72))
      continue;
    const start = Math.round(b * beat * rate);
    const root = roots[Math.floor(b / 4) % 4];
    if (b < 72)
      for (let j = 0; j < rate * 0.28; j++) {
        const t = j / rate;
        const drum =
          Math.sin(tau * (52 * t + 3.4 * (1 - Math.exp(-65 * t)))) *
          fade(j / 125) *
          Math.exp(-t * 15) *
          0.33;
        mix[(start + j) * 2] += drum;
        mix[(start + j) * 2 + 1] += drum;
      }
    // The lead drops away for the duel and returns above the final run.
    if (b >= 72 && b < 112) continue;
    for (let k = 0; k < 4; k++) {
      const at = start + Math.round((k * beat * rate) / 4);
      const pitch = root * 2 ** (riff[(b % 4) * 4 + k] / 12);
      const amp = [0.038, 0.068, 0.1, 0.057][k];
      for (let j = 0; j < eighth; j++) {
        const t = j / rate;
        const a = tau * pitch * t;
        const partials =
          Math.sin(a) +
          0.51 * Math.sin(2 * a) +
          0.33 * Math.sin(3 * a) +
          0.14 * Math.sin(5 * a);
        line[at + j] +=
          Math.tanh(1.3 * partials) *
          amp *
          fade(j / 110) *
          Math.exp(-t * 17) *
          fade((eighth - j) / 640);
      }
    }
  }
  for (let i = 0; i < line.length; i++) {
    const echo = i > eighth * 3 ? line[i - eighth * 3] : 0;
    mix[i * 2] += line[i] + echo * 0.22;
    mix[i * 2 + 1] += (i > 420 ? line[i - 420] : 0) + echo * 0.1;
  }
}

export async function score(plan, sources, destination) {
  const { frames, music } = plan;
  const track = musicTracks.find((t) => t.id === music.id);
  if (!track) throw new Error('Unregistered song');
  const count = frames * samples;
  const master = join('assets/levels/halcyon/audio', track.id + '.wav');
  const mix = decode(master, music.sourceOffset, count);
  overdub(mix, music.bpm);
  for (let i = 0; i < count; i++) {
    const frame = i / samples;
    let gain = music.gain;
    for (const [a, b, amount] of music.ducks) {
      const amountIn = fade(Math.min(frame - a + 7, b + 7 - frame) / 7);
      gain *= 1 + (amount - 1) * amountIn;
    }
    mix[2 * i] *= gain;
    mix[2 * i + 1] *= gain;
  }
  for (const cut of plan.cuts) {
    const size = (cut.to - cut.from) * samples;
    const effects = decode(sources.get(cut.shot), cut.source, size);
    for (let i = 0; i < size; i++) {
      const gain = cut.gain * fade(i / 900) * fade((size - i) / 2200);
      const j = (cut.from * samples + i) * 2;
      mix[j] += effects[i * 2] * gain;
      mix[j + 1] += effects[i * 2 + 1] * gain;
    }
  }
  for (const cue of plan.accents) accent(mix, cue);
  for (let i = 0; i < count; i++) {
    const gain = fade(i / 432) * fade((count - i) / (rate * 1.06));
    mix[i * 2] *= gain;
    mix[i * 2 + 1] *= gain;
  }
  await writeFile(destination, mix);
}
