import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { vehicleHandling } from '../../ships/catalog.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createGlasswakeTrack } from './track/model.js';
import { createGlasswakeRuntime } from './runtime.js';
import { createGlasswakeCollisionWorld } from './collision.js';
import { createDevices } from './devices.js';

const track = createGlasswakeTrack();
const drive = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const boosting = { ...drive, boost: true };
const dt = 1 / 120;
const surfEvents = (events) =>
  events.filter((e) => e.type === 'glasswake-surf').map((e) => e.payload);

test('boosting through a current preserves reserve without altering throttle, brake or recharge controls', (t) => {
  const runtime = createGlasswakeRuntime({ track });
  t.after(() => runtime.dispose());
  const current = track.currents[0];
  function run(input, lateral) {
    const state = {
      ...createVehicleState('shrike'),
      distance: current.start + 35,
      speed: 126,
      energy: 54,
      lateral,
      enhancements: { boost: 2 },
    };
    runtime.reset({ state });
    const events = runtime.advance(state, input, 0.1);
    return { state, hits: surfEvents(events) };
  }
  const free = run(boosting, 18);
  assert.deepEqual(free.hits, [{ id: current.id, side: 1, active: true }]);
  assert.ok(free.state.boosting);
  assert.ok(Math.abs(free.state.energy - 54) < 1e-8);
  const paid = run(boosting, 0);
  assert.ok(paid.state.energy < 53);
  assert.deepEqual(paid.hits, []);
  const regular = run(drive, 18);
  assert.ok(regular.state.energy > 54);
  assert.ok(free.state.speed > regular.state.speed);
  const braking = run({ ...boosting, brake: 1 }, 18);
  assert.equal(braking.state.boosting, false);
  assert.ok(braking.state.speed < 126);
});

test('native Glasswake magnetic road, reserve and transfers', async (t) => {
  const collisionWorld = createGlasswakeCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const runtime = createGlasswakeRuntime({ track, collisionWorld, dynamics });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });
  function restart(initial) {
    const state = { ...createVehicleState(), ...initial };
    dynamics.reset();
    runtime.reset({ state });
    return state;
  }
  await t.test(
    'staged surf enters once, restores quietly, exits once and cannot bill airborne boost to the current',
    () => {
      const c = track.currents[2];
      const state = restart({
        distance: c.end - 5,
        lateral: -18,
        speed: 150,
        energy: 65,
      });
      const step = () => {
        runtime.beginAdvance(state, boosting, dt);
        dynamics.step(dt);
        return surfEvents(runtime.finishAdvance(state));
      };
      assert.deepEqual(step(), [{ id: c.id, side: c.side, active: true }]);
      assert.equal(runtime.readFrame().surf, c.id);
      const save = structuredClone({
        motion: runtime.snapshot(),
        world: dynamics.snapshot(),
        state,
      });
      assert.throws(() => runtime.restore({ ...save.motion, surf: 'invalid' }));
      const leave = () => {
        const hits = [];
        for (let i = 0; i < 8; i++) hits.push(...step());
        return { hits, state: { ...state } };
      };
      const first = leave();
      assert.deepEqual(first.hits, [{ id: c.id, side: c.side, active: false }]);
      assert.equal(runtime.readFrame().surf, null);
      assert.ok(state.energy < 65);
      Object.assign(state, save.state);
      runtime.restore(save.motion);
      dynamics.restore(save.world);
      assert.deepEqual(leave(), first);
      const hop = restart({
        distance: c.start + 20,
        lateral: -18,
        speed: 140,
        energy: 55,
      });
      runtime.advance(hop, boosting, dt);
      assert.equal(hop.energy, 55);
      assert.equal(runtime.jump(hop), true);
      runtime.advance(hop, boosting, dt);
      assert.ok(hop.energy < 55);
      assert.equal(runtime.readFrame().surf, null);
    },
  );
  const devices = createDevices(track);
  for (const j of track.jumps)
    await t.test(
      j.label +
        ' catches cruise, offset boost and upgraded craft, and recovers an intentional miss',
      () => {
        const matrix = [
          ['bastion', 0, false, 0, 135],
          ['bastion', 0, false],
          ['shrike', 0, false],
          ['kestrel', -16, true],
          ['needle', 16, true],
          ['shrike', 15, true, 3],
          ['kestrel', -15, true, 3],
          ['needle', 0, true, 2],
          ['needle', -22, true, 3],
          ['needle', 22, true, 3],
          ['needle', 0, 'release', 3],
          ['kestrel', 0, false, 0, 75],
        ];
        for (const [shipId, lateral, boost, rank, customSpeed] of matrix) {
          const enhancements = rank
            ? { speed: rank, acceleration: 3, boost: 3 }
            : undefined;
          const handling = vehicleHandling({ shipId, enhancements });
          const pace = getVehiclePace(shipId, track.pace, handling);
          // 'release' begins at boost speed but coasts off boost from the lip.
          const speed =
            customSpeed ?? (boost ? pace.boostSpeed : pace.cruiseSpeed);
          const state = restart({
            shipId,
            distance: j.takeoff - 0.5,
            speed,
            lateral,
            ...(enhancements ? { enhancements } : {}),
          });
          const events = [];
          let transfer, launchTick, airtime;
          for (let tick = 0; tick < 1050 && !transfer; tick++) {
            const batch = runtime.advance(
              state,
              boost === true ? boosting : drive,
              dt,
            );
            if (batch.some((e) => e.type === 'jump-launch')) launchTick = tick;
            events.push(...batch);
            transfer = batch.find((e) => e.type === 'jump-transfer');
            if (transfer) airtime = (tick - launchTick) * dt;
          }
          const label = [j.id, shipId, speed, lateral].join(' ');
          assert.equal(transfer?.payload.id, j.id, label);
          assert.equal(runtime.status().mode, 'magnetic', label);
          if (speed < 100) {
            assert.equal(transfer.payload.outcome, 'recovered', label);
            assert.ok(events.some((e) => e.type === 'jump-miss'));
            assert.ok(Math.abs(state.distance - j.recovery) < 0.01);
            continue;
          }
          assert.equal(transfer.payload.outcome, 'landed', label);
          assert.ok(airtime >= 4, label + ' ' + airtime);
          assert.ok(
            state.distance >= j.landingStart &&
              state.distance < j.landingEnd + 150,
          );
          assert.ok(
            !events.some((e) => e.type === 'impact' || e.type === 'jump-miss'),
            label,
          );
          for (let i = 0; i < 120; i++) {
            const input = getRacerControl(state, track, {
              lane: 0,
              runtime,
              difficulty: 'hard',
              devices,
            });
            const batch = runtime.advance(state, input, dt);
            assert.ok(
              !batch.some(
                (e) => e.type === 'road-departure' || e.type === 'impact',
              ),
              label,
            );
            assert.equal(runtime.pose(1).grounded, true, label);
          }
        }
      },
    );
  await t.test(
    'stock Shrike completes a lap at increased pace without wall contacts or recovery',
    () => {
      const state = restart({ shipId: 'shrike' });
      const pace = getVehiclePace(state.shipId, track.pace);
      assert.equal(pace.cruiseSpeed, 109 * 1.8);
      assert.equal(pace.boostSpeed, 152 * 1.8);
      const outcomes = [];
      for (
        let tick = 0;
        tick < 11000 && state.distance < track.length;
        tick++
      ) {
        const input = getRacerControl(state, track, {
          lane: 0,
          runtime,
          difficulty: 'medium',
          devices,
        });
        for (const e of runtime.advance(state, input, dt)) {
          if (e.type === 'jump-transfer') outcomes.push(e.payload.outcome);
          if (
            ['impact', 'jump-miss', 'road-departure', 'road-recovery'].includes(
              e.type,
            )
          )
            assert.fail(e.type + ' at ' + state.distance);
        }
      }
      assert.ok(state.distance >= track.length);
      assert.deepEqual(outcomes, ['landed', 'landed']);
      assert.equal(state.resetCount, 0);
    },
  );
});
