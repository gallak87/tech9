import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readModelFile } from '../../../tools/level-model-files.mjs';
import { createSkywellTrack } from './track/model.js';
import { createSkywellWaterways } from './waterways.js';
import { createZephyrWater } from '../zephyr/environment/water.js';

test('the actual canal and basin water clears its opaque bed and stays inside the masonry banks', () => {
  const track = createSkywellTrack(),
    texture = new T.Texture(),
    water = createZephyrWater(track, texture),
    waterways = createSkywellWaterways({
      track,
      stoneTexture: texture,
      water,
      place: () => new T.Group(),
    }),
    matrix = new T.Matrix4(),
    point = new T.Vector3(),
    ray = new T.Raycaster(),
    down = new T.Vector3(0, -1, 0);
  try {
    waterways.group.updateWorldMatrix(true, true);
    for (const district of waterways.group.children) {
      const bed = district.children.find((part) =>
        part.name.endsWith('contained canal and receiver'),
      );
      for (const flow of district.children.filter((part) =>
        /stepped silver flow|receiving water/.test(part.name),
      )) {
        for (let index = 0; index < flow.count; index++) {
          flow.getMatrixAt(index, matrix);
          point
            .set(0, 0, 0)
            .applyMatrix4(matrix)
            .applyMatrix4(flow.matrixWorld);
          ray.set(point.clone().add(new T.Vector3(0, 1000, 0)), down);
          const bedHit = ray.intersectObject(bed)[0];
          assert.ok(bedHit, `${flow.name} has a real contained bed`);
          const clearance = point.y - bedHit.point.y;
          assert.ok(
            clearance >= 0.25 && clearance < 1,
            `${flow.name} ${index} must be visible above its bed, not buried or floating (${clearance} m)`,
          );
        }
      }
    }
  } finally {
    waterways.dispose();
    water.dispose();
    texture.dispose();
  }
});

test('silver drops clear the source rock, meet the basin and share Zephyr time', async (t) => {
  const track = createSkywellTrack();
  const texture = new T.Texture();
  const water = createZephyrWater(track, texture);
  const library = {};
  const placed = [];
  const resources = new Set();
  let waterways;
  t.after(() => {
    waterways?.dispose();
    water.dispose();
    texture.dispose();
    for (const resource of resources) resource.dispose();
  });
  for (const name of [
    'aqueduct-source',
    'island-terrace',
    'island-shard',
    'waterfall',
  ]) {
    const data = await readModelFile(
      new URL(
        `../../../public/assets/levels/zephyr/${name}.glb.gz`,
        import.meta.url,
      ),
    );
    const { scene } = await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      '',
    );
    library[name] = scene;
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      resources.add(mesh.material);
      if (/water/i.test(mesh.material.name)) water.finishMesh(mesh);
      resources.add(mesh.geometry);
      if (name.startsWith('island')) mesh.visible = /__rock/.test(mesh.name);
    });
  }
  function place(name, distance, { position, yaw = 0, scale = [1, 1, 1] }) {
    const object = library[name].clone();
    const { tangent } = track.sample(distance);
    object.position.copy(position);
    object.rotation.y = Math.atan2(tangent.x, tangent.z) + yaw;
    object.scale.fromArray(scale);
    placed.push({ name, object });
    return object;
  }
  waterways = createSkywellWaterways({
    track,
    water,
    place,
    stoneTexture: texture,
  });
  const curtain = new T.Group();
  const crossing = track.sample(track.curtains[0].s);
  curtain.position.copy(crossing.position);
  curtain.rotation.y = Math.atan2(crossing.tangent.x, crossing.tangent.z);
  waterways.addVeilAqueduct(curtain);
  waterways.group.updateWorldMatrix(true, true);
  for (const { object } of placed) object.updateWorldMatrix(true, true);
  const falls = placed.filter(({ name }) => name === 'waterfall');
  assert.equal(falls.length, 9);
  const ray = new T.Raycaster();
  const down = new T.Vector3(0, -1, 0);
  const materials = new Set();
  for (const { object } of falls) {
    const district = object.userData.skywellDistrict;
    const inDistrict = (part) => part.userData.skywellDistrict === district;
    const assembly = waterways.group.children.find(inDistrict);
    const solid = [],
      basins = [],
      foam = [];
    assembly.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (!mesh.userData.skywellWater) solid.push(mesh);
      if (/receiving water|Veil basins/.test(mesh.name)) basins.push(mesh);
      if (mesh.geometry.attributes.sprayOrigin) {
        materials.add(mesh.material);
        if (/impact/.test(mesh.name)) foam.push(mesh);
      }
    });
    for (const part of placed)
      if (part.name !== 'waterfall' && inDistrict(part.object))
        part.object.traverseVisible((mesh) => {
          if (mesh.isMesh && !mesh.geometry.attributes.flowRight)
            solid.push(mesh);
        });
    const crest = object.position;
    const point = (x, z) => object.localToWorld(new T.Vector3(x, 0, z));
    const depth = object.scale.y * 360;
    ray.set(point(0, -1), down);
    assert.ok(
      ray.intersectObjects(solid, false)[0]?.distance < 1,
      `${object.name} starts at a supported lip`,
    );
    for (const x of [-26, 0, 26]) {
      ray.set(point(x, 0.1), down);
      assert.ok(
        ray.intersectObjects(solid, false)[0]?.distance >= depth - 1,
        `${object.name} clears the upper island`,
      );
      ray.set(point(x, 22), down);
      const hit = ray.intersectObjects(basins, false)[0];
      assert.ok(
        hit && Math.abs(hit.distance - depth) < 0.6,
        `${object.name} enters its receiving basin`,
      );
      if (x === 0)
        assert.ok(
          foam.some(
            (mesh) =>
              mesh.getWorldPosition(new T.Vector3()).distanceTo(hit.point) < 1,
          ),
          `foam meets ${object.name} at ${crest.y - depth}`,
        );
    }
  }
  assert.equal(materials.size, 2);
  for (const material of materials) {
    const shader = { ...T.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.waterTime, water.clock);
  }
  water.update({ time: 4, settings: {} });
  assert.equal(water.clock.value, 4);
  water.update({ time: 6, settings: { reducedMotion: true } });
  assert.equal(water.clock.value, 0);
});
