import { createLifetime } from '../../src/core/lifecycle.js';
import {
  advanceSession,
  createMagneticRuntime,
} from '../../src/core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../src/core/simulation.js';
import {
  createVehicleState,
  STEERING_ASSIST,
} from '../../src/physics/index.js';
import { createDeviceRuntime } from '../../src/pickups/runtime.js';
import { createRace } from '../../src/race/index.js';
import {
  createRacers,
  getRacerControl,
  RACE_GRID,
  RACE_LAPS,
} from '../../src/race/racers.js';

export const HZ = 120;
const brake = {
  throttle: 0,
  brake: 1,
  steer: 0,
  airbrake: false,
  boost: false,
};

// Calibration uses the same independent motion/device adapters as the
// Asterion pace test. Rivals see traffic, but don't exchange physical impulses.
async function calibrationSetup(definition, solo, settings, lifetime) {
  const track = await definition.createTrack();
  if (track.dispose) lifetime.own(track);
  const {
    createDevices,
    createMotion = createMagneticRuntime,
    identity,
  } = definition.racing;
  const devices = createDevices(track);
  const wrap = (motion) =>
    createDeviceRuntime({ track, devices, identity, motion });
  if (solo) {
    const createPlayer = definition.createRuntime ?? createMagneticRuntime;
    const runtime = lifetime.own(wrap(await createPlayer({ track, settings })));
    return { track, devices, runtime };
  }
  const racers = lifetime.own(
    createRacers({
      track,
      devices,
      createRuntime: () =>
        wrap(createMotion({ track, settings, presentation: false })),
    }),
  );
  return { track, devices, racers };
}

async function validationSetup(definition, settings, lifetime) {
  const world = lifetime.own(await createSimulationWorld(definition));
  if (!world.collisionWorld)
    throw new Error('Validation requires the course collision world.');
  const actors = lifetime.own(createSimulationActors(world, { settings }));
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices } = actors.prepareRacing();
  const racers = await actors.createField();
  if (
    !world.dynamics ||
    !runtime.beginAdvance ||
    !runtime.finishAdvance ||
    !racers.beginAdvance
  )
    throw new Error('Validation requires shared dynamics for every ship.');
  return {
    track: world.track,
    dynamics: world.dynamics,
    runtime,
    devices,
    racers,
  };
}

function watch(actor, laps) {
  const { state, runtime, race, specification } = actor;
  const id = specification?.id ?? 'player';
  const row = {
    id,
    ship: state.shipId,
    seconds: null,
    valid: false,
    lapTimes: [],
    impacts: 0,
    racerContacts: 0,
    crashes: 0,
    landings: 0,
    misses: 0,
    recoveries: 0,
    incidents: [],
  };
  // Device runtimes publish each pilot's own physics events when updated.
  // The observer needs no scene, audio or presentation factory.
  const stop = runtime.observePresentation({
    reset() {},
    events(events) {
      for (const { type, payload } of events) {
        if (type === 'impact') {
          row.impacts++;
          if (
            payload.contactKind === 'racer' ||
            payload.source === 'racer-contact'
          )
            row.racerContacts++;
          if (payload.response === 'crash') row.crashes++;
          else if (row.impacts > 3) continue; // Sample routine contacts. Keep every crash.
        } else if (type === 'jump-miss') row.misses++;
        else if (
          type === 'road-recovery' ||
          (type === 'jump-transfer' && payload.outcome === 'recovered')
        )
          row.recoveries++;
        else {
          if (type === 'jump-transfer' && payload.outcome === 'landed')
            row.landings++;
          continue;
        }
        row.incidents.push({
          type,
          time: state.time,
          distance: state.distance,
          jump: payload.id,
          reason: payload.reason ?? payload.response ?? payload.source,
          collider: payload.collider,
        });
      }
    },
  });
  return {
    row,
    update() {
      if (row.seconds !== null) return;
      if (
        !Number.isFinite(
          state.distance +
            state.lateral +
            state.speed +
            state.energy +
            state.time,
        ) ||
        state.energy < 0 ||
        state.energy > 100
      )
        throw new Error(`${id} has invalid vehicle state at ${state.time}s`);
      if (race.history.length < laps) return;
      // Race classification accepts some invalid laps. Check the actual
      // checkpoint verdicts and freeze telemetry at this pilot's finish.
      stop();
      row.lapTimes = race.history.map((lap) => lap.duration);
      row.seconds = row.lapTimes.reduce((sum, value) => sum + value, 0);
      row.valid =
        (!specification || actor.finish?.valid === true) &&
        race.history.every(
          (lap) =>
            lap.valid && Number.isFinite(lap.duration) && lap.duration > 0,
        );
    },
    result() {
      if (row.seconds === null) {
        row.lapTimes = race.history.map((lap) => lap.duration);
        row.stoppedAt = {
          distance: state.distance,
          checkpoint: race.checkpoint,
        };
      }
      return row;
    },
  };
}

// Each run gets a fresh track, clocks, field and (for validation) collision world.
export async function runHeat(definition, { mode, difficulty, maxSeconds }) {
  const lifetime = createLifetime();
  try {
    const solo = mode === 'calibration' && !difficulty;
    const settings = {
      difficulty: difficulty ?? 'hard',
      steeringAssist: STEERING_ASSIST,
    };
    const { track, devices, racers, runtime, dynamics } =
      mode === 'validation'
        ? await validationSetup(definition, settings, lifetime)
        : await calibrationSetup(definition, solo, settings, lifetime);
    const laps = track.closed === false ? 1 : RACE_LAPS;
    const state = { ...createVehicleState('kestrel'), ...RACE_GRID.player };
    const race = runtime && createRace(track, { rulesId: runtime.rulesId });
    // Match the live grid's actor binding and world rebuild order.
    if (dynamics) {
      runtime.reset({ reason: 'initialize', state, seed: 7 });
      dynamics.reset();
    }
    racers?.reset({ enabled: true, difficulty });
    runtime?.reset(solo ? { state } : { reason: 'fresh-lap', state, seed: 7 });
    const opponents = racers?.opponents ?? [];
    const player = runtime && watch({ runtime, state, race }, laps);
    const pilots = opponents.map((r) => watch(r, laps));
    if (player) pilots.push(player);
    const controls = {
      difficulty: settings.difficulty,
      devices,
      runtime,
      nearby: opponents.map((r) => r.state),
    };
    const session = {
      state,
      runtime,
      race,
      racers,
      dynamics,
      dt: 1 / HZ,
      emit() {},
    };
    for (let tick = 0; tick < maxSeconds * HZ; tick++) {
      if (player) {
        const input =
          player.row.seconds === null
            ? getRacerControl(state, track, controls)
            : brake;
        if (solo) input.boost = true;
        advanceSession({ ...session, input });
        runtime.update({});
      } else racers.advance(1 / HZ);
      for (const pilot of pilots) pilot.update();
      if (pilots.every((pilot) => pilot.row.seconds !== null)) break;
    }
    return {
      difficulty,
      laps,
      metres:
        laps * (track.closed === false ? track.finishDistance : track.length),
      pilots: pilots.map((pilot) => pilot.result()),
    };
  } finally {
    lifetime.dispose();
  }
}
