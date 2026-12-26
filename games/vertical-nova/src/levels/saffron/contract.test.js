import test from 'node:test';
import assert from 'node:assert/strict';
import { raceRivalBuild } from '../../core/rival-setup.js';
import { advanceSession } from '../../core/session-runtime.js';
import {
  createSimulationActors,
  createSimulationWorld,
} from '../../core/simulation.js';
import { createVehicleState } from '../../physics/index.js';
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
import { sampleSaffronDeposits } from './track/sand.js';

const dt = 1 / 120;
const settings = { difficulty: 'medium', steeringAssist: 0.3 };

async function setup(t) {
  const world = await createSimulationWorld(createLevel({}));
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

test('the factory Kestrel can progress from P8 to a top-five finish in one lap of Saffron', async (t) => {
  const event = CONTRACTS.find((e) => e.ship === 'kestrel');
  assert.equal(event.track, 'saffron');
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
  const lastRib = sampleSaffronDeposits(track).find((d) => d.id === 'last-rib');
  for (let i = 0; i < 120 * 115 && !race.history.length; i++) {
    const input = getRacerControl(state, track, pilot);
    // Jump the sheltered drift under the final rib on the run to the line.
    input.equipment1 =
      state.distance > lastRib.start - 25 && state.distance < lastRib.start;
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
  assert.deepEqual(landed, [
    ...track.jumps.map((jump) => jump.id),
    'equipment-jump',
  ]);
  assert.ok(
    !events.some((e) => ['jump-miss', 'road-recovery'].includes(e.type)),
  );
  assert.ok(eventPassed(event, result));
  store.completeEvent(event.id, player.position);
  const after = store.snapshot().state;
  assert.ok(shipUnlocked(after, event.ship));
  assert.deepEqual(after.loadouts, profile.loadouts);
});
