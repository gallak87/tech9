import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster } from 'three';
import createLevel from '../src/levels/oriel/index.js';
import { advanceSession } from '../src/core/session-runtime.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { withMagneticBoundaries } from '../src/physics/magnetic-boundaries.js';
import { createRapierWorld } from '../src/physics/rapier-world.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import {
  createCombatSimulation,
  isCombatDevice,
} from '../src/pickups/combat.js';

const level = createLevel();
const track = level.createTrack();
const devices = level.racing.createDevices(track);
const gates = devices.filter((d) => d.type !== 'vector');

test('Oriel keeps both Vector launches and gives each opposing pair clear road', () => {
  assert.equal(gates.length, 8);
  for (const jump of track.jumps) {
    const vector = devices.find(
      (d) =>
        d.type === 'vector' &&
        d.distance - d.length / 2 > jump.takeoff - jump.launchAlignment &&
        d.distance + d.length / 2 < jump.takeoff,
    );
    assert.equal(vector?.lateral, 0, jump.id);
  }
  const obstacles = [...track.challenges, ...track.civicExclusions];
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      attack = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.ok(isCombatDevice(attack.type));
    assert.ok(shield.lateral * attack.lateral < 0);
    for (const { id, start, end } of obstacles)
      assert.ok(
        shield.distance - 20 > end || attack.distance + 20 < start,
        `${attack.id} must leave room for ${id}`,
      );
  }
});

test('Oriel crests leave the shield and attack signals exposed at both camera heights', (t) => {
  const road = level.createRoad({ track });
  t.after(() => road.dispose());
  road.group.updateWorldMatrix(true, true);
  const ray = new Raycaster();
  function point(distance, lateral, height) {
    const f = track.sample(distance);
    return f.position
      .clone()
      .addScaledVector(f.right, lateral)
      .addScaledVector(f.up, height);
  }
  for (const gate of gates) {
    // Sight the overhead Aegis badge from the centre, then the near lamp
    // of each attack from the opposing shield lane.
    const shield = gate.type === 'aegis';
    const arc = gate.type === 'arc';
    const inset = shield ? 0 : gate.width / 2 + (arc ? 0.82 : 0.28);
    const target = point(
      gate.distance,
      gate.lateral - Math.sign(gate.lateral) * inset,
      shield ? 4.73 : arc ? 2.11 : 1,
    );
    for (const height of [1.6, 7.2])
      for (const lead of [125, 250]) {
        const from = point(
          gate.distance - lead,
          shield ? 0 : -gate.lateral,
          height,
        );
        const line = target.clone().sub(from);
        ray.far = line.length() - 0.2;
        ray.set(from, line.normalize());
        const [hit] = ray.intersectObject(road.group, true);
        assert.ok(!hit, `${gate.id} hidden by ${hit?.object.name} at ${lead}m`);
      }
  }
});

test('Oriel stock Kestrel can cross for both gates or decline both at cruise and boost', async (t) => {
  const collisionWorld = level.createCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  t.after(() => {
    dynamics.dispose();
    collisionWorld.dispose();
  });
  const race = { runoutControl: (_state, input) => input, step: () => [] };
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  const context = {
    track,
    collisionWorld,
    dynamics,
    settings: { steeringAssist: 0.3 },
    presentation: false,
  };
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      attack = gates[i + 1];
    for (const boost of [false, true])
      for (const choose of [false, true]) {
        const label = `${attack.id}/${boost ? 'boost' : 'cruise'}/${choose ? 'collect' : 'decline'}`;
        dynamics.reset();
        const runtime = createDeviceRuntime({
          track,
          devices,
          combat: createCombatSimulation(context),
          motion: level.createRuntime(context),
        });
        const lane = choose ? shield.lateral : 0;
        const slope = choose
          ? (attack.lateral - lane) / (attack.distance - shield.distance)
          : 0;
        const state = {
          ...createVehicleState('kestrel'),
          distance: shield.distance - 20,
          lateral: lane,
          speed: boost ? boostSpeed : cruiseSpeed,
        };
        const collected = [];
        try {
          runtime.reset({ state });
          for (
            let tick = 0;
            tick < 360 && state.distance < attack.distance + 15;
            tick++
          ) {
            // Use only steering, throttle and boost after entering the pair.
            const line = lane + (state.distance - shield.distance) * slope;
            const yaw =
              track.sample(state.distance).curvature * state.speed +
              13 * (slope + (line - state.lateral) / 28 - state.heading);
            const steer = Math.max(-1, Math.min(1, -yaw / 1.5));
            advanceSession({
              state,
              runtime,
              race,
              dynamics,
              dt: 1 / 120,
              input: { throttle: 1, steer, boost },
              presentation: false,
              emit(event) {
                assert.ok(
                  !['impact', 'road-departure', 'road-recovery'].includes(
                    event.type,
                  ),
                  label,
                );
                if (event.type === 'pickup-activate') {
                  collected.push(event.payload.deviceId);
                  assert.equal(state.boosting, boost, label);
                }
              },
            });
            assert.equal(runtime.pose(1).grounded, true, label);
          }
          assert.ok(state.distance > attack.distance + 10, label);
          assert.deepEqual(
            collected,
            choose ? [shield.id, attack.id] : [],
            label,
          );
          assert.equal(runtime.readFrame().aegisRemaining > 0, choose, label);
        } finally {
          runtime.dispose();
        }
      }
  }
});
