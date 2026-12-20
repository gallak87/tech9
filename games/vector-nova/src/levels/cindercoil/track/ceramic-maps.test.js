import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleSpill, sampleSurge } from '../mechanics.js';
import * as THREE from 'three';
import { ceramicURLs } from '@worldkit/environment/volcanic';
import { SharedKTX2Loader as KTX2Loader } from '../../../assets/ktx2-loader.js';
import { createCindercoilCeramicMaps, CERAMIC_REPEAT } from './ceramic-maps.js';
import { createCindercoilRoad, createCindercoilTrack } from './index.js';
import { setCeramicCoordinates } from './surface-finish.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';

function deferredMaps(t) {
  const pending = [];
  t.mock.method(KTX2Loader.prototype, 'detectSupport', function () {
    return this;
  });
  t.mock.method(
    KTX2Loader.prototype,
    'loadAsync',
    (url) =>
      new Promise((resolve, reject) => pending.push({ url, resolve, reject })),
  );
  const materials = [
    new THREE.MeshPhysicalMaterial(),
    new THREE.MeshPhysicalMaterial(),
  ];
  const finish = createCindercoilCeramicMaps(
    { capabilities: { getMaxAnisotropy: () => 16 } },
    materials,
  );
  const maps = Array.from({ length: 3 }, () => new THREE.Texture());
  const disposals = [0, 0, 0];
  maps.forEach((map, i) =>
    map.addEventListener('dispose', () => disposals[i]++),
  );
  return { pending, materials, finish, maps, disposals };
}
test('Cindercoil variants share a complete, correctly filtered texture set and release it once', async (t) => {
  const { pending, materials, finish, maps, disposals } = deferredMaps(t);
  assert.deepEqual(
    pending.map(({ url }) => url),
    [ceramicURLs.color, ceramicURLs.normal, ceramicURLs.arm],
  );
  pending[0].resolve(maps[0]);
  await Promise.resolve();
  assert.equal(materials[0].map, null);
  pending[1].resolve(maps[1]);
  pending[2].resolve(maps[2]);
  await finish.ready;
  for (const material of materials) {
    assert.equal(material.map, maps[0]);
    assert.equal(material.normalMap, maps[1]);
    assert.equal(material.clearcoatNormalMap, maps[1]);
    assert.equal(material.roughnessMap, maps[2]);
  }
  assert.equal(maps[0].colorSpace, THREE.SRGBColorSpace);
  for (const map of maps) {
    assert.equal(map.anisotropy, 8);
    assert.deepEqual(
      map.repeat.toArray(),
      CERAMIC_REPEAT.map((v) => 1 / v),
    );
  }
  assert.equal(maps[1].colorSpace, THREE.NoColorSpace);
  assert.equal(maps[2].colorSpace, THREE.NoColorSpace);
  finish.dispose();
  finish.dispose();
  assert.deepEqual(disposals, [1, 1, 1]);
  materials.forEach((m) => m.dispose());
});
test('Cindercoil load failures reject readiness and navigation releases late decoded channels', async (t) => {
  for (const fail of [false, true]) {
    const { pending, materials, finish, maps, disposals } = deferredMaps(t);
    if (!fail) finish.dispose();
    pending[0].resolve(maps[0]);
    pending[2].resolve(maps[2]);
    if (fail) pending[1].reject(new Error('missing normal'));
    else pending[1].resolve(maps[1]);
    if (fail)
      await assert.rejects(finish.ready, /Cindercoil ceramic finish failed/);
    else await finish.ready;
    assert.equal(materials[0].map, null);
    finish.dispose();
    assert.deepEqual(disposals, fail ? [1, 0, 1] : [1, 1, 1]);
    if (fail) maps[1].dispose();
    materials.forEach((m) => m.dispose());
    t.mock.restoreAll();
  }
});
test('metric grain coordinates preserve geometry and keep cassette joints independent', () => {
  const track = createCindercoilTrack();
  for (const s of [40, track.landmarks.coil.start + 100]) {
    const geometry = sweepGeometry(
      track,
      [
        [-3, 0],
        [3, 0],
      ],
      { start: s, end: s + 12, step: 2 },
    );
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setY(i, (geometry.attributes.roadCoord.getX(i) - s) / 12);
    const panel = uv.array.slice(),
      position = geometry.attributes.position.array.slice(),
      route = geometry.attributes.roadCoord.array.slice(),
      indices = geometry.index.array.slice();
    setCeramicCoordinates(geometry, true);
    assert.deepEqual(geometry.attributes.position.array, position);
    assert.deepEqual(geometry.attributes.roadCoord.array, route);
    assert.deepEqual(geometry.index.array, indices);
    assert.deepEqual(geometry.attributes.ceramicPanel.array, panel);
    for (let i = 0; i < uv.count; i += 2) {
      assert.ok(
        Math.abs(
          geometry.attributes.uv.getX(i + 1) -
            geometry.attributes.uv.getX(i) -
            6,
        ) < 0.0001,
      );
      assert.equal(
        geometry.attributes.uv.getY(i),
        geometry.attributes.roadCoord.getX(i),
      );
    }
    geometry.dispose();
  }
  const box = beveledBoxGeometry(3.65, 0.48, 13.2, 0.095);
  setCeramicCoordinates(box);
  assert.ok([...box.attributes.uv.array].every(Number.isFinite));
  assert.ok(
    Math.max(...box.attributes.uv.array) > 6,
    'long bodies use metres, not one stretched tile',
  );
  box.dispose();
});
test('shape and collision-only roads never fetch finish maps; road owns maps but borrows reflections', async (t) => {
  t.mock.method(KTX2Loader.prototype, 'detectSupport', function () {
    return this;
  });
  const maps = [],
    released = [];
  t.mock.method(KTX2Loader.prototype, 'loadAsync', async () => {
    const texture = new THREE.Texture();
    maps.push(texture);
    texture.addEventListener('dispose', () => released.push(texture));
    return texture;
  });
  const track = createCindercoilTrack();
  const view = { renderer: { capabilities: { getMaxAnisotropy: () => 4 } } };
  for (const options of [{ shape: true }, { collisionOnly: true }]) {
    const road = createCindercoilRoad({ track, view, ...options });
    await road.ready;
    road.dispose();
  }
  assert.equal(maps.length, 0);
  const road = createCindercoilRoad({ track, view });
  await road.ready;
  assert.equal(maps.length, 3);
  const probe = new THREE.Texture();
  let releasedProbe = false;
  probe.addEventListener('dispose', () => {
    releasedProbe = true;
  });
  road.setReflection(probe);
  let running = 0;
  road.group.traverse((mesh) => {
    if (!mesh.userData.drivingSurface) return;
    assert.equal(mesh.material.map, maps[0]);
    assert.equal(mesh.material.normalMap, maps[1]);
    assert.equal(mesh.material.roughnessMap, maps[2]);
    assert.equal(mesh.material.envMap, probe);
    assert.ok(mesh.geometry.attributes.ceramicPanel);
    running++;
  });
  assert.equal(running, 4);
  road.dispose();
  road.dispose();
  assert.equal(released.length, 3);
  assert.equal(releasedProbe, false);
  probe.dispose();
});

test('deck warmth follows the sampled surge and spill, including reduced motion', (t) => {
  const track = createCindercoilTrack();
  const road = createCindercoilRoad({ track });
  t.after(() => road.dispose());
  const plate = road.group.getObjectByName(
    'Broad pale interlocking heat plates',
  );
  const { heatCoord, roadCoord } = plate.geometry.attributes;
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  plate.material.onBeforeCompile(shader);
  const { value: sources } = shader.uniforms.kilnHeat;
  assert.equal(sources.length, track.surgeZones.length);
  for (const [index, zone] of track.surgeZones.entries()) {
    for (const phase of [2, 3.2, 4, 7.65, 9]) {
      const time = phase + 13 - zone.phaseOffset;
      road.update({ time, settings: { reducedMotion: true } });
      const { coverage, boundary } = sampleSurge(time, zone);
      assert.deepEqual(sources[index].toArray(), [boundary ?? 0, coverage]);
    }
    let samples = 0;
    for (let i = 0; i < roadCoord.count; i++) {
      const s = roadCoord.getX(i);
      if (s < zone.start || s > zone.end) continue;
      assert.equal(heatCoord.getW(i), index);
      assert.ok(heatCoord.getX(i) <= 0);
      const x = roadCoord.getY(i);
      const d = Math.abs(heatCoord.getY(i)) + heatCoord.getZ(i);
      if (zone.kind === 'spill') {
        const { center, halfWidth } = sampleSpill(zone, s);
        assert.ok(Math.abs(d - (Math.abs(x - center) - halfWidth)) < 0.00001);
      } else assert.equal(d, -x * zone.side);
      samples++;
    }
    assert.ok(samples > 0);
  }
});
