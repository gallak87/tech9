import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const finish = (hex, metal = 0, emission = 0, kind = 0) => [
  ...new T.Color(hex).toArray(),
  metal,
  emission,
  kind,
];

export const brass = finish('#edbc75', 0.93);
export const gold = finish('#ffd494', 0.84, 0.08);
export const bronze = finish('#93603c', 0.9);
export const black = finish('#211525', 0.56);
export const red = finish('#b50925', 0.16);
export const cherry = finish('#8c0018', 0.1, 0.02, 1);
export const cyan = finish('#00bcff', 0, 1.58, 2);
export const marquee = finish('#ffd093', 0, 4.6, 3);
export const dish = finish('#922533', 0.42, 0, 4);
export const emerald = finish('#019672', 0.12);
export const ivory = finish('#fff4e3', 0.02, 0.05, 7);
export const rubber = finish('#ffebca', 0, 0.11);
export const nickel = finish('#a4a0b1', 0.88);

export const turn = Math.PI * 2;

// The cabinet is mostly turned profiles. Bake the local finish per vertex so
// each moving assembly needs one draw, including its rings and fasteners.
export function workshop() {
  const parts = [];
  function fit(surface, geometry) {
    const count = geometry.getAttribute('position').count;
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const finishes = new T.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) {
      colors.setXYZ(i, surface[0], surface[1], surface[2]);
      finishes.setXYZ(i, surface[3], surface[4], surface[5]);
    }
    // Faceted gemstone primitives are non-indexed by default.
    if (!geometry.index)
      geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', colors);
    geometry.setAttribute('finish', finishes);
    parts.push(geometry);
    return geometry;
  }
  function cut(surface, profile, segments = 64, start = 0, arc = turn) {
    const points = profile.map(([x, y]) => new T.Vector2(x, y));
    return fit(surface, new T.LatheGeometry(points, segments, start, arc));
  }
  function assemble(name) {
    const joined = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    joined.name = name;
    joined.computeBoundingSphere();
    return joined;
  }
  return { fit, cut, assemble };
}
