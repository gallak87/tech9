import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMeridianBearing,
  buildMeridianGallery,
} from '@worldkit/environment/industrial';

test('observatory assemblies preserve the aperture and use finite positive local solids', () => {
  const parts = [];
  const emit = (finish, centre, dimensions, rotation = [0, 0, 0]) => {
    assert.ok(['stone', 'iron', 'alloy', 'warm'].includes(finish));
    for (const triple of [centre, dimensions, rotation]) {
      assert.equal(triple.length, 3);
      assert.ok(triple.every(Number.isFinite));
    }
    assert.ok(dimensions.every((n) => n > 0));
    parts.push({ finish, centre, dimensions });
  };
  buildMeridianBearing(emit);
  assert.ok(parts.length);
  for (const { centre, dimensions } of parts) {
    const radius = Math.hypot(centre[0], centre[1]);
    assert.ok(radius - Math.hypot(...dimensions) / 2 > 30);
  }
  parts.length = 0;
  buildMeridianGallery(emit, [62, 152, 91]);
  assert.ok(parts.some(({ centre }) => centre[1] > 150));
  assert.ok(parts.some(({ centre }) => centre[1] < -60));
  assert.ok(parts.some(({ finish }) => finish === 'warm'));
});
