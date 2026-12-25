import assert from 'node:assert/strict';
import test from 'node:test';
import { createTornadoTrack } from './track/model.js';
import { VEHICLE_HULL } from '../../physics/hull.js';
import { RESPONSE } from './hazard-contact.js';
import { createPrairie } from './environment/index.js';
import { createDevices } from './devices.js';
import { gapLane, hazardZones, sampleDebris, sampleVortex } from './hazards.js';

const track = createTornadoTrack();
const zones = hazardZones(track);
const funnels = zones.filter((zone) => zone.kind === 'vortex');
const spillway = zones.find((zone) => zone.kind === 'debris');

test('storms leave launches, receivers, rolls and pickups unobstructed', () => {
  const devices = createDevices(track);
  for (const zone of zones) {
    const margin = zone.halfLength ?? 20;
    const start = zone.distance - margin;
    const end = zone.distance + margin;
    for (const jump of track.jumps)
      assert.ok(
        end < jump.takeoff - jump.launchAlignment || start > jump.landingEnd,
      );
    for (const d of devices)
      assert.ok(
        end < d.distance - d.length / 2 || start > d.distance + d.length / 2,
      );
    for (let s = start; s <= end; s += 5)
      assert.equal(track.sampleSurface(s), null);
  }
});

test('staggered singles and pairs leave room to weave along each bend', () => {
  const freight = funnels.filter((zone) => zone.id.startsWith('freight-'));
  const ridge = funnels.filter((zone) => zone.id.startsWith('ridge-'));
  const count = (rows) => rows.reduce((total, row) => total + row.count, 0);
  assert.equal(count(freight), 9);
  assert.equal(count(ridge), 14);
  assert.equal(funnels.at(-1).count, 2);
  assert.equal(count(funnels), 25);
  for (const section of [freight, ridge]) {
    assert.deepEqual(new Set(section.map((row) => row.count)), new Set([1, 2]));
  }
  assert.ok(freight.at(-1).distance - freight[0].distance >= 452);
  assert.equal(ridge.at(-1).distance - ridge[0].distance, 1000);
  assert.equal(spillway.halfLength * 2, 775);
  assert.equal(funnels.at(-1).distance, spillway.distance);
  for (let i = 1; i < funnels.length; i++)
    assert.ok(funnels[i].distance - funnels[i - 1].distance >= 85);

  const limit = track.width / 2 - VEHICLE_HULL.halfWidth;
  for (let i = 0; i < 90; i++) {
    const time = i / 8;
    for (const row of funnels) {
      const firstLane = gapLane(row, time, 1);
      const returnLane = gapLane(row, time, 2);
      assert.ok(Math.abs(firstLane + returnLane) <= 1.3);
      let clearance = Infinity;
      for (const lap of [1, 2]) {
        const center = gapLane(row, time, lap);
        const cores = Array.from({ length: row.count }, (_, j) =>
          sampleVortex(row, time, lap, j),
        );
        const radius = cores[0].core + RESPONSE.coreOverlap;
        // Leave at least half the usable road open at any one station.
        assert.ok(radius * row.count < limit / 2);
        const room = Math.min(
          ...cores.map((v) => Math.abs(v.lateral - center) - radius),
        );
        assert.ok(room > 3.5 && room < clearance);
        clearance = room;
        for (const v of cores) {
          assert.equal(Math.sign(v.lateral - center), v.spin);
          assert.ok(Math.abs(v.lateral) < limit);
        }
      }
    }
    // Each section catches the center line and both rails at different
    // stations. Driving the openings works on both mirrored layouts.
    for (const section of [freight, ridge]) {
      for (const lap of [1, 2]) {
        const cores = section.flatMap((row) =>
          Array.from({ length: row.count }, (_, j) =>
            sampleVortex(row, time, lap, j),
          ),
        );
        for (const lane of [-limit, 0, limit])
          assert.ok(
            cores.some(
              (v) =>
                Math.abs(v.lateral - lane) <= v.core + RESPONSE.coreOverlap,
            ),
          );
      }
    }
  }
});

test('the same noise field and racing positions survive quality changes and rewinds', async () => {
  const world = await createPrairie({ track, shape: true });
  const find = (name) => world.group.getObjectByName('Tornado Alley / ' + name);
  const field = find('freight-a vortex / twisting column').material.uniforms
    .field.value;
  let disposed = 0;
  field.addEventListener('dispose', () => disposed++);
  try {
    for (const [lap, time, quality] of [
      [1, 2, 'high'],
      [2, 32, 'low'],
      [1, 2, 'low'],
    ]) {
      world.update({
        state: { distance: track.length * (lap - 1) + 400 },
        time,
        settings: { quality, reducedMotion: quality === 'low' },
      });
      for (const zone of funnels) {
        const root = find(zone.id + ' vortex');
        const mesh = root.children[0];
        const { uniforms } = mesh.material;
        assert.ok(root.position.equals(track.sample(zone.distance).position));
        assert.equal(mesh.geometry.instanceCount, zone.count);
        assert.equal(uniforms.field.value, field);
        for (let i = 0; i < zone.count; i++) {
          const v = sampleVortex(zone, time, lap, i);
          assert.deepEqual(uniforms.lanes.value[i].toArray(), [
            v.lateral,
            v.core,
            v.spin,
            v.skirt,
          ]);
        }
      }
      const pieces = sampleDebris(spillway, time, lap);
      for (const [name, kind] of [
        ['loose round bales', 'hay'],
        ['torn corrugated roofing', 'roof'],
        ['bundled timbers', 'timber'],
      ]) {
        const mesh = find(name);
        const sampled = pieces.filter((p) => p.kind === kind);
        assert.equal(mesh.count, sampled.length);
        for (const [index, p] of sampled.entries()) {
          const { position, right } = track.sample(p.distance);
          const delta = position
            .clone()
            .fromArray(mesh.instanceMatrix.array, index * 16 + 12)
            .sub(position);
          assert.ok(Math.abs(delta.dot(right) - p.lateral) < 0.001);
        }
      }
    }
  } finally {
    world.dispose();
    world.dispose();
  }
  assert.equal(disposed, 1);
});
