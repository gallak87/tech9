import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import createLevel from '../index.js';
import { createZephyrWater } from './water.js';

test('Zephyr water advances before green, freezes while paused and respects reduced motion', (t) => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const water = createZephyrWater(createLevel().createTrack(), new T.Texture());
  const frame = {
    time: 0,
    mode: 'title',
    settings: { reducedMotion: false },
    state: { resetCount: 0 },
  };
  water.update(frame);
  now += 50;
  water.update(frame);
  assert.ok(water.clock.value > 0);
  const waiting = water.clock.value;
  water.update({ ...frame, mode: 'racing', time: 1 });
  assert.equal(water.clock.value, waiting + 1);
  now += 1000;
  water.update({ ...frame, mode: 'paused', time: 1 });
  assert.equal(water.clock.value, waiting + 1);
  water.update({
    ...frame,
    mode: 'racing',
    time: 2,
    settings: { reducedMotion: true },
  });
  assert.equal(water.clock.value, 0);
  water.dispose();
});

test('Zephyr owns water resources once, preserves borrowed maps and keeps its flow geometry finite', () => {
  const stone = new T.Texture(),
    probe = new T.Texture();
  let borrowedDisposals = 0;
  for (const map of [stone, probe])
    map.addEventListener('dispose', () => borrowedDisposals++);
  const water = createZephyrWater(createLevel().createTrack(), stone);
  const source = new T.BoxGeometry(68, 360, 2);
  source.translate(0, -180, 0);
  const sourceMaterial = new T.MeshStandardMaterial({
    name: 'Zephyr water deep volume',
  });
  const mesh = new T.Mesh(source, sourceMaterial);
  let oldGeometryDisposals = 0;
  source.addEventListener('dispose', () => oldGeometryDisposals++);
  water.finishMesh(mesh);
  assert.equal(oldGeometryDisposals, 1);
  assert.ok(
    [...mesh.geometry.attributes.position.array].every(Number.isFinite),
  );
  assert.equal(new Set(mesh.geometry.attributes.strandEnd.array).size, 5);
  const owned = new Map();
  const observe = (resource) => {
    if (!owned.has(resource)) {
      owned.set(resource, 0);
      resource.addEventListener('dispose', () =>
        owned.set(resource, owned.get(resource) + 1),
      );
    }
  };
  water.group.traverse((o) => {
    if (o.isMesh) {
      observe(o.geometry);
      observe(o.material);
    }
  });
  observe(mesh.material);
  water.setReflection(probe);
  assert.equal(mesh.material.envMap, probe);
  water.dispose();
  water.dispose();
  assert.ok([...owned.values()].every((n) => n === 1));
  assert.equal(borrowedDisposals, 0);
  // The environment retains ownership of replacement mesh geometry and maps.
  mesh.geometry.dispose();
  sourceMaterial.dispose();
  stone.dispose();
  probe.dispose();
});

test('Zephyr leaves a viewing lane through both waterfall sides and preserves the shared clock for the moving wake', (t) => {
  const water = createZephyrWater(createLevel().createTrack(), null);
  t.after(() => water.dispose());
  for (const crossing of [true, false]) {
    const source = new T.BoxGeometry(68, 360, 2).translate(0, -180, 0);
    const original = new T.MeshStandardMaterial({
      name: 'Zephyr water deep volume',
    });
    const mesh = new T.Mesh(source, original);
    water.finishMesh(mesh, crossing, { wake: !crossing });
    t.after(() => {
      mesh.geometry.dispose();
      original.dispose();
    });
    const shader = { ...T.ShaderLib.physical, uniforms: {} };
    mesh.material.onBeforeCompile(shader, null);
    assert.equal(shader.uniforms.waterTime, water.clock);
    assert.equal(
      mesh.geometry.attributes.flowRight.count,
      mesh.geometry.attributes.position.count,
    );
    assert.equal(mesh.castShadow, false);
    if (crossing) {
      const p = mesh.geometry.attributes.position;
      const radius = shader.uniforms.clearRadius.value;
      assert.ok(radius > 13);
      for (let i = 0; i < p.count; i++)
        if (p.getY(i) < -35 && p.getY(i) > -85)
          assert.ok(Math.abs(p.getX(i)) > radius);
    } else assert.ok(shader.uniforms.cascadeDrift.value > 0);
  }
});

test('each fitted cistern spill uses one silver flow over the full outlet path', (t) => {
  const water = createZephyrWater(createLevel().createTrack(), null);
  t.after(() => water.dispose());
  const outlets = [];
  water.group.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    assert.doesNotMatch(mesh.name, /thinning edge streams/);
    if (mesh.name.endsWith('foamy tailrace')) outlets.push(mesh);
  });
  assert.equal(outlets.length, 2);
  assert.equal(outlets[0].material, outlets[1].material);
  for (const { geometry, material } of outlets) {
    const { uv, position, hydroCoord, strandU, strandEnd } =
      geometry.attributes;
    assert.equal(uv, hydroCoord);
    assert.equal(strandU.count, position.count);
    assert.equal(strandEnd.count, position.count);
    assert.ok(strandU.array.every(Number.isFinite));
    assert.equal(uv.getY(0), 0);
    assert.equal(uv.getY(uv.count - 1), strandEnd.getX(0));
    const shader = { ...T.ShaderLib.physical, uniforms: {} };
    material.onBeforeCompile(shader, null);
    assert.equal(shader.uniforms.waterTime, water.clock);
    assert.ok(shader.uniforms.cascadeNormal.value.isTexture);
  }
});

test('a four-metre Skywell spill lip retains its channel geometry and editable flow lengths', (t) => {
  const water = createZephyrWater(createLevel().createTrack(), null);
  const geometry = new T.PlaneGeometry(17, 4).translate(0, -2, 0);
  const material = new T.MeshStandardMaterial({
    name: 'Skywell water surface scratch',
  });
  const mesh = new T.Mesh(geometry, material);
  t.after(() => {
    water.dispose();
    geometry.dispose();
    material.dispose();
  });
  water.finishMesh(mesh);
  assert.equal(mesh.geometry, geometry);
  for (const key of ['sheetHeight', 'strandEnd', 'flowRight', 'strandU', 'uv'])
    assert.equal(
      geometry.attributes[key].count,
      geometry.attributes.position.count,
    );
  const shader = { ...T.ShaderLib.physical, uniforms: {} };
  mesh.material.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.waterTime, water.clock);
  assert.match(shader.vertexShader, /vStrandEnd=strandEnd/);
});
