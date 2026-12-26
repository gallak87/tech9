import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { createGlasswakeCollisionWorld } from '../collision.js';
import { getCometTerrain } from '../environment/nucleus.js';
import { createGlasswakeTrack } from './model.js';
import { buildGlasswakeRoad } from './production.js';

const track = createGlasswakeTrack();

function roadAndTerrain(t) {
  const terrain = getCometTerrain(track);
  const road = buildGlasswakeRoad(track);
  road.anchorToTerrain(terrain);
  t.after(() => {
    road.dispose();
    terrain.geometry.dispose();
    terrain.material.dispose();
  });
  return { road, terrain };
}

test('both shoulders of the glass follow the racing line through both dives and leave the full jumps clear', (t) => {
  for (const shape of [false, true]) {
    const road = buildGlasswakeRoad(track, { shape });
    t.after(() => road.dispose());
    const glass = road.group.children.filter((o) => o.userData.drivingSurface);
    const probes = [-2, 0, 2, ...Object.values(track.landmarks)];
    for (let s = 13; s < track.length; s += 45) probes.push(s);
    for (const jump of track.jumps)
      for (const edge of [jump.takeoff, jump.landingStart])
        probes.push(edge - 0.25, edge + 0.25);
    for (const s of probes)
      for (const x of [-25, 0, 25]) {
        const f = track.sampleSurface(s, x);
        const ray = new T.Raycaster(
          f.position.clone().addScaledVector(f.up, 3),
          f.up.clone().negate(),
          0,
          6,
        );
        const [hit] = ray.intersectObjects(glass, false);
        if (track.isGap(s))
          assert.equal(hit, undefined, 'road over gap at ' + s);
        else
          assert.ok(
            hit?.point.distanceTo(f.position) < 0.03,
            'missing or displaced glass at ' + s + ', ' + x,
          );
      }
  }
});

test('grounded piers connect the lower chord to an actual nucleus face, even on the banked shoulders', (t) => {
  const { road, terrain } = roadAndTerrain(t);
  const contacts = road.group.userData.supportContacts;
  const piers = road.group.getObjectByName('Glasswake / rock-sockets');
  const chords = road.group.children.filter((o) =>
    o.name.startsWith('Glasswake / chord-'),
  );
  const {
    index,
    attributes: { position },
  } = terrain.geometry;
  const segments = new Set();
  const foot = new T.Matrix4();
  const tri = new T.Triangle();
  let instance = 0;
  for (const { distance, side, faceIndex, point, head, wall } of contacts) {
    segments.add(side);
    assert.ok(!track.isGap(distance));
    const f = track.sample(distance);
    if (!wall) assert.ok(f.up.y > 0);
    const top = new T.Vector3(...head);
    const ray = new T.Raycaster(top.addScaledVector(f.up, -2), f.up, 0, 2);
    assert.ok(
      ray.intersectObjects(chords, false).length,
      'disconnected pier at ' + distance,
    );
    const p = new T.Vector3(...point);
    tri.setFromAttributeAndIndices(
      position,
      ...index.array.subarray(3 * faceIndex, 3 * faceIndex + 3),
    );
    assert.ok(
      tri.closestPointToPoint(p, new T.Vector3()).distanceTo(p) < 0.001,
    );
    // Find the footing in the instance stream. Tests stay independent of
    // the number of crossbraces needed on each slope.
    let found = false;
    while (instance < piers.count) {
      piers.getMatrixAt(instance++, foot);
      if (new T.Vector3().setFromMatrixPosition(foot).distanceTo(p) < 0.001) {
        found = true;
        break;
      }
    }
    assert.ok(found, 'missing shoe at ' + distance);
  }
  assert.ok(contacts.length > 50);
  assert.ok(contacts.some((c) => c.wall && track.sample(c.distance).up.y < 0));
  assert.equal(segments.size, 2);
  const count = road.group.children.length;
  road.anchorToTerrain(terrain);
  assert.equal(road.group.children.length, count);
});

test('signed currents, approach and receiving lights share the real stations, with no second transmission pass', (t) => {
  const { road } = roadAndTerrain(t);
  const resources = new Set();
  for (const mesh of road.group.children) {
    resources.add(mesh.geometry);
    resources.add(mesh.material);
    if (mesh.isInstancedMesh) {
      resources.add(mesh);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    }
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  const glass = road.group.children.find(
    (mesh) => mesh.userData.drivingSurface,
  ).material;
  assert.ok(glass.transparent && glass.opacity > 0 && glass.opacity < 1);
  assert.ok(glass.forceSinglePass && !glass.transmission);
  const probe = new T.Texture();
  let borrowedDisposals = 0;
  probe.addEventListener('dispose', () => borrowedDisposals++);
  road.setReflection(probe);
  assert.equal(glass.envMap, probe);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  glass.onBeforeCompile(shader);
  const { minerals, channels, breaksAt } = shader.uniforms;
  resources.add(minerals.value);
  assert.deepEqual(
    channels.value.map((v) => v.toArray()),
    track.currents.map(({ start, end, min, max }) => [start, end, min, max]),
  );
  assert.deepEqual(
    breaksAt.value.map((v) => v.toArray()),
    track.jumps.map(({ takeoff, landingStart }) => [takeoff, landingStart]),
  );
  const released = [];
  for (const resource of resources)
    resource.addEventListener('dispose', () => released.push(resource));
  road.dispose();
  road.dispose();
  assert.equal(road.group.children.length, 0);
  assert.equal(released.length, resources.size);
  assert.equal(new Set(released).size, resources.size);
  assert.equal(borrowedDisposals, 0);
  probe.dispose();
});

test('physical transfers retain the same glass faces, exposed cliff and all eight navigational masts', (t) => {
  const { road } = roadAndTerrain(t);
  const world = createGlasswakeCollisionWorld({ track });
  t.after(() => world.dispose());
  const faces = world.triangles.filter((tri) => tri.kind === 'deck');
  let cursor = 0;
  for (const mesh of road.group.children) {
    if (!mesh.userData.drivingSurface) continue;
    const {
      index,
      attributes: { position, roadCoord },
    } = mesh.geometry;
    for (let i = 0; i < index.count; i += 3) {
      const face = faces[cursor++];
      for (let n = 0; n < 3; n++) {
        const v = index.getX(i + n);
        const p = face.points[n];
        const [s, x] = face.roadCoordinates[n];
        assert.ok(
          p[0] === position.getX(v) &&
            p[1] === position.getY(v) &&
            p[2] === position.getZ(v) &&
            s === roadCoord.getX(v) &&
            x === roadCoord.getY(v),
          'render and native support disagree',
        );
      }
    }
  }
  assert.equal(cursor, faces.length);
  assert.ok(
    world.targets.some(
      ({ id, kind }) => kind === 'structure' && id.startsWith('nucleus-'),
    ),
  );
  for (const jump of track.jumps)
    for (const reception of [true, false]) {
      const f = track.sample(reception ? jump.landingStart : jump.takeoff);
      const height = reception ? 21 : 10;
      for (const side of [-1, 1]) {
        const pos = framePoint(
          f,
          side * (track.width / 2 + 4 + height * 0.26),
          height,
        );
        const at = (z) => ({
          position: pos.clone().addScaledVector(f.tangent, z),
          quaternion: f.quaternion,
        });
        const hit = world.sweepHull(at(-20), at(20));
        assert.ok(hit?.shape.id.startsWith('transfer-gantries-'));
      }
    }
});
