import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { createLifetime } from '../core/lifecycle.js';
import { SHIPS } from './catalog.js';
import {
  PILOT_FINISHES,
  STARTER_FINISHES,
  pilotFinishAvailable,
} from './pilot-finishes.js';
import { CONTRACTS } from '../progression/saga.js';
import { COURSE_IDS } from '../levels/access.js';
import { createPilot, fitPilot } from './cockpit/driver.js';

// Only read the GLB scene metadata. The test needs the actual steering
// pivot but none of the environment, cabin surfaces or textures.
async function cabinYoke(id) {
  const bytes = await readFile(
    new URL(`../../public/assets/ships/${id}/cockpit.glb`, import.meta.url),
  );
  const { nodes } = JSON.parse(
    bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)),
  );
  const pivot = nodes.find((node) => node.name === 'Yoke');
  const yoke = new Group();
  yoke.position.fromArray(pivot.translation);
  return yoke;
}

// Palm contact points on the right handles, in millimetres from the
// steering pivot. Mirror them for the left glove.
const palmContacts = {
  kestrel: [201, 50, 26],
  shrike: [201, 25, 18],
  bastion: [154, 8, 15],
  needle: [208, 19, 22],
};

for (const { id, liveryAccent } of SHIPS) {
  test(`${id} portrait and cockpit share one seated pose and suit`, async (t) => {
    const life = createLifetime();
    t.after(() => life.dispose());
    const yoke = await cabinYoke(id);
    const cabin = new Group();
    cabin.add(yoke);
    const cockpit = fitPilot(yoke, id, life);
    const { group, body, trim, update, setAppearance } = createPilot(
      yoke,
      id,
      life,
    );
    const skin = group.getObjectByName('Pilot');
    const arms = cabin.getObjectByName('Pilot');
    assert.equal(trim.getHex(), liveryAccent);
    assert.ok(body.children.some((mesh) => mesh.material === skin.material));
    assert.deepEqual(skin.geometry.index.array, arms.geometry.index.array);
    for (const [name, attribute] of Object.entries(skin.geometry.attributes)) {
      assert.deepEqual(attribute.array, arms.geometry.attributes[name].array);
    }
    const sleeves = skin.geometry.attributes.color;
    const jacket = body.children.find((mesh) => mesh.material === skin.material)
      .geometry.attributes.color;
    const factory = sleeves.array.slice();
    const chest = jacket.array.slice();
    function paint(style) {
      setAppearance(style);
      cockpit.setAppearance(style);
      assert.deepEqual(sleeves.array, arms.geometry.attributes.color.array);
    }
    paint({ gloves: '#000000' });
    const gloves = sleeves.array.slice();
    assert.ok(gloves.some((value, i) => value !== factory[i]));
    assert.deepEqual(jacket.array, chest);
    paint({ gloves: '#000000', jacket: '#00ff00' });
    assert.ok(jacket.array.some((value, i) => value !== chest[i]));
    assert.ok(sleeves.array.some((value, i) => value !== gloves[i]));
    for (let i = 0; i < gloves.length; i++)
      if (gloves[i] !== factory[i]) assert.equal(sleeves.array[i], 0);
    const version = sleeves.version;
    paint({ gloves: '#000000', jacket: '#00ff00', wake: '#ff00ff' });
    assert.equal(sleeves.version, version);
    paint({ gloves: null });
    assert.deepEqual(sleeves.array, factory);
    assert.deepEqual(jacket.array, chest);
    assert.equal(trim.getHex(), liveryAccent);
    let skins = 0;
    group.traverse((node) => {
      if (node.isSkinnedMesh) skins++;
      if (!node.isMesh) return;
      for (const attribute of Object.values(node.geometry.attributes))
        assert.ok(attribute.array.every(Number.isFinite), node.name);
    });
    assert.equal(skins, 1);
    // Arbitrary framing of the portrait must carry the complete rig.
    group.position.set(1, -2, 3);
    group.rotation.set(0.12, -0.47, 0.06);
    const point = new Vector3();
    const target = new Vector3();
    for (const angle of [0, -0.155, 0.155, 0]) {
      yoke.rotation.z = angle;
      update();
      cockpit.update();
      group.updateMatrixWorld();
      cabin.updateMatrixWorld();
      const { bones } = skin.skeleton;
      for (const [index, side] of [
        [0, -1],
        [3, 1],
      ]) {
        const wrist = bones[index].position;
        const elbow = bones[index + 1].position;
        const [x, y, z] = palmContacts[id];
        const palm = new Vector3(side * x, y, z)
          .multiplyScalar(0.001)
          .applyQuaternion(yoke.quaternion);
        const forearm = wrist.clone().sub(elbow);
        const bend = (forearm.angleTo(palm.sub(wrist)) * 180) / Math.PI;
        assert.ok(
          bend < (angle === 0 ? 1 : 10),
          `wrist bent ${bend}° at steer ${angle}`,
        );
      }
      for (const [i, bone] of bones.entries()) {
        bone.getWorldPosition(point);
        arms.skeleton.bones[i].getWorldPosition(target);
        assert.ok(group.worldToLocal(point).distanceTo(target) < 1e-6);
      }
      for (const [index, x] of [
        [2, 180],
        [5, -180],
      ]) {
        bones[index].getWorldPosition(point);
        const socket = body.localToWorld(target.set(x, 65, -12));
        assert.ok(point.distanceTo(socket) < 1e-6);
      }
    }
  });
}

test('Triple Crown needs all nine campaign Specials, independent of Quick Race finishes', () => {
  assert.equal(STARTER_FINISHES.length, 4);
  for (const { id } of STARTER_FINISHES)
    assert.equal(pilotFinishAvailable(id), true);
  const profile = {
    saga: CONTRACTS.map(({ id }) => id),
    apexFinished: true,
    finishedCourses: COURSE_IDS,
    specials: [],
  };
  assert.equal(pilotFinishAvailable('crown', profile), false);
  for (const id of COURSE_IDS) {
    profile.specials = COURSE_IDS.filter((course) => course !== id);
    assert.equal(pilotFinishAvailable('crown', profile), false, id);
  }
  profile.specials = COURSE_IDS;
  assert.equal(pilotFinishAvailable('crown', profile), true);
  assert.equal(pilotFinishAvailable('unknown', profile), false);
});

test('each helmet fits the same jacket and owns a distinct shell and lens', async (t) => {
  const life = createLifetime();
  t.after(() => life.dispose());
  const yoke = await cabinYoke('shrike');
  const { body, setFinish } = createPilot(yoke, 'shrike', life);
  const jacket = new Set(body.children);
  const parts = new Map();
  const released = new Set();
  for (const style of PILOT_FINISHES) {
    setFinish(style);
    const meshes = body.children.filter((mesh) => !jacket.has(mesh));
    assert.ok(meshes.every((mesh) => mesh.isMesh && mesh.parent === body));
    const inlays = meshes.filter(
      (mesh) => mesh.material.name === 'Carbon twill',
    );
    assert.equal(inlays.length, style.id === 'carbon' ? 1 : 0);
    if (inlays.length) {
      assert.ok(inlays[0].material.map.generateMipmaps);
      assert.equal(inlays[0].material.bumpMap, inlays[0].material.map);
      const dome = meshes.find((mesh) => mesh.material.name === 'Helmet shell');
      assert.equal(dome.material.map, null);
    }
    for (const mesh of meshes) {
      for (const attribute of Object.values(mesh.geometry.attributes))
        assert.ok(attribute.array.every(Number.isFinite), mesh.name);
      mesh.geometry.addEventListener('dispose', () =>
        released.add(mesh.geometry),
      );
    }
    const shape = {};
    for (const name of ['Helmet shell', 'Mirrored visor']) {
      const surfaces = meshes.filter((mesh) => mesh.material.name === name);
      assert.equal(surfaces.length, 1);
      const [surface] = surfaces;
      assert.equal(surface.name, style.name + ' / ' + name);
      shape[name] = surface.geometry.attributes.position.array;
      for (const previous of parts.values())
        assert.notDeepEqual(shape[name], previous.shape[name]);
    }
    parts.set(style.id, { meshes, shape });
  }
  setFinish(PILOT_FINISHES[0]);
  assert.deepEqual(body.children, [...jacket, ...parts.get('carbon').meshes]);
  life.dispose();
  for (const { meshes } of parts.values())
    for (const mesh of meshes) assert.ok(released.has(mesh.geometry));
});
