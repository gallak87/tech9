import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { createDeviceRuntime } from '../pickups/runtime.js';
import { createLevel2Track } from '../levels/orbital/track/model.js';
import { createVesperTrack } from '../levels/vesper-forest/track/model.js';
import { createVesperRuntime } from '../levels/vesper-forest/runtime.js';
import { createVehicleState, STEERING_ASSIST } from '../physics/index.js';
import { createOrbitalRuntime } from '../levels/orbital/runtime.js';
import { createDevices } from '../levels/orbital/devices.js';
import { DRIVER_PROFILES } from './ai-driver.js';
import { createRace } from './index.js';
import { recordTestLaps } from './lap-fixture.js';
import { SHIPS } from '../ships/catalog.js';
import {
  RACE_FIELD_SIZE,
  RACE_OPPONENTS,
  RACER_COLORS,
  RACE_ORDER,
  createRaceGrid,
  raceHudColors,
} from './roster.js';
import { VEHICLE_HULL as HULL } from '../physics/hull.js';
import {
  createRacers,
  createRacerPresentation,
  getRacerControl,
  RACE_GRID,
} from './racers.js';

const dt = 1 / 120;
const track = createLevel2Track();
const devices = createDevices(track);
const createRuntime = () =>
  createDeviceRuntime({
    track,
    devices,
    motion: createOrbitalRuntime({ track }),
  });
const createOrbitalRacers = () =>
  createRacers({
    track,
    devices,
    createRuntime,
  });
const createAegisRacers = () => {
  const devices = [
    {
      id: 'shield',
      type: 'aegis',
      distance: 360,
      lateral: 3,
      width: 8,
      length: 8,
    },
  ];
  return createRacers({
    track,
    devices,
    createRuntime: () => createDeviceRuntime({ track, devices }),
  });
};
const step = (racers, seconds, context) => {
  const events = [];
  for (let tick = 0; tick < Math.round(seconds / dt); tick++)
    events.push(...racers.advance(dt, context));
  return events;
};

test('ten-pilot grid has five separated rows and independent simulation owners', () => {
  const racers = createOrbitalRacers();
  try {
    assert.equal(RACE_FIELD_SIZE, 10);
    assert.equal(racers.opponents.length, 9);
    assert.equal(
      new Set(racers.opponents.map(({ runtime }) => runtime)).size,
      9,
    );
    assert.equal(new Set(racers.opponents.map(({ state }) => state)).size, 9);
    assert.equal(new Set(racers.opponents.map(({ race }) => race)).size, 9);
    assert.deepEqual(
      new Set(RACE_OPPONENTS.map(({ shipId }) => shipId)),
      new Set(['kestrel', 'shrike', 'bastion', 'needle']),
    );
    assert.equal(new Set(Object.values(RACER_COLORS)).size, 10);
    const grid = Object.values(RACE_GRID);
    assert.equal(new Set(grid.map(({ distance }) => distance)).size, 5);
    for (let i = 0; i < grid.length; i++)
      for (let j = i + 1; j < grid.length; j++)
        assert.ok(
          Math.abs(grid[i].distance - grid[j].distance) > HULL.halfLength * 2 ||
            Math.abs(grid[i].lateral - grid[j].lateral) > HULL.halfWidth * 2,
          `grid hulls ${i}/${j} are separate`,
        );
  } finally {
    racers.dispose();
  }
});

test('the race HUD reserves the selected ship accent for the player', () => {
  for (const ship of SHIPS) {
    const colors = raceHudColors(ship.liveryAccent);
    assert.equal(
      colors.player,
      `#${ship.liveryAccent.toString(16).padStart(6, '0')}`,
    );
    assert.equal(new Set(Object.values(colors)).size, RACE_FIELD_SIZE);
    for (const color of Object.values(colors))
      assert.match(color, /^#[0-9a-f]{6}$/);
  }
  const shrike = SHIPS.find((ship) => ship.id === 'shrike');
  const colors = raceHudColors(shrike.liveryAccent);
  assert.notEqual(colors.rook, RACER_COLORS.rook);
  assert.notEqual(colors.manta, RACER_COLORS.manta);
  assert.equal(colors.mule, RACER_COLORS.mule);
});
function playerWithTwoLaps({ valid = true } = {}) {
  const playerState = createVehicleState();
  const playerRace = createRace(track);
  if (!valid) playerRace.placeScenario(1);
  recordTestLaps(playerRace, track, [60, 59]);
  playerState.distance = track.length * 2;
  return { playerState, playerRace };
}

test('a stopped spun rival releases thrust and takes the shortest steering turn', () => {
  const straight = {
    length: 1000,
    width: 24,
    sample: () => ({ curvature: 0, right: new Vector3(1, 0, 0) }),
  };
  for (const heading of [Math.PI / 2, -Math.PI / 2, Math.PI + 0.1]) {
    const state = { ...createVehicleState(), heading, speed: 1 };
    const before = { ...state };
    const input = getRacerControl(state, straight);
    assert.equal(input.throttle, 0);
    assert.equal(input.boost, false);
    assert.equal(input.brake, 0);
    assert.equal(
      Math.sign(input.steer),
      Math.sign(Math.atan2(Math.sin(heading), Math.cos(heading))),
    );
    assert.deepEqual(state, before, 'driver only supplies inputs');
  }
  assert.equal(
    getRacerControl(
      { ...createVehicleState(), heading: 0.1, speed: 1 },
      straight,
    ).throttle,
    1,
  );
});

test('staggered grid, pause and solo never award the rear grid a partial lap', () => {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true });
  assert.equal(STEERING_ASSIST, 0.3);
  racers.opponents.forEach(({ specification, state }) => {
    assert.equal(state.distance, RACE_GRID[specification.id].distance);
    assert.equal(state.lateral, RACE_GRID[specification.id].lateral);
  });
  const parked = racers.serialize();
  for (const invalid of [0, -1, Infinity, NaN])
    assert.deepEqual(racers.advance(invalid), []);
  assert.deepEqual(racers.serialize(), parked);
  step(racers, 3);
  for (const opponent of racers.opponents) {
    assert.ok(opponent.state.distance > 0);
    assert.equal(opponent.race.lap, 1);
    assert.equal(opponent.race.valid, true);
    assert.equal(opponent.race.history.length, 0);
  }
  racers.reset({ enabled: false });
  const solo = racers.serialize();
  step(racers, 2);
  assert.deepEqual(racers.serialize(), solo);
  assert.deepEqual(racers.snapshot().standings, []);
  assert.equal(racers.snapshot().results, null);
  racers.dispose();
});

test('ordered grids place the full field, seed timing, and preserve grid rank at rest', () => {
  const racers = createOrbitalRacers();
  try {
    for (let slot = 0; slot < RACE_FIELD_SIZE; slot++) {
      const gridOrder = RACE_ORDER.filter((id) => id !== 'player');
      gridOrder.splice(slot, 0, 'player');
      const grid = createRaceGrid(gridOrder);
      const playerState = { ...createVehicleState(), ...grid.player };
      const playerRace = createRace(track);
      racers.reset({ gridOrder });
      assert.deepEqual(racers.identity.grid, grid);
      assert.deepEqual(
        racers
          .snapshot({ playerState, playerRace })
          .standings.map(({ id }) => id),
        gridOrder,
      );
      for (const opponent of racers.opponents) {
        const expected = grid[opponent.specification.id];
        assert.equal(opponent.state.distance, expected.distance);
        assert.equal(opponent.state.lateral, expected.lateral);
      }
      for (const [id, timing] of Object.entries(
        racers.serialize().relativeTiming,
      ))
        assert.deepEqual(timing.current, [grid[id].distance, 0]);
    }
    const initial = racers.serialize();
    for (const bad of [
      [],
      RACE_ORDER.slice(1),
      [...RACE_ORDER.slice(1), 'rook'],
      [...RACE_ORDER.slice(1), 'unknown'],
    ]) {
      assert.throws(() => racers.reset({ gridOrder: bad }), /every racer/);
      assert.deepEqual(racers.serialize(), initial);
    }
    step(racers, 1);
    const saved = racers.serialize();
    step(racers, 1);
    const expected = racers.serialize();
    racers.restore(saved);
    step(racers, 1);
    assert.deepEqual(racers.serialize(), expected);
    racers.reset();
    assert.deepEqual(racers.identity.grid, RACE_GRID);
    assert.throws(() => racers.restore(saved), /mismatch/);
  } finally {
    racers.dispose();
  }
});

for (const sprint of [false, true])
  test(`${sprint ? 'sprint' : 'circuit'} rear-grid start counts time without inventing checkpoints`, () => {
    const course = {
      id: 'grid-timing',
      length: sprint ? 1100 : 1000,
      closed: !sprint,
      ...(sprint ? { finishDistance: 1000 } : {}),
      checkpoints: [0, 250, 500, 750, ...(sprint ? [1000] : [])].map(
        (distance) => ({ distance }),
      ),
    };
    const race = createRace(course);
    assert.deepEqual(race.step(-48, -4, 2), []);
    assert.deepEqual(race.step(-4, 0, 0.1), []);
    assert.equal(race.valid, true);
    assert.equal(race.history.length, 0);
    race.step(0, 1000, 10);
    assert.equal(race.valid, true);
    assert.equal(race.history.length, 1);
    assert.ok(Math.abs(race.history[0].duration - 12.1) < 1e-10);
    // A rear row on a circuit overlaps the prior cycle's tail geometrically,
    // but does not need to satisfy that cycle's jump/checkpoint history.
    if (!sprint) {
      const nearFinish = createRace({
        ...course,
        checkpoints: [...course.checkpoints, { distance: 990 }],
        jumps: [
          { id: 'tail', takeoff: 970, landingStart: 990, landingEnd: 995 },
        ],
      });
      nearFinish.step(-48, 1, 2);
      assert.equal(nearFinish.valid, true);
      assert.equal(nearFinish.checkpoint, 0);
    }
  });

test('each opponent owns device eligibility, shield timers and reserve independently', () => {
  const racers = createAegisRacers();
  racers.reset({ enabled: true });
  const [rook, ...others] = racers.opponents;
  Object.assign(rook.state, { distance: 359.7, lateral: 3, speed: 80 });
  rook.runtime.reset({ reason: 'scenario', state: rook.state });
  racers.advance(dt);
  assert.equal(rook.runtime.snapshot().aegisRemaining, 6);
  others.forEach(({ runtime }) =>
    assert.equal(runtime.snapshot().aegisRemaining, 0),
  );
  const borrowed = rook.runtime.snapshot();
  borrowed.used.shield = 999;
  assert.equal(rook.runtime.snapshot().used.shield, 0);
  others.forEach(({ runtime }) =>
    assert.ok(runtime.snapshot().used.shield < 0),
  );
  racers.dispose();
});

test('rival Aegis acquisition is visible in both tiers and follows expiry, pause, restore and reset', async () => {
  const racers = createAegisRacers();
  const scene = new Scene();
  const groups = [];
  const presentation = await createRacerPresentation({
    racers,
    scene,
    track,
    settings: { quality: 'high' },
    loadRival: async () => {
      const group = new Group();
      group.userData.bounds = { min: [-3, -0.4, -4], max: [3, 1.5, 4] };
      groups.push(group);
      return { group, dispose: () => group.removeFromParent() };
    },
  });
  const draw = (quality = 'high', mode = 'racing') =>
    presentation.update({ mode, settings: { quality } });
  const shield = (i = 0, quality = 'high') =>
    groups[i].getObjectByName(
      quality === 'high' ? 'Aegis / tessellated shell' : 'Low Aegis / field',
    );
  const resources = (root) => {
    const owned = new Set();
    root.traverse((o) => {
      if (o.geometry) owned.add(o.geometry);
      if (o.material) owned.add(o.material);
    });
    return owned;
  };
  const owned = resources(groups[0].getObjectByName('Rival / pickups'));
  const freed = new Set();
  for (const resource of owned)
    resource.addEventListener('dispose', () => freed.add(resource));
  try {
    racers.reset({ enabled: true });
    draw();
    assert.ok(groups.every((_, i) => !shield(i).visible));
    const rook = racers.opponents[0];
    Object.assign(rook.state, { distance: 359.7, lateral: 3, speed: 80 });
    rook.runtime.reset({ reason: 'scenario', state: rook.state });
    racers.advance(dt);
    const acquired = racers.serialize();
    draw();
    assert.equal(rook.runtime.snapshot().aegisRemaining, 6);
    assert.equal(shield().visible, true);
    assert.ok(groups.slice(1).every((_, i) => !shield(i + 1).visible));
    assert.equal(
      groups[0].getObjectByName('Aegis / dim driving trail').visible,
      true,
    );
    assert.deepEqual(
      racers.serialize(),
      acquired,
      'rendering cannot alter simulation state',
    );
    // Only the pickup renderer changes tier. Equipped fields stay mounted.
    const detailed = resources(shield().parent);
    draw('low', 'paused');
    assert.equal(freed.size, detailed.size);
    for (const resource of detailed) assert.ok(freed.has(resource));
    assert.equal(shield(0, 'low').visible, true);
    shield(0, 'low').parent.traverse((o) => {
      if (o.material)
        assert.ok(
          o.material.isMeshBasicMaterial || o.material.isLineBasicMaterial,
        );
    });
    draw('high', 'paused');
    assert.equal(shield().visible, true);
    const flow = shield().material.uniforms.flowTime.value;
    draw('high', 'paused');
    assert.equal(shield().material.uniforms.flowTime.value, flow);

    // Near-expiry restore exercises a real timer transition, not a fabricated FX event.
    const ending = rook.runtime.snapshot();
    ending.aegisRemaining = dt / 2;
    rook.runtime.restore(ending);
    racers.advance(dt);
    draw();
    assert.equal(rook.runtime.snapshot().aegisRemaining, 0);
    assert.equal(shield().visible, true, 'expiry starts its release tail');
    for (let i = 0; i < 70; i++) {
      racers.advance(dt);
      draw();
    }
    assert.equal(shield().visible, false);
    racers.restore(acquired);
    draw();
    assert.equal(
      shield().visible,
      true,
      'restored active state rebuilds the field',
    );
    draw('high', 'fly');
    assert.equal(groups[0].visible, false);
    draw();
    assert.equal(shield().visible, true);
    racers.reset({ enabled: true });
    draw();
    assert.ok(
      groups.every((_, i) => !shield(i).visible),
      'reset leaves no stale shield or release',
    );
  } finally {
    presentation.dispose();
    presentation.dispose();
    racers.dispose();
  }
  assert.equal(
    freed.size,
    owned.size,
    'teardown also releases equipment fields',
  );
  assert.equal(scene.children.length, 0);
});

test('open practice never becomes a finished race after two laps', () => {
  const racers = createOrbitalRacers();
  const context = playerWithTwoLaps();
  racers.reset({ enabled: false, ...context });
  const snapshot = racers.snapshot(context);
  assert.equal(snapshot.playerFinished, false);
  assert.equal(snapshot.results, null);
  assert.deepEqual(snapshot.standings, []);
  racers.dispose();
});

test('live relative timing covers the full field and keeps its order and gaps through rollback', () => {
  const racers = createOrbitalRacers();
  const playerState = { ...createVehicleState(), ...RACE_GRID.player };
  const playerRace = createRace(track);
  const runtime = createRuntime();
  runtime.reset({ state: playerState });
  racers.reset({ enabled: true });
  const context = { playerState, playerRace };
  for (let tick = 0; tick < 120 * 20; tick++) {
    const previous = playerState.distance;
    const events = runtime.advance(
      playerState,
      getRacerControl(playerState, track, { pace: 0.65 }),
      dt,
    );
    runtime.update({});
    playerRace.step(previous, playerState.distance, dt, events);
    racers.advance(dt, context);
  }
  const { standings, relative } = racers.snapshot(context);
  assert.equal(relative.field.length, RACE_FIELD_SIZE);
  assert.deepEqual(
    relative.field.map(({ id, position }) => ({ id, position })),
    standings.map(({ id, position }) => ({ id, position })),
  );
  const playerIndex = relative.field.findIndex(({ id }) => id === 'player');
  assert.ok(
    playerIndex > 1,
    'more than the nearest opponent must have a measured gap',
  );
  relative.field.forEach((entry, index) => {
    assert.equal(
      entry.direction,
      index === playerIndex ? 'self' : index < playerIndex ? 'ahead' : 'behind',
    );
    if (entry.id === 'player') assert.equal(entry.seconds, 0);
    else
      assert.ok(
        Number.isFinite(entry.seconds) && entry.seconds > 0,
        `${entry.id} has a real passage gap`,
      );
  });
  const saved = racers.serialize();
  step(racers, 2, context);
  racers.restore(saved);
  assert.deepEqual(racers.snapshot(context).relative, relative);
  runtime.dispose();
  racers.dispose();
});

test('racer rollback reproduces all controls, clocks, checkpoint and device state exactly', () => {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true });
  step(racers, 14);
  const saved = racers.serialize();
  step(racers, 8);
  const expected = racers.serialize();
  racers.restore(saved);
  step(racers, 8);
  assert.deepEqual(racers.serialize(), expected);
  const malformed = structuredClone(saved);
  malformed.opponents[0].state.distance = NaN;
  assert.throws(() => racers.restore(malformed), /finite/);
  assert.deepEqual(
    racers.serialize(),
    expected,
    'a refused rollback must not partially change live opponents',
  );
  racers.dispose();
});

test('field restore rejects old rosters and changed handling, grid or driver configuration atomically', () => {
  const racers = createOrbitalRacers();
  try {
    racers.reset({ enabled: true });
    step(racers, 1);
    const saved = racers.serialize();
    const alterations = [
      (data) => {
        delete data.field;
      },
      (data) => {
        data.opponents.length = 3;
      },
      (data) => {
        data.field.opponents[3].ship.version++;
      },
      (data) => {
        data.field.grid.gannet.distance -= 12;
      },
      (data) => {
        data.field.drivers.hard.cornerLoad++;
      },
      (data) => {
        data.field.drivers.easy.cornerLoad = DRIVER_PROFILES.easy.cornerLoad;
      },
      (data) => {
        delete data.field.aiScaleWithPace;
      },
      (data) => {
        data.opponents[0].driverPlan.mode = 'teleport';
      },
      (data) => {
        data.opponents[8].id = 'rook';
      },
    ];
    for (const alter of alterations) {
      const invalid = structuredClone(saved);
      alter(invalid);
      assert.throws(() => racers.restore(invalid), /mismatch/);
      assert.deepEqual(racers.serialize(), saved);
    }
    const identity = racers.identity;
    identity.grid.player.lateral = 100;
    assert.equal(racers.identity.grid.player.lateral, RACE_GRID.player.lateral);
  } finally {
    racers.dispose();
  }
});

test('player completion keeps unfinished rivals honest and returns defensive results', () => {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true });
  const context = playerWithTwoLaps();
  const events = racers.advance(dt, context);
  assert.equal(
    events.filter((event) => event.type === 'player-race-complete').length,
    1,
  );
  const result = racers.snapshot(context);
  assert.equal(result.playerFinished, true);
  assert.deepEqual(result.results.playerLapTimes, [60, 59]);
  assert.equal(result.results.playerTotalTime, 119);
  assert.equal(
    result.standings.find((entry) => entry.id === 'player').position,
    1,
  );
  for (const entry of result.standings.filter(
    (entry) => entry.id !== 'player',
  )) {
    assert.equal(entry.finished, false);
    assert.equal(entry.totalTime, null);
  }
  result.results.playerLapTimes[0] = -1;
  result.standings[0].lapTimes[0] = -1;
  assert.deepEqual(racers.snapshot(context).results.playerLapTimes, [60, 59]);
  context.playerRace.step(track.length * 2, track.length * 3, 70);
  context.playerState.distance = track.length * 3;
  assert.equal(
    racers
      .advance(dt, context)
      .filter((event) => event.type === 'player-race-complete').length,
    0,
  );
  assert.deepEqual(racers.snapshot(context).results.playerLapTimes, [60, 59]);
  racers.dispose();
});

test('completed races keep their time and placement even with a flagged lap', () => {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true });
  const context = playerWithTwoLaps({ valid: false });
  racers.advance(dt, context);
  const snapshot = racers.snapshot(context);
  const player = snapshot.standings.find((entry) => entry.id === 'player');
  assert.equal(snapshot.playerFinished, true);
  assert.equal(player.valid, true);
  assert.equal(player.position, 1);
  assert.equal(player.totalTime, 119);
  assert.deepEqual(player.lapValidity, [false, true]);
  assert.equal(snapshot.results.playerValid, true);
  racers.dispose();
});

test('actual-physics opponents complete two valid laps and keep driving after times latch', () => {
  const racers = createOrbitalRacers();
  const playerState = { ...createVehicleState(), ...RACE_GRID.player };
  const playerRace = createRace(track);
  const runtime = createRuntime();
  runtime.reset({ state: playerState });
  racers.reset({ enabled: true });
  let playerImpacts = 0;
  const completes = [];
  for (let tick = 0; tick < 120 * 128; tick++) {
    const previous = playerState.distance;
    const events = runtime.advance(
      playerState,
      getRacerControl(playerState, track),
      dt,
    );
    runtime.update({});
    playerImpacts += events.filter((event) => event.type === 'impact').length;
    playerRace.step(previous, playerState.distance, dt, events);
    completes.push(...racers.advance(dt, { playerState, playerRace }));
  }
  const context = { playerState, playerRace };
  const first = racers.snapshot(context);
  assert.equal(
    playerImpacts,
    0,
    'verification driver must follow the real route without rail farming',
  );
  assert.equal(first.playerFinished, true);
  assert.equal(first.standings.length, RACE_FIELD_SIZE);
  assert.deepEqual(
    first.standings.map((entry) => entry.position),
    Array.from({ length: RACE_FIELD_SIZE }, (_, i) => i + 1),
  );
  first.standings.forEach((entry) => {
    assert.equal(entry.finished, true);
    assert.equal(entry.valid, true);
    assert.equal(entry.lapTimes.length, 2);
    assert.deepEqual(entry.lapValidity, [true, true]);
    assert.ok(
      entry.totalTime > 85 && entry.totalTime < 120,
      entry.id + ' finished in ' + entry.totalTime,
    );
  });
  assert.equal(
    completes.filter((event) => event.type === 'racer-complete').length,
    RACE_OPPONENTS.length,
  );
  const latched = first.standings.map(({ id, totalTime }) => ({
    id,
    totalTime,
  }));
  const distances = racers.opponents.map(({ state }) => state.distance);
  step(racers, 3, context);
  racers.opponents.forEach(({ state }, index) =>
    assert.ok(state.distance > distances[index] + 150),
  );
  assert.deepEqual(
    racers
      .snapshot(context)
      .standings.map(({ id, totalTime }) => ({ id, totalTime })),
    latched,
  );
  runtime.dispose();
  racers.dispose();
});

test('rival presentation follows banked/inverted world frames and owns cleanup', async () => {
  const track = createVesperTrack();
  const racers = createRacers({
    track,
    createRuntime: () => createVesperRuntime({ track }),
  });
  const scene = new Scene();
  const groups = [];
  let disposals = 0;
  const presentation = await createRacerPresentation({
    racers,
    scene,
    track,
    loadRival: async () => {
      const group = new Group();
      groups.push(group);
      return {
        group,
        dispose() {
          disposals++;
          group.removeFromParent();
        },
      };
    },
  });
  racers.reset({ enabled: true });
  const [{ start, end }] = track.inversions;
  const invertedDistance = (start + end) / 2;
  assert.ok(track.sample(invertedDistance).up.y < -0.98);
  const opponent = racers.opponents[0];
  opponent.state.distance = invertedDistance;
  opponent.prev = { ...opponent.state };
  presentation.update({ alpha: 1, mode: 'racing' });
  assert.equal(groups[0].visible, true);
  const frame = track.sample(invertedDistance);
  const position = frame.position
    .clone()
    .addScaledVector(frame.right, opponent.state.lateral)
    .addScaledVector(frame.up, 0.72);
  assert.ok(groups[0].position.distanceTo(position) < 1e-10);
  assert.ok(Math.abs(groups[0].quaternion.dot(frame.quaternion)) > 1 - 1e-10);
  presentation.update({ mode: 'fly' });
  assert.ok(groups.every((group) => !group.visible));
  presentation.update({ mode: 'paused' });
  assert.ok(groups.every((group) => group.visible));
  assert.ok(groups[0].position.distanceTo(position) < 1e-10);
  presentation.update({ mode: 'inspection' });
  assert.equal(groups[0].visible, false);
  presentation.dispose();
  presentation.dispose();
  assert.equal(disposals, RACE_OPPONENTS.length);
  assert.equal(scene.children.length, 0);
  racers.dispose();
});

test('a rejected rival asset releases already loaded racing meshes', async () => {
  const racers = createOrbitalRacers();
  const scene = new Scene();
  const loaded = [];
  const disposed = [];
  await assert.rejects(
    createRacerPresentation({
      racers,
      scene,
      track,
      loadRival: async (id) => {
        if (id === 'latch') throw new Error('missing rival');
        loaded.push(id);
        const group = new Group();
        return {
          group,
          dispose() {
            disposed.push(id);
            group.removeFromParent();
          },
        };
      },
    }),
    /missing rival/,
  );
  assert.ok(loaded.length > 0);
  assert.deepEqual(disposed.toSorted(), loaded.toSorted());
  assert.equal(scene.children.length, 0);
  racers.dispose();
});

function timedDifficulty(difficulty) {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true, difficulty });
  for (let tick = 0; tick < 120 * 140; tick++) {
    racers.advance(dt);
    if (racers.opponents.every((opponent) => opponent.finish)) break;
  }
  const saved = racers.serialize();
  racers.dispose();
  return saved;
}

// Physical clean-driving reference: the same Kestrel, reserve and strip rules,
// driving solo with boost held. Keep the Orbital pilot's braking for the
// gantry approach and final docking turn, with no traffic or recovery.
function cleanKestrelTime() {
  const state = { ...createVehicleState(), ...RACE_GRID.player };
  const runtime = createRuntime();
  const race = createRace(track);
  runtime.reset({ state });
  let impacts = 0;
  for (let tick = 0; tick < 120 * 140 && race.history.length < 2; tick++) {
    const input = {
      ...getRacerControl(state, track, {
        difficulty: 'hard',
        devices,
        runtime,
      }),
      boost: true,
    };
    const previous = state.distance;
    const events = runtime.advance(state, input, dt);
    impacts += events.filter((event) => event.type === 'impact').length;
    runtime.update({});
    race.step(previous, state.distance, dt, events);
  }
  runtime.dispose();
  assert.equal(impacts, 0, 'the calibration reference must be clean');
  assert.equal(race.history.length, 2);
  assert.ok(race.history.every((lap) => lap.valid));
  return race.history.reduce((sum, lap) => sum + lap.duration, 0);
}

test('all nine rivals improve with difficulty and Rook meets the Asterion pace targets', () => {
  const easy = timedDifficulty('easy');
  const medium = timedDifficulty('medium');
  const hard = timedDifficulty('hard');
  for (let index = 0; index < RACE_OPPONENTS.length; index++) {
    const gentle = easy.opponents[index];
    const quick = medium.opponents[index];
    const fastest = hard.opponents[index];
    for (const opponent of [gentle, quick, fastest]) {
      assert.equal(opponent.finish?.valid, true);
      assert.ok(opponent.state.energy >= 0 && opponent.state.energy <= 100);
    }
    assert.ok(
      gentle.finish.totalTime < 120,
      'easy completes two Orbital laps in under two minutes',
    );
    assert.ok(
      quick.finish.totalTime < gentle.finish.totalTime * 0.985,
      `${quick.id}: medium must improve on easy`,
    );
    assert.ok(
      fastest.finish.totalTime < quick.finish.totalTime,
      `${quick.id}: hard must be faster again`,
    );
  }
  const clean = cleanKestrelTime();
  // Compare the same hull over two laps, with half a percentage point
  // of tolerance for changes to the racing line and traffic.
  for (const [field, target] of [
    [easy, 0.16],
    [medium, 0.06],
  ]) {
    const time = field.opponents.find(({ id }) => id === 'rook').finish
      .totalTime;
    const gap = time / clean - 1;
    assert.ok(
      Math.abs(gap - target) < 0.005,
      `${field.difficulty} Rook ran ${(100 * gap).toFixed(2)}% behind clean, expected ${target * 100}%`,
    );
  }
  const rook = hard.opponents.find(({ id }) => id === 'rook').finish.totalTime;
  assert.ok(
    Math.abs(rook - clean) < clean * 0.03,
    `hard ${rook}s stays within 3% of clean boosted driving ${clean}s`,
  );
});

test('hard carries earned downhill speed but brakes for real corner and launch limits', () => {
  const downhill = {
    closed: false,
    length: 3000,
    width: 40,
    pace: { cruiseScale: 1.25, boostScale: 1.15 },
    sample: () => ({ curvature: 0.001, right: new Vector3(1, 0, 0) }),
  };
  const state = { ...createVehicleState(), speed: 220, distance: 300 };
  const before = { ...state };
  const hard = getRacerControl(state, downhill, { difficulty: 'hard' });
  assert.equal(hard.brake, 0, 'nominal boost speed is not a braking limit');
  assert.equal(hard.throttle, 1, 'keep earned descent momentum');
  assert.ok(
    getRacerControl(state, downhill, { difficulty: 'medium' }).brake > 0,
  );
  assert.deepEqual(state, before, 'driver cannot directly grant speed');

  const tightening = {
    ...downhill,
    sample: (distance) => ({
      curvature: distance > 370 ? 0.012 : 0.001,
      right: new Vector3(1, 0, 0),
    }),
  };
  assert.ok(
    getRacerControl(state, tightening, { difficulty: 'hard' }).brake > 0,
    'braking envelope sees an approaching sharp corner',
  );
  const jump = { ...downhill, jumps: [{ takeoff: 550, targetSpeed: 155 }] };
  const far = { ...state, speed: 190 };
  assert.equal(getRacerControl(far, jump, { difficulty: 'hard' }).brake, 0);
  assert.ok(getRacerControl(far, jump, { difficulty: 'medium' }).brake > 0);
  assert.ok(
    getRacerControl({ ...far, distance: 525 }, jump, { difficulty: 'hard' })
      .brake > 0,
    'settle at the authored launch speed before leaving the lip',
  );
});

test('hard spends real airborne reserve only over long sprint receiving decks', () => {
  const state = { ...createVehicleState(), distance: 200, speed: 155 };
  const runtime = { pose: () => ({ grounded: false }) };
  const descent = {
    closed: false,
    jumps: [{ takeoff: 200, landingStart: 600, landingEnd: 1250 }],
  };
  const input = (state, track, difficulty = 'hard') =>
    getRacerControl(state, track, { difficulty, runtime });
  assert.equal(input(state, descent).boost, true);
  assert.equal(input({ ...state, energy: 0 }, descent).boost, false);
  assert.equal(input(state, descent, 'medium').boost, false);
  assert.equal(input(state, { ...descent, closed: true }).boost, false);
  assert.equal(
    input(state, {
      ...descent,
      jumps: [{ takeoff: 200, landingStart: 600, landingEnd: 800 }],
    }).boost,
    false,
    'preserve the ballistic approach on short receivers',
  );
});

test('hard downhill pace improves without missed transfers, impacts or player-relative assistance', async () => {
  const { createWorldspireTrack } =
    await import('../levels/worldspire/track/model.js');
  const { createWorldspireRuntime } =
    await import('../levels/worldspire/runtime.js');
  const { createDevices } = await import('../levels/worldspire/devices.js');
  const descent = createWorldspireTrack();
  const devices = createDevices(descent);
  const times = [];
  for (const difficulty of ['medium', 'hard']) {
    const runtime = createDeviceRuntime({
      track: descent,
      devices,
      motion: createWorldspireRuntime({ track: descent, presentation: false }),
    });
    const state = createVehicleState();
    const race = createRace(descent);
    const landings = new Set();
    runtime.reset({ state });
    try {
      for (let tick = 0; tick < 120 * 120 && !race.complete; tick++) {
        const options = { difficulty, devices, runtime, pace: 0.96 };
        const input = getRacerControl(state, descent, options);
        if (tick % 120 === 0) {
          for (const offset of [-1000, 1000])
            assert.deepEqual(
              getRacerControl(state, descent, {
                ...options,
                nearby: [{ ...state, distance: state.distance + offset }],
              }),
              input,
              'a distant player cannot change rival performance',
            );
        }
        const previous = state.distance;
        const events = runtime.advance(state, input, dt);
        runtime.update({});
        for (const event of events) {
          assert.notEqual(event.type, 'impact', 'clean downhill driving');
          assert.notEqual(event.type, 'jump-miss', 'no missed transfers');
          if (event.type === 'jump-transfer') {
            assert.equal(event.payload.outcome, 'landed');
            landings.add(event.payload.id);
          }
        }
        race.step(previous, state.distance, dt, events, {
          grounded: runtime.pose(1)?.grounded !== false,
        });
      }
      assert.equal(race.complete, true);
      assert.equal(race.valid, true);
      assert.equal(landings.size, descent.jumps.length);
      assert.ok(state.energy >= 0 && state.energy <= 100);
      times.push(race.history[0].duration);
    } finally {
      runtime.dispose();
    }
  }
  assert.ok(
    times[1] < times[0] * 0.95,
    `hard ${times[1]}s versus medium ${times[0]}s`,
  );
});

test('hard spends its own reserve regardless of player boost input and rolls back exactly', () => {
  const racers = createOrbitalRacers();
  racers.reset({ enabled: true, difficulty: 'hard' });
  step(racers, 24, { playerInput: { boost: false } });
  const independent = racers.serialize();
  assert.ok(
    independent.opponents.every((opponent) => opponent.boostSeconds > 2),
  );
  racers.reset({ enabled: true, difficulty: 'hard' });
  step(racers, 24, { playerInput: { boost: true } });
  assert.deepEqual(
    racers.serialize(),
    independent,
    'player boost input cannot grant or withhold rival performance',
  );
  step(racers, 6);
  const expected = racers.serialize();
  racers.restore(independent);
  step(racers, 6);
  assert.deepEqual(racers.serialize(), expected);
  assert.throws(
    () => racers.restore({ ...independent, difficulty: 'other' }),
    /mismatch/,
  );
  assert.deepEqual(racers.serialize(), expected);
  assert.throws(() => racers.reset({ difficulty: 'other' }), /difficulty/);
  racers.dispose();
});

for (const difficulty of ['easy', 'medium', 'hard']) {
  test(`${difficulty} AI receives and retains the same full strip boost as a player`, () => {
    const straight = {
      id: 'vector-parity',
      length: 1000,
      width: 24,
      sample: (distance) => ({
        position: new Vector3(0, 0, distance),
        tangent: new Vector3(0, 0, 1),
        right: new Vector3(1, 0, 0),
        up: new Vector3(0, 1, 0),
        curvature: 0,
        bank: 0,
      }),
    };
    const devices = [
      {
        id: 'strip',
        type: 'vector',
        distance: 70,
        lateral: 0,
        length: 54,
        width: 14,
      },
    ];
    const run = (ai) => {
      const runtime = createDeviceRuntime({ track: straight, devices });
      const state = { ...createVehicleState(), speed: 95, energy: 0 };
      runtime.reset({ state });
      let activations = 0,
        cancelled = 0,
        peak = 0;
      const speeds = [];
      while (state.distance < 150) {
        const input = ai
          ? getRacerControl(state, straight, { devices, difficulty, runtime })
          : { throttle: 1 };
        const events = runtime.advance(state, input, dt);
        runtime.update({});
        activations += events.filter(
          (event) => event.type === 'pickup-activate',
        ).length;
        cancelled += events.filter(
          (event) => event.type === 'pickup-cancel',
        ).length;
        peak = Math.max(peak, state.speed);
        speeds.push(state.speed);
      }
      runtime.dispose();
      return { speeds, peak, activations, cancelled };
    };
    const player = run(false),
      rival = run(true);
    assert.equal(rival.activations, 1);
    assert.equal(rival.cancelled, 0);
    assert.ok(
      rival.peak * 3.6 > 599,
      'AI reaches the full 600 km/h catapult target',
    );
    assert.deepEqual(
      rival.speeds,
      player.speeds,
      'AI controls never cancel or brake away the strip benefit',
    );
  });
}

test('owned field checkpoints restore silently in place without validation runtimes and reproduce future finishers', () => {
  let allocations = 0,
    resets = 0;
  const racers = createRacers({
    track,
    devices,
    createRuntime: () => {
      allocations++;
      const runtime = createRuntime();
      runtime.observePresentation({
        events() {},
        reset() {
          resets++;
        },
      });
      return runtime;
    },
  });
  try {
    racers.reset({ enabled: true });
    for (const [index, opponent] of racers.opponents.entries()) {
      opponent.state.distance = 2 * track.length - 25 - index;
      opponent.state.speed = 100;
      opponent.race.placeScenario(opponent.state.distance);
      opponent.race.history = [
        { duration: 60 + index, valid: true, rulesId: opponent.race.rulesId },
      ];
      opponent.race.lap = 2;
      opponent.race.elapsed = 60;
      opponent.race.valid = true;
    }
    const saved = racers.serialize(),
      references = racers.opponents.map((opponent) => opponent.state);
    resets = 0;
    const first = step(racers, 1, { presentation: false });
    const expected = racers.serialize();
    assert.equal(
      first.filter((event) => event.type === 'racer-complete').length,
      9,
    );
    racers.opponents[0].state.forecastOnly = true;
    racers.restore(saved, { trusted: true, presentation: false });
    assert.equal(
      allocations,
      9,
      'trusted live checkpoints allocate no validation actors',
    );
    assert.equal(resets, 0, 'forecasting never resets visible feedback');
    assert.deepEqual(racers.serialize(), saved);
    racers.opponents.forEach((opponent, index) =>
      assert.equal(
        opponent.state,
        references[index],
        'combat bindings keep the same state object',
      ),
    );
    assert.equal('forecastOnly' in racers.opponents[0].state, false);
    const second = step(racers, 1, { presentation: false });
    assert.deepEqual(second, first);
    assert.deepEqual(racers.serialize(), expected);
    racers.restore(saved);
    assert.equal(
      allocations,
      18,
      'public restore still validates through isolated runtimes',
    );
    const invalid = structuredClone(saved);
    invalid.opponents[0].state.speed = NaN;
    assert.throws(() => racers.restore(invalid), /finite/);
    assert.deepEqual(
      racers.serialize(),
      saved,
      'invalid public data remains atomic',
    );
    for (const [key, value] of [
      ['splits', 'invalid'],
      ['completedTime', '0'],
    ]) {
      const malformed = structuredClone(saved);
      malformed.opponents[0].race[key] = value;
      assert.throws(() => racers.restore(malformed), /mismatch/);
      assert.deepEqual(racers.serialize(), saved);
    }
    const legacy = structuredClone(saved);
    for (const opponent of legacy.opponents) {
      delete opponent.race.splits;
      delete opponent.race.completedTime;
    }
    racers.restore(legacy);
    assert.ok(
      racers.opponents.every(
        ({ race }) => race.splits.length === 0 && race.completedTime === 0,
      ),
    );
  } finally {
    racers.dispose();
  }
});

test('career flights and heats finish after one lap without shortening a subsequent Quick Race', () => {
  const racers = createOrbitalRacers();
  const context = playerWithTwoLaps();
  context.playerRace.history.pop();
  for (const enabled of [false, true]) {
    racers.reset({ enabled, singleLap: true });
    const result = racers.snapshot(context);
    assert.equal(result.playerFinished, true);
    assert.equal(result.results.standings.length, enabled ? 10 : 1);
    assert.deepEqual(result.results.playerLapTimes, [60]);
  }
  for (const enabled of [false, true]) {
    racers.reset({ enabled });
    assert.equal(racers.snapshot(context).playerFinished, false);
    assert.equal(racers.snapshot(context).laps, 2);
  }
  racers.dispose();
});
