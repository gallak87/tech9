import { BatchedMesh, Matrix4, Mesh } from 'three';

// The kit exports the same palette in separate GLBs. Share matching finishes
// across exports, but retain one culling bound per placed part and per camera.
export function placeShatterlineKit(group, scenes, placements) {
  const groups = new Map();
  for (const [asset, scene] of scenes) {
    const sites = placements.filter((p) => p.asset === asset);
    if (!sites.length) continue;
    const distant = asset === 'geology-distant-range';
    scene.updateMatrixWorld(true);
    scene.traverse((part) => {
      if (!part.isMesh) return;
      const { material, geometry } = part;
      if (material.transparent) {
        for (const site of sites) {
          const mesh = new Mesh(geometry, material);
          mesh.matrixAutoUpdate = false;
          mesh.matrix.multiplyMatrices(site.matrix, part.matrixWorld);
          mesh.userData.placementIds = [site.id];
          mesh.userData.aoExclude = distant;
          mesh.receiveShadow = true;
          group.add(mesh);
        }
        return;
      }
      const finish = material.toJSON();
      delete finish.uuid;
      const key = JSON.stringify([distant, finish]);
      if (!groups.has(key)) groups.set(key, { material, distant, parts: [] });
      groups.get(key).parts.push({ part, sites });
    });
  }
  const transform = new Matrix4();
  for (const { material, distant, parts } of groups.values()) {
    const mesh = new BatchedMesh(
      parts.reduce((sum, e) => sum + e.sites.length, 0),
      parts.reduce(
        (sum, e) => sum + e.part.geometry.attributes.position.count,
        0,
      ),
      parts.reduce((sum, e) => sum + (e.part.geometry.index?.count ?? 0), 0),
      material,
    );
    mesh.name = `Shatterline kit / ${material.name}`;
    mesh.sortObjects = false;
    mesh.castShadow = !distant;
    mesh.receiveShadow = true;
    mesh.userData.aoExclude = distant;
    mesh.userData.placementIds = [];
    for (const { part, sites } of parts) {
      const geometryId = mesh.addGeometry(part.geometry);
      for (const site of sites) {
        const id = mesh.addInstance(geometryId);
        mesh.setMatrixAt(
          id,
          transform.multiplyMatrices(site.matrix, part.matrixWorld),
        );
        mesh.userData.placementIds[id] = site.id;
      }
    }
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
    group.add(mesh);
  }
}

// batchStaticWorld already disposed its replaced sources. A BatchedMesh owns
// its packed buffers, while multiple ordinary instances can share a geometry.
export function disposeShatterlineGeometry(group, geometries = new Set()) {
  group.traverse((o) => {
    if (o.isBatchedMesh) o.dispose();
    else {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) geometries.add(o.geometry);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  geometries.clear();
}
