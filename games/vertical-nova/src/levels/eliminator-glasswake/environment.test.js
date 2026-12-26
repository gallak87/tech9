import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import createLevel from './index.js';

test('Fracture seats the entire glass loop on the split nucleus and shelters the vault', (t) => {
  const level = createLevel();
  const track = level.createTrack();
  const road = level.createRoad({ track });
  t.after(() => road.dispose());
  const environment = level.createEnvironment({ track, road });
  t.after(() => environment.dispose());
  const body = environment.group.getObjectByName('Fracture / split nucleus');
  const {
    index,
    attributes: { position },
  } = body.geometry;
  const contacts = road.group.userData.supportContacts;
  const tri = new T.Triangle();
  const closest = new T.Vector3();
  const foot = new T.Vector3();
  // Each transverse bay has two feet on the exact surface shown to the player.
  assert.equal(contacts.length, 2 * Math.ceil(track.length / 108));
  for (const { point, faceIndex } of contacts) {
    tri.setFromAttributeAndIndices(
      position,
      ...index.array.subarray(faceIndex * 3, faceIndex * 3 + 3),
    );
    foot.fromArray(point);
    assert.ok(tri.closestPointToPoint(foot, closest).distanceTo(foot) < 0.001);
  }

  // Bucket centre samples and measure face clearance, including projecting
  // facets whose corners are all outside the road corridor.
  const cells = new Map();
  const cell = (x) => Math.floor(x / 80);
  for (let s = 0; s < track.length; s += 8) {
    const p = track.sample(s).position;
    const key = cell(p.x) * 1000 + cell(p.z);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(p);
  }
  const radius = track.width / 2 + 17;
  const box = new T.Box3();
  for (let i = 0; i < index.count; i += 3) {
    tri.setFromAttributeAndIndices(
      position,
      index.getX(i),
      index.getX(i + 1),
      index.getX(i + 2),
    );
    box
      .makeEmpty()
      .expandByPoint(tri.a)
      .expandByPoint(tri.b)
      .expandByPoint(tri.c)
      .expandByScalar(radius);
    for (let x = cell(box.min.x); x <= cell(box.max.x); x++)
      for (let z = cell(box.min.z); z <= cell(box.max.z); z++)
        for (const p of cells.get(x * 1000 + z) ?? []) {
          if (box.containsPoint(p))
            assert.ok(
              tri.closestPointToPoint(p, closest).distanceTo(p) > radius,
            );
        }
  }
  const overhead = (s) =>
    new T.Raycaster(
      track.sample(s).position,
      new T.Vector3(0, 1, 0),
    ).intersectObject(body, false).length;
  assert.equal(overhead(0), 0);
  assert.ok(overhead(3300) > 0);

  const snow = environment.group.getObjectByName(
    'Glasswake / gusting snow and ice powder',
  );
  const particles = (distance, quality = 'high') => {
    environment.update({
      state: { distance, speed: 130, time: 1 },
      settings: { quality },
      time: 1,
    });
    return snow.children.reduce((n, m) => n + m.geometry.instanceCount, 0);
  };
  const blizzard = particles(2200);
  assert.ok(blizzard > 0);
  assert.ok(particles(2200, 'low') < blizzard);
  assert.equal(particles(3300), 0);
  assert.equal(particles(2200 + track.length), blizzard);

  const resources = new Map();
  environment.group.traverse((mesh) => {
    for (const asset of [
      mesh.geometry,
      mesh.material,
      mesh.material?.uniforms?.stone?.value,
      mesh.isInstancedMesh && mesh,
    ])
      if (asset && !resources.has(asset)) {
        resources.set(asset, 0);
        asset.addEventListener('dispose', () =>
          resources.set(asset, resources.get(asset) + 1),
        );
      }
  });
  environment.dispose();
  environment.dispose();
  assert.equal(environment.group.children.length, 0);
  for (const [resource, count] of resources)
    assert.equal(count, 1, resource.name);
  assert.ok(road.group.children.length);
});

test('Fracture crosses the ring plane halfway to the ninth cut', (t) => {
  const level = createLevel();
  const { firstCut, interval } = level.event;
  assert.equal(firstCut, 22);
  assert.equal(interval, 10);
  const sky = level.createBackdrop({});
  t.after(() => sky.dispose());
  const { planet, pole } = sky.group.children[0].material.uniforms;
  sky.update({ time: (firstCut + 8 * interval) / 2 });
  assert.ok(Math.abs(planet.value.dot(pole.value)) < 1e-6);
});
