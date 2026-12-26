// Run with Node from the game checkout. Pre-render a single reward voice per
// grade so the race, practice tails and both inspectors use the same master.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const rate = 44100;
const spacing = 0.14;
const tail = 0.56;
const grades = ['good', 'great', 'perfect'];
const notes = [466.164, 698.456, 932.328]; // B♭4, F5, B♭5
const tau = 2 * Math.PI;

function render(hits) {
  const frames = Math.round(rate * (tail + spacing * (hits - 1)));
  const stereo = new Float64Array(frames * 2);

  // A soft mallet excites a rounded glass tone. The initial bright, slightly
  // stretched partials die away before the next strike. The quieter pair
  // around the octave rings across the gap and spreads out in stereo.
  for (let hit = 0; hit < hits; hit++) {
    const hz = notes[hit];
    const pan = [-0.08, 0.1, 0][hit];
    const start = Math.round(hit * spacing * rate);
    const duration = Math.round(tail * rate);
    for (let i = 0; i < duration; i++) {
      const t = i / rate;
      const edge = Math.min(1, (duration - 1 - i) / (rate * 0.035));
      const attack = 1 - Math.exp(-t / 0.0017);
      const phase = tau * hz * t;
      const tap = Math.sin(tau * 176 * t + 3.4 * (1 - Math.exp(-t / 0.005)));
      const body =
        0.31 * tap * Math.exp(-t / 0.019) +
        0.36 * Math.sin(phase * 0.5) * Math.exp(-t / 0.051) +
        Math.sin(phase + 0.48 * Math.exp(-t / 0.011)) * Math.exp(-t / 0.076);
      const glass =
        0.34 * Math.sin(phase * 2.73) * Math.exp(-t / 0.032) +
        0.17 * Math.sin(phase * 5.41) * Math.exp(-t / 0.014);
      const bloom = (1 - Math.exp(-t / 0.012)) * Math.exp(-t / 0.116);
      // Letting the middle note ring under the last strike gives Perfect a wider
      // resolution without another attack.
      const resolution = hit === 2 ? 0.36 * Math.sin(phase * 0.75) * bloom : 0;
      const center = attack * (body + glass + resolution);
      const shimmer = 0.21 * bloom;
      const j = 2 * (start + i);
      stereo[j] +=
        edge * (center * (1 - pan) + shimmer * Math.sin(phase * 1.994));
      stereo[j + 1] +=
        edge * (center * (1 + pan) + shimmer * Math.sin(phase * 2.006));
    }
  }
  return stereo;
}

function wav(samples, gain) {
  const bytes = samples.length * 2;
  const file = Buffer.alloc(44 + bytes);
  file.write('RIFF');
  file.writeUInt32LE(36 + bytes, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(2, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 4, 28);
  file.writeUInt16LE(4, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(bytes, 40);
  samples.forEach((sample, i) => {
    file.writeInt16LE(Math.round(sample * gain * 32767), 44 + i * 2);
  });
  return file;
}

// A common gain keeps the first strike identical on disk. In game the
// existing grade gains give each successive reward a small lift.
const takes = grades.map((_, i) => render(i + 1));
const peak = Math.max(
  ...takes.map((take) => take.reduce((p, v) => Math.max(p, Math.abs(v)), 0)),
);
assert.ok(peak > 0 && Number.isFinite(peak));
for (const [i, grade] of grades.entries()) {
  const url = new URL(
    `../assets/audio/sfx/freestyle-bank-${grade}.wav`,
    import.meta.url,
  );
  await writeFile(url, wav(takes[i], 0.78 / peak));
}
