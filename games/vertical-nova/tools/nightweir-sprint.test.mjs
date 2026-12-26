import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createNightweirTrack } from '../src/levels/nightweir/track/model.js';
import { createNightweirRuntime } from '../src/levels/nightweir/runtime.js';
import { inspectJump, COAST } from './shatterline-inspect.mjs';
import { vehicleHandling } from '../src/ships/catalog.js';
import { sprintRunoutControl } from '../src/race/course.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import createLevel from '../src/levels/nightweir/index.js';
import { createCollisionWorld } from '../src/physics/collision-world.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
const track = createNightweirTrack();
const level = createLevel();
let production;
function world() {
  return (production ??= level.createCollisionWorld({ track }));
}
after(() => production?.dispose());
// Horizontal gap, vertical change between deck edges, neutral flight seconds.
const transfers = {
  'upper-lock': [185, 62, 1.78],
  'spillway-leap': [730, 432, 5.19],
  'turbine-leap': [540, 267, 3.98],
  'canal-shear': [240, 89, 2.18],
  'harbor-leap': [800, 496, 5.58],
};

test('full sprint stays downhill from reservoir to harbor with a safe finish', () => {
  assert.equal(track.finishDistance, 21500);
  assert.equal(track.width, 50);
  assert.ok(track.pace.cruiseScale >= 1.4 && track.pace.boostScale >= 1.4);
  assert.equal(track.closed, false);
  assert.equal(track.length - track.finishDistance, 650);
  let down = 0,
    supported = 0;
  for (let s = 10; s < track.finishDistance; s += 5) {
    if (track.isGap(s)) continue;
    supported++;
    const grade = track.sample(s).tangent.y;
    assert.ok(grade < 1e-6, 'quay flattens without an uphill section');
    if (grade < -0.06) down++;
  }
  assert.ok(down / supported > 0.9);
  const start = track.sample(0);
  const finish = track.sample(track.finishDistance);
  const end = track.sample(track.length);
  assert.ok(Math.abs(start.position.y - finish.position.y - 4850) < 1);
  assert.ok(Math.abs(finish.position.y - end.position.y) < 0.01);
  assert.ok(finish.tangent.dot(end.tangent) > 0.999);
  assert.equal(track.inversions.length, 1);
  for (const inversion of track.inversions) {
    const mid = track.sample((inversion.start + inversion.end) / 2);
    assert.ok(mid.up.y < -0.45, 'each full corkscrew drives upside down');
  }
  assert.equal(track.curtains.length, 6);
  assert.ok(
    track.curtains.every(({ s }) => !track.isGap(s)),
    'gate stations stand on supported roads',
  );
  assert.ok(track.sample(track.length).position.y > 0);
  assert.ok(track.finishDistance - track.jumps.at(-1).landingEnd > 1700);
});
test('five real gaps have downhill receivers and sustained recovery', () => {
  assert.deepEqual(
    track.jumps.map(({ id }) => id),
    Object.keys(transfers),
  );
  for (const j of track.jumps) {
    const [gap, drop] = transfers[j.id];
    const from = track.sample(j.takeoff).position;
    const to = track.sample(j.landingStart).position;
    assert.ok(Math.abs(Math.hypot(to.x - from.x, to.z - from.z) - gap) < 1);
    assert.ok(Math.abs(from.y - to.y - drop) < 1);
    assert.equal(track.surfaceCoverage((j.takeoff + j.landingStart) / 2), 0);
    assert.equal(track.surfaceCoverage(j.recovery), 1);
    assert.ok(j.landingEnd - j.landingStart > (j.hero ? 1400 : 450));
    assert.ok(
      track.sample(j.landingEnd).position.y <
        track.sample(j.landingStart).position.y,
    );
  }
});
test('every hull crosses each gap without boost and retains the fast landing envelope', () => {
  for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
    const pace = getVehiclePace(shipId, track.pace);
    for (const jump of track.jumps) {
      // Neutral flight uses no reserve: even the slowest hull at its ordinary
      // cruise pace crosses without a pickup or a midair boost requirement.
      for (const speed of [pace.cruiseSpeed, jump.targetSpeed, 255]) {
        const result = inspectJump({
          track,
          jump,
          shipId,
          speed,
          runtime: createNightweirRuntime({ track, presentation: false }),
        });
        assert.equal(result.outcome, 'landed', JSON.stringify(result));
        assert.ok(
          Math.abs(result.airtime - transfers[jump.id][2]) < 0.07,
          JSON.stringify(result),
        );
        assert.ok(result.landingRemainder >= (jump.hero ? 900 : 190));
      }
      const boosted = inspectJump({
        track,
        jump,
        shipId,
        speed: pace.boostSpeed,
        input: { ...COAST, throttle: 1, boost: true },
        runtime: createNightweirRuntime({ track, presentation: false }),
      });
      assert.equal(boosted.outcome, 'landed', JSON.stringify(boosted));
      assert.ok(
        boosted.landingRemainder > (jump.hero ? 400 : 50),
        'boosted arrivals retain supported road to settle',
      );
    }
  }
});

test('hero flights remain real broad voids with legible separated receiving decks', () => {
  assert.equal(track.jumps.filter((j) => j.hero).length, 3);
  for (const jump of track.jumps.filter((entry) => entry.hero)) {
    const from = track.sample(jump.takeoff);
    for (const station of [jump.landingStart, jump.landingEnd]) {
      const to = track.sample(station);
      assert.ok(from.tangent.dot(to.tangent) > 0.995);
      assert.ok(Math.abs(to.bank) < 0.01);
    }
    const next = track.jumps.find((entry) => entry.takeoff > jump.takeoff);
    assert.ok(
      (next?.takeoff ?? track.finishDistance) - jump.landingEnd > 300,
      'a long landing is followed by grounded racing before the next commitment',
    );
  }
});

test('native hero flights clear city structures at slow and fast offsets', async (t) => {
  const collisionWorld = world();
  const dynamics = await level.createDynamics({
    track,
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  t.after(() => dynamics.dispose());
  for (const jump of track.jumps.filter((entry) => entry.hero)) {
    for (const speed of [160, 255]) {
      for (const side of [-1, 1]) {
        dynamics.reset();
        const result = inspectJump({
          track,
          jump,
          shipId: 'needle',
          speed,
          lateral: side * 8,
          heading: side * 0.008,
          runtime: createNightweirRuntime({
            track,
            dynamics,
            collisionWorld,
            presentation: false,
            playtest: { automaticRecovery: false },
          }),
        });
        assert.equal(result.outcome, 'landed', JSON.stringify(result));
      }
    }
  }
});

test('the receiving quay stops a fully boosted Needle before the end of the deck', async (t) => {
  const collisionWorld = world();
  const dynamics = await level.createDynamics({
    track,
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const motion = level.racing.createMotion({
    track,
    collisionWorld,
    dynamics,
    presentation: false,
  });
  t.after(() => {
    motion.dispose();
    dynamics.dispose();
  });
  for (const speed of [0, 3]) {
    const state = {
      ...createVehicleState('needle'),
      distance: track.finishDistance,
      enhancements: { speed },
    };
    state.speed = getVehiclePace(
      'needle',
      track.pace,
      vehicleHandling(state),
    ).boostSpeed;
    dynamics.reset();
    motion.reset({ state, seed: 7 });
    for (let i = 0; state.speed > 0.05 && i < 1200; i++) {
      motion.advance(state, sprintRunoutControl(track, state), 1 / 120);
      assert.ok(motion.pose(1).grounded);
      assert.ok(track.length - state.distance > 18);
    }
    assert.ok(state.speed <= 0.05);
  }
});

test('full descent sustains alternating corners and distinct steep chutes', () => {
  let supported = 0,
    turning = 0,
    steep = 0,
    reversals = 0,
    previous = 0;
  let lowPitch = Math.PI,
    highPitch = 0;
  for (let s = 10; s < track.finishDistance - 10; s += 5) {
    if (track.isGap(s)) continue;
    const a = track.sample(s - 5).tangent,
      b = track.sample(s + 5).tangent;
    const curvature = (a.x * b.z - a.z * b.x) / 10;
    const pitch = Math.asin(-track.sample(s).tangent.y);
    supported++;
    if (Math.abs(curvature) > 0.0009) {
      turning++;
      if (previous * curvature < 0) reversals++;
      previous = curvature;
    }
    if (pitch > 0.3) steep++;
    lowPitch = Math.min(lowPitch, pitch);
    highPitch = Math.max(highPitch, pitch);
    assert.ok(
      Math.abs(curvature) < 0.009,
      'no snap-back hairpin after a receiver',
    );
  }
  assert.ok(turning / supported > 0.46, 'turning between the long receivers');
  assert.ok(
    steep / supported > 0.22,
    'substantial supported descent exceeds 17 degrees',
  );
  assert.ok(
    reversals >= 14,
    'alternate steering direction throughout the descent',
  );
  assert.ok(
    lowPitch < 0.15 && highPitch > 0.38,
    'pitch varies beyond a constant helix',
  );
});

function checkClearance(scenery, label) {
  const nearRail = track.width / 2 - 3;
  const lanes = [0];
  for (let lane = 2; lane <= nearRail; lane += 4) lanes.push(-lane, lane);
  const hits = new Map();
  for (let s = 0; s < track.length; s += 4) {
    if (track.isGap(s)) continue;
    const f = track.sample(s);
    for (const lateral of lanes) {
      const pose = {
        position: f.position
          .clone()
          .addScaledVector(f.up, 0.8)
          .addScaledVector(f.right, lateral),
        quaternion: f.quaternion,
      };
      const hit = scenery.sweepHull(pose, {
        ...pose,
        position: pose.position.clone().addScaledVector(f.tangent, 0.1),
      });
      if (hit && !hits.has(hit.shape.id))
        hits.set(hit.shape.id, { station: s, lane: lateral });
    }
  }
  assert.deepEqual([...hits], [], label + ' intrusions into supported lanes');
}

test('all city, landmark and hydraulic structures clear the banked driving corridor', (t) => {
  const triangles = world().triangles.filter(
    (face) => face.kind === 'structure' || face.kind === 'terrain',
  );
  const ids = [...new Set(triangles.map(({ id }) => id))];
  for (const family of [
    'ravine',
    'occupied-terraces',
    'central-station',
    'pressure-works',
    'port',
    'power',
    'portal',
    'spill',
    'dam',
  ])
    assert.ok(
      ids.some((id) => id.startsWith('nightweir-' + family)),
      `Missing ${family} solids`,
    );
  assert.ok(ids.some((id) => /^nightweir-bridge-\d/.test(id)));
  const scenery = createCollisionWorld({
    id: 'nightweir-clearance-regression',
    version: 1,
    geometryId: track.geometryVersion,
    triangles,
  });
  t.after(() => scenery.dispose());
  checkClearance(scenery, 'Structure');
});

test('moving sluice leaves and counterweights clear all supported racing lanes', async () => {
  const T = await import('three');
  const { createNightweirWater } =
    await import('../src/levels/nightweir/environment/water.js');
  const { indexedTriangles } =
    await import('../src/physics/collision-world.js');
  const water = createNightweirWater(track);
  try {
    for (const phase of [0, 0.5, 1]) {
      water.group.userData.phaseOverride = phase;
      water.update();
      const triangles = [];
      for (const name of [
        'rising sluice leaves',
        'gate lifting stems',
        'descending counterweights',
      ]) {
        const mesh = water.group.getObjectByName('Nightweir / ' + name);
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new T.Matrix4();
          mesh.getMatrixAt(i, matrix);
          for (const triangle of indexedTriangles(
            mesh.geometry.attributes.position.array,
            mesh.geometry.index.array,
            { id: name, kind: 'structure' },
            matrix,
          ))
            triangles.push(triangle);
        }
      }
      const world = createCollisionWorld({
        id: 'nightweir-moving-gates',
        version: 1,
        geometryId: track.geometryVersion,
        triangles,
      });
      try {
        checkClearance(world, `Gate phase ${phase}`);
      } finally {
        world.dispose();
      }
    }
  } finally {
    water.dispose();
  }
});
