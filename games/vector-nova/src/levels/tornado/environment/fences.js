import * as T from 'three';
import { railwayZ } from './farms.js';

// Post-and-rail fences climb the shoulders alongside the cut, then separate
// the fields on the high side of the spillway. Individual spans follow grade.
export function createFences({ track, land, plots }) {
  const V = T.Vector3,
    axis = new V(0, 1, 0),
    parts = [];
  const wood = 0x644331,
    board = 0x957252;
  function beam(a, b, w, d, color) {
    const delta = b.clone().sub(a);
    parts.push({
      center: a.clone().lerp(b, 0.5),
      size: new V(w, delta.length() + 0.1, d),
      q: new T.Quaternion().setFromUnitVectors(axis, delta.normalize()),
      color,
    });
  }
  function point(p, h) {
    return new V(p.x, p.y + h, p.z);
  }
  const { floodway, hairpin, spillway, underpass, lee, esses } =
    track.landmarks;
  function rail(from, to, side, offset, phase) {
    let last;
    for (let s = from, i = 0; s < to; s += 7, i++) {
      const { position: p, tangent: t } = track.sample(s);
      const r = side * (offset + 7 * Math.sin(0.0065 * s + phase));
      const x = p.x + t.z * r,
        z = p.z - t.x * r;
      if (
        land.roadDistance(x, z) < 45 ||
        Math.abs(railwayZ(x) - z) < 16 ||
        (i + phase) % 37 < 3 ||
        plots.some((v) => (v.x - x) ** 2 + (v.z - z) ** 2 < v.r ** 2)
      ) {
        last = null;
        continue;
      }
      const root = new V(x, land.heightAt(x, z), z);
      beam(point(root, -0.62), point(root, 3.2), 0.32, 0.32, wood);
      beam(point(root, 3.1), point(root, 3.35), 0.35, 0.35, 0xc4a174);
      if (last && root.distanceToSquared(last) < 14 ** 2) {
        for (const h of [1.57, 2.72])
          beam(point(last, h), point(root, h), 0.21, 0.23, board);
        if (i % 5 === 1)
          beam(point(last, 0.5), point(root, 2.7), 0.19, 0.19, wood);
      }
      last = root;
    }
  }
  rail(floodway + 15, hairpin + 210, -1, 62, 5);
  rail(floodway + 85, hairpin - 134, 1, 85, 11);
  rail(hairpin + 95, spillway + 480, 1, 75, 7);
  rail(spillway + 150, underpass - 8, -1, 89, 3);
  rail(lee + 70, esses + 370, 1, 70, 10);
  rail(esses + 4, esses + 590, -1, 88, 15);
  rail(38, 1010, -1, 67, 18);
  const matrix = new T.Matrix4();
  const group = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.88 }),
    parts.length,
  );
  group.name = 'Tornado Alley / stock fences';
  for (const [i, { center, q, size, color }] of parts.entries()) {
    group.setMatrixAt(i, matrix.compose(center, q, size));
    group.setColorAt(i, new T.Color(color));
  }
  group.castShadow = group.receiveShadow = true;
  return {
    group,
    dispose() {
      group.geometry.dispose();
      group.material.dispose();
      group.dispose();
    },
  };
}
