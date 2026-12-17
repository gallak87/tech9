import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import {
  createSimulationWorld,
  createSimulationActors,
} from '../../core/simulation.js';
import { getRacerControl } from '../../race/ai-driver.js';
import createLevel from './index.js';
import { createAlpineRuntime, extension, landingBand } from './runtime.js';
import { glideHint } from './hints.js';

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
  const hint = () => glideHint(track, { state, motion: runtime.readFrame() });
  assert.equal(hint().phase, 'prepare');
  assert.equal(runtime.advance(state, throttle, dt)[0].type, 'jump-launch');
  assert.equal(hint().phase, 'press');
  assert.equal(runtime.advance(state, deployed, dt)[0].type, 'alpine-deploy');
  assert.equal(hint().phase, 'release');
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
    'gliding trades momentum for range and a single landing payout',
    () => {
      const runtime = createAlpineRuntime(world);
      function cross(
        jump,
        {
          glide = false,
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
        for (let i = 0; i < 1000; i++) {
          const batch = runtime.advance(
            state,
            { ...throttle, boost, airbrake: glide && i > 0 },
            dt,
          );
          events.push(...batch);
          const transfer = batch.find((e) => e.type === 'jump-transfer');
          if (!transfer) continue;
          assert.equal(runtime.readFrame().glide, null);
          assert.equal(runtime.status().mode, 'magnetic');
          const result = {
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
              assert.ok(
                !next.some((e) =>
                  ['impact', 'road-departure', 'alpine-landing'].includes(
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
          const [start, end] = landingBand(jump);
          const tucked = cross(jump, { lateral: 12 });
          const spread = cross(jump, { lateral: 12, glide: true });
          assert.equal(tucked.outcome, 'landed');
          assert.equal(spread.outcome, 'landed');
          assert.ok(tucked.distance < start);
          assert.ok(spread.distance >= start && spread.distance <= end);
          assert.ok(spread.distance > tucked.distance + 38);
          assert.ok(spread.speed < tucked.speed - 5);
          assert.ok(spread.energy >= tucked.energy + 18);
          assert.deepEqual(
            spread.events
              .filter((e) => e.type.startsWith('alpine-'))
              .map((e) => e.type),
            ['alpine-deploy', 'alpine-landing'],
          );
          const fast = cross(jump, {
            shipId: 'needle',
            boost: true,
            glide: true,
            lateral: -8,
            speed: 230,
          });
          assert.equal(fast.outcome, 'landed');
          assert.ok(fast.distance > end);
          assert.ok(!fast.events.some((e) => e.type === 'alpine-landing'));
          const miss = cross(jump, { speed: 48, glide: true });
          assert.equal(miss.outcome, 'recovered');
          assert.equal(miss.distance, jump.recovery);
          assert.ok(!miss.events.some((e) => e.type === 'alpine-landing'));
        }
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
