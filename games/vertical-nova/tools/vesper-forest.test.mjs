import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { createCatalog, circuitURL } from '../src/levels/contract.js';
import { createVesperTrack } from '../src/levels/vesper-forest/track/model.js';
import { createVesperRoad } from '../src/levels/vesper-forest/track/road.js';
import { createVesperCollisionWorld } from '../src/levels/vesper-forest/collision.js';
import { createVesperRuntime } from '../src/levels/vesper-forest/runtime.js';
import { createDevices } from '../src/levels/vesper-forest/devices.js';
import { sampleVesperSurface } from '../src/levels/vesper-forest/surface.js';
import { createVehicleState } from '../src/physics/index.js';
import {
  compatibleRuntime,
  runtimeIdentity,
} from '../src/core/session-runtime.js';
import { trackChallenge } from '../src/frontend/track-challenge.js';
import { menuCatalog } from './menu-catalog.mjs';
import { editionPolicy } from './desktop/policy.mjs';

// These fingerprints describe the authored Forest route, road and contacts.
// Quantize double precision noise without allowing a physical route change.
const fingerprint = (value) =>
  createHash('sha256')
    .update(
      JSON.stringify(value, (_, item) =>
        typeof item === 'number'
          ? Math.round(item * 1e8) / 1e8
          : ArrayBuffer.isView(item)
            ? Array.from(item)
            : item,
      ),
    )
    .digest('hex');

test('Vesper Forest occupies its canonical circuit slot without constructing a world', async () => {
  const entries = await readdir(new URL('../src/levels/', import.meta.url), {
    withFileTypes: true,
  });
  const metadata = {},
    loaders = {};
  for (const entry of entries.filter((entry) => entry.isDirectory())) {
    const module = await import(`../src/levels/${entry.name}/metadata.js`);
    metadata[`./${entry.name}/metadata.js`] = module.default;
    loaders[`./${entry.name}/index.js`] = () => {
      assert.fail('Catalog discovery must not construct a world');
    };
  }
  const catalog = createCatalog(metadata, loaders);
  const forest = catalog.list.find((entry) => entry.id === 'vesper-forest');
  assert.equal(forest.name, 'Vesper Forest');
  assert.deepEqual(
    catalog.list.slice(0, 4).map((entry) => entry.id),
    ['orbital', 'nacre', 'vesper-forest', 'glasswake'],
  );
  assert.equal(
    catalog.list.filter((entry) => entry.id === forest.id).length,
    1,
  );
  assert.equal(trackChallenge(forest.id), 'Easy');
  assert.equal(
    circuitURL('https://example.test/', forest.id).searchParams.get('level'),
    forest.id,
  );
  assert.ok(editionPolicy('full').levels.includes(forest.id));
  assert.ok(!editionPolicy('demo').levels.includes(forest.id));
  const [course] = await menuCatalog({ levelIds: [forest.id], warn() {} });
  assert.equal(course.trackId, 'vesper-forest-1');
});

test('the authored Forest route, surfaces and device layout retain their physical contract', () => {
  const track = createVesperTrack();
  assert.equal(track.id, 'vesper-forest-1');
  assert.equal(track.name, 'Vesper Forest');
  assert.equal(track.width, 44);
  assert.equal(track.length, 8400);
  assert.equal(track.jumps.length, 1);
  assert.equal(track.revision, 'vesper-crown-lake-2');
  assert.equal(track.geometryVersion, track.revision);
  assert.deepEqual(
    track.inversions.map(({ id }) => id),
    ['hanging-forest', 'crown-screw'],
  );
  for (const { start, end } of track.inversions) {
    assert.ok(
      track.sapZones.every((zone) => zone.end < start || zone.start > end),
    );
    for (let s = start; s <= end; s += 5) assert.equal(track.isGap(s), false);
  }
  for (let s = 1920; s <= 2210; s += 5) assert.ok(track.sample(s).up.y < -0.98);
  assert.ok(track.sample(1800).position.y - track.sample(2130).position.y > 23);
  assert.ok(track.sample(2710).roll < 0.22 && track.sample(2710).up.y > 0.9);
  const screw = track.inversions[1];
  assert.equal(screw.start, track.jumps[0].landingEnd);
  for (let s = screw.start; s < screw.end; s++)
    assert.ok(track.sample(s + 1).roll < track.sample(s).roll);
  assert.ok(track.sample(5475).up.y < -0.99);
  assert.ok(Math.abs(track.sample(screw.end).roll + 2 * Math.PI) < 1e-6);
  for (const jump of track.jumps) {
    assert.ok(Math.abs(track.sample(jump.takeoff).tangent.y) < 0.002);
    assert.ok(Math.abs(track.sample(jump.landingStart).tangent.y) < 0.002);
    assert.ok(
      Math.abs(
        track.sample(jump.takeoff).position.y -
          track.sample(jump.landingStart).position.y -
          52,
      ) < 0.01,
    );
    assert.ok(jump.landingEnd - jump.landingStart >= 570);
  }
  const geometry = Object.fromEntries(
    Object.entries(track).filter(
      ([key, value]) =>
        !['id', 'name', 'review', 'revision', 'geometryVersion'].includes(
          key,
        ) && typeof value !== 'function',
    ),
  );
  assert.equal(
    fingerprint(geometry),
    '62fefcab902af68446c166546e6b23685f040ee0815b46ffde9aa264663045d5',
  );
  const frames = [];
  for (let distance = -2; distance <= track.length + 2; distance++) {
    const frame = track.sample(distance);
    frames.push({
      distance,
      position: frame.position.toArray(),
      tangent: frame.tangent.toArray(),
      right: frame.right.toArray(),
      up: frame.up.toArray(),
      quaternion: frame.quaternion.toArray(),
      curvature: frame.curvature,
      bank: frame.bank,
      roll: frame.roll,
      gap: track.isGap(distance),
      surfaces: [-12, 0, 12].map((lateral) =>
        sampleVesperSurface(track, { distance, lateral, speed: 85 }),
      ),
    });
  }
  assert.equal(
    fingerprint(frames),
    'af397a84f9f17be6c6eca1b1210eddf6e1576c53d637b898543ffc7b5a4c9d78',
  );
  assert.equal(
    fingerprint(createDevices(track)),
    'ad45386d2fa86d54965a5f2c79dd2ab6df84315ff4a74f14d0128128aa7a9fb5',
  );
});

test('Lane frames follow the real ribbon throughout both inversions', () => {
  const track = createVesperTrack();
  for (const station of [
    460,
    track.landmarks.hollow.entry,
    track.jumps[0].takeoff,
  ]) {
    assert.equal(track.sampleSurface(station, 8).bounds.max, track.width / 2);
  }
  for (const roll of track.inversions)
    for (const fraction of [0.2, 0.5, 0.8])
      for (const lateral of [-8, 0, 8]) {
        const distance = roll.start + (roll.end - roll.start) * fraction;
        const lane = track.sampleSurface(distance, lateral);
        const point = (s) => {
          const frame = track.sample(s);
          return frame.position.addScaledVector(frame.right, lateral);
        };
        assert.ok(lane.position.distanceTo(point(distance)) < 1e-8);
        // Independently compare the reported metric against a shorter physical
        // chord, so native motion and AI guidance use actual lane metres.
        const chord = point(distance + 0.05).sub(point(distance - 0.05));
        assert.ok(
          Math.abs(chord.dot(lane.tangent) / 0.1 - lane.longitudinalMetric) <
            0.002,
        );
        assert.ok(Math.abs(lane.tangent.dot(lane.right)) < 1e-10);
        assert.ok(Math.abs(lane.up.length() - 1) < 1e-10);
        assert.ok(Number.isFinite(lane.curvature));
        const nextLap = track.sampleSurface(distance + track.length, lateral);
        assert.ok(nextLap.position.distanceTo(lane.position) < 1e-8);
        assert.ok(nextLap.up.distanceTo(lane.up) < 1e-8);
      }
});

test('Crown lane guidance restores independently of surface memo history', () => {
  const track = createVesperTrack();
  const roll = track.sections.find((section) => section.id === 'spill');
  const runtime = createVesperRuntime({ track, presentation: false });
  const state = {
    ...createVehicleState(),
    distance: (roll.start + roll.end) / 2,
    lateral: 8,
    speed: 179.2,
  };
  const input = { throttle: 1, steer: 0.05, boost: false };
  runtime.reset({ state, seed: 7 });
  const trace = (motion, vehicle, ticks) =>
    Array.from({ length: ticks }, () => ({
      events: motion.advance(vehicle, input, 1 / 120),
      state: { ...vehicle },
      motion: motion.snapshot(),
    }));
  try {
    trace(runtime, state, 16);
    const savedState = { ...state };
    const savedMotion = structuredClone(runtime.snapshot());
    const expected = trace(runtime, state, 48);
    const otherTrack = createVesperTrack();
    for (let i = 0; i < 1200; i++)
      otherTrack.sampleSurface(roll.start + 2 + (i % 1100) / 3, -8);
    const restored = createVesperRuntime({
      track: otherTrack,
      presentation: false,
    });
    try {
      restored.reset({ state: savedState, seed: 7 });
      restored.restore(savedMotion);
      assert.deepEqual(trace(restored, savedState, 48), expected);
    } finally {
      restored.dispose();
    }
  } finally {
    runtime.dispose();
  }
});

test('Forest coast, hollow and crown-flight simulations retain their deterministic behavior', () => {
  const track = createVesperTrack();
  for (const [initial, expected] of [
    [
      { distance: 460, speed: 80 },
      'd6e05a88ef6dc9e828ebecdea139444400a3510b3af8787d79f7310f4accbcd4',
    ],
    [
      { distance: track.landmarks.hollow.entry, speed: 60 },
      'b4f177f0f241092fd0d3197143c40df1f41ea187120cfeb8bb43a6e31a0254e1',
    ],
    [
      { distance: track.jumps[0].takeoff - 0.1, speed: 179.2 },
      'f445012dd291cf98ad3209fa01429ac716c8c9f3531999838229636fcdc09389',
    ],
  ]) {
    const runtime = createVesperRuntime({ track, presentation: false });
    const state = { ...createVehicleState(), ...initial };
    try {
      runtime.reset({ state, seed: 7 });
      assert.equal(compatibleRuntime(runtime, runtimeIdentity(runtime)), true);
      const trace = [];
      for (let tick = 0; tick < 720; tick++) {
        const events = runtime.advance(
          state,
          {
            throttle: 0,
            brake: 0,
            steer: 0,
            boost: false,
            airbrake: false,
          },
          1 / 120,
        );
        trace.push({ state: { ...state }, motion: runtime.snapshot(), events });
      }
      assert.equal(
        fingerprint(trace),
        expected,
        `simulation at ${initial.distance}m`,
      );
      if (initial.speed === 179.2)
        assert.ok(
          trace.some((step) =>
            step.events.some(
              (event) =>
                event.type === 'jump-transfer' &&
                event.payload.outcome === 'landed',
            ),
          ),
        );
    } finally {
      runtime.dispose();
    }
  }
});

test('Forest road geometry, materials and guidance retain the authored mesh contract', () => {
  const road = createVesperRoad({ track: createVesperTrack() });
  try {
    const meshes = [];
    road.group.updateMatrixWorld(true);
    road.group.traverse((object) => {
      if (!object.isMesh) return;
      const state = object.material.toJSON();
      delete state.uuid;
      meshes.push({
        name: object.name,
        // Collision declarations add no render input. Keep the approved visual
        // fingerprint while the separate solid tests cover authoring metadata.
        userData: Object.fromEntries(
          Object.entries(object.userData).filter(
            ([key]) => key !== 'collisionSolid',
          ),
        ),
        index: object.geometry.index?.array,
        attributes: Object.fromEntries(
          Object.entries(object.geometry.attributes).map(([id, attribute]) => [
            id,
            {
              itemSize: attribute.itemSize,
              normalized: attribute.normalized,
              array: attribute.array,
            },
          ]),
        ),
        groups: object.geometry.groups,
        drawRange: object.geometry.drawRange,
        matrix: object.matrix.toArray(),
        material: {
          state,
          shader: object.material.onBeforeCompile.toString(),
          cacheKey: object.material.customProgramCacheKey(),
        },
      });
    });
    assert.equal(meshes.length, 18);
    assert.ok(meshes.some((mesh) => mesh.userData.drivingSurface));
    assert.ok(
      meshes.some(
        (mesh) => mesh.name === 'Advance jump lane and landing guidance',
      ),
    );
    assert.equal(
      fingerprint(meshes),
      '040191b3a711f65d571819f1f9842d6f12dcc835ccbe4f836c2a0bc7353ceca3',
    );
  } finally {
    road.dispose();
  }
});

test('Forest collision keeps every authored deck, rail and structural triangle', () => {
  const collision = createVesperCollisionWorld({ track: createVesperTrack() });
  try {
    // Exact running faces cover the whole supported route; scenery stays
    // limited to both launch/receiving neighbourhoods; raised decorative
    // reinforcement decals never create physical speed bumps.
    assert.equal(collision.targets.length, 53);
    assert.equal(collision.triangleCount, 84929);
    assert.equal(
      fingerprint({
        targets: collision.targets,
        triangles: collision.triangles,
      }),
      'c61004236523966688d3788ddf1a695c93b5c72a1c3a020ef59b0cc6e76dd021',
    );
  } finally {
    collision.dispose();
  }
});
