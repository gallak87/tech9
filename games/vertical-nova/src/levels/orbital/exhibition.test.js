import assert from 'node:assert/strict';
import test from 'node:test';
import { flightLesson } from '../../core/flight-lesson.js';
import { raceRivalBuild } from '../../core/rival-setup.js';
import { advanceSession } from '../../core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import { createVehicleState } from '../../physics/index.js';
import { projectMagneticBody } from '../../physics/magnetic-body.js';
import { eventBuild, eventGrid, SAGA } from '../../progression/saga.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createRace } from '../../race/index.js';
import { createRaceGrid } from '../../race/roster.js';
import createLevel from './index.js';

async function exhibition(t, difficulty = 'easy') {
  const event = SAGA[0];
  const settings = { difficulty, steeringAssist: 0.3 };
  const world = await createSimulationWorld(createLevel({ shape: false }));
  const actors = createSimulationActors(world, {
    settings,
    pickupPreset: event.pickupPreset,
  });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { track, dynamics } = world;
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices, combat } = actors.prepareRacing();
  const racers = await actors.createField();
  const lesson = flightLesson(devices);
  const gridOrder = eventGrid(event);
  const build = eventBuild(event, {});
  const state = {
    ...createVehicleState(event.ship),
    enhancements: build.enhancements,
    equipment: build.equipment,
    ...createRaceGrid(gridOrder).player,
  };
  const race = createRace(track, { rulesId: runtime.rulesId });
  dynamics.reset();
  racers.reset({
    playerState: state,
    playerRace: race,
    singleLap: true,
    enabled: true,
    gridOrder,
    difficulty,
    fieldBuild: raceRivalBuild({
      build,
      rivals: { equipmentPool: [] },
      seed: 7,
      difficulty,
    }),
  });
  runtime.setEnabled(true);
  runtime.reset({ state, reason: 'fresh-lap', scenario: 'staging', seed: 7 });

  return {
    session: {
      state,
      runtime,
      race,
      racers,
      dynamics,
      presentation: false,
      dt: 1 / 120,
    },
    settings,
    track,
    combat,
    lesson,
  };
}

for (const [difficulty, earlyBoost] of [
  ['easy', false],
  ['easy', true],
  ['hard', false],
  ['hard', true],
])
  test(
    `the ${difficulty} exhibition lets Slipstream catch the prompted rival ` +
      (earlyBoost ? 'with an early boost' : 'on throttle alone'),
    async (t) => {
      const { session, settings, track, combat, lesson } = await exhibition(
        t,
        difficulty,
      );
      const { state, runtime, racers } = session;
      // Drive the opening at 60 Hz, reacting half a second into each banner.
      const cues = [],
        actions = [];
      let cue,
        draftTarget,
        closestGap = Infinity,
        frames = 0,
        accumulator = 0,
        expired = Infinity;
      function emit(event) {
        lesson.event(event);
        if (event.type === 'equipment-activate')
          actions.push(event.payload.kind);
        if (
          event.type === 'equipment-expire' &&
          event.payload.kind === 'slipstream'
        )
          expired = state.time;
      }
      for (let frame = 0; frame < 1200 && cue !== 'Boost'; frame++) {
        const input = {
          steer: getRacerControl(state, track, { lane: 2, difficulty, runtime })
            .steer,
          throttle: 1,
          brake: 0,
          airbrake: false,
          boost: earlyBoost && state.distance < 480,
          equipment1: cue === 'Repulsor incoming' && frames >= 30,
          equipment2: cue === 'Slipstream' && frames >= 30,
        };
        accumulator += lesson.rate / 60;
        while (accumulator >= 1 / 120) {
          advanceSession({ ...session, input, emit });
          accumulator -= 1 / 120;
        }
        const equipment = runtime.equipment(state);
        if (draftTarget && equipment.slots[1].active > 0)
          closestGap = Math.min(
            closestGap,
            draftTarget.distance - state.distance,
          );
        lesson.update(1 / 60, {
          state,
          input,
          equipment,
          grounded: runtime.pose(1).grounded,
          opponents: racers.opponents,
          emitters: combat.view().emitters,
        });
        const next = lesson.hint({ state, settings, gamepad: false })?.detail;
        if (next !== cue) {
          cue = next;
          frames = 0;
          if (cue) cues.push(cue);
          if (cue === 'Slipstream') {
            // Another racer can be in the draft lane instead of Pike.
            const id = combat.draftTarget('player', false);
            draftTarget = racers.opponents.find(
              (r) => r.specification.id === id,
            )?.state;
            assert.ok(draftTarget);
          }
        }
        frames++;
      }
      assert.deepEqual(cues, [
        'Boost strip',
        'Fly through green gate',
        'Repulsor incoming',
        'Slipstream',
        'Boost',
      ]);
      assert.deepEqual(actions, ['jump', 'slipstream']);
      assert.ok(
        closestGap < 8,
        `closest gap during the surge: ${closestGap} m`,
      );
      assert.ok(state.time - expired >= 0.74);
    },
  );

test('steering hard across the strip and back through the jump stays fenced only until touchdown', async (t) => {
  const { session, track, combat } = await exhibition(t);
  const { dynamics, state, runtime } = session;
  const fencedActors = () =>
    dynamics.snapshot().actors.filter((a) => a.movementLimit);
  const pickups = [];
  let landed = false,
    projected = null;
  function emit({ type, payload }) {
    if (type === 'pickup-activate') pickups.push(payload.deviceId);
    if (type === 'jump-transfer') landed = true;
  }
  for (let tick = 0; tick < 800 && !landed; tick++) {
    const input = {
      throttle: 1,
      brake: 0,
      boost: true,
      airbrake: false,
      steer: state.distance < 200 ? 1 : -1,
      equipment1:
        combat.view().emitters.pike?.kind === 'repulsor' &&
        state.distance > 345,
    };
    advanceSession({ ...session, input, emit });
    const pose = runtime.pose(1);
    if (pose.grounded) continue;
    assert.equal(pose.recovering, false);
    if (!projected) assert.equal(fencedActors().length, 1);
    projected = projectMagneticBody(
      track,
      pose.position,
      projected?.distance ?? state.distance,
      projected?.lateral ?? state.lateral,
      dynamics.sampleRoadSurface,
    );
    assert.ok(
      Math.abs(projected.lateral) < 7,
      'hop stayed over the departure lanes',
    );
  }
  assert.deepEqual(pickups, ['departure-vector', 'rise-aegis']);
  assert.ok(landed && projected);
  assert.equal(state.resetCount, 0);
  advanceSession({ ...session, input: { throttle: 1, steer: -1 }, emit });
  assert.equal(fencedActors().length, 0);
  assert.equal(state.steer, -1);
});

test('skipping Jump Drive releases the fence past the first Repulsor', async (t) => {
  const { session } = await exhibition(t);
  const { state, dynamics } = session;
  const input = {
    throttle: 1,
    steer: 1,
    brake: 0,
    boost: false,
    airbrake: false,
  };
  for (let tick = 0; tick < 800 && state.distance < 600; tick++)
    advanceSession({ ...session, input, emit: () => {} });
  assert.ok(state.distance >= 600);
  assert.ok(dynamics.snapshot().actors.every((actor) => !actor.movementLimit));
  assert.equal(state.steer, 1);
});
