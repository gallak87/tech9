import assert from 'node:assert/strict';
import test from 'node:test';
import { circuitSounds } from '../../audio/circuit-sounds.js';
import { createCindercoilAudio } from './audio.js';
import { createCindercoilTrack } from './track/model.js';
import { warningStation } from './mechanics.js';

const track = createCindercoilTrack();
function fixture() {
  const played = [];
  const node = () => ({
    gain: {},
    pan: {},
    connect(next) {
      this.target = next;
      return next;
    },
    disconnect() {},
    stop() {
      this.stopped = true;
    },
    start(at) {
      played.push({ source: this, at, pan: this.target.target.pan.value });
    },
  });
  const context = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    createGain: node,
    createStereoPanner: node,
    createBufferSource: node,
    createBuffer(_, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
  };
  return { context, played, bus: node() };
}

test('three breaths and the surge follow each bank without replaying skipped phases', (t) => {
  const { context, played, bus } = fixture();
  const audio = createCindercoilAudio(context, bus, { track });
  t.after(() => audio.dispose());
  for (const zone of track.surgeZones.filter((zone) => zone.kind !== 'spill')) {
    const distance = warningStation(zone);
    const start = 13 - zone.phaseOffset;
    const frame = (time) => ({ state: { distance, time }, mode: 'racing' });
    const count = played.length;
    audio.update(frame(start - 0.1));
    for (let i = 0; i <= 360; i++) {
      const tick = frame(start + i / 120);
      audio.update(tick);
      audio.update(tick);
    }
    const bank = played.slice(count);
    assert.equal(bank.length, 4);
    assert.ok(bank.every((cue) => Math.sign(cue.pan) === -zone.side));
    assert.equal(bank[0].source.buffer, bank[2].source.buffer);
    assert.notEqual(bank[0].source.buffer, bank[3].source.buffer);
    audio.update({ mode: 'paused' });
    assert.ok(bank.every((cue) => cue.source.stopped));
    assert.equal(audio.getPresentation().activeVoices, 0);
    audio.update(frame(start + 0.99));
    audio.update({ ...frame(start + 1), reset: true });
    audio.update(frame(start + 2));
    assert.equal(played.length, count + 4, 'seek and reset skip the transient');
  }
});

test('a low intake leads the launch crack, only on the approach', () => {
  const { context, played, bus } = fixture();
  const audio = createCindercoilAudio(context, bus, { track });
  for (const [distance, mode] of [
    [3100, 'magnetic'],
    [5550, 'flight'],
    [5200, 'magnetic'],
  ]) {
    for (let i = -3; i <= 275; i++)
      audio.update({
        mode: 'racing',
        motion: { mode },
        state: { distance, time: 27.6 + i / 120 },
      });
    assert.equal(played.length, distance === 5200 ? 2 : 0);
  }
  assert.equal(audio.getPresentation().lastCue, 'crack');
  audio.dispose();
  assert.ok(played.every(({ source }) => source.stopped));
  assert.equal(audio.audition('intake'), false);
});

test('Sounds uses the same warm signal for isolated cues and both complete sequences', () => {
  const { context, played, bus } = fixture();
  const entries = circuitSounds.filter((cue) => cue.group === 'Cindercoil');
  assert.equal(entries.length, 6);
  for (const cue of entries) {
    played.length = 0;
    const owner = cue.circuit(context, bus, {});
    assert.equal(owner.trigger(cue.event), true);
    const timing = {
      'cindercoil-bank': [0, 1, 2, 3],
      'cindercoil-vent': [0, 2.2],
    };
    assert.deepEqual(
      played.map(({ at }) => at),
      timing[cue.id] ?? [0],
    );
    for (const { source } of played) {
      const data = source.buffer.getChannelData(0);
      let energy = 0,
        derivative = 0,
        peak = 0;
      for (let i = 1; i < data.length; i++) {
        energy += data[i] ** 2;
        derivative += (data[i] - data[i - 1]) ** 2;
        peak = Math.max(peak, Math.abs(data[i]));
      }
      assert.ok(peak > 0.1 && peak < 1, cue.id);
      assert.ok(Math.sqrt(derivative / energy) < 0.065, cue.id);
    }
    owner.dispose();
    assert.ok(played.every(({ source }) => source.stopped));
  }
});
