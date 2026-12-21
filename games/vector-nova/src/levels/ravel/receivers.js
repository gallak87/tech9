import * as T from 'three';

// A pair of raked tension pylons straddles each catch. The two illuminated
// heads are visible over the lip while the receiving surface is below it.
export function createReceiverMasts(track) {
  const group = new T.Group();
  group.name = 'Ravel / receiver fairleads';
  const cube = new T.BoxGeometry();
  const drum = new T.CylinderGeometry(1, 1, 1, 20);
  const metal = (color, roughness) =>
    new T.MeshStandardMaterial({ color, roughness, metalness: 0.63 });
  const copper = metal('#c37646', 0.36),
    ceramic = metal('#ebdecb', 0.42),
    iron = metal('#23343c', 0.5);
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(0.33, 2.7, 2.35) });
  const instances = new Map();
  for (const jump of track.mandatoryJumps) {
    const s = jump.landingStart + 40,
      frame = track.sample(s);
    const scale = jump.hero ? 2.55 : 1;
    for (const side of [-1, 1]) {
      const at = (a, h, d = 0) =>
        frame.position
          .clone()
          .addScaledVector(frame.right, side * (100 + a * scale))
          .addScaledVector(frame.up, h * scale)
          .addScaledVector(frame.tangent, d * scale);
      function member(mat, a, b, w, depth = w, geo = cube) {
        const delta = b.clone().sub(a);
        const matrix = new T.Matrix4().compose(
          a.clone().lerp(b, 0.5),
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            delta.clone().normalize(),
          ),
          new T.Vector3(w * scale, delta.length(), depth * scale),
        );
        if (!instances.has(geo)) instances.set(geo, new Map());
        const batch = instances.get(geo);
        if (!batch.has(mat)) batch.set(mat, []);
        batch.get(mat).push(matrix);
      }
      const base = at(10, -31);
      member(iron, base, at(36, 140), 14, 14);
      member(iron, at(39, -30), at(36, 140), 6, 9);
      member(ceramic, at(11, -26, -7), at(35, 135, -7), 12, 4);
      member(iron, at(9, -24, -10), at(33, 134, -10), 6, 2);
      member(lamp, at(13, 7, -11), at(32, 132, -11), 2.4, 1);
      member(iron, at(4, -29), at(45, -29), 13, 18);
      member(iron, at(22, -16), at(39, 130), 2.5);
      for (let i = 0; i < 6; i++) {
        const y = i * 21;
        member(copper, at(15 + y * 0.15, y), at(39, y + 17), 3, 5);
        member(iron, at(15 + y * 0.15, y), at(39, y), 3, 5);
      }
      for (const z of [-12, 0, 12]) {
        member(
          z ? ceramic : iron,
          at(35, 140, z - 5),
          at(35, 140, z + 5),
          z ? 14 : 12,
          z ? 14 : 12,
          drum,
        );
      }
      member(copper, at(35, 140, -22), at(35, 140, -17), 10, 10, drum);
      member(lamp, at(35, 140, -23), at(35, 140, -22), 6, 6, drum);
      // Triangulate the head against the two outboard shoes.
      for (const z of [-18, 18]) {
        const foot = at(42, -30, z);
        member(iron, base, foot, 9, 11);
        for (let i = 0; i < 4; i++)
          member(
            copper,
            at(35, 140, 0),
            at(42, -30, z * (1 + i * 0.13)),
            0.65,
            0.65,
          );
      }
    }
    memberBridge(frame, scale);
  }
  function memberBridge(frame, k) {
    const width = 2 * (100 + 10 * k);
    instances
      .get(cube)
      .get(iron)
      .push(
        new T.Matrix4().compose(
          frame.position.clone().addScaledVector(frame.up, -30 * k),
          frame.quaternion,
          new T.Vector3(width, 6 * k, 12 * k),
        ),
      );
  }
  for (const [geometry, batch] of instances)
    for (const [material, ms] of batch) {
      const mesh = new T.InstancedMesh(geometry, material, ms.length);
      mesh.name = 'Ravel / paired fairleads';
      ms.forEach((m, i) => mesh.setMatrixAt(i, m));
      group.add(mesh);
    }
  return {
    group,
    dispose() {
      for (const mesh of group.children) mesh.dispose();
      group.clear();
      for (const resource of [cube, drum, copper, iron, ceramic, lamp])
        resource.dispose();
    },
  };
}
