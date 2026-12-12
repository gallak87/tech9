import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Texture,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPilotView } from '../camera/cockpit.js';
import { SHIPS } from './catalog.js';
import { resourcesFor } from './index.js';
import { createCockpit } from './cockpit/index.js';

async function readModel(id, name) {
  const bytes = await readFile(
    new URL(`../../public/assets/ships/${id}/${name}.glb`, import.meta.url),
  );
  const loader = new GLTFLoader();
  // Use the real scene, materials and geometry without a DOM image decoder.
  loader.register(() => ({
    name: 'KHR_texture_basisu',
    loadTexture: async () => new Texture(),
  }));
  const { scene, parser } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  for (const image of parser.json.images ?? [])
    assert.ok(Number.isInteger(image.bufferView) && !image.uri);
  return scene;
}

function captureInstruments(t) {
  const labels = [];
  const ctx = {
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    beginPath() {},
    arc() {},
    stroke() {},
    fillText(value) {
      labels.push(value);
    },
  };
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  });
  return labels;
}

function resources(model) {
  const { geometries, materials, textures } = resourcesFor(model);
  return [...geometries, ...materials, ...textures];
}

function glassVertices(model) {
  const vertices = [];
  model.updateMatrixWorld();
  model.traverse((mesh) => {
    if (!mesh.isMesh || !/glass$/i.test(mesh.material.name)) return;
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++)
      vertices.push(
        new Vector3()
          .fromBufferAttribute(positions, i)
          .applyMatrix4(mesh.matrixWorld),
      );
  });
  return vertices;
}

async function checkGlassAlignment(id, model, seat) {
  const hull = await readModel(id, id);
  const outside = glassVertices(hull);
  const inside = glassVertices(model);
  assert.ok(outside.length > 0);
  assert.equal(inside.length, outside.length, 'matching canopy vertex count');
  // The hull faces +Z, and the cockpit stores the same stations relative
  // to the eye along -Z. Match each vertex once regardless of export order.
  for (const point of inside) {
    point.z *= -1;
    point.add(seat);
    const match = outside.findIndex((v) => v.distanceToSquared(point) < 1e-8);
    assert.notEqual(
      match,
      -1,
      `No exterior glass match within 0.1 mm of ${point.toArray()}`,
    );
    outside.splice(match, 1);
  }
  for (const resource of resources(hull)) resource.dispose();
}

function checkReadout(model, screen, eye, steer) {
  const { position, uv } = screen.geometry.attributes;
  const ray = new Raycaster();
  eye.updateMatrixWorld();
  for (const u of [0.2, 0.5, 0.8]) {
    for (const v of [0.24, 0.5, 0.76]) {
      // Interpolate the four UV corners on the tilted display.
      const point = new Vector3();
      for (let i = 0; i < position.count; i++) {
        const weight = (uv.getX(i) ? u : 1 - u) * (uv.getY(i) ? v : 1 - v);
        point.addScaledVector(
          new Vector3().fromBufferAttribute(position, i),
          weight,
        );
      }
      const ndc = screen.localToWorld(point).project(eye);
      const sample = `Display (${u}, ${v}) at steer ${steer}`;
      assert.ok(
        Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) <= 1,
        sample + ' clipped',
      );
      ray.setFromCamera(ndc, eye);
      const hit = ray
        .intersectObject(model)
        .find(({ object }) => !object.material.transparent);
      assert.ok(
        hit?.object === screen,
        sample + ' obscured by ' + hit?.object.name,
      );
    }
  }
}

function checkForwardClearance(model) {
  // The exported eye is the origin and looks along -Z. Catch even thin
  // rails between sampled rays, excluding the outboard engine housings.
  const point = new Vector3();
  model.updateMatrixWorld();
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; ++i) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      if (point.z < 0 && point.y > 0 && Math.abs(point.x) < 0.5)
        assert.fail(
          `${mesh.name} above the forward eye line at ${point.toArray()}`,
        );
    }
  });
}

function checkEnclosure(model, eye, steer) {
  eye.updateMatrixWorld();
  const ray = new Raycaster();
  ray.near = eye.near;
  const where = `aspect ${eye.aspect}, steer ${steer}`;
  function sightline(label) {
    const hits = ray.intersectObject(model);
    // A distant foreplane seen through a gap does not seal the cabin.
    const first = hits[0];
    assert.ok(
      first && (first.object.material.name === 'Glass' || first.distance < 1.1),
      `Open canopy at ${label}, ${where}`,
    );
    return hits;
  }
  function clearPane(label) {
    for (const hit of sightline(label)) {
      assert.ok(
        hit.object.material.name === 'Glass' && hit.uv,
        `${hit.object.name} obstructs ${label}, ${where}`,
      );
    }
  }
  for (const x of [-0.2, 0, 0.2]) {
    ray.setFromCamera({ x, y: 0.08 }, eye);
    clearPane('road ' + x);
  }
  // Require uninterrupted glazing from the horizon to the top corners, even
  // with the eye displaced at full steering lock on ultrawide screens.
  for (const x of [-0.97, -0.52, -0.2, 0, 0.2, 0.52, 0.97]) {
    for (const y of [0.1, 0.4, 0.7, 0.97]) {
      ray.setFromCamera({ x, y }, eye);
      clearPane(`windshield (${x}, ${y})`);
    }
  }
  for (const side of [-1, 0, 1]) {
    // Look beyond the forward frustum at the side panes and overhead.
    const direction = new Vector3(side, side ? 0.14 : 1, -0.27);
    ray.set(
      eye.position,
      direction.normalize().applyQuaternion(eye.quaternion),
    );
    clearPane('glazing ' + side);
  }
  // The lower flanks may meet a sill or a console.
  for (const side of [-1, 1]) {
    for (const [x, y] of [
      [0.73, -0.1],
      [0.46, -0.26],
    ]) {
      ray.setFromCamera({ x: side * x, y }, eye);
      sightline(`(${side * x}, ${y})`);
    }
    ray.setFromCamera({ x: side * 0.97, y: -0.75 }, eye);
    const sill = sightline('sill ' + side);
    assert.ok(
      sill.some(
        (hit) => hit.distance < 1.1 && !hit.object.material.transparent,
      ),
      `Missing lower sill ${side}, ${where}`,
    );
  }
}

for (const spec of SHIPS) {
  test(`${spec.id} cockpit matches its canopy, encloses the pilot, drives its controls and releases its resources`, async (t) => {
    const model = await readModel(spec.id, 'cockpit');
    const bounds = new Box3().setFromObject(model);
    assert.ok(bounds.min.z < -0.7 && bounds.max.z > 0.2, 'full-depth cell');
    assert.ok(bounds.min.y < -0.5 && bounds.max.y > 0, 'footwell and canopy');
    let meshes = 0,
      triangles = 0;
    model.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      triangles +=
        (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      if (o.material.name === 'Carbon')
        assert.ok(
          o.material.vertexColors && o.geometry.attributes.color,
          'baked occlusion',
        );
      for (const attribute of Object.values(o.geometry.attributes))
        assert.ok(attribute.array.every(Number.isFinite), o.name);
    });
    assert.ok(meshes <= 28, 'batches ' + meshes);
    assert.ok(triangles <= 65000, 'triangles ' + triangles);
    const labels = captureInstruments(t);
    const reflection = new Texture();
    reflection.addEventListener('dispose', () => assert.fail('borrowed probe'));
    const original = resources(model);
    const cabin = createCockpit(spec, reflection, model);
    const owned = new Set([...original, ...resources(model)]);
    const glass = original.find(
      (resource) => resource.isMaterial && resource.name === 'Glass',
    );
    assert.ok(glass.transparent && glass.opacity <= 0.05 && !glass.depthWrite);
    assert.equal(cabin.scene.environment, reflection);
    const yoke = model.getObjectByName('Yoke');
    const screen = model.getObjectByName('DashScreen');
    const lamps = model.getObjectByName('ShiftLamps').geometry.attributes.color;
    const lampColors = () =>
      new Set(
        Array.from({ length: lamps.count }, (_, i) =>
          new Color().fromBufferAttribute(lamps, i).getHex(),
        ),
      );
    assert.equal(screen.material.map.flipY, false);
    const camera = new PerspectiveCamera(66, 16 / 9);
    const sun = new DirectionalLight();
    let eye;
    const renderer = {
      autoClear: true,
      clearDepth() {},
      render(scene, lens) {
        assert.equal(this.autoClear, false);
        assert.equal(scene, cabin.scene);
        assert.equal(lens.aspect, camera.aspect);
        scene.updateMatrixWorld();
        eye = lens;
      },
    };
    const state = {
      shipId: spec.id,
      speed: 100,
      energy: 71,
      steer: 0.6,
      boosting: true,
    };
    const frame = {
      camera,
      state,
      settings: {},
      motion: { motion: { mode: 'flight' } },
    };
    cabin.render(renderer, frame, sun);
    assert.ok(renderer.autoClear);
    assert.ok(eye.position.x > 0 && eye.position.z > 0 && eye.rotation.y < 0);
    assert.ok(yoke.rotation.z < 0);
    assert.ok(lamps.version > 0);
    assert.equal(lampColors().size, 2, 'partial power lights the inner LEDs');
    for (const label of [spec.name.toUpperCase(), '360', '71%', 'AIR BOOST'])
      assert.ok(
        labels.some((value) => value.includes(label)),
        label,
      );

    const previous = lamps.version;
    labels.length = 0;
    frame.settings.reducedMotion = true;
    camera.aspect = 21 / 9;
    cabin.render(renderer, frame, sun);
    assert.ok(yoke.rotation.z === 0);
    assert.equal(eye.position.length(), 0);
    assert.ok(
      new Box3().setFromObject(model).equals(bounds),
      'no mesh resizing',
    );
    assert.equal(labels.length, 0, 'unchanged readout');
    assert.equal(lamps.version, previous, 'unchanged lamps');

    state.speed = 0;
    state.energy = 50;
    frame.motion = { motion: { mode: 'magnetic' }, vectorActive: true };
    cabin.render(renderer, frame, sun);
    assert.ok(lamps.version > previous);
    assert.equal(lampColors().size, 1, 'idle turns off both banks');
    assert.ok(labels.includes('50%'));
    assert.ok(labels.some((label) => label.includes('VECTOR')));
    frame.settings.reducedMotion = false;
    const subject = new Group();
    const pilotView = createPilotView(camera);
    pilotView(subject, state);
    await checkGlassAlignment(spec.id, model, camera.position);
    checkForwardClearance(model);
    for (const aspect of [16 / 9, 21 / 9]) {
      camera.aspect = aspect;
      for (const steer of [0, -1, 1]) {
        state.steer = steer;
        state.speed = steer ? 100 : 0;
        pilotView(subject, state);
        cabin.render(renderer, frame, sun);
        if (aspect === 16 / 9) checkReadout(model, screen, eye, steer);
        checkEnclosure(model, eye, steer);
      }
    }
    for (const object of owned)
      object.addEventListener('dispose', () => assert.ok(owned.delete(object)));
    cabin.dispose();
    cabin.dispose();
    assert.equal(owned.size, 0);
  });
}

test('rejects an incomplete cockpit and releases its model', () => {
  const model = new Mesh();
  let disposed = false;
  model.geometry.addEventListener('dispose', () => {
    disposed = true;
  });
  assert.throws(() => createCockpit(SHIPS[0], null, model), /missing/);
  assert.ok(disposed);
});
