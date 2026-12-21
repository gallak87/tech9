import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster } from 'three';
import createLevel from '../src/levels/shatterline/index.js';
import { inductionBanks } from '../src/levels/shatterline/driver.js';
import { advanceSession } from '../src/core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../src/core/simulation.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { isCombatDevice } from '../src/pickups/combat.js';

const level = createLevel();
const track = level.createTrack();
const devices = level.racing.createDevices(track);
const gates = devices.filter((d) => d.type !== 'vector');

test('Shatterline keeps twelve aligned Vectors and leaves the inverted descents and receivers clear', () => {
  assert.equal(gates.length, 18);
  for (const jump of track.jumps) {
    const strip = devices.find((d) => d.id === jump.id + '-vector');
    assert.equal(strip.lateral, 0);
    assert.equal(strip.distance, jump.takeoff - 105);
    assert.equal(strip.type, 'vector');
  }
  const corridors = track.jumps.map((j) => ({
    start: j.takeoff,
    end: Math.max(j.recovery, j.landingEnd),
  }));
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      attack = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.ok(isCombatDevice(attack.type));
    assert.equal(shield.lateral, -attack.lateral);
    for (const { start, end } of [...corridors, ...track.inversions])
      assert.ok(
        shield.distance - 20 > end || attack.distance + 20 < start,
        attack.id,
      );
    for (const { station } of inductionBanks(track))
      assert.ok(shield.distance > station || attack.distance < station - 14);
  }
  const last = track.jumps.at(-1);
  assert.equal(gates.at(-1).id, 'horizon-approach-repulsor');
  assert.equal(gates.at(-1).distance, last.takeoff - 650);
  assert.equal(gates.at(-1).width, 6);
  assert.equal(gates.at(-1).lateral, 10);
});

test('Shatterline road leaves both signals visible from chase and cockpit heights', (t) => {
  const road = level.createRoad({ track });
  t.after(() => road.dispose());
  road.group.updateWorldMatrix(true, true);
  const ray = new Raycaster();
  function point(distance, lateral, height) {
    const f = track.sample(distance);
    return f.position
      .addScaledVector(f.right, lateral)
      .addScaledVector(f.up, height);
  }
  for (const gate of gates) {
    const shield = gate.type === 'aegis';
    const arc = gate.type === 'arc';
    const inset = shield ? 0 : gate.width / 2 + (arc ? 0.82 : 0.28);
    // Sightline to the Aegis badge, then to the opposing attack lamp.
    const target = point(
      gate.distance,
      gate.lateral - Math.sign(gate.lateral) * inset,
      shield ? 4.73 : arc ? 2.11 : 1,
    );
    for (const height of [1.6, level.camera.chaseHeight])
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

test('Shatterline Kestrel can collect or decline each complete pair at cruise and boost', async (t) => {
  const world = await createSimulationWorld(level, { track });
  const actors = createSimulationActors(world, {
    settings: { steeringAssist: 0.3 },
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer();
  const { dynamics } = world;
  const race = { runoutControl: (_state, input) => input, step: () => [] };
  const pace = getVehiclePace('kestrel', track.pace);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      attack = gates[i + 1];
    for (const boost of [false, true])
      for (const choose of [false, true]) {
        const label = `${attack.id}/${boost ? 'boost' : 'cruise'}/${choose ? 'collect' : 'decline'}`;
        const lane = choose ? shield.lateral : 0;
        const slope = (-2 * lane) / (attack.distance - shield.distance);
        const state = {
          ...createVehicleState('kestrel'),
          distance: shield.distance - 20,
          lateral: lane,
          speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
        };
        const collected = [];
        dynamics.reset();
        runtime.reset({ state });
        for (
          let tick = 0;
          tick < 360 && state.distance < attack.distance + 15;
          tick++
        ) {
          // Follow the chosen diagonal using normal steering on the descent.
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
      }
  }
});
