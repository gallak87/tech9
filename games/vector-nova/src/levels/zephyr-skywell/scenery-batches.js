import * as T from 'three';

// Assemblies own their source resources. Small spatial batches borrow those
// resources; genuine coarse source-mesh LODs retain the distant district forms.
export function batchSkywellScenery(
  objects,
  { cellSize = 950, farGeometries = new Map(), skyline = new Map() } = {},
) {
  const group = new T.Group();
  group.name = 'Skywell / spatially instanced limestone districts';
  const batches = new Map();
  const lods = [];
  const contactShadows = [];
  const bounds = new T.Box3();
  for (const object of objects) {
    object.updateWorldMatrix(true, true);
    const cell = object.position.clone().divideScalar(cellSize).floor();
    object.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      // This established shader uses normalMatrix for its authored across-flow
      // vector. Preserve its full model matrix rather than changing that frame.
      if (mesh.geometry.attributes.flowRight) {
        const draw = new T.Mesh(mesh.geometry, mesh.material);
        draw.matrixAutoUpdate = false;
        draw.matrix.copy(mesh.matrixWorld);
        draw.userData = { ...mesh.userData };
        draw.name = `Skywell / source-framed ${mesh.name}`;
        draw.castShadow = false;
        draw.receiveShadow = true;
        group.add(draw);
        return;
      }
      const materials = [mesh.material].flat();
      const key = `${cell.x},${cell.y},${cell.z}:${mesh.geometry.uuid}:${materials.map((m) => m.uuid).join(',')}`;
      if (!batches.has(key)) batches.set(key, { source: mesh, entries: [] });
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      batches.get(key).entries.push({
        matrix: mesh.matrixWorld.clone(),
        bounds: bounds.clone(),
      });
    });
  }
  function draw(source, geometry, entries, label) {
    const mesh = new T.InstancedMesh(geometry, source.material, entries.length);
    mesh.name = `Skywell ${label} / ${source.name}`;
    mesh.userData = { ...source.userData };
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    entries.forEach((entry, index) => mesh.setMatrixAt(index, entry.matrix));
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    if (!mesh.userData.aoExclude) contactShadows.push(mesh);
    group.add(mesh);
    return mesh;
  }
  for (const { source, entries } of batches.values()) {
    const near = draw(source, source.geometry, entries, 'near');
    for (const entry of entries) entry.draw = near;
    // Drop only relief and loose hardware. Spires, arches and coloured
    // glass carry the skyline even when their stonework is simplified.
    const limit =
      /hanging garden|suspension caps|__rock_light|shattered leaded petals/.test(
        source.name,
      )
        ? 510
        : /fluted aisle|undercroft|belfry footing|gilt rose filigree/.test(
              source.name,
            )
          ? 1150
          : Infinity;
    const middle = skyline.get(source.geometry)?.userData.clerestory
      ? skyline.get(source.geometry)
      : (farGeometries.get(source.geometry) ?? source.geometry);
    const distant = skyline.get(source.geometry) ?? middle;
    const far =
      middle === source.geometry ? near : draw(source, middle, entries, 'far');
    const horizon =
      distant === middle ? far : draw(source, distant, entries, 'far');
    if (near === horizon && !Number.isFinite(limit)) continue;
    const draws = [...new Set([near, far, horizon])];
    for (const mesh of draws) if (mesh !== near) mesh.count = 0;
    lods.push({ near, far, horizon, entries, draws, limit });
  }
  const lastCamera = new T.Vector3(Infinity, Infinity, Infinity);
  let disposed = false;
  return {
    group,
    update(camera) {
      if (
        disposed ||
        !camera ||
        lastCamera.distanceToSquared(camera.position) < 16 ** 2
      )
        return;
      lastCamera.copy(camera.position);
      for (const { near, far, horizon, entries, draws, limit } of lods) {
        let changed = false;
        for (const entry of entries) {
          const distance = entry.bounds.distanceToPoint(camera.position);
          const mesh =
            distance > limit
              ? null
              : distance < 315
                ? near
                : distance < 875
                  ? far
                  : horizon;
          if (entry.draw === mesh) continue;
          entry.draw = mesh;
          changed = true;
        }
        if (!changed) continue;
        for (const mesh of draws) mesh.count = 0;
        for (const { draw, matrix } of entries)
          if (draw) draw.setMatrixAt(draw.count++, matrix);
        for (const mesh of draws) {
          mesh.visible = mesh.count > 0;
          if (mesh.visible) {
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingBox();
            mesh.computeBoundingSphere();
          }
        }
      }
      // Like Basilica, keep close contact shading on the architecture.
      // Distant spires and their fine metalwork need only the beauty pass.
      for (const mesh of contactShadows) {
        if (mesh.count)
          mesh.userData.aoExclude =
            mesh.boundingSphere.distanceToPoint(camera.position) > 155;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of group.children)
        if (mesh.isInstancedMesh) mesh.dispose();
      group.clear();
    },
  };
}
