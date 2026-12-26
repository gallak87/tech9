import assert from 'node:assert/strict';
import test from 'node:test';
import { HELION_AI_RULES, createHelionHazardPlanner } from './avoidance.js';
import { sampleHelionThermal } from './thermal.js';

const trackAt = () => ({
  length: 5000,
  jumps: [{ optional: true, takeoff: 2000, landingStart: 2080 }],
  thermalZones: [
    { id: 'furnace', kind: 'furnace', start: 400, end: 460, phase: 0 },
    { id: 'sweep', kind: 'flare', start: 1000, end: 1140, phase: 0 },
    { id: 'detour', kind: 'flare', start: 1980, end: 2160, phase: 0 },
  ],
  sample: () => {
    throw new Error('Thermal planning must not query road geometry');
  },
});
const stateAt = (overrides = {}) => ({
  distance: 800,
  lateral: 4,
  speed: 100,
  time: 1,
  ...overrides,
});

test('future active flare crossings select real shelter before the fire reaches them', () => {
  const plan = createHelionHazardPlanner(trackAt());
  assert.deepEqual(plan(stateAt()), { lane: HELION_AI_RULES.shelteredLane });
  assert.equal(plan(stateAt({ speed: 20 })), null);
  assert.equal(plan(stateAt({ time: 10 })), null);
  assert.deepEqual(plan(stateAt({ time: -13 })), plan(stateAt()));
  assert.deepEqual(plan(stateAt({ distance: 5800 })), plan(stateAt()));
});

test('learned lead anticipates an occluded sweep and uses its actual thermal phase', () => {
  const track = trackAt();
  const plan = createHelionHazardPlanner(track);
  const distant = stateAt({ distance: 690 });
  const arrival = distant.time + (1000 - distant.distance) / distant.speed;
  const learned = { hazardLead: 0.9 };
  assert.equal(plan(distant), null);
  assert.deepEqual(plan(distant, learned), {
    lane: HELION_AI_RULES.shelteredLane,
  });
  assert.ok(
    sampleHelionThermal(track, 1000, distant.lateral, arrival).contactStrength >
      0,
  );
  assert.equal(
    sampleHelionThermal(track, 1000, HELION_AI_RULES.shelteredLane, arrival)
      .contactStrength,
    0,
  );
  assert.equal(plan({ ...distant, time: 9 }, learned), null);
});

test('two sheltered lanes stay clear of the fixed furnace and leave room for Wraith', () => {
  const track = trackAt();
  const plan = createHelionHazardPlanner(track);
  const lanes = ['rook', 'latch', 'wraith'].map((chassisId) => {
    const { lane } = plan(
      stateAt({ chassisId, distance: 420, speed: 50, time: 4 }),
    );
    const sample = sampleHelionThermal(track, 420, lane, 4);
    assert.ok(sample.sheltered);
    assert.equal(sample.exposure, 0);
    return lane;
  });
  assert.ok(Math.abs(lanes[0] - lanes[1]) > 6);
  assert.ok(lanes[2] + 4 < -8 && lanes[2] - 4 > -28);
});

test('optional vault guidance commits to the chosen side and always grounds the pursuit', () => {
  const track = trackAt();
  const plan = createHelionHazardPlanner(track);
  const pursuit = createHelionHazardPlanner({ ...track, pursuitPath: {} });
  for (const distance of [1530, 1800, 1999, 2084]) {
    const left = stateAt({ distance, lateral: 7, time: 4 });
    assert.deepEqual(plan(left), { lane: HELION_AI_RULES.launchLane });
    assert.ok(plan({ ...left, lateral: -7 }).lane < -8);
    assert.ok(pursuit(left).lane < -8);
  }
});

test('a chosen sheltered line stays authoritative through the end of the active strip', () => {
  const plan = createHelionHazardPlanner(trackAt());
  const state = stateAt({ distance: 1139, lateral: -10, time: 5 });
  const before = structuredClone(state);
  assert.deepEqual(plan(state), { lane: HELION_AI_RULES.shelteredLane });
  assert.equal(plan({ ...state, distance: 1145 }), null);
  assert.deepEqual(state, before);
});
