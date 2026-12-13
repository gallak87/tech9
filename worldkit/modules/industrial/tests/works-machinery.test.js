import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {
  bindWorksCoating,
  createDieContactMaterial,
  createForgeDustMaterial,
  createBearingFeed,
  createExchangerCrown,
  createWorksBusway,
  createWorksKit,
  createWorksRailLamp,
  createForgeTooling,
  createHeatRecoveryStack,
  createIndustrialFinish,
  createIndustrialKit,
  createInspectionWalk,
  createCoolingCradle,
  createSlideGuide,
  createSaltNoise,
  createTransferRigging,
  createSlideTool,
  createWorksFlywheel,
} from '@worldkit/environment/industrial';

const press = {
  width: 45,
  depth: 28,
  height: 10,
  distance: 1180,
  lateral: -12,
};

function inspect(t, parts) {
  const bounds = {};
  for (const { kind, geometry } of parts) {
    t.after(() => geometry.dispose());
    assert.ok(!bounds[kind], 'one buffer per finish: ' + kind);
    assert.equal(geometry.index, null);
    const { position, normal, uv } = geometry.attributes;
    assert.ok(position.count > 0 && position.count % 3 === 0);
    for (const attribute of [position, normal, uv]) {
      assert.equal(attribute.count, position.count);
      assert.ok(attribute.array.every(Number.isFinite), kind);
    }
    // A bevel as wide as half a plate's depth collapses its side faces.
    const face = new T.Triangle();
    for (let i = 0; i < position.count; i += 3) {
      face.setFromAttributeAndIndices(position, i, i + 1, i + 2);
      assert.ok(face.getArea() > 0, kind);
    }
    geometry.computeBoundingBox();
    bounds[kind] = geometry.boundingBox;
  }
  return bounds;
}

test('heat recovery stacks share their header elevation and retain a recessed flue', (t) => {
  for (const [radius, height] of [
    [35, 205],
    [30, 262],
  ]) {
    const parts = createHeatRecoveryStack({ radius, height });
    const { cast, copper, cavity } = inspect(t, parts);
    assert.equal(cast.min.y, 0);
    assert.equal(cast.max.y, height);
    assert.equal(cast.max.x, radius * 1.3);
    assert.ok(copper.min.y < 121 && copper.max.y >= 121);
    assert.equal(cavity.max.y, height - 45);
    const sightline = new T.Raycaster(
      new T.Vector3(1, height + 1, 0),
      new T.Vector3(0, -1, 0),
    );
    const material = new T.MeshBasicMaterial();
    t.after(() => material.dispose());
    const [floor] = sightline.intersectObjects(
      parts.map(({ geometry }) => new T.Mesh(geometry, material)),
    );
    assert.equal(floor.point.y, cavity.max.y);
  }
});

test('press skirt fits its strike footprint and the telescoping rams use a centred unit stroke', (t) => {
  const parts = createForgeTooling(press);
  const shoe = inspect(t, parts.shoe);
  const rams = inspect(t, parts.rams);
  const crown = inspect(t, parts.crown);
  assert.deepEqual(shoe.caution.min.toArray(), [
    -press.width / 2,
    -press.height / 2,
    -press.depth / 2,
  ]);
  assert.equal(shoe.caution.max.x, press.width / 2);
  assert.equal(shoe.caution.max.z, press.depth / 2);
  assert.ok(
    shoe.signal.min.z < -press.depth / 2 && shoe.signal.max.z > press.depth / 2,
  );
  assert.equal(rams.polished.min.y, -0.5);
  assert.equal(rams.polished.max.y, 0.5);
  for (const axis of ['x', 'z']) {
    for (const bearing of [shoe.polished, crown.steel]) {
      assert.ok(bearing.min[axis] < rams.polished.min[axis]);
      assert.ok(bearing.max[axis] > rams.polished.max[axis]);
    }
  }
});

test('inspection walk fixtures face the operator and brackets extend behind the pipes', (t) => {
  const walk = inspect(t, createInspectionWalk());
  assert.equal(walk.steel.min.z, -29);
  assert.equal(walk.steel.max.z, 29);
  assert.ok(walk.fixture.min.x < walk.steel.min.x);
  assert.ok(walk.fixture.max.y > walk.amber.max.y);
  assert.ok(walk.steel.max.x > walk.cast.max.x && walk.cast.max.y < 0);
});

test('works coatings preserve their substrate maps, local panels and finish ownership', async (t) => {
  const released = [];
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => {
    const texture = new T.Texture();
    texture.addEventListener('dispose', () => released.push(texture));
    return texture;
  });
  const finish = createIndustrialFinish(
    { capabilities: { getMaxAnisotropy: () => 8 } },
    { maxAnisotropy: 4 },
  );
  const kit = createIndustrialKit({ finish });
  try {
    const { shell, steel, amber } = kit.materials;
    finish.bind(amber, 'steel');
    const keys = new Set();
    const kinds = ['shell', 'dark', 'steel', 'cast', 'amber'];
    for (const kind of kinds) {
      const material = kit.materials[kind];
      const key = material.customProgramCacheKey();
      bindWorksCoating(material, kind);
      assert.notEqual(material.customProgramCacheKey(), key);
      keys.add(material.customProgramCacheKey());
    }
    await finish.ready;
    assert.equal(keys.size, kinds.length);
    assert.equal(finish.ownedTextures.size, 2);
    assert.notEqual(shell.map, steel.map);
    assert.equal(steel.map.anisotropy, 4);
    for (const kind of kinds) {
      const material = kit.materials[kind];
      const base = material.isMeshPhysicalMaterial
        ? T.ShaderLib.physical
        : T.ShaderLib.standard;
      const shader = { ...base, uniforms: {} };
      material.onBeforeCompile(shader, null);
      assert.equal(
        shader.uniforms.industrialDetail.value,
        kind === 'shell' ? shell.map : steel.map,
      );
      assert.match(shader.vertexShader, /industrialPoint\s*=\s*position/);
      assert.match(
        shader.fragmentShader,
        /texture2D\(industrialDetail,uvPlate/,
      );
      assert.equal(
        shader.fragmentShader.includes('localPlate'),
        kind === 'shell',
      );
    }
    kit.dispose();
    assert.equal(released.length, 0);
  } finally {
    kit.dispose();
    finish.dispose();
    finish.dispose();
  }
  assert.equal(released.length, 2);
  assert.equal(new Set(released).size, 2);
});

test('each die controls its own dust age and contact in distance/lateral metres', () => {
  const noise = createSaltNoise();
  let releases = 0;
  noise.addEventListener('dispose', () => releases++);
  const first = createForgeDustMaterial(noise);
  const second = createForgeDustMaterial(noise);
  const contact = createDieContactMaterial(press);
  try {
    for (const material of [first, second, contact]) {
      assert.ok(
        material.transparent && material.depthTest && !material.depthWrite,
      );
    }
    assert.equal(first.uniforms.cloud.value, noise);
    assert.equal(second.uniforms.cloud.value, noise);
    first.uniforms.age.value = 0.6;
    assert.equal(second.uniforms.age.value, 0);
    assert.equal(contact.uniforms.load.value, 0);
    assert.deepEqual(contact.uniforms.centre.value.toArray(), [
      press.distance,
      press.lateral,
    ]);
    assert.deepEqual(contact.uniforms.span.value.toArray(), [
      press.depth / 2,
      press.width / 2,
    ]);
    assert.match(contact.vertexShader, /attribute vec2 roadCoord/);
  } finally {
    first.dispose();
    second.dispose();
    contact.dispose();
    assert.equal(releases, 0);
    noise.dispose();
  }
});

test('sliding head, landing markers and transfer hardware stay within their mounted envelopes', (t) => {
  const slide = inspect(
    t,
    createSlideTool({ width: 12, height: 18, depth: 30 }),
  );
  const sweep = new T.Box3(new T.Vector3(-6, -9, -15), new T.Vector3(6, 9, 15));
  for (const box of Object.values(slide)) assert.ok(sweep.containsBox(box));
  const { marker, crane, clamp } = createTransferRigging();
  const lamp = inspect(t, marker);
  assert.ok(lamp.dark.min.y < 0 && lamp.dark.max.y >= lamp.amber.min.y);
  assert.ok(lamp.amber.containsPoint(lamp.fixture.getCenter(new T.Vector3())));
  for (const box of Object.values(inspect(t, clamp)))
    assert.ok(box.max.z <= -100);
  for (const box of Object.values(inspect(t, crane)))
    assert.ok(box.max.y < 237);
});

test('crown teeth clear the fixed side cheeks and base through a complete revolution', (t) => {
  const { rotor, pedestal } = createWorksFlywheel();
  inspect(t, rotor);
  inspect(t, pedestal);
  for (const { geometry } of rotor) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++)
      assert.ok(Math.hypot(p.getY(i), p.getZ(i)) < 102);
  }
});

test('cooling cradle reaches the overhang and sliding shaft stays between guides', (t) => {
  const frame = inspect(t, createCoolingCradle());
  assert.ok(frame.dark.max.y >= -45.5 && frame.cast.min.z <= -73);
  const { guide, gland } = createSlideGuide();
  const mount = inspect(t, guide),
    seal = inspect(t, gland);
  assert.ok(mount.steel.max.z > seal.cast.max.z);
  assert.ok(seal.dark.max.x + 24 < 28);
});

test('works lamp, feeds and suspended busway face the occupied side', (t) => {
  const lamp = inspect(t, createWorksRailLamp());
  assert.ok(lamp.fixture.min.x < lamp.dark.min.x);
  assert.ok(lamp.fixture.max.z < lamp.steel.max.z);
  const feed = inspect(t, createBearingFeed({ height: 120 }));
  assert.equal(feed.steel.max.y, 60);
  assert.ok(feed.fixture.min.z < feed.steel.min.z);
  const bus = inspect(t, createWorksBusway({ span: 270 }));
  assert.equal(bus.steel.max.x, 135);
  assert.ok(bus.fixture.min.y < bus.dark.min.y);
});

test('pressure crown finishes share the working kit and seat the return loops under the clamps', (t) => {
  const finish = createIndustrialFinish();
  const kit = createWorksKit({ finish });
  t.after(() => {
    kit.dispose();
    finish.dispose();
  });
  const bounds = inspect(t, createExchangerCrown());
  assert.ok(bounds.copper.max.y > bounds.cast.max.y);
  assert.ok(bounds.copper.max.y < bounds.steel.max.y);
  for (const kind of Object.keys(bounds)) {
    if (!['copper', 'cavity', 'fixture'].includes(kind))
      assert.ok(kit.materials[kind]);
  }
  assert.equal(kit.materials.shell.clearcoat, 0.26);
});
