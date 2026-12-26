import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreightTrain } from './farms.js';

// A straight, single-engine stretch exposes the actual submitted transforms
// without loading the renderer, a GLB, or a full circuit.
function sampleTrain() {
  let positions;
  const train = createFreightTrain(
    {
      submit(name, matrix) {
        positions.push([name, matrix.elements[12]]);
      },
    },
    {
      atGrid: 0,
      length: 2200,
      pose(s, p) {
        p.set(s, 0, 0);
      },
    },
    {},
  );
  return (mode, now, time = 0, extra = {}) => {
    positions = [];
    train({ mode, time, ...extra }, now);
    assert.equal(positions[0][0], 'Engine');
    assert.equal(positions[1][0], 'Wagon');
    return positions.slice(0, 2).map(([, x]) => x);
  };
}

function travels(a, b, seconds) {
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs(b[i] - a[i] - 32 * seconds) < 1e-7);
  }
}

test('Tornado Alley freight moves on the grid and keeps its phase through countdown and green', () => {
  const train = sampleTrain();
  const initial = train('title', 10, 0, { reset: true });
  const staged = train('title', 10.05);
  travels(initial, staged, 0.05);
  const start = train('countdown', 10.06, 0, { reset: true });
  travels(staged, start, 0);
  for (let i = 1; i <= 180; i++) train('countdown', 10.06 + i / 60);
  const green = train('racing', 13.08, 0.02);
  travels(start, green, 3.02);
  travels(green, train('racing', 15, 0.52), 0.5);
});

test('Tornado Alley freight respects pause, suspension gaps, recovery, scenario resets and reduced motion', () => {
  const train = sampleTrain();
  const start = train('countdown', 0);
  const staged = train('countdown', 0.04);
  travels(start, staged, 0.04);
  travels(staged, train('paused', 1), 0);
  travels(staged, train('countdown', 31), 0);
  // While suspended the game sends no frames. Its ambient step is bounded.
  const next = train('countdown', 121);
  travels(staged, next, 0.1);
  const racing = train('racing', 122, 1);
  travels(next, racing, 1);
  for (const mode of ['paused', 'fly', 'inspection', 'overview']) {
    travels(racing, train(mode, 180, 1), 0);
  }
  travels(
    racing,
    train('racing', 200, 1, { reset: true, state: { resetCount: 1 } }),
    0,
  );
  travels(start, train('racing', 202, 0, { reset: true }), 0);
  for (const mode of ['title', 'countdown', 'racing']) {
    travels(start, train(mode, 230, 4, { reducedMotion: true }), 0);
  }
});
