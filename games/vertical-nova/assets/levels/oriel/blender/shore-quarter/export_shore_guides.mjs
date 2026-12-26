/** Exact production frames for Oriel's single shoreline market district. */
import { writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { createOrielTrack } from '../../../../../src/levels/oriel/track/model.js';

const track = createOrielTrack();
// The editable district uses its own metre stations 8950..9310. Attach
// the 360 m market frontage to the last gentle sweep before the grid.
const stationOffset = Math.floor(track.length / 5) * 5 - 460 - 8950;
const points = [];
for (let s = 8540 + stationOffset; s <= 9700 + stationOffset; s += 5) {
  const frame = track.sample(s);
  points.push({
    s,
    position: frame.position.toArray(),
    up: frame.up.toArray(),
    right: frame.right.toArray(),
    tangent: frame.tangent.toArray(),
  });
}
await writeFile(
  new URL('./road-guides.json', import.meta.url),
  JSON.stringify({
    geometryVersion: track.geometryVersion,
    stationOffset,
    points,
  }) + '\n',
);
