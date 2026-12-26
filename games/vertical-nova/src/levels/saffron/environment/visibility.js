import * as T from 'three';

// One draw per material, compacting whole placements into the same instance
// buffer. Always keep nearby casters on all sides of the shadow camera.
export function createSceneryVisibility(rocks, fossils) {
  const rows = [];
  const transform = new T.Matrix4();
  for (const group of [rocks, fossils]) {
    group.traverse((mesh) => {
      // Leave tinted scree and individual hero meshes to normal culling.
      if (!mesh.isInstancedMesh || mesh.instanceColor || mesh.count < 2) return;
      const matrices = mesh.instanceMatrix.array.slice();
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.geometry.computeBoundingBox();
      const instances = Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, transform);
        const bounds = mesh.geometry.boundingBox
          .clone()
          .applyMatrix4(transform)
          .expandByScalar(75);
        return {
          bounds,
          data: matrices.subarray(i * 16, i * 16 + 16),
          active: true,
        };
      });
      rows.push({ mesh, instances });
    });
  }
  const frustum = new T.Frustum();
  const clip = new T.Matrix4();
  return (camera) => {
    const lens = camera?.isPerspectiveCamera;
    if (lens) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
    }
    for (const { mesh, instances } of rows) {
      let changed = false;
      for (const item of instances) {
        const visible =
          !lens ||
          item.bounds.distanceToPoint(camera.position) < 540 ||
          frustum.intersectsBox(item.bounds);
        if (visible !== item.active) changed = true;
        item.active = visible;
      }
      if (!changed) continue;
      let count = 0;
      for (const item of instances)
        if (item.active) mesh.instanceMatrix.array.set(item.data, count++ * 16);
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
