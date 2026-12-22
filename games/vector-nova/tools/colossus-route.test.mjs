import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createColossusRoad } from '../src/levels/colossus/track/road.js';
import { collectRoadSurfaces } from '../src/pickups/device-mount.js';
import {
  EJECTOR_RULES,
  ejectorPose,
} from '../src/levels/colossus/mechanics.js';
import { createColossusTrack } from '../src/levels/colossus/track/model.js';

const track = createColossusTrack();
const pitchAt = (s) => (Math.asin(track.sample(s).tangent.y) * 180) / Math.PI;
const pitchRateAt = (s) => (pitchAt(s + 2) - pitchAt(s - 2)) / 4;
const returnStart = track.sections.find((s) => s.id === 'rise').start;

test('supported vertical transitions stay broad while the major dive and ascent remain steep', () => {
  let maximumRate = 0,
    returnRate = 0,
    steepDive = 0,
    maximumClimb = 0;
  for (let s = 0; s < track.length; s += 2) {
    // The virtual curve through a transfer is an airborne projection, not steel.
    if (track.isGap(s - 3) || track.isGap(s + 3)) continue;
    const pitch = pitchAt(s),
      rate = Math.abs(pitchRateAt(s));
    maximumRate = Math.max(maximumRate, rate);
    if (s >= returnStart) returnRate = Math.max(returnRate, rate);
    if (pitch < -30) steepDive += 2;
    maximumClimb = Math.max(maximumClimb, pitch);
  }
  assert.ok(maximumRate < 0.44, `supported pitch change ${maximumRate} deg/m`);
  assert.ok(returnRate < 0.44, `upper works pitch change ${returnRate} deg/m`);
  assert.ok(steepDive > 220, 'retain a sustained steep discharge dive');
  assert.ok(
    maximumClimb > 38,
    'retain the large climb through the upper works',
  );
});

test('the full-width shoulders have no short bank-induced pitch kicks', () => {
  // A smooth centreline alone misses the sharp humps made by changing bank
  // across a 72 m sheet. Survey both racing shoulders and the physical edges.
  const pitch = (v) => (Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180) / Math.PI;
  for (const lateral of [-36, -30, 30, 36]) {
    let maximumRate = 0,
      maximumStation = 0;
    for (let s = 0; s < track.length; s += 1) {
      if (track.isGap(s - 3) || track.isGap(s + 3)) continue;
      const a = track.surfacePoint(s - 2, lateral),
        b = track.surfacePoint(s, lateral),
        c = track.surfacePoint(s + 2, lateral),
        before = b.clone().sub(a),
        after = c.clone().sub(b),
        rate =
          Math.abs(pitch(after) - pitch(before)) /
          ((before.length() + after.length()) / 2);
      if (rate > maximumRate) {
        maximumRate = rate;
        maximumStation = s;
      }
    }
    assert.ok(
      maximumRate < 1.5,
      `shoulder ${lateral} pitch change ${maximumRate} deg/m at ${maximumStation} m`,
    );
  }
});

test('the two powerhouse climbs leave a flat ejector shelf before the double apex', () => {
  const climb = (a, b) =>
    Array.from({ length: b - a }, (_, i) => pitchAt(a + i));
  assert.ok(Math.max(...climb(7645, 8110)) > 45);
  assert.ok(Math.max(...climb(8750, 9100)) > 35);
  assert.ok(climb(8650, 8710).every((p) => Math.abs(p) < 0.01));
  assert.ok(Math.min(...climb(9100, 9350)) < -10);
  assert.ok(Math.max(...climb(9350, 9530)) > 10);
});

test('both level launches face the visible receiver and leave room for boosted flight', () => {
  const transfers = [
    ['die-transfer', 200, 34, 440],
    ['gantry-flight', 350, 95, 730],
  ];
  assert.equal(track.jumps.length, transfers.length);
  for (const [id, span, drop, runout] of transfers) {
    const { takeoff, landingStart, landingEnd } = track.jumps.find(
      (j) => j.id === id,
    );
    const lip = track.sample(takeoff - 1),
      deck = track.sample(landingStart + 1);
    const gap = deck.position.clone().sub(lip.position);
    assert.ok(Math.abs(gap.dot(lip.tangent) - span - 2) < 0.02);
    assert.ok(Math.abs(gap.y + drop) < 0.02);
    assert.ok(Math.abs(gap.dot(lip.right)) < 0.01);
    assert.ok(Math.abs(landingEnd - landingStart - runout) < 0.001);
    assert.ok(lip.tangent.dot(deck.tangent) > 0.99999);
    assert.ok(lip.up.y > 0.99999 && deck.up.y > 0.99999);
  }
});

test('rigid ejector heads clear the rendered steel across their complete stroke', () => {
  const road = createColossusRoad({ track, shape: true });
  const clip = (polygon, axis, limit, side) => {
    const result = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length],
        da = (a[axis] - limit) * side,
        db = (b[axis] - limit) * side;
      if (da <= 0) result.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0))
        result.push(a.clone().lerp(b, da / (da - db)));
    }
    return result;
  };
  try {
    const surfaces = collectRoadSurfaces(road.group);
    for (const e of track.ejectors) {
      const f = track.sample(e.distance),
        inverse = f.quaternion.clone().invert(),
        stroke = [EJECTOR_RULES.parked, EJECTOR_RULES.extended].map(
          (x) => x * e.side,
        ),
        footprint = [
          ['x', Math.min(...stroke) - e.width / 2, -1],
          ['x', Math.max(...stroke) + e.width / 2, 1],
          ['z', -e.depth / 2, -1],
          ['z', e.depth / 2, 1],
        ];
      let highest = -Infinity;
      for (const mesh of surfaces) {
        const g = mesh.geometry,
          p = g.attributes.position,
          c = g.attributes.roadCoord;
        for (let i = 0; i < g.index.count; i += 3) {
          const ids = [0, 1, 2].map((j) => g.index.getX(i + j)),
            distances = ids.map((j) => c.getX(j));
          if (
            Math.min(...distances) > e.distance + 64 ||
            Math.max(...distances) < e.distance - 64
          )
            continue;
          let polygon = ids.map((j) =>
            new Vector3()
              .fromBufferAttribute(p, j)
              .applyMatrix4(mesh.matrixWorld)
              .sub(f.position)
              .applyQuaternion(inverse),
          );
          for (const edge of footprint) polygon = clip(polygon, ...edge);
          for (const point of polygon) highest = Math.max(highest, point.y);
        }
      }
      const bottom =
        ejectorPose(track, e, -e.phaseOffset)
          .position.sub(f.position)
          .dot(f.up) -
        e.height / 2;
      assert.ok(Number.isFinite(highest), e.id + ' crosses the working bed');
      assert.ok(
        bottom - highest > 0.1,
        e.id + ' must not scrape or jam on the curved steel during its stroke',
      );
    }
  } finally {
    road.dispose();
  }
});
