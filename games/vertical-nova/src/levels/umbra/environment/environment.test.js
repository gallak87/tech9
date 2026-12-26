import test from 'node:test';
import * as T from 'three';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { umbraSupportParts } from './construction.js';
import { meridianParts } from './precincts.js';
import { createUmbraCollisionWorld } from '../collision.js';
import { createUmbraTrack } from '../track/model.js';
import { createUmbraSceneryLayout } from './index.js';
import { collectUmbraAssets, createAssetInstances } from './assets.js';
import { sampleUmbraAccretion, createUmbraAccretion } from './accretion.js';
import { createUmbraBackdrop } from '../backdrop/index.js';

test('Umbra scenery retains hero structures and reserves road/camera clearance', () => {
  const layout = createUmbraSceneryLayout(createUmbraTrack());
  assert.ok(layout.length >= 45);
  for (const entry of layout)
    assert.ok(entry.routeMargin >= 38, `${entry.role} clearance`);
  for (const role of [
    'inversion-vault',
    'vault-transit',
    'lensward-leap-flight-fragment',
    'knot-leap-flight-fragment',
  ])
    assert.ok(
      layout.some((entry) => entry.role === role),
      role,
    );
});

test('the complete meridian masonry clears the stacked roads and ballistic centre lines', () => {
  const track = createUmbraTrack();
  const parts = [
    ...meridianParts(track, createUmbraSceneryLayout(track)),
    ...umbraSupportParts(track),
  ];
  for (const landmark of [
    'The three towers',
    'Lensward / telescope',
    'Far Image / broken frame',
    'Bearing / open azimuth gear',
    'Tide / magnetic stabilizer',
    'Repair / upper beam',
    'Bearing / plumb quadrant',
  ])
    assert.ok(
      parts.some((p) => p.name === landmark),
      landmark,
    );
  const route = Array.from(
    { length: Math.ceil(track.length / 4) },
    (_, i) => track.sample(4 * i).position,
  );
  for (const jump of track.jumps) {
    const launch = track.sample(jump.takeoff);
    const gravity = new T.Vector3(...jump.airAcceleration).setY(-26);
    for (const speed of [
      jump.targetSpeed * 0.83,
      jump.targetSpeed,
      157 * track.pace.boostScale,
    ])
      for (let t = 0; t < Math.sqrt(jump.drop / 13); t += 0.025)
        route.push(
          launch.position
            .clone()
            .addScaledVector(launch.tangent, speed * t)
            .addScaledVector(gravity, 0.5 * t * t),
        );
  }
  const unit = new T.Box3(
    new T.Vector3(-0.5, -0.5, -0.5),
    new T.Vector3(0.5, 0.5, 0.5),
  );
  assert.ok(parts.length);
  for (const { matrix, name } of parts) {
    if (/^(Repair|Tide|Landing) /.test(name)) continue;
    const inverse = matrix.clone().invert();
    const scale = new T.Vector3().setFromMatrixScale(matrix);
    const v = new T.Vector3(),
      edge = new T.Vector3();
    const bounds = unit.clone().applyMatrix4(matrix);
    for (const p of route) {
      if (bounds.distanceToPoint(p) > 38) continue;
      v.copy(p).applyMatrix4(inverse);
      unit.clampPoint(v, edge);
      assert.ok(v.sub(edge).multiply(scale).length() > 38, name);
    }
  }
});

test('keel seats, repair brackets and magnetic stabilizers stay clear across the race width', () => {
  const track = createUmbraTrack();
  const frames = Array.from({ length: Math.ceil(track.length / 3) }, (_, i) =>
    track.sample(3 * i),
  );
  const parts = [
    ...meridianParts(track, createUmbraSceneryLayout(track)),
    ...umbraSupportParts(track),
  ];
  const point = new T.Vector3();
  const unit = new T.Box3(
    new T.Vector3().setScalar(-0.5),
    new T.Vector3().setScalar(0.5),
  );
  for (const { matrix, name } of parts) {
    if (!/^(Repair|Tide|Landing) /.test(name)) continue;
    const bounds = unit.clone().applyMatrix4(matrix);
    const inverse = matrix.clone().invert();
    for (const { position, right, up } of frames) {
      if (bounds.distanceToPoint(position) > 40) continue;
      for (
        let x = -track.width / 2;
        x <= track.width / 2;
        x += track.width / 16
      )
        for (let y = 0; y <= 12; y += 2) {
          point
            .copy(position)
            .addScaledVector(right, x)
            .addScaledVector(up, y)
            .applyMatrix4(inverse);
          assert.ok(!unit.containsPoint(point), name);
        }
    }
  }
});

test('both tension spines block the hull without granting magnetic support', () => {
  const world = createUmbraCollisionWorld({ track: createUmbraTrack() });
  const spines = world.targets.filter(
    (target) => target.name === 'Paired graphite tension spine',
  );
  assert.equal(spines.length, 2);
  for (const target of spines) assert.equal(target.kind, 'structure');
});

test('Umbra giant event has coherent intact/stretch/fracture/infall/reset phases', () => {
  assert.equal(sampleUmbraAccretion(0).phase, 'intact');
  assert.equal(sampleUmbraAccretion(24).phase, 'stretching');
  assert.equal(sampleUmbraAccretion(32).phase, 'fragmenting');
  assert.equal(sampleUmbraAccretion(44).phase, 'spiralling');
  assert.equal(sampleUmbraAccretion(55).phase, 'consumed');
  assert.equal(sampleUmbraAccretion(-40).elapsed, 0);
  let previous = -1;
  for (let time = 0; time <= 60; time += 0.25) {
    const event = sampleUmbraAccretion(time);
    assert.ok(event.progress >= previous);
    previous = event.progress;
  }
});

test('Blender export has all authored stages and absolute-time replayable deformation', async () => {
  const packed = await readFile(
    new URL(
      '../../../../public/assets/levels/umbra/umbra-observatory.glb.gz',
      import.meta.url,
    ),
  );
  const file = gunzipSync(packed);
  const gltf = await new Promise((resolve, reject) =>
    new GLTFLoader().parse(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
      '',
      resolve,
      reject,
    ),
  );
  const assets = collectUmbraAssets(gltf.scene);
  for (const name of [
    'terrace',
    'gallery',
    'wall',
    'wall_solid',
    'wall_breach',
    'lens',
    'vault',
    'instrument',
    'rib',
    'event_stretched',
    'event_fragmented',
  ])
    assert.ok(assets.templates[name].length > 0, name);
  const bounds = new T.Box3(
    new T.Vector3(-80, -70, -27),
    new T.Vector3(80, 80, 27),
  );
  for (const { geometry } of ['wall', 'wall_solid', 'wall_breach'].flatMap(
    (name) => assets.templates[name],
  )) {
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      assert.ok(
        bounds.containsPoint(
          new T.Vector3().fromBufferAttribute(geometry.attributes.position, i),
        ),
        'gallery clearance bounds contain actual masonry',
      );
    }
  }
  // Runtime batching retains the authored member-local cavity shading.
  for (const { geometry, material } of [
    'wall',
    'wall_solid',
    'wall_breach',
  ].flatMap((name) => assets.templates[name])) {
    const color = geometry.attributes.color;
    assert.ok(
      color && material.vertexColors,
      'baked cavities survive flattening',
    );
    let min = 1,
      max = 0;
    for (let i = 0; i < color.count; i++) {
      min = Math.min(min, color.getX(i));
      max = Math.max(max, color.getX(i));
    }
    assert.ok(min < max && min > 0, 'contact shading is varied and bounded');
  }
  let warmMaximum = 0;
  for (const name of [
    'terrace',
    'gallery',
    'pier',
    'wall',
    'wall_solid',
    'wall_breach',
  ])
    for (const { geometry } of assets.templates[name]) {
      const light = geometry.getAttribute('_umbralight');
      assert.ok(light, 'authored service irradiance survives GLB and batching');
      assert.equal(light.count, geometry.attributes.position.count);
      for (const value of light.array) {
        assert.ok(Number.isFinite(value) && value >= 0 && value <= 1.25);
        warmMaximum = Math.max(warmMaximum, value);
      }
    }
  assert.ok(warmMaximum > 0.1, 'service apertures retain nonzero local light');
  assert.equal(assets.eventPieces.length, 12);
  const track = createUmbraTrack();
  const layout = createUmbraSceneryLayout(track);
  const assembly = createAssetInstances(assets.templates, layout);
  function triangles() {
    let count = 0;
    for (const mesh of assembly.group.children)
      for (let i = 0; i < mesh.instanceCount; i++)
        count +=
          mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i)).indexCount / 3;
    return count;
  }
  const full = triangles();
  assembly.update(track.sample(0).position, false);
  assert.ok(triangles() < full);
  assembly.update(track.sample(0).position, true);
  assert.ok(triangles() < full);
  for (const mesh of assembly.group.children) mesh.dispose();
  const event = createUmbraAccretion(assets, track);
  event.update(32);
  const live = event.getPresentation();
  event.update(0);
  event.update(32);
  assert.deepEqual(event.getPresentation(), live);
  event.update(32, { reducedMotion: true, quality: 'low' });
  assert.equal(event.getPresentation().decorativeTime, 0);
  assert.equal(event.getPresentation().eventPhase, live.eventPhase);
  event.update(0);
  assert.equal(event.getPresentation().eventPhase, 'intact');
  const route = Array.from(
    { length: Math.ceil(track.length / 12) },
    (_, i) => track.sample(i * 12).position,
  );
  const eventBounds = new T.Box3();
  for (let t = 0; t <= 56; t += 0.5) {
    event.update(t);
    event.group.updateMatrixWorld();
    event.group.traverseVisible((obj) => {
      if (!obj.isMesh) return;
      const g = obj.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      eventBounds.copy(g.boundingBox).applyMatrix4(obj.matrixWorld);
      assert.ok(
        route.every((v) => eventBounds.distanceToPoint(v) > 67),
        obj.parent.name,
      );
    });
  }
  event.dispose();
  assets.dispose();
});

test('Accretion backdrop pauses and replay restores absolute disk time', async () => {
  const backdrop = await createUmbraBackdrop({
    loadTexture: async () => new T.Texture(),
  });
  const disk = backdrop.group.getObjectByName(
    'Layered incandescent orbital accretion',
  );
  const lens = backdrop.group
    .getObjectByName('Umbra / localized black hole and accretion disk')
    .children.find((child) => child.material?.uniforms?.horizon);
  assert.equal(lens.material.uniforms.time, disk.material.uniforms.time);
  const noise = lens.material.uniforms.plasmaNoise.value;
  assert.equal(noise, disk.material.uniforms.plasmaNoise.value);
  let releases = 0;
  noise.addEventListener('dispose', () => releases++);
  backdrop.update({ time: 20, dt: 1 / 60, reset: false });
  backdrop.update({ time: 25, dt: 0 });
  assert.equal(disk.material.uniforms.time.value, 20);
  backdrop.update({ time: 20, dt: 0, reset: true });
  assert.equal(disk.material.uniforms.time.value, 20);
  backdrop.update({ time: 20, dt: 0, settings: { reducedMotion: true } });
  assert.equal(disk.material.uniforms.time.value, 0);
  backdrop.dispose();
  backdrop.dispose();
  assert.equal(releases, 1);
});

test('the three towers are lensed about the physical race center and stay out of Workshop', async () => {
  const track = createUmbraTrack();
  const loadTexture = async () => new T.Texture();
  const backdrop = await createUmbraBackdrop({ track, loadTexture });
  const name = 'Umbra / secondary image of the three towers';
  const image = backdrop.group.getObjectByName(name);
  assert.deepEqual(backdrop.assets.ringCenter, track.accretionCenter.toArray());
  assert.ok(image.position.equals(track.accretionCenter));
  const camera = new T.PerspectiveCamera();
  camera.position.copy(track.sample(475).position);
  backdrop.update({ camera, time: 2, dt: 0.1 });
  assert.ok(image.visible && image.material.opacity > 0.5);
  camera.position.copy(track.accretionCenter).addScalar(125);
  backdrop.update({ camera, time: 2, dt: 0 });
  assert.equal(image.visible, false);
  let releases = 0;
  image.geometry.addEventListener('dispose', () => releases++);
  image.material.addEventListener('dispose', () => releases++);
  backdrop.dispose();
  backdrop.dispose();
  assert.equal(releases, 2);
  const workshop = await createUmbraBackdrop({
    track,
    loadTexture,
    distant: true,
  });
  assert.equal(workshop.group.getObjectByName(name), undefined);
  workshop.dispose();
});

test('Rejected observatory kit releases loaded geometry and materials', () => {
  const scene = new T.Group();
  const geometry = new T.BoxGeometry();
  const material = new T.MeshStandardMaterial();
  scene.add(new T.Mesh(geometry, material));
  const surfaceTexture = new T.Texture();
  let textureReleased = 0;
  surfaceTexture.addEventListener('dispose', () => textureReleased++);
  let geometryReleased = 0,
    materialReleased = 0;
  geometry.addEventListener('dispose', () => geometryReleased++);
  material.addEventListener('dispose', () => materialReleased++);
  assert.throws(
    () => collectUmbraAssets(scene, surfaceTexture),
    /missing required terrace/,
  );
  assert.equal(geometryReleased, 1);
  assert.equal(materialReleased, 1);
  assert.equal(textureReleased, 1);
});
