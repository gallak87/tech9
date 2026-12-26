import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLevel3Track } from '../track/model.js';
import { createNacreEnvironment } from './index.js';
import { nacreSupportSprayAnchors } from './marine-weather.js';
import {
  NACRE_WAVE_HEIGHT_BOUND,
  NACRE_WAVE_HORIZONTAL_BOUND,
} from './ocean-waves.js';

test('Nacre keeps the ceiling, light shafts and sea contacts aligned on both grids', () => {
  const track = createLevel3Track();
  const env = createNacreEnvironment(track);
  const scene = new T.Scene();
  const ocean = env.children.find(
    (mesh) => mesh.material?.uniforms?.trenchHaze,
  );
  const shafts = env.getObjectByName('Nacre / refracted light in the trench');
  const contacts = nacreSupportSprayAnchors(track);
  const point = new T.Vector3();
  try {
    assert.ok(shafts.renderOrder > ocean.renderOrder);
    for (const quality of ['low', 'high']) {
      env.userData.updateScene(scene, track.sample(4320).position, 12, {
        quality,
      });
      assert.equal(shafts.visible, true);
      assert.equal(shafts.material.uniforms.time.value, 12);
      assert.equal(
        ocean.material.uniforms.trenchDensity.value,
        scene.fog.density,
      );
      assert.equal(
        ocean.material.uniforms.trenchHaze.value.getHex(),
        scene.fog.color.getHex(),
      );
      const { position, seaContact } = ocean.geometry.attributes;
      assert.equal(seaContact.count, position.count);
      assert.equal(seaContact.normalized, true);
      const peaks = contacts.map(() => 0);
      let longest = 0;
      const index = ocean.geometry.index;
      for (let i = 0; i < position.count; i++) {
        if (seaContact.getX(i) === 0) continue;
        point.fromBufferAttribute(position, i).add(ocean.position);
        contacts.forEach((site, j) => {
          if (point.distanceToSquared(site.position) < 100)
            peaks[j] = Math.max(peaks[j], seaContact.getX(i));
        });
      }
      assert.ok(peaks.length && peaks.every((weight) => weight > 0.85));
      // The early out must be beyond *every* incident triangle, including
      // the coarsest offshore cell and any displacement of its neighbours.
      const other = new T.Vector3();
      for (let i = 0; i < index.count; i += 3) {
        for (let j = 0; j < 3; j++) {
          point.fromBufferAttribute(position, index.getX(i + j));
          other.fromBufferAttribute(position, index.getX(i + ((j + 1) % 3)));
          longest = Math.max(longest, point.distanceToSquared(other));
        }
      }
      assert.ok(
        Number(ocean.material.defines.NACRE_WAVE_GUARD) >=
          Math.sqrt(longest) +
            Math.hypot(NACRE_WAVE_HEIGHT_BOUND, NACRE_WAVE_HORIZONTAL_BOUND),
      );
      env.userData.updateScene(scene, track.sample(4320).position, 14, {
        quality,
        reducedMotion: true,
      });
      assert.equal(shafts.material.uniforms.time.value, 0);
      env.userData.updateScene(scene, track.sample(0).position, 15, {
        quality,
      });
      assert.equal(shafts.visible, false);
    }
  } finally {
    env.userData.dispose();
  }
});

test('Nacre reef colonies root just below the uppermost rock, including overlapping garden shelves', () => {
  const track = createLevel3Track();
  const env = createNacreEnvironment(track);
  const stone = [];
  const colonies = [];
  try {
    env.updateMatrixWorld(true);
    env.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      if (/ \/ (trenchWall|reefRockA|reefRockB) \//.test(mesh.name)) {
        mesh.material.side = T.DoubleSide;
        stone.push(mesh);
      }
      if (/ \/ (fan|canopyFan|plateCoral|ribbon) \//.test(mesh.name))
        colonies.push(mesh);
    });
    assert.equal(colonies.length, 5);
    const ray = new T.Raycaster(undefined, new T.Vector3(0, -1, 0));
    const point = new T.Vector3();
    const matrix = new T.Matrix4();
    for (const mesh of colonies) {
      const { position, uv } = mesh.geometry.attributes;
      const ribbon = mesh.name.includes(' / ribbon / ');
      if (!ribbon) {
        assert.equal(uv.count, position.count);
        assert.ok(uv.array.every(Number.isFinite));
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        point.setFromMatrixPosition(matrix);
        ray.ray.origin.set(point.x, track.waterY + 100, point.z);
        const surface = ray.intersectObjects(stone, false)[0]?.point.y;
        assert.ok(surface >= point.y, `Floating ${mesh.name} ${i}`);
        assert.ok(surface - point.y < 2, `Buried ${mesh.name} ${i}`);
        for (let j = 0; j < position.count; j++) {
          point.fromBufferAttribute(position, j).applyMatrix4(matrix);
          assert.ok(point.y < track.waterY, `Exposed ${mesh.name} ${i}`);
        }
      }
    }
  } finally {
    env.userData.dispose();
  }
});

test('Nacre loose stone intersects the rendered floor in the shelter of the reef', () => {
  const env = createNacreEnvironment(createLevel3Track());
  try {
    const floor = env.getObjectByName(
      'Nacre / sculpted deepwater sediment basin',
    );
    const blocks = env.getObjectByName(
      'Nacre / archipelago, reefs and tide observatory / talus / Nacre / stratified basalt',
    );
    const colonies = env.userData.clearanceReport.placements.filter(
      (p) => p.kind === 'reef-colony',
    );
    // Two rocks per shelf plus the fractured beds around the tidal piers.
    assert.ok(blocks.count >= colonies.length * 2 + 400);
    env.updateMatrixWorld(true);
    const ray = new T.Raycaster(undefined, new T.Vector3(0, -1, 0));
    const matrix = new T.Matrix4();
    blocks.material.side = T.DoubleSide;
    for (let i = 0; i < blocks.count; i++) {
      blocks.getMatrixAt(i, matrix);
      matrix.premultiply(blocks.matrixWorld);
      ray.ray.origin.setFromMatrixPosition(matrix);
      ray.ray.origin.y = 0;
      const hit = ray.intersectObject(floor)[0];
      assert.ok(hit);
      const hits = ray
        .intersectObject(blocks)
        .filter(({ instanceId }) => instanceId === i);
      assert.ok(hits.length >= 2);
      assert.ok(
        hits[0].distance < hit.distance && hits.at(-1).distance > hit.distance,
        `Unseated talus ${i}`,
      );
    }
    const { seabedLight } = floor.geometry.attributes;
    assert.ok(seabedLight.array.includes(0));
    assert.ok(seabedLight.array.includes(1));
  } finally {
    env.userData.dispose();
  }
});
