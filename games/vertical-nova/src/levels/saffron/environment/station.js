import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beam, createResources, horizontalFrame } from './geometry.js';

export function createSurveyStation(track, survey, materials, resources) {
  const group = new T.Group();
  const parts = createResources();
  group.name = 'Saffron / bone-suspended Ochre Anchorage survey station';
  const frame = horizontalFrame(track, 85);
  group.position.copy(frame.position).addScaledVector(frame.right, -91);
  group.quaternion.copy(frame.quaternion);
  function box(name, dimensions, position, material) {
    const mesh = new T.Mesh(
      parts.geometry(new T.BoxGeometry(...dimensions)),
      material,
    );
    mesh.name = `Saffron / station ${name}`;
    mesh.position.set(...position);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  box('suspended survey platform', [42, 2.3, 43], [0, 8, 0], materials.ceramic);
  box('lower structural hull', [34, 3, 32], [0, 5.8, 0], materials.dark);
  box('field laboratory', [24, 7, 22], [1, 12.5, 3], materials.ceramic);
  box('smoked panoramic window', [24.3, 3.4, 14], [1, 13, 3], materials.window);
  box('laboratory roof', [29, 1.2, 27], [1, 16.5, 3], materials.ceramic);
  box('arrival apron', [15, 1.1, 16], [26, 7.6, -7], materials.dark);
  for (const x of [-18, 18]) {
    const root = new T.Vector3(x * 1.3, 0, 13)
      .applyQuaternion(group.quaternion)
      .add(group.position);
    const floorY = survey.heightAt(root.x, root.z) - group.position.y - 6;
    const points = [
      new T.Vector3(x * 1.3, floorY, 13),
      new T.Vector3(x * 1.28, 12, 8),
      new T.Vector3(x, 33, 0),
      new T.Vector3(x * 0.45, 38, -8),
    ];
    const bone = new T.Mesh(
      parts.geometry(
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, 3.8, 7, false),
      ),
      materials.bone,
    );
    bone.name = 'Saffron / excavated station suspension fossil';
    bone.castShadow = true;
    group.add(bone);
    for (const z of [-15, 15]) {
      beam(
        group,
        parts,
        'Saffron / taut station suspension cables',
        new T.Vector3(x, 31, -1),
        new T.Vector3(x, 9, z),
        0.23,
        materials.dark,
      );
    }
    box('warm instrument lamp', [0.9, 2, 0.9], [x, 10, -18], materials.signal);
  }
  beam(
    group,
    parts,
    'Saffron / observatory antenna mast',
    new T.Vector3(-12, 16, 10),
    new T.Vector3(-12, 33, 10),
    0.45,
    materials.dark,
  );
  const dish = new T.Mesh(
    parts.geometry(
      new T.SphereGeometry(4.5, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.36),
    ),
    materials.ceramic,
  );
  dish.name = 'Saffron / survey dish';
  dish.position.set(-12, 32, 10);
  dish.rotation.z = -0.6;
  group.add(dish);
  for (const z of [-10, -5, 0, 5, 10]) {
    box('reinforced slotted floor', [3, 0.5, 2], [14, 9.6, z], materials.dark);
  }
  for (const x of [-16, -7, 3])
    box('equipment crate', [4, 3, 4], [x, 10.8, -15], materials.dark);
  const sail = new T.Mesh(
    parts.geometry(new T.PlaneGeometry(24, 16, 3, 2)),
    materials.cloth,
  );
  const positions = sail.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setZ(i, Math.cos(positions.getX(i) / 12) * 2.3);
  sail.geometry.computeVertexNormals();
  sail.name = 'Saffron / anchored ochre sun canopy';
  sail.position.set(0, 24, -16);
  sail.rotation.x = -1.1;
  group.add(sail);
  sail.updateMatrix();
  // Tension the corners between the fossil spars and the instrument deck.
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      beam(
        group,
        parts,
        'Saffron / canopy guy line',
        new T.Vector3(12 * x, 8 * y, Math.cos(1) * 2.3).applyMatrix4(
          sail.matrix,
        ),
        new T.Vector3(18 * x, y > 0 ? 31 : 9, y > 0 ? -1 : -17),
        0.12,
        materials.dark,
      );
    }
  }
  // Deep reveals, window mullions, structural deck ribs and rooftop vents
  // share material batches with the larger suspended lab.
  for (const sign of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      box(
        'mullion',
        [0.34, 4.4, 0.24],
        [1 + sign * 12.24, 13, 3 + i * 2.25],
        materials.dark,
      );
      if (sign === 1)
        box('deck rib', [1.4, 1.15, 38], [i * 5.75, 6.42, 0], materials.dark);
    }
    box(
      'sill beacon',
      [0.14, 0.24, 25],
      [1 + sign * 14.54, 16.3, 3],
      materials.signal,
    );
    box('apron beam', [1.2, 1.5, 40], [sign * 20, 7.5, 0], materials.dark);
    box(
      'heat exchanger',
      [6, 1.2, 13],
      [1 + sign * 6, 17.6, 5],
      materials.dark,
    );
    for (let i = 0; i < 11; i++)
      box(
        'vent',
        [5.4, 0.4, 0.48],
        [1 + sign * 6, 18.3, i * 1.13 - 0.7],
        materials.ceramic,
      );
  }
  const batches = new Map();
  for (const mesh of group.children) {
    mesh.updateMatrix();
    if (!batches.has(mesh.material)) batches.set(mesh.material, []);
    batches.get(mesh.material).push(mesh.geometry.applyMatrix4(mesh.matrix));
  }
  group.clear();
  for (const [material, pieces] of batches) {
    const geometry = resources.geometry(mergeGeometries(pieces));
    const batch = new T.Mesh(geometry, material);
    batch.name = 'Saffron / station ' + material.name;
    batch.castShadow = batch.receiveShadow = true;
    group.add(batch);
  }
  parts.dispose();
  return group;
}
