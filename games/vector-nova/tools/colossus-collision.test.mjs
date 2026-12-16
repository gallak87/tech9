import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import createLevel from '../src/levels/colossus/index.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { VEHICLE_HULL } from '../src/physics/hull.js';
import { landingZoneEnd } from '../src/physics/landing-zone.js';
import { COAST, FLIGHT_STEP } from './shatterline-inspect.mjs';

const level = createLevel({ shape: true });
const track = level.createTrack();
const world = level.createCollisionWorld({ track });
const ships = ['kestrel', 'shrike', 'bastion', 'needle'];

test.after(() => world.dispose());

test('all three jump neighbourhoods use bounded authored machinery and quarry contacts', () => {
  for (const jump of track.jumps)
    assert.ok(
      world.targets.some(
        (t) => t.kind === 'structure' && t.jumps.includes(jump.id),
      ),
      jump.id,
    );
  assert.ok(
    world.targets.some((t) => t.name === 'District / receiving plinth'),
  );
  assert.ok(
    world.targets.some((t) => t.name.includes('open transfer receiver')),
  );
  assert.ok(world.targets.some((t) => t.name.includes('forging receiver')));
  assert.ok(world.targets.some((t) => t.name === 'Formed outer casing'));
  const machines = world.targets.filter((t) => t.kind === 'structure');
  const steel = machines.filter((t) => t.name.endsWith(' / steel'));
  const beacons = machines.filter(
    (t) => t.name === 'Transfer / landing beacon',
  );
  const bodies = machines.filter(
    (t) => !steel.includes(t) && !beacons.includes(t),
  );
  const terrain = world.targets.filter((t) => t.kind === 'terrain');
  const count = (targets) => targets.reduce((sum, t) => sum + t.triangles, 0);
  assert.ok(bodies.length < 600, 'keep static machinery selection bounded');
  assert.ok(count(bodies) < 60000);
  assert.ok(count(steel) > 0 && count(steel) < 11000);
  assert.equal(beacons.length, 18);
  assert.equal(count(beacons), 18 * 12);
  assert.ok(
    bodies.some((t) => t.name === 'Worldkit / channelCassette / shell'),
  );
  assert.ok(count(terrain) > 0 && count(terrain) < 12000);
  assert.equal(machines.length + terrain.length, world.targets.length);
  assert.ok(
    !world.targets.some((t) =>
      /moving|travelling counterweight|press shoe|physical sliding head|tread|stencil/.test(
        t.name,
      ),
    ),
  );
  const targetById = new Map(
    world.targets.map((target) => [target.id, target]),
  );
  for (const triangle of world.triangles) {
    const target = targetById.get(triangle.id);
    if (!target) continue;
    for (const point of triangle.points)
      for (let axis = 0; axis < 3; axis++)
        assert.ok(
          point[axis] >= target.min[axis] - 1e-4 &&
            point[axis] <= target.max[axis] + 1e-4,
          'structure contacts stay inside the visible authored bounds',
        );
  }
});

test('off-line flights rebound from both visible receiving plinths at every jump', async () => {
  const dynamics = await level.createDynamics({ track, collisionWorld: world });
  try {
    for (const jump of track.jumps) {
      const frame = track.sample(jump.landingStart + (jump.hero ? 320 : 180)),
        forward = frame.tangent.clone().setY(0).normalize(),
        right = new T.Vector3(forward.z, 0, -forward.x);
      for (const shipId of ships)
        for (const side of [-1, 1]) {
          dynamics.reset();
          const runtime = level.createRuntime({
            track,
            collisionWorld: world,
            dynamics,
            presentation: false,
            playtest: { automaticRecovery: false },
          });
          const state = {
            ...createVehicleState(shipId),
            distance: jump.takeoff - 0.1,
          };
          const outgoing = right.clone().multiplyScalar(side);
          try {
            runtime.launch(state, {
              jump: jump.id,
              position: frame.position
                .clone()
                .addScaledVector(outgoing, 60)
                .add(new T.Vector3(0, -50, 0))
                .toArray(),
              quaternion: frame.quaternion.toArray(),
              velocity: outgoing
                .clone()
                .multiplyScalar(65)
                .addScaledVector(forward, 18)
                .toArray(),
            });
            const events = [];
            let rebound = false,
              maximumSpeed = 0;
            for (let tick = 0; tick < 90; tick++) {
              events.push(...runtime.advance(state, COAST, 1 / 120));
              const saved = runtime.snapshot();
              if (saved.flight) {
                const velocity = new T.Vector3().fromArray(
                  saved.flight.velocity,
                );
                maximumSpeed = Math.max(maximumSpeed, velocity.length());
                if (
                  events.some((e) => e.type === 'impact') &&
                  velocity.dot(outgoing) < -1
                )
                  rebound = true;
              }
            }
            const impact = events.find((e) => e.type === 'impact');
            assert.ok(
              impact,
              `${jump.id}/${shipId}/${side} hits the visible side structure`,
            );
            assert.ok(
              rebound,
              `${jump.id}/${shipId}/${side} reverses its outward velocity`,
            );
            assert.ok(
              maximumSpeed < 90,
              `${jump.id}/${shipId}/${side} bounded rebound ${maximumSpeed}`,
            );
            assert.ok(
              impact.payload.severity > 0,
              'shared impact feedback accompanies structure contact',
            );
          } finally {
            runtime.dispose();
          }
        }
    }
  } finally {
    dynamics.dispose();
  }
});

const boost = { ...COAST, throttle: 1, boost: true };

function driveTransfer(dynamics, jump, shipId, speed, input) {
  const label = [jump.id, shipId, speed, input.boost ? 'boost' : 'coast'].join(
    '/',
  );
  const runtime = level.createRuntime({
    track,
    collisionWorld: world,
    dynamics,
    presentation: false,
  });
  const state = {
    ...createVehicleState(shipId),
    distance: jump.takeoff - 0.1,
    speed,
  };
  try {
    runtime.reset({ state });
    let touchdown;
    for (let tick = 0; tick < 8 / FLIGHT_STEP; tick++) {
      const controls = touchdown == null ? input : boost;
      for (const event of runtime.advance(state, controls, FLIGHT_STEP)) {
        assert.notEqual(event.type, 'impact', label);
        assert.notEqual(event.type, 'jump-miss', label);
        if (event.type !== 'jump-transfer') continue;
        assert.equal(event.payload.outcome, 'landed', label);
        touchdown = state.distance;
        // Launching at cruise or boost speed must clear the gap and land
        // on the original deck. Sustained thrust in flight can use runout.
        if (!input.boost)
          assert.ok(
            jump.landingEnd - touchdown > VEHICLE_HULL.halfLength,
            label,
          );
        assert.ok(landingZoneEnd(track, jump) - touchdown > 100, label);
      }
      if (touchdown == null) continue;
      assert.ok(runtime.pose(1).grounded, label);
      if (state.distance >= touchdown + 100) return;
    }
    assert.fail(label + ' failed to drive 100 m beyond touchdown');
  } finally {
    runtime.dispose();
  }
}

test('every hull retains cruise and boosted landings with physical jump-side scenery', async () => {
  const dynamics = await level.createDynamics({ track, collisionWorld: world });
  try {
    for (const shipId of ships) {
      const pace = getVehiclePace(shipId, track.pace);
      for (const jump of track.jumps)
        for (const [speed, input] of [
          [pace.cruiseSpeed, COAST],
          [pace.boostSpeed, COAST],
          [pace.boostSpeed, boost],
        ]) {
          dynamics.reset();
          driveTransfer(dynamics, jump, shipId, speed, input);
        }
    }
  } finally {
    dynamics.dispose();
  }
});
