import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createMagneticRuntime } from '../src/core/session-runtime.js';
import createOrbitalLevel from '../src/levels/orbital/index.js';
import { benchmark, evaluate } from './ai-benchmark.mjs';
import { runHeat } from './ai-benchmark/heat.mjs';

function sprint() {
  return {
    id: 'ai-sprint',
    name: 'AI sprint',
    width: 40,
    length: 600,
    finishDistance: 200,
    closed: false,
    sections: [{ id: 'straight', start: 0, end: 600 }],
    scenarios: {},
    jumps: [],
    checkpoints: [0, 100, 200].map((distance) => ({ distance })),
    sample(distance) {
      return {
        position: new Vector3(0, 0, distance),
        quaternion: new Quaternion(),
        right: new Vector3(1, 0, 0),
        up: new Vector3(0, 1, 0),
        tangent: new Vector3(0, 0, 1),
        curvature: 0,
        bank: 0,
      };
    },
  };
}
const fixture = {
  createTrack: sprint,
  racing: { createDevices: () => [] },
  createCollisionWorld: () => ({
    id: 'sprint',
    version: 1,
    rulesId: 'sprint',
    sweepHull: () => null,
    dispose() {},
  }),
};

test('validation drives the full physical grid and observes each pilot through their own finish', async () => {
  const level = createOrbitalLevel({ shape: false });
  const { pilots, laps, metres } = await runHeat(level, {
    mode: 'validation',
    difficulty: 'easy',
    maxSeconds: 140,
  });
  assert.equal(laps, 2);
  assert.equal(metres, 17760);
  assert.equal(pilots.length, 10);
  assert.ok(pilots.some((p) => p.id === 'player'));
  assert.ok(pilots.some((p) => p.racerContacts > 0));
  for (const pilot of pilots) {
    assert.ok(pilot.valid);
    assert.equal(pilot.landings, 4);
    assert.equal(pilot.crashes + pilot.misses + pilot.recoveries, 0);
  }
});

test('sprint timing stops at the finish and excludes the runout', async () => {
  for (const mode of ['calibration', 'validation']) {
    const heat = await runHeat(fixture, {
      mode,
      difficulty: 'hard',
      maxSeconds: 10,
    });
    assert.equal(heat.metres, 200);
    assert.equal(heat.laps, 1);
    assert.equal(heat.pilots.length, mode === 'calibration' ? 9 : 10);
    for (const pilot of heat.pilots) {
      assert.equal(pilot.valid, true);
      assert.deepEqual(pilot.lapTimes, [pilot.seconds]);
    }
  }
});

test('a recovered or impacted solo run cannot be used as a clean reference', async () => {
  const report = await benchmark(
    {
      ...fixture,
      createRuntime(context) {
        const motion = createMagneticRuntime(context);
        let first = true;
        return {
          ...motion,
          advance(...args) {
            const events = motion.advance(...args);
            if (first)
              events.push(
                { type: 'impact', payload: { response: 'crash' } },
                { type: 'jump-miss', payload: { id: 'test' } },
                {
                  type: 'jump-transfer',
                  payload: { id: 'test', outcome: 'recovered' },
                },
                { type: 'road-recovery', payload: { reason: 'test' } },
              );
            first = false;
            return events;
          },
        };
      },
    },
    { mode: 'calibration', maxSeconds: 10 },
  );
  assert.equal(report.reference.valid, true);
  assert.equal(report.reference.impacts, 1);
  assert.equal(report.reference.crashes, 1);
  assert.equal(report.reference.misses, 1);
  assert.equal(report.reference.recoveries, 2);
  assert.ok(
    report.failures.some((message) => message.includes('Solo Kestrel')),
  );
  assert.ok(report.calibration.every((h) => h.gapPercent === null));
  assert.equal(report.validation, undefined);
});

test('timeouts remain visible, and non-standard races and unsafe bounds are refused', async () => {
  const report = await benchmark(fixture, {
    mode: 'validation',
    maxSeconds: 1,
  });
  assert.equal(report.reference, undefined);
  assert.equal(report.failures.length, 30);
  assert.ok(report.failures.every((message) => message.includes('timed out')));
  assert.ok(
    report.validation.every((h) => !h.fastest && h.rookSeconds === null),
  );
  await assert.rejects(
    benchmark(fixture, { maxSeconds: Infinity }),
    /max-seconds/,
  );
  await assert.rejects(benchmark(fixture, { mode: 'other' }), /--mode/);
  await assert.rejects(benchmark({ ...fixture, freestyle: true }), /standard/);
  await assert.rejects(
    benchmark(
      { ...fixture, createCollisionWorld: undefined },
      { mode: 'validation' },
    ),
    /collision world/,
  );
});

test('calibration checks inclusive pace bands and every rival, independently of validation traffic', () => {
  const pilot = (id, seconds) => ({ id, seconds, valid: true });
  const heat = (difficulty, rook, pike) => ({
    difficulty,
    pilots: [pilot('rook', rook), pilot('pike', pike)],
  });
  const report = {
    reference: pilot('player', 100),
    calibration: [
      heat('easy', 119, 115),
      heat('medium', 104, 103),
      heat('hard', 100, 99),
    ],
    validation: [heat('easy', 180, 120), heat('medium', 190, 121)],
  };
  assert.deepEqual(evaluate(report), []);
  assert.equal(report.calibration[0].fastest.id, 'pike');
  report.calibration[2] = heat('hard', 99, 103);
  report.validation[0].pilots[1].valid = false;
  const failures = evaluate(report);
  assert.ok(failures.some((message) => message.includes('outside')));
  assert.ok(
    failures.some((message) => message.includes('pike did not improve')),
  );
  assert.ok(failures.some((message) => message.includes('invalid lap')));
});
