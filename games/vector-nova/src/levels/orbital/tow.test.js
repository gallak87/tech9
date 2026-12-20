import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderLib, UniformsUtils } from 'three';
import { createVehicleState } from '../../physics/index.js';
import { createRapierWorld } from '../../physics/rapier-world.js';
import { withMagneticBoundaries } from '../../physics/magnetic-boundaries.js';
import { createOrbitalCollisionWorld } from './collision.js';
import { createOrbitalRuntime } from './runtime.js';
import { createLevel2Track } from './track/model.js';
import { createMovingLattice } from './track/moving-lattice.js';
import {
  towAcceleration,
  towAt,
  towRules,
  wavePeriod,
  wavePhase,
} from './tow.js';

const track = createLevel2Track();
const throttle = { throttle: 1, steer: 0, brake: 0 };
const dt = 1 / 120;

test('clamps release once on the racing clock, including retry but excluding practice starts', (t) => {
  const runtime = createOrbitalRuntime({ track });
  t.after(() => runtime.dispose());
  for (const distance of [0, track.tows[0].start, 0]) {
    const state = { ...createVehicleState(), distance };
    runtime.reset({ state });
    runtime.stageCountdown(state, -0.5);
    assert.equal(runtime.readFrame().countdownPhase, -0.5);
    assert.equal(state.time, 0);
    runtime.stageCountdown(state, 0);
    const releases = [];
    for (let i = 0; i < 70; i++)
      for (const event of runtime.advance(state, throttle, dt))
        if (event.type === 'orbital-release') releases.push(state.time);
    assert.equal(releases.length, distance === 0 ? 1 : 0);
    if (distance === 0)
      assert.ok(releases[0] > 0.3 && releases[0] <= 0.3 + dt + 1e-8);
  }
});

test('the strongest tow follows the visible opening front, even on later laps and after a seek', (t) => {
  const lattice = createMovingLattice(track);
  const deck = new MeshStandardMaterial();
  t.after(() => deck.dispose());
  lattice.bind(deck, 'road', { roadNeon: true });
  const shader = {
    ...ShaderLib.standard,
    uniforms: UniformsUtils.clone(ShaderLib.standard.uniforms),
  };
  deck.onBeforeCompile(shader, null);
  const {
    orbitalTowPhase: cue,
    orbitalLatticePhase: shutter,
    orbitalTowLanes,
  } = shader.uniforms;
  assert.deepEqual(
    orbitalTowLanes.value.map((v) => v.toArray()),
    track.tows.map(({ start, end, lateral }) => [start, end, lateral]),
  );
  const period = wavePeriod(track.length);
  const speed = 180;
  for (const lane of track.tows) {
    const distance = track.length + lane.start + 48;
    const time = (distance - towRules.origin - towRules.lead) / towRules.speed;
    const state = { speed, distance, time, lateral: lane.lateral };
    assert.equal(towAt(track, state), lane);
    assert.equal(towAt(track, { ...state, lateral: 0 }), null);
    assert.equal(towAt(track, { ...state, speed: 0 }), null);
    assert.equal(towAt(track, { ...state, distance: lane.end }), null);
    assert.equal(
      towAcceleration(track, state),
      towRules.pull + towRules.crestPull,
    );
    assert.equal(
      towAcceleration(track, { ...state, distance: distance + period / 2 }),
      towRules.pull,
    );
    lattice.update({ mode: 'racing', time, reset: true });
    assert.equal(cue.value, wavePhase(period, time));
    assert.equal(shutter.value, cue.value);
    const held = shutter.value;
    lattice.update({ mode: 'paused', time: time + 0.1 });
    assert.equal(cue.value, held);
    lattice.update({
      mode: 'racing',
      time: time + 0.1,
      settings: { reducedMotion: true },
    });
    assert.notEqual(cue.value, held);
    assert.equal(shutter.value, held);
  }
});

test('native tractor force is optional, never launches a ship, and restores without a second catch', async (t) => {
  const collisionWorld = createOrbitalCollisionWorld({ track });
  const dynamics = await createRapierWorld({
    collisionWorld: withMagneticBoundaries(track, collisionWorld),
  });
  const runtime = createOrbitalRuntime({ track, collisionWorld, dynamics });
  t.after(() => {
    runtime.dispose();
    dynamics.dispose();
    collisionWorld.dispose();
  });
  function restart(lane, lateral, time = 0) {
    const state = {
      ...createVehicleState(),
      speed: 175,
      time,
      distance: lane.end - 8,
      lateral,
    };
    dynamics.reset();
    runtime.reset({ state });
    return state;
  }
  function step(state) {
    runtime.beginAdvance(state, throttle, dt);
    dynamics.step(dt);
    return runtime
      .finishAdvance(state)
      .filter((event) => event.type === 'orbital-tow')
      .map(({ payload }) => payload.active);
  }
  for (const lane of track.tows) {
    assert.deepEqual(step(restart(lane, 0)), []);
    const peak =
      (lane.end - 8 - towRules.origin - towRules.lead) / towRules.speed;
    const trough = peak + wavePeriod(track.length) / (2 * towRules.speed);
    const weak = restart(lane, lane.lateral, trough);
    assert.deepEqual(step(weak), [true]);
    const state = restart(lane, lane.lateral, peak);
    assert.deepEqual(step(state), [true]);
    const extra = (state.speed - weak.speed) / dt;
    assert.ok(Math.abs(extra - towRules.crestPull) < 0.01);
    assert.equal(runtime.pose(1).grounded, true);
    assert.equal(runtime.readFrame().tow, lane.id);
    const saved = structuredClone({
      state,
      motion: runtime.snapshot(),
      world: dynamics.snapshot(),
    });
    assert.throws(() => runtime.restore({ ...saved.motion, tow: 'bad' }));
    const leave = () => ({
      transitions: Array.from({ length: 12 }, () => step(state)).flat(),
      state: { ...state },
    });
    const first = leave();
    assert.deepEqual(first.transitions, [false]);
    Object.assign(state, saved.state);
    runtime.restore(saved.motion);
    dynamics.restore(saved.world);
    assert.deepEqual(leave(), first);
    const hop = restart(lane, lane.lateral);
    assert.deepEqual(step(hop), [true]);
    assert.equal(runtime.jump(hop), true);
    assert.deepEqual(step(hop), [false]);
    assert.equal(runtime.readFrame().tow, null);
  }
});
