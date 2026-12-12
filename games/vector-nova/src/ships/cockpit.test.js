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
  ShaderLib,
  Texture,
  Vector2,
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

function hullPoint(point, seat) {
  // Cabin axes are rotated half a turn about the pilot's vertical.
  return point.set(-point.x, point.y, -point.z).add(seat);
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

function checkGlassAlignment(hull, model, seat) {
  const outside = glassVertices(hull);
  const inside = glassVertices(model);
  assert.ok(outside.length > 0);
  assert.equal(inside.length, outside.length, 'matching canopy vertex count');
  // The hull faces +Z, and the cockpit stores the same stations relative
  // to the eye along -Z. Match each vertex once regardless of export order.
  for (const point of inside) {
    hullPoint(point, seat);
    const match = outside.findIndex((v) => v.distanceToSquared(point) < 1e-8);
    assert.notEqual(
      match,
      -1,
      `No exterior glass match within 0.1 mm of ${point.toArray()}`,
    );
    outside.splice(match, 1);
  }
}

function wingSamples(model, material, seat) {
  const samples = [];
  const painted = material.endsWith('_Ceramic');
  model.updateMatrixWorld();
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.name !== material) return;
    const { position, uv } = mesh.geometry.attributes;
    if (painted) assert.ok(uv, 'missing livery UVs');
    for (let i = 0; i < position.count; ++i) {
      const point = new Vector3()
        .fromBufferAttribute(position, i)
        .applyMatrix4(mesh.matrixWorld);
      if (seat) hullPoint(point, seat);
      samples.push({
        point,
        paint: painted ? new Vector2().fromBufferAttribute(uv, i) : null,
      });
    }
  });
  return samples.sort((a, b) => a.point.z - b.point.z);
}

// Compare independently reordered exports without assuming that the exporter
// splits vertices at the same shading or tangent seams in both scenes.
function checkSamples(expected, actual, label) {
  const tolerance = 0.0001; // 0.1 mm
  let start = 0;
  for (const { point, paint } of expected) {
    while (start < actual.length && actual[start].point.z < point.z - tolerance)
      ++start;
    let match = false;
    for (let i = start; i < actual.length; i++) {
      const candidate = actual[i];
      if (candidate.point.z > point.z + tolerance) break;
      if (
        candidate.point.distanceToSquared(point) <= tolerance ** 2 &&
        (!paint || candidate.paint.distanceToSquared(paint) <= 1e-10)
      ) {
        match = true;
        break;
      }
    }
    if (!match) assert.fail(`${label} mismatch at ${point.toArray()}`);
  }
}

// Material and forward station of the existing prow fittings in hull metres.
// Each fitting reaches the leading extremity of the corresponding airframe.
const prows = {
  kestrel: { finish: 'Titanium', start: 3.6 },
  shrike: { finish: 'metal', start: 3.14 },
  // Between the 3.298 m return and 3.300 m bezel, clear of float rounding.
  bastion: { finish: 'darkmetal', start: 3.299 },
  needle: { finish: 'machined', start: 3.33 },
};

function checkForebody(id, prefix, hull, model, seat) {
  const paint = prefix + 'Ceramic';
  const outside = wingSamples(hull, paint);
  const inside = wingSamples(model, paint, seat);
  assert.ok(inside.length && outside.length, 'missing ' + paint);
  // The cockpit omits the tail. Every painted vertex it does carry, including
  // the root panels, must reproduce the exterior's position and atlas address.
  checkSamples(inside, outside, paint + ' paint');
  checkSamples(
    outside.filter(({ point }) => point.z > 0.6),
    inside,
    id + ' forward wing',
  );
  const { finish, start } = prows[id];
  const tips = wingSamples(hull, prefix + finish).filter(
    ({ point }) => point.z > start,
  );
  const shoes = wingSamples(model, prefix + finish, seat).filter(
    ({ point }) => point.z > start,
  );
  const frontZ = new Box3().setFromObject(hull, true).max.z;
  for (const side of [-1, 1]) {
    assert.ok(
      inside.some(({ point }) => {
        const x = point.x * side;
        if (id === 'kestrel') return x > 0.45 && x < 0.75 && point.z < 0.2;
        if (id === 'shrike') return x > 2.1 && point.z > 1;
        if (id === 'bastion') return x > 1 && point.z > 3.2;
        return x > 0 && x < 0.08 && point.z > 3.3;
      }),
      'missing ' + id + ' outer panel or prow ' + side,
    );
    assert.ok(
      tips.some(
        ({ point }) => point.x * side > 0 && point.z >= frontZ - 0.0001,
      ),
      'missing exterior tip ' + side,
    );
  }
  checkSamples(tips, shoes, id + ' tips');
  checkSamples(shoes, tips, id + ' tips');
}

function checkReadout(model, screen, eye, steer) {
  const { position, uv } = screen.geometry.attributes;
  const ray = new Raycaster();
  eye.updateMatrixWorld();
  for (const u of [0.1, 0.2, 0.5, 0.8, 0.9]) {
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

// At eye level the reflected ray should cross the tuned angle on each
// side of the actual pane, outside the part used to sight the track.
function checkGlassContour(model, eye, glass) {
  const shader = {
    uniforms: {},
    fragmentShader: ShaderLib.standard.fragmentShader,
  };
  glass.onBeforeCompile(shader);
  const shoulder = shader.uniforms.shoulderCosine.value;
  const ray = new Raycaster();
  function reflectedCosine(x) {
    ray.setFromCamera({ x, y: 0.3 }, eye);
    const [hit] = ray.intersectObject(model);
    assert.equal(hit.object.material, glass);
    const normal = hit.normal.transformDirection(hit.object.matrixWorld);
    return -ray.ray.direction.clone().reflect(normal).z;
  }
  for (const side of [-1, 1]) {
    assert.ok(reflectedCosine(0.45 * side) > shoulder, 'clear forward glass');
    assert.ok(reflectedCosine(side) < shoulder, 'visible glass edge');
  }
}

function pilotChecks(pilot, yoke) {
  assert.ok(pilot?.isSkinnedMesh && !Array.isArray(pilot.material));
  assert.equal(pilot.skeleton.bones.length, 6);
  const { position, skinIndex, skinWeight } = pilot.geometry.attributes;
  const triangles = (pilot.geometry.index?.count ?? position.count) / 3;
  assert.ok(triangles <= 21000, 'pilot triangles ' + triangles);
  const arms = [0, 3].map((hand) => {
    const [wrist, elbow, shoulder] = pilot.skeleton.bones
      .slice(hand, hand + 3)
      .map((bone) => bone.position);
    const anchor = shoulder.clone();
    const rest = elbow.clone();
    const upper = elbow.distanceTo(shoulder);
    const forearm = wrist.distanceTo(elbow);
    // Sample a rigid glove vertex through Three's actual skinning matrices.
    let i = 0;
    while (
      i < position.count &&
      (skinIndex.getX(i) !== hand || skinWeight.getX(i) !== 1)
    )
      i++;
    assert.ok(i < position.count, 'missing hand weights');
    return () => {
      const grip = yoke.localToWorld(
        new Vector3().fromBufferAttribute(position, i),
      );
      const glove = pilot.localToWorld(
        pilot.getVertexPosition(i, new Vector3()),
      );
      assert.ok(grip.distanceTo(glove) < 1e-6, 'glove slipped off grip');
      assert.ok(shoulder.equals(anchor), 'shoulder moved');
      assert.ok(Math.abs(upper - elbow.distanceTo(shoulder)) < 1e-6);
      assert.ok(Math.abs(forearm - wrist.distanceTo(elbow)) < 1e-6);
      if (yoke.rotation.z === 0) assert.ok(elbow.distanceTo(rest) < 1e-6);
    };
  });
  return () => arms.forEach((check) => check());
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
    const hull = await readModel(spec.id, spec.id);
    const borrowed = new Set(resources(hull));
    t.after(() => {
      for (const resource of borrowed) resource.dispose();
    });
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
    const prefix = spec.id === 'kestrel' ? 'Kestrel_' : spec.id + '_';
    const borrowedDisposals = [];
    const owned = new Set();
    const track = (resource) => {
      owned.add(resource);
      resource.addEventListener('dispose', () =>
        assert.ok(owned.delete(resource)),
      );
    };
    // The imported placeholder materials may be released at binding time.
    for (const resource of original) track(resource);
    for (const resource of borrowed)
      resource.addEventListener('dispose', () =>
        borrowedDisposals.push(resource.name),
      );
    const cabin = createCockpit(spec, reflection, model);
    cabin.fitHull(hull);
    for (const resource of resources(model)) {
      if (resource.isMaterial && resource.name.startsWith(prefix)) {
        const source = [...borrowed].find(
          (m) => m.isMaterial && m.name === resource.name,
        );
        assert.ok(source, 'missing hull finish ' + resource.name);
        assert.notEqual(source, resource);
        if (resource.name === prefix + 'Ceramic')
          assert.ok(resource.map?.isTexture, 'missing hull livery map');
        for (const property of Object.keys(source))
          if (source[property]?.isTexture)
            assert.equal(
              resource[property],
              source[property],
              resource.name + '.' + property,
            );
      }
      if (!borrowed.has(resource) && !owned.has(resource)) track(resource);
    }
    const glass = original.find(
      (resource) => resource.isMaterial && resource.name === 'Glass',
    );
    assert.ok(glass.transparent && glass.opacity <= 0.05 && !glass.depthWrite);
    assert.ok(glass.emissiveMap?.isTexture, 'missing canopy reflection map');
    assert.ok(owned.has(glass.emissiveMap), 'cockpit owns its reflection map');
    assert.equal(cabin.scene.environment, reflection);
    const yoke = model.getObjectByName('Yoke');
    const pilot = model.getObjectByName('Pilot');
    const checkPilot = pilotChecks(pilot, yoke);
    pilot.skeleton.computeBoneTexture();
    track(pilot.skeleton.boneTexture);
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
        checkPilot();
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
    checkGlassAlignment(hull, model, camera.position);
    checkForebody(spec.id, prefix, hull, model, camera.position);
    checkForwardClearance(model);
    for (const aspect of [16 / 9, 21 / 9]) {
      camera.aspect = aspect;
      for (const steer of [0, -1, 1]) {
        state.steer = steer;
        state.speed = steer ? 100 : 0;
        pilotView(subject, state);
        cabin.render(renderer, frame, sun);
        checkReadout(model, screen, eye, steer);
        checkEnclosure(model, eye, steer);
        if (!steer) checkGlassContour(model, eye, glass);
      }
    }
    cabin.dispose();
    cabin.dispose();
    assert.equal(pilot.skeleton.boneTexture, null);
    assert.deepEqual(borrowedDisposals, [], 'cockpit freed hull resources');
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

test('rejects a substitute or obsolete cockpit instead of drawing unpainted panels', async () => {
  const spec = SHIPS.find(({ id }) => id === 'shrike');
  const other = await readModel('needle', 'cockpit');
  assert.throws(
    () => createCockpit(spec, null, other),
    /missing its glass or painted airframe/,
  );
  const model = await readModel(spec.id, 'cockpit');
  const glass = [...resourcesFor(model).materials].find(
    (material) => material.name === 'Glass',
  );
  glass.emissiveMap.dispose();
  glass.emissiveMap = null;
  assert.throws(
    () => createCockpit(spec, null, model),
    /Missing cockpit reflection/,
  );
});
