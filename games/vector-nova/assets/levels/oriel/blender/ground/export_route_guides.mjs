import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { argv } from 'node:process';
import { URL } from 'node:url';
import { log } from 'node:console';
import { createOrielTrack } from '../../../../../src/levels/oriel/track/model.js';

// Run before both build_ground.py and build_garden_sector.py. The terraced
// shell protects the road shoulders, while the overlaid orchard tests every
// authored vertex against the denser, six-metre centreline.
const track = createOrielTrack();
const ground = [],
  sector = [];
for (let s = 0; s < track.length; s += 6) {
  const frame = track.sample(s);
  const sample = {
    s,
    position: frame.position.toArray(),
    up: frame.up.toArray(),
    right: frame.right.toArray(),
  };
  if (s % 12 === 0) ground.push(sample);
  sector.push({ ...sample, tangent: frame.tangent.toArray() });
}
const { geometryVersion, length, width } = track;
for (const [path, data] of [
  ['./route-guides.json', { habitat: track.habitat, points: ground }],
  ['../garden-sector/route-guides.json', { points: sector }],
]) {
  const target = new URL(path, import.meta.url);
  const bytes =
    JSON.stringify({ geometryVersion, length, width, ...data }) + '\n';
  if (argv.includes('--check')) {
    assert.ok(
      (await readFile(target, 'utf8')) === bytes,
      `Stale guides: ${path}`,
    );
  } else {
    await writeFile(target, bytes);
  }
  log(`${path}: ${data.points.length} samples for ${geometryVersion}`);
}
