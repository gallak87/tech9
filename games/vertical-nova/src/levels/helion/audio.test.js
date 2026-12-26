import assert from 'node:assert/strict';
import test from 'node:test';
import { createHelionAudio } from './audio.js';
import { createHelionZones, HELION_ECLIPSE } from './thermal.js';

test('the pilot hears shutter latches once per approach, cold rail release and live hull contact', async () => {
  const sources = [];
  const node = () => ({
    connect(other) {
      return other;
    },
    disconnect() {
      this.disconnected = true;
    },
  });
  const param = () => ({
    cancelAndHoldAtTime() {},
    setTargetAtTime() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
  });
  const context = {
    sampleRate: 16000,
    currentTime: 1,
    state: 'running',
    createBuffer(channels, length) {
      const data = Array.from(
        { length: channels },
        () => new Float32Array(length),
      );
      return { getChannelData: (id) => data[id] };
    },
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBufferSource: () => ({
      ...node(),
      playbackRate: param(),
      start(at) {
        this.at = at;
        sources.push(this);
      },
      stop() {
        this.stopped = true;
      },
    }),
    decodeAudioData: async () => ({ duration: 1 }),
  };
  const track = { length: 11800, jumps: [], thermalZones: createHelionZones() };
  const audio = createHelionAudio(
    context,
    {},
    {
      track,
      readFeedback: (frame) => ({ contact: frame.burn ? 1 : 0 }),
      fetchAudio: async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(0),
      }),
    },
  );
  await audio.prepare();
  let time = 0;
  const frame = (distance, patch = {}) =>
    audio.update({
      state: { distance, speed: 205, time: (time += 1 / 60) },
      mode: 'racing',
      motion: { motion: { flight: { mode: 'magnetic' } } },
      ...patch,
    });
  const eclipse = track.thermalZones.find((z) => z.kind === 'eclipse');
  const warning = eclipse.start - HELION_ECLIPSE.warning;
  frame(warning - 2);
  frame(warning + 1);
  frame(warning + 4);
  const state = audio.getPresentation;
  assert.equal(state().lastCue, 'shutter');
  const latches = sources.filter((s) => !s.loop);
  assert.equal(latches.length, 2);
  assert.equal(latches[1].at, 1.31);
  assert.ok(latches[0].buffer.getChannelData(0).some((v) => v > 0.1));
  frame(eclipse.start, { burn: true });
  assert.equal(state().contact.activeVoices, 1);
  assert.equal(state().contact.contact, true);
  frame(eclipse.end);
  frame(eclipse.end + 3);
  assert.equal(state().lastCue, 'coolant');
  assert.equal(state().triggerCount, 3);
  assert.ok(
    sources
      .at(-1)
      .buffer.getChannelData(0)
      .some((v) => v > 0.1),
  );
  frame(eclipse.end + 4, { mode: 'paused' });
  assert.equal(state().activeVoices, 0);
  assert.equal(state().contact.activeVoices, 0);
  assert.ok(sources.every((s) => s.stopped && s.disconnected));
  // Seeks, suspended audio and paused retries cannot queue a late warning.
  frame(0);
  frame(warning + 1);
  frame(warning - 2);
  context.state = 'suspended';
  frame(warning + 1);
  context.state = 'running';
  frame(warning + 2);
  assert.equal(state().triggerCount, 3);
  frame(warning - 1);
  frame(warning + 2, { reset: true });
  assert.equal(state().triggerCount, 3);
  frame(warning + track.length - 1);
  frame(warning + track.length + 2);
  assert.equal(state().triggerCount, 5);
  audio.dispose();
  assert.ok(sources.every((s) => s.stopped && s.disconnected));
});
