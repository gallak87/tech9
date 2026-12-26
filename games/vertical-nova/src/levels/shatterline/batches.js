import { BatchedMesh, Matrix4, Mesh, Sphere, Vector3 } from 'three';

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

// Don't feed the whole 34 km plant to every camera. Cull by the actual
// transformed casting, so folded branches stay visible from their neighbours.
// Large silhouettes and mountain beds remain under ordinary frustum culling.
export function createPlantVisibility(group) {
  const last = new Vector3(Infinity, Infinity, Infinity),
    matrix = new Matrix4(),
    parts = [];
  group.traverse((object) => {
    if (!object.isBatchedMesh || object.userData.aoExclude) return;
    for (let id = 0; id < object.instanceCount; id++) {
      const sphere = object.getBoundingSphereAt(
        object.getGeometryIdAt(id),
        new Sphere(),
      );
      sphere.applyMatrix4(object.getMatrixAt(id, matrix));
      if (sphere.radius > 1700) continue;
      const limit = Math.min(16500, 7400 + 32 * sphere.radius);
      parts.push({
        object,
        id,
        center: sphere.center,
        limit: limit * limit,
        shown: true,
      });
    }
  });
  return (camera) => {
    if (!camera || camera.position.distanceToSquared(last) < 10000) return;
    last.copy(camera.position);
    for (const part of parts) {
      const visible = last.distanceToSquared(part.center) < part.limit;
      if (visible === part.shown) continue;
      part.shown = visible;
      part.object.setVisibleAt(part.id, visible);
    }
  };
}
