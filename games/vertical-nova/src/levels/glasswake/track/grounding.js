import * as T from 'three';
import { framePoint } from '../../../track/frames.js';

const down = new T.Vector3(0, -1, 0);
const gridSize = 96;
const cell = (x) => Math.floor(x / gridSize);
const key = (x, z) => x * 65536 + z;
const contacts = new WeakMap();

// Bin the sparsely spaced foundation probes rather than building another
// triangle index for the whole nucleus. A probe can hit multiple shelves.
function probe(anchors, geometry) {
  const grid = new Map();
  for (const a of anchors) {
    const end = a.ray.at(a.limit, new T.Vector3());
    for (
      let x = cell(Math.min(a.head.x, end.x));
      x <= cell(Math.max(a.head.x, end.x));
      x++
    )
      for (
        let z = cell(Math.min(a.head.z, end.z));
        z <= cell(Math.max(a.head.z, end.z));
        z++
      ) {
        const k = key(x, z);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(a);
      }
  }
  const { position } = geometry.attributes,
    index = geometry.index.array;
  const tri = new T.Triangle(),
    point = new T.Vector3();
  const { a, b, c } = tri;
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(position, index[i]);
    b.fromBufferAttribute(position, index[i + 1]);
    c.fromBufferAttribute(position, index[i + 2]);
    for (
      let x = cell(Math.min(a.x, b.x, c.x));
      x <= cell(Math.max(a.x, b.x, c.x));
      x++
    ) {
      for (
        let z = cell(Math.min(a.z, b.z, c.z));
        z <= cell(Math.max(a.z, b.z, c.z));
        z++
      ) {
        const bucket = grid.get(key(x, z));
        if (!bucket) continue;
        for (const item of bucket) {
          if (!item.ray.intersectTriangle(a, b, c, false, point)) continue;
          const distance = point.distanceTo(item.head);
          if (distance > item.limit || distance >= item.distance) continue;
          item.distance = distance;
          item.hit = point.clone();
          item.faceIndex = i / 3;
          item.normal = tri.getNormal(new T.Vector3());
          if (item.normal.dot(item.ray.direction) > 0) item.normal.negate();
        }
      }
    }
  }
}

export function foundationContacts(track, terrain) {
  if (contacts.has(track)) return contacts.get(track);
  const anchors = [];
  const route = [];
  for (let s = 0; s < track.length; s += 8)
    route.push(track.sample(s).position);
  for (const [start, end] of track.supportedRuns) {
    const n = Math.ceil((end - start) / 108);
    for (let i = 0; i < n; i++) {
      const station = start + ((end - start) * (i + 0.5)) / n;
      const f = track.sample(station);
      if (f.up.y < 0.64) continue;
      for (const side of [-1, 1]) {
        const head = framePoint(f, side * (track.width / 2 - 0.86), -3.04);
        anchors.push({
          station,
          side,
          head,
          ray: new T.Ray(head, down),
          limit: 420,
        });
      }
    }
  }
  // Over the inverted plunge there is no bed beneath the deck. Pick up
  // the outboard chords from the closest sound wall on either side.
  if (track.landmarks) {
    const { rollIn, upright } = track.landmarks;
    for (let station = rollIn + 178; station < upright - 155; station += 152) {
      const f = track.sample(station);
      for (const side of [-1, 1]) {
        const head = framePoint(f, side * (track.width / 2 - 0.86), -3.04);
        const axis = f.right
          .clone()
          .multiplyScalar(side)
          .addScaledVector(f.up, -0.42)
          .normalize();
        anchors.push({
          station,
          side,
          head,
          ray: new T.Ray(head, axis),
          limit: 155,
          wall: true,
        });
      }
    }
  }
  probe(anchors, terrain.geometry);
  const result = anchors.filter(({ head, hit, station, wall, distance }) => {
    if (!hit || distance < 11) return false;
    const stay = wall && new T.Line3(head, hit);
    const closest = new T.Vector3();
    // Do not plant a pier through the returning circuit under the grid.
    for (let i = 0; i < route.length; i++) {
      const delta = Math.abs(station - i * 8);
      if (Math.min(delta, track.length - delta) < 85) continue;
      const p = route[i];
      if (wall) {
        if (
          stay.closestPointToPoint(p, true, closest).distanceToSquared(p) <
          52 ** 2
        )
          return false;
        continue;
      }
      if (p.y < hit.y - 30 || p.y > head.y + 30) continue;
      if ((p.x - head.x) ** 2 + (p.z - head.z) ** 2 < 52 ** 2) return false;
    }
    return true;
  });
  contacts.set(track, result);
  return result;
}
