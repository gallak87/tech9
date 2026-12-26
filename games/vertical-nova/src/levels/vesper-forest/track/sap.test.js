import test from 'node:test';
import assert from 'node:assert/strict';
import { createVesperTrack } from './model.js';
import { createVesperRoad } from './road.js';
import { sampleVesperSurface } from '../surface.js';

test('each dark flow covers only its own contact spans, up to both pale margins', (t) => {
  const track = createVesperTrack();
  const road = createVesperRoad({ track });
  t.after(() => road.dispose());
  const films = road.group.children.filter((mesh) => mesh.userData.sapFilm);
  assert.equal(films.length, track.sapZones.length);
  for (const zone of track.sapZones) {
    const mesh = films.find((mesh) => mesh.userData.sapZone === zone.id);
    const { roadCoord, bank } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    assert.equal(mesh.userData.collisionSolid, false);
    assert.ok(index.count > 0);
    let area = 0;
    for (let i = 0; i < index.count; i += 3) {
      const vertices = [0, 1, 2].map((j) => index.getX(i + j));
      const [a, b, c] = vertices.map((j) => {
        assert.ok(bank.getX(j) > -1e-5 && bank.getY(j) > -1e-5);
        return [roadCoord.getX(j), roadCoord.getY(j)];
      });
      const distance = (a[0] + b[0] + c[0]) / 3;
      const lateral = (a[1] + b[1] + c[1]) / 3;
      const sample = sampleVesperSurface(track, {
        distance,
        lateral,
        speed: 170,
      });
      assert.equal(sample.id, 'sap', 'resistance at ' + [distance, lateral]);
      assert.equal(sample.zone, zone.id);
      assert.ok(sample.drag > 0);
      assert.ok(sample.thrustScale < 1);
      area +=
        Math.abs(
          (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]),
        ) / 2;
    }
    // Integrated area in station/lateral coordinates catches omitted paint as
    // well as overpainting. This includes the tiny triangular tips of a flow.
    const expected = zone.spans.reduce(
      (sum, span) =>
        sum +
        (span.end - span.start) *
          (span.max - span.min + span.endMax - span.endMin) *
          0.5,
      0,
    );
    assert.ok(Math.abs(expected - area) < 0.01, [zone.id, expected, area]);
  }
});

test('the wider sap slows the ship only between its painted edges', () => {
  const track = createVesperTrack();
  const at = (distance, lateral) =>
    sampleVesperSurface(track, { distance, lateral, speed: 174 });
  assert.equal(at(692, -4.1).id, 'sap');
  assert.equal(at(692, -4).id, 'resin');
  for (const [s, min, max] of [
    [3140, -9.5, 2.5],
    [7425, -2.5, 9.5],
  ]) {
    assert.equal(at(s, min).id, 'resin');
    assert.equal(at(s, min + 0.01).id, 'sap');
    assert.equal(at(s, max - 0.01).id, 'sap');
    assert.equal(at(s, max).id, 'resin');
  }
  const { drag, thrustScale } = at(3140, 0);
  assert.ok(Math.abs(drag - 58) < 1e-8);
  assert.ok(Math.abs(thrustScale - 0.681) < 1e-8);
});

test('two opposing sap tongues leave a narrow apex and two abreast outside', () => {
  const track = createVesperTrack();
  const sample = (distance, lateral) =>
    sampleVesperSurface(track, { distance, lateral, speed: 170 });
  for (const [index, zone] of track.sapZones.entries()) {
    assert.ok(zone.resinHalfWidth >= 8);
    if (index) {
      assert.equal(Math.sign(zone.insideCenter), index === 1 ? -1 : 1);
      assert.ok(zone.insideHalfWidth >= 4);
      assert.ok(zone.insideHalfWidth < zone.resinHalfWidth);
      const middle = (zone.start + zone.end) * 0.5;
      assert.equal(sample(middle, 0).id, 'sap');
    }
    for (let s = zone.start; s <= zone.end; s += 0.5) {
      const lanes = [zone.resinCenter - 4, zone.resinCenter + 4];
      if (index) lanes.push(zone.insideCenter);
      for (const lateral of lanes) {
        const dry = sample(s, lateral);
        assert.equal(dry.id, 'resin');
        assert.equal(dry.drag, 0);
        assert.equal(dry.thrustScale, 1);
        assert.deepEqual(sample(s + track.length, lateral), dry);
      }
    }
  }
});
