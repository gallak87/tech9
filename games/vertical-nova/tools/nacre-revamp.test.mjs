import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulationWorld } from '../src/core/simulation.js';
import createNacre from '../src/levels/nacre/index.js';
import { createVehicleState, getVehiclePace } from '../src/physics/index.js';
import { createDeviceRuntime } from '../src/pickups/runtime.js';
import { DEMO_ENHANCEMENTS } from '../src/progression/edition.js';
import { getRacerControl } from '../src/race/ai-driver.js';
import { SHIPS, vehicleHandling } from '../src/ships/catalog.js';

const dt = 1 / 120;
const copy = (data) => JSON.parse(JSON.stringify(data));

test('Nacre Tempest production road and devices', async (t) => {
  const level = createNacre({ shape: false });
  const world = await createSimulationWorld(level);
  const { track, dynamics } = world;
  const devices = level.racing.createDevices(track);
  const runtime = createDeviceRuntime({
    track,
    devices,
    motion: level.racing.createMotion(world),
  });
  t.after(() => {
    runtime.dispose();
    world.dispose();
  });

  function place(state) {
    dynamics.reset();
    runtime.reset({ reason: 'scenario', state, seed: 7 });
  }
  function step(state, input) {
    runtime.beginAdvance(state, input, dt);
    dynamics.step(dt);
    return runtime.finishAdvance(state);
  }

  await t.test(
    'the bank brings one rail through first on each crossing',
    () => {
      for (const [index, distance] of track.surfaceCrossings.entries()) {
        const frame = track.sample(distance);
        assert.ok(Math.abs(frame.position.y - track.waterY) < 1e-6);
        const left = track.sampleSurface(distance, track.width / 2);
        const right = track.sampleSurface(distance, -track.width / 2);
        const direction = index === 0 ? 1 : -1;
        assert.ok((left.position.y - track.waterY) * direction > 18);
        assert.ok((right.position.y - track.waterY) * direction < -18);
        assert.ok(frame.tangent.y * direction < -0.2);
      }
    },
  );

  await t.test(
    'both starter ships can chain each pair at cruise and boost',
    () => {
      const gates = devices.filter(({ type }) => type !== 'vector');
      for (const ship of ['shrike', 'kestrel'])
        for (const boost of [false, true])
          for (let i = 0; i < gates.length; i += 2) {
            const shield = gates[i];
            const weapon = gates[i + 1];
            const pace = getVehiclePace(ship, track.pace);
            const state = {
              ...createVehicleState(ship),
              distance: shield.distance - 4,
              lateral: shield.lateral,
              // Approach the shield already looking across to the weapon.
              heading: 0.18 * Math.sign(weapon.lateral),
              speed: boost ? pace.boostSpeed : pace.cruiseSpeed,
            };
            place(state);
            const got = [];
            const end = weapon.distance + weapon.length / 2;
            for (let tick = 0; tick < 300 && state.distance < end; tick++) {
              const { steer } = getRacerControl(state, track, {
                difficulty: 'hard',
                lane: weapon.lateral * 1.4,
              });
              for (const event of step(state, { throttle: 1, steer, boost })) {
                assert.notEqual(event.type, 'impact');
                if (event.type === 'pickup-activate')
                  got.push(event.payload.deviceId);
              }
            }
            assert.deepEqual(
              got,
              [shield.id, weapon.id],
              `${ship} boost=${boost}`,
            );
            assert.ok(state.distance >= end);
            assert.equal(state.resetCount, 0);
          }
    },
  );

  await t.test(
    'first contact catches the full stock field and sponsored Kestrel',
    () => {
      const fleet = [
        ...SHIPS.map(({ id }) => createVehicleState(id)),
        { ...createVehicleState('kestrel'), enhancements: DEMO_ENHANCEMENTS },
        {
          ...createVehicleState('needle'),
          enhancements: { speed: 3, acceleration: 3 },
        },
      ];
      for (const ship of fleet) {
        const pace = getVehiclePace(
          ship.shipId,
          track.pace,
          vehicleHandling(ship),
        );
        for (const [i, jump] of track.jumps.entries())
          for (const [speed, boost, side] of [
            [pace.cruiseSpeed * 0.7, false, -1],
            [pace.cruiseSpeed, false, 0],
            [pace.boostSpeed, true, 1],
          ]) {
            const state = {
              ...ship,
              speed,
              distance: jump.takeoff - 0.8,
              lateral: side * 6,
              heading: side * 0.01,
            };
            const label = `${jump.id} ${ship.shipId} at ${speed} m/s`;
            place(state);
            let launch;
            let touchdown;
            for (let tick = 0; tick < 600 && !touchdown; tick++) {
              for (const { type, payload } of step(state, {
                throttle: 1,
                boost,
              })) {
                assert.ok(!['impact', 'jump-miss'].includes(type), label);
                if (type === 'jump-launch') launch = tick;
                if (type === 'jump-transfer') {
                  assert.equal(payload.outcome, 'landed', label);
                  touchdown = tick;
                }
              }
            }
            assert.equal(launch, 0, label);
            assert.ok(touchdown > launch, label);
            if (!boost && !side)
              assert.ok(
                Math.abs(touchdown * dt - [1.8, 2.31][i]) < 0.06,
                label,
              );
            assert.ok(state.distance > jump.landingStart + 20, label);
            assert.ok(state.distance < jump.landingEnd - 50, label);
            assert.ok(runtime.pose(1).grounded, label);
          }
      }
    },
  );

  await t.test(
    'rail deflections land while genuine misses delay recovery',
    () => {
      for (const [index, jump] of track.jumps.entries())
        for (const launch of ['edge-left', 'edge-right', 'short', 'lateral']) {
          const key = `jump${index + 1}-${launch}`;
          const state = {
            ...createVehicleState('kestrel'),
            ...runtime.scenarios[key].state,
          };
          place(state);
          const events = [];
          for (let tick = 0; tick < 600; tick++) {
            const next = step(state, { throttle: 1 });
            events.push(...next.map((event) => ({ ...event, tick })));
            if (next.some(({ type }) => type === 'jump-transfer')) break;
          }
          const impacts = events.filter(({ type }) => type === 'impact');
          const miss = events.find(({ type }) => type === 'jump-miss');
          const transfer = events.find(({ type }) => type === 'jump-transfer');
          assert.equal(transfer?.payload.id, jump.id, key);
          assert.equal(state.resetCount, 0, key);
          if (launch.startsWith('edge')) {
            assert.equal(miss, undefined, key);
            assert.equal(impacts.length, 1, key);
            assert.equal(impacts[0].payload.contactKind, 'rail', key);
            assert.equal(transfer.payload.edgeCaught, true, key);
            assert.equal(transfer.payload.outcome, 'landed', key);
          } else {
            assert.equal(miss?.payload.reason, launch, key);
            assert.equal(transfer.payload.outcome, 'recovered', key);
            assert.equal((transfer.tick - miss.tick) * dt, 1.5, key);
            assert.equal(state.distance, jump.recovery, key);
            assert.equal(state.speed, 0, key);
          }
        }
    },
  );

  await t.test(
    'midair rollback repeats each landing and its settled pose',
    () => {
      for (const jump of track.jumps) {
        const state = {
          ...createVehicleState('shrike'),
          distance: jump.takeoff - 0.8,
          speed: 174.4,
          lateral: -5,
        };
        place(state);
        const controls = { throttle: 1 };
        for (let tick = 0; tick < 90; tick++) step(state, controls);
        const saved = copy({
          state,
          motion: runtime.snapshot(),
          engine: dynamics.snapshot(),
        });
        assert.equal(saved.motion.mode, 'flight');
        const finish = () => {
          const events = [];
          for (let tick = 0; tick < 225; tick++)
            events.push(...step(state, controls));
          const outcomes = events
            .filter(({ type }) => type === 'jump-transfer')
            .map(({ payload }) => payload.outcome);
          assert.deepEqual(outcomes, ['landed']);
          return copy({
            state,
            events,
            motion: runtime.snapshot(),
            engine: dynamics.snapshot(),
          });
        };
        const expected = finish();
        Object.assign(state, saved.state);
        runtime.restore(saved.motion);
        dynamics.restore(saved.engine);
        assert.deepEqual(finish(), expected);
      }
    },
  );
});
