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

test('polarity hints match the panel limits and live airbrake binding on both laps', () => {
  assert.equal(read(first.start - panelLead - 1), null);
  assert.equal(read(first.start - 10).active, false);
  assert.deepEqual(read(first.start), {
    key: 'Space',
    text: 'Tap for ceiling',
    deck: 'ceiling',
    active: true,
  });
  assert.equal(read(first.end).active, true);
  assert.equal(read(first.end + 1), null);
  assert.equal(read(first.start, { held: true }).text, 'Release to rearm');
  assert.equal(
    read(second.start, { upper: true }, { gamepad: true }).key,
    'LB',
  );
  assert.equal(read(second.start, { upper: true }).deck, 'floor');
  const settings = { keyboardBindings: { race: { airbrake: 'KeyX' } } };
  assert.equal(read(track.length + first.start + 1, {}, { settings }).key, 'X');
  const exit = track.panels.at(-1);
  assert.equal(read(exit.start), null);
  assert.equal(
    read(exit.start - 20, { upper: true }).text,
    'Auto-return ahead',
  );
  assert.equal(read(exit.start, { upper: true }).text, 'Tap or auto-return');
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
