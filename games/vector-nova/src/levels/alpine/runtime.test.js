import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import {
  createSimulationWorld,
  createSimulationActors,
} from '../../core/simulation.js';
import { getRacerControl } from '../../race/ai-driver.js';
import createLevel from './index.js';
import { createAlpineRuntime, extension } from './runtime.js';
import { rebind } from '../../input/bindings.js';
import { chargeHint } from './hints.js';

const dt = 1 / 120;
const throttle = {
  throttle: 1,
  brake: 0,
  steer: 0,
  boost: false,
  airbrake: false,
};
const deployed = { ...throttle, airbrake: true };

test('Alpine foils reverse in mid-stroke, survive replay and clear on retry', (t) => {
  const track = createLevel().createTrack();
  const runtime = createAlpineRuntime({ track });
  t.after(() => runtime.dispose());
  const state = {
    ...createVehicleState(),
    ...track.scenarios['lauber-launch'],
  };
  runtime.reset({ state });
  const hint = () => chargeHint(track, { state, motion: runtime.readFrame() });
  assert.equal(hint().phase, 'prepare');
  assert.equal(runtime.advance(state, throttle, dt)[0].type, 'jump-launch');
  assert.equal(hint().phase, 'press');
  assert.equal(runtime.advance(state, deployed, dt)[0].type, 'alpine-deploy');
  assert.equal(hint().phase, 'charge');
  runtime.advance(state, deployed, 0.085);
  const saved = runtime.snapshot();
  assert.ok(extension(saved.glide, state.time) > 0.4);
  assert.throws(() =>
    runtime.restore({ ...saved, glide: { ...saved.glide, span: 2 } }),
  );
  function tuck() {
    const racer = { ...state };
    runtime.reset({ state: racer });
    assert.equal(runtime.readFrame().glide, null);
    runtime.restore(structuredClone(saved));
    runtime.readFrame().glide.span = 1;
    const events = runtime.advance(racer, throttle, dt);
    assert.deepEqual(
      events.map((e) => e.type),
      ['alpine-tuck'],
    );
    const span = extension(runtime.readFrame().glide, racer.time);
    assert.ok(span > 0.4 && span < 0.6);
    runtime.advance(racer, throttle, 0.1);
    assert.equal(extension(runtime.readFrame().glide, racer.time), 0);
    return { racer, snapshot: runtime.snapshot() };
  }
  assert.deepEqual(tuck(), tuck());
});

test('Alpine Rush under native racing physics', async (t) => {
  const world = await createSimulationWorld(createLevel());
  const { track, dynamics } = world;
  t.after(() => world.dispose());

  await t.test(
    'charging rewards the green release once, independent of touchdown distance',
    () => {
      const runtime = createAlpineRuntime(world);
      function cross(
        jump,
        {
          glide = false,
          delay = 0,
          reaction = Infinity,
          early = false,
          lateral = 0,
          speed,
          shipId = 'kestrel',
          boost = false,
        } = {},
      ) {
        const state = {
          ...createVehicleState(shipId),
          speed: speed ?? getVehiclePace(shipId, track.pace).cruiseSpeed,
          energy: boost ? 100 : 15,
          lateral,
          distance: jump.takeoff - 0.5,
        };
        dynamics.reset();
        runtime.reset({ state });
        const events = [];
        let cueTick = Infinity;
        for (let i = 0; i < 1000; i++) {
          const airbrake =
            glide &&
            i * dt > delay &&
            (early ? i < 300 : i < cueTick + reaction);
          const batch = runtime.advance(
            state,
            { ...throttle, boost, airbrake },
            dt,
          );
          events.push(...batch);
          if (batch.some((e) => e.type === 'alpine-release')) {
            assert.equal(cueTick, Infinity);
            cueTick = i;
            const motion = runtime.readFrame();
            assert.equal(chargeHint(track, { state, motion }).phase, 'release');
            const keyboard = rebind({}, false, false, 'airbrake', 'KeyV');
            const pad = rebind({}, true, false, 'airbrake', 5);
            const settings = {
              ...keyboard.changes,
              ...pad.changes,
              glyphStyle: 'playstation',
            };
            assert.equal(
              chargeHint(track, { state, motion, settings }).action,
              'Release V now',
            );
            assert.equal(
              chargeHint(track, { state, motion, settings, gamepad: true })
                .action,
              'Release R1 now',
            );
            assert.equal(
              chargeHint(track, {
                state,
                motion,
                gamepad: true,
                settings: { padLayout: 'shoulders' },
              }).action,
              'Release LB now',
            );
          }
          const transfer = batch.find((e) => e.type === 'jump-transfer');
          if (!transfer) continue;
          assert.equal(runtime.readFrame().glide, null);
          assert.equal(runtime.status().mode, 'magnetic');
          const result = {
            airtime: i * dt,
            window: (i - cueTick) * dt,
            feedback: runtime.readFrame().supercharge,
            speed: state.speed,
            distance: state.distance,
            energy: state.energy,
            outcome: transfer.payload.outcome,
            events,
          };
          if (result.outcome === 'landed') {
            assert.ok(
              state.distance > jump.landingStart &&
                state.distance < jump.landingEnd,
            );
            assert.ok(!events.some((e) => e.type === 'impact'));
            for (let k = 0; k < 120; k++) {
              const input = getRacerControl(state, track, {
                runtime,
                difficulty: 'hard',
              });
              const next = runtime.advance(state, input, dt);
              if (k === 30) result.exitSpeed = state.speed;
              assert.ok(
                !next.some((e) =>
                  ['impact', 'road-departure', 'alpine-supercharge'].includes(
                    e.type,
                  ),
                ),
              );
            }
          }
          return result;
        }
        assert.fail('No transfer at ' + jump.id);
      }
      try {
        for (const jump of track.jumps) {
          const tucked = cross(jump, { lateral: 12 });
          const spread = cross(jump, { lateral: 12, glide: true });
          assert.equal(tucked.outcome, 'landed');
          assert.equal(spread.outcome, 'landed');
          const seconds = { cornice: 4, lauber: 6, viaduct: 5 }[jump.id];
          assert.ok(tucked.airtime >= seconds);
          assert.ok(spread.airtime < seconds + 1.15);
          assert.ok(spread.airtime > tucked.airtime + 0.5);
          assert.ok(spread.distance > tucked.distance + 70);
          assert.ok(spread.speed < tucked.speed - 5);
          assert.equal(spread.feedback.late, true);
          assert.equal(spread.feedback.gain, 0);
          const early = cross(jump, { glide: true, early: true });
          assert.equal(early.feedback.late, false);
          assert.equal(early.feedback.gain, 0);
          const timed = cross(jump, { glide: true, reaction: 36 });
          const partial = cross(jump, { glide: true, delay: 2, reaction: 36 });
          assert.ok(timed.feedback.gain > partial.feedback.gain);
          assert.ok(timed.exitSpeed > spread.exitSpeed + 65);
          assert.ok(timed.energy <= spread.energy + 1);
          const slow = cross(jump, {
            shipId: 'bastion',
            glide: true,
            delay: 0.5,
            reaction: 80,
          });
          const fast = cross(jump, {
            shipId: 'needle',
            boost: true,
            glide: true,
            reaction: 1,
            lateral: -8,
            speed: getVehiclePace('needle', track.pace).boostSpeed,
          });
          for (const run of [slow, timed, fast]) {
            assert.equal(run.outcome, 'landed');
            assert.ok(run.feedback.gain > 20);
            assert.ok(run.window > 0.86 && run.window < 1.12);
            assert.deepEqual(
              run.events
                .filter((e) => e.type.startsWith('alpine-'))
                .map((e) => e.type),
              [
                'alpine-deploy',
                'alpine-release',
                'alpine-tuck',
                'alpine-supercharge',
              ],
            );
          }
          assert.ok(fast.distance > slow.distance + 350);
          assert.ok(fast.distance < jump.landingEnd - 180);
          const miss = cross(jump, { speed: 48, glide: true });
          assert.equal(miss.outcome, 'recovered');
          assert.equal(miss.distance, jump.recovery);
          assert.ok(!miss.events.some((e) => e.type === 'alpine-supercharge'));
        }
        // The longest gap has a real rescue window after a slow exit.
        const lauber = track.jumps.find((jump) => jump.id === 'lauber');
        const short = cross(lauber, { speed: 118 });
        const rescued = cross(lauber, { speed: 118, glide: true, delay: 0.5 });
        assert.equal(short.outcome, 'recovered');
        assert.equal(rescued.outcome, 'landed');
        assert.ok(rescued.distance > lauber.landingStart + 25);
      } finally {
        runtime.dispose();
      }
    },
  );

  await t.test(
    'the full Hard field reaches all three decks and the arena in order',
    async (t) => {
      const actors = createSimulationActors(world);
      t.after(() => actors.dispose());
      const field = await actors.createField();
      dynamics.reset();
      field.reset({ difficulty: 'hard', presentation: false });
      const records = new Map();
      for (const { runtime, specification } of field.opponents) {
        const landed = [];
        records.set(specification.id, landed);
        const finish = runtime.finishAdvance;
        runtime.finishAdvance = (state) => {
          const events = finish(state);
          for (const { type, payload } of events)
            if (type === 'jump-transfer') {
              assert.equal(
                payload.outcome,
                'landed',
                specification.id + ' at ' + payload.id,
              );
              landed.push(payload.id);
            }
          return events;
        };
      }
      for (let tick = 0; tick < 165 * 120; tick++) {
        field.advance(dt, { presentation: false });
        if (field.opponents.every((o) => o.finish)) break;
      }
      for (const o of field.opponents) {
        const id = o.specification.id;
        assert.equal(o.finish?.valid, true, id + ' valid arena finish');
        assert.equal(o.state.resetCount, 0, id + ' no recovery');
        assert.deepEqual(
          records.get(id),
          track.jumps.map((j) => j.id),
        );
        assert.equal(o.race.checkpoint, track.checkpoints.length - 1);
      }
    },
  );
});
