import test from 'node:test';
import assert from 'node:assert/strict';
import { createMomijiTrack } from './track/model.js';
import { slingRules } from './slings.js';
import { slingHint } from './hints.js';

const track = createMomijiTrack();
const read = (distance, sling, speed = 150, mode = 'magnetic') =>
  slingHint(track, { state: { distance, speed }, motion: { sling, mode } });

test('airbrake cues follow each first-lap capture zone, including a missed entry', () => {
  for (const { id, captureStart, captureEnd } of track.bells) {
    assert.equal(read(captureStart - 151), null);
    assert.equal(read(captureStart - 35).phase, 'prepare');
    const now = read(captureStart);
    assert.equal(now.phase, 'press');
    assert.equal(now.control, 'airbrake');
    assert.equal(now.key, 'SPACE');
    assert.equal(read(captureEnd).phase, 'press');
    assert.equal(read(captureEnd + 1), null);
    assert.equal(read(captureStart + 1, { id, active: false }), null);
    assert.equal(read(track.length + captureStart), null);
  }
});

test('the meter starts where the driver caught the tether and reaches mint at the reward window', () => {
  for (const { id, captureEnd, end } of track.bells) {
    const sling = { id, distance: captureEnd, active: true };
    const open = end - slingRules.releaseLead;
    const close = end + slingRules.releaseLate;
    assert.equal(read(captureEnd, sling).progress, 0);
    const mid = read((captureEnd + open) / 2, sling);
    assert.equal(mid.phase, 'hold');
    assert.ok(Math.abs(mid.progress - 0.5) < 1e-6);
    assert.equal(read(open, sling).phase, 'release');
    assert.equal(read(close, sling).phase, 'release');
    assert.equal(read(close + 1, sling), null);
    assert.equal(read(open, { ...sling, active: false }), null);
    assert.equal(read(track.length + open, sling), null);
  }
});

test('the hint respects approach speed, flight and recovery', () => {
  const s = track.bells[0].captureStart;
  assert.equal(read(s - 175, null, 215).phase, 'prepare');
  assert.equal(read(s - 175, null, 122), null);
  assert.equal(read(s, null, slingRules.minimum - 1), null);
  assert.equal(read(s, null, 150, 'flight'), null);
  assert.equal(read(s, null, 150, 'recovery'), null);
});
