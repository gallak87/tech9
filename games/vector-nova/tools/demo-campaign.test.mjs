import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Quaternion, Vector3 } from 'three';
import { createServer } from 'vite';
import { createRace } from '../src/race/index.js';

async function edition(t, name) {
  const cacheDir = await mkdtemp(join(tmpdir(), 'vn-edition-test-'));
  const server = await createServer({
    configFile: false,
    cacheDir,
    root: resolve(import.meta.dirname, '..'),
    define: { 'import.meta.env.VN_EDITION': JSON.stringify(name) },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'error',
  });
  t.after(async () => {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  });
  const modules = await Promise.all(
    [
      'progression/edition',
      'progression/careers',
      'progression/profile',
      'progression/catalog',
      'progression/completion',
      'progression/developer',
      'progression/saga',
      'progression/result-coordinator',
      'progression/cup-collection',
      'progression/goals',
      'race/cup',
      'race/rival-build',
      'race/time-trial',
      'levels/access',
      ...(name === 'full' ? ['progression/save-transfer'] : []),
    ].map((id) => server.ssrLoadModule(`/src/${id}.js`)),
  );
  return Object.assign({}, ...modules);
}

function stores(api, memory = api.createMemoryStorage()) {
  const storage = () => memory;
  return {
    storage,
    profileStore: api.createProfileStore(storage),
    cupStore: api.createCupStore(storage),
    cupCollection: api.createCupCollection(storage),
  };
}

function finishRound(api, session, position) {
  const field = api
    .cupStandings(session.cupStore.snapshot().state)
    .map(({ id }) => id)
    .filter((id) => id !== 'player')
    .sort();
  field.splice(position - 1, 0, 'player');
  const standings = field.map((id, i) => ({
    id,
    position: i + 1,
    totalTime: 60 + i,
    finished: true,
    valid: false,
  }));
  return api.settleRaceResult(
    session,
    { mode: 'cup', final: true, standings },
    { sessionIntent: 'cup', sessionCup: true },
  );
}

function exhibition(api, session, position) {
  return api.settleRaceResult(
    session,
    {
      mode: 'race',
      standings: [{ id: 'player', finished: true, valid: false, position }],
    },
    { sessionIntent: 'race', sagaEvent: api.SAGA[0], courseId: 'orbital' },
  );
}

test('demo slots cannot see, overwrite or delete full careers', async (t) => {
  const full = await edition(t, 'full');
  const demo = await edition(t, 'demo');
  const memory = full.createMemoryStorage();
  const storage = () => memory;
  const careers = full.createCareerSlots({ storage });
  careers.create(1);
  const original = stores(full, careers.storageFor(1));
  original.profileStore.setPilotStyle('blaze');
  original.profileStore.completeEvent('delivery', 7);
  original.cupStore.start('founders', 'shrike', 'easy');
  const transfer = full.createSaveTransfer(original);
  const saved = JSON.parse(transfer.export());
  const slots = demo.createCareerSlots({ storage });
  assert.equal(slots.active(), null);
  assert.ok(slots.list().every(({ empty }) => empty));
  slots.create(1);
  const session = stores(demo, slots.storageFor(1));
  const fresh = session.profileStore.snapshot().state;
  assert.equal(fresh.pilotStyle, null);
  assert.equal(session.cupStore.snapshot().state, null);
  assert.equal(demo.validateProfile(saved.profile), null);
  assert.equal(demo.validateCup(saved.cup), null);
  assert.equal(demo.validateProfile({ ...fresh, claims: ['speed-1'] }), null);
  assert.equal(demo.validateProfile({ ...fresh, cups: ['founders'] }), null);
  session.profileStore.setPilotStyle('flux');
  session.cupStore.start('demo', 'kestrel', 'hard');
  finishRound(demo, session, 1);
  session.cupStore.next();
  finishRound(demo, session, 1);
  const trophies = { version: 1, cups: session.cupCollection.snapshot().cups };
  for (const invalid of [
    { profile: fresh },
    { cup: session.cupStore.snapshot().state },
    { trophies },
    { profile: { ...saved.profile, cups: ['demo'] } },
  ])
    assert.throws(
      () => transfer.parse(JSON.stringify({ ...saved, ...invalid })),
      /incompatible/,
    );
  slots.create(2);
  const second = stores(demo, slots.storageFor(2));
  assert.deepEqual(second.profileStore.snapshot().state, fresh);
  assert.equal(second.cupStore.snapshot().state, null);
  assert.deepEqual(second.cupCollection.snapshot().cups, {});
  slots.remove(1);
  assert.equal(slots.storageFor(1).length, 0);
  assert.equal(careers.active().id, 1);
  const restored = stores(full, careers.storageFor(1));
  assert.deepEqual(restored.profileStore.snapshot().state, saved.profile);
  assert.deepEqual(restored.cupStore.snapshot().state, saved.cup);
  const destination = full.createSaveTransfer(stores(full));
  destination.replace(destination.parse(JSON.stringify(saved)));
  assert.deepEqual(destination.snapshot().state, saved.profile);
});

test('the Kestrel starts with a tuned kit, two slots and no unlock ledger', async (t) => {
  const demo = await edition(t, 'demo');
  const session = stores(demo);
  const { profileStore } = session;
  const fresh = profileStore.snapshot().state;
  assert.equal(demo.hasFleet(fresh), true);
  assert.equal(demo.starterShip(), 'kestrel');
  assert.equal(demo.shipUnlocked(fresh, 'shrike', true), false);
  assert.deepEqual(demo.REWARDS, []);
  assert.deepEqual(demo.sessionBuild(fresh, 'kestrel'), {
    version: 1,
    enhancements: { speed: 1, acceleration: 1, handling: 1, boost: 1 },
    equipment: ['jump', 'slipstream'],
  });
  const setup = demo.sessionRivalSetup(fresh, 'kestrel');
  assert.deepEqual(setup, {
    equipmentPool: ['jump', 'slipstream', 'deflector'],
    slots: 2,
  });
  assert.equal(demo.createRivalFieldBuild(setup).opponents.length, 9);
  assert.equal(profileStore.equip('kestrel', 0, 'injector'), false);
  assert.equal(profileStore.equip('kestrel', 2, 'deflector'), false);
  assert.equal(profileStore.chooseExotic('kestrel'), false);
  assert.equal(
    demo.validateProfile({
      ...fresh,
      loadouts: { kestrel: ['injector', 'slipstream'] },
    }),
    null,
  );
  assert.ok(profileStore.equip('kestrel', 0, 'deflector'));
  assert.ok(profileStore.equip('kestrel', 0, 'slipstream', { swap: true }));
  const restored = stores(demo, session.storage()).profileStore.snapshot()
    .state;
  const build = demo.sessionBuild(restored, 'kestrel');
  assert.deepEqual(build.equipment, ['slipstream', 'deflector']);
  const factory = demo.eventBuild(demo.SAGA[0], build);
  assert.deepEqual(factory.equipment, ['jump', 'slipstream']);
  assert.deepEqual(demo.buildIdentity(factory), factory);
  assert.ok(Object.values(factory.enhancements).every((rank) => rank === 3));
  assert.deepEqual(demo.sessionBuild(restored, 'kestrel', { stock: true }), {
    version: 1,
    enhancements: {},
    equipment: [],
  });
  assert.deepEqual(
    demo.rewardGoals(restored, { mode: 'cup', cupId: 'demo' }),
    [],
  );
  assert.equal(demo.careerUnlockProgress(restored).total, 0);
  assert.equal(demo.isCareerComplete(restored), false);
  assert.ok(
    Object.values(demo.remainingModeUnlocks(restored)).every((n) => !n),
  );
  for (const dev of [1, 2]) {
    const { storage } = demo.createDeveloperSession(
      new URLSearchParams(`dev=${dev}&cup=demo&event=final`),
    );
    const run = stores(demo, storage());
    assert.equal(run.cupStore.snapshot().state.eventIndex, 1);
    assert.deepEqual(run.profileStore.snapshot().state.claims, []);
    assert.equal(run.profileStore.snapshot().notice, '');
  }
});

test('the optional exhibition replays with a personal best and stays outside Quick Race', async (t) => {
  const demo = await edition(t, 'demo');
  assert.deepEqual(demo.DEMO_LEVELS, ['orbital', 'nacre', 'jackpot']);
  assert.deepEqual(demo.cupDefinition('demo').tracks, ['nacre', 'jackpot']);
  assert.equal(demo.levelAvailable('orbital', { developer: true }), false);
  assert.equal(demo.levelAvailable('orbital', { exhibition: true }), true);
  assert.equal(demo.levelAvailable('halcyon', { exhibition: true }), false);
  for (const id of demo.DEMO_CUP_TRACKS)
    assert.equal(demo.levelAvailable(id), true);
  const session = stores(demo);
  const initial = session.profileStore.snapshot().state;
  assert.equal(demo.nextEvent(initial).id, 'delivery');
  assert.ok(demo.SAGA.every((stage) => demo.eventAvailable(stage, initial)));
  for (const position of [10, 1, 5])
    assert.deepEqual(exhibition(demo, session, position).rewards, []);
  const after = stores(demo, session.storage()).profileStore.snapshot().state;
  assert.deepEqual(after.saga, ['delivery']);
  assert.deepEqual(after.eventBests, { delivery: 1 });
  assert.equal(demo.nextEvent(after).id, 'demo-cup');
  assert.deepEqual(after.claims, []);
  assert.equal(after.points, 0);
  assert.equal(after.finishes, 0);
  session.cupStore.start('demo', 'kestrel', 'easy');
  finishRound(demo, session, 2);
  session.cupStore.next();
  finishRound(demo, session, 2);
  const profile = session.profileStore.snapshot().state;
  assert.deepEqual(profile.saga, ['delivery', 'demo-cup']);
  assert.equal(demo.medal(profile.eventBests['demo-cup']), 'Silver');
  assert.equal(demo.nextEvent(profile), null);
});

test('Quick Race results track wins without campaign completions or new gear', async (t) => {
  const demo = await edition(t, 'demo');
  const session = stores(demo);
  const before = session.profileStore.snapshot().state;
  for (const position of [3, 1, 5]) {
    const outcome = demo.settleRaceResult(
      session,
      { mode: 'race', standings: [{ id: 'player', position, finished: true }] },
      {
        sessionIntent: 'race',
        attemptId: `attempt-${position}`,
        courseId: 'nacre',
      },
    );
    assert.deepEqual(outcome, {
      rewards: [],
      celebration: null,
      completionEligible: false,
    });
  }
  const after = stores(demo, session.storage()).profileStore.snapshot().state;
  assert.equal(after.wins, 1);
  assert.equal(after.finishes, 3);
  assert.deepEqual(after.saga, []);
  assert.deepEqual(after.claims, []);
  assert.equal(after.points, 0);
  assert.deepEqual(
    demo.sessionBuild(before, 'kestrel'),
    demo.sessionBuild(after, 'kestrel'),
  );
});

test('both rounds finish the campaign from Quick Race, only first place wins the cup', async (t) => {
  const demo = await edition(t, 'demo');
  const first = stores(demo);
  first.cupStore.start('demo', 'kestrel', 'easy');
  assert.equal(finishRound(demo, first, 10).celebration, null);
  assert.deepEqual(first.profileStore.snapshot().state.saga, []);
  const session = stores(demo, first.storage());
  assert.equal(
    demo.nextEvent(
      session.profileStore.snapshot().state,
      session.cupStore.snapshot().state,
    ).id,
    'demo-cup',
    'resume the shared cup ahead of an unplayed exhibition',
  );
  assert.ok(session.cupStore.next());
  assert.equal(finishRound(demo, session, 10).celebration, null);
  const state = () => session.profileStore.snapshot().state;
  assert.deepEqual(state().eventBests, { 'demo-cup': 10 });
  assert.equal(demo.validateProfile({ ...state(), eventBests: {} }), null);
  assert.deepEqual(state().cups, []);
  assert.equal(demo.nextEvent(state()), null);
  assert.deepEqual(
    stores(demo, first.storage()).profileStore.snapshot().state,
    state(),
  );
  exhibition(demo, session, 3);
  assert.deepEqual(state().saga, ['demo-cup', 'delivery']);
  assert.equal(demo.nextEvent(state()), null);
  session.cupStore.start('demo', 'kestrel', 'hard');
  finishRound(demo, session, 1);
  session.cupStore.next();
  const win = finishRound(demo, session, 1);
  assert.equal(win.celebration.fresh, true);
  assert.equal(win.completionEligible, false);
  assert.deepEqual(win.rewards, []);
  const trophy = session.cupCollection.snapshot().cups.demo;
  assert.equal(trophy.points, 50);
  assert.ok(session.cupStore.retry());
  assert.equal(finishRound(demo, session, 1).celebration.fresh, false);
  assert.deepEqual(state().cups, ['demo']);
  assert.deepEqual(state().eventBests, { 'demo-cup': 1, delivery: 3 });
  assert.equal(state().finishes, 4);
  assert.equal(state().wins, 2);
  assert.equal(state().points, 0);
  assert.equal(state().heatPoints, 0);
  assert.deepEqual(state().claims, []);
  assert.equal(
    demo.raceProgressView(demo.freshProfile(), state(), { mode: 'cup' }),
    '',
  );
  const restored = stores(demo, first.storage());
  assert.deepEqual(restored.profileStore.snapshot().state, state());
  assert.deepEqual(restored.cupCollection.snapshot().cups, { demo: trophy });
});

test('Time Trial records and ghosts are local to a demo slot and award no XP', async (t) => {
  const demo = await edition(t, 'demo');
  const full = await edition(t, 'full');
  const source = demo.createMemoryStorage();
  const storage = () => source;
  const slots = demo.createCareerSlots({ storage });
  slots.create(1);
  const store = slots.storageFor(1);
  const track = {
    id: 'nacre',
    length: 90,
    checkpoints: [0, 30, 60].map((distance) => ({ distance })),
  };
  const identity = demo.trialIdentity({
    track,
    ship: { id: 'kestrel', version: 1 },
    version: 1,
    runtime: { id: 'test', version: 1, rulesId: 'test' },
  });
  const race = createRace(track, { continuous: true });
  const trial = demo.createTimeTrial({ identity, race, store });
  const pose = (distance) => ({
    position: new Vector3(distance, 0, 0),
    quaternion: new Quaternion(),
  });
  trial.capture(pose(0));
  for (let distance = 0; distance < 100 && race.lap === 1; distance++) {
    race.step(distance, distance + 1, 0.01);
    trial.capture(pose(distance + 1), 0.01);
  }
  assert.ok(demo.readTrialBest(identity, store).samples.length > 2);
  const session = stores(demo, store);
  const record = demo.settleTrialRecord(
    session.profileStore,
    { playerValid: true, improved: true },
    { trackId: track.id },
  );
  assert.deepEqual(record, { rewards: [], completionEligible: false });
  assert.deepEqual(session.profileStore.snapshot().state, demo.freshProfile());
  const careers = full.createCareerSlots({ storage });
  careers.create(1);
  assert.equal(full.readTrialBest(identity, careers.storageFor(1)), null);
  slots.remove(1);
  assert.equal(demo.readTrialBest(identity, store), null);
});
