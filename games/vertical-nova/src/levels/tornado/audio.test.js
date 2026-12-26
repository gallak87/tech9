import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { createTornadoAudio } from './audio.js';
import { hazardZones, sampleVortex } from './hazards.js';
import { createFreightTrain } from './environment/farms.js';
import { createTornadoTrack } from './track/model.js';

// A silent graph records the nodes and controls the audio clock. Use the
// circuit's real station, wind, jump and train calculations throughout.
function scene(t, live = true) {
  const param = () => ({
    setValueAtTime(v) {
      assert.ok(Number.isFinite(v));
      this.value = v;
    },
    setTargetAtTime(v) {
      this.setValueAtTime(v);
    },
    linearRampToValueAtTime(v) {
      this.setValueAtTime(v);
    },
  });
  const sources = [];
  function node() {
    return {
      gain: param(),
      pan: param(),
      playbackRate: param(),
      frequency: param(),
      Q: param(),
      connect(target) {
        this.next = target;
        return target;
      },
      disconnect() {
        this.disconnected = true;
      },
      start(at) {
        this.at = at;
        sources.push(this);
      },
      stop(end) {
        this.end = end;
      },
    };
  }
  const context = {
    state: 'running',
    sampleRate: 8000,
    currentTime: 0,
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer(channels, n, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(n));
      return { duration: n / rate, getChannelData: (i) => data[i] };
    },
  };
  const samples = Object.fromEntries(
    ['funnel', 'diesel', 'pole', 'roof'].map((id) => [id, { id, duration: 2 }]),
  );
  const track = live ? createTornadoTrack() : null;
  const audio = createTornadoAudio(
    context,
    {},
    { track, sample: (id) => samples[id] },
  );
  t.after(() => audio.dispose());
  const camera = { matrixWorld: new Matrix4() };
  function tick(distance, frame = {}) {
    const time = (context.currentTime += 1 / 60);
    const state = { distance, speed: 163, time };
    const ship = { group: { position: track.sample(distance).position } };
    audio.update({
      mode: 'racing',
      time,
      state,
      camera,
      ship,
      settings: { reducedMotion: false },
      ...frame,
    });
    return audio.getPresentation();
  }
  return { context, track, audio, tick, sources, samples };
}

test('wind cues lead the three signed crosswinds from the side of each windsock', (t) => {
  const { track, tick, sources } = scene(t);
  for (const { warning, start, end, peak } of track.gusts) {
    assert.equal(tick(warning - 1).warning, false);
    const lead = tick(warning);
    assert.ok(lead.warning && !lead.crosswind);
    assert.equal(
      Math.sign(sources.at(-1).next.next.next.pan.value),
      Math.sign(peak),
    );
    const startIndex = sources.length;
    const gust = tick(start + 110);
    assert.ok(!gust.warning && gust.crosswind);
    // The passing funnel can open a filtered swirl on this same frame.
    const hiss = sources.slice(startIndex).find((s) => s.loop && !s.next.type);
    assert.equal(Math.sign(hiss.next.next.pan.value), Math.sign(peak));
    assert.equal(tick(end).crosswind, false);
  }
});

test('Highline flashes in flight and wrecks the farm once per stage, without replay after pause or seek', (t) => {
  const { track, audio, tick, sources, samples } = scene(t);
  const lip = track.landmarks.highline;
  tick(lip - 66);
  assert.equal(tick(lip - 64).lastCue, 'roof');
  assert.equal(tick(lip).triggerCount, 1);
  const { position, tangent } = track.sample(lip);
  const flight = {
    ship: { group: { position } },
    motion: { flight: { id: 'highline' } },
  };
  position.addScaledVector(tangent, 60);
  const flash = tick(lip, flight);
  assert.ok(flash.tornado > 0);
  assert.equal(flash.lastCue, 'thunder');
  assert.equal(tick(lip, flight).triggerCount, 2);
  assert.equal(tick(lip, { mode: 'paused' }).activeVoices, 0);
  assert.ok(sources.every((v) => v.disconnected));
  assert.equal(tick(lip, flight).triggerCount, 2);
  tick(track.length + lip - 68);
  assert.equal(tick(track.length + lip - 60).lastCue, 'pole');
  tick(2 * track.length + lip - 68);
  assert.equal(tick(2 * track.length + lip - 60).triggerCount, 3);
  assert.deepEqual(
    sources
      .filter((v) => v.buffer === samples.roof || v.buffer === samples.pole)
      .map((v) => v.buffer.id),
    ['roof', 'pole'],
  );
  tick(95);
  assert.equal(
    tick(110, { settings: { reducedMotion: true } }).triggerCount,
    3,
  );
  assert.equal(audio.trigger({ type: 'nacre-thunder' }), false);
});

test('missing damage recordings skip the whole strike, including its synthetic layer', (t) => {
  const { track, tick, sources, samples, audio } = scene(t);
  let station = track.landmarks.highline - 65;
  for (const [id, solo] of [
    ['roof', 'timber'],
    ['pole', 'wire'],
  ]) {
    const recording = samples[id];
    delete samples[id];
    tick(station - 1);
    assert.equal(tick(station + 1).triggerCount, 0);
    samples[id] = recording;
    assert.equal(tick(station + 2).lastCue, null);
    assert.ok(sources.every((source) => source.loop));
    station += track.length;
    delete samples[id];
    assert.equal(audio.audition(id), false);
    assert.equal(audio.audition(id + '-sample'), false);
    assert.equal(audio.getPresentation().activeVoices, 0);
    assert.equal(audio.audition(solo), true);
    assert.equal(audio.getPresentation().activeVoices, 1);
    audio.stop();
    sources.length = 0;
  }
});

test('engine position carries from staging into racing and both crossings can sound a horn', (t) => {
  const { track, tick, samples, sources } = scene(t);
  const train = createFreightTrain(
    { submit() {} },
    {
      atGrid: 0,
      length: 2200,
      pose(s, p) {
        p.set(s, 0, 0);
      },
    },
    track,
  );
  const ship = { group: { position: new Vector3(1390, 0, 0) } };
  train({ mode: 'countdown', ship }, 0);
  for (let i = 1; i <= 10; i++) train({ mode: 'countdown', ship }, i * 0.05);
  train({ mode: 'racing', time: 0, ship }, 0.5);
  const { boxcar, skyfall } = track.landmarks;
  const status = tick(boxcar - 156, { ship });
  assert.ok(status.train > 0.9);
  const engine = sources.find((v) => v.buffer === samples.diesel);
  // Without the half-second lead, the engine would still be on the left.
  assert.ok(engine.next.next.pan.value > 0);
  assert.equal(tick(boxcar - 154, { ship }).lastCue, 'horn');
  tick(skyfall - 76, { ship });
  assert.equal(tick(skyfall - 74, { ship }).triggerCount, 2);
});

test('every Tornado picker entry schedules a bounded, isolated real voice without a track', (t) => {
  const { audio, sources, samples } = scene(t, false);
  const ids = [
    'warning',
    'gust',
    'tornado',
    'pressure',
    'swirl',
    'funnel',
    'debris',
    'thunder',
    'diesel',
    'clatter',
    'horn',
    'train',
    'roof',
    'pole',
    'timber',
    'wire',
    'roof-sample',
    'pole-sample',
  ];
  for (const id of ids) {
    const start = sources.length;
    assert.equal(audio.audition(id), true, id);
    const voices = sources.slice(start);
    assert.ok(voices.length && voices.length <= 4);
    assert.ok(sources.slice(0, start).every((v) => v.disconnected));
    for (const source of voices) {
      assert.ok(source.end > source.at && source.end <= 3.5);
      if (source.buffer.id) continue;
      const wave = source.buffer.getChannelData(0);
      assert.ok(wave.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
      assert.ok(wave.some((v) => Math.abs(v) > 0.5));
    }
  }
  assert.equal(sources.at(-1).buffer, samples.pole);
  sources.at(-1).onended();
  assert.equal(audio.getPresentation().activeVoices, 0);
  assert.equal(audio.audition('unknown'), false);
  audio.dispose();
  assert.equal(audio.audition('horn'), false);
});

test('roadside funnels pan across the ship and impacts reuse the debris voice', (t) => {
  const { track, tick, audio, sources } = scene(t);
  function pass(distance, lateral) {
    tick(distance, { state: { distance, speed: 145, lateral, time: 0 } });
    // The first pair shares the approach with a separate windsock warning.
    const swirl = sources.findLast((s) => s.next.type === 'bandpass');
    return swirl.next.next.next.pan.value;
  }
  for (const zone of hazardZones(track).slice(0, 2)) {
    const { distance, lateral } = sampleVortex(zone, 0, 1, zone.count - 1);
    assert.ok(pass(distance, -21) < 0);
    assert.ok(pass(distance, 21) > 0);
    assert.ok(pass(distance, lateral - 2) < 0);
    assert.ok(pass(distance, lateral + 2) > 0);
  }
  assert.ok(audio.trigger({ type: 'tornado-core', payload: { spin: -1 } }));
  const core = sources.at(-1);
  assert.ok(
    audio.trigger({ type: 'tornado-debris', payload: { kind: 'hay' } }),
  );
  assert.equal(sources.at(-1).buffer, core.buffer);
  assert.ok(sources.at(-1).playbackRate.value < core.playbackRate.value);
  assert.ok(audio.trigger({ type: 'tornado-skim' }));
  assert.ok(sources.at(-1).end - sources.at(-1).at < 0.4);
  assert.equal(audio.getPresentation().triggerCount, 3);
  audio.stop();
  assert.ok(sources.every((s) => s.disconnected));
});
