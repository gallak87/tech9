import * as T from 'three';
import { sampleSpill } from './mechanics.js';

/** The source is uphill: flow travels toward decreasing route distance. */
export function spillAnchors(track, zone) {
  const entry = track.sample(zone.end),
    exit = track.sample(zone.start);
  const source = entry.position
    .clone()
    .addScaledVector(entry.right, zone.side * 65);
  source.y = entry.position.y + 34;
  const facing = entry.right.clone().multiplyScalar(-zone.side);
  facing.y = 0;
  facing.normalize();
  return { entry, exit, source, yaw: Math.atan2(facing.x, facing.z) };
}

export function spillOpenings(track, side) {
  return (track.surgeZones ?? [])
    .filter((z) => z.kind === 'spill')
    .map((zone) => {
      // The diagonal meets each rail for longer than the width of the fall.
      const upstream = side === zone.side;
      const step = upstream ? -1 : 1;
      const lip = upstream ? zone.end : zone.start;
      let s = lip;
      while (s >= zone.start && s <= zone.end) {
        const { center, halfWidth } = sampleSpill(zone, s);
        if (side * center + halfWidth < track.width / 2) break;
        s += step;
      }
      return upstream
        ? { start: s - 3, end: lip + 16 }
        : { start: lip - 16, end: s + 3 };
    });
}

export function spillRoadIntervals(track, side, start, end) {
  let intervals = [{ start, end }];
  for (const gap of spillOpenings(track, side))
    intervals = intervals.flatMap((i) => {
      if (gap.end <= i.start || gap.start >= i.end) return [i];
      return [
        { start: i.start, end: Math.min(i.end, gap.start) },
        { start: Math.max(i.start, gap.end), end: i.end },
      ].filter((i) => i.end > i.start);
    });
  return intervals;
}

function loft(samples, { bed = false } = {}) {
  const positions = [],
    colors = [],
    edges = [],
    along = [],
    uv = [],
    indices = [];
  const profile = bed
    ? [
        [-1, -0.6],
        [-0.92, -7],
        [0.92, -7],
        [1, -0.6],
      ]
    : [
        [-1, -0.04],
        [-0.8, 0.23],
        [-0.4, 0.32],
        [0, 0.38],
        [0.4, 0.32],
        [0.8, 0.23],
        [1, -0.04],
        [0, -0.12],
      ];
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    if (i) length += sample.point.distanceTo(samples[i - 1].point);
    for (const [x, y] of profile) {
      const point = sample.point
        .clone()
        .addScaledVector(sample.right, x * sample.width * (bed ? 1.45 : 1))
        .addScaledVector(sample.up, bed && y === -7 ? -(sample.depth ?? 7) : y);
      positions.push(...point.toArray());
      edges.push(x);
      if (!bed) uv.push(x * sample.width, length);
      along.push(length);
      colors.push(0.085, 0.103, 0.119);
    }
    if (i)
      for (let j = 0; j < profile.length; j++) {
        const a = (i - 1) * profile.length + j,
          b = i * profile.length + j,
          c = (i - 1) * profile.length + ((j + 1) % profile.length),
          d = i * profile.length + ((j + 1) % profile.length);
        indices.push(a, b, c, c, b, d);
      }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('cinderEdge', new T.Float32BufferAttribute(edges, 1));
  geometry.setAttribute('cinderAlong', new T.Float32BufferAttribute(along, 1));
  if (!bed) geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** One continuous volume joins the crater notch, deck ribbon and falling outfall. */
export function createSpillGeometry(track, zone, heightAt) {
  const { entry, exit, source } = spillAnchors(track, zone);
  const up = new T.Vector3(0, 1, 0);
  const halfWidth = zone.halfWidth ?? 8.8;
  const feed = [];
  const across = entry.right
    .clone()
    .cross(up)
    .multiplyScalar(-zone.side)
    .normalize();
  for (const [lateral, height, width, along = 0] of [
    [65, 29, 3.8],
    [58, 29, 4.6],
    [54, 27, 5.8, 1.8],
    [48, 21, 6.5, 6.8],
    [42, 14, 5.4, 9.2],
  ]) {
    const point = entry.position
      .clone()
      .addScaledVector(entry.right, lateral * zone.side)
      .addScaledVector(entry.tangent, along);
    point.y = entry.position.y + height;
    feed.push({ point, right: across, up, width });
  }
  const samples = [...feed];
  const outer = Math.abs(sampleSpill(zone, zone.end).center) + halfWidth;
  // Roll over the shoulder outside the deck. The cross sections on the
  // apron and waterfall run across the current, while the exposed ribbon is
  // measured across the track. A 5 mm bevel separates the two end faces.
  function shoulder(frame, sign, height) {
    const inner = track.width / 2 + 0.25;
    samples.push({
      point: frame.position
        .clone()
        .addScaledVector(frame.right, (sign * zone.side * (inner + outer)) / 2)
        .addScaledVector(frame.up, height)
        .addScaledVector(frame.tangent, sign * 0.005),
      right: frame.right,
      up: frame.up,
      width: (outer - inner) / 2,
    });
  }
  // Turn the feed around a finite radius outside the rail. The inside
  // bank has to travel a shorter arc than the outside bank or the loft
  // folds back on itself. Narrow only the buried apron near the deck.
  const inner = track.width / 2 + 0.25;
  const radius = 10;
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    const angle = (t * Math.PI) / 2;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    const point = entry.position
      .clone()
      .addScaledVector(
        entry.right,
        zone.side * ((inner + outer) / 2 + radius * (1 - x)),
      )
      .addScaledVector(entry.tangent, radius * z + 0.005)
      .addScaledVector(entry.up, 0.69 + 6.2 * (1 - t) ** 1.8);
    const right = entry.right
      .clone()
      .multiplyScalar(x)
      .addScaledVector(entry.tangent, -zone.side * z);
    const width = (outer - inner) / 2;
    samples.push({ point, right, up: entry.up, width });
    feed.push({ point, right, up: entry.up, width: width * (1 - 0.34 * x) });
  }
  shoulder(entry, 1, 0.69);
  const count = Math.ceil((zone.end - zone.start) / 2);
  for (let i = 0; i <= count; i++) {
    const distance = T.MathUtils.lerp(zone.end, zone.start, i / count),
      frame = track.sample(distance),
      flow = sampleSpill(zone, distance);
    samples.push({
      point: frame.position
        .clone()
        .addScaledVector(frame.right, flow.center)
        .addScaledVector(frame.up, 0.18),
      right: frame.right,
      up: frame.up,
      width: flow.halfWidth,
    });
  }
  shoulder(exit, -1, -0.55);
  const tailStart = samples.length;
  for (const [along, lateral, drop, width] of [
    [-3, 29, 2, halfWidth],
    [-8, 34, 9, halfWidth * 0.95],
    [-16, 38, 26, halfWidth * 0.9],
    [-23, 41, 48, halfWidth + 1],
  ]) {
    const point = exit.position
      .clone()
      .addScaledVector(exit.tangent, along)
      .addScaledVector(exit.right, -lateral * zone.side);
    point.y -= drop;
    if (heightAt) point.y = Math.max(point.y, heightAt(point.x, point.z) + 0.7);
    samples.push({ point, up, width });
  }
  const end = samples.at(-1).point;
  if (heightAt) end.y = heightAt(end.x, end.z) + 0.7;
  for (let i = tailStart; i < samples.length; i++) {
    const previous = samples[i - 1].point,
      next = samples[Math.min(samples.length - 1, i + 1)].point;
    samples[i].right = next
      .clone()
      .sub(previous)
      .cross(samples[i].up)
      .normalize();
  }
  for (const sample of feed)
    sample.depth = heightAt
      ? sample.point.y - heightAt(sample.point.x, sample.point.z) + 3
      : 7; // The support apron ends outside the driving deck.
  return {
    flow: loft(samples),
    bed: loft(feed, { bed: true }),
    source,
    outfall: end.clone(),
  };
}
