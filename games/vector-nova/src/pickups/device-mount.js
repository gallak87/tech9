import { Vector3 } from 'three';

// Every rendered road declares its top meshes and metre-based [distance, lateral]
// coordinates. Keep the authoring contract distinct from collision participation.
export function collectRoadSurfaces(road) {
  const surfaces = [];
  road.updateWorldMatrix(true, true);
  road.traverse((mesh) => {
    if (!mesh.userData.roadSurface) return;
    const geometry = mesh.geometry;
    const coord = geometry?.getAttribute('roadCoord');
    const position = geometry?.getAttribute('position');
    if (!coord || coord.itemSize !== 2 || coord.count !== position?.count)
      throw new Error(
        `Road surface ${mesh.name} requires roadCoord [distance, lateral]`,
      );
    surfaces.push(mesh);
  });
  if (!surfaces.length)
    throw new Error('Road must declare its rendered roadSurface meshes');
  return surfaces;
}

// Raised road skins can sit above the ideal swept road used by pickups.
// Fit the cassette casing above the real panel envelope; its skirt still seats
// into the road. This is presentation only, never the pickup contact footprint.
export function roadDeviceMountHeight(surfaces, device, projector, projection) {
  // Overlapping tiles, seams and cross plates cannot be used as a single
  // triangulation. Seat the whole pickup above their highest point.
  if (device.type !== 'vector' && projection !== 'raised-panels') return 0;
  const from = device.distance - device.length / 2;
  const to = device.distance + device.length / 2;
  const left = device.lateral - device.width / 2 - 0.35;
  const right = device.lateral + device.width / 2 + 0.35;
  const point = new Vector3();
  const normal = new Vector3();
  let highest = 0;
  for (const mesh of surfaces) {
    const { geometry, matrixWorld } = mesh;
    const coordinates = geometry.getAttribute('roadCoord');
    const positions = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index?.count ?? coordinates.count;
    for (let i = 0; i < count; i += 3) {
      const aS = coordinates.getX(index ? index.getX(i) : i);
      const bS = coordinates.getX(index ? index.getX(i + 1) : i + 1);
      const cS = coordinates.getX(index ? index.getX(i + 2) : i + 2);
      if (
        Math.max(aS, bS, cS) < from - 0.35 ||
        Math.min(aS, bS, cS) > to + 0.35
      )
        continue;
      const vertices = [0, 1, 2].map((j) =>
        index ? index.getX(i + j) : i + j,
      );
      const distances = [aS, bS, cS];
      const laterals = vertices.map((j) => coordinates.getY(j));
      if (Math.max(...laterals) < left || Math.min(...laterals) > right)
        continue;
      // Split at the projector's triangle edges as well as the panel's:
      // checking panel vertices alone misses a swept-triangle dip underneath.
      const footprint = distances.map((s, j) => [laterals[j], s]);
      const projected = projector.geometry([footprint], 0);
      const at = projected.getAttribute('roadCoord');
      const base = projected.getAttribute('position');
      const up = projected.getAttribute('normal');
      const a = new Vector3()
        .fromBufferAttribute(positions, vertices[0])
        .applyMatrix4(matrixWorld);
      const ab = new Vector3()
        .fromBufferAttribute(positions, vertices[1])
        .applyMatrix4(matrixWorld)
        .sub(a);
      const ac = new Vector3()
        .fromBufferAttribute(positions, vertices[2])
        .applyMatrix4(matrixWorld)
        .sub(a);
      const bx = laterals[1] - laterals[0],
        bs = distances[1] - distances[0];
      const cx = laterals[2] - laterals[0],
        cs = distances[2] - distances[0];
      const determinant = bx * cs - bs * cx;
      for (let j = 0; j < at.count; j++) {
        const x = at.getX(j) - laterals[0],
          s = at.getY(j) - distances[0];
        const u = (x * cs - s * cx) / determinant,
          v = (bx * s - bs * x) / determinant;
        point.copy(a).addScaledVector(ab, u).addScaledVector(ac, v);
        point.sub(new Vector3().fromBufferAttribute(base, j));
        highest = Math.max(
          highest,
          point.dot(normal.fromBufferAttribute(up, j)),
        );
      }
      projected.dispose();
    }
  }
  return Math.max(0, highest + 0.025 - 0.063);
}
