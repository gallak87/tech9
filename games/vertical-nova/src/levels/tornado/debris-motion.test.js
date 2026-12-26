import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { VEHICLE_HULL } from '../../physics/hull.js';
import { createTornadoTrack } from './track/model.js';
import { createDebris } from './environment/storm/debris.js';
import { hazardZones, sampleVortex } from './hazards.js';
import { DEBRIS_RULES, sampleDebris, spillwayLane } from './debris-motion.js';

const track = createTornadoTrack();
const zones = hazardZones(track);
const spillway = zones.find((z) => z.kind === 'debris');
const pair = zones.find((z) => z.id === 'cyclone');
const { period } = DEBRIS_RULES;

test('spillway loads sweep both rails and the center, rise into the pair and leave a clean racing line', () => {
  const rail = track.width / 2 - VEHICLE_HULL.halfWidth;
  const ticks = Math.round(period * 120);
  for (const lap of [1, 2]) {
    let previous = sampleDebris(spillway, 0, lap);
    assert.equal(previous.length, lap === 1 ? 30 : 42);
    let first = Infinity,
      last = -Infinity;
    const active = new Set();
    const exposures = [0, 0, 0];
    const lifted = new Set();
    for (let tick = 1; tick <= ticks; tick++) {
      const time = tick / 120;
      const lane = spillwayLane(time, lap);
      const pieces = sampleDebris(spillway, time, lap);
      const low = pieces.filter((p) => p.height <= 2 * VEHICLE_HULL.hover);
      assert.ok(low.length >= (lap === 1 ? 6 : 9));
      for (const p of low) {
        first = Math.min(first, p.distance - p.halfLength);
        last = Math.max(last, p.distance + p.halfLength);
        active.add(p.id);
        assert.ok(
          Math.abs(p.lateral - lane) - p.halfWidth >
            VEHICLE_HULL.halfWidth + 1.8,
        );
      }
      for (const [index, x] of [-rail, 0, rail].entries()) {
        if (
          low.some(
            (p) =>
              Math.abs(p.lateral - x) < p.halfWidth + VEHICLE_HULL.halfWidth,
          )
        )
          exposures[index]++;
      }
      for (const p of pieces) {
        const prior = previous[p.id];
        const speed =
          120 *
          Math.hypot(
            p.lateral - prior.lateral,
            p.distance - prior.distance,
            p.height - prior.height,
          );
        // Fast returns to the funnels belong overhead, never at wing height.
        assert.ok(speed < (p.height <= VEHICLE_HULL.hover * 2 ? 40 : 155));
        assert.ok(
          Math.abs(p.distance - spillway.distance) + p.halfLength <
            spillway.halfLength - 60,
        );
        if (p.height < 15) continue;
        for (const i of [0, 1]) {
          const core = sampleVortex(pair, time, lap, i);
          if (
            Math.hypot(p.lateral - core.lateral, p.distance - core.distance) <
            core.core
          )
            lifted.add(p.id);
        }
      }
      previous = pieces;
    }
    assert.equal(active.size, previous.length);
    assert.ok(last - first > 600 && last - first < 670);
    assert.ok(first > track.jumps.at(-1).landingEnd + 70);
    assert.ok(last < track.landmarks.spillway - 70);
    assert.equal(lifted.size, previous.length);
    assert.ok(exposures.every((hits) => hits > ticks * 0.45));
  }
});

test('every load stays visible and separated through the funnels on each preset', (t) => {
  const debris = createDebris({ track });
  t.after(() => debris.dispose());
  const find = (name) =>
    debris.group.getObjectByName('Tornado Alley / ' + name);
  const meshes = [
    find('loose round bales'),
    find('bundled timbers'),
    find('torn corrugated roofing'),
  ];
  const centers = Array.from({ length: 42 }, () => new Vector3());
  const m = new Matrix4(),
    point = new Vector3();
  const cornerRadius = (mesh) => {
    mesh.getMatrixAt(0, m);
    const scale = new Vector3().setFromMatrixScale(m);
    const positions = mesh.geometry.attributes.position;
    let radius = 0;
    for (let i = 0; i < positions.count; i++)
      radius = Math.max(
        radius,
        point.fromBufferAttribute(positions, i).multiply(scale).length(),
      );
    return radius;
  };
  const radii = meshes.map(cornerRadius);
  for (const lap of [1, 2]) {
    const counts = lap === 1 ? [9, 9, 12] : [12, 15, 15];
    const pose = () =>
      meshes.map((mesh) => mesh.instanceMatrix.array.slice(0, mesh.count * 16));
    debris.update({ lap, time: 1.5, quality: 'high' });
    assert.deepEqual(
      meshes.map((mesh) => mesh.count),
      counts,
    );
    const full = pose();
    const triangles = meshes[0].geometry.index.count;
    debris.update({ lap, time: 1.5, quality: 'low', reducedMotion: true });
    assert.deepEqual(pose(), full);
    assert.ok(meshes[0].geometry.index.count < triangles);
    assert.ok(!find('windblown straw and splinters').visible);
    radii[0] = Math.max(radii[0], cornerRadius(meshes[0]));
    const envelope = counts.flatMap((n, i) => Array(n).fill(radii[i]));
    for (let tick = 0; tick < period * 120; tick++) {
      debris.update({ lap, time: tick / 120, reducedMotion: true });
      let n = 0;
      for (const mesh of meshes) {
        assert.ok(mesh.visible && mesh.isInstancedMesh);
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          const center = centers[n].setFromMatrixPosition(m);
          for (let j = 0; j < n; j++)
            assert.ok(
              center.distanceToSquared(centers[j]) >
                (envelope[n] + envelope[j]) ** 2,
            );
          n++;
        }
      }
      assert.equal(n, envelope.length);
    }
  }
});

test('warnings lead the longer crossing and the chaff bounds include both ends', (t) => {
  const debris = createDebris({ track });
  t.after(() => debris.dispose());
  const find = (name) =>
    debris.group.getObjectByName('Tornado Alley / ' + name);
  const signs = find('spillway storm warnings');
  const chaff = find('windblown straw and splinters');
  const m = new Matrix4(),
    p = new Vector3();
  const approach = [];
  for (
    let d = track.jumps.at(-1).landingEnd + 1;
    d < spillway.distance - 320;
    d++
  )
    approach.push(track.sample(d).position);
  assert.equal(signs.count, 2);
  for (let i = 0; i < signs.count; i++) {
    signs.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    assert.ok(approach.some((sample) => sample.distanceTo(p) < 0.51));
  }
  const ends = [-1, 1].map(
    (side) => track.sample(spillway.distance + side * 320).position,
  );
  for (const position of ends) {
    debris.update({ camera: { position }, time: 3.7 });
    assert.ok(debris.group.visible);
    let closest = Infinity;
    for (let i = 0; i < chaff.count; i++) {
      chaff.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      assert.ok(chaff.boundingSphere.containsPoint(p));
      closest = Math.min(closest, p.distanceTo(position));
    }
    assert.ok(closest < 36);
  }
});

test('a roof panel flips end over end without its lowest corner passing through the lane', (t) => {
  const debris = createDebris({ track });
  t.after(() => debris.dispose());
  const roof = debris.group.getObjectByName(
    'Tornado Alley / torn corrugated roofing',
  );
  const m = new Matrix4(),
    v = new Vector3();
  const positions = roof.geometry.attributes.position;
  let high = -1,
    low = 1;
  for (let i = 0; i < 160; i++) {
    const time = (period * i) / 160;
    const piece = sampleDebris(spillway, time, 1).find(
      (p) => p.kind === 'roof',
    );
    const f = track.sample(piece.distance);
    debris.update({ time, reducedMotion: true, quality: 'low' });
    roof.getMatrixAt(0, m);
    const tip = v.setFromMatrixColumn(m, 2).normalize().dot(f.up);
    high = Math.max(high, tip);
    low = Math.min(low, tip);
    const next = track.sample(piece.distance + 1);
    const slope =
      (piece.lateral * next.right.dot(f.up)) /
      (1 - piece.lateral * f.curvature);
    const normal = f.up.clone().addScaledVector(f.tangent, -slope);
    let clearance = Infinity;
    for (let j = 0; j < positions.count; j++) {
      v.fromBufferAttribute(positions, j).applyMatrix4(m).sub(f.position);
      clearance = Math.min(clearance, normal.dot(v));
    }
    assert.ok(Math.abs(clearance - piece.height) < 0.08);
  }
  assert.ok(high > 0.9 && low < -0.9);
});
