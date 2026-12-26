import {
  Box3,
  BufferAttribute,
  DynamicDrawUsage,
  Frustum,
  Matrix4,
  Vector3,
} from 'three';

// Compile contiguous stretches once. Keep the driving index intact for the
// pickup projector. Only compact the decorative sweep indices and hardware,
// never the geometry submitted to the collision builder.
function batches(mesh) {
  const instanced = mesh.isInstancedMesh;
  const { geometry } = mesh;
  const attribute = instanced ? mesh.instanceMatrix : geometry.index;
  if (!attribute || attribute.count < (instanced ? 150 : 4500)) return null;
  const deck = mesh.userData.drivingSurface;
  const src = deck ? attribute.array : attribute.array.slice();
  const stride = instanced ? 16 : 1;
  const size = instanced ? 32 : deck ? 5040 : 360;
  const rows = [];
  const p = new Vector3();
  const { position } = geometry.attributes;
  for (let i = 0; i < attribute.count; i += size) {
    const stop = Math.min(i + size, attribute.count);
    const bounds = new Box3();
    for (let k = i; k < stop; k++) {
      if (instanced) p.fromArray(src, k * 16 + 12);
      else p.fromBufferAttribute(position, src[k]);
      bounds.expandByPoint(p);
    }
    bounds.expandByScalar(instanced ? 55 : 28);
    rows.push({
      bounds,
      i,
      stop,
      source: src.subarray(i * stride, stop * stride),
      active: true,
    });
  }
  if (!deck) attribute.setUsage(DynamicDrawUsage);
  return (visible) => {
    let changed = false;
    for (const row of rows) {
      const active = visible(row.bounds, instanced);
      if (active !== row.active) changed = true;
      row.active = active;
    }
    if (!changed) return;
    if (deck) {
      const first = rows.find((row) => row.active);
      const last = rows.findLast((row) => row.active);
      if (!first) geometry.setDrawRange(0, 0);
      else geometry.setDrawRange(first.i, last.stop - first.i);
      return;
    }
    let count = 0;
    for (const row of rows) {
      if (!row.active) continue;
      attribute.array.set(row.source, count * stride);
      count += row.stop - row.i;
    }
    if (instanced) mesh.count = count;
    else geometry.setDrawRange(0, count);
    if (count) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * stride);
      attribute.needsUpdate = true;
    }
  };
}

export function helionVisibility(group) {
  const updates = [];
  group.traverse((object) => {
    if (!object.isMesh) return;
    const g = object.geometry;
    if (
      !object.isInstancedMesh &&
      !g.index &&
      g.attributes.position.count > 4500
    ) {
      // Static observatory batches arrive as flat triangles. Give them an
      // independent draw list so distant sectors can stay out of both passes.
      const n = g.attributes.position.count;
      const indices = n <= 65534 ? new Uint16Array(n) : new Uint32Array(n);
      for (let i = 0; i < n; i++) indices[i] = i;
      g.setIndex(new BufferAttribute(indices, 1));
    }
    const update = batches(object);
    if (update) updates.push(update);
  });
  const clip = new Matrix4();
  const frustum = new Frustum();
  const eye = new Vector3();
  let reach;
  const visible = (bounds, instanced) => {
    const d = bounds.distanceToPoint(eye);
    return (
      d < 375 || ((!instanced || d < reach) && frustum.intersectsBox(bounds))
    );
  };
  return ({ camera, settings } = {}) => {
    if (!camera?.isPerspectiveCamera) return;
    camera.updateMatrixWorld();
    eye.copy(camera.position);
    reach = settings?.quality === 'low' ? 625 : 940;
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const update of updates) update(visible);
  };
}
