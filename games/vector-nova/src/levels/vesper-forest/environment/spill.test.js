import { seatVesperCanopy } from './canopy.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLivingForestKit } from '@worldkit/environment/living-forest';
import { loadSaplingForestKit } from '@worldkit/environment/living-forest/sapling';
import { allowWorldkitAssetReads } from './asset-test-utils.js';
import { createLifetime } from '../../../core/lifecycle.js';
import { createVesperTrack } from '../track/model.js';
import { spill, spillPhase, spillPoint } from '../spill-phase.js';
import { addSpill } from './spill.js';
import { makeCrownLake } from './lake.js';
import { addRainLake } from './rain-lake.js';
import { createForestTerrain } from './terrain.js';
import { createForestRouteClearance } from './clearance.js';

test('overflow follows the bank, the pilot passes it on Rootfall and the impact follows the pullout', () => {
  const track = createVesperTrack();
  assert.deepEqual(spillPhase(5400), { bend: 0, flow: 0, front: 0, splash: 0 });
  assert.deepEqual(spillPoint(0), spill.source);
  assert.deepEqual(spillPoint(1), spill.pool);
  assert.ok(spillPhase(5650).bend > 0);
  for (const [s, expected] of [
    [6130, 1],
    [6870, -1],
  ]) {
    const y = track.sample(s).position.y;
    const edge = spillPoint(spillPhase(s).front)[1];
    assert.equal(Math.sign(y - edge), expected);
  }
  assert.equal(spillPhase(spill.impact - 1).splash, 0);
  assert.equal(spillPhase(spill.impact + 80).splash, 1);
  assert.equal(spillPhase(track.length - 1).flow, 0);
});

test('crown water geometry has a closed perimeter, faces up and covers short and wide misses', () => {
  const track = createVesperTrack();
  const lake = makeCrownLake();
  const normal = lake.attributes.normal;
  for (let i = 0; i < normal.count; i++) assert.ok(normal.getY(i) > 0.999);
  const mesh = new T.Mesh(lake);
  for (const s of [4260, 4700, 4910]) {
    const { position, right } = track.sample(s);
    for (const offset of [-115, 0, 115]) {
      const p = position.clone().addScaledVector(right, offset);
      const cast = new T.Raycaster(p, new T.Vector3(0, -1, 0));
      const hit = cast.intersectObject(mesh)[0];
      assert.ok(hit && Math.abs(hit.point.y - spill.source[1]) < 1e-4);
    }
  }
  lake.dispose();
  mesh.material.dispose();
});

test('water and moving boughs clear the race corridor, obey the presentation clock and keep a quiet reduced pose', async (t) => {
  allowWorldkitAssetReads(t);
  const track = createVesperTrack();
  const group = new T.Group();
  const route = createForestRouteClearance(track, { margin: 2.4 });
  const lifetime = createLifetime();
  t.after(() => lifetime.dispose());
  const terrain = lifetime.own(createForestTerrain(track));
  const kit = lifetime.own(createLivingForestKit({ includeTrees: false }));
  const forestKit = lifetime.own(
    await loadSaplingForestKit({
      textures: { wood: {}, leaf: {} },
      includeCrown: false,
    }),
  );
  forestKit.prototypes.forEach(seatVesperCanopy);
  function batches(parts, groves) {
    return parts.map(({ geometry, material }) => {
      const m = lifetime.own(
        new T.InstancedMesh(geometry, material, groves.length),
      );
      groves.forEach(({ matrix }, i) => m.setMatrixAt(i, matrix));
      group.add(m);
      return m;
    });
  }
  const scene = addSpill({
    group,
    track,
    lifetime,
    terrain,
    kit,
    forestKit,
    batches,
    ancientBark: kit.materials.wood,
  });
  const mat = new T.Matrix4();
  const check = (mesh) => {
    mesh.updateMatrixWorld();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i, mat);
        mat.premultiply(mesh.matrixWorld);
      } else mat.copy(mesh.matrixWorld);
      assert.equal(
        route.intersectsGeometry(mesh.geometry, mat),
        null,
        mesh.name,
      );
    }
  };
  group.children.forEach(check);
  const limb = group.getObjectByName('Vesper / Bending spillway limb');
  const curtain = group.getObjectByName('Vesper / Crown spill');
  for (let s = spill.bow; s < spill.release + 260; s += 30) {
    scene.update({ state: { distance: s } }, { time: 32 });
    limb.traverse(check);
    assert.equal(curtain.material.uniforms.clock.value, 32);
  }
  const lake = group.getObjectByName('Vesper / Rain lake');
  assert.equal(lake.material.uniforms.time.value, 32);
  assert.equal(lake.material.uniforms.flow.value, scene.metrics.flow);
  const angle = limb.rotation.x;
  for (const distance of [500, 5600, 7000]) {
    scene.update(
      { state: { distance }, settings: { reducedMotion: true } },
      { time: 700 },
    );
    assert.equal(limb.rotation.x, angle);
    assert.equal(curtain.material.uniforms.clock.value, 0);
    assert.equal(scene.metrics.front, 1);
    assert.equal(lake.material.uniforms.time.value, 0);
    assert.equal(lake.material.uniforms.flow.value, 1);
  }
});

test('the Worldkit mirror follows the collision fan and only refreshes when the river is hidden', (t) => {
  const group = new T.Group();
  const lifetime = createLifetime();
  t.after(() => lifetime.dispose());
  const configure = addRainLake({
    group,
    lifetime,
    uniforms: { clock: { value: 0 }, flow: { value: 0 } },
  });
  const lake = group.getObjectByName('Vesper / Rain lake');
  assert.ok(lake.isWater);
  lake.updateMatrixWorld();
  const solid = lifetime.own(makeCrownLake());
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < solid.attributes.position.count; i++) {
    a.fromBufferAttribute(solid.attributes.position, i);
    b.fromBufferAttribute(lake.geometry.attributes.position, i).applyMatrix4(
      lake.matrixWorld,
    );
    assert.ok(a.distanceToSquared(b) < 1e-10);
  }
  assert.deepEqual(lake.geometry.index.array, solid.index.array);

  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.3, 4500);
  camera.position.set(640, 530, 1230);
  camera.lookAt(1180, 471, 1180);
  camera.updateMatrixWorld();
  let passes = 0;
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget() {},
    state: { buffers: { depth: { setMask() {} } } },
    xr: { enabled: false },
    shadowMap: { autoUpdate: true },
    render() {
      assert.equal(lake.visible, false);
      passes++;
    },
  };
  const draw = () => lake.onBeforeRender(renderer, group, camera);
  for (const [preset, size, stride] of [
    ['high', 768, 4],
    ['low', 384, 8],
  ]) {
    configure(camera, preset, true);
    assert.equal(lake.renderTarget.width, size);
    const before = passes;
    for (let i = 0; i < stride; i++) draw();
    assert.equal(passes, before + 1);
    configure(camera, preset, false);
    draw();
    assert.equal(passes, before + 1);
    configure(camera, preset, true);
    draw();
    assert.equal(passes, before + 2);
    camera.position.x += 125;
    camera.updateMatrixWorld();
    configure(camera, preset, true);
    draw();
    assert.equal(passes, before + 3);
    assert.ok(lake.visible && renderer.shadowMap.autoUpdate);
  }

  const releases = [
    lake.geometry,
    lake.material,
    lake.renderTarget,
    lake.material.uniforms.normalSampler.value,
  ].map((resource) => {
    let count = 0;
    resource.addEventListener('dispose', () => count++);
    return () => count;
  });
  lifetime.dispose();
  lifetime.dispose();
  for (const count of releases) assert.equal(count(), 1);
});
