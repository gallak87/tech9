import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import { boxProfile, sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { HELION_ECLIPSE, sampleHelionFront } from '../thermal.js';

// A shallow, elliptical diaphragm between the two levels of the race.
// The cutout in the east edge receives the wall climb. Both faces have
// real depth, overlapping vanes, a recessed collector and radial hinges.
export const SHIELD_Y = -260;
export function createShield(track, materials) {
  const group = new T.Group(),
    blades = [];
  group.name = 'Helion / two-faced eclipse shield';
  const batches = new Map();
  const unit = new T.BoxGeometry();
  const add = (kind, geometry) => {
    if (!batches.has(kind)) batches.set(kind, []);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    batches.get(kind).push(g);
  };
  function bar(kind, a, b, w, d = w) {
    const v = b.clone().sub(a);
    const matrix = new T.Matrix4().compose(
      a.clone().lerp(b, 0.5),
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        v.clone().normalize(),
      ),
      new T.Vector3(w, v.length(), d),
    );
    add(kind, unit.clone().applyMatrix4(matrix));
  }
  const petals = 30,
    slice = (Math.PI * 2) / petals;
  function point(i, r, h) {
    const angle = i * slice + r * 0.00034;
    return new T.Vector3(
      490 + 0.63 * r * Math.cos(angle),
      SHIELD_Y + h,
      950 + r * Math.sin(angle),
    );
  }
  function panel(kind, i, j, inner, outer, h, depth) {
    const points = [];
    const cols = 4,
      rows = 3;
    function quad(a, b, c, d) {
      for (const v of [a, b, c, c, d, a]) points.push(v.x, v.y, v.z);
    }
    const p = (u, v, y) =>
      point(
        T.MathUtils.lerp(i, j, u / cols),
        T.MathUtils.lerp(inner, outer, v / rows),
        y,
      );
    const low = h - depth;
    for (let u = 0; u < cols; u++)
      for (let v = 0; v < rows; v++) {
        const a = p(u, v, h),
          b = p(u + 1, v, h),
          c = p(u + 1, v + 1, h),
          d = p(u, v + 1, h);
        const e = p(u, v, low),
          f = p(u + 1, v, low),
          g = p(u + 1, v + 1, low),
          k = p(u, v + 1, low);
        quad(a, b, c, d);
        quad(k, g, f, e);
        if (!v) quad(e, f, b, a);
        if (v === rows - 1) quad(d, c, g, k);
        if (!u) quad(a, d, k, e);
        if (u === cols - 1) quad(b, f, g, c);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        new Float32Array((points.length * 2) / 3),
        2,
      ),
    );
    geo.computeVertexNormals();
    add(kind, geo);
  }
  for (let i = 0; i < petals; i++) {
    const r = 1570 + Math.sin(i * 3.13 + 0.75) * 29;
    const step = (i % 2) * 4;
    panel('graphite', i, i + 1, 165, r, 12 + step, 31);
    panel('alloy', i + 0.04, i + 0.96, 199, 476, 21, 6);
    panel('copper', i + 0.03, i + 0.97, r - 44, r + 5, 19, 44);
    for (let j = 0; j < 3; j++) {
      const a = 493 + j * 337;
      panel(
        j === 1 ? 'graphite' : 'carbon',
        i + 0.036,
        i + 0.964,
        a,
        a + 321,
        19 + step,
        7,
      );
      panel('copper', i + 0.065, i + 0.935, a, a + 311, -18, 6 + step);
    }
    for (const side of [1, -1]) {
      panel('graphite', i - 0.03, i + 0.03, 200, r, side > 0 ? 27 : -17, 10);
      panel('copper', i - 0.013, i + 0.013, 196, r, side > 0 ? 31 : -23, 9);
    }
    panel('amber', i + 0.14, i + 0.86, r + 6, r + 10, -1, 4);
  }

  // The lip of the dish folds around beside the pilot. Continuous graphite
  // keeps the horizon readable while the ribs reveal the curvature ahead.
  function gallery(start, end, side, height, radius) {
    const band = (kind, x, y, w, h) =>
      add(
        kind,
        sweepGeometry(track, boxProfile(side * x, y, w, h), {
          start,
          end,
          step: 9,
        }),
      );
    const rows = Math.ceil((end - start) / 64);
    band('graphite', radius + 7, height * 0.36, 12, height * 1.3);
    band('alloy', radius + 1, height * 0.12, 5, height * 0.32);
    band('graphite', radius - 2, height * 0.27, 7, 4);
    band('copper', radius - 2, height * 0.89, 9, 7);
    band('amber', radius - 4, height * 0.075, 2, 1.2);
    band('graphite', radius - 6, 0, 5, 6);
    band('copper', radius - 1, -13, 10, 8);
    for (let i = 0; i < rows; i++) {
      const a = start + ((end - start) * i) / rows,
        b = start + ((end - start) * (i + 1)) / rows;
      const f = track.sample(a),
        g = track.sample(b);
      const at = (x, y) => framePoint(f, side * x, y);
      bar('copper', at(radius - 4, -16), at(radius - 4, height * 0.93), 6, 8);
      bar('alloy', at(radius - 6, -8), at(radius - 6, height * 0.16), 8, 10);
      bar('graphite', at(radius, -14), at(19, -10), 7, 8);
      bar('alloy', at(radius, -13), framePoint(g, side * 24, -9), 2.5);
      const plate = sweepGeometry(
        track,
        boxProfile(side * (radius - 1), height * 0.58, 5, height * 0.54),
        { start: a + 3, end: b - 3, step: 8 },
      );
      add(i % 4 ? 'carbon' : 'graphite', plate);
      for (const dy of [0.36, 0.81])
        bar(
          'copper',
          at(radius - 6, dy * height),
          at(radius - 6, dy * height + 4),
          8,
          10,
        );
    }
  }
  // Transverse collector ribs bridge the coolant conduits. Their offset
  // tips show the rate of roll before the deck itself comes into view.
  function collector(s, side, radius, angle, depth) {
    const f = track.sample(s);
    const at = (a, r, z = 0) =>
      framePoint(f, side * Math.cos(a) * r, Math.sin(a) * r, z);
    const n = Math.ceil(angle * 10);
    for (let i = 0; i < n; i++) {
      const a = (angle * i) / n,
        b = (angle * (i + 1)) / n;
      const face = (kind, h, z, w, d) => {
        const p = at(a, radius + h, z),
          q = at(b, radius + h, z);
        const across = q.clone().sub(p),
          length = across.length();
        const rot = f.quaternion
          .clone()
          .multiply(
            new T.Quaternion().setFromAxisAngle(
              new T.Vector3(0, 0, 1),
              (side * (a + b)) / 2,
            ),
          );
        add(
          kind,
          unit
            .clone()
            .applyMatrix4(
              new T.Matrix4().compose(
                p.lerp(q, 0.5),
                rot,
                new T.Vector3(w, length + 0.1, d),
              ),
            ),
        );
      };
      face('graphite', 3, 0, 9, depth);
      face('copper', 2, -depth * 0.5, 5, 1.9);
      face(i % 3 ? 'carbon' : 'alloy', -1.5, 0, 1.8, depth - 3);
      face('amber', -2.7, -depth * 0.23, 0.55, 1.35);
      if (i % 3 === 0) {
        bar(
          'alloy',
          at(a, radius - 3, -depth * 0.58),
          at(a, radius + 9, -depth * 0.58),
          2.9,
        );
        bar('graphite', at(a, radius + 8), at(b, radius + 16), 3);
      }
    }
    bar('copper', at(angle, radius - 2), at(angle, radius + 8), depth * 0.89);
    bar(
      'graphite',
      at(0, radius + 2),
      framePoint(f, radius * side, -17),
      11,
      depth,
    );
    bar(
      'copper',
      at(0.52, radius),
      framePoint(f, side * (radius + 18), -18),
      5,
    );
    bar(
      'alloy',
      framePoint(f, side * (radius + 18), -17),
      framePoint(f, side * 18, -8),
      9,
    );
  }
  for (const [a, b, side, step, r, arc] of [
    [155, 384, 1, 92, 72, 2.1],
    [2400, 2800, -1, 78, 70, 2.35],
    [3050, 3150, 1, 87, 73, 1.4],
    [3345, 3700, 1, 91, 66, 1.9],
    [4170, 4490, 1, 140, 84, 1.35],
    [6350, 6680, 1, 87, 69, 2.15],
    [6980, 7350, -1, 172, 88, 1.6],
    [7610, 8120, -1, 87, 72, 2.46],
    [10220, 10540, 1, 105, 67, 1.54],
    [11250, 11560, -1, 105, 77, 1.23],
  ])
    for (let s = a; s <= b; s += step)
      collector(s, side, r, arc + 0.23 * Math.sin(s * 0.008), 17);
  // Girders and lit inspection decks carried around the edge of the shield.
  function walkway(start, end, side, rise) {
    const line = (kind, x, y, w, h) =>
      add(
        kind,
        sweepGeometry(track, boxProfile(side * x, rise + y, w, h), {
          start,
          end,
          step: 9,
        }),
      );
    line('graphite', 51, 0, 11, 9);
    line('copper', 49, -4, 10, 2);
    line('alloy', 50, 5, 14, 1.7);
    line('graphite', 52, 11, 8, 11);
    line('carbon', 51, 17, 12, 2.4);
    line('amber', 47.9, 11, 1, 3);
    line('copper', 45, 16, 2, 1);
    for (let s = start; s <= end; s += 14) {
      const f = track.sample(s);
      const at = (x, y, z = 0) => framePoint(f, x * side, y + rise, z);
      bar('alloy', at(46, 4), at(47, 17), 1.8);
      bar('graphite', at(45, 4), at(46, 17, 12), 1.14);
      if ((s - start) % 56 === 0) {
        bar('graphite', at(51, -4), framePoint(f, side * 44, -17), 6);
        bar('copper', at(48, -3), framePoint(f, side * 46, -16), 2.2);
        bar(
          'alloy',
          framePoint(f, side * 47, -16),
          framePoint(f, side * 22, -9),
          6,
        );
      }
    }
  }
  walkway(11612, 12141, 1, 14);
  walkway(1870, 2300, -1, 11);
  walkway(2380, 2860, -1, 22);
  walkway(3570, 4950, 1, 19);
  walkway(6400, 6650, 1, 12);
  walkway(6900, 7350, -1, 22);
  walkway(8810, 9360, 1, 4);
  gallery(11600, 12150, 1, 127, 74);
  gallery(2380, 2880, -1, 105, 78);
  gallery(3570, 5010, 1, 138, 98);
  gallery(6870, 7650, -1, 139, 94);
  gallery(9960, 10360, 1, 91, 79);

  // The sunward blades pivot in succession. Each axle follows the same
  // diagonal as the eclipse projected on the deck. The right eave never opens.
  const eclipse = track.thermalZones.find((z) => z.kind === 'eclipse');
  const leaf = new T.Group();
  const bladeParts = [];
  function bladePiece(kind, dimensions, offset, bevel) {
    const g = beveledBoxGeometry(...dimensions, bevel);
    g.translate(...offset);
    bladeParts.push({ kind, g });
  }
  bladePiece('graphite', [102, 5, 31], [-51, 0, 0], 1.4);
  bladePiece('carbon', [91, 2, 25], [-54, -3, 0], 0.7);
  bladePiece('copper', [98, 3, 3], [-51, -3, -14], 0.8);
  bladePiece('alloy', [5, 9, 32], [-101, 0, 0], 1);
  bladePiece('amber', [2, 2, 27], [-104, -2, 0], 0.3);
  for (let s = eclipse.start - 190; s < eclipse.end + 65; s += 42) {
    const f = track.sample(s),
      root = framePoint(f, 88, 91);
    const hinge = framePoint(f, 88, -14);
    bar('graphite', hinge, root, 12, 10);
    bar('copper', framePoint(f, 81, 2), framePoint(f, 81, 94), 4, 8);
    bar('graphite', hinge, framePoint(f, 18, -11), 8, 10);
    bar('alloy', framePoint(f, 87, 96, -12), framePoint(f, 87, 96, 12), 16);
    blades.push({ s, root, q: f.quaternion });
  }
  for (const { kind, g } of bladeParts) {
    const mesh = new T.InstancedMesh(g, materials[kind], blades.length);
    mesh.name = 'Helion / revolving shutter ' + kind;
    mesh.frustumCulled = false;
    leaf.add(mesh);
  }
  group.add(leaf);
  unit.dispose();
  for (const [kind, pieces] of batches) {
    const merged = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    const mesh = new T.Mesh(merged, materials[kind]);
    mesh.name = 'Helion / iris and rim ' + kind;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const matrix = new T.Matrix4(),
    quat = new T.Quaternion(),
    axis = new T.Vector3(0, 0, 1),
    unitScale = new T.Vector3(1, 1, 1);
  function update(time) {
    const { travel } = sampleHelionFront(eclipse, time);
    const { pitch, opening } = HELION_ECLIPSE;
    blades.forEach(({ s, root, q }, i) => {
      const lag = Math.abs(
        T.MathUtils.euclideanModulo(
          s - eclipse.start - travel + pitch * 0.5,
          pitch,
        ) -
          pitch * 0.5,
      );
      const open = T.MathUtils.smoothstep(
        lag,
        opening / 2 - 36,
        opening / 2 + 44,
      );
      quat.setFromAxisAngle(axis, -0.08 - 1.02 * open).premultiply(q);
      matrix.compose(root, quat, unitScale);
      for (const m of leaf.children) m.setMatrixAt(i, matrix);
    });
    for (const m of leaf.children) m.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return {
    group,
    update,
    dispose() {
      group.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      group.clear();
    },
  };
}
