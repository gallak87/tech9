import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { createWorldspireTrack } from '../src/levels/worldspire/track/model.js';
import { mineralLayout } from '../src/levels/worldspire/environment/mineral-layout.js';
import { carrierTransforms } from '../src/levels/worldspire/track/carriers.js';
import {
  createWorldspireRoad,
  roadIntervals,
} from '../src/levels/worldspire/track/road.js';
import { createWorldspireRuntime } from '../src/levels/worldspire/runtime.js';
import {
  createCollisionWorld,
  indexedTriangles,
} from '../src/physics/collision-world.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';

function runningSkin(track) {
  const triangles = [];
  const road = createWorldspireRoad({
    track,
    collectSolid({ name, geometry, ...info }) {
      if (info.kind !== 'deck') return;
      for (const triangle of indexedTriangles(
        geometry.attributes.position.array,
        geometry.index.array,
        { id: name, ...info },
        null,
        geometry.attributes.roadCoord,
      ))
        triangles.push(triangle);
    },
  });
  road.dispose();
  return triangles;
}

async function nativeRide(t, track) {
  // Use the actual rendered/solid skin; intentional rails and scenery contacts
  // do not belong to this measurement of the road's ride quality.
  const collisionWorld = createCollisionWorld({
    id: 'worldspire-running-skin-test',
    version: 1,
    geometryId: track.geometryVersion,
    triangles: runningSkin(track),
  });
  const native = await createRapierWorld({ collisionWorld });
  let actor;
  const dynamics = {
    ...native,
    createActor(...args) {
      actor = native.createActor(...args);
      return actor;
    },
  };
  const runtime = createWorldspireRuntime({
    track,
    collisionWorld,
    dynamics,
    settings: { steeringAssist: 0.3 },
  });
  t.after(() => {
    runtime.dispose();
    native.dispose();
    collisionWorld.dispose();
  });
  return { native, runtime, readBody: () => actor.read() };
}

// The face diagonal crosses the middle of each swept panel. On a twisted
// quad its midpoint sits above or below the four-corner average. Check the
// full width, including shoulders that a neutral hull cannot safely follow.
test('Worldspire deck diagonals stay within 15 mm of the panel centre', (t) => {
  const track = createWorldspireTrack();
  const delta = new Vector3(),
    vertex = new Vector3();
  let checked = 0;
  const road = createWorldspireRoad({
    track,
    collectSolid({ name, geometry, kind }) {
      if (kind !== 'deck') return;
      const { position, roadCoord } = geometry.attributes;
      const {
        rows,
        columns: [width],
      } = geometry.userData.sweep;
      for (let row = 0; row < rows - 1; row++) {
        const first = row * width;
        const s = (roadCoord.getX(first) + roadCoord.getX(first + width)) / 2;
        const { up } = track.sample(s);
        for (let i = first; i < first + width - 1; i++) {
          delta
            .fromBufferAttribute(position, i)
            .sub(vertex.fromBufferAttribute(position, i + 1))
            .sub(vertex.fromBufferAttribute(position, i + width))
            .add(vertex.fromBufferAttribute(position, i + width + 1));
          const ridge = Math.abs(delta.dot(up)) / 4;
          assert.ok(
            ridge < 0.015,
            `${name} at ${s}m, lane ${roadCoord.getY(i)}m: ${ridge * 1000}mm ridge`,
          );
          checked++;
        }
      }
    },
  });
  road.dispose();
  assert.ok(checked > 0);
  t.diagnostic(`Checked ${checked} road panels`);
});

test('Worldspire carriers reach the visible stone or salt flat', (t) => {
  const track = createWorldspireTrack();
  const { points, indices } = mineralLayout(track).surface;
  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(points, 3));
  body.setIndex(indices);
  const stone = new Mesh(body, new MeshBasicMaterial({ side: DoubleSide }));
  t.after(() => {
    body.dispose();
    stone.material.dispose();
  });
  const { arms } = carrierTransforms(track, roadIntervals(track));
  assert.ok(arms.length > 0);
  // Each load arm runs from the mountain to the common knuckle of the
  // next two spreaders. Test its actual length against the rendered mesh.
  for (let i = 0; i < arms.length; i += 3) {
    const anchor = new Vector3(0, -0.5, 0).applyMatrix4(arms[i]);
    if (anchor.y <= 0) continue;
    const shoe = new Vector3(0, 0.5, 0).applyMatrix4(arms[i]);
    const descent = anchor.sub(shoe);
    const ray = new Raycaster(
      shoe,
      descent.clone().normalize(),
      0,
      descent.length(),
    );
    assert.ok(
      ray.intersectObject(stone).length,
      `Load arm ${i} misses the mountain`,
    );
  }
  t.diagnostic(`Checked ${arms.length / 3} anchors`);
});

test('Worldspire banks, receivers and inverted shaft keep native and visible hull ripple below 1.5 centimetres', async (t) => {
  const track = createWorldspireTrack();
  const { native, runtime, readBody } = await nativeRide(t, track);
  const peaks = [];
  for (const [deck, run] of roadIntervals(track).entries()) {
    const peak = { deck, body: 0, visual: 0, windows: 0 };
    // Leave a hull's clearance at each lip. Flight has its own coverage.
    const first = Math.max(0, run.start) + 4;
    const end = run.end - 6;
    for (const shipId of ['kestrel', 'shrike'])
      for (const boost of [false, true])
        for (const lateral of [-12, 0, 4, 12]) {
          const pace = getVehiclePace(shipId, track.pace);
          const speed = boost ? pace.boostSpeed : pace.cruiseSpeed;
          let covered = first;
          // Overlap short windows so a neutral craft stays on its lane.
          for (let start = first; start < end - 6; start += 24) {
            const label = `Deck ${deck}, ${shipId}, lane ${lateral}, ${boost ? 'boost' : 'cruise'}, window ${start.toFixed(2)}m`;
            const state = {
              ...createVehicleState(shipId),
              distance: start,
              lateral,
              speed,
            };
            native.reset();
            runtime.reset({ reason: 'initialize', state, seed: 7 });
            const heights = [];
            for (let tick = 0; tick < 32 && state.distance < end; tick++) {
              const events = runtime.advance(
                state,
                { throttle: 1, steer: 0, boost },
                1 / 120,
              );
              const body = readBody();
              const visual = runtime.pose(1);
              const skin = native.sampleRoadSurface(
                state.distance,
                state.lateral,
                track.sample(state.distance),
              );
              assert.ok(skin, `${label}: missing actual running skin`);
              assert.ok(
                body.support && visual.grounded,
                `${label}: lost support`,
              );
              assert.equal(
                body.contacts.some(({ shape }) => shape.kind === 'deck'),
                false,
                `${label}: false deck contact`,
              );
              assert.equal(state.resetCount, 0, `${label}: recovered`);
              assert.ok(
                events.every(
                  ({ type }) =>
                    ![
                      'road-departure',
                      'road-recovery',
                      'jump-launch',
                      'jump-miss',
                    ].includes(type),
                ),
                `${label}: departed or recovered`,
              );
              heights.push({
                distance: state.distance,
                body: body.position.clone().sub(skin.position).dot(skin.up),
                visual: visual.position.clone().sub(skin.position).dot(skin.up),
              });
            }
            assert.ok(
              state.distance >= Math.min(start + 24, end),
              `${label}: overlapping forward coverage`,
            );
            covered = Math.max(covered, state.distance);
            peak.windows++;
            // The centered five-tap residual rejects repeated facet bobbing
            // without treating slow, legitimate whole-hull clearance as jitter.
            for (let i = 2; i < heights.length - 2; i++)
              for (const kind of ['body', 'visual']) {
                const average =
                  heights
                    .slice(i - 2, i + 3)
                    .reduce((sum, row) => sum + row[kind], 0) / 5;
                const residual = Math.abs(heights[i][kind] - average);
                assert.ok(
                  Number.isFinite(residual),
                  `${label}: nonfinite ${kind} height`,
                );
                if (residual > peak[kind]) {
                  peak[kind] = residual;
                  peak[`${kind}At`] =
                    `${label}, station ${heights[i].distance.toFixed(2)}m`;
                }
              }
          }
          assert.ok(covered >= end - 6, `Deck ${deck}: incomplete coverage`);
        }
    peaks.push(peak);
    t.diagnostic(JSON.stringify(peak));
  }
  for (const peak of peaks)
    for (const kind of ['body', 'visual'])
      assert.ok(
        peak[kind] < 0.015,
        `${peak[`${kind}At`]}: ${kind} five-tap ripple ${(peak[kind] * 1000).toFixed(2)}mm exceeds 15mm`,
      );
});
