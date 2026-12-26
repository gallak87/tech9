import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { crossedHazard, hazardAtPanel } from './hazards.js';
import { createHazards } from './track/hazards.js';
import { createNarrowsTrack } from './track/model.js';

const track = createNarrowsTrack();
const stations = [
  ['viaduct', track.landmarks.tower + 300, true, 1],
  ['junction', track.landmarks.dragon + 510, false, -1],
];

test('each panel forecasts one blocked half on one deck, swapping every lap', () => {
  assert.equal(hazardAtPanel(track, 'train', 0), null);
  assert.equal(hazardAtPanel(track, 'return', 0), null);
  for (const [panelId, station, ceiling, side] of stations) {
    const panel = track.panels.find((p) => p.id === panelId);
    for (const lap of [0, 1, 2]) {
      const start = lap * track.length;
      const gate = hazardAtPanel(track, panelId, start + panel.start);
      assert.equal(gate.distance, station);
      assert.equal(gate.upper, lap % 2 ? !ceiling : ceiling);
      assert.equal(gate.side, side);
      const d = start + station;
      const state = { distance: d, lateral: side * 9 };
      assert.deepEqual(crossedHazard(track, d - 3, state, gate.upper), gate);
      assert.equal(crossedHazard(track, d - 3, state, !gate.upper), null);
      state.lateral *= -1;
      assert.equal(crossedHazard(track, d - 3, state, gate.upper), null);
    }
  }
});

test('fast crossings test the hull at the curtain exactly once', () => {
  const gate = hazardAtPanel(track, 'viaduct', 0);
  const d = gate.distance;
  const state = { distance: d + 1, lateral: -2.5 };
  const cross = (from, lateral) =>
    crossedHazard(track, from, state, gate.upper, lateral);
  assert.deepEqual(cross(d - 1, -1.8), gate);
  assert.equal(cross(d), null);
  assert.equal(cross(d + 1), null);
  assert.equal(cross(d + 2), null);
  assert.equal(cross(d - 2), null);
  state.heading = 0.18;
  assert.deepEqual(cross(d - 2), gate);
  state.distance = d - 0.01;
  assert.equal(cross(d - 2), null);
});

test('live emitters follow the forecast deck on either lap and freeze in reduced motion', () => {
  const { group, update, dispose } = createHazards(track);
  try {
    for (const distance of [-12, track.length, track.length * 2]) {
      update({ state: { distance }, time: 5 });
      const gates = group.children.filter((part) => part.visible);
      assert.equal(gates.length, 2);
      for (const [panelId] of stations) {
        const gate = hazardAtPanel(track, panelId, distance);
        const road = track.forSurface(gate.upper ? 'ceiling' : null);
        const f = road.sample(gate.distance);
        const part = gates.find((part) => part.name.startsWith(gate.id));
        const [mast, field] = part.children;
        assert.ok(mast.position.distanceTo(f.position) < 1e-6);
        const up = new Vector3(0, 1, 0).applyQuaternion(mast.quaternion);
        assert.ok(up.dot(f.up) > 0.999);
        assert.ok(
          field.geometry.attributes.position.array.every(Number.isFinite),
        );
        assert.equal(field.material.uniforms.clock.value, 5);
      }
    }
    update({
      state: { distance: 0 },
      time: 6,
      settings: { reducedMotion: true, quality: 'low' },
    });
    const { uniforms } = group.children[0].children[1].material;
    assert.equal(uniforms.clock.value, 0);
    assert.equal(uniforms.low.value, true);
  } finally {
    dispose();
  }
  assert.equal(group.children.length, 0);
});
