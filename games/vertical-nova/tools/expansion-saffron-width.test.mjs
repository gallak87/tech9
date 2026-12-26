import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { supportRecords } from '../src/levels/saffron/track/supports.js';
import { indexedTriangles } from '../src/physics/collision-world.js';
import createLevel from '../src/levels/saffron/index.js';
import metadata from '../src/levels/saffron/metadata.js';
import orbitalMetadata from '../src/levels/orbital/metadata.js';
import { createCatalog } from '../src/levels/contract.js';
import { createVehicleState } from '../src/physics/index.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { createRace } from '../src/race/index.js';
import {
  advanceSession,
  compatibleRuntime,
  runtimeIdentity,
} from '../src/core/session-runtime.js';

const level = createLevel({});
const track = level.createTrack();

test('Saffron has one canonical identity with a 52 m production and shape route', async () => {
  const catalog = createCatalog(
    {
      './orbital/metadata.js': orbitalMetadata,
      './saffron/metadata.js': metadata,
    },
    {
      './orbital/index.js': () => import('../src/levels/orbital/index.js'),
      './saffron/index.js': async () => ({ default: createLevel }),
    },
  );
  assert.equal(catalog.list.length, 2);
  assert.equal(
    (await catalog.load('saffron')).metadata.name,
    'Saffron Leviathan',
  );
  assert.equal(track.width, 52);
  assert.ok(track.jumps.every((jump) => jump.halfWidth === 26));
  const shape = createLevel({ shape: true }).createTrack();
  for (let distance = 0; distance <= track.length; distance += 5) {
    assert.deepEqual(shape.sample(distance), track.sample(distance));
    assert.equal(
      shape.surfaceCoverage(distance),
      track.surfaceCoverage(distance),
    );
  }
});

function meshTriangles(mesh) {
  return indexedTriangles(
    mesh.geometry.attributes.position.array,
    mesh.geometry.index.array,
    {},
  ).map(({ points }) => points);
}

function verifySupports(group, world) {
  const shoes = group.getObjectByName('Broad fossil shelf shoes');
  const legs = group.getObjectByName('Forked gold ceramic support legs');
  const records = supportRecords(track, world.survey);
  assert.equal(shoes.count, records.length);
  const matrix = new T.Matrix4();
  const foot = new T.Vector3();
  const point = new T.Vector3();
  const seated = new Set();
  records.forEach(({ s, from, frame }, i) => {
    assert.ok(!track.isGap(s));
    shoes.getMatrixAt(i, matrix);
    foot.setFromMatrixPosition(matrix);
    const contact = world.supports.get(i)?.contact;
    if (contact) {
      // Feet are centred just above their contact so the lower skirt is
      // embedded in the floor and not suspended over a triangle boundary.
      point.fromArray(contact.point);
      assert.ok(foot.distanceTo(point) < 0.26);
      assert.ok(contact.normal[1] >= 0.5);
      seated.add(contact.source);
    } else {
      const ground = world.survey.heightAt(foot.x, foot.z);
      assert.ok(foot.y - ground <= 0.202);
      point.set(0, -0.5, 0).applyMatrix4(matrix);
      assert.ok(world.survey.heightAt(point.x, point.z) - point.y > 1);
      const rim = shoes.geometry.attributes.position;
      for (let j = 0; j < rim.count; j++) {
        if (rim.getY(j) > -0.49) continue;
        point.fromBufferAttribute(rim, j).applyMatrix4(matrix);
        assert.ok(
          point.y < world.survey.heightAt(point.x, point.z) - 0.1,
          `terrain support at ${s} has an exposed rim`,
        );
      }
    }
    legs.getMatrixAt(i, matrix);
    point.set(0, -0.5, 0).applyMatrix4(matrix);
    assert.ok(point.distanceTo(from) < 0.001);
    point.set(0, 0.5, 0).applyMatrix4(matrix);
    assert.ok(point.distanceTo(foot) < 1.1);
    const vertices = legs.geometry.attributes.position;
    for (let j = 0; j < vertices.count; j++) {
      point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
      assert.ok(
        point.sub(frame.position).dot(frame.up) < -0.5,
        `fork at ${s} crosses the glass`,
      );
    }
  });
  assert.equal(
    seated.size,
    track.jumps.length * 3,
    'each takeoff and both ends of each receiving deck sit on the spine',
  );
}

test('52 m production and shape decks match physical collision', () => {
  const world = level.createCollisionWorld({ track });
  try {
    for (const shape of [false, true]) {
      const road = createLevel({ shape }).createRoad({
        track: track,
        collisionWorld: world,
      });
      try {
        const decks = road.group.children.filter(
          ({ userData }) => userData.drivingSurface,
        );
        assert.equal(decks.length, 3, 'every supported run remains present');
        verifySupports(road.group, world);
        for (const deck of decks) {
          const positions = deck.geometry.attributes.position;
          const [start, end] = deck.userData.interval;
          const columns = deck.geometry.userData.sweep.columns[0];
          const rows = positions.count / columns;
          for (let row = 0; row < rows; row++) {
            const frame = track.sample(
              start + ((end - start) * row) / (rows - 1),
            );
            for (let column = 0; column < columns; column++) {
              const index = row * columns + column;
              const lateral = -26 + (52 * column) / (columns - 1);
              const actual = new T.Vector3().fromBufferAttribute(
                positions,
                index,
              );
              const expected = frame.position
                .clone()
                .addScaledVector(frame.right, lateral);
              assert.ok(actual.distanceTo(expected) < 0.0003);
            }
          }
        }
        assert.deepEqual(
          decks.flatMap(meshTriangles),
          world.triangles
            .filter(({ kind }) => kind === 'deck')
            .map(({ points }) => points),
          'the entire visible 52 m top is the physical deck',
        );
        assert.deepEqual(
          road.group.children
            .filter(({ name }) => name === 'Continuous grounded baffle toe')
            .flatMap(meshTriangles),
          world.triangles
            .filter(({ kind, id }) => kind === 'rail' && id.startsWith('road-'))
            .map(({ points }) => points),
          'visible continuous boundary matches its physical rail',
        );
        const receivers = road.group.children.filter(
          ({ name }) => name === 'Continuous amber receiving rail',
        );
        assert.equal(receivers.length, track.jumps.length * 2);
        assert.deepEqual(
          receivers.flatMap(meshTriangles),
          world.triangles
            .filter(({ id }) => id.startsWith('receiver-'))
            .map(({ points }) => points),
          'landing rails are physical on both sides of both decks',
        );
      } finally {
        road.dispose();
      }
    }
    const frame = track.sample(100);
    const pose = (lateral) => ({
      position: frame.position
        .clone()
        .addScaledVector(frame.right, lateral)
        .addScaledVector(frame.up, 1.1),
      quaternion: frame.quaternion.clone(),
    });
    for (const side of [-1, 1]) {
      assert.equal(
        world.sweepHull(pose(side * 19), pose(side * 23)),
        null,
        'the inner lanes are open',
      );
      assert.equal(
        world.sweepHull(pose(side * 23), pose(side * 27))?.shape.kind,
        'rail',
        'the outer rail remains physical',
      );
    }
  } finally {
    world.dispose();
  }
});

async function session(level, track, playtest = null) {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await level.createDynamics({ track, collisionWorld });
  const runtime = createDeviceRuntime({
    track,
    devices: level.racing.createDevices(track),
    motion: level.createRuntime({
      track,
      collisionWorld,
      dynamics,
      playtest,
      presentation: false,
      settings: { steeringAssist: 0.3 },
    }),
  });
  let state, race;
  return {
    runtime,
    dynamics,
    reset(scenario, overrides = {}) {
      dynamics.reset();
      state = {
        ...createVehicleState(),
        ...track.scenarios[scenario],
        ...overrides,
      };
      runtime.reset({ state, scenario, seed: 17 });
      race = createRace(track, { rulesId: runtime.rulesId, untimed: true });
      race.placeScenario(state.distance);
    },
    launch(setup) {
      runtime.launch(state, setup);
    },
    step(input = {}) {
      const events = [];
      advanceSession({
        state,
        runtime,
        dynamics,
        race,
        input,
        dt: 1 / 120,
        emit: (event) => events.push(event),
      });
      return { state: { ...state }, motion: runtime.snapshot(), events };
    },
    dispose() {
      runtime.dispose();
      dynamics.dispose();
      collisionWorld.dispose();
    },
  };
}

test('production runtime supports both outer lanes and all authored jumps', async () => {
  const owner = await session(level, track);
  try {
    assert.ok(compatibleRuntime(owner.runtime, runtimeIdentity(owner.runtime)));
    for (const side of [-1, 1]) {
      owner.reset('staging', { distance: 100, lateral: side * 23, speed: 40 });
      const grounded = owner.step();
      assert.ok(Math.abs(grounded.state.lateral) > 22.9);
      assert.equal(grounded.motion.mode, 'magnetic');
      assert.ok(!grounded.events.some(({ type }) => type === 'impact'));
    }
    for (let index = 0; index < track.jumps.length; index++) {
      const scenario = `jump${index + 1}-success`;
      owner.reset(scenario);
      let landed = false;
      for (let tick = 0; tick < 600; tick++) {
        const after = owner.step();
        const transfer = after.events.find(
          ({ type }) => type === 'jump-transfer',
        );
        if (!transfer) continue;
        assert.equal(transfer.payload.outcome, 'landed', scenario);
        assert.equal(after.motion.mode, 'magnetic');
        landed = true;
        break;
      }
      assert.ok(landed, `${scenario} lands within five seconds`);
    }
  } finally {
    owner.dispose();
  }
});

test('an oblique catch clears the baffle brackets and keeps forward speed', async () => {
  const owner = await session(level, track, { automaticRecovery: false });
  try {
    for (const [index, jump] of track.jumps.entries()) {
      const side = index === 0 ? 1 : -1;
      const frame = track.sample(index === 0 ? 4300 : 6000);
      owner.reset(`jump${index + 1}-success`, { shipId: 'shrike' });
      owner.launch({
        jump: jump.id,
        position: frame.position
          .clone()
          .addScaledVector(frame.right, side * 22)
          .addScaledVector(frame.up, 1.75)
          .toArray(),
        quaternion: frame.quaternion.toArray(),
        velocity: frame.tangent
          .clone()
          .multiplyScalar(135)
          .addScaledVector(frame.right, side * 20)
          .addScaledVector(frame.up, -2)
          .toArray(),
      });
      const events = [];
      for (let tick = 0; tick < 120; tick++) {
        const after = owner.step({ throttle: 1, steer: side * 0.18 });
        events.push(...after.events);
        if (after.events.some(({ type }) => type === 'jump-transfer')) break;
      }
      const impacts = events.filter(({ type }) => type === 'impact');
      assert.equal(impacts.length, 1);
      assert.equal(impacts[0].payload.response, 'deflection');
      assert.equal(
        impacts[0].payload.collider,
        `receiver-${jump.landingStart}-rail`,
      );
      const transfer = events.find(({ type }) => type === 'jump-transfer');
      assert.equal(transfer?.payload.outcome, 'landed');
      assert.ok(transfer.payload.edgeCaught);
      for (let tick = 0; tick < 120; tick++) {
        const after = owner.step({ throttle: 1, steer: side * 0.03 });
        assert.equal(after.motion.mode, 'magnetic');
        assert.ok(!after.events.some(({ type }) => type === 'impact'));
        assert.ok(after.state.speed > 120);
      }
    }
  } finally {
    owner.dispose();
  }
});

test('real receiving decks relatch inside the outer lane', async () => {
  const owner = await session(level, track, { automaticRecovery: false });
  try {
    for (const [index, jump] of track.jumps.entries()) {
      for (const side of [-1, 1]) {
        owner.reset(`jump${index + 1}-success`);
        const frame = track.sample(jump.landingStart + 170);
        owner.launch({
          jump: jump.id,
          position: frame.position
            .clone()
            .addScaledVector(frame.right, side * 23)
            .addScaledVector(frame.up, 2)
            .toArray(),
          quaternion: frame.quaternion.toArray(),
          velocity: frame.tangent
            .clone()
            .multiplyScalar(20)
            .addScaledVector(frame.up, -6)
            .toArray(),
        });
        let landed = false;
        for (let tick = 0; tick < 120; tick++) {
          const after = owner.step();
          const transfer = after.events.find(
            ({ type }) => type === 'jump-transfer',
          );
          if (!transfer) continue;
          assert.equal(transfer.payload.outcome, 'landed', jump.id);
          assert.equal(after.motion.mode, 'magnetic');
          assert.ok(
            side * after.state.lateral > 22,
            `${jump.id} supports the outer lane`,
          );
          landed = true;
          break;
        }
        assert.ok(landed, `${jump.id} relatches within one second`);
      }
    }
  } finally {
    owner.dispose();
  }
});
