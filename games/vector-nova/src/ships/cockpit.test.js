import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  BackSide,
  Box3,
  Color,
  DirectionalLight,
  FrontSide,
  Group,
  Mesh,
  PerspectiveCamera,
  Plane,
  Raycaster,
  ShaderLib,
  Texture,
  Triangle,
  Vector2,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPilotView } from '../camera/cockpit.js';
import { updateBoostState } from '../physics/index.js';
import { createShipHeatEffects } from '../effects/ship-heat.js';
import { readCindercoilHeatFeedback } from '../levels/cindercoil/ship-heat.js';
import { createHitFeedback } from '../pickups/hit-feedback.js';
import { createShipFeedbackPresentation } from '../pickups/ship-feedback.js';
import { DEVICE_COLORS } from '../pickups/theme.js';
import { SHIPS } from './catalog.js';
import { resourcesFor } from './index.js';
import { createCockpit, readPilotOptics } from './cockpit/index.js';
import { createInstruments } from './cockpit/instruments.js';
import { createLifetime } from '../core/lifecycle.js';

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
  return {
    scene,
    parser,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

async function readCabin(spec) {
  const { scene: model, parser } = await readModel(spec.id, 'cockpit');
  const optics = await readPilotOptics(model, parser);
  assert.ok(optics, 'missing pilot optics for ' + spec.id);
  return { model, optics };
}

function mountHull(hull) {
  const group = new Group();
  const airframe = new Group();
  group.visible = false;
  group.position.set(5, 2, 6);
  group.add(airframe);
  airframe.add(hull);
  group.updateMatrixWorld();
  return { group, airframe, hull };
}

function captureInstruments(t) {
  const labels = [];
  const bars = [];
  const sweeps = [];
  const ctx = {
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    scale() {},
    fillRect(x, y, width, height) {
      if (height > 0) bars.push({ x, y, color: this.fillStyle });
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc(x, y, radius, from, to) {
      if (to - from < 2 * Math.PI) sweeps.push(to - from);
    },
    fill() {},
    stroke() {},
    fillText(value) {
      labels.push(value);
      if (value.endsWith('%')) this.reserveColor = this.fillStyle;
    },
  };
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  });
  return { labels, bars, sweeps, ctx };
}

test('the pod fills both rails from the bottom and stops the needle without capping the digits', (t) => {
  const { labels, bars, sweeps, ctx } = captureInstruments(t);
  const lifetime = createLifetime();
  t.after(() => lifetime.dispose());
  const screen = {};
  const display = createInstruments(screen, SHIPS[0], lifetime);
  function render(kmh, energy, boostSpeed) {
    labels.length = bars.length = sweeps.length = 0;
    display({ state: { speed: kmh / 3.6, energy }, boostSpeed });
    // Only count lit segments matching the reserve percentage.
    return bars.filter((bar) => bar.color === ctx.reserveColor);
  }
  const low = render(400, 10);
  assert.equal(low.length, 2);
  assert.ok(low.every(({ y }) => y > 240));
  assert.ok(low[0].x < 384 && low[1].x > 384);
  assert.ok(labels.includes('LOW'));
  assert.deepEqual(sweeps, [1.5 * Math.PI, 0.75 * Math.PI]);

  // Check the warning against the simulation even when both values read 12%.
  function startsBoost(energy) {
    return updateBoostState(
      { speed: 100, energy },
      { throttle: 1, boost: true },
      [],
    );
  }
  const amber = render(400, 12.1);
  const red = render(400, 12);
  assert.ok(startsBoost(12.1) && !startsBoost(12));
  assert.notEqual(
    amber[0].color,
    red[0].color,
    'threshold within one rounded percentage',
  );
  const full = render(1040, 100);
  assert.equal(full.length, 20);
  assert.ok(labels.includes('1040') && labels.includes('CORE'));
  assert.deepEqual(sweeps, [1.5 * Math.PI, 1.5 * Math.PI]);

  // The same readout needs a new needle angle when the course changes.
  render(1040, 100, SHIPS[0].handling.boostSpeed * 2);
  assert.ok(labels.includes('1040'));
  assert.ok(Math.abs(sweeps[1] - (1.5 * Math.PI * 1040) / 1500) < 1e-10);
  render(1040, 100, SHIPS[0].handling.boostSpeed * 2);
  assert.equal(sweeps.length, 0, 'an unchanged dial stays cached');
});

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

// A pilot batch can retain the entire hull's vertex buffer and only draw
// selected triangles. Keep testing all vertices for full exterior exports.
function* vertexIndices(geometry, full = false) {
  const { start, count } = geometry.drawRange;
  if (full || count === Infinity) {
    for (let i = 0; i < geometry.attributes.position.count; i++) yield i;
  } else yield* new Set(geometry.index.array.subarray(start, start + count));
}

function wingSamples(model, material, seat) {
  const samples = [];
  const painted = material.endsWith('_Ceramic');
  model.updateMatrixWorld();
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.name !== material) return;
    const { position, uv } = mesh.geometry.attributes;
    if (painted) assert.ok(uv, 'missing livery UVs');
    for (const i of vertexIndices(mesh.geometry, !seat)) {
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
  // The two wings and the raised dial share an atlas, but lie on different
  // planes. Locate each pixel on the actual exported triangles.
  const { index, attributes } = screen.geometry;
  const { position, uv } = attributes;
  const faces = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const ids = [i, i + 1, i + 2].map((j) => index?.getX(j) ?? j);
    const pixels = ids.map(
      (j) => new Vector3(768 * uv.getX(j), 320 * uv.getY(j), 0),
    );
    const points = ids.map((j) =>
      screen.localToWorld(new Vector3().fromBufferAttribute(position, j)),
    );
    faces.push({ triangle: new Triangle(...pixels), points });
  }
  const ray = new Raycaster();
  eye.updateMatrixWorld();
  function sample(x, y) {
    const label = `Display (${x}, ${y}) at steer ${steer}`;
    const pixel = new Vector3(x + 0.5, y + 0.5, 0);
    const face = faces.find(({ triangle }) => triangle.containsPoint(pixel));
    assert.ok(face, label + ' unmapped');
    const point = face.triangle.getInterpolation(
      pixel,
      ...face.points,
      new Vector3(),
    );
    const ndc = point.clone().project(eye);
    assert.ok(
      Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) <= 1,
      label + ' clipped',
    );
    ray.setFromCamera(ndc, eye);
    const hit = ray
      .intersectObject(model)
      .find(({ object }) => !object.material.transparent);
    assert.ok(
      hit?.object === screen && hit.point.distanceTo(point) < 0.0001,
      label + ' obscured by ' + hit?.object.name,
    );
    return point;
  }

  const [left, right] = [false, true].map((mirror) =>
    [
      [32, 68],
      [50, 160],
      [72, 266],
    ].map(([x, y]) => sample(mirror ? 768 - x : x, y)),
  );
  const wings = new Plane().setFromCoplanarPoints(left[0], left[2], right[0]);
  for (const x of [153, 615]) {
    sample(x, 120);
    sample(x, 181);
  }
  assert.ok(wings.distanceToPoint(sample(384, 160)) >= 0.005, 'raised dial');
  sample(384, 216);
  sample(384, 34);
  for (const x of [258, 510]) sample(x, 160);
}

function checkForwardClearance(model) {
  // The exported eye is the origin and looks along -Z. Catch even thin
  // rails between sampled rays, excluding the outboard engine housings.
  const point = new Vector3();
  model.updateMatrixWorld();
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    const positions = mesh.geometry.attributes.position;
    for (const i of vertexIndices(mesh.geometry)) {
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

function checkCell(model) {
  const bounds = new Box3();
  let meshes = 0,
    triangles = 0;
  model.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry.drawRange.count) return;
    const g = o.geometry;
    const p = new Vector3();
    for (const i of vertexIndices(g))
      bounds.expandByPoint(
        p
          .fromBufferAttribute(g.attributes.position, i)
          .applyMatrix4(o.matrixWorld),
      );
    meshes++;
    triangles +=
      Math.min(
        g.drawRange.count,
        g.index?.count ?? g.attributes.position.count,
      ) / 3;
    if (o.material.name === 'Carbon')
      assert.ok(
        o.material.vertexColors && o.geometry.attributes.color,
        'baked occlusion',
      );
    for (const attribute of Object.values(o.geometry.attributes))
      assert.ok(attribute.array.every(Number.isFinite), o.name);
  });
  assert.ok(bounds.min.z < -0.7 && bounds.max.z > 0.2, 'full-depth cell');
  assert.ok(bounds.min.y < -0.5 && bounds.max.y > 0, 'footwell and canopy');
  assert.ok(meshes <= 28, 'batches ' + meshes);
  assert.ok(triangles <= 65000, 'triangles ' + triangles);
  return bounds;
}

function checkSharedHull(model, hull, optics, reflection, prefix) {
  const { ranges } = model.userData.pilotHull;
  assert.equal(optics.uv.itemSize, 2);
  assert.ok(optics.uv.array.every(Number.isFinite));
  for (const m of resourcesFor(model).materials)
    assert.ok(
      m.name !== 'Glass' && !m.name.startsWith(prefix),
      'duplicated ' + m.name,
    );

  const ship = mountHull(hull);
  const { group, airframe } = ship;
  const checks = [];
  let nose;
  hull.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { geometry, material, visible } = mesh;
    const {
      index,
      attributes: { position },
    } = geometry;
    const matrix = mesh.matrixWorld.clone();
    material.envMap = reflection;
    const runs = ranges[material.name] ?? [];
    const mask = new Uint8Array(index.count);
    for (let i = 0; i < runs.length; i += 2)
      mask.fill(1, runs[i], runs[i] + runs[i + 1]);
    const selected = index.array.filter((_, i) => mask[i]);
    const rest = index.array.filter((_, i) => !mask[i]);
    const pane = material.name === prefix + 'Glass';
    if (pane) {
      assert.equal(optics.uv.count, position.count);
      assert.equal(selected.length, index.count, 'incomplete canopy');
    }
    if (material.name === prefix + 'Ceramic') {
      assert.ok(material.map?.isTexture, 'missing hull livery map');
      nose = mesh;
    }
    // A nondefault world draw range must survive even a failed cockpit draw.
    if (material.name === prefix + 'Power') geometry.setDrawRange(3, 12);
    const full = { ...geometry.drawRange };
    checks.push((mounted) => {
      assert.equal(mesh.geometry, geometry);
      assert.equal(geometry.attributes.position, position);
      assert.equal(geometry.index, index);
      assert.equal(mesh.visible, visible);
      assert.equal(mesh.material, mounted && pane ? optics.glass : material);
      assert.equal(material.envMap, mounted ? null : reflection);
      assert.deepEqual(
        geometry.drawRange,
        mounted ? { start: 0, count: selected.length } : full,
      );
      if (!mounted) assert.ok(mesh.matrixWorld.equals(matrix));
      if (pane) assert.equal(geometry.attributes.uv, optics.uv);
      assert.deepEqual(index.array.subarray(0, selected.length), selected);
      assert.deepEqual(index.array.subarray(selected.length), rest);
    });
  });
  return {
    ship,
    nose,
    verify(mounted) {
      assert.equal(
        mounted ? airframe.parent.parent : airframe.parent,
        mounted ? model : group,
      );
      assert.equal(airframe.visible, true);
      assert.equal(group.visible, false);
      for (const check of checks) check(mounted);
    },
  };
}

function checkSharedEffects(t, { ship, nose }, camera, draw) {
  const { airframe } = ship;
  const hit = createHitFeedback(airframe);
  const heat = createShipHeatEffects(readCindercoilHeatFeedback);
  const field = createShipFeedbackPresentation();
  for (const effect of [field, heat, hit]) t.after(() => effect.dispose());
  airframe.add(field.group);
  field.update({ effects: { aegisRemaining: 2 } });
  heat.update({ ship, camera, mode: 'racing', motion: { contactId: 'spill' } });

  const lava = airframe.getObjectByName('Thermal edge / ' + nose.name);
  const impact = hit.group.getObjectByName('Combat hit / ' + nose.name);
  const shield = field.group.getObjectByName(
    'Aegis / hull field and outward pulses',
  );
  const expansion = lava.material.uniforms.expansion.value;
  for (const kind of ['arc', 'repulsor']) {
    hit.update(0.08, {}, kind);
    // No simulation step across the cut. These same objects and uniforms
    // should follow the currently visible hull with camera-specific offsets.
    function sample(root, lens) {
      const inside = lens !== camera;
      const visible = new Set();
      root.traverseVisible((o) => visible.add(o));
      for (const mesh of [lava, impact, shield]) {
        assert.ok(visible.has(mesh), mesh.name);
        mesh.material.onBeforeRender(null, root, lens);
        assert.ok(mesh.material.uniforms.strength.value > 0);
      }
      for (const mesh of [lava, impact]) {
        assert.equal(mesh.geometry, nose.geometry);
        assert.ok(mesh.matrixWorld.equals(nose.matrixWorld));
      }
      const u = impact.material.uniforms;
      assert.equal(u.color.value.getHex(), DEVICE_COLORS[kind]);
      assert.ok(
        u.worldToHull.value.equals(airframe.matrixWorld.clone().invert()),
      );
      const canopy = u.canopyScale.value;
      assert.equal(canopy, lava.material.uniforms.canopyScale.value);
      if (inside) {
        const pane = new Box3().setFromPoints(glassVertices(root));
        // The ellipse spans the glass from the fixed eye to the forward tip.
        assert.ok(Math.abs(canopy.x * pane.max.x - 1) < 1e-5);
        assert.ok(Math.abs(canopy.y * pane.min.z + 1) < 1e-5);
      } else assert.equal(canopy.lengthSq(), 0);
      const scale = u.viewScale.value;
      assert.ok(inside ? scale > 0 && scale < 1 : scale === 1);
      assert.equal(lava.material.uniforms.expansion.value, expansion * scale);
      assert.equal(shield.material.side, inside ? BackSide : FrontSide);
      assert.equal(shield.material.uniforms.inside.value, inside);
    }
    draw(sample);
    ship.group.visible = true;
    sample(ship.group, camera);
    ship.group.visible = false;
  }
}

for (const spec of SHIPS) {
  test(`${spec.id} cockpit matches its canopy, encloses the pilot, drives its controls and releases its resources`, async (t) => {
    const { model, optics } = await readCabin(spec);
    const { scene: hull, sha256 } = await readModel(spec.id, spec.id);
    assert.equal(model.userData.pilotHull.sha256, sha256);
    // Snapshot the unmounted pose for the same exterior alignment checks.
    const exterior = hull.clone();
    const borrowed = new Set(resources(hull));
    t.after(() => {
      for (const resource of borrowed) resource.dispose();
    });
    const { labels } = captureInstruments(t);
    const reflection = new Texture();
    reflection.addEventListener('dispose', () => assert.fail('borrowed probe'));
    const { glass } = optics;
    const prefix = spec.id === 'kestrel' ? 'Kestrel_' : spec.id + '_';
    const borrowedDisposals = [];
    const owned = new Set();
    const track = (resource) => {
      owned.add(resource);
      resource.addEventListener('dispose', () =>
        assert.ok(owned.delete(resource)),
      );
    };
    for (const resource of [...resources(model), glass, glass.emissiveMap])
      track(resource);
    for (const resource of borrowed)
      resource.addEventListener('dispose', () =>
        borrowedDisposals.push(resource.name),
      );
    const shared = checkSharedHull(model, hull, optics, reflection, prefix);
    const cabin = createCockpit(spec, reflection, model, optics);
    assert.throws(() => cabin.render(), /Fit the cockpit before drawing/);
    cabin.fitHull(shared.ship);
    assert.throws(() => cabin.fitHull(shared.ship), /already fitted/);
    for (const resource of resources(model))
      if (!borrowed.has(resource) && !owned.has(resource)) track(resource);
    const bounds = new Box3().setFromObject(model);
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
        shared.verify(true);
        eye = lens;
        this.inspect?.(scene, lens);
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
    // Inspect while the active airframe is in the pilot's coordinate system.
    function draw(inspect) {
      renderer.inspect = inspect;
      try {
        cabin.render(renderer, frame, sun);
      } finally {
        assert.ok(renderer.autoClear);
        shared.verify(false);
      }
    }
    let assembly;
    draw(() => {
      assembly = checkCell(model);
    });
    assert.equal(eye.position.x, 0, 'steering alone does not move the eye');
    assert.equal(eye.rotation.y, 0);
    assert.ok(eye.position.z > 0);
    assert.ok(yoke.rotation.z < 0);
    assert.ok(lamps.version > 0);
    assert.equal(lampColors().size, 2, 'partial power lights the inner LEDs');
    assert.deepEqual(labels, ['360', 'KM/H', 'AIR BOOST', 'CORE', '71%']);

    const previous = lamps.version;
    labels.length = 0;
    frame.settings.reducedMotion = true;
    camera.aspect = 21 / 9;
    draw(() =>
      assert.ok(checkCell(model).equals(assembly), 'no cockpit resizing'),
    );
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
    draw();
    assert.ok(lamps.version > previous);
    assert.equal(lampColors().size, 1, 'idle turns off both banks');
    assert.ok(labels.includes('50%'));
    assert.ok(labels.some((label) => label.includes('VECTOR')));
    frame.settings.reducedMotion = false;
    const subject = new Group();
    const pilotView = createPilotView(camera);
    pilotView(subject, state);
    draw(() => {
      assert.deepEqual(model.userData.pilotHull.eye, camera.position.toArray());
      checkGlassAlignment(exterior, model, camera.position);
      checkForebody(spec.id, prefix, exterior, model, camera.position);
      checkForwardClearance(model);
    });
    frame.pilotOffset = new Vector3();
    for (const aspect of [16 / 9, 21 / 9]) {
      camera.aspect = aspect;
      // Test the full travel envelope with the gloves on the moving yoke.
      for (const [steer, speed, y, z] of [
        [0, 0, 0, 0],
        [-1, 150, -0.006, 0.03],
        [1, 150, -0.006, 0.03],
        [-1, 5, 0.003, -0.02],
        [1, 5, 0.003, -0.02],
      ]) {
        state.steer = steer;
        state.speed = speed;
        frame.pilotOffset.set(-steer * 0.018, y, z);
        pilotView(subject, state);
        draw(() => {
          assert.ok(eye.position.x === frame.pilotOffset.x);
          assert.equal(eye.position.y, y);
          checkReadout(model, screen, eye, steer);
          checkEnclosure(model, eye, steer);
          if (!steer) checkGlassContour(model, eye, glass);
        });
      }
    }
    frame.pilotOffset.setScalar(0);
    await t.test('lava, impacts and Aegis survive a cockpit cut', (t) =>
      checkSharedEffects(t, shared, camera, draw),
    );
    const interrupt = () => {
      throw new Error('interrupted draw');
    };
    assert.throws(() => draw(interrupt), /interrupted draw/);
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

test('rejects a cockpit fitted to a different ship', async (t) => {
  const [spec, other] = SHIPS;
  const { model, optics } = await readCabin(spec);
  const { scene: hull } = await readModel(other.id, other.id);
  captureInstruments(t);
  const cabin = createCockpit(spec, null, model, optics);
  t.after(() => {
    cabin.dispose();
    for (const resource of resources(hull)) resource.dispose();
  });
  const ship = mountHull(hull);
  assert.throws(
    () => cabin.fitHull(ship),
    /Cockpit selection does not match the live hull/,
  );
});

test('rejects a cockpit without a baked reflection', async () => {
  const spec = SHIPS[0];
  const { model, optics } = await readCabin(spec);
  optics.glass.emissiveMap.dispose();
  optics.glass.emissiveMap = null;
  assert.throws(
    () => createCockpit(spec, null, model, optics),
    /Missing cockpit reflection/,
  );
});
