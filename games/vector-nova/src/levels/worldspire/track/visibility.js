import { Box3, BufferGeometry, DynamicDrawUsage, Mesh, Vector3 } from 'three';

// Keep all of the profile faces and four strips across the ivory, with the
// same station rows for each element. The bevels and copings still meet at
// distance. Only the full mesh supplies pickup and collision surfaces.
function simplifiedSweep(mesh, geometries, group) {
  const { rows, columns, start, end } = mesh.geometry.userData.sweep;
  const stride = (end - start) / (rows - 1) < 5 ? 4 : 1;
  const indices = [];
  let offset = 0;
  for (const width of columns) {
    const across = Math.ceil((width - 1) / 4);
    for (let i = 0; i < rows - 1; i += stride) {
      const next = Math.min(rows - 1, i + stride);
      for (let j = 0; j < width - 1; j += across) {
        const a = offset + i * width + j;
        const b = offset + next * width + j;
        const step = Math.min(width - 1 - j, across);
        indices.push(a, b, a + step, a + step, b, b + step);
      }
    }
    offset += rows * width;
  }
  const geometry = new BufferGeometry();
  for (const key of ['position', 'normal', 'uv', 'roadCoord']) {
    geometry.setAttribute(key, mesh.geometry.getAttribute(key));
  }
  geometry.setIndex(indices);
  geometry.boundingSphere = mesh.geometry.boundingSphere;
  geometries.add(geometry);
  const far = new Mesh(geometry, mesh.material);
  far.name = 'Worldspire / distant ' + mesh.name;
  far.visible = false;
  group.add(far);
  return far;
}

// Keep each row in a single draw. Repack only as a batch enters or leaves
// range. Bounds keep their original extent for the whole lifetime.
function selectRow(mesh, reach) {
  mesh.computeBoundingSphere();
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const data = mesh.instanceMatrix.array;
  const original = data.slice();
  const batches = [];
  const p = new Vector3();
  for (let i = 0; i < mesh.count;) {
    const first = i;
    const anchor = new Vector3().fromArray(original, i * 16 + 12);
    const bounds = new Box3();
    while (i < mesh.count) {
      p.fromArray(original, i * 16 + 12);
      if (p.distanceToSquared(anchor) > 500 ** 2) break;
      bounds.expandByPoint(p);
      i++;
    }
    batches.push({
      bounds,
      matrices: original.subarray(first * 16, i * 16),
      visible: true,
    });
  }
  return (eye) => {
    let changed = false;
    for (const batch of batches) {
      const visible = batch.bounds.distanceToPoint(eye) < reach;
      if (batch.visible !== visible) changed = true;
      batch.visible = visible;
    }
    if (!changed) return;
    mesh.count = 0;
    for (const batch of batches) {
      if (!batch.visible) continue;
      data.set(batch.matrices, mesh.count * 16);
      mesh.count += batch.matrices.length / 16;
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export function roadVisibility(group, geometries) {
  const checks = [];
  const spans = new Map();
  for (const mesh of [...group.children]) {
    if (mesh.isInstancedMesh) {
      const fine = /clasps|jade|rims|splices/.test(mesh.name);
      checks.push(selectRow(mesh, fine ? 1250 : 5200));
      continue;
    }
    mesh.geometry.computeBoundingBox();
    const sweep = mesh.geometry.userData.sweep;
    let bounds = mesh.geometry.boundingBox;
    const far = sweep && simplifiedSweep(mesh, geometries, group);
    if (sweep) {
      // All faces at this station change together to avoid transient cracks.
      if (!spans.has(sweep.start)) spans.set(sweep.start, new Box3());
      bounds = spans.get(sweep.start).union(bounds);
    }
    checks.push((eye) => {
      const d = bounds.distanceToPoint(eye);
      mesh.visible = d < (far ? 1080 : 5200);
      if (far) far.visible = !mesh.visible && d < 5200;
    });
  }
  return ({ camera } = {}) => {
    if (camera) for (const check of checks) check(camera.position);
  };
}
