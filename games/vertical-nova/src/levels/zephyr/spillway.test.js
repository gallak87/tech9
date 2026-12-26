import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { createSimulationWorld } from '../../core/simulation.js';
import { createSpillway } from './environment/spillway.js';
import { SPILLWAY, spillOpening, waterContact } from './spillway.js';
import createLevel from './index.js';

const level = createLevel();
const track = level.createTrack();
const jump = track.jumps[1];
const pace = getVehiclePace('kestrel', track.pace);
const dt = 1 / 120;
const near = (value, expected, tolerance) =>
  assert.ok(
    Math.abs(value - expected) < tolerance,
    `${value} vs ${expected} ±${tolerance}`,
  );

test('True slot edges and two-wide dry arch are unchanged on Low, pause and Reduced Motion', (t) => {
  const { group, update, dispose } = createSpillway(track);
  t.after(dispose);
  const needle = group.getObjectByName('Zephyr / one second lead');
  const sheets = group.getObjectsByProperty(
    'name',
    'Zephyr / cut silver discharge',
  );
  assert.equal(sheets.length, 2);
  const frames = [{ quality: 'high' }, { quality: 'low', reducedMotion: true }];
  for (const time of [0, 2, 5, 7, 10, 11, 58]) {
    for (const settings of frames) {
      update({ time, settings });
      near(needle.position.x, spillOpening(time, SPILLWAY.signalHeight), 1e-7);
      for (const [i, sheet] of sheets.entries()) {
        const { position, uv } = sheet.geometry.attributes;
        for (let j = 0; j < position.count; j++) {
          if (uv.getX(j) !== 1 - i) continue;
          const height = position.getY(j);
          near(
            position.getX(j),
            spillOpening(time, height) + (i - 0.5) * SPILLWAY.opening,
            0.001,
          );
        }
      }
      for (const lateral of [11, 21]) {
        assert.equal(waterContact(true, lateral, -12, 2.25, time).loss, 0);
      }
    }
  }
});

test('The outside arch travels farther around both turns, keeping two parallel lanes', () => {
  function pathLength(lateral) {
    let length = 0;
    for (const [a, b] of [
      [6550, jump.takeoff],
      [8300, 8880],
    ]) {
      let prev = track.sampleSurface(a, lateral).position;
      for (let s = a + 1; s <= b; s++) {
        const p = track.sampleSurface(s, lateral).position;
        length += p.distanceTo(prev);
        prev = p;
      }
    }
    return length;
  }
  const middle = pathLength(-10);
  assert.ok(pathLength(11) > middle + 25);
  near((pathLength(16) - middle) / pace.cruiseSpeed, 0.2, 0.03);
  assert.ok(pathLength(21) > pathLength(11));
});

test('Native choir contacts scale to hull exposure, clear the slow catch and restore in flight', async (t) => {
  const world = await createSimulationWorld(level, { track });
  const { dynamics } = world;
  const pilots = [true, false].map((presentation) => ({
    runtime: level.createRuntime({ ...world, presentation }),
    state: null,
    events: [],
  }));
  t.after(() => {
    pilots.forEach((p) => p.runtime.dispose());
    world.dispose();
  });
  const launch = (speed, lanes, time) => {
    dynamics.reset();
    pilots.forEach((pilot, i) => {
      pilot.events = [];
      pilot.state = {
        ...createVehicleState(),
        speed,
        lateral: lanes[i],
        time,
        distance: jump.takeoff - 0.8,
      };
      pilot.runtime.reset({ state: pilot.state });
    });
  };
  const fly = (ticks, boost = false) => {
    for (let i = 0; i < ticks; i++) {
      for (const p of pilots)
        p.runtime.beginAdvance(p.state, { throttle: 1, boost }, dt);
      dynamics.step(dt);
      for (const p of pilots)
        p.events.push(...p.runtime.finishAdvance(p.state));
    }
  };
  function landed(p) {
    const hit = p.events.filter((e) => e.type === 'zephyr-crossing');
    assert.equal(hit.length, 1);
    assert.ok(
      p.events.some(
        (e) => e.type === 'jump-transfer' && e.payload.outcome === 'landed',
      ),
    );
    assert.ok(
      !p.events.some((e) =>
        ['impact', 'jump-miss', 'road-recovery'].includes(e.type),
      ),
    );
    return hit[0].payload;
  }
  // Two active ships share one world and reach the same receiver on the dry line.
  launch(pace.cruiseSpeed, [11, 21], 35);
  fly(358);
  pilots.forEach((p, i) => {
    assert.equal(landed(p).exposure, 0);
    near(p.state.lateral, [11, 21][i], 0.04);
  });
  assert.equal(track.zephyrPresentation.wetStart, null);
  // Save after launch, before either wing enters the curtain.
  launch(pace.cruiseSpeed, [0, -9], 0);
  fly(99);
  const capture = () =>
    pilots.map((p) => ({
      events: [...p.events],
      state: { ...p.state },
      motion: p.runtime.snapshot(),
    }));
  const seed = capture(),
    engine = dynamics.snapshot();
  fly(259);
  const after = capture();
  assert.equal(landed(pilots[0]).loss, 20);
  const partial = landed(pilots[1]);
  assert.ok(partial.exposure > 0.1 && partial.exposure < 0.9);
  near(partial.loss, partial.exposure * 20, 1e-6);
  assert.equal(track.zephyrPresentation.exposure, 1);
  assert.ok(pilots[0].state.speed < pilots[1].state.speed - 5);
  pilots.forEach((p, i) => {
    Object.assign(p.state, seed[i].state);
    p.events = seed[i].events;
    p.runtime.restore(seed[i].motion);
  });
  dynamics.restore(engine);
  fly(259);
  assert.deepEqual(capture(), after);
  launch(pace.cruiseSpeed * 0.7, [0, 12], 0);
  fly(358);
  assert.equal(landed(pilots[0]).loss, 20);
  assert.equal(landed(pilots[1]).loss, 0);
  assert.ok(pilots[0].state.distance > jump.landingStart + 30);
  for (const boost of [false, true]) {
    for (const time of [0, 3, 7, 9]) {
      const aim = spillOpening(time, SPILLWAY.signalHeight);
      launch(boost ? pace.boostSpeed : pace.cruiseSpeed, [aim, 15], time);
      fly(358, boost);
      const hit = landed(pilots[0]);
      near(hit.opening, aim, 0.55);
      assert.equal(hit.exposure, 0);
      assert.equal(landed(pilots[1]).exposure, 0);
    }
  }
});
