import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { createTornadoTrack } from '../../track/model.js';
import { prairieLand } from '../land.js';
import { createWindsocks } from '../windsocks.js';
import { createStorm } from './index.js';

const track = createTornadoTrack();
const { heightAt } = prairieLand(track);

test('the twister crosses the prairie without reaching the racing line', () => {
  const storm = createStorm({ track, heightAt });
  const twister = storm.group.getObjectByName(
    'Tornado Alley / volumetric prairie twister',
  );
  const route = [];
  for (let s = 0; s < track.length; s += 8)
    route.push(track.sample(s).position);
  const origin = twister.position.clone();
  for (let lap = 1; lap <= 2; lap++)
    for (let k = 0; k <= 12; k++) {
      storm.update({ distance: (track.length * k) / 12, lap });
      const { x, y, z } = twister.position;
      assert.equal(y, heightAt(x, z));
      // Leave room for the entire 245 m dirt skirt, the tilted debris orbit
      // and the full width of a banked shoulder, even on a later crossing.
      for (const p of route) assert.ok(Math.hypot(p.x - x, p.z - z) > 300);
    }
  assert.ok(origin.distanceTo(twister.position) > 200);
  storm.dispose();
});

test('flight past Highline animates the storm while race progress is still at the lip', (t) => {
  const storm = createStorm({ track, heightAt });
  t.after(() => storm.dispose());
  const roof = storm.group.getObjectByName(
    'Tornado Alley / red standing seam roof pulled from hayloft',
  );
  const lightning = storm.group.getObjectByName(
    'Tornado Alley / branching lightning',
  );
  const distance = track.landmarks.highline;
  const { position, tangent } = track.sample(distance);
  const frame = {
    distance,
    motion: { motion: { flight: { id: 'highline' } } },
    ship: { group: { position } },
  };
  storm.update(frame);
  assert.ok(!lightning.visible);
  const atLip = roof.position.y;
  position.addScaledVector(tangent, 46);
  storm.update(frame);
  assert.ok(lightning.visible && roof.position.y > atLip);
  position.addScaledVector(tangent, 380);
  storm.update(frame);
  assert.ok(!lightning.visible && !roof.visible);
});

test('farm damage persists across the line and can be rewound', () => {
  const storm = createStorm({ track, heightAt });
  const roof = storm.group.getObjectByName(
    'Tornado Alley / red standing seam roof pulled from hayloft',
  );
  const pole = storm.group.getObjectByName(
    'Tornado Alley / farm feeder pole 1',
  );
  const start = roof.position.clone();
  const { highline } = track.landmarks;
  storm.update({ distance: highline + 75 });
  assert.ok(roof.visible && roof.position.y > start.y + 20);
  storm.update({ lap: 2, distance: 0 });
  assert.ok(!roof.visible);
  assert.equal(pole.rotation.z, 0);
  storm.update({ lap: 2, distance: highline + 340 });
  assert.ok(pole.rotation.z > 1.25);
  storm.update({ lap: 1, distance: 0 });
  assert.ok(roof.visible);
  assert.deepEqual(roof.position, start);
  assert.equal(pole.rotation.z, 0);
  storm.dispose();
});

test('reduced motion removes lightning and rain streaks, low quality reduces volume cost', () => {
  const storm = createStorm({ track, heightAt });
  const distance = track.landmarks.esses + 420;
  const lightning = storm.group.getObjectByName(
    'Tornado Alley / branching lightning',
  );
  const squall = storm.group.getObjectByName(
    'Tornado Alley / rain squall across the ridge',
  );
  const u = storm.group.getObjectByName(
    'Tornado Alley / volumetric prairie twister',
  ).material.uniforms;
  storm.update({ time: 41, distance });
  const high = u.budget.value;
  assert.ok(lightning.visible && squall.visible);
  storm.update({ time: 42, distance, reducedMotion: true, quality: 'low' });
  assert.ok(!lightning.visible && !squall.visible);
  assert.equal(u.seconds.value, 0);
  assert.ok(u.budget.value < high);
  let disposed = 0;
  u.field.value.addEventListener('dispose', () => disposed++);
  storm.dispose();
  storm.dispose();
  assert.equal(disposed, 1);
});

test('each warning and repeating windsock sits upwind, outside the banked shoulder', () => {
  const socks = createWindsocks({ track });
  const masts = socks.group.getObjectByName(
    'Tornado Alley / crosswind outriggers',
  );
  const fabric = socks.group.getObjectByName(
    'Tornado Alley / striped windsocks',
  ).geometry.attributes.position;
  const n = fabric.count / masts.count;
  const { array } = fabric;
  const still = array.slice();
  socks.update({ time: 4 });
  assert.notDeepEqual(array, still);
  const m = new Matrix4(),
    p = new Vector3();
  let index = 0;
  for (const gust of track.gusts) {
    const sign = Math.sign(gust.peak);
    const stations = [gust.warning];
    for (let s = gust.start; s <= gust.end; s += 120) stations.push(s);
    for (const station of stations) {
      const { position, right } = track.sample(station);
      masts.getMatrixAt(index, m);
      p.setFromMatrixColumn(m, 0);
      assert.ok(p.dot(right) * sign > 0.999);
      for (let i = index * n; i < (index + 1) * n; i++) {
        p.fromBufferAttribute(fabric, i).sub(position);
        assert.ok(p.dot(right) * sign < -track.width / 2);
      }
      index++;
    }
  }
  assert.equal(index, masts.count);
  socks.update({ time: 5, reducedMotion: true });
  assert.deepEqual(array, still);
  socks.dispose();
});
