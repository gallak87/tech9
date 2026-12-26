import * as T from 'three';
import { BRASS, NEON } from './facade.js';

const gold = new T.Color('#ffcf73');
const hot = new T.Color('#ffbc6c').multiplyScalar(4.8);
const edge = new T.Color('#ff843c').multiplyScalar(2.75);
const bronze = new T.Color('#972e14');
const white = new T.Color('#fff4b3').multiplyScalar(8);
const shell = new T.Color('#520d29');

function rim(block, outline, depth, paint) {
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const c = b.clone(),
      d = a.clone();
    c.z -= depth;
    d.z -= depth;
    block.facet(d, c, b, paint);
    block.facet(d, b, a, paint);
  }
}

// Cast brass fins with alternating bright and shadow faces, an outer tube
// following the moulding and a raised inner star of warm white light.
export function starburst(block, x, y, z, radius, halo) {
  const point = (i, r, depth = 0) => {
    const a = (i * Math.PI) / 8;
    return new T.Vector3(x + Math.cos(a) * r, y + Math.sin(a) * r, z + depth);
  };
  const outline = Array.from({ length: 16 }, (_, i) =>
    point(i, radius * (i % 2 ? 0.179 : i % 4 ? 0.67 : 1)),
  );
  // Offset mounting hoop, visible through the open points.
  for (let i = 0; i < 36; i++) {
    const a = point((i * 16) / 36, radius * 0.51);
    const b = point(((i + 1) * 16) / 36, radius * 0.51);
    block.line(
      a.x,
      a.y,
      b.x,
      b.y,
      z - radius * 0.106,
      radius * 0.101,
      bronze,
      BRASS,
    );
    block.line(a.x, a.y, b.x, b.y, z - radius * 0.101, radius * 0.038, halo);
  }
  rim(block, outline, radius * 0.084, bronze);
  const center = new T.Vector3(x, y, z + radius * 0.16);
  for (let i = 0; i < 16; i++) {
    const a = outline[i],
      b = outline[(i + 1) % 16];
    block.facet(center, a, b, i % 2 ? gold : bronze);
    block.line(a.x, a.y, b.x, b.y, z + radius * 0.01, radius * 0.036, edge);
    if (i % 2 === 0) {
      const tip = a.clone().lerp(center, 0.05);
      const vec = tip.clone().sub(center);
      const arm = new T.Vector3(-vec.y, vec.x, 0)
        .normalize()
        .multiplyScalar(radius * 0.044);
      const middle = center.clone().lerp(tip, 0.13);
      middle.z += radius * 0.018;
      const left = middle.clone().add(arm),
        right = middle.clone().sub(arm);
      tip.z += radius * 0.025;
      const core = center.clone();
      core.z += radius * 0.04;
      block.facet(tip, left, core, hot, NEON);
      block.facet(tip, core, right, white, NEON);
    }
  }
}

// Backlit enamel badges set in the lifts and roof signs of smaller hotels.
export function pip(block, x, y, z, radius, type, light) {
  let path;
  if (type === 0) {
    path = [
      [1, 0],
      [0, 1.28],
      [-1, 0],
      [0, -1.28],
    ];
  } else {
    const points = [
      [0, -1.05],
      [0.46, -0.54],
      [0.88, -0.08],
      [1, 0.24],
      [0.93, 0.61],
      [0.71, 0.8],
      [0.39, 0.89],
      [0.15, 0.77],
      [0, 0.56],
      [-0.15, 0.77],
      [-0.39, 0.89],
      [-0.71, 0.8],
      [-0.93, 0.61],
      [-1, 0.24],
      [-0.88, -0.08],
      [-0.46, -0.54],
    ];
    path =
      type === 1
        ? points
        : [
            [0, 1.12],
            [-0.47, 0.62],
            [-0.83, 0.22],
            [-0.95, -0.07],
            [-0.91, -0.35],
            [-0.71, -0.56],
            [-0.42, -0.63],
            [-0.17, -0.49],
            [-0.1, -0.38],
            [-0.19, -0.79],
            [-0.47, -1.06],
            [0.47, -1.06],
            [0.19, -0.79],
            [0.1, -0.38],
            [0.17, -0.49],
            [0.42, -0.63],
            [0.71, -0.56],
            [0.91, -0.35],
            [0.95, -0.07],
            [0.83, 0.22],
            [0.47, 0.62],
          ];
  }
  const vertices = path.map(
    ([u, v]) => new T.Vector3(x + u * radius, y + v * radius, z),
  );
  rim(block, vertices, 1.4, bronze);
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(vertices, []))
    block.facet(vertices[a], vertices[b], vertices[c], shell);
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length];
    block.line(a.x, a.y, b.x, b.y, z + 0.07, radius * 0.19, gold, BRASS);
    block.line(a.x, a.y, b.x, b.y, z + 0.12, radius * 0.095, light);
  }
}
