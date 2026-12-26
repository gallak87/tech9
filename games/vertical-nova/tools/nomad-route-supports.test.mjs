import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import kit from '../assets/levels/nomad/blender/route-supports-collision.json' with { type: 'json' };
import crown from '../assets/levels/nomad/blender/receiver-crown/receiver-crown-collision.json' with { type: 'json' };
import { createNomadTrack } from '../src/levels/nomad/track/model.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../src/physics/collision-world.js';

const track = createNomadTrack();
// The crown shares the Passing Deck transform. Sweep its entire widened
// apron, including the outboard lanes under the eight shoulder load legs.
for (const prototype of [...kit.prototypes, ...crown.prototypes])
  test(`${prototype.name}: exact load frames clear the full banked driving skin and 50m chase corridor`, () => {
    const carrierId =
      prototype.name === 'nomad_receiver_crown'
        ? 'nomad-passing-deck'
        : prototype.name;
    const carrier = track.carriers.find((entry) => entry.id === carrierId);
    const matrix = new T.Matrix4().compose(
      carrier.origin,
      carrier.quaternion,
      carrier.scale,
    );
    const triangles = prototype.parts.flatMap((part) =>
      indexedTriangles(
        prototype.positions,
        prototype.indices.slice(
          part.indexStart,
          part.indexStart + part.indexCount,
        ),
        { id: part.name, kind: 'structure' },
        matrix,
      ),
    );
    const world = createCollisionWorld({
      id: prototype.name,
      version: 1,
      geometryId: kit.geometryVersion,
      triangles,
    });
    try {
      // True saddles meet the slab underside. The reserved volume begins 5cm
      // above the running skin; no support exception can hide a real tip there.
      const bottom = 0.05,
        top = 50,
        offset = (top + bottom) / 2;
      for (
        let distance = carrier.start + 0.01;
        distance < carrier.end - 0.01;
        distance += 0.5
      ) {
        const next = Math.min(distance + 0.5, carrier.end - 0.01);
        const before = track.sample(distance),
          after = track.sample(next);
        before.position.addScaledVector(before.up, offset);
        after.position.addScaledVector(after.up, offset);
        const hit = world.sweepHull(before, after, {
          halfWidth:
            Math.max(track.halfWidthAt(distance), track.halfWidthAt(next)) + 3,
          halfLength: 0.1,
          hover: (top - bottom) / 2,
        });
        assert.ok(
          !hit,
          `${prototype.name}/${hit?.shape.id} enters full-width ship/camera clearance at ${distance}`,
        );
      }
    } finally {
      world.dispose();
    }
  });
