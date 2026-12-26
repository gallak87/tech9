import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DoubleSide, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createShip } from '../ships/index.js';
import { createGarageCanopy, removeProxyInterior } from './garage-canopy.js';

// Counts of the exported bows and roof strips in each material batch. Check
// that no fragments stay on the sill and no cabin hardware lifts with them.
const frames = {
  kestrel: { Edge: 512, Graphite: 695 },
  shrike: { edge: 455 },
  needle: { edge: 336, carbon: 616 },
  bastion: { edge: 352, carbon: 666 },
};
// Index ranges occupied by seats, belts and controls in the production
// GLBs. Preserve every other triangle, including the consoles between pads.
const proxyInterior = {
  Kestrel_Edge: [[3780, 1044]],
  Kestrel_Graphite: [
    [9330, 132],
    [9786, 132],
    [10242, 504],
  ],
  Kestrel_Mechanism: [[20376, 264]],
  Kestrel_Vermilion: [[0, 336]],
  shrike_accent: [[528, 264]],
  shrike_carbon: [[8796, 492]],
  shrike_edge: [[7788, 384]],
  needle_accent: [[852, 216]],
  needle_carbon: [[5070, 396]],
  needle_darkmetal: [[11994, 264]],
  needle_edge: [[8016, 318]],
  bastion_accent: [[528, 264]],
  bastion_carbon: [[5682, 336]],
  bastion_edge: [[2640, 1008]],
  bastion_metal: [[8496, 180]],
};

for (const [id, trim] of Object.entries(frames)) {
  test(`${id} canopy hinges as one piece and closes without changing the hull`, async (t) => {
    const bytes = await readFile(
      new URL(`../../public/assets/ships/${id}/${id}.glb`, import.meta.url),
    );
    const loader = new GLTFLoader();
    loader.register(() => ({
      name: 'KHR_texture_basisu',
      loadTexture: async () => new Texture(),
    }));
    const { scene } = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const ship = await createShip({ id, model: scene });
    t.after(() => ship.dispose());
    removeProxyInterior(ship.hull);
    const meshes = [];
    ship.hull.traverse((mesh) => {
      if (!mesh.isMesh) return;
      meshes.push(mesh);
      const indices = scene.getObjectByName(mesh.name).geometry.index.array;
      const removed = proxyInterior[mesh.material.name];
      const expected = removed
        ? indices.filter((_, i) =>
            removed.every(([start, count]) => i < start || i >= start + count),
          )
        : indices;
      assert.deepEqual(mesh.geometry.index.array, expected, mesh.name);
    });
    const glass = meshes.find((mesh) => mesh.material.name.endsWith('_Glass'));
    const { side, forceSinglePass } = glass.material;
    const { position } = glass.geometry.attributes;
    const hinge = new Vector3(0, Infinity, glass.geometry.boundingBox.min.z);
    for (let i = 0; i < position.count; i++)
      if (position.getZ(i) === hinge.z)
        hinge.y = Math.min(hinge.y, position.getY(i));

    const canopy = createGarageCanopy(ship);
    assert.equal(glass.material.side, DoubleSide);
    assert.equal(glass.material.forceSinglePass, true);
    const version = glass.material.version;
    canopy.setOpen(0.5);
    canopy.setOpen(1);
    assert.equal(glass.material.version, version);
    assert.ok(glass.geometry.boundingBox.max.y > 2);
    const axis = new Vector3(1, 0, 0);
    const rest = new Vector3(),
      lifted = new Vector3();
    for (const mesh of meshes) {
      const source = scene.getObjectByName(mesh.name).geometry.attributes;
      const { position } = mesh.geometry.attributes;
      let count = 0;
      for (let i = 0; i < position.count; i++) {
        rest.fromBufferAttribute(source.position, i);
        lifted.fromBufferAttribute(position, i);
        if (rest.equals(lifted)) continue;
        count++;
        rest
          .sub(hinge)
          .applyAxisAngle(axis, (-61 * Math.PI) / 180)
          .add(hinge);
        assert.ok(lifted.distanceTo(rest) < 1e-6, mesh.name);
      }
      // The two corners of the rear pane lie on the hinge.
      const expected =
        mesh === glass
          ? position.count - 2
          : (trim[mesh.material.name.split('_').at(-1)] ?? 0);
      assert.equal(count, expected, mesh.name);
    }
    canopy.setOpen(0);
    canopy.setOpen(0.3);
    canopy.dispose();
    assert.equal(glass.material.side, side);
    assert.equal(glass.material.forceSinglePass, forceSinglePass);
    for (const mesh of meshes) {
      const source = scene.getObjectByName(mesh.name).geometry.attributes;
      for (const key of ['position', 'normal'])
        assert.deepEqual(
          mesh.geometry.attributes[key].array,
          source[key].array,
          mesh.name,
        );
    }
  });
}
