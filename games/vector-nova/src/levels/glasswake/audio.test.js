import test from 'node:test';
import assert from 'node:assert/strict';
import { circuitSounds } from '../../audio/circuit-sounds.js';
import { createGlasswakeAudio } from './audio.js';

test('pressure samples stay low, reuse their buffer and re-arm on later laps', () => {
  // Inspect the actual synthesised channels without an output device.
  const played = [];
  const node = () => ({
    gain: {},
    pan: {},
    connect(next) {
      return next;
    },
    disconnect() {},
    stop() {},
    start() {
      played.push(this.buffer);
      this.onended();
    },
  });
  const context = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    createGain: node,
    createStereoPanner: node,
    createBufferSource: node,
    createBuffer(count, length) {
      const channels = Array.from(
        { length: count },
        () => new Float32Array(length),
      );
      return { channels, getChannelData: (n) => channels[n] };
    },
  };
  const track = { length: 8797 };
  const audio = createGlasswakeAudio(context, node(), { track });
  for (const lap of [0, 1]) {
    for (const distance of [764, 771, 777])
      audio.update({
        mode: 'racing',
        state: { distance: track.length * lap + distance },
      });
  }
  assert.equal(played.length, 2);
  assert.equal(played[0], played[1]);
  assert.equal(
    audio.trigger({ type: 'jump-launch', payload: { id: 'scar' } }),
    true,
  );
  assert.equal(
    audio.trigger({ type: 'jump-launch', payload: { id: 'equipment-jump' } }),
    false,
  );
  assert.equal(audio.audition('surf'), true);
  assert.equal(new Set(played).size, 3);
  for (const { channels } of new Set(played)) {
    for (const data of channels) {
      let energy = 0,
        changes = 0,
        peak = 0;
      for (let i = 1; i < data.length; i++) {
        energy += data[i] ** 2;
        changes += (data[i] - data[i - 1]) ** 2;
        peak = Math.max(peak, Math.abs(data[i]));
      }
      assert.ok(peak < 1 && peak > 0.05);
      // A pure 1 kHz tone at 48 kHz gives a first-difference ratio of .13.
      assert.ok(
        Math.sqrt(changes / energy) < 0.065,
        'energy shifted into the high register',
      );
    }
  }
  audio.dispose();
  assert.equal(audio.audition('drop'), false);

  const catalog = circuitSounds.filter(
    ({ group }) => group === 'Glasswake Comet',
  );
  assert.equal(catalog.length, 4);
  for (const cue of catalog) {
    const before = played.length;
    const owner = cue.circuit(context, node(), {});
    assert.equal(owner.trigger(cue.event), true);
    assert.equal(
      played.length - before,
      cue.id === 'glasswake-sequence' ? 3 : 1,
    );
    owner.dispose();
  }
});
