import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  Box3,
  Color,
  DirectionalLight,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Texture,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SHIPS } from './catalog.js';
import { resourcesFor } from './index.js';
import { createCockpit } from './cockpit/index.js';

async function readCabin(id) {
  const bytes = await readFile(
    new URL(`../../public/assets/ships/${id}/cockpit.glb`, import.meta.url),
  );
  const loader = new GLTFLoader();
  // Use the real scene, materials and geometry without a DOM image decoder.
  loader.register(() => ({
    name: 'test-images',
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

for (const spec of SHIPS) {
  test(`${spec.id} cockpit keeps its authored dimensions, drives its controls and releases its resources`, async (t) => {
    const model = await readCabin(spec.id);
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
    const state = { speed: 100, energy: 71, steer: 0.6, boosting: true };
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
    camera.aspect = 16 / 9;
    frame.settings.reducedMotion = false;
    for (const steer of [0, -1, 1]) {
      state.steer = steer;
      state.speed = steer ? 100 : 0;
      cabin.render(renderer, frame, sun);
      checkReadout(model, screen, eye, steer);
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
