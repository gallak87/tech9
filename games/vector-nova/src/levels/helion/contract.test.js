import test from 'node:test';
import assert from 'node:assert/strict';
import { raceRivalBuild } from '../../core/rival-setup.js';
import { advanceSession } from '../../core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import {
  createProfileStore,
  sessionBuild,
  sessionRivalSetup,
  shipUnlocked,
} from '../../progression/profile.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  eventAvailable,
  eventBuild,
  eventGrid,
  eventPassed,
} from '../../progression/saga.js';
import { createRaceGrid } from '../../race/roster.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { createRace } from '../../race/index.js';
import createLevel from './index.js';
import { sampleHelionThermal } from './thermal.js';

const dt = 1 / 120;
const settings = { difficulty: 'medium', steeringAssist: 0.3 };

async function setup(t) {
  const world = await createSimulationWorld(createLevel());
  const actors = createSimulationActors(world, { settings });
  t.after(() => {
    actors.dispose();
    world.dispose();
  });
  const { runtime } = await actors.createPlayer({ equipment: true });
  const { devices } = actors.prepareRacing();
  const { track, dynamics } = world;
  return { actors, runtime, devices, track, dynamics };
}

// Start with the ranks and rival equipment pool from a qualifying career.
// A factory kit is a temporary substitution even if the hull isn't owned yet.
function qualify() {
  const store = createProfileStore(() => ({
    getItem: () => null,
    setItem() {},
  }));
  function finish(event) {
    const position = event.top ?? 10;
    store.completeEvent(event.id, position);
    if (!event.tutorial)
      store.recordRace({ id: event.id, position, campaignHeat: true });
  }
  OPENING.forEach(finish);
  for (const invitation of INVITATIONS.slice(0, 2)) {
    store.acceptInvitation(invitation.id);
    invitation.events.forEach(finish);
  }
  return store;
}

test('the factory Kestrel can progress from P8 to a top-five finish in one lap of traffic', async (t) => {
  const event = CONTRACTS.find((e) => e.track === 'helion');
  const gridOrder = eventGrid(event);
  const store = qualify();
  const profile = store.snapshot().state;
  assert.equal(gridOrder[7], 'player');
  assert.ok(eventAvailable(event, profile));
  assert.ok(!shipUnlocked(profile, event.ship));
  const build = eventBuild(event, sessionBuild(profile, event.ship));
  assert.deepEqual(build.equipment, ['jump', 'deflector']);
  const { actors, runtime, devices, track, dynamics } = await setup(t);
  const racers = await actors.createField();
  const state = {
    ...createVehicleState(event.ship),
    ...build,
    ...createRaceGrid(gridOrder).player,
  };
  const race = createRace(track, { rulesId: runtime.rulesId });
  const seed = 7;
  runtime.reset({ state, reason: 'initialize', seed });
  dynamics.reset();
  racers.reset({
    enabled: true,
    difficulty: settings.difficulty,
    gridOrder,
    playerState: state,
    playerRace: race,
    singleLap: true,
    fieldBuild: raceRivalBuild({
      build,
      rivals: sessionRivalSetup(profile, event.ship),
      difficulty: settings.difficulty,
      seed,
    }),
  });
  runtime.setEnabled(true);
  runtime.reset({ state, reason: 'fresh-lap', seed });
  const pilot = {
    difficulty: 'hard',
    devices,
    runtime,
    nearby: racers.opponents.map((o) => o.state),
  };
  const events = [];
  const session = {
    state,
    race,
    racers,
    runtime,
    dynamics,
    dt,
    presentation: false,
    emit: (e) => events.push(e),
  };
  const furnace = track.thermalZones.find((z) => z.id === 'furnace-coronal');
  const prominence = track.jumps[1];
  for (let i = 0; i < 120 * 115 && !race.history.length; i++) {
    const input = getRacerControl(state, track, pilot);
    // Bank reserve as the wall unwinds. Boost off the end of the Vector
    // strip to carry speed over Prominence and into the receiving straight.
    if (
      state.distance > track.wallRide.end &&
      state.distance < prominence.landingStart
    )
      input.boost = state.distance > prominence.takeoff - 120;
    input.equipment1 =
      state.distance > furnace.start - 25 && state.distance < furnace.start;
    input.equipment2 = state.distance > 220 && state.distance < 260;
    advanceSession({ ...session, input });
  }
  const result = racers.snapshot({ playerState: state, playerRace: race });
  const player = result.standings.find((row) => row.id === 'player');
  const landed = events
    .filter((e) => e.type === 'jump-transfer' && e.payload.outcome === 'landed')
    .map((e) => e.payload.id);
  t.diagnostic(
    JSON.stringify({
      position: player.position,
      seconds: race.history[0]?.duration,
      ranks: build.enhancements,
      landed,
    }),
  );
  assert.equal(result.laps, 1);
  assert.equal(race.history.length, 1);
  assert.ok(race.history[0].valid);
  assert.deepEqual(
    events
      .filter((e) => e.type === 'equipment-activate')
      .map((e) => e.payload.kind),
    ['deflector', 'jump'],
  );
  assert.ok(landed.includes(prominence.id));
  assert.ok(landed.includes('equipment-jump'));
  assert.ok(
    !events.some((e) => ['jump-miss', 'road-recovery'].includes(e.type)),
  );
  assert.ok(eventPassed(event, result));
  store.completeEvent(event.id, player.position);
  const after = store.snapshot().state;
  assert.ok(shipUnlocked(after, event.ship));
  assert.deepEqual(after.loadouts, profile.loadouts);
});

test('a stock Kestrel can cross from every Aegis to its weapon at cruise and boost', async (t) => {
  const { runtime, devices, track, dynamics } = await setup(t);
  const gates = devices.filter((d) => d.type !== 'vector');
  const { cruiseSpeed, boostSpeed } = getVehiclePace('kestrel', track.pace);
  assert.equal(gates.length, 10);
  for (let i = 0; i < gates.length; i += 2) {
    const shield = gates[i],
      weapon = gates[i + 1];
    assert.equal(shield.type, 'aegis');
    assert.ok(weapon.lateral * shield.lateral < 0);
    const slope =
      (weapon.lateral - shield.lateral) / (weapon.distance - shield.distance);
    for (const boost of [false, true]) {
      const speed = boost ? boostSpeed : cruiseSpeed;
      const state = {
        ...createVehicleState('kestrel'),
        distance: shield.distance - 4,
        lateral: shield.lateral,
        heading: slope * 1.55,
        speed,
      };
      runtime.reset({ state });
      dynamics.reset();
      const collected = [];
      for (let j = 0; j < 220 && state.distance < weapon.distance + 6; j++) {
        const thermal = sampleHelionThermal(
          track,
          state.distance,
          state.lateral,
          state.time,
        );
        assert.equal(thermal.exposure, 0, weapon.id);
        const lane = track.sampleSurface(state.distance, state.lateral);
        const line =
          shield.lateral + (state.distance - shield.distance) * slope;
        const desired = slope + (line - state.lateral) / 28;
        const yaw =
          lane.curvature * state.speed + 13 * (desired - state.heading);
        const steer = Math.max(-1, Math.min(1, -yaw / 1.5));
        runtime.beginAdvance(state, { throttle: 1, boost, steer }, dt);
        dynamics.step(dt);
        for (const e of [
          ...runtime.finishAdvance(state),
          ...runtime.advanceInteractions(dt),
        ]) {
          assert.notEqual(e.type, 'impact', weapon.id);
          if (e.type === 'pickup-activate') collected.push(e.payload.deviceId);
        }
      }
      assert.deepEqual(
        collected,
        [shield.id, weapon.id],
        weapon.id + ' at ' + speed + ' m/s',
      );
      assert.equal(state.resetCount, 0);
    }
  }
});
