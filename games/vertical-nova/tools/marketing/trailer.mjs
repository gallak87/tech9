import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { score } from './mix.mjs';

const width = 1600,
  height = 900,
  fps = 60;
const frameBytes = (width * height * 3) / 2;
const wipeFrames = 12;
const ff = ['-v', 'error', '-nostdin', '-xerror'];
const { values } = parseArgs({
  options: {
    sources: { type: 'string' },
    plan: { type: 'string', default: 'marketing/edit-plan.json' },
    output: { type: 'string' },
  },
});
assert(
  values.sources && values.output,
  'Supply --sources <take directory> --output <new.mp4>',
);
const output = resolve(values.output);
assert(!existsSync(output), 'Choose a new render path: ' + output);
const plan = JSON.parse(await readFile(values.plan, 'utf8'));
assert.equal(plan.resolution, '1600x900');
assert.equal(plan.fps, fps);
assert.equal(plan.frames - plan.cuts.at(-1).to, 240);
const inputs = new Map(
  plan.captureShots.map((s) => [s.id, join(values.sources, s.id + '.webm')]),
);
for (const mode of plan.modes)
  inputs.set(mode.id, join(values.sources, mode.id + '.webm'));
inputs.set('wordmark', join(values.sources, 'endcard.mp4'));
for (const file of inputs.values()) {
  const dimensions = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=s=x:p=0',
      file,
    ],
    { encoding: 'utf8' },
  ).trim();
  assert.equal(
    dimensions,
    plan.resolution,
    'Unexpected source dimensions for ' + file,
  );
}
const cuts = [
  ...plan.cuts,
  { shot: 'wordmark', source: 0, from: plan.frames - 240, to: plan.frames },
];
for (const [i, c] of cuts.entries()) {
  assert.equal(
    c.from,
    i ? cuts[i - 1].to : 0,
    'Gap or overlap before ' + c.shot,
  );
  assert(
    Number.isInteger(c.to) &&
      c.to > c.from &&
      c.source >= 0 &&
      inputs.has(c.shot),
  );
  if (c.wipe) assert(i && c.to - c.from >= wipeFrames && !c.panels);
  if (c.panels)
    assert(c.panels.length === 2 && c.panels.every((p) => inputs.has(p.shot)));
}

// Decode only the current edit and its outgoing handle. Conform by media
// timestamps, not WebM packet indices (the capture is variable frame rate).
async function* decode(cue, length) {
  const start = Math.round(cue.source * fps);
  const decoder = spawn(
    'ffmpeg',
    [
      ...ff,
      '-threads',
      '3',
      '-i',
      inputs.get(cue.shot),
      '-vf',
      'fps=60:start_time=0,trim=start_frame=' +
        start +
        ':end_frame=' +
        (start + length),
      '-an',
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'yuv420p',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const done = once(decoder, 'close');
  let count = 0,
    offset = 0,
    frame;
  try {
    for await (const chunk of decoder.stdout) {
      for (let i = 0; i < chunk.length;) {
        if (!offset) frame = Buffer.allocUnsafe(frameBytes);
        const size = Math.min(frameBytes - offset, chunk.length - i);
        chunk.copy(frame, offset, i, i + size);
        i += size;
        offset += size;
        if (offset === frameBytes) {
          count++;
          yield frame;
          offset = 0;
        }
      }
    }
    assert.equal((await done)[0], 0, 'Decode failed for ' + cue.shot);
    assert.equal(
      count,
      length,
      'Short take or incorrect resolution for ' + cue.shot,
    );
    assert.equal(offset, 0);
  } finally {
    if (decoder.exitCode === null) decoder.kill();
  }
}

const red = [55, 107, 213],
  white = [222, 128, 128],
  slate = [27, 128, 128];
function paint(frame, layer, line, start, end, colour, w) {
  const clamp = (x) => Math.max(0, Math.min(w, Math.round(x)));
  frame.fill(colour[layer], line + clamp(start), line + clamp(end));
}

// Draw on the luma and two subsampled chroma planes. Match the angle of
// the game's twin slashes. Every panel shows a different live camera.
function composite(frame, step, previous, left, right) {
  let offset = 0;
  for (let plane = 0; plane < 3; plane++) {
    const q = plane ? 2 : 1,
      w = width / q,
      h = height / q;
    for (let y = 0; y < h; y++, offset += w) {
      const slant = (h / 2 - y) * 0.32;
      if (previous) {
        const edge = Math.round(
          slant + ((step / (wipeFrames - 1)) * 2180 - 290) / q,
        );
        const seam = Math.max(0, Math.min(w, edge));
        previous.copy(frame, offset + seam, offset + seam, offset + w);
        paint(frame, plane, offset, edge - 62 / q, edge - 48 / q, white, w);
        paint(frame, plane, offset, edge - 39 / q, edge + 33 / q, red, w);
      } else {
        const enter = (f) => 1 - Math.min(1, Math.max(0, 1 - f / 13)) ** 3;
        const a = Math.round(slant + (-165 + 699 * enter(step - 24)) / q);
        const b = Math.round(slant + (1765 - 699 * enter(step - 51)) / q);
        const shift = Math.round(533 / q);
        if (a > 0)
          left.copy(
            frame,
            offset,
            offset + shift,
            offset + shift + Math.min(a, w - shift),
          );
        if (b < w)
          right.copy(
            frame,
            offset + Math.max(b, shift),
            offset + Math.max(0, b - shift),
            offset + w - shift,
          );
        for (const x of [a, b]) {
          paint(frame, plane, offset, x - 8 / q, x + 8 / q, slate, w);
          paint(frame, plane, offset, x - 3 / q, x + 3 / q, red, w);
        }
      }
    }
  }
}

async function picture(file) {
  const encoder = spawn(
    'ffmpeg',
    [
      ...ff,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'yuv420p',
      '-s',
      '1600x900',
      '-r',
      '60',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-maxrate',
      '11200k',
      '-bufsize',
      '16000k',
      '-colorspace',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_primaries',
      'bt709',
      file,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(encoder, 'close');
  let handle = [];
  try {
    for (const [i, cut] of cuts.entries()) {
      console.log('Frame', cut.from, cut.shot);
      const count = cut.to - cut.from;
      const extra = cuts[i + 1]?.wipe ? wipeFrames : 0;
      const panels = (cut.panels ?? []).map((p) => decode(p, count));
      let step = 0;
      const incoming = handle;
      handle = [];
      for await (const frame of decode(cut, count + extra)) {
        if (step >= count) {
          handle.push(frame);
          continue;
        }
        if (step < incoming.length) composite(frame, step, incoming[step]);
        if (panels.length) {
          const [a, b] = await Promise.all(panels.map((p) => p.next()));
          composite(frame, step, null, a.value, b.value);
        }
        if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain');
        step++;
      }
      for (const panel of panels) assert((await panel.next()).done);
    }
    encoder.stdin.end();
    assert.equal((await done)[0], 0, 'Picture encode failed');
  } finally {
    if (encoder.exitCode === null) encoder.kill();
  }
}

const tmp = await mkdtemp(join(values.sources, 'render-'));
try {
  const video = join(tmp, 'picture.mp4'),
    audio = join(tmp, 'mix.f32le');
  await score(plan, inputs, audio);
  await picture(video);
  execFileSync(
    'ffmpeg',
    [
      ...ff,
      '-n',
      '-i',
      video,
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-i',
      audio,
      '-c:v',
      'copy',
      '-af',
      'alimiter=limit=0.79:attack=5:release=80:level=false:latency=true',
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-movflags',
      '+faststart',
      output,
    ],
    { stdio: 'inherit' },
  );
} finally {
  await rm(tmp, { recursive: true, force: true });
}
