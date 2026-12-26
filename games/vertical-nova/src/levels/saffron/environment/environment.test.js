import { readModelFile } from '../../../../tools/level-model-files.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSaffronTrack } from '../track/model.js';
import { createSaffronEnvironment } from './index.js';
import { buildFossilPlacements } from './placements.js';
import { createSaffronRoad } from '../track/road.js';
import { createDesertEffects, sampleBurrower } from './effects.js';
import { createResources } from './geometry.js';
import { createLevelPresentation } from '../../presentation.js';
import { createLandformSurvey } from './terrain.js';
import {
  createGrazerPath,
  grazerVertexAt,
  GRAZER_SCALE,
} from './grazer-path.js';
import { createCameraRig } from '../../../camera/index.js';
import createLevel from '../index.js';
import { grazerTrigger, grazerRate } from '../grazer.js';

// Tests live under src/levels/saffron/environment, four levels below app root.
const assetPath = new URL(
  '../../../../public/assets/levels/saffron/leviathan-kit.glb.gz',
  import.meta.url,
);
async function loadKit() {
  const bytes = await readModelFile(assetPath);
  return new Promise((resolve, reject) =>
    new GLTFLoader().parse(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
      resolve,
      reject,
    ),
  );
}

function disposeFixture(scene) {
  const geometries = new Set(),
    materials = new Set();
  scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean))
      materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}

test('the actual skull, rib openings, sandfalls and vertebrae clear the banked road and camera envelope', async (t) => {
  const track = createSaffronTrack();
  const survey = createLandformSurvey(track);
  const gltf = await loadKit();
  t.after(() => disposeFixture(gltf.scene));
  gltf.scene.updateMatrixWorld(true);
  const placements = buildFossilPlacements(track, survey);
  const envelope = new T.Box3(
    new T.Vector3(-31, -5, -6),
    new T.Vector3(31, 26, 6),
  );
  const corridor = [];
  for (let s = 0; s < track.length; s += 8) {
    const frame = track.sample(s);
    const matrix = new T.Matrix4().compose(
      frame.position,
      frame.quaternion,
      new T.Vector3(1, 1, 1),
    );
    corridor.push({
      s,
      box: envelope.clone().applyMatrix4(matrix),
      inverse: matrix.invert(),
    });
    for (const edge of [-26, 26]) {
      const p = frame.position.clone().addScaledVector(frame.right, edge);
      assert.ok(p.y - survey.heightAt(p.x, p.z) > 16, 'edge clearance at ' + s);
    }
  }
  let checked = 0,
    buriedHemVertices = 0;
  const triangle = new T.Triangle();
  const bounds = new T.Box3();
  const collisions = [];
  for (const [name, instances] of Object.entries(placements)) {
    for (const matrix of instances) {
      let lowest = Infinity,
        highest = -Infinity;
      gltf.scene.getObjectByName(name).traverse((object) => {
        if (!object.isMesh) return;
        const { attributes, index } = object.geometry;
        const points = Array.from(
          { length: attributes.position.count },
          (_, i) => {
            const p = new T.Vector3()
              .fromBufferAttribute(attributes.position, i)
              .applyMatrix4(object.matrixWorld)
              .applyMatrix4(matrix);
            const y = p.y - survey.heightAt(p.x, p.z);
            if (
              name === 'sandfall' &&
              object.material.name === 'Saffron_mineral_bands' &&
              attributes.position.getY(i) <= -79.5
            ) {
              assert.ok(
                y < -1,
                'the full sandfall skirt reaches its impact bed',
              );
              buriedHemVertices++;
            }
            lowest = Math.min(lowest, y);
            highest = Math.max(highest, y);
            return p;
          },
        );
        bounds.setFromPoints(points);
        const nearby = corridor.filter((f) => f.box.intersectsBox(bounds));
        for (let i = 0; i < (index?.count ?? points.length); i += 3) {
          const a = points[index?.getX(i) ?? i],
            b = points[index?.getX(i + 1) ?? i + 1],
            c = points[index?.getX(i + 2) ?? i + 2];
          checked++;
          bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
          for (const { box, s, inverse } of nearby) {
            if (!box.intersectsBox(bounds)) continue;
            triangle.a.copy(a).applyMatrix4(inverse);
            triangle.b.copy(b).applyMatrix4(inverse);
            triangle.c.copy(c).applyMatrix4(inverse);
            if (envelope.intersectsTriangle(triangle))
              collisions.push({ s, name });
          }
        }
      });
      assert.ok(
        lowest < 0 && highest > 0,
        name + ' must emerge from rendered terrain',
      );
    }
  }
  assert.ok(checked > 300000);
  assert.equal(placements.sandfall.length, 4);
  assert.equal(buriedHemVertices, 45 * placements.sandfall.length);
  assert.deepEqual(collisions, []);
});

test('production asset loading, deterministic spectacle and repeated ownership disposal', async () => {
  const track = createSaffronTrack();
  const gltf = await loadKit();
  for (const name of ['vertebra', 'vertebra_1', 'vertebra_2']) {
    const cortical = gltf.scene.getObjectByName(`${name}_Saffron_pale_fossil`);
    assert.ok(
      cortical?.geometry.attributes.position.count > 0,
      `${name} must retain its actual cortical arch after erosion`,
    );
    gltf.scene.updateMatrixWorld(true);
    assert.ok(
      new T.Box3().setFromObject(cortical).max.y > 60,
      `${name} retains the overhead arch silhouette`,
    );
  }
  let sourceDisposals = 0;
  const geometries = new Set();
  gltf.scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
  });
  for (const geometry of geometries)
    geometry.addEventListener('dispose', () => sourceDisposals++);
  const environment = createSaffronEnvironment(
    { track },
    { loadAsset: async () => gltf },
  );
  assert.equal(await environment.ready, true);
  assert.ok(environment.group.userData.metrics.triangleCount < 700000);
  assert.ok(environment.group.userData.metrics.meshCount < 80);
  const instances = new Map();
  environment.group.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    instances.set(mesh, 0);
    mesh.addEventListener('dispose', () =>
      instances.set(mesh, instances.get(mesh) + 1),
    );
  });
  const shafts = environment.group.getObjectByName(
    'Saffron / light in suspended silt through the orbits',
  );
  shafts.geometry.computeBoundingBox();
  assert.deepEqual(
    shafts.geometry.boundingBox.getSize(new T.Vector3()).toArray(),
    [2, 1, 2],
  );
  assert.ok(shafts.userData.aoExclude);
  const canyon = environment.group.getObjectByName(
    'Saffron / distant caprock and eroded canyon rim',
  );
  assert.ok(canyon.userData.aoExclude);
  assert.equal(
    canyon.material.uniforms.weathering.value,
    environment.group.getObjectByName(
      'Saffron / continuous wind-carved terrain with route clearance',
    ).material.saffronWeatheringNoise,
  );
  const frame = {
    time: 2,
    settings: { quality: 'high', reducedMotion: false },
  };
  environment.update(frame);
  environment.group.traverse((o) => {
    if (o.isLight) assert.ok(Number.isFinite(o.intensity));
  });
  const first = environment.group.userData.getLeviathanPresentation();
  assert.equal(first.phase, 'breaching');
  assert.equal(first.active, true);
  environment.reset();
  environment.update(frame);
  assert.deepEqual(
    environment.group.userData.getLeviathanPresentation(),
    first,
  );
  environment.update({
    ...frame,
    settings: { quality: 'low', reducedMotion: true },
  });
  const reduced = environment.group.userData.getLeviathanPresentation();
  assert.deepEqual(
    reduced.position,
    first.position,
    'Presets do not change event position or clock',
  );
  assert.equal(reduced.age, first.age);
  // Culling may change submitted instance counts. Returning to the same
  // camera must restore its exact set, with full topology for an open review.
  const ribs = [...instances.keys()].find(
    (mesh) => mesh.userData.fossilModule === 'rib',
  );
  const allRibs = ribs.instanceMatrix.array.slice();
  const camera = new T.PerspectiveCamera(61, 16 / 9, 0.1, 6000);
  function lookFrom(s) {
    camera.position.copy(track.sample(s).position);
    camera.lookAt(track.sample(s + 60).position.clone());
    environment.update({ ...frame, camera });
    return ribs.instanceMatrix.array.slice(0, ribs.count * 16);
  }
  const approach = lookFrom(1800);
  assert.ok(approach.length > 0 && approach.length < allRibs.length);
  assert.notDeepEqual(lookFrom(9450), approach);
  assert.deepEqual(lookFrom(1800), approach);
  environment.update(frame);
  assert.deepEqual(ribs.instanceMatrix.array, allRibs);
  assert.equal(ribs.count, allRibs.length / 16);
  for (const mesh of instances.keys()) {
    if (mesh.userData.fossilModule === 'sandfall' && mesh.material.transparent)
      assert.equal(
        mesh.userData.aoExclude,
        true,
        'falling grains cast no solid rectangular occluder',
      );
  }
  environment.dispose();
  environment.dispose();
  assert.equal(sourceDisposals, geometries.size);
  assert.ok([...instances.values()].every((releases) => releases === 1));
  assert.equal(environment.group.children.length, 0);
});

test('late asset completion after disposal releases loaded buffers without attaching children', async () => {
  const track = createSaffronTrack();
  const gltf = await loadKit();
  let sourceDisposals = 0;
  let materialDisposals = 0,
    textureDisposals = 0;
  const materials = new Set(),
    texture = new T.Texture();
  texture.addEventListener('dispose', () => textureDisposals++);
  const geometries = new Set();
  gltf.scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean))
      materials.add(material);
  });
  for (const geometry of geometries)
    geometry.addEventListener('dispose', () => sourceDisposals++);
  for (const material of materials) {
    material.map = texture;
    material.addEventListener('dispose', () => materialDisposals++);
  }
  let resolve;
  const deferred = new Promise((done) => {
    resolve = done;
  });
  const environment = createSaffronEnvironment(
    { track },
    { loadAsset: () => deferred },
  );
  environment.dispose();
  resolve(gltf);
  assert.equal(await environment.ready, false);
  assert.equal(sourceDisposals, geometries.size);
  assert.equal(materialDisposals, materials.size);
  assert.equal(textureDisposals, 1);
  assert.equal(environment.group.children.length, 0);
});

test('asset failure unwinds the environment and neutral shape remains asset-free', async () => {
  const track = createSaffronTrack();
  const environment = createSaffronEnvironment(
    { track },
    {
      loadAsset: async () => {
        throw new Error('fixture asset failure');
      },
    },
  );
  await assert.rejects(environment.ready, /fixture asset failure/);
  assert.equal(environment.group.children.length, 0);
  let loads = 0;
  const shape = createSaffronEnvironment(
    { track },
    {
      shape: true,
      loadAsset: () => {
        loads++;
      },
    },
  );
  await shape.ready;
  assert.equal(loads, 0);
  assert.ok(
    shape.group.getObjectByName(
      'Saffron / neutral skull mouth and occipital clearance',
    ),
  );
  shape.dispose();
  assert.equal(sampleBurrower(32).phase, 'dormant');
  assert.equal(sampleBurrower(80).phase, 'dormant');
  assert.equal(sampleBurrower(0.8).phase, 'moving-ridge');
});

test('cranial shelter attenuates borrowed daylight, preserves warm local bounce and restores on exit/disposal', async () => {
  const track = createSaffronTrack();
  const scene = new T.Scene();
  const sun = new T.DirectionalLight('#fff0d0', 2.6);
  sun.castShadow = true;
  const sky = new T.HemisphereLight('#d5c4e4', '#b48b58', 0.54);
  scene.add(sun, sky);
  scene.environmentIntensity = 0.68;
  const environment = createSaffronEnvironment(
    { track, view: { scene } },
    { loadAsset: loadKit },
  );
  await environment.ready;
  const inside = {
    state: { distance: track.landmarks.skullCenter },
    time: 32,
    settings: { quality: 'high' },
  };
  environment.update(inside);
  assert.ok(sun.intensity < 0.8);
  assert.ok(sky.intensity < 0.2);
  assert.ok(scene.environmentIntensity < 0.4);
  const bounce = [];
  environment.group.traverse((o) => {
    if (o.isPointLight) bounce.push(o.intensity);
  });
  assert.ok(bounce.every((v) => Number.isFinite(v) && v > 1000));
  environment.update({
    state: { distance: 0 },
    time: 32,
    settings: { quality: 'low', reducedMotion: true },
  });
  assert.equal(sun.intensity, 2.6);
  assert.equal(sky.intensity, 0.54);
  assert.equal(scene.environmentIntensity, 0.68);
  environment.update(inside);
  environment.dispose();
  environment.dispose();
  assert.equal(sun.intensity, 2.6);
  assert.equal(sky.intensity, 0.54);
  assert.equal(scene.environmentIntensity, 0.68);
});

test('visible road supports clamp onto actual fossil floors before terrain fallback', async () => {
  const track = createSaffronTrack();
  const road = createSaffronRoad({ track });
  const env = createSaffronEnvironment({ track, road }, { loadAsset: loadKit });
  try {
    await env.ready;
    const contacts = road.group.userData.fossilSupportContacts;
    assert.ok(
      contacts.length >= 4,
      'skull and spine supports use actual authored fossil surfaces',
    );
    assert.equal(
      contacts.filter(
        (c) =>
          c.s > track.landmarks.skullStart && c.s < track.landmarks.skullEnd,
      ).length,
      24,
      'both forks at every interior support seat above the receiving bone floor',
    );
    const shoes = road.group.getObjectByName('Broad fossil shelf shoes'),
      legs = road.group.getObjectByName('Forked gold ceramic support legs'),
      matrix = new T.Matrix4();
    for (const contact of contacts) {
      assert.match(contact.source, /authored (skull|vertebra)/);
      shoes.getMatrixAt(contact.index, matrix);
      const shoe = new T.Vector3().setFromMatrixPosition(matrix),
        point = new T.Vector3().fromArray(contact.point),
        normal = new T.Vector3().fromArray(contact.normal);
      assert.ok(
        shoe.distanceTo(point) < 0.26,
        'shoe intersects the receiving bone instead of hovering',
      );
      assert.ok(Math.abs(normal.length() - 1) < 1e-8);
      const axis = new T.Vector3(0, 1, 0).transformDirection(matrix);
      assert.ok(axis.dot(normal) > 0.999, 'foot matches the fossil slope');
      legs.getMatrixAt(contact.index, matrix);
      const frame = track.sample(contact.s);
      const vertices = legs.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
        assert.ok(
          point.sub(frame.position).dot(frame.up) < -0.5,
          `anchored fork at ${contact.s} crosses the bank`,
        );
      }
    }
  } finally {
    env.dispose();
    road.dispose();
  }
});

test('the real presentation loader connects Saffron road anchoring after the fossil asset is ready', async () => {
  const track = createSaffronTrack(),
    scene = new T.Scene();
  const world = await createLevelPresentation(
    {
      createRoad: createSaffronRoad,
      createEnvironment: (context) =>
        createSaffronEnvironment(context, { loadAsset: loadKit }),
    },
    { track, view: { scene, updatePresentation() {} } },
  );
  try {
    const contacts = world.road.userData.fossilSupportContacts;
    assert.equal(
      contacts.filter(
        (c) =>
          c.s > track.landmarks.skullStart && c.s < track.landmarks.skullEnd,
      ).length,
      24,
    );
    assert.ok(contacts.some((c) => c.source.includes('vertebra')));
  } finally {
    world.dispose();
  }
  assert.equal(scene.children.length, 0);
});

test('grazer follows its fixed world transect independently of the car and freezes with simulation time', async () => {
  const track = createSaffronTrack();
  const environment = createSaffronEnvironment(
    { track },
    { loadAsset: loadKit },
  );
  await environment.ready;
  try {
    const frame = {
      time: 3.5,
      state: { distance: track.landmarks.vistaStart },
      motion: { motion: { saffron: { grazer: { lap: 0, startedAt: 0 } } } },
      settings: { quality: 'high' },
    };
    environment.update(frame);
    const first = environment.group.userData.getLeviathanPresentation();
    assert.equal(first.phase, 'grazing');
    assert.equal(first.active, true);
    for (const distance of [0, track.landmarks.vistaEnd, track.length + 300]) {
      environment.update({
        ...frame,
        state: { distance, speed: 0, heading: Math.PI },
        mode: 'paused',
        dt: 0,
      });
      const next = environment.group.userData.getLeviathanPresentation();
      assert.deepEqual(next.position, first.position);
      assert.deepEqual(next.forward, first.forward);
      assert.equal(next.age, first.age);
    }
    environment.reset();
    environment.update(frame);
    assert.deepEqual(
      environment.group.userData.getLeviathanPresentation().position,
      first.position,
    );
    environment.update({ ...frame, time: 5.7 });
    const next = environment.group.userData.getLeviathanPresentation();
    const delta = new T.Vector3()
      .fromArray(next.position)
      .sub(new T.Vector3().fromArray(first.position))
      .setY(0);
    assert.ok(
      delta.dot(new T.Vector3().fromArray(first.forward)) > 100,
      'the modeled +Z shovel travels forward',
    );
    assert.equal(next.phase, 'diving');
    environment.update({ ...frame, time: 32 });
    assert.equal(
      environment.group.userData.getLeviathanPresentation().active,
      false,
    );
    assert.equal(
      environment.group.userData.getLeviathanPresentation().phase,
      'dormant',
    );
    environment.update({
      ...frame,
      motion: { motion: { saffron: { grazer: { lap: -1, startedAt: null } } } },
    });
    assert.equal(
      environment.group.userData.getLeviathanPresentation().phase,
      'dormant',
    );
  } finally {
    environment.dispose();
  }
});

test('the armored grazer exposes a broad flank, then dives below the sand without crossing the road', async () => {
  const track = createSaffronTrack(),
    survey = createLandformSurvey(track);
  const path = createGrazerPath(track, survey),
    gltf = await loadKit();
  const vertices = [];
  let meshes = 0,
    triangles = 0;
  gltf.scene.getObjectByName('burrower').traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    triangles +=
      (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    assert.ok(o.material.roughness >= 0.9);
    assert.equal(o.material.metalness, 0);
    assert.ok(o.geometry.attributes.color, 'baked mineral wear is exported');
    const color = o.geometry.attributes.color;
    assert.ok(
      Array.from({ length: color.count }, (_, i) => color.getX(i)).some(
        (c) => c < 0.9,
      ),
      'mineral wear carries real values rather than a white placeholder',
    );
    for (let i = 0; i < o.geometry.attributes.position.count; i++)
      vertices.push(
        new T.Vector3().fromBufferAttribute(o.geometry.attributes.position, i),
      );
  });
  assert.equal(meshes, 4);
  // Nine closed shield undershells total 34,908 triangles in four batches.
  assert.ok(triangles < 36000);
  const bounds = new T.Box3().setFromPoints(vertices);
  assert.ok(bounds.max.x - bounds.min.x > 140);
  assert.ok(bounds.max.z > 95 && bounds.min.z < -475);
  const road = [];
  for (let s = 0; s < track.length; s += 12)
    road.push(track.sample(s).position.clone());
  try {
    for (const age of [0.8, 2.5, 3.9, 5.25, 5.5, 5.9, 6.5, 7.5, 9]) {
      const travel = path.length * sampleBurrower(age).traveling;
      let exposedMin = Infinity,
        exposedMax = -Infinity,
        maximumHeight = -Infinity;
      // The surface deformation includes terrain, head/body lag and burial.
      for (const vertex of vertices) {
        const p = grazerVertexAt(path, age, travel, vertex);
        const height = p.y - survey.heightAt(p.x, p.z);
        maximumHeight = Math.max(maximumHeight, height);
        if (height < 0) continue;
        exposedMin = Math.min(exposedMin, vertex.z);
        exposedMax = Math.max(exposedMax, vertex.z);
        for (const center of road)
          assert.ok(
            (p.x - center.x) ** 2 + (p.z - center.z) ** 2 > 120 ** 2,
            `grazer clears road and camera at age ${age}`,
          );
      }
      const span = (exposedMax - exposedMin) * GRAZER_SCALE.z;
      assert.ok(
        maximumHeight < (bounds.max.x - bounds.min.x) * GRAZER_SCALE.x * 0.55,
        'the animal stays below its own body width',
      );
      if (age === 3.9) {
        assert.ok(
          maximumHeight > 95,
          'the crown clears the old low silhouette',
        );
        assert.ok(span > maximumHeight * 3, 'a long profile along the sand');
      }
      if (age === 5.9) {
        assert.ok(
          exposedMax < 40 && exposedMin < -145,
          'the shovel vanishes first',
        );
        assert.ok(
          maximumHeight > 99,
          'the submerged head leaves a visible shoulder',
        );
      }
      if (age === 6.5)
        assert.ok(
          exposedMax < -24 && maximumHeight > 35,
          'last armour plates submerge late',
        );
      if (age === 2.5 || age === 5.25)
        assert.ok(maximumHeight > 68, 'the shoulders follow the head');
      if (age < 1.2 || age >= 7.5)
        assert.ok(maximumHeight < 0, 'the crest starts and ends buried');
      assert.ok(
        exposedMax - exposedMin < (bounds.max.z - bounds.min.z) * 0.55,
        'most length remains implied beneath sand',
      );
    }
  } finally {
    disposeFixture(gltf.scene);
  }
});

test('grazer sends broad sand ripples beyond its body, freezes while paused and settles without shake in reduced motion', () => {
  const track = createSaffronTrack(),
    survey = createLandformSurvey(track),
    path = createGrazerPath(track, survey),
    resources = createResources();
  const sand = resources.material(new T.MeshStandardMaterial());
  const effects = createDesertEffects(
    track,
    survey,
    { sand },
    resources,
    new T.Group(),
  );
  const ridge = effects.group.getObjectByName(
    'Saffron / deforming ridge raised by subsurface burrower',
  );
  const positions = ridge.geometry.attributes.position;
  const frame = {
    time: 2,
    motion: { saffron: { grazer: { startedAt: 0 } } },
    settings: { quality: 'high' },
  };
  const outer = [];
  for (let i = 0; i < positions.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(positions, i);
    const cross = p.clone().sub(path.start).dot(path.right);
    if (Math.abs(cross) > 252) outer.push({ i, cross, base: p.y });
  }
  try {
    effects.update(frame);
    const first = positions.array.slice();
    const raised = outer.filter((p) => positions.getY(p.i) - p.base > 3);
    assert.ok(raised.length > 20, 'sand heaves well beyond both flanks');
    assert.ok(
      raised.some((p) => p.cross < -252) && raised.some((p) => p.cross > 252),
      'waves span both sides of the surrounding sand',
    );
    ridge.updateMatrixWorld(true);
    const crest = new T.Vector3().fromBufferAttribute(positions, raised[0].i);
    const fromAbove = new T.Raycaster(
      crest.clone().add(new T.Vector3(0, 500, 0)),
      new T.Vector3(0, -1, 0),
    );
    assert.ok(
      fromAbove.intersectObject(ridge, false).length > 0,
      'the sand has upward-facing triangles visible to the chase camera',
    );
    const version = positions.version;
    effects.update({ ...frame, mode: 'paused', dt: 0 });
    assert.equal(
      positions.version,
      version,
      'pause reuses the existing wave geometry',
    );
    assert.deepEqual(positions.array, first);
    effects.update({ ...frame, time: 4 });
    assert.ok(
      effects.focusPoints.length >= 3,
      'the lens follows the exposed flank',
    );
    assert.ok(
      outer.some((p) => Math.abs(positions.getY(p.i) - first[p.i * 3 + 1]) > 2),
      'the wide field visibly moves with event time',
    );
    effects.update({
      ...frame,
      time: 4,
      settings: { reducedMotion: true, quality: 'low' },
    });
    assert.ok(
      outer.every((p) => positions.getY(p.i) - p.base < 1),
      'reduced motion removes rolling shake while retaining the close mound',
    );
    assert.equal(
      effects.group.getObjectByName(
        'Saffron / sand disturbed by the actual breach',
      ).visible,
      false,
    );
    effects.update(frame);
    assert.deepEqual(
      positions.array,
      first,
      'restoring the same epoch reproduces the same sand',
    );
    effects.update({ ...frame, time: 26 });
    assert.equal(effects.focusPoints.length, 0);
    assert.ok(
      outer.every((p) => Math.abs(positions.getY(p.i) - p.base) < 0.0001),
      'the broad field settles back into the terrain',
    );
  } finally {
    effects.dispose();
    resources.dispose();
  }
});

test('the exposed production grazer has a sustained readable desktop grazing view', async (t) => {
  const level = createLevel({}),
    track = level.createTrack();
  const survey = createLandformSurvey(track),
    path = createGrazerPath(track, survey);
  const gltf = await loadKit(),
    vertices = [];
  gltf.scene.getObjectByName('burrower').traverse((o) => {
    if (!o.isMesh) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i += 8)
      vertices.push(
        new T.Vector3().fromBufferAttribute(o.geometry.attributes.position, i),
      );
  });
  // The conservative shared craft envelope includes every production chassis.
  const hull = new T.Box3(
    new T.Vector3(-2.25, -0.12, -3.51),
    new T.Vector3(2.25, 1.8, 3.7),
  );
  try {
    for (const aspect of [16 / 9, 4 / 3]) {
      for (const mode of ['chase', 'cockpit'])
        for (const speed of [137.2, 196, 251.2, 276.8]) {
          const rate = grazerRate(speed);
          const camera = new T.PerspectiveCamera(61, aspect, 0.1, 6000);
          const rig = createCameraRig(camera, level.camera, hull),
            subject = new T.Object3D();
          const offscreen = camera.clone();
          const views = [camera, offscreen].map((view) => ({
            camera: view,
            runStart: null,
            longest: { duration: 0, start: null, end: null },
            exposedSamples: 0,
          }));
          // Real elapsed seconds, including boost. Keep the bend in frame while
          // the head rises and dives, until the last row of plates disappears.
          const minimumReadableSeconds = 1.5;
          for (let step = 0; step <= 480; step++) {
            const state = {
              distance: grazerTrigger(track) + ((step / 60) * speed) / rate,
              shipId: speed > 270 ? 'needle' : 'kestrel',
              boosting: speed > 210,
              steer: 0,
              speed,
              lateral: 0,
            };
            const frame = track.sample(state.distance);
            subject.position
              .copy(frame.position)
              .addScaledVector(frame.up, 0.72);
            subject.quaternion.copy(frame.quaternion);
            rig.update(track, state, 1 / 60 / rate, {
              subject,
              mode,
              roadFrame: frame,
            });
            if (step < 108 || step % 6 !== 0) continue;
            const age = step / 60;
            const elapsed = age / rate;
            const travel = path.length * sampleBurrower(age).traveling;
            camera.updateMatrixWorld(true);
            for (const ahead of [130, 260]) {
              const line = track
                .sample(state.distance + ahead)
                .position.clone()
                .project(camera);
              assert.ok(
                Math.abs(line.x) < 0.9 &&
                  Math.abs(line.y) < 0.8 &&
                  Math.abs(line.z) < 1,
                'next bend remains in the view',
              );
            }
            // Negative control: the same silhouette must fail when the observer
            // is displaced sideways beyond the whole frustum, with identical optics.
            offscreen.copy(camera);
            offscreen.translateX(100_000);
            offscreen.updateMatrixWorld(true);
            for (const view of views) {
              const screen = new T.Box2();
              let exposed = 0,
                visible = 0;
              for (const vertex of vertices) {
                const p = grazerVertexAt(path, age, travel, vertex);
                if (p.y <= survey.heightAt(p.x, p.z)) continue;
                exposed++;
                const projected = p.clone().project(view.camera);
                if (
                  Math.abs(projected.x) >= 1 ||
                  Math.abs(projected.y) >= 1 ||
                  Math.abs(projected.z) >= 1
                )
                  continue;
                const steps = Math.ceil(
                  p.distanceTo(view.camera.position) / 24,
                );
                let blocked = false;
                const ray = new T.Vector3();
                for (let i = 1; i < steps; i++) {
                  ray.copy(view.camera.position).lerp(p, i / steps);
                  if (ray.y < survey.heightAt(ray.x, ray.z) + 0.15) {
                    blocked = true;
                    break;
                  }
                }
                if (blocked) continue;
                visible++;
                screen.expandByPoint(new T.Vector2(projected.x, projected.y));
              }
              view.exposedSamples += exposed;
              if (view.camera === camera && age >= 2.1 && age <= 6.8)
                assert.ok(
                  visible > 15,
                  `the breach and dive remain visible at ${speed} m/s, aspect ${aspect}, age ${age}`,
                );
              const size = screen.getSize(new T.Vector2()),
                center = screen.getCenter(new T.Vector2());
              const head = path.start
                .clone()
                .addScaledVector(path.forward, travel);
              head.y = path.heightAt(travel) + 30;
              const next = head.clone().addScaledVector(path.forward, 100);
              const readable =
                visible > 100 &&
                visible / exposed > 0.85 &&
                size.x > 0.19 &&
                size.y > 0.11 &&
                Math.abs(center.x) < 0.6 &&
                next.project(view.camera).x <
                  head.project(view.camera).x - 0.03;
              if (readable) {
                view.runStart ??= elapsed;
                const duration = elapsed - view.runStart;
                if (duration > view.longest.duration)
                  view.longest = {
                    duration,
                    start: view.runStart,
                    end: elapsed,
                  };
              } else view.runStart = null;
            }
          }
          assert.ok(
            views[0].longest.duration >= minimumReadableSeconds,
            `whole exposed grazer needs ${minimumReadableSeconds}s of consecutive readable grazing at ${speed} m/s, aspect ${aspect}; best was ${JSON.stringify(views[0].longest)}`,
          );
          assert.ok(views[1].exposedSamples > 0);
          assert.equal(
            views[1].longest.duration,
            0,
            'an off-sightline grazer cannot satisfy the same readable-window check',
          );
          t.diagnostic(
            `${mode} ${speed} m/s, aspect ${aspect}: readable grazing ${views[0].longest.start}–${views[0].longest.end}s (${views[0].longest.duration}s); off-sightline control 0s`,
          );
        }
    }
  } finally {
    disposeFixture(gltf.scene);
  }
});
