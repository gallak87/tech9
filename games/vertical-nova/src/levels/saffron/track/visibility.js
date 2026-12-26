import { Box3, DynamicDrawUsage, Frustum, Matrix4, Vector3 } from 'three';

// Keep the original matrices for every seat on the 11.6 km ribbon. Upload
// only contiguous groups near the driver when a group enters/leaves view.
function hardwareRows(mesh, reach) {
  const positions = mesh.instanceMatrix.array.slice();
  const rows = [];
  const point = new Vector3();
  for (let i = 0; i < mesh.count; i += 48) {
    const bounds = new Box3();
    const data = positions.subarray(i * 16, (i + 48) * 16);
    for (let p = 12; p < data.length; p += 16)
      bounds.expandByPoint(point.fromArray(data, p));
    rows.push({ bounds, data, active: true });
  }
  mesh.computeBoundingSphere();
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  return (visible) => {
    let changed = false;
    for (const row of rows) {
      const next = visible(row.bounds, reach);
      if (row.active !== next) changed = true;
      row.active = next;
    }
    if (!changed) return;
    mesh.count = 0;
    for (const { active, data } of rows) {
      if (!active) continue;
      mesh.instanceMatrix.array.set(data, mesh.count * 16);
      mesh.count += data.length / 16;
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// The glass strip is already ordered front to back in station space. Trim
// the two invisible ends without rewriting the index or clipping the road
// between views around a bend. Preserve the precise CPU/device surface.
function glassRows(mesh) {
  const { geometry } = mesh;
  const { position } = geometry.attributes;
  const count = geometry.index?.count ?? position.count;
  const rows = [];
  const point = new Vector3();
  for (let start = 0; start < count; start += 3072) {
    const end = Math.min(start + 3072, count);
    const bounds = new Box3();
    for (let i = start; i < end; i++) {
      const k = geometry.index?.getX(i) ?? i;
      bounds.expandByPoint(point.fromBufferAttribute(position, k));
    }
    rows.push({ start, end, bounds });
  }
  return (visible) => {
    let first = count,
      last = 0;
    for (const row of rows)
      if (visible(row.bounds)) {
        first = Math.min(first, row.start);
        last = row.end;
      }
    geometry.setDrawRange(first, Math.max(0, last - first));
  };
}

export function roadVisibility(group) {
  const selectors = [];
  for (const mesh of group.children) {
    if (mesh.isInstancedMesh) {
      if (mesh.count < 360) continue;
      const reach = mesh.name.startsWith('Subsurface') ? 380 : 1800;
      selectors.push(hardwareRows(mesh, reach));
    } else if (mesh.geometry.hasAttribute('roadCoord')) {
      // The toes, ribs and thick underside carry the same station order
      // as the running surface. Trim all strips to their own visible span.
      selectors.push(glassRows(mesh));
    }
  }
  const frustum = new Frustum();
  const clip = new Matrix4();
  const padded = new Box3();
  const eye = new Vector3();
  let useLens = false;
  const visible = (bounds, reach = Infinity) => {
    const d = bounds.distanceToPoint(eye);
    // Preserve the shadow and local reflection neighbourhood on every side.
    return (
      d <= reach &&
      (d < 450 ||
        !useLens ||
        frustum.intersectsBox(padded.copy(bounds).expandByScalar(110)))
    );
  };
  return (camera) => {
    eye.copy(camera.position);
    useLens = camera.isPerspectiveCamera;
    if (useLens) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
    }
    for (const select of selectors) select(visible);
  };
}
