import * as T from 'three';

// Bake repeated scenic parts by district, sharing a draw and shadow pass.
// Parts can be authored in the local coordinates of a car or hinge.
export function batch(parent, geometry, material, name) {
  const frames = [],
    tones = [],
    pose = new T.Object3D();
  return {
    at(p, q, width, height, depth, color) {
      pose.position.copy(p);
      pose.quaternion.copy(q);
      pose.scale.set(width, height, depth);
      pose.updateMatrix();
      frames.push(pose.matrix.clone());
      tones.push(new T.Color(color));
    },
    finish() {
      if (!frames.length) return;
      const mesh = new T.InstancedMesh(geometry, material, frames.length);
      mesh.name = name;
      frames.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, tones[i]);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
  };
}

export function disposeScene(group) {
  const materials = new Set(),
    geometry = new Set();
  group.traverse((o) => {
    if (o.geometry) geometry.add(o.geometry);
    if (o.material) materials.add(o.material);
    if (o.isInstancedMesh) o.dispose();
  });
  for (const m of materials) m.dispose();
  for (const g of geometry) g.dispose();
  group.clear();
}
