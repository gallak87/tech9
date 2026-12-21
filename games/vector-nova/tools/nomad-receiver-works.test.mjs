import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import createLevel from '../src/levels/nomad/index.js';
import { sampleCarrierMotion } from '../src/levels/nomad/motion.js';
import {
  fitReceiverWorks,
  receiverTriangles,
  RECEIVER_VERSION,
} from '../src/levels/nomad/receiver-works.js';
import { createCollisionWorld } from '../src/physics/collision-world.js';

const level = createLevel();
const track = level.createTrack();
const jumps = track.jumps.filter((jump) => jump.bigAir);
const names = [
  'Twin bucket elevators',
  'Brine separators',
  'Counterweight sheave',
  'Dispatch bridge',
];
const worksWorld = () =>
  createCollisionWorld({
    id: 'nomad-receiver-works',
    version: 1,
    geometryId: RECEIVER_VERSION,
    triangles: receiverTriangles(track),
  });

test('each receiver tower renders the same moving faces as the native collision world', async () => {
  const roots = new Map(track.carriers.map((c) => [c.id, new T.Group()]));
  const geometries = new Set(),
    materials = new Set();
  const collisionWorld = worksWorld();
  let dynamics;
  try {
    fitReceiverWorks(track, roots, geometries, materials);
    assert.equal(jumps.length, names.length);
    assert.equal(geometries.size, names.length);
    dynamics = await level.createDynamics({ track, collisionWorld });
    const vertex = new T.Vector3(),
      contact = new T.Vector3();
    for (const time of [0, 9.5, 19, 28.5]) {
      dynamics.setNomadTime(time);
      dynamics.step(1 / 120);
      const { convoyTime, world } = dynamics.snapshot();
      assert.equal(world.motionGroups.length, names.length);
      let total = 0;
      for (const [index, jump] of jumps.entries()) {
        const carrier = track.carrierAt(jump.landingStart);
        const root = roots.get(carrier.id);
        const mesh = root.getObjectByName('Nomad / ' + names[index]);
        assert.equal(mesh.userData.motionGroup, carrier.id);
        assert.ok(
          geometries.has(mesh.geometry) && materials.has(mesh.material),
        );
        root.position
          .copy(carrier.origin)
          .add(sampleCarrierMotion(carrier, convoyTime).translation);
        root.quaternion.copy(carrier.quaternion);
        root.scale.copy(carrier.scale);
        root.updateMatrixWorld(true);
        const group = world.motionGroups.find(
          (entry) => entry.id === carrier.id,
        );
        const triangles = collisionWorld.triangles.filter(
          (triangle) => triangle.motionGroup === carrier.id,
        );
        const { attributes, index: indices } = mesh.geometry;
        assert.equal(triangles.length * 3, indices.count);
        assert.ok(triangles.length > 0);
        for (const [face, triangle] of triangles.entries()) {
          assert.equal(triangle.id, carrier.id + '/' + names[index]);
          assert.equal(triangle.kind, 'structure');
          for (let corner = 0; corner < 3; corner++) {
            vertex
              .fromBufferAttribute(
                attributes.position,
                indices.getX(face * 3 + corner),
              )
              .applyMatrix4(mesh.matrixWorld);
            contact.fromArray(triangle.points[corner]).add(group.translation);
            // Rounded Float32 local vertices are stretched by the carrier.
            assert.ok(vertex.distanceTo(contact) < 0.0001, mesh.name);
          }
        }
        total += triangles.length;
      }
      assert.equal(total, collisionWorld.triangleCount);
    }
  } finally {
    dynamics?.dispose();
    collisionWorld.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }
});

test('the outboard machinery blocks lateral approaches while leaving the receiving decks clear', () => {
  const world = worksWorld();
  try {
    for (const [index, jump] of jumps.entries()) {
      const threshold = track.nominalSample(jump.landingStart);
      // Fly along the outboard side into each tower's working assembly.
      const offset = [139, 153, 174, 166][index];
      const pose = (distance) => ({
        quaternion: threshold.quaternion,
        position: threshold.position
          .clone()
          .addScaledVector(threshold.right, offset)
          .addScaledVector(threshold.up, 120)
          .addScaledVector(threshold.tangent, distance),
      });
      const hit = world.sweepHull(pose(0), pose(500));
      assert.equal(hit?.shape.id, jump.receivingCarrierId + '/' + names[index]);
      assert.ok(hit.fraction > 0 && hit.fraction < 1);
      for (let s = jump.landingStart; s < jump.landingEnd; s += 10) {
        const from = track.nominalSample(s);
        const to = track.nominalSample(Math.min(s + 10, jump.landingEnd));
        assert.equal(
          world.sweepHull(from, to, {
            halfWidth: jump.halfWidth + 3,
            halfLength: 5,
            hover: 4,
          }),
          null,
          `${jump.id}: tower encroaches on the supported catch at ${s}`,
        );
      }
    }
  } finally {
    world.dispose();
  }
});
