import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { createJackpotTrack } from './track/model.js';
import { createJackpotAudio } from './audio.js';
import { createVoices } from './audio/voices.js';
import { createStage } from './audio/stage.js';

const track = createJackpotTrack();
function createBuffer(channels, length, sampleRate) {
  const data = new Float32Array(length);
  return {
    sampleRate,
    duration: length / sampleRate,
    getChannelData: () => data,
  };
}

// The hammer lands just ahead of the bell, so measure both phases.
function toneStrength(buffer, hz) {
  const data = buffer.getChannelData(0);
  const step = (2 * Math.PI * hz) / buffer.sampleRate;
  let sine = 0,
    cosine = 0;
  for (let i = 0; i < data.length; i++) {
    sine += data[i] * Math.sin(i * step);
    cosine += data[i] * Math.cos(i * step);
  }
  return Math.hypot(sine, cosine) / data.length;
}

test('mechanical voices have headroom and suit bells emphasize the octave over the old delayed fifth', () => {
  const bank = createVoices({ sampleRate: 48000, createBuffer });
  for (const [name, buffer] of Object.entries(bank)) {
    const data = buffer.getChannelData(0);
    const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    assert.ok(peak > 0.04 && peak < 0.5, name);
    if (name === 'motor' || name === 'ball') {
      assert.equal(data.at(-1), data[Math.round(0.04 * buffer.sampleRate) - 1]);
    } else assert.ok(Math.abs(data.at(-1)) < 0.001, name);
  }
  for (const [name, hz] of Object.entries({
    spade: 523.25,
    heart: 659.25,
    club: 880,
    diamond: 784,
  })) {
    const buffer = bank[name];
    assert.ok(toneStrength(buffer, hz) > 0.005, name);
    assert.ok(
      toneStrength(buffer, 2 * hz) > 4 * toneStrength(buffer, 1.5 * hz),
      name,
    );
  }
});

test('only consecutive drums in one bank earn the two answers, with bounded voices and no state changes', () => {
  const sources = [];
  const node = () => ({
    pan: {},
    gain: {},
    playbackRate: {},
    connect(next) {
      this.next = next;
      return next;
    },
    disconnect() {
      this.next = null;
    },
    start(at) {
      sources.push(this);
      this.at = at;
    },
    stop() {
      this.stopped = true;
    },
  });
  const context = {
    currentTime: 2,
    sampleRate: 24000,
    state: 'running',
    createBuffer,
    createBufferSource: node,
    createStereoPanner: node,
    createGain: node,
  };
  const audio = createJackpotAudio(context, {}, { track });
  function contact(index, time) {
    return audio.trigger({
      type: 'jackpot-bumper',
      payload: Object.freeze({ ...track.bumpers[index], time }),
    });
  }
  audio.audition('accent');
  const accent = sources.pop().buffer;
  audio.audition('coins');
  const coins = sources.pop().buffer;
  audio.stop();
  assert.equal(contact(0, 0), true);
  assert.equal(contact(0, 0), false);
  assert.deepEqual(
    sources.map((s) => s.at),
    [2, 2.023, 2.036, 2.054],
  );
  assert.ok(sources[0].next.next.pan.value > 0);
  contact(1, 0.38);
  assert.equal(sources.at(-1).buffer, accent);
  contact(2, 0.77);
  assert.equal(sources.at(-1).buffer, coins);
  contact(3, 1.2);
  assert.equal(sources.length, 18);
  for (let i = 0; i < 10; i++) contact(4, 3 + i);
  assert.equal(sources.length, 20);
  audio.stop();
  assert.ok(sources.every((s) => s.stopped && !s.next));
  sources.length = 0;
  contact(9, 1);
  assert.ok(sources[0].next.next.pan.value < 0);
  contact(10, 2.5);
  contact(11, 1.2);
  assert.equal(sources.length, 12);
  audio.dispose();
  assert.equal(contact(9, 4), false);
  assert.equal(audio.audition('accent'), false);
});

function scene() {
  const beds = {},
    clicks = [];
  const stage = createStage(
    track,
    (sound, id, at, level, pan, rate) => {
      beds[id] = { sound, level, pan, rate };
    },
    (id, at) => clicks.push({ id, at }),
  );
  const camera = { quaternion: new Quaternion() };
  const position = new Vector3(0, 22, 230);
  function update(time, distance = 180 + 120 * time, reducedMotion = false) {
    stage.update(
      {
        camera,
        ship: { group: { position } },
        state: { distance },
        settings: { reducedMotion },
      },
      time,
      10 + time,
    );
  }
  return { beds, clicks, camera, position, update };
}

test('the moving ball ticks on relative pocket crossings without catch-up or frozen-frame chatter', () => {
  const { update, camera, beds, clicks, position } = scene();
  // The ship approaches at 120 m/s. The moving ball crosses the fifth
  // clockwise divider between these two frames.
  update(0.28);
  assert.equal(beds.ball.sound, 'ball');
  assert.equal(beds.motor.sound, 'motor');
  assert.ok(beds.ball.pan > 0 && beds.motor.pan > 0);
  camera.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  update(0.31);
  assert.ok(beds.ball.pan < 0 && beds.motor.pan < 0);
  update(0.31);
  update(10);
  update(0);
  update(0);
  assert.deepEqual(clicks, [{ id: 'clicks', at: 10.31 }]);
  position.set(800, 60, 1000);
  update(0.2);
  update(0.31);
  assert.equal(beds.ball.level + beds.motor.level, 0);
  assert.equal(clicks.length, 1);
});

test('spray follows both pools and the actual airborne pose, even while road distance is frozen', () => {
  const { beds, update, position, camera } = scene();
  for (const section of ['parade', 'horseshoe']) {
    position.copy(track.sample(track.landmarks[section]).position);
    update(0);
    assert.equal(beds.parade.sound, 'fountain');
    assert.ok(beds.parade.level > 0.06, section);
  }
  camera.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  for (const { id, takeoff, landingStart } of track.jumps) {
    const left = id + '-1',
      right = id + '1';
    position.copy(track.sample(takeoff).position);
    update(1);
    assert.equal(beds[left].sound, 'fountain');
    assert.equal(beds[right].sound, 'fountain');
    const lipLevel = beds[left].level;
    position.copy(track.sample(landingStart).position);
    update(1);
    assert.ok(beds[left].level > lipLevel, id);
    assert.ok(beds[left].pan * beds[right].pan < 0);
    assert.ok(id === 'chute' ? beds[left].rate < 1 : beds[left].rate > 1);
    assert.equal(beds.parade.level, 0);
  }
});
