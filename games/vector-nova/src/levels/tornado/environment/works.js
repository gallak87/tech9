import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { railwayZ } from './farms.js';

const V = T.Vector3,
  vertical = new V(0, 1, 0);
const cement = '#91867a',
  stone = '#615d59',
  iron = '#64392b',
  ochre = '#c06832',
  steel = '#383b3e';

// Local station frames at both ends of the transfer, shared with collision.
export function* signals(track) {
  for (const j of track.jumps)
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        for (const landing of [true, false]) {
          const f = track.sample(
            landing ? j.landingStart + 4 + i * 44 : j.takeoff - 4 - i * 26,
          );
          yield {
            f,
            landing,
            x: side * (track.width / 2 + 3.3),
            height: (landing ? 20 : 13) * (1 - i * 0.16),
          };
        }
}

const cache = new WeakMap();
function bridge(track, heightAt) {
  if (cache.has(track)) return cache.get(track);
  const parts = [],
    flight = [],
    bounds = [];
  for (let s = 0; s < track.length; s += 10)
    bounds.push({ p: track.sample(s).position, s });
  for (const j of track.jumps) {
    const { position: p, tangent: t } = track.sample(j.takeoff);
    flight.push({ p, t, span: j.gap + 260 });
  }
  const blocked = (v, s) =>
    Math.abs(railwayZ(v.x) - v.z) < 14 ||
    bounds.some(
      ({ p, s: u }) =>
        Math.min(Math.abs(s - u), track.length - Math.abs(s - u)) > 85 &&
        p.y < v.y + 43 &&
        (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < 41 ** 2,
    ) ||
    flight.some(
      ({ p, t, span }) =>
        v.y > p.y - 15 &&
        Math.abs((v.x - p.x) * t.z - (v.z - p.z) * t.x) < 44 &&
        (v.x - p.x) * t.x + (v.z - p.z) * t.z > 0 &&
        (v.x - p.x) * t.x + (v.z - p.z) * t.z < span,
    );
  const block = (
    center,
    size,
    color,
    quaternion = new T.Quaternion(),
    solid = true,
  ) => parts.push({ center, size, quaternion, color, solid });
  function beam(a, b, width, color, d = width, solid = false) {
    const v = b.clone().sub(a);
    block(
      a.clone().lerp(b, 0.5),
      new V(width, v.length() + 0.12, d),
      color,
      new T.Quaternion().setFromUnitVectors(vertical, v.normalize()),
      solid,
    );
  }
  function post(p, q, base) {
    const len = p.y - base;
    const point = (y) => new V(p.x, y, p.z);
    block(point(base + len * 0.5), new V(6.4, len + 3, 6.4), cement, q);
    block(point(base - 0.4), new V(10.5, 5.2, 11), stone, q);
    block(point(p.y - 0.8), new V(8.5, 3.6, 8.5), steel, q);
    for (let dy = 11; dy < len; dy += 26)
      block(point(p.y - dy), new V(6.9, 1.1, 6.9), stone, q, false);
  }
  for (let s = 38; s < track.length; s += 76) {
    if (track.isGap(s)) continue;
    const f = track.sample(s),
      u = f.up.y;
    const q = new T.Quaternion().setFromAxisAngle(
      vertical,
      Math.atan2(f.tangent.x, f.tangent.z),
    );
    const clearance = 34 + Math.abs(f.right.y) * 42;
    const sides =
      u < -0.78
        ? [-clearance, clearance]
        : u > 0.7
          ? [-12, 12]
          : [-Math.sign(f.right.y) * 28];
    const legs = sides.map((x) => framePoint(f, x, -5.1));
    if (legs.some((p) => blocked(p, s))) continue;
    const bases = legs.map((p) => heightAt(p.x, p.z));
    if (legs.some((p, i) => p.y - bases[i] < 3)) continue;
    for (const [i, p] of legs.entries()) post(p, q, bases[i]);
    const reach = Math.max(22, Math.abs(sides[0]) + 1);
    block(framePoint(f, 0, -5.1), new V(2 * reach, 3, 6.7), iron, f.quaternion);
    block(
      framePoint(f, 0, -6.6),
      new V(2 * reach + 0.4, 0.46, 7),
      ochre,
      f.quaternion,
      false,
    );
    if (legs.length > 1) {
      const [a, b] = legs;
      const drop = Math.min(a.y - bases[0], b.y - bases[1]);
      // A storm portal frames the inverted roadway. Below the deck leave
      // the entire view and racing line clear until well below ship height.
      for (let depth = u < 0 ? 61 : 3; depth + 22 < drop; depth += 26) {
        const corner = (p, y) => new V(p.x, p.y - depth - y, p.z);
        beam(corner(a, 22), corner(b, 22), 2, iron, 3, true);
        beam(corner(a, 0), corner(b, 22), 1.3, steel);
        beam(corner(a, 22), corner(b, 0), 1.3, steel);
      }
    }
  }
  cache.set(track, parts);
  return parts;
}

export function* highwaySolids(track, heightAt) {
  for (const part of bridge(track, heightAt)) if (part.solid) yield part;
  for (const { f, x, height } of signals(track)) {
    yield {
      center: framePoint(f, x, height * 0.5),
      size: new V(2.9, height, 2.9),
      quaternion: f.quaternion,
    };
    yield {
      center: framePoint(f, x, 0),
      size: new V(5, 6, 5),
      quaternion: f.quaternion,
    };
  }
}
export function createWorks({ track, heightAt }) {
  const parts = bridge(track, heightAt);
  const group = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.78 }),
    parts.length,
  );
  group.name = 'County 19 / trestle bents and storm portals';
  group.castShadow = group.receiveShadow = true;
  const m = new T.Matrix4();
  parts.forEach(({ center, size, quaternion, color }, i) => {
    group.setMatrixAt(i, m.compose(center, quaternion, size));
    group.setColorAt(i, new T.Color(color));
  });
  return {
    group,
    dispose() {
      group.dispose();
      group.geometry.dispose();
      group.material.dispose();
    },
  };
}
