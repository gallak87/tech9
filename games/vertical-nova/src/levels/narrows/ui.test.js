import test from 'node:test';
import assert from 'node:assert/strict';
import { createNarrowsTrack } from './track/model.js';
import { panelLead } from './panels.js';
import { polarityHint } from './ui.js';

const track = createNarrowsTrack();
const [first, second] = track.panels;
const read = (distance, polarity = {}, overrides = {}) =>
  polarityHint(track, {
    mode: 'racing',
    motion: { mode: 'magnetic', polarity },
    state: { distance, speed: 180 },
    settings: { glyphStyle: 'xbox' },
    ...overrides,
  });

test('the action meter fills on approach and empties over the active panel on both laps', () => {
  assert.equal(read(first.start - panelLead - 1), null);
  const approaching = read(first.start - panelLead / 2);
  assert.equal(approaching.phase, 'prepare');
  assert.equal(approaching.action, 'SPACE on panel');
  assert.equal(approaching.detail, 'Ceiling · Train draft');
  assert.equal(approaching.progress, 0.5);
  const active = read(first.start);
  assert.equal(active.phase, 'tap');
  assert.equal(active.action, 'Tap SPACE now');
  assert.equal(active.detail, 'Ceiling · Train draft');
  assert.equal(active.progress, 1);
  assert.equal(active.accent, approaching.accent);
  assert.equal(read(first.end).progress, 0);
  assert.equal(read(first.end + 1), null);
  const nextLap = read(track.length + first.start);
  assert.equal(nextLap.phase, 'tap');
  assert.ok(Math.abs(nextLap.progress - 1) < 1e-10);
});

test('transfer and return instructions follow held and remapped airbrakes', () => {
  const held = read(first.start, { held: true });
  assert.equal(held.phase, 'rearm');
  assert.equal(held.action, 'Release SPACE');
  assert.equal(held.detail, 'Rearm transfer');
  assert.equal(held.progress, undefined);
  const invert = { upper: true };
  const floor = read(second.start, invert, { gamepad: true });
  assert.equal(floor.action, 'Tap LB for floor');
  assert.equal(floor.detail, 'Ceiling arc ahead');
  assert.equal(floor.accent, read(second.start).accent);
  assert.notEqual(floor.accent, read(first.start).accent);
  const settings = { keyboardBindings: { race: { airbrake: 'KeyX' } } };
  assert.equal(
    read(track.length + first.start + 1, {}, { settings }).action,
    'Tap X now',
  );
  const exit = track.panels.at(-1);
  assert.equal(read(exit.start), null);
  assert.equal(read(exit.start - 20, invert).detail, 'Auto-return ahead');
  assert.equal(read(exit.start, invert).detail, 'Return to floor');
  assert.equal(read(exit.start, invert).action, 'Tap SPACE or wait');
});

test('prompt disappears in transfer, on an already used gate or outside driving', () => {
  for (const polarity of [{ shift: { id: first.id } }, { last: first.id }])
    assert.equal(read(first.start, polarity), null);
  for (const overrides of [
    { state: { distance: first.start, speed: 0 } },
    { mode: 'paused' },
    { mode: 'results' },
    { reviewing: true },
    { motion: { mode: 'flight', polarity: {} } },
    { motion: { mode: 'recovery', polarity: {} } },
  ])
    assert.equal(read(first.start, {}, overrides), null);
});

test('deck warnings follow each lap and change to lane guidance after the panel', () => {
  const tower = track.landmarks.tower;
  const dragon = track.landmarks.dragon;
  assert.equal(read(second.start).action, 'Stay on floor');
  assert.equal(
    read(second.start + track.length + 1).action,
    'Tap SPACE for ceiling',
  );
  assert.equal(read(tower + 100, { upper: true }).action, 'Keep right');
  assert.equal(read(tower + 100), null);
  assert.equal(read(dragon + 300).action, 'Keep left');
  assert.equal(read(dragon + 300 + track.length), null);
  assert.equal(
    read(dragon + 300 + track.length, { upper: true }).action,
    'Keep left',
  );
  const draft = read(track.landmarks.cut, { upper: true, draft: 0.65 });
  assert.equal(draft.action, 'Slipstream');
  assert.equal(draft.progress, 0.65);
});
