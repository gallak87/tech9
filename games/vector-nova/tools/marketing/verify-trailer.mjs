import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    plan: { type: 'string', default: 'marketing/edit-plan.json' },
    movie: { type: 'string' },
  },
});
assert(values.movie, 'Supply --movie <review.mp4>');
const plan = JSON.parse(await readFile(values.plan, 'utf8'));
const { streams, format } = JSON.parse(
  execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_streams',
    '-show_format',
    '-of',
    'json',
    values.movie,
  ]),
);
assert.equal(streams.length, 2);
const [v, a] = streams;
assert.equal(v.codec_name, 'h264');
assert.equal(v.pix_fmt, 'yuv420p');
assert.equal(v.color_space, 'bt709');
assert.equal(v.width + 'x' + v.height, plan.resolution);
assert.equal(v.avg_frame_rate, plan.fps + '/1');
assert.equal(Number(v.nb_frames), plan.frames);
assert.equal(a.codec_name, 'aac');
assert.equal(a.channels, 2);
assert.equal(Number(a.sample_rate), 48000);
for (const stream of streams)
  assert(Math.abs(stream.duration - plan.frames / plan.fps) < 1 / plan.fps);

// Run the complete decoder. The title deliberately holds on the wordmark.
const result = spawnSync(
  'ffmpeg',
  [
    '-hide_banner',
    '-nostats',
    '-xerror',
    '-err_detect',
    'explode',
    '-i',
    values.movie,
    '-vf',
    'blackdetect=d=0.04:pix_th=0.04:pic_th=0.98,freezedetect=n=-47dB:d=0.07',
    '-af',
    'ebur128=peak=true:framelog=verbose',
    '-f',
    'null',
    '-',
  ],
  { encoding: 'utf8' },
);
assert.equal(result.status, 0, result.stderr);
const log = result.stderr;
assert(!log.includes('black_start:'), 'Unexpected black in export');
const stale = Array.from(log.matchAll(/freeze_start: (\S+)/g), (m) =>
  Number(m[1]),
).filter((t) => t * plan.fps < plan.cuts.at(-1).to);
assert.deepEqual(
  stale,
  [],
  'Held frames before the wordmark at ' + stale.join(', '),
);
const peak = Number(log.match(/Peak:\s+([-\d.]+) dBFS/)?.[1]);
const loudness = Number(log.match(/I:\s+([-\d.]+) LUFS/)?.[1]);
assert(Number.isFinite(loudness) && peak < 0, 'Silent or clipped soundtrack');
const digest = createHash('sha256');
for await (const bytes of createReadStream(values.movie)) digest.update(bytes);
console.log({
  frames: plan.frames,
  duration: format.duration,
  bytes: format.size,
  loudness,
  peak,
  sha256: digest.digest('hex'),
});
