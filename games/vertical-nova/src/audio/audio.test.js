import { createAlpineAudio } from '../levels/alpine/audio.js';
import { createMomijiAudio } from '../levels/momiji/audio.js';
import { umbraSamples } from '../levels/umbra/audio.js';
import { createNarrowsTrack } from '../levels/narrows/track/model.js';
import { narrowsAudio, narrowsSamples } from '../levels/narrows/audio.js';
import { panelLead } from '../levels/narrows/panels.js';
import { trains } from '../levels/narrows/trains.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCircuitAudio } from './circuit.js';
import { createCostaAudio } from '../levels/costa/audio.js';
import { createHarbourSounds } from '../levels/costa/harbour-sounds.js';
import { createCostaTrack } from '../levels/costa/track/model.js';
import { span, split } from '../levels/costa/bridges.js';
import { createJackpotAudio } from '../levels/jackpot/audio.js';
import { createJackpotTrack } from '../levels/jackpot/track/model.js';
import { createAudio } from './index.js';
import {
  createLandingAudio,
  LANDING_AUDIO_RULES,
  LANDING_SAMPLE_URL,
} from './landing.js';
import { createFreestyleAudio, FREESTYLE_SAMPLES } from '../freestyle/audio.js';
import { createPropulsion } from './propulsion.js';
import { WORLDSPIRE_PACE } from '../levels/worldspire/track/model.js';
import { getVehiclePace } from '../physics/index.js';
import { vehicleHandling } from '../ships/catalog.js';
import { createPickupAudio } from '../pickups/audio.js';
import { DEVICE_SAMPLES, deviceSample } from '../pickups/sample-cues.js';
import { deviceCue } from '../pickups/sound-design.js';
import { createSoundPreview } from './sound-preview.js';
import { soundEffects } from './sounds.js';
import { RACE_SAMPLES, fleetUpgradeCue, raceSample } from './sample-cues.js';
import { ALL_REWARDS, EQUIPMENT } from '../progression/catalog.js';
import { createLandingFeedback } from '../presentation/landing-feedback.js';
import {
  createHazardContactAudio,
  HAZARD_CONTACT_AUDIO,
} from './hazard-contact.js';

class Param {
  value = 0;
  automation = [];
  cancelAndHoldAtTime(time) {
    this.automation = [{ type: 'hold', time }];
  }
  cancelScheduledValues(time) {
    this.automation = [{ type: 'cancel', time }];
  }
  setTargetAtTime(value, time, response) {
    assert.ok(Number.isFinite(value));
    assert.ok(response > 0);
    this.value = value;
    this.automation.push({ type: 'target', value, time, response });
  }
  setValueAtTime(value, time) {
    this.value = value;
    this.automation.push({ type: 'set', value, time });
  }
  setValueCurveAtTime(curve, time, duration) {
    this.automation.push({ type: 'curve', curve, time, duration });
  }
  linearRampToValueAtTime(value, time) {
    this.value = value;
    this.automation.push({ type: 'linear', value, time });
  }
  exponentialRampToValueAtTime(value, time) {
    assert.ok(value > 0);
    this.value = value;
    this.automation.push({ type: 'exponential', value, time });
  }
}

class Context {
  state = 'suspended';
  sampleRate = 8000;
  currentTime = 0;
  destination = {};
  nodes = [];
  resumes = 0;
  closes = 0;
  failResume = false;
  node(kind) {
    const node = {
      kind,
      gain: new Param(),
      frequency: new Param(),
      playbackRate: new Param(),
      detune: new Param(),
      Q: new Param(),
      pan: new Param(),
      threshold: new Param(),
      knee: new Param(),
      ratio: new Param(),
      attack: new Param(),
      release: new Param(),
      starts: 0,
      startTimes: [],
      stops: [],
      disconnected: false,
      connect(destination) {
        this.destination = destination;
        return destination;
      },
      disconnect() {
        this.disconnected = true;
      },
      start(time = 0) {
        this.starts++;
        this.startTimes.push(time);
      },
      stop(time = 0) {
        this.stops.push(time);
      },
      setPeriodicWave() {},
    };
    this.nodes.push(node);
    return node;
  }
  createGain() {
    return this.node('gain');
  }
  createOscillator() {
    return this.node('oscillator');
  }
  createBiquadFilter() {
    return this.node('filter');
  }
  createStereoPanner() {
    return this.node('panner');
  }
  createBufferSource() {
    return this.node('buffer');
  }
  createDynamicsCompressor() {
    return this.node('compressor');
  }
  createPeriodicWave() {
    return {};
  }
  createBuffer(channels, length, rate) {
    const arrays = Array.from(
      { length: channels },
      () => new Float32Array(length),
    );
    return {
      duration: length / rate,
      getChannelData: (index) => arrays[index],
    };
  }
  async resume() {
    this.resumes++;
    if (this.failResume) throw new Error('Device unavailable');
    this.state = 'running';
  }
  async close() {
    this.closes++;
    this.state = 'closed';
  }
}
const state = { speed: 0, time: 0, steer: 0, boosting: false };
function compressorsFrom(source) {
  const compressors = [];
  for (let node = source; node; node = node.destination)
    if (node.kind === 'compressor') compressors.push(node);
  return compressors;
}

const fetchAudio = async (url) => ({
  ok: true,
  arrayBuffer: async () => new TextEncoder().encode(url).buffer,
});
function sampleContext(durations = {}) {
  const context = new Context();
  context.decodeAudioData = async (bytes) => {
    const sampleUrl = new TextDecoder().decode(bytes);
    return { duration: durations[sampleUrl] ?? 0.5, sampleUrl };
  };
  return context;
}

test('neutral landing voices require confirmed presentation events, dedupe contacts and never queue past the voice cap', async () => {
  const context = sampleContext(),
    destination = {};
  const landing = createLandingAudio(context, destination, { fetchAudio });
  await landing.prepare();
  const contact = (at, strength = 1) => ({
    type: 'landing-catch',
    payload: { id: 'course-jump', at, strength },
  });
  assert.equal(
    landing.trigger(contact(1)),
    false,
    'does not resume suspended audio',
  );
  context.state = 'running';
  for (const event of [
    { type: 'jump-transfer', payload: { outcome: 'landed' } },
    { type: 'jump-transfer', payload: { outcome: 'recovered' } },
    { type: 'freestyle-bank', payload: { landed: true } },
    { type: 'landing-catch', payload: { at: 1 } },
    contact(NaN),
    contact(-1),
    contact(1, NaN),
    contact(1, 0),
  ])
    assert.equal(landing.trigger(event), false);
  assert.equal(landing.trigger(contact(1, 0.5)), true);
  assert.equal(landing.trigger(contact(1, 0.5)), false);
  assert.equal(landing.trigger(contact(2, 3)), true);
  assert.equal(landing.trigger(contact(3)), false);
  const sources = () => context.nodes.filter((node) => node.kind === 'buffer');
  assert.equal(sources().length, LANDING_AUDIO_RULES.maxVoices);
  for (const [index, source] of sources().entries()) {
    assert.equal(source.destination.destination, destination);
    assert.equal(
      source.destination.gain.value,
      LANDING_AUDIO_RULES.gain * (index ? 1 : 0.5),
    );
    assert.equal(source.stops[0], context.currentTime + source.buffer.duration);
  }
  sources()[0].onended();
  assert.equal(
    landing.trigger(contact(3)),
    false,
    'a dropped cue cannot play late',
  );
  assert.equal(landing.trigger(contact(4)), true);
  landing.stop();
  assert.equal(landing.getPresentation().activeVoices, 0);
  assert.ok(sources().every((source) => source.disconnected));
  assert.equal(
    landing.trigger(contact(1)),
    false,
    'pause keeps contact dedupe',
  );
  landing.reset();
  assert.equal(
    landing.trigger(contact(1)),
    true,
    'a fresh attempt may reuse contact identity',
  );
  landing.dispose();
  assert.equal(landing.trigger(contact(5)), false);
  assert.equal(landing.getPresentation().activeVoices, 0);
});

test('common landing cues compose with biome audio and obey unlock, mute, pause, results, retry and disposal', async () => {
  const context = sampleContext();
  let destination,
    biomeEvents = 0,
    biomeDisposed = 0;
  const audio = createAudio({
    createContext: () => context,
    fetchAudio,
    engine: false,
    samples: {},
    environment: (_context, bus) => {
      destination = bus;
      return {
        trigger() {
          biomeEvents++;
        },
        stop() {},
        dispose() {
          biomeDisposed++;
        },
      };
    },
  });
  const contact = (at) => ({
    type: 'landing-catch',
    payload: { id: 'jump', at, strength: 0.75 },
  });
  assert.equal(audio.event(contact(1)), false);
  assert.equal(context.resumes, 0);
  await audio.unlock();
  assert.equal(
    audio.event(contact(1)),
    false,
    'unlock alone is not active driving',
  );
  audio.update(state, 0.5, true);
  audio.event({ type: 'biome-ambience' });
  assert.equal(biomeEvents, 1);
  assert.equal(audio.event(contact(1)), true);
  const source = context.nodes.find((node) => node.kind === 'buffer');
  assert.equal(
    source.destination.destination,
    destination,
    'same biome/effects bus',
  );
  assert.equal(
    biomeEvents,
    1,
    'the common cue does not duplicate into a biome owner',
  );
  assert.equal(audio.getStatus().landing.triggerCount, 1);
  for (const options of [
    { running: false },
    { running: false, countdown: true },
    { running: false, results: true },
    { running: true, volume: 0 },
  ]) {
    audio.update(state, options.volume ?? 0.5, options.running, options);
    assert.equal(audio.getStatus().landing.activeVoices, 0);
    assert.equal(audio.event(contact(2)), false);
    audio.update(state, 0.5, true);
    assert.equal(
      audio.event(contact(1)),
      false,
      'resuming cannot replay the old contact',
    );
  }
  assert.equal(audio.event(contact(2)), true);
  audio.resetEnvironment();
  assert.equal(audio.getStatus().landing.activeVoices, 0);
  assert.equal(audio.event(contact(1)), true);
  await audio.dispose();
  assert.equal(biomeDisposed, 1);
  assert.equal(audio.getStatus().landing.activeVoices, 0);
  assert.equal(audio.event(contact(3)), false);
});

test('Freestyle sounds the supported touchdown before its separate graded points reward', async () => {
  const context = sampleContext();
  const audio = createAudio({
    createContext: () => context,
    fetchAudio,
    samples: {},
    environment: createFreestyleAudio,
  });
  await audio.unlock();
  audio.update(state, 0.5, true);
  const feedback = createLandingFeedback();
  feedback.sample({ clock: 0, grounded: false });
  const contact = {
    type: 'jump-transfer',
    time: 1,
    payload: { id: 'transfer-1', outcome: 'landed' },
  };
  feedback.event(contact);
  context.currentTime = 1;
  audio.event(feedback.sample({ clock: 1, grounded: true }));
  assert.equal(audio.getStatus().landing.triggerCount, 1);
  assert.equal(audio.getPresentation().triggerCount, 0);
  const shots = () =>
    context.nodes.filter((node) => node.kind === 'buffer' && !node.loop);
  const touchdown = shots();
  assert.equal(touchdown.length, 1);
  assert.deepEqual(touchdown[0].startTimes, [1]);
  context.currentTime = 1.3;
  const event = {
    type: 'freestyle-bank',
    payload: { id: 'transfer-1', at: 1.3, landed: true },
  };
  audio.event(event);
  audio.event(event);
  assert.equal(shots().length, 2);
  assert.equal(audio.getPresentation().lastGrade, 'good');
  assert.equal(audio.getStatus().landing.triggerCount, 1);
  const reward = shots().at(-1);
  assert.equal(compressorsFrom(reward).length, 1);
  assert.deepEqual(compressorsFrom(reward), compressorsFrom(touchdown[0]));
  assert.deepEqual(reward.startTimes, [1.3]);
  assert.notEqual(reward.buffer.sampleUrl, touchdown[0].buffer.sampleUrl);
  assert.equal(audio.duration({ type: 'landing-catch' }), 0.5);
  assert.equal(audio.duration(event), 0.5);
  await audio.dispose();
});

test('Freestyle tally follows the shared pause, mute and reset lifecycle without replaying accumulated points', async () => {
  for (const cancel of ['pause', 'mute', 'reset']) {
    const context = sampleContext({ [FREESTYLE_SAMPLES.trick]: 0.06 });
    const audio = createAudio({
      createContext: () => context,
      fetchAudio,
      engine: false,
      samples: {},
      environment: createFreestyleAudio,
    });
    const frame = (points, clock) => ({
      mode: 'racing',
      motion: {
        freestyle: {
          clock,
          flight: { id: 'transfer-1', rotationPoints: points },
        },
      },
    });
    await audio.unlock();
    audio.update(state, 0.5, true);
    audio.setEnvironment(frame(0, 0));
    audio.setEnvironment(frame(100, 0.125));
    assert.equal(audio.getPresentation().triggerCount, 1);
    assert.equal(audio.getPresentation().activeVoices, 1);
    audio.event({
      type: 'freestyle-trick',
      payload: { id: 'transfer-1', kind: 'roll', ordinal: 1 },
    });
    assert.equal(audio.getPresentation().triggerCount, 1);
    if (cancel === 'pause') audio.update(state, 0.5, false);
    if (cancel === 'mute') audio.update(state, 0, true);
    if (cancel === 'reset') audio.resetEnvironment();
    assert.equal(audio.getPresentation().activeVoices, 0, cancel);
    audio.update(state, 0.5, true);
    context.currentTime += 0.2;
    audio.setEnvironment(frame(900, 2));
    assert.equal(audio.getPresentation().triggerCount, 1, cancel);
    audio.setEnvironment(frame(1000, 2.125));
    assert.equal(audio.getPresentation().triggerCount, 2, cancel);
    audio.setEnvironment({
      mode: 'racing',
      motion: { freestyle: { clock: 3 } },
    });
    assert.equal(audio.getPresentation().activeVoices, 0);
    await audio.dispose();
  }
});

test('completed-transfer feedback releases existing voices over frozen practice without admitting new cues', async () => {
  const context = sampleContext({
    [LANDING_SAMPLE_URL]: 1,
    [FREESTYLE_SAMPLES.perfect]: 2,
  });
  const audio = createAudio({
    createContext: () => context,
    fetchAudio,
    engine: false,
    samples: {},
    environment: createFreestyleAudio,
  });
  await audio.unlock();
  audio.update(state, 0.5, true);
  const contact = {
    type: 'landing-catch',
    payload: { id: 'transfer-1', at: 1, strength: 1 },
  };
  audio.event(contact);
  context.currentTime = 0.3;
  const bank = {
    type: 'freestyle-bank',
    payload: { id: 'transfer-1', at: 1.3, landed: true, perfect: true },
  };
  audio.event(bank);
  assert.ok(Math.abs(audio.finishPracticeFeedback() - 2) < 1e-12);
  audio.update(state, 0.5, false, { practiceComplete: true });
  assert.equal(audio.getStatus().audible, true);
  assert.equal(audio.getStatus().landing.activeVoices, 1);
  assert.equal(audio.getPresentation().activeVoices, 1);
  const nodes = context.nodes.length;
  audio.event({ ...contact, payload: { ...contact.payload, at: 2 } });
  audio.event({ ...bank, payload: { ...bank.payload, id: 'transfer-2' } });
  audio.event({ type: 'countdown-go' });
  assert.equal(context.nodes.length, nodes, 'a tail cannot launch new sounds');
  context.currentTime = 2.29;
  audio.update(state, 0.5, false, { practiceComplete: true });
  assert.equal(audio.getStatus().audible, true);
  context.currentTime = 2.31;
  audio.update(state, 0.5, false, { practiceComplete: true });
  assert.equal(audio.getStatus().audible, false);
  assert.equal(audio.getStatus().landing.activeVoices, 0);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.update(state, 0.5, false, { practiceComplete: true });
  assert.equal(
    audio.getStatus().audible,
    false,
    'completion cannot rearm a tail',
  );
  await audio.dispose();
});

test('practice feedback is bounded and ordinary pause, mute, retry and disposal still stop it', async () => {
  for (const cancel of [
    'pause',
    'mute',
    'retry',
    'resume',
    'suspend',
    'dispose',
  ]) {
    const context = sampleContext();
    const audio = createAudio({
      createContext: () => context,
      fetchAudio,
      engine: false,
      samples: {},
      environment: createFreestyleAudio,
    });
    await audio.unlock();
    audio.update(state, 0.5, true);
    audio.event({
      type: 'freestyle-bank',
      payload: { id: cancel, at: 1, landed: true },
    });
    assert.equal(audio.finishPracticeFeedback(), 0.5);
    audio.update(state, 0.5, false, { practiceComplete: true });
    if (cancel === 'pause') audio.update(state, 0.5, false);
    if (cancel === 'mute')
      audio.update(state, 0, false, { practiceComplete: true });
    if (cancel === 'retry') audio.resetEnvironment();
    if (cancel === 'resume') audio.cancelFeedbackTail();
    if (cancel === 'suspend') {
      context.state = 'suspended';
      audio.update(state, 0.5, false, { practiceComplete: true });
      context.state = 'running';
    }
    if (cancel === 'dispose') await audio.dispose();
    assert.equal(audio.getPresentation().activeVoices, 0, cancel);
    audio.update(state, 0.5, false, { practiceComplete: true });
    assert.equal(
      audio.getStatus().audible,
      false,
      `${cancel}: no delayed replay`,
    );
    await audio.dispose();
  }
  const context = sampleContext();
  let stopped = 0;
  const audio = createAudio({
    createContext: () => context,
    fetchAudio,
    engine: false,
    samples: {},
    environment: () => ({
      remainingSeconds: () => 30,
      stop() {
        stopped++;
      },
      dispose() {},
    }),
  });
  await audio.unlock();
  audio.update(state, 0.5, true);
  assert.equal(audio.finishPracticeFeedback(), 2);
  context.currentTime = 2.01;
  audio.update(state, 0.5, false, { practiceComplete: true });
  assert.equal(audio.getStatus().audible, false);
  assert.ok(stopped > 0);
  await audio.dispose();
});

test('boss critical audio follows real player core damage and cancels without replay on pause', async () => {
  const context = sampleContext();
  const audio = createAudio({ createContext: () => context, fetchAudio });
  await audio.unlock();
  audio.update(state, 0.35, true);
  const critical = { target: 'goliath', source: 'player', weakPoint: true };
  const samples = () =>
    context.nodes.filter(
      (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
    );
  for (const payload of [
    { ...critical, source: 'rook' },
    { ...critical, weakPoint: false },
    { ...critical, target: 'player' },
  ])
    audio.event({ type: 'interceptor-hit', payload });
  assert.equal(
    samples().length,
    0,
    'ordinary and allied hits do not claim a critical',
  );
  audio.event({ type: 'interceptor-hit', payload: critical });
  assert.equal(samples().length, 1);
  assert.equal(samples()[0].buffer.sampleUrl, RACE_SAMPLES['goliath-core-hit']);
  audio.update(state, 0.35, false);
  assert.ok(samples()[0].stops.length > 0);
  audio.update(state, 0.35, true);
  assert.equal(samples().length, 1, 'resume never replays an old critical');
  await audio.dispose();
});

test('a boss lane lock ducks only its charging voice and the return reuses the magnetic turn', async () => {
  const context = sampleContext({ [RACE_SAMPLES['goliath-charge']]: 1.4 });
  const audio = createAudio({ createContext: () => context, fetchAudio });
  await audio.unlock();
  audio.update(state, 0.35, true);
  const cue = (value) => ({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue: value },
  });
  audio.event(cue('charge'));
  const sources = () =>
    context.nodes.filter(
      (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
    );
  const charge = sources()[0];
  context.currentTime = 1;
  audio.event(cue('lock'));
  assert.equal(sources()[1].buffer.sampleUrl, RACE_SAMPLES['goliath-lock']);
  const duck = charge.destination.gain.automation.find(
    (entry) => entry.type === 'linear' && Math.abs(entry.time - 1.015) < 1e-9,
  );
  assert.ok(duck);
  assert.equal(duck.value, 0.74 * 0.25);
  assert.equal(
    charge.stops.length,
    1,
    'charging body fades down without a hard stop',
  );
  context.currentTime = 4.2;
  audio.event(cue('return'));
  assert.equal(sources().at(-1).buffer.sampleUrl, RACE_SAMPLES['goliath-turn']);
  assert.ok(
    sources()
      .at(-1)
      .destination.gain.automation.some(
        (entry) => entry.type === 'set' && entry.value === 0.55,
      ),
  );
  await audio.dispose();
});

test('Bulwark exposes eight authored moving-vault cues and only confirmed player shoulder hits', () => {
  const entries = soundEffects.filter(
    ({ group }) => group === 'Interceptor · Bulwark',
  );
  assert.equal(entries.length, 8);
  assert.equal(
    new Set(entries.map(({ event }) => raceSample(event)?.id)).size,
    8,
  );
  for (const { event, bus } of entries) {
    assert.equal(bus, 'race');
    assert.ok(RACE_SAMPLES[raceSample(event)?.id]);
  }
  assert.deepEqual(
    raceSample({
      type: 'interceptor-cue',
      payload: {
        bossId: 'bulwark',
        cue: 'return',
      },
    }),
    { id: 'bulwark-turn', gain: 0.55 },
  );
  const critical = {
    bossId: 'bulwark',
    target: 'bulwark',
    source: 'player',
    weakPoint: true,
  };
  assert.deepEqual(raceSample({ type: 'interceptor-hit', payload: critical }), {
    id: 'bulwark-core-hit',
    gain: 0.88,
  });
  for (const payload of [
    { ...critical, source: 'rook' },
    { ...critical, weakPoint: false },
    { ...critical, target: 'player' },
  ])
    assert.equal(raceSample({ type: 'interceptor-hit', payload }), null);
});

test('Bulwark rupture hands its shoulder thud and shutter tails to the counter while preserving other bosses', async () => {
  const context = sampleContext();
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue: 'fire' },
  });
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'bulwark', cue: 'expose' },
  });
  audio.event({
    type: 'interceptor-hit',
    payload: {
      bossId: 'bulwark',
      target: 'bulwark',
      source: 'player',
      weakPoint: true,
    },
  });
  const sources = () => context.nodes.filter((node) => node.buffer?.sampleUrl);
  const old = sources();
  const other = structuredClone(old[0].destination.gain.automation);
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'bulwark', cue: 'counter' },
  });
  assert.equal(
    sources().at(-1).buffer.sampleUrl,
    RACE_SAMPLES['bulwark-counter'],
  );
  for (const [index, gain] of [
    [1, 0.74],
    [2, 0.88],
  ]) {
    const duck = old[index].destination.gain.automation.find(
      (entry) => entry.type === 'linear' && entry.time === 0.015,
    );
    assert.equal(duck?.value, gain * 0.25);
  }
  assert.deepEqual(old[0].destination.gain.automation, other);
  audio.resetEnvironment();
  assert.ok(sources().every((voice) => voice.disconnected));
  await audio.dispose();
});

test('Bulwark breakwater cadence, quieter return and complete defeat release survive their real phase windows', async () => {
  const durations = {
    charge: 1.6,
    lock: 0.25,
    turn: 0.9,
    fire: 0.45,
    counter: 0.55,
    expose: 0.6,
    'core-hit': 0.35,
    disable: 1.4,
  };
  const context = sampleContext(
    Object.fromEntries(
      Object.entries(durations).map(([cue, seconds]) => [
        RACE_SAMPLES[`bulwark-${cue}`],
        seconds,
      ]),
    ),
  );
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  const sources = () => context.nodes.filter((node) => node.buffer?.sampleUrl);
  for (const [elapsed, cue] of [
    [0, 'charge'],
    [1, 'expose'],
    [1.4, 'core-hit'],
    [1.4, 'counter'],
    [4.3, 'lock'],
    [5.3, 'turn'],
    [6.2, 'fire'],
    [7.2, 'fire'],
    [8.2, 'return'],
    [12, 'disable'],
  ]) {
    context.currentTime = elapsed;
    for (const source of sources())
      if (!source.disconnected && source.stops[0] <= elapsed)
        source.onended?.();
    const before = sources().length;
    audio.event(
      cue === 'core-hit'
        ? {
            type: 'interceptor-hit',
            payload: {
              bossId: 'bulwark',
              target: 'bulwark',
              source: 'player',
              weakPoint: true,
            },
          }
        : {
            type: 'interceptor-cue',
            payload: { bossId: 'bulwark', cue, elapsed },
          },
    );
    assert.equal(
      sources().length,
      before + 1,
      `${cue} has room in the race voice budget`,
    );
    assert.equal(
      sources().at(-1).buffer.sampleUrl,
      RACE_SAMPLES[`bulwark-${cue === 'return' ? 'turn' : cue}`],
    );
    if (cue === 'disable') {
      const disable = sources().at(-1);
      assert.equal(disable.stops[0], 13.41);
      audio.update(state, 0.35, false, { results: true });
      assert.equal(disable.disconnected, false);
      audio.update(state, 0, false, { results: true });
      assert.equal(
        disable.disconnected,
        true,
        'mute still cancels the victory tail',
      );
    }
  }
  await audio.dispose();
});

test('Wraith exposes eight distinct authored auditions, its return alias and only real player capacitor hits', () => {
  const entries = soundEffects.filter(
    ({ group }) => group === 'Interceptor · Wraith',
  );
  assert.equal(entries.length, 8);
  assert.equal(
    new Set(entries.map(({ event }) => raceSample(event)?.id)).size,
    8,
  );
  for (const { event, bus } of entries) {
    assert.equal(bus, 'race');
    assert.ok(RACE_SAMPLES[raceSample(event)?.id]);
  }
  assert.deepEqual(
    raceSample({
      type: 'interceptor-cue',
      payload: {
        bossId: 'wraith',
        cue: 'return',
      },
    }),
    { id: 'wraith-turn', gain: 0.55 },
  );
  const critical = {
    bossId: 'wraith',
    target: 'wraith',
    source: 'player',
    weakPoint: true,
  };
  assert.deepEqual(raceSample({ type: 'interceptor-hit', payload: critical }), {
    id: 'wraith-core-hit',
    gain: 0.88,
  });
  for (const payload of [
    { ...critical, source: 'rook' },
    { ...critical, weakPoint: false },
    { ...critical, target: 'player' },
  ])
    assert.equal(raceSample({ type: 'interceptor-hit', payload }), null);
  assert.equal(
    raceSample({
      type: 'interceptor-cue',
      payload: {
        bossId: 'wraith',
        cue: 'recover',
      },
    }),
    null,
    'Goliath recharge does not borrow a Wraith sound',
  );
});

test('a successful Wraith counter hands off its own warning tails without ducking Goliath or player Lance', async (t) => {
  for (const phase of ['charge', 'lock', 'turn'])
    await t.test(phase, async () => {
      const context = sampleContext();
      const playerContext = sampleContext();
      const audio = createAudio({
        createContext: () => context,
        engine: false,
        fetchAudio,
      });
      const pickups = createPickupAudio({
        createContext: () => playerContext,
        fetchAudio,
      });
      await audio.unlock();
      await pickups.unlock();
      audio.update(state, 0.35, true);
      pickups.update({ volume: 0.35 }, true);
      pickups.event({
        type: 'combat-fire',
        payload: { equipment: 'lance', kind: 'lance' },
      });
      audio.event({
        type: 'interceptor-cue',
        payload: { bossId: 'goliath', cue: 'fire' },
      });
      audio.event({ type: 'impact' });
      const warning = {
        type: 'interceptor-cue',
        payload: { bossId: 'wraith', cue: phase },
      };
      audio.event(warning);
      const sources = () =>
        context.nodes.filter((node) => node.buffer?.sampleUrl);
      const old = sources();
      const playerLance = playerContext.nodes.find(
        (node) => node.buffer?.sampleUrl === DEVICE_SAMPLES['lance-fire'],
      );
      assert.ok(playerLance);
      const unchanged = [old[0], old[1], playerLance].map((voice) =>
        structuredClone(voice.destination.gain.automation),
      );
      context.currentTime = 0.1;
      audio.event({
        type: 'interceptor-cue',
        payload: { bossId: 'wraith', cue: 'counter' },
      });
      assert.equal(
        sources().at(-1).buffer.sampleUrl,
        RACE_SAMPLES['wraith-counter'],
      );
      const duck = old[2].destination.gain.automation.find(
        (entry) =>
          entry.type === 'linear' && Math.abs(entry.time - 0.115) < 1e-9,
      );
      assert.equal(duck?.value, raceSample(warning).gain * 0.25);
      for (const [index, voice] of [old[0], old[1], playerLance].entries())
        assert.deepEqual(voice.destination.gain.automation, unchanged[index]);
      audio.update(state, 0.35, false);
      assert.ok(sources().every((voice) => voice.disconnected));
      await audio.dispose();
      await pickups.dispose();
    });
});

test('Wraith disable owns a full results tail and retry silences it before the next encounter', async () => {
  const context = sampleContext({ [RACE_SAMPLES['wraith-disable']]: 1.2 });
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'wraith', cue: 'fire' },
  });
  audio.update(state, 0.35, false, { results: true });
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'wraith', cue: 'disable' },
  });
  const sources = () => context.nodes.filter((node) => node.buffer?.sampleUrl);
  const quench = sources().at(-1);
  assert.equal(quench.buffer.sampleUrl, RACE_SAMPLES['wraith-disable']);
  assert.equal(quench.stops[0], 1.21);
  audio.update(state, 0.35, false, { results: true });
  assert.equal(quench.disconnected, false);
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'wraith', cue: 'fire' },
  });
  assert.equal(sources().length, 2, 'results reject stale ion shots');
  audio.resetEnvironment();
  assert.ok(sources().every((voice) => voice.disconnected));
  audio.update(state, 0.35, true);
  assert.equal(sources().length, 2, 'retry never replays the quench');
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'wraith', cue: 'charge' },
  });
  assert.equal(sources().length, 3);
  await audio.dispose();
});

test('boss recovery ducks its own active cannon tail while retaining other cues and approved player Lance', async () => {
  const context = sampleContext({ [RACE_SAMPLES['goliath-fire']]: 0.7 });
  const playerContext = sampleContext();
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  const pickups = createPickupAudio({
    createContext: () => playerContext,
    fetchAudio,
  });
  await audio.unlock();
  await pickups.unlock();
  audio.update(state, 0.35, true);
  pickups.update({ volume: 0.35 }, true);
  pickups.event({
    type: 'combat-fire',
    payload: { kind: 'lance', equipment: 'lance' },
  });
  const playerLance = playerContext.nodes.find(
    (node) => node.buffer?.sampleUrl === DEVICE_SAMPLES['lance-fire'],
  );
  assert.ok(playerLance, 'exercise the actual approved player fire sample');
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue: 'fire' },
  });
  audio.event({ type: 'impact' });
  audio.event({
    type: 'interceptor-hit',
    payload: {
      bossId: 'goliath',
      source: 'player',
      target: 'goliath',
      weakPoint: true,
    },
  });
  const sources = context.nodes.filter((node) => node.buffer?.sampleUrl);
  const fire = sources[0];
  const unchanged = [...sources, playerLance].map((voice) =>
    structuredClone(voice.destination.gain.automation),
  );
  context.currentTime = 1 / 60;
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'wraith', cue: 'recover' },
  });
  assert.deepEqual(
    fire.destination.gain.automation,
    unchanged[0],
    'another boss cannot duck Goliath',
  );
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue: 'recover' },
  });
  const duck = fire.destination.gain.automation.find(
    (entry) =>
      entry.type === 'linear' && Math.abs(entry.time - (1 / 60 + 0.015)) < 1e-9,
  );
  assert.equal(duck?.value, 0.9 * 0.5);
  assert.equal(
    fire.stops.length,
    1,
    'retain the original fire attack and fade its remaining body',
  );
  for (const [index, voice] of [...sources, playerLance].entries())
    if (voice !== fire)
      assert.deepEqual(
        voice.destination.gain.automation,
        unchanged[index],
        'other and player envelopes stay untouched',
      );
  audio.resetEnvironment();
  assert.ok(sources.every((voice) => voice.disconnected));
  assert.equal(
    playerLance.disconnected,
    false,
    'race retry does not own the player device bus',
  );
  await audio.dispose();
  await pickups.dispose();
});

test('a real boss disable quench survives results while ending attack voices and still obeys mute', async () => {
  const context = sampleContext({ [RACE_SAMPLES['goliath-disable']]: 1.2 });
  const audio = createAudio({ createContext: () => context, fetchAudio });
  await audio.unlock();
  audio.update(state, 0.35, true);
  const event = (cue) => ({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue },
  });
  const sources = () =>
    context.nodes.filter(
      (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
    );
  audio.event(event('charge'));
  const charge = sources()[0];
  audio.event(event('disable'));
  const disable = sources()[1];
  assert.equal(disable.buffer.sampleUrl, RACE_SAMPLES['goliath-disable']);
  assert.equal(charge.stops.length, 2, 'defeat ends an unfinished attack');
  audio.update(state, 0.35, false, { results: true });
  assert.equal(
    disable.stops.length,
    1,
    'results retain the full quench release',
  );
  audio.event(event('disable'));
  audio.event(event('fire'));
  assert.equal(
    sources().length,
    2,
    'neither duplicate defeat nor attack plays in results',
  );
  audio.update(state, 0, false, { results: true });
  assert.equal(disable.stops.length, 2, 'mute still silences the finish voice');
  audio.update(state, 0.35, false, { results: true });
  assert.equal(
    sources().length,
    2,
    'restoring volume does not replay the quench',
  );
  await audio.dispose();
});

test('captured Goliath clean and recovered attack cadences reach every authored cue without exhausting voices', async (t) => {
  const durations = {
    charge: 1.4,
    lock: 0.3,
    turn: 0.8,
    fire: 0.7,
    expose: 1.1,
    recover: 0.6,
    'core-hit': 0.5,
    disable: 1.2,
  };
  // Actual accepted events from the R07 hard clean/camp browser captures.
  const sequences = {
    clean: [
      [6.8624, 'charge'],
      [7.8624, 'lock'],
      [8.2624, 'turn'],
      [9.075, 'fire'],
      [10.075, 'fire'],
      [11.0624, 'return'],
      [11.8624, 'expose'],
      [12.6333, 'core-hit'],
      [13.35, 'core-hit'],
      [39.2917, 'disable'],
    ],
    recovered: [
      [22.0775, 'charge'],
      [23.0775, 'lock'],
      [23.4775, 'turn'],
      [24.2917, 'fire'],
      [24.3083, 'recover'],
      [25.2917, 'fire'],
      [26.2775, 'return'],
      [74.8833, 'disable'],
    ],
  };
  for (const [branch, sequence] of Object.entries(sequences))
    await t.test(branch, async () => {
      const context = sampleContext(
        Object.fromEntries(
          Object.entries(durations).map(([cue, seconds]) => [
            RACE_SAMPLES[`goliath-${cue}`],
            seconds,
          ]),
        ),
      );
      const audio = createAudio({
        createContext: () => context,
        engine: false,
        fetchAudio,
      });
      await audio.unlock();
      audio.update(state, 0.35, true);
      const sources = () =>
        context.nodes.filter(
          (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
        );
      for (const [elapsed, cue] of sequence) {
        context.currentTime = elapsed;
        for (const source of sources())
          if (!source.disconnected && source.stops[0] <= elapsed)
            source.onended?.();
        const before = sources().length;
        audio.event(
          cue === 'core-hit'
            ? {
                type: 'interceptor-hit',
                payload: {
                  source: 'player',
                  target: 'goliath',
                  bossId: 'goliath',
                  weakPoint: true,
                },
              }
            : {
                type: 'interceptor-cue',
                payload: { bossId: 'goliath', cue, elapsed },
              },
        );
        assert.equal(
          sources().length,
          before + 1,
          `${branch}: ${cue} is audible`,
        );
        const source = sources().at(-1);
        const id = `goliath-${cue === 'return' ? 'turn' : cue}`;
        assert.equal(source.buffer.sampleUrl, RACE_SAMPLES[id]);
        assert.equal(source.startTimes[0], elapsed, 'no stale deferred attack');
        assert.ok(sources().filter((voice) => !voice.disconnected).length <= 4);
        if (cue === 'disable') {
          audio.update(state, 0.35, false, { results: true });
          assert.equal(
            source.disconnected,
            false,
            'results keep the dedicated quench',
          );
        }
      }
      await audio.dispose();
      assert.ok(sources().every((source) => source.disconnected));
    });
});

test('boss disable may arrive on the results frame, then pause, mute, retry and disposal clear it without replay', async (t) => {
  for (const cancel of ['pause', 'mute', 'retry', 'dispose'])
    await t.test(cancel, async () => {
      const context = sampleContext({ [RACE_SAMPLES['goliath-disable']]: 1.2 });
      const audio = createAudio({
        createContext: () => context,
        engine: false,
        fetchAudio,
      });
      await audio.unlock();
      audio.update(state, 0.35, true);
      audio.update(state, 0.35, false, { results: true });
      const disableEvent = {
        type: 'interceptor-cue',
        payload: { bossId: 'goliath', cue: 'disable' },
      };
      audio.event(disableEvent);
      const sources = () =>
        context.nodes.filter(
          (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
        );
      const disable = sources()[0];
      assert.ok(
        disable,
        'the actual win is heard even after results becomes active',
      );
      assert.equal(disable.stops[0], 1.21, 'the complete quench is scheduled');
      context.currentTime = 0.2;
      if (cancel === 'pause') audio.update(state, 0.35, false);
      else if (cancel === 'mute')
        audio.update(state, 0, false, { results: true });
      else if (cancel === 'retry') audio.resetEnvironment();
      else await audio.dispose();
      assert.equal(disable.disconnected, true);
      assert.equal(disable.destination.disconnected, true);
      if (cancel === 'dispose') {
        audio.update(state, 0.35, true);
        audio.event(disableEvent);
        assert.equal(await audio.unlock(), false);
        assert.equal(context.closes, 1);
      } else {
        audio.update(state, 0.35, true, { countdown: cancel === 'retry' });
        assert.equal(
          sources().length,
          1,
          'resuming never replays the cancelled win',
        );
        audio.event({
          type: 'interceptor-cue',
          payload: { bossId: 'goliath', cue: 'charge' },
        });
        assert.equal(
          sources().length,
          2,
          'a new encounter has no stale finish guard',
        );
      }
      await audio.dispose();
    });
});

test('a mid-attack retry clears overlapping boss voices before the next countdown without reloading audio', async () => {
  const context = sampleContext();
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  for (const cue of ['charge', 'fire'])
    audio.event({
      type: 'interceptor-cue',
      payload: { bossId: 'goliath', cue },
    });
  audio.event({
    type: 'interceptor-hit',
    payload: {
      source: 'player',
      target: 'goliath',
      bossId: 'goliath',
      weakPoint: true,
    },
  });
  const sources = () =>
    context.nodes.filter(
      (node) => node.kind === 'buffer' && node.buffer?.sampleUrl,
    );
  const old = sources();
  assert.equal(old.length, 3);
  const loaded = audio.getStatus().loadedSamples;
  audio.resetEnvironment();
  assert.ok(
    old.every((voice) => voice.disconnected && voice.destination.disconnected),
  );
  assert.equal(
    context.state,
    'running',
    'retry retains the unlocked audio device',
  );
  assert.deepEqual(
    audio.getStatus().loadedSamples,
    loaded,
    'decoded cues remain cached',
  );
  audio.update(state, 0.35, false, { countdown: true });
  audio.event({ type: 'countdown-beep', payload: { step: 3 } });
  assert.equal(
    sources().length,
    3,
    'the new countdown never replays stale attacks',
  );
  audio.update(state, 0.35, true);
  audio.event({
    type: 'interceptor-cue',
    payload: { bossId: 'goliath', cue: 'charge' },
  });
  assert.equal(
    sources().length,
    4,
    'fresh attacks remain available after retry',
  );
  assert.equal(sources().at(-1).disconnected, false);
  await audio.dispose();
});

test('Master scales race and device cues exactly once and Tunes remains independent', async () => {
  for (const id of ['countdown-go', 'repulsor-fire']) {
    const context = sampleContext();
    const settings = { masterVolume: 0.25, volume: 0.4, musicVolume: 0.8 };
    const statuses = [];
    let driver;
    const preview = createSoundPreview({
      getSettings: () => settings,
      onStatus: (value) => statuses.push(value),
      createRaceAudio: (options) =>
        (driver = createAudio({
          ...options,
          createContext: () => context,
          fetchAudio,
        })),
      createDeviceAudio: (options) =>
        (driver = createPickupAudio({
          ...options,
          createContext: () => context,
          fetchAudio,
        })),
      schedule: () => 0,
      cancel: () => {},
    });
    try {
      assert.equal(await preview.play(id), true, id);
      const master = context.nodes.find((node) => node.kind === 'gain').gain;
      const expected = 0.1 * (id === 'repulsor-fire' ? 0.95 : 1);
      assert.ok(Math.abs(master.value - expected) < 1e-12, id);
      settings.musicVolume = 0;
      assert.equal(preview.configure(), true);
      assert.ok(Math.abs(master.value - expected) < 1e-12, `${id}: music lane`);
      settings.masterVolume = 0;
      assert.equal(preview.configure(), false);
      assert.equal(master.value, 0, `${id}: Master silences active voices`);
      assert.equal(statuses.at(-1), 'Effects muted');
    } finally {
      preview.dispose();
      await driver?.dispose();
    }
  }
});

test('cup reward waits for the actual finish tail, survives results and cancels with its screen', async () => {
  const context = sampleContext({
    [RACE_SAMPLES['race-winner']]: 3,
    [RACE_SAMPLES['cup-champion']]: 3,
  });
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  audio.event({
    type: 'player-race-complete',
    payload: { valid: true, position: 1 },
  });
  context.currentTime = 2.4;
  audio.update(state, 0.35, false, { results: true });
  const delay = audio.event({ type: 'cup-champion' });
  const sources = context.nodes.filter((node) => node.kind === 'buffer');
  const reward = sources.at(-1);
  assert.ok(Math.abs(reward.startTimes[0] - 3.26) < 1e-9);
  assert.ok(Math.abs(delay - 0.86) < 1e-9);
  assert.ok(reward.startTimes[0] >= sources[0].stops[0] + 0.25);
  audio.event({ type: 'cup-champion' });
  assert.equal(
    context.nodes.filter((node) => node.kind === 'buffer').length,
    2,
    'only one reveal voice',
  );
  audio.update(state, 0.35, false, { results: true });
  assert.equal(reward.disconnected, false);
  audio.update(state, 0.35, false);
  assert.equal(
    reward.disconnected,
    true,
    'leaving results cancels even a scheduled reward',
  );
  audio.update(state, 0.35, false, { results: true });
  assert.ok(
    Math.abs(audio.event({ type: 'cup-champion' }) - 0.6) < 1e-9,
    'no lingering finish delay',
  );
  const next = context.nodes.filter((node) => node.kind === 'buffer').at(-1);
  audio.update(state, 0, false, { results: true });
  assert.equal(next.disconnected, true, 'mute cancels the reward');
  assert.equal(audio.event({ type: 'cup-champion' }), undefined);
  await audio.dispose();
});

test('every drop plays the original Tier III cue except Quad Core', () => {
  for (const reward of ALL_REWARDS) {
    const tier = reward.id === 'exotic-slot' ? 4 : 3;
    const cue = fleetUpgradeCue(reward.rarity);
    assert.equal(cue, `fleet-upgrade-tier-${tier}-preview`, reward.name);
    assert.ok(RACE_SAMPLES[cue].endsWith(`fleet-upgrade-tier-${tier}.wav`));
    assert.equal(raceSample({ type: cue }).gain, 0.85);
  }
});

test('an early reward cuts the finish before playing once and respects mute', async () => {
  const cue = 'fleet-upgrade-tier-3-preview';
  const context = sampleContext({
    [RACE_SAMPLES['race-winner']]: 3,
    [RACE_SAMPLES[cue]]: 1.6,
  });
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  await audio.unlock();
  audio.update(state, 0.35, true);
  audio.event({
    type: 'player-race-complete',
    payload: { valid: true, position: 1 },
  });
  audio.update(state, 0.35, false, { results: true });
  assert.equal(audio.rewardElapsed(), null);
  context.currentTime = 2.4;
  assert.equal(audio.finishPlaying(), true);
  audio.event({ type: cue });
  const [finish, reward] = context.nodes.filter(
    (node) => node.kind === 'buffer',
  );
  assert.equal(reward.buffer.sampleUrl, RACE_SAMPLES[cue]);
  assert.equal(finish.disconnected, true);
  assert.equal(audio.finishPlaying(), false);
  assert.deepEqual(reward.startTimes, [2.4]);
  context.currentTime = 3;
  context.outputLatency = 0.12;
  assert.ok(Math.abs(audio.rewardElapsed() - 0.48) < 0.001);
  context.getOutputTimestamp = () => ({
    contextTime: 2.915,
    performanceTime: performance.now(),
  });
  assert.ok(Math.abs(audio.rewardElapsed() - 0.515) < 0.001);
  audio.update(state, 0.35, false, { results: true });
  assert.equal(reward.disconnected, false);
  audio.update(state, 0, false, { results: true });
  assert.equal(reward.disconnected, true);
  assert.equal(audio.rewardElapsed(), null);
  assert.equal(audio.event({ type: cue }), undefined);
  await audio.dispose();
});

test('sample-backed device events have no alternate synthesized cue', () => {
  for (const kind of ['arc', 'repulsor', 'aegis', 'ion', 'vector'])
    for (const type of [
      'pickup-activate',
      'pickup-expire',
      'pickup-cancel',
      'shield-hit',
      'combat-fire',
      'combat-hit',
      'combat-confirm',
      'combat-contact',
    ])
      for (const shielded of [true, false]) {
        const event = { type, payload: { kind, shielded } };
        if (deviceSample(event))
          assert.deepEqual(deviceCue(event), [], `${kind} ${type} ${shielded}`);
      }
});

test('equipped abilities share their generated cues with gameplay and retain silent blocked hull hits', () => {
  assert.equal(
    deviceSample({
      type: 'jump-transfer',
      payload: { id: 'equipment-jump', outcome: 'landed' },
    }).id,
    'jump-land',
  );
  for (const payload of [
    { id: 'equipment-jump', outcome: 'recovered' },
    { id: 'course-jump', outcome: 'landed' },
  ])
    assert.equal(deviceSample({ type: 'jump-transfer', payload }), null);
  for (const { id } of EQUIPMENT.filter(({ id }) => id !== 'lance')) {
    const event = { type: 'equipment-activate', payload: { kind: id } };
    assert.equal(deviceSample(event).id, `${id}-activate`);
    assert.deepEqual(deviceCue(event), []);
    assert.ok(
      soundEffects.some(
        ({ event: cue }) => cue?.type === event.type && cue.payload.kind === id,
      ),
    );
  }
  const fire = {
    type: 'combat-fire',
    payload: { kind: 'arc', equipment: 'lance' },
  };
  assert.equal(deviceSample(fire).id, 'lance-fire');
  assert.deepEqual(deviceCue(fire), []);
  for (const type of ['combat-hit', 'combat-confirm', 'combat-contact']) {
    const event = { type, payload: { kind: 'repulsor', equipment: 'lance' } };
    assert.equal(deviceSample(event).id, 'lance-hit');
    assert.deepEqual(deviceCue(event), []);
  }
  assert.equal(
    deviceSample({
      type: 'combat-hit',
      payload: { kind: 'repulsor', equipment: 'lance', shielded: true },
    }),
    null,
  );
  assert.equal(
    deviceSample({
      type: 'combat-confirm',
      payload: { kind: 'repulsor', equipment: 'lance', shielded: true },
    }).id,
    'aegis-hit',
  );
  assert.equal(
    deviceSample({ type: 'equipment-block', payload: { kind: 'deflector' } })
      .id,
    'deflector-block',
  );
  assert.equal(
    deviceSample({ type: 'equipment-expire', payload: { kind: 'deflector' } })
      .id,
    'deflector-expire',
  );
  assert.equal(
    deviceSample({
      type: 'combat-confirm',
      payload: { kind: 'arc', shielded: true, deflected: true },
    }).id,
    'deflector-block',
  );
});

test('thruster bursts pan to opposite nozzles, release silently and free both voices', async () => {
  const context = sampleContext();
  const audio = createPickupAudio({
    createContext: () => context,
    samples: { 'thrusters-activate': DEVICE_SAMPLES['thrusters-activate'] },
    fetchAudio,
  });
  await audio.unlock();
  audio.update({ volume: 0.4 }, true);
  const payload = { kind: 'thrusters' };
  for (const direction of [1, -1])
    audio.event({
      type: 'equipment-activate',
      payload: { ...payload, direction },
    });
  audio.event({ type: 'equipment-expire', payload });
  assert.equal(audio.getStatus().shots, 2);
  const shots = context.nodes.filter(
    (node) => node.buffer?.sampleUrl === DEVICE_SAMPLES['thrusters-activate'],
  );
  const pans = shots.map((node) => node.destination.destination);
  assert.deepEqual(
    pans.map((node) => Math.sign(node.pan.value)),
    [1, -1],
  );
  shots[0].onended();
  assert.equal(pans[0].disconnected, true);
  assert.equal(pans[1].disconnected, false);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('complete device sets distinguish outgoing, incoming, blocked and grace contacts', () => {
  for (const kind of ['arc', 'repulsor']) {
    const event = (type, shielded = false) => ({
      type,
      payload: { kind, shielded },
    });
    assert.equal(deviceSample(event('combat-hit')).id, `${kind}-hit`);
    assert.equal(deviceSample(event('combat-hit', true)), null);
    assert.equal(deviceSample(event('combat-confirm')).gain, 0.6);
    assert.equal(deviceSample(event('combat-confirm', true)).id, 'aegis-hit');
    assert.equal(deviceSample(event('combat-contact')).gain, 0.35);
    assert.deepEqual(deviceCue(event('pickup-expire')), []);
  }
  assert.equal(deviceSample({ type: 'shield-hit' }).id, 'aegis-hit');
  assert.deepEqual(
    deviceSample({
      type: 'combat-confirm',
      payload: { kind: 'ion', shielded: true },
    }),
    { id: 'aegis-hit', gain: 0.6 },
  );
  assert.equal(
    deviceSample({
      type: 'combat-confirm',
      payload: { kind: 'ion', shielded: false },
    }),
    null,
    'unshielded Ion contact keeps its own cue',
  );
  for (const [type, id, gain] of [
    ['pickup-activate', 'aegis-activate', 1],
    ['pickup-expire', 'aegis-expire', 0.65],
    ['pickup-cancel', 'aegis-expire', 0.4],
  ]) {
    assert.deepEqual(deviceSample({ type, payload: { kind: 'aegis' } }), {
      id,
      gain,
    });
  }
  assert.equal(
    deviceSample({ type: 'combat-fire', payload: { kind: 'arc' } }).id,
    'arc-fire',
  );
});

test('utility events stay silent and Ion ends through its bed fade while mute remains immediate', async () => {
  const context = new Context();
  const audio = createPickupAudio({
    createContext: () => context,
    samples: {},
  });
  await audio.unlock();
  audio.update({ volume: 0.4 }, true);
  audio.setEffects({ ion: true });
  const ion = context.nodes.find(
    (node) => node.kind === 'filter' && node.frequency.value === 780,
  ).destination.gain;
  assert.ok(ion.value > 0);
  const nodes = context.nodes.length;
  for (const event of [
    ...['vector', 'aegis', 'arc', 'repulsor', 'ion'].map((kind) => ({
      type: 'pickup-unavailable',
      payload: { kind },
    })),
    { type: 'pickup-cancel', payload: { kind: 'vector' } },
    { type: 'pickup-expire', payload: { kind: 'ion' } },
  ])
    audio.event(event);
  assert.equal(context.nodes.length, nodes);
  assert.equal(audio.getStatus().shots, 0);
  audio.setEffects({});
  assert.equal(ion.automation.at(-1).type, 'target');
  assert.equal(ion.automation.at(-1).value, 0);
  assert.ok(
    ion.automation.at(-1).response >= 0.1,
    'natural end fades over a few hundred milliseconds',
  );
  audio.update({ volume: 0.4, muted: true }, true);
  assert.equal(ion.automation.at(-1).type, 'set');
  assert.equal(ion.value, 0);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('sample cues share effects mix, bounded voices, caching and pause/disposal with synthesis', async () => {
  const context = new Context();
  let fetches = 0,
    decodes = 0;
  context.decodeAudioData = async () => {
    decodes++;
    return { duration: 1.42 };
  };
  const audio = createPickupAudio({
    createContext: () => context,
    samples: { 'repulsor-fire': '/fire.wav', 'arc-hit': '/hit.wav' },
    fetchAudio: async () => {
      fetches++;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
    },
  });
  await Promise.all([audio.unlock(), audio.unlock()]);
  assert.equal(fetches, 2);
  assert.equal(decodes, 2);
  audio.update({ volume: 0.4 }, true);
  const fire = { type: 'combat-fire', payload: { kind: 'repulsor' } };
  audio.event(fire);
  assert.equal(audio.duration(fire), 1.42);
  const source = context.nodes.filter((node) => node.kind === 'buffer').at(-1);
  assert.equal(source.buffer.duration, 1.42);
  assert.equal(source.destination.destination.destination.kind, 'compressor');
  for (let n = 0; n < 6; n++)
    audio.event({ type: 'combat-contact', payload: { kind: 'arc' } });
  assert.equal(audio.getStatus().shots, 4);
  assert.ok(
    source.stops.length > 0,
    'old sample retires through the same voice budget',
  );
  audio.update({ volume: 0.4, muted: true }, true);
  assert.equal(audio.getStatus().shots, 0);
  assert.equal(source.disconnected, true);
  await audio.unlock();
  assert.equal(fetches, 2, 'decoded samples survive pause and retrigger');
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
  assert.equal(context.closes, 1);
});

test('a fresh or re-enabled pickup bus gives Arc its full attack before smoothing later volume changes', async () => {
  const context = sampleContext();
  const audio = createPickupAudio({
    createContext: () => context,
    samples: { 'arc-fire': '/arc-fire.wav' },
    fetchAudio,
  });
  await audio.unlock();
  const master = context.nodes[0].gain;
  audio.update({ volume: 0.4 }, true);
  assert.deepEqual(master.automation.at(-1), {
    type: 'set',
    value: 0.38,
    time: 0,
  });
  audio.event({ type: 'combat-fire', payload: { kind: 'arc' } });
  assert.equal(audio.getStatus().shots, 1);
  const shot = context.nodes.find(
    (node) => node.buffer?.sampleUrl === '/arc-fire.wav',
  );
  assert.equal(shot.starts, 1);
  audio.update({ volume: 0.5 }, true);
  assert.equal(master.automation.at(-1).type, 'target');
  audio.silence();
  audio.update({ volume: 0.4 }, true);
  assert.equal(master.automation.at(-1).type, 'set');
  await audio.dispose();
});

test('every Sounds entry reaches a live cue or bed, using the current sample whenever one is assigned', async () => {
  let context, driver;
  const preview = createSoundPreview({
    getSettings: () => ({ volume: 0.35 }),
    createContactAudio: (context, bus, options) =>
      createHazardContactAudio(context, bus, { ...options, fetchAudio }),
    createDeviceAudio: (options) => {
      context = sampleContext();
      driver = createPickupAudio({
        ...options,
        createContext: () => context,
        fetchAudio,
      });
      return driver;
    },
    createRaceAudio: (options) => {
      context = sampleContext();
      driver = createAudio({
        ...options,
        createContext: () => context,
        fetchAudio,
      });
      return driver;
    },
    schedule: () => 0,
    cancel: () => {},
  });
  for (const sound of soundEffects) {
    assert.equal(await preview.play(sound.id), true, sound.id);
    const status = driver.getStatus();
    assert.ok(status.loadedSamples.length <= 1, sound.id);
    if (sound.bus !== 'devices')
      assert.equal(
        status.landing.loaded,
        sound.id === 'landing-catch',
        sound.id,
      );
    if (sound.bus === 'devices') {
      if (sound.event) {
        assert.equal(driver.getStatus().shots, 1, sound.id);
        const sample = deviceSample(sound.event);
        if (sample) {
          const source = context.nodes
            .filter((node) => node.kind === 'buffer' && !node.loop)
            .at(-1);
          assert.equal(
            source.buffer.sampleUrl,
            DEVICE_SAMPLES[sample.id],
            sound.id,
          );
          assert.equal(
            context.nodes.filter((node) => node.kind === 'oscillator').length,
            0,
            'sample-only cue',
          );
        }
      } else {
        const bed = context.nodes.find(
          (node) =>
            node.kind === 'filter' &&
            node.type === 'bandpass' &&
            node.destination.gain.value > 0,
        );
        assert.ok(bed, sound.id);
      }
    } else {
      assert.equal(driver.getStatus().audible, true, sound.id);
      if (sound.circuit) {
        assert.equal(driver.getPresentation().loaded, true, sound.id);
        const sources = context.nodes.filter(
          (node) => node.kind === 'buffer' && node.buffer && node.starts,
        );
        assert.ok(sources.length, sound.id);
        preview.stop();
        await driver.dispose();
        assert.ok(
          sources.every((source) => source.disconnected),
          sound.id,
        );
        continue;
      }
      if (sound.hazard) {
        const source = context.nodes.find(
          (node) => node.kind === 'buffer' && node.loop,
        );
        assert.ok(source, sound.id);
        assert.ok(
          source.buffer.sampleUrl.includes(sound.id + '.wav'),
          'audition uses the exact gameplay texture',
        );
        assert.equal(
          context.nodes.filter((node) => node.kind === 'oscillator').length,
          0,
        );
        preview.stop();
        await driver.dispose();
        continue;
      }
      if (sound.freestyle || sound.event?.type === 'landing-catch') {
        const source = context.nodes.find(
          (node) => node.kind === 'buffer' && !node.loop,
        );
        const cue = driver.getPresentation()?.lastCue;
        assert.equal(
          source.buffer.sampleUrl,
          sound.freestyle
            ? FREESTYLE_SAMPLES[cue === 'score-tick' ? 'trick' : cue]
            : LANDING_SAMPLE_URL,
          sound.id,
        );
        assert.equal(
          context.nodes.filter((node) => node.kind === 'oscillator').length,
          0,
          'landing and reward auditions use the gameplay recording',
        );
        preview.stop();
        await driver.dispose();
        continue;
      }
      const sample = raceSample(sound.event);
      if (sample) {
        const source = context.nodes.find(
          (node) => node.kind === 'buffer' && !node.loop,
        );
        assert.equal(
          source.buffer.sampleUrl,
          (sound.samples ?? RACE_SAMPLES)[sample.id],
          sound.id,
        );
        assert.equal(
          context.nodes.filter((node) => node.kind === 'oscillator').length,
          0,
        );
      } else
        assert.ok(
          context.nodes.some(
            (node) => node.kind === 'oscillator' && node.starts,
          ),
          sound.id,
        );
    }
    preview.stop();
    await driver.dispose();
  }
  preview.dispose();
});

for (const [payload, id] of [
  [{ valid: true, position: 1 }, 'race-winner'],
  [{ valid: true, position: 2 }, 'race-finisher'],
  [{ valid: false, position: 1 }, 'race-invalid'],
]) {
  test(`${id} plays through results on the announcement bus and obeys pause`, async () => {
    const context = sampleContext({ [RACE_SAMPLES[id]]: 2.4 });
    const audio = createAudio({
      createContext: () => context,
      engine: false,
      immersion: true,
      fetchAudio,
    });
    await audio.unlock();
    audio.update(state, 0.35, true);
    const finish = {
      type: 'player-race-complete',
      payload,
    };
    audio.event(finish);
    const source = context.nodes.find((node) => node.kind === 'buffer');
    assert.equal(source.buffer.sampleUrl, RACE_SAMPLES[id]);
    assert.equal(audio.duration(finish), 2.4);
    assert.equal(source.destination.destination.destination.kind, 'compressor');
    assert.equal(source.stops.length, 1);
    assert.ok(Math.abs(source.stops[0] - 2.41) < 1e-9);
    const scheduledStops = [...source.stops];
    audio.update(state, 0.35, false, { results: true });
    assert.equal(audio.finishPlaying(), true);
    context.currentTime = 2.39;
    assert.equal(audio.finishPlaying(), true);
    context.currentTime = 2.42;
    assert.equal(audio.finishPlaying(), false, 'audio clock passed the tail');
    assert.equal(source.disconnected, false);
    assert.deepEqual(
      source.stops,
      scheduledStops,
      'results preserve the full finish tail',
    );
    const nodeCount = context.nodes.length;
    audio.event(finish);
    assert.equal(
      context.nodes.length,
      nodeCount,
      'results do not retrigger cues',
    );
    audio.update(state, 0.35, false);
    assert.equal(audio.finishPlaying(), false);
    assert.equal(source.disconnected, true);
    assert.equal(source.destination.disconnected, true);
    await audio.dispose();
  });
}

test('sample fetch failure stays silent; disposal aborts loading without starting sound', async () => {
  for (const createBus of [createPickupAudio, createAudio]) {
    const context = sampleContext();
    const audio = createBus({
      createContext: () => context,
      engine: false,
      fetchAudio: async () => ({ ok: false }),
    });
    assert.equal(await audio.unlock(), true);
    if (createBus === createAudio) audio.update(state, 1, true);
    else audio.update({ volume: 1 }, true);
    const before = context.nodes.length;
    const events =
      createBus === createAudio
        ? soundEffects
            .filter((sound) => sound.bus === 'race' && raceSample(sound.event))
            .map((sound) => sound.event)
        : [{ type: 'combat-fire', payload: { kind: 'repulsor' } }];
    for (const event of events) {
      audio.event(event);
      assert.equal(context.nodes.length, before);
      assert.equal(audio.duration(event), 0);
    }
    assert.ok(audio.getStatus().missingSamples.length > 0);
    await audio.dispose();
  }

  let signal, release;
  const pendingContext = sampleContext();
  const waiting = createPickupAudio({
    createContext: () => pendingContext,
    samples: { 'arc-hit': '/hit.wav' },
    fetchAudio: async (_, options) => {
      signal = options.signal;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
  });
  const unlock = waiting.unlock();
  await Promise.resolve();
  const disposed = waiting.dispose();
  assert.equal(signal.aborted, true);
  release({ ok: false });
  assert.equal(await unlock, false);
  await disposed;
  assert.equal(pendingContext.closes, 1);
});

test('cue-only audio omits the engine graph but keeps the actual race cues and cleanup', async () => {
  const context = new Context();
  const audio = createAudio({ createContext: () => context, engine: false });
  await audio.unlock();
  assert.equal(
    context.nodes.filter((node) => node.kind === 'oscillator').length,
    0,
  );
  assert.equal(
    context.nodes.filter((node) => node.kind === 'buffer').length,
    0,
  );
  audio.update(state, 0.35, true);
  audio.event({ type: 'countdown-beep', payload: { step: 3 } });
  const oscillator = context.nodes.find((node) => node.kind === 'oscillator');
  assert.equal(oscillator.frequency.value, 480);
  await audio.dispose();
  assert.equal(oscillator.disconnected, true);
  assert.equal(context.closes, 1);
});

test('a later gesture retries Safari audio while the first resume stays pending', async () => {
  const context = new Context();
  let unblock;
  context.resume = () => {
    if (++context.resumes === 1)
      return new Promise((resolve) => {
        unblock = resolve;
      });
    context.state = 'running';
    unblock();
    return Promise.resolve();
  };
  const audio = createAudio({ createContext: () => context });
  const pending = audio.unlock();
  const nextGesture = audio.unlock();
  assert.equal(pending, nextGesture, 'reuse one graph and its pending unlock');
  assert.equal(await nextGesture, true);
  assert.equal(context.resumes, 2);
  await audio.dispose();
});

test('listener immersion filters the complete propulsion/cue/thunder graph and device bus, then eases back to dry', async () => {
  const context = new Context();
  const audio = createAudio({
    createContext: () => context,
    nacre: true,
    immersion: true,
  });
  await audio.unlock();
  audio.update({ ...state, speed: 112, boosting: true }, 0.5, true);
  audio.setImmersion(1);
  const wet = audio.getStatus().immersion;
  assert.equal(wet.cutoff, 560);
  assert.equal(wet.gain, 0.65);
  const waterFilter = context.nodes.find(
    (node) => node.kind === 'filter' && node.frequency.value === 560,
  );
  const masterBus = context.nodes.find((node) => node.kind === 'filter');
  assert.equal(masterBus.destination, waterFilter);
  audio.event({ type: 'nacre-thunder', id: 'wet', submerged: 1 });
  audio.event({ type: 'impact' });
  const thunder = context.nodes.filter((node) => node.kind === 'buffer').at(-1);
  assert.equal(compressorsFrom(thunder).length, 2);
  let destination = thunder.destination;
  for (let n = 0; n < 10 && destination !== waterFilter; n++)
    destination = destination.destination;
  assert.equal(
    destination,
    waterFilter,
    'already-playing thunder shares the output filter',
  );
  audio.setImmersion(0.5);
  assert.ok(audio.getStatus().immersion.cutoff > wet.cutoff);
  audio.setImmersion(0);
  assert.ok(audio.getStatus().immersion.cutoff > 3000);
  assert.equal(waterFilter.frequency.automation.at(-1).response, 0.22);
  audio.update(state, 0, true);
  assert.equal(audio.getStatus().audible, false);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));

  const deviceContext = new Context();
  const devices = createPickupAudio({
    createContext: () => deviceContext,
    immersion: true,
    samples: {},
  });
  await devices.unlock();
  devices.update({ volume: 0.5 }, true, 1);
  devices.event({ type: 'pickup-activate', payload: { kind: 'vector' } });
  assert.deepEqual(devices.getStatus().immersion, wet);
  const voice = deviceContext.nodes.find((node) => node.kind === 'oscillator');
  const deviceWaterFilter = deviceContext.nodes.find(
    (node) => node.kind === 'filter' && node.frequency.value === 560,
  );
  let deviceOutput = voice.destination;
  for (let n = 0; n < 10 && deviceOutput !== deviceWaterFilter; n++)
    deviceOutput = deviceOutput.destination;
  assert.equal(
    deviceOutput,
    deviceWaterFilter,
    'device cues share the underwater output after local compression',
  );
  devices.update({ volume: 0.5 }, false, 1);
  assert.equal(devices.getStatus().shots, 0);
  devices.update({ volume: 0.5 }, true, 0);
  assert.equal(devices.getStatus().immersion.gain, 1);
  await devices.dispose();
  assert.ok(deviceContext.nodes.every((node) => node.disconnected));
});

test('unlock is lazy, coalesced, initially silent and cannot reopen after disposal', async () => {
  const context = new Context();
  let creations = 0;
  const audio = createAudio({
    createContext: () => {
      creations++;
      return context;
    },
  });
  audio.update(state, 1, true);
  assert.equal(creations, 0);
  assert.deepEqual(await Promise.all([audio.unlock(), audio.unlock()]), [
    true,
    true,
  ]);
  assert.equal(creations, 1);
  assert.equal(context.resumes, 1);
  assert.equal(
    context.nodes.find((node) => node.kind === 'gain').gain.value,
    0,
  );
  await audio.dispose();
  await audio.dispose();
  assert.equal(await audio.unlock(), false);
  assert.equal(context.closes, 1);
  assert.ok(context.nodes.every((node) => node.disconnected));
  assert.ok(
    context.nodes
      .filter((node) => node.starts)
      .every((node) => node.stops.length === 1),
  );
});

test('mute, pause and invalid volumes target silence without recreating sources', async () => {
  const context = new Context();
  const audio = createAudio({ createContext: () => context });
  await audio.unlock();
  const master = context.nodes.find((node) => node.kind === 'gain').gain;
  audio.update(state, 10, true);
  assert.equal(master.value, 1);
  const count = context.nodes.length;
  for (const [volume, running] of [
    [0, true],
    [-1, true],
    [NaN, true],
    [1, false],
  ]) {
    audio.update(state, volume, running);
    assert.equal(master.value, 0);
    assert.equal(master.automation.at(-1).type, 'target');
  }
  assert.equal(context.nodes.length, count);
  await audio.dispose();
});

test('audio-device failure releases its graph and allows a later gesture to retry', async () => {
  const failed = new Context();
  failed.failResume = true;
  const recovered = new Context();
  let attempt = 0;
  const audio = createAudio({
    createContext: () => (attempt++ ? recovered : failed),
  });
  assert.equal(await audio.unlock(), false);
  assert.equal(failed.state, 'closed');
  assert.ok(failed.nodes.every((node) => node.disconnected));
  assert.equal(await audio.unlock(), true);
  await audio.dispose();
});

test('each ship has its own drive and keeps winding up through fast descents', (t) => {
  const context = new Context();
  const propulsion = createPropulsion(context, context.destination);
  t.after(() => propulsion.dispose());
  const voices = context.nodes.filter((node) => node.kind === 'oscillator');
  const body = voices[0];
  const filter = context.nodes.find((node) => node.kind === 'filter');
  const initialNodes = context.nodes.length;
  const signatures = new Set();
  for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
    let previous = 0;
    const sweep = [400, 720, 1000, 1200, 1300, 1500, 1700, 1800, 2100];
    for (const [time, kmh] of sweep.entries()) {
      // Space updates apart to isolate steady pitch from engine load.
      propulsion.update({ ...state, shipId, speed: kmh / 3.6, time });
      assert.ok(body.frequency.value > previous, shipId);
      previous = body.frequency.value;
    }
    signatures.add(voices.map((voice) => voice.frequency.value).join(','));
    propulsion.update({ ...state, shipId, speed: 400, time: 10 });
    assert.ok(body.frequency.value < previous);
    propulsion.update({ ...state, shipId, speed: 395, time: 10.1 });
    const braking = filter.frequency.value;
    propulsion.update({ ...state, shipId, speed: 395, time: 11 });
    assert.ok(braking < filter.frequency.value, shipId);
  }
  assert.equal(signatures.size, 4);
  assert.equal(context.nodes.length, initialNodes);
  assert.ok(voices.every((voice) => voice.starts === 1));
});

test('race audio keeps the road sweep and scales only the extra pitch by upgraded course pace', async (t) => {
  const context = sampleContext();
  const audio = createAudio({ createContext: () => context, fetchAudio });
  t.after(() => audio.dispose());
  assert.ok(await audio.unlock());
  const voices = context.nodes.filter((node) => node.kind === 'oscillator');
  for (const shipId of ['kestrel', 'shrike', 'bastion', 'needle']) {
    const stock = vehicleHandling({ shipId });
    const course = getVehiclePace(shipId, WORLDSPIRE_PACE, stock);
    const upgraded = getVehiclePace(
      shipId,
      WORLDSPIRE_PACE,
      vehicleHandling({ shipId, enhancements: { speed: 3, boost: 3 } }),
    );
    const pitch = (kmh, pace) => {
      const time = ++context.currentTime;
      audio.update({ ...state, time, speed: kmh / 3.6, shipId }, 1, true, {
        pace,
      });
      return voices.map((v) => v.frequency.value);
    };
    for (const speed of [400, 900, 1300]) {
      assert.deepEqual(pitch(speed, upgraded), pitch(speed, stock));
    }
    const top = pitch(1300, stock)[0];
    const extended = pitch(1700, upgraded)[0];
    assert.ok(top < extended && extended < pitch(1700, course)[0], shipId);
    assert.ok(pitch(1700, course)[0] < pitch(1700, stock)[0], shipId);
    assert.ok(pitch(2100, upgraded)[0] > extended, shipId);
    assert.ok(pitch(1e6, upgraded)[0] <= top * 1.37);
    assert.deepEqual(pitch(900, upgraded), pitch(900, stock));
    if (shipId === 'bastion') {
      const idle = pitch(0, stock);
      const cruise = pitch(900, stock);
      assert.ok(cruise[0] > 3 * idle[0], 'Bastion core spools up');
      assert.ok(cruise[2] > 5 * idle[2], 'Bastion upper voice emerges');
    }
  }
});

test('changing hulls clears load and a held speed keeps the same voice targets', (t) => {
  const context = new Context();
  const propulsion = createPropulsion(context, context.destination);
  t.after(() => propulsion.dispose());
  const targets = () =>
    context.nodes
      .filter((node) => node.kind === 'oscillator')
      .map((node) => [node.frequency.value, node.destination.gain.value]);
  const drive = (shipId, speed, time) => {
    propulsion.update({ ...state, shipId, speed, time });
    return targets();
  };
  const steady = drive('kestrel', 140, 0);
  drive('shrike', 130, 0.05);
  drive('shrike', 139, 0.1);
  assert.deepEqual(drive('kestrel', 140, 0.15), steady);
  assert.deepEqual(drive(undefined, 140, 0.2), steady);
  assert.deepEqual(drive('unknown', 140, 0.25), steady);
  for (let i = 1; i <= 360; i++) {
    propulsion.update({ ...state, speed: 140, time: 0.25 + i / 60 });
  }
  assert.deepEqual(targets(), steady);
});

test('propulsion rises with speed/boost, eases under braking and sanitizes discontinuities', () => {
  const context = new Context();
  const propulsion = createPropulsion(context, context.destination);
  const body = context.nodes.find((node) => node.kind === 'oscillator');
  const filter = context.nodes.find((node) => node.kind === 'filter');
  propulsion.update(state);
  const idleFrequency = body.frequency.value;
  propulsion.update({ ...state, speed: 112, time: 1 });
  const cruiseFrequency = body.frequency.value;
  assert.ok(cruiseFrequency > idleFrequency);
  propulsion.update({ ...state, speed: 112, time: 1.05, boosting: true });
  assert.ok(body.frequency.value > cruiseFrequency);
  propulsion.update({ ...state, speed: 100, time: 1.1 });
  const brakeCutoff = filter.frequency.value;
  propulsion.update({ ...state, speed: 100, time: 3 });
  assert.ok(filter.frequency.value > brakeCutoff);
  propulsion.update({ ...state, speed: 0, time: 0 });
  assert.equal(body.frequency.value, idleFrequency);
  propulsion.update({ speed: Infinity, time: NaN, steer: NaN });
  assert.equal(body.frequency.value, idleFrequency);
  propulsion.dispose();
  propulsion.dispose();
  assert.ok(
    context.nodes
      .filter((node) => node.starts)
      .every((node) => node.stops.length === 1),
  );
});

test('active Slipstream shelters the airflow and restores normal boost on exit', async (t) => {
  const context = sampleContext();
  const audio = createAudio({ createContext: () => context, fetchAudio });
  t.after(() => audio.dispose());
  assert.ok(await audio.unlock());
  const update = (time, boosting, drafting = false) => {
    context.currentTime += 0.1;
    audio.update({ ...state, speed: 170, boosting, time }, 1, true, {
      drafting,
    });
  };
  update(0, false);
  const count = context.nodes.length;
  const motor = () =>
    context.nodes
      .filter((node) => node.kind === 'oscillator')
      .map((node) => [node.frequency.value, node.destination.gain.value]);
  const wind = context.nodes.find(
    (node) => node.type === 'highpass' && node.destination.type === 'lowpass',
  ).destination;
  const air = wind.destination.gain;
  const open = [air.value, wind.frequency.value];
  const quiet = context.nodes.filter(
    (node) => node.type === 'bandpass' && !node.destination.gain.value,
  );
  update(0.1, true);
  const rush = quiet.find((node) => node.destination.gain.value > 0).destination
    .gain;
  assert.equal(rush.value, 0.045);
  for (let i = 2; i <= 7; i++) update(i / 10, true);
  assert.equal(rush.value, 0.045);
  const voices = motor();
  update(0.8, true, true);
  assert.ok(air.value < open[0] && wind.frequency.value < open[1]);
  assert.equal(rush.value, 0.0225);
  assert.deepEqual(motor(), voices);
  update(0.9, true);
  assert.deepEqual([air.value, wind.frequency.value], open);
  assert.equal(rush.value, 0.045);
  update(1, false);
  assert.equal(rush.value, 0);
  assert.equal(context.nodes.length, count);
});

test('airbrake noise tracks the sliding side and clears without retriggering a voice', (t) => {
  const context = new Context();
  const drive = createPropulsion(context, context.destination);
  t.after(() => drive.dispose());
  const filter = context.nodes.find(
    (node) =>
      node.type === 'bandpass' &&
      node.destination?.destination?.kind === 'panner',
  );
  const gain = filter.destination.gain;
  const pan = filter.destination.destination.pan;
  const size = context.nodes.length;
  const update = (slide) => drive.update({ speed: 112 }, 1, undefined, slide);
  update(0.5);
  const half = gain.value;
  assert.ok(half > 0 && pan.value < 0);
  update(-1);
  assert.ok(gain.value > half && gain.value <= 0.045 && pan.value > 0);
  update(0);
  assert.equal(gain.value, 0);
  assert.equal(Math.abs(pan.value), 0);
  assert.equal(context.nodes.length, size);
});

test('collision samples keep their attack, share the voice budget and release on end/disposal', async () => {
  const context = sampleContext();
  const audio = createAudio({ createContext: () => context, fetchAudio });
  await audio.unlock();
  const before = context.nodes.length;
  audio.event({ type: 'impact' });
  assert.equal(context.nodes.length, before);
  audio.update(state, 1, true);
  for (let index = 0; index < 9; index++) audio.event({ type: 'impact' });
  assert.equal(context.nodes.length, before + 8);
  const oscillator = context.nodes[before];
  const envelope = context.nodes[before + 1];
  assert.deepEqual(envelope.gain.automation[0], {
    type: 'set',
    value: 0,
    time: 0,
  });
  assert.equal(oscillator.kind, 'buffer');
  assert.equal(oscillator.buffer.sampleUrl, RACE_SAMPLES['ship-impact']);
  assert.equal(envelope.gain.automation[1].value, 0.8);
  assert.equal(
    context.nodes.find((node) => node.kind === 'gain').gain.automation.at(-1)
      .type,
    'set',
  );
  assert.equal(audio.duration({ type: 'impact' }), 0.5);
  oscillator.onended();
  assert.equal(oscillator.disconnected, true);
  audio.event({ type: 'impact', payload: { shielded: true } });
  assert.equal(
    context.nodes.length,
    before + 8,
    'shield-hit owns the blocked collision',
  );
  audio.event({ type: 'lap' });
  assert.equal(context.nodes.length, before + 10);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Apex lights play a rising four-note cue on the existing countdown bus', async () => {
  const context = new Context();
  const audio = createAudio({ createContext: () => context });
  await audio.unlock();
  audio.update(state, 0.35, false, { countdown: true });
  const notes = [3, 2, 1, 0].map((step) => {
    const before = context.nodes.length;
    audio.event({
      type: step ? 'countdown-beep' : 'countdown-go',
      payload: { apex: true, step },
    });
    const voice = context.nodes[before];
    assert.equal(voice.type, 'triangle');
    voice.onended();
    return voice.frequency.automation[0].value;
  });
  assert.deepEqual(notes, [587.33, 739.99, 880, 1174.66]);
  await audio.dispose();
});

test('countdown has three distinct beats and a sustained higher GO tone without propulsion, and obeys pause/mute', async () => {
  const context = new Context();
  const audio = createAudio({ createContext: () => context });
  audio.event({ type: 'countdown-beep', payload: { step: 3 } });
  assert.equal(
    context.nodes.length,
    0,
    'A countdown cannot create audio before a user gesture',
  );
  await audio.unlock();
  const master = context.nodes.find((node) => node.kind === 'gain');
  const propulsionBus = context.nodes.filter((node) => node.kind === 'gain')[1];
  audio.update(state, 0.35, false, { countdown: true });
  assert.equal(master.gain.value, 0.35);
  assert.equal(
    propulsionBus.gain.value,
    0,
    'Countdown opens cue audio without the engine bed',
  );
  const voices = [];
  for (const step of [3, 2, 1]) {
    const before = context.nodes.length;
    audio.event({ type: 'countdown-beep', payload: { step } });
    const voice = context.nodes[before];
    voices.push(voice);
    assert.equal(voice.kind, 'oscillator');
    assert.ok(voice.stops[0] > context.currentTime + 0.25);
    assert.ok(
      voice.stops[0] < context.currentTime + 0.35,
      'Ready beat leaves clear silence before the next second',
    );
    voice.onended();
  }
  const beforeGo = context.nodes.length;
  audio.event({ type: 'countdown-go', payload: {} });
  const go = context.nodes[beforeGo];
  const goEnvelope = context.nodes[beforeGo + 1].gain.automation;
  assert.ok(
    go.frequency.automation[0].value > voices[0].frequency.automation[0].value,
  );
  assert.ok(go.stops[0] > context.currentTime + 0.7);
  assert.ok(go.stops[0] < context.currentTime + 0.85);
  assert.ok(
    goEnvelope.some(
      (entry) =>
        entry.type === 'set' &&
        entry.value > 0 &&
        entry.time > context.currentTime + 0.5,
    ),
    'GO sustains before its smooth release',
  );
  assert.equal(goEnvelope.at(-1).value, 0);
  assert.equal(voices.length, 3);
  audio.update(state, 0.35, false);
  assert.equal(master.gain.value, 0);
  assert.equal(go.disconnected, true, 'Pause immediately releases the GO cue');
  const pausedCount = context.nodes.length;
  audio.event({ type: 'countdown-beep', payload: { step: 1 } });
  assert.equal(context.nodes.length, pausedCount);
  audio.update(state, 0, false, { countdown: true });
  audio.event({ type: 'countdown-beep', payload: { step: 1 } });
  assert.equal(
    context.nodes.length,
    pausedCount,
    'Master mute suppresses cue creation',
  );
  audio.update(state, 0.35, true);
  assert.equal(
    propulsionBus.gain.value,
    1,
    'GO enables the existing propulsion graph',
  );
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Nacre thunder respects unlock, master mute, pause, reset and baseline isolation', async () => {
  const context = new Context();
  const audio = createAudio({ createContext: () => context, nacre: true });
  const event = {
    type: 'nacre-thunder',
    id: 'storm-0',
    submerged: 0,
    pan: 0.1,
  };
  audio.event(event);
  assert.equal(audio.getPresentation(), null);
  await audio.unlock();
  audio.update(state, 0, true);
  audio.event(event);
  assert.equal(audio.getPresentation().triggerCount, 0);
  audio.update(state, 0.35, true);
  audio.event(event);
  assert.equal(audio.getPresentation().activeVoices, 1);
  assert.equal(audio.getPresentation().triggerCount, 1);
  audio.update(state, 0.35, false);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.event({ ...event, id: 'storm-1' });
  assert.equal(audio.getPresentation().triggerCount, 1);
  audio.update(state, 0.35, true);
  audio.event({ ...event, id: 'storm-2' });
  audio.resetEnvironment();
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.event({ ...event, id: 'storm-3' });
  audio.update(state, 0, true);
  assert.equal(audio.getPresentation().activeVoices, 0);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));

  const baseline = createAudio({ createContext: () => new Context() });
  await baseline.unlock();
  baseline.update(state, 1, true);
  baseline.event(event);
  assert.equal(baseline.getPresentation(), null);
  await baseline.dispose();
});

test('Glasswake surf sound uses the shared master bus and obeys unlock, mute, pause, reset and disposal', async () => {
  const { createGlasswakeAudio } = await import('../levels/glasswake/audio.js');
  const context = new Context();
  const audio = createAudio({
    createContext: () => context,
    environment: createGlasswakeAudio,
  });
  const event = {
    type: 'glasswake-surf',
    payload: { id: 'ridge', active: true, side: 1 },
  };
  audio.event(event);
  assert.equal(context.nodes.length, 0);
  await audio.unlock();
  audio.update(state, 0.35, false, { countdown: true });
  audio.event(event);
  assert.equal(
    audio.getPresentation().triggerCount,
    0,
    'countdown does not play surf events',
  );
  audio.update(state, 0, true);
  audio.event(event);
  assert.equal(audio.getPresentation().triggerCount, 0);
  audio.update(state, 0.35, true);
  audio.event(event);
  audio.event(event);
  assert.equal(audio.getPresentation().triggerCount, 1);
  assert.equal(audio.getPresentation().activeVoices, 1);
  // All three currents share one pressure sample.
  const openingVoice = context.nodes.filter((n) => n.kind === 'buffer').at(-1);
  openingVoice.onended();
  const secondCue = {
    type: 'glasswake-surf',
    payload: { id: 'crown', active: true, side: 1 },
  };
  audio.event(secondCue);
  audio.event(secondCue);
  assert.equal(audio.getPresentation().triggerCount, 2);
  assert.equal(audio.getPresentation().activeVoices, 1);
  assert.equal(
    context.nodes.filter((n) => n.kind === 'buffer').at(-1).buffer,
    openingVoice.buffer,
  );
  audio.event({ type: 'glasswake-surf', payload: { active: false } });
  assert.equal(audio.getPresentation().triggerCount, 2);
  audio.update(state, 0.35, false);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.event(event);
  assert.equal(audio.getPresentation().triggerCount, 2);
  audio.update(state, 0.35, true);
  audio.event(event);
  audio.resetEnvironment();
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.event(event);
  audio.update(state, 0, true);
  assert.equal(audio.getPresentation().activeVoices, 0);
  await audio.dispose();
  await audio.dispose();
  assert.equal(context.closes, 1);
  assert.ok(context.nodes.every((n) => n.disconnected));
  const ordinary = createAudio({ createContext: () => new Context() });
  await ordinary.unlock();
  ordinary.update(state, 1, true);
  ordinary.event(event);
  assert.equal(ordinary.getPresentation(), null);
  await ordinary.dispose();
});

test('world contact audio prepares on unlock and shares effects volume, pause, mute and reset ownership', async () => {
  const context = sampleContext();
  const audio = createAudio({
    createContext: () => context,
    engine: false,
    samples: {},
    environment: (ctx, bus) =>
      createHazardContactAudio(ctx, bus, {
        readFeedback: (frame) => frame.feedback,
        fetchAudio,
      }),
  });
  const frame = { mode: 'racing', feedback: { contact: 1, envelope: 1 } };
  audio.setEnvironment(frame);
  assert.equal(context.nodes.length, 0);
  await audio.unlock();
  assert.equal(
    audio.getPresentation().loaded,
    true,
    'unlock prepares the optional world sample',
  );
  audio.setEnvironment(frame);
  assert.equal(
    audio.getPresentation().starts,
    0,
    'a running audio device is not a running race',
  );
  audio.update(state, 0.4, true);
  audio.setEnvironment(frame);
  const source = context.nodes.find((node) => node.kind === 'buffer');
  assert.equal(source.destination.gain.value, HAZARD_CONTACT_AUDIO.gain);
  assert.equal(
    source.destination.destination.kind,
    'filter',
    'contact joins the existing world bus',
  );
  const master = context.nodes.find(
    (node) => node.kind === 'gain' && node.destination === context.destination,
  );
  assert.equal(
    master.gain.value,
    0.4,
    'the shared master scales contact exactly once',
  );
  assert.doesNotThrow(
    () => audio.event({ type: 'impact' }),
    'frame-only environment owners need no event handler',
  );
  audio.update(state, 0, true);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.setEnvironment(frame);
  assert.equal(audio.getPresentation().starts, 1);
  audio.update(state, 0.4, true);
  audio.setEnvironment(frame);
  assert.equal(audio.getPresentation().starts, 2);
  audio.update(state, 0.4, false);
  audio.setEnvironment(frame);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.update(state, 0.4, false, { results: true });
  audio.setEnvironment(frame);
  assert.equal(
    audio.getPresentation().activeVoices,
    0,
    'results never become contact ambience',
  );
  audio.update(state, 0.4, true);
  audio.setEnvironment(frame);
  audio.resetEnvironment();
  assert.equal(audio.getPresentation().activeVoices, 0);
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Costa voices leave headroom and release the horn and bell cleanly', () => {
  const context = new Context();
  context.sampleRate = 48000;
  const sounds = createHarbourSounds(context);
  for (const [id, sound] of Object.entries(sounds)) {
    const data = sound.getChannelData(0);
    const peak = data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    assert.ok(peak > 0.08 && peak < 0.6, id);
    if (id === 'horn' || id === 'bell') {
      assert.ok(Math.abs(data.at(-1)) < 0.001, id);
      assert.equal(data[0], 0);
    }
  }
});

test('Costa follows both lift approaches, the Regina liner and the covered bypass', () => {
  const context = new Context();
  context.state = 'running';
  const track = createCostaTrack();
  const [porto, regina] = track.bridges;
  const audio = createCostaAudio(context, {}, { track });
  function cross(jump, offset, time, lateral = 0) {
    const state = {
      distance: jump.takeoff + offset,
      time,
      speed: 155,
      lateral,
    };
    context.currentTime += 0.02;
    audio.update({ mode: 'racing', state: Object.freeze(state) });
    return audio.getPresentation();
  }
  const reset = () => audio.update({ mode: 'paused' });
  for (const jump of track.bridges) {
    reset();
    const start = cross(jump, -span - 94, 6);
    assert.deepEqual(start.activeLoops, ['hydraulics']);
    const bell = cross(jump, -span - 91, 6.02);
    assert.equal(bell.lastCue, 'bell');
    assert.equal(cross(jump, -span - 91, 6.02).activeVoices, bell.activeVoices);
    cross(jump, -span - 44, 6.26);
    assert.equal(
      cross(jump, -span - 42, 6.28).activeVoices,
      bell.activeVoices + 1,
    );
    assert.deepEqual(cross(jump, 65, 8).activeLoops, []);
    assert.deepEqual(cross(jump, 68, 8.02, split).activeLoops, ['gallery']);
    assert.deepEqual(cross(jump, 71, 8.04, split - 0.01).activeLoops, []);
  }
  for (const [jump, time, cue] of [
    [porto, 7, null],
    [regina, 22, 'horn'],
    [regina, 74, null],
  ]) {
    reset();
    cross(jump, -39, time);
    assert.equal(cross(jump, -36, time + 0.02).lastCue, cue);
    assert.equal(cross(jump, -39, time - 1).lastCue, null, 'seek');
  }
  reset();
  const corniche = track.jumps.find((j) => j.id === 'corniche');
  cross(corniche, -span - 94, 6);
  assert.equal(cross(corniche, -span - 91, 6.02).activeVoices, 0);
  assert.equal(cross(corniche, 65, 8, split).activeVoices, 0);
  assert.equal(audio.getPresentation().activeVoices, 0);
  audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
  assert.equal(audio.audition('horn'), false);
});

test('circuit wind tracks absolute speed, view and flight and releases on pause', async (t) => {
  const context = sampleContext();
  const track = createJackpotTrack();
  const audio = createAudio({
    createContext: () => context,
    samples: {},
    engine: false,
    fetchAudio,
    environment: (ctx, bus) =>
      createCircuitAudio(ctx, bus, {
        createWorld: createJackpotAudio,
        track,
        showTime: () => context.currentTime,
        samples: {},
        flybys: [90],
        fetchAudio,
      }),
  });
  t.after(() => audio.dispose());
  await audio.unlock();
  const read = () => audio.getPresentation().flight;
  function step(kmh, distance, flight, cockpit = false) {
    const time = (context.currentTime += 0.02);
    const state = { speed: kmh / 3.6, distance, time, lateral: 0 };
    const pose = track.sample(distance);
    audio.update(state, 0.5, true);
    audio.setEnvironment({
      mode: 'racing',
      state,
      cockpit,
      motion: { mode: flight ? 'flight' : 'magnetic', flight },
      settings: { reducedMotion: false },
      ship: { group: pose },
      camera: pose,
    });
    return read();
  }
  assert.equal(step(50, 72).pressure, 0);
  assert.equal(step(240, 72).pressure, 0);
  const cruise = step(400, 74).pressure;
  const fast = step(700, 78).pressure;
  assert.ok(cruise > 0 && fast > cruise);
  assert.ok(step(700, 82, null, true).pressure < fast);
  assert.equal(read().passes, 1);
  assert.equal(step(700, 82).passes, 1);
  const draft = step(1000, 82).pressure;
  const peak = step(1300, 82).pressure;
  assert.ok(fast < draft && draft < peak);
  assert.equal(peak, 0.22);
  assert.equal(step(1500, 82).pressure, peak);
  assert.equal(step(1300, 82, null, true).pressure, 0.14);
  assert.equal(step(700, 1095).passes, 1, 'no flyby on seek');
  const jump = { elapsed: 0.1, velocity: [0, 19, 170] };
  audio.event({ type: 'jump-launch', payload: { id: 'highline', speed: 170 } });
  assert.equal(read().lastCue, 'release');
  const lift = step(700, 1096, jump).turbulence;
  jump.elapsed = 1.1;
  const level = step(700, 1096, jump).turbulence;
  jump.velocity[1] = -56;
  assert.ok(
    lift > 0 && level > lift && step(700, 1096, jump).turbulence > level,
  );
  const dive = step(1700, 1096, { elapsed: 2, velocity: [0, -90, 450] });
  assert.equal(dive.pressure, peak / 2);
  assert.equal(dive.turbulence, 0.155 / 2);
  assert.equal(step(1300, 1097).pressure, peak);
  assert.equal(step(700, 1300).turbulence, 0);
  audio.event({ type: 'jump-transfer', payload: { outcome: 'landed' } });
  assert.equal(read().lastCue, 'release', 'no sound on tentative contact');
  const catchAt = (at, strength) => ({
    type: 'landing-catch',
    payload: { id: 'highline', at, strength },
  });
  audio.event(catchAt(1, 0.7));
  assert.equal(
    read().lastCue,
    'release',
    'short flights retain the original catch',
  );
  audio.event(catchAt(2, 1));
  assert.equal(read().lastCue, 'compression');
  const count = context.nodes.length;
  assert.equal(audio.event(catchAt(2, 1)), false);
  assert.equal(context.nodes.length, count);
  audio.update(state, 0.5, false);
  assert.equal(read().pressure, 0);
  assert.ok(
    context.nodes
      .filter((n) => n.kind === 'buffer')
      .every((n) => n.disconnected),
  );
  step(700, 81.5);
  assert.equal(read().passes, 0);
  audio.event({
    type: 'jump-launch',
    payload: { id: 'equipment-jump', speed: 170 },
  });
  assert.equal(read().lastCue, null);
  audio.update(state, 0, true);
  assert.equal(read().pressure, 0);
});

test('Narrows uses live deck crossings, accepted shifts and the nearest train car', async (t) => {
  const context = sampleContext();
  context.sampleRate = 48000;
  const track = createNarrowsTrack();
  const audio = createAudio({
    createContext: () => context,
    samples: {},
    engine: false,
    fetchAudio,
    environment: (ctx, bus) => narrowsAudio(ctx, bus, { track, fetchAudio }),
  });
  t.after(() => audio.dispose());
  await audio.unlock();
  const player = track.sample(0).position;
  const right = [1, 0, 0];
  function step(distance, upper = false, reducedMotion = false) {
    const time = (context.currentTime += 0.02);
    const state = { distance, time, speed: 178, lateral: 0 };
    audio.update(state, 0.5, true);
    audio.setEnvironment({
      mode: 'racing',
      state,
      motion: { mode: 'magnetic', polarity: { upper } },
      settings: { reducedMotion },
      ship: { group: { position: player } },
      camera: { matrixWorld: { elements: right } },
    });
    return audio.getPresentation();
  }
  const first = track.panels[0].start - panelLead;
  const last = track.panels.at(-1).start - panelLead;
  assert.equal(step(first - 1).lastCue, null);
  assert.equal(step(first + 1).lastCue, 'approach');
  assert.equal(step(first + 2).activeVoices, 1);
  function shift(type, upper) {
    audio.event({ type, payload: { upper } });
    return audio.getPresentation().lastCue;
  }
  assert.equal(shift('polarity-launch', true), 'rise');
  assert.equal(shift('polarity-land', true), 'lock');
  assert.equal(shift('polarity-launch', false), 'fall');
  assert.equal(shift('polarity-land', false), 'lock');
  assert.equal(shift('narrows-arc', false), 'shock');
  const shots = context.nodes.filter((n) => n.kind === 'buffer' && !n.loop);
  assert.equal(shots.length, 6);
  assert.deepEqual(
    shots.slice(0, 5).map((n) => n.buffer.sampleUrl),
    ['approach', 'transfer', 'lock', 'transfer', 'lock'].map(
      (id) => narrowsSamples[id],
    ),
  );
  audio.update(state, 0, true);
  assert.equal(shift('polarity-launch', true), null, 'muted');
  assert.equal(step(first - 1).lastCue, null);
  assert.equal(step(last + 1, true).lastCue, null, 'seek');
  assert.equal(step(last - 1).lastCue, null);
  assert.equal(step(last + 1).lastCue, null, 'no floor prompt at merge');
  step(track.length + last - 1, true);
  assert.equal(step(track.length + last + 1, true).lastCue, 'approach');
  trains.set(track, [player.clone().setX(-90), player.clone().setX(35)]);
  step(last + 4);
  const rail = context.nodes.findLast((n) => n.loop);
  const level = rail.destination;
  assert.equal(level.gain.value, 1);
  assert.ok(level.destination.pan.value > 0);
  right[0] = -1;
  step(last + 7, true);
  assert.ok(level.destination.pan.value < 0);
  step(last + 10, true, true);
  assert.equal(level.gain.value, 0);
  audio.update(state, 0.5, false);
  assert.equal(audio.getPresentation().activeVoices, 0);
  assert.equal(rail.disconnected, true);
  assert.equal(step(last + 13).lastCue, null);
  audio.resetEnvironment();
  assert.equal(audio.getPresentation().activeVoices, 0);
  for (const node of [shots.at(-1), rail]) {
    const peak = node.buffer
      .getChannelData(0)
      .reduce((p, v) => Math.max(p, Math.abs(v)), 0);
    assert.ok(peak > 0.05 && peak < 0.6);
  }
});

test('Kowloon Express follows the wake without triggering equipment or stacking voices', async (t) => {
  const context = sampleContext();
  const track = createNarrowsTrack();
  const audio = narrowsAudio(context, context.destination, {
    track,
    fetchAudio,
  });
  t.after(() => audio.dispose());
  await context.resume();
  await audio.prepare();
  const step = (strength, upper = true, mode = 'magnetic') => {
    const time = (context.currentTime += 0.04);
    const distance = track.landmarks.train + 300 + 150 * time;
    audio.update({
      mode: 'racing',
      time,
      state: { distance, time, speed: 150, lateral: -10 },
      motion: { mode, polarity: { upper, draft: strength } },
      ship: { group: { position: track.sample(distance).position } },
      settings: {},
    });
  };
  const sources = () =>
    context.nodes.filter((n) => n.buffer?.sampleUrl === narrowsSamples.draft);
  audio.trigger({ type: 'express-draft', payload: { upper: true } });
  step(1, false);
  step(1, true, 'recovery');
  assert.equal(sources().length, 0);
  step(0.35);
  const [loop] = sources();
  assert.equal(loop.buffer.sampleUrl, narrowsSamples.draft);
  assert.equal(loop.loop, true);
  assert.equal(loop.destination.gain.value, 0.35);
  step(0);
  assert.equal(loop.destination.gain.value, 0);
  step(1);
  assert.equal(loop.destination.gain.value, 1);
  assert.equal(sources().length, 1);
  assert.equal(loop.stops.length, 0);
  for (let i = 0; i < 9; i++) step(0);
  assert.equal(loop.stops.length, 1);
  loop.onended();
  assert.equal(audio.getPresentation().activeVoices, 0);
  step(1);
  assert.equal(sources().length, 2);
  audio.stop();
  assert.ok(sources().every((node) => node.disconnected));
});

test('Narrows full audition uses all four race masters and skips an incomplete bank', async (t) => {
  const sequence = soundEffects.find((s) => s.id === 'narrows-sequence');
  for (const missing of [null, narrowsSamples.lock]) {
    const context = sampleContext();
    const preview = sequence.circuit(context, context.destination, {
      fetchAudio: (url) => (url === missing ? { ok: false } : fetchAudio(url)),
    });
    t.after(() => preview.dispose());
    await preview.prepare();
    assert.equal(preview.getPresentation().loaded, !missing);
    assert.equal(preview.trigger(sequence.event), !missing);
    const voices = context.nodes.filter((n) => n.kind === 'buffer');
    if (missing) {
      assert.equal(voices.length, 0);
      continue;
    }
    assert.deepEqual(
      voices.map((n) => n.buffer.sampleUrl),
      Object.values(narrowsSamples),
    );
    assert.deepEqual(
      voices.flatMap((n) => n.startTimes),
      [0.16, 1.13, 1.87, 2.16],
    );
    const [flow] = voices.at(-1).destination.gain.automation;
    assert.equal(flow.curve[0], 0);
    assert.equal(flow.curve.at(-1), 0);
    assert.equal(Math.max(...flow.curve), 1);
    assert.ok(sequence.seconds >= flow.time + flow.duration);
    preview.stop();
    assert.ok(voices.every((node) => node.disconnected));
  }
});

test('circuit preview only requests the selected layer and reports a missing recording', async () => {
  const fetched = [],
    status = [];
  const preview = createSoundPreview({
    onStatus: (message) => status.push(message),
    createRaceAudio: (options) =>
      createAudio({
        ...options,
        createContext: () => sampleContext(),
        fetchAudio: async (url) => {
          if (url.includes('/circuits/')) {
            fetched.push(url.split('/').pop());
            return { ok: false };
          }
          return fetchAudio(url);
        },
      }),
  });
  try {
    assert.equal(await preview.play('tornado-train'), false);
    assert.equal(status.at(-1), 'Sample unavailable: tornado-train');
    for (const cue of ['bell', 'hydraulics', 'horn', 'gallery'])
      assert.equal(await preview.play('costa-' + cue), true);
    for (const cue of ['capture', 'ichi', 'ni', 'san', 'accent', 'sequence'])
      assert.equal(await preview.play('momiji-' + cue), true);
    assert.equal(await preview.play('tornado-horn'), true);
    assert.equal(await preview.play('tornado-roof'), false);
    assert.equal(status.at(-1), 'Sample unavailable: tornado-roof');
    assert.equal(await preview.play('tornado-timber'), true);
    assert.equal(await preview.play('jackpot-crown'), false);
    assert.equal(status.at(-1), 'Sample unavailable: jackpot-crown');
    assert.equal(await preview.play('jackpot-motor'), true);
    assert.deepEqual(fetched, ['diesel.wav', 'roof.wav', 'fountain.wav']);
  } finally {
    preview.dispose();
  }
});

function samplePeak(samples) {
  return samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

test('Alpine flight cues leave headroom for the engine', async () => {
  const context = new Context();
  await context.resume();
  const audio = createAlpineAudio(context, {});
  for (const id of [
    'ready',
    'deploy',
    'charge',
    'release',
    'tuck',
    'landing',
  ]) {
    assert.ok(audio.audition(id));
    const samples = context.nodes
      .findLast((node) => node.buffer)
      .buffer.getChannelData(0);
    const peak = samplePeak(samples);
    assert.ok(peak < 0.9 && peak > 0.1, id);
  }
  audio.dispose();
});

test('Alpine turbine follows charge and cuts out for the release signal', async () => {
  const context = new Context();
  await context.resume();
  const payload = { id: 'lauber' };
  const audio = createAlpineAudio(context, {}, { track: { jumps: [payload] } });
  const update = (charge, ready = false) =>
    audio.update({
      mode: 'racing',
      state,
      motion: { mode: 'flight', glide: { open: true, charge, ready } },
    });
  update(0.1);
  const turbine = context.nodes.find((node) => node.loop);
  const low = turbine.playbackRate.value;
  update(0.9);
  assert.ok(turbine.playbackRate.value > low);
  assert.equal(audio.getPresentation().activeVoices, 1);
  assert.ok(audio.trigger({ type: 'alpine-release', payload }));
  update(1, true);
  assert.ok(turbine.playbackRate.value < 1.7);
  assert.equal(turbine.destination.gain.value, 0);
  assert.deepEqual(turbine.stops, [0.025]);
  turbine.onended();
  assert.equal(turbine.disconnected, true);
  assert.equal(audio.getPresentation().lastCue, 'release');
  assert.ok(audio.trigger({ type: 'alpine-supercharge', payload }));
  assert.equal(audio.getPresentation().lastCue, 'landing');
  audio.update({ mode: 'paused' });
  assert.equal(audio.getPresentation().activeVoices, 0);
  assert.ok(audio.audition('sequence'));
  audio.dispose();
  assert.equal(audio.getPresentation().activeVoices, 0);
});

test('Momiji plays only accepted captures and releases, with a second voice for timing', async () => {
  const context = new Context();
  const owner = createMomijiAudio(context, context.destination);
  const payload = { id: 'ichi', side: -1 };
  const capture = { type: 'momiji-capture', payload };
  const release = { type: 'momiji-release', payload };
  assert.equal(owner.trigger(capture), false);
  await context.resume();
  assert.equal(owner.trigger({ type: 'jump-launch', payload }), false);
  assert.equal(owner.trigger(capture), true);
  assert.equal(owner.trigger(release), true);
  assert.equal(owner.getPresentation().activeVoices, 2);
  owner.stop();
  assert.equal(owner.getPresentation().activeVoices, 0);
  for (const id of ['ichi', 'ni', 'san']) {
    owner.trigger({ ...release, payload: { ...payload, id, timed: true } });
  }
  assert.equal(owner.getPresentation().activeVoices, 6);
  const bells = context.nodes.filter(
    (n) => n.kind === 'buffer' && n.buffer.duration > 3 && !n.disconnected,
  );
  assert.equal(new Set(bells.map((n) => n.playbackRate.value)).size, 3);
  for (const bell of bells) {
    const peak = bell.buffer
      .getChannelData(0)
      .reduce((p, v) => Math.max(p, Math.abs(v)), 0);
    assert.ok(peak > 0.1 && peak < 1);
  }
  owner.dispose();
  assert.ok(bells.every((n) => n.disconnected));
  assert.equal(owner.trigger(capture), false);
});

test('Asterion clamp release uses the race bus and stops on mute, pause and retry', async () => {
  const { orbitalAudio } = await import('../levels/orbital/audio.js');
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...orbitalAudio,
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  const release = { type: 'orbital-release' };
  await audio.unlock();
  const count = () => audio.getPresentation().activeVoices;
  audio.update(state, 0.35, false, { countdown: true });
  audio.event(release);
  assert.equal(count(), 0);
  audio.update(state, 0.35, true);
  audio.event(release);
  const voices = context.nodes.filter((n) => n.kind === 'buffer' && n.starts);
  assert.deepEqual(
    voices.map((n) => n.startTimes[0]),
    [0, 0.18, 0.21],
  );
  assert.equal(voices[0].buffer, voices[1].buffer);
  assert.ok(voices[0].destination.pan.value < 0);
  assert.ok(voices[1].destination.pan.value > 0);
  assert.equal(audio.getPresentation().lastCue, 'release');
  audio.update(state, 0.35, false);
  assert.equal(count(), 0);
  assert.ok(voices.every((n) => n.disconnected && n.stops.length));
  for (const { buffer } of [voices[0], voices[2]]) {
    const peak = samplePeak(buffer.getChannelData(0));
    assert.ok(peak > 0.1 && peak < 1);
  }
  audio.update(state, 0, true);
  audio.event(release);
  assert.equal(count(), 0);
  audio.update(state, 0.35, true);
  audio.event(release);
  assert.equal(count(), 3);
  audio.resetEnvironment();
  assert.equal(count(), 0);
  await audio.dispose();
  assert.ok(context.nodes.every((n) => n.disconnected));
});

test('Vesper follows solved sap and spill cues without replaying impact after seek, pause, mute or retry', async () => {
  const { vesperAudio } = await import('../levels/vesper-forest/audio.js');
  const { spill } = await import('../levels/vesper-forest/spill-phase.js');
  const { createVesperTrack } =
    await import('../levels/vesper-forest/track/model.js');
  const context = sampleContext();
  context.sampleRate = 48000;
  const track = createVesperTrack();
  const audio = createAudio({
    ...vesperAudio(() => track),
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  await audio.unlock();
  const read = () => audio.getPresentation();
  const move = (distance, id = 'resin') => {
    context.currentTime += 0.1;
    const { position, right } = track.sample(distance);
    audio.setEnvironment({
      mode: 'racing',
      state: { speed: 170, lateral: 0, distance, time: context.currentTime },
      camera: { matrixWorld: { elements: right.toArray() } },
      ship: { group: { position } },
      motion: { mode: 'magnetic', surface: { id } },
    });
  };
  audio.update(state, 0.5, true);
  move(3170);
  assert.equal(read().lastCue, 'falls');
  move(3171, 'sap');
  const starts = read().triggerCount;
  assert.equal(read().lastCue, 'sap');
  for (let i = 0; i < 4; i++) move(3180 + i, 'sap');
  assert.equal(read().triggerCount, starts);
  const drip = context.nodes.filter((n) => n.kind === 'buffer').at(-1);
  for (let i = 0; i < 4; i++) move(3250 + i);
  assert.ok(drip.disconnected);
  move(spill.bow - 4);
  move(spill.bow + 1);
  assert.equal(read().lastCue, 'bow');
  move(spill.impact - 3);
  move(spill.impact + 2);
  assert.equal(read().lastCue, 'impact');
  const impact = context.nodes.filter((n) => n.kind === 'buffer').at(-1);
  const data = impact.buffer.getChannelData(0);
  const peak = Math.max(...data.map(Math.abs));
  assert.ok(peak > 0.25 && peak < 1);
  audio.update(state, 0.5, false);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  move(spill.impact + 3);
  assert.notEqual(read().lastCue, 'impact');
  move(spill.bow - 2);
  move(spill.impact + 2);
  assert.notEqual(read().lastCue, 'impact');
  audio.update(state, 0, true);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  move(spill.bow - 1);
  audio.resetEnvironment();
  move(spill.bow + 1);
  assert.notEqual(read().lastCue, 'bow');
  await audio.dispose();
  assert.ok(context.nodes.every((n) => n.disconnected));
});

test('Nacre breach and return follow the racing line and the hull crosses the sea in its own lane', async () => {
  const { default: createLevel } = await import('../levels/nacre/index.js');
  const { NACRE_ENCOUNTERS: sea } =
    await import('../levels/nacre/encounters.js');
  const level = createLevel({ shape: false });
  const track = level.createTrack();
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  assert.ok(await audio.unlock());
  const read = () => audio.getStatus().circuit;
  const latest = () =>
    context.nodes.filter((n) => n.kind === 'buffer' && !n.loop).at(-1);
  function move(distance, lateral = 0, speed = 175) {
    context.currentTime += 0.1;
    const { position, right } = track.sample(distance);
    position.addScaledVector(right, lateral);
    audio.setEnvironment({
      mode: 'racing',
      state: { time: context.currentTime, distance, speed, lateral },
      ship: { group: { position } },
      motion: { mode: 'magnetic' },
    });
  }

  audio.update(state, 0.5, true);
  move(sea.bulge - 5);
  move(sea.bulge + 5);
  assert.equal(read().lastCue, 'pulse');
  const pulse = latest().buffer.getChannelData(0);
  const peak = (start, end) =>
    Math.max(...pulse.slice(start * 24000, end * 24000).map(Math.abs));
  assert.ok(peak(0, 0.11) > 0.4 && peak(0.34, 0.45) > 0.5);
  assert.ok(peak(0.27, 0.33) < 0.29);
  for (let d = sea.bulge + 20; d <= sea.head + 10; d += 10) move(d);
  assert.equal(read().lastCue, 'wall');
  const splash = latest().destination.destination.pan;
  assert.ok(splash.value > 0);
  for (let d = sea.head + 20; d <= sea.breach + 100; d += 20) move(d, 0, 245);
  assert.ok(splash.value < 0);
  assert.equal(read().triggerCount, 2);

  const [entry, exit] = track.surfaceCrossings;
  for (const lateral of [-18, 18]) {
    audio.resetEnvironment();
    for (let d = entry - 120; d <= entry; d += 10) move(d, lateral);
    assert.equal(read().lastCue, lateral < 0 ? 'plunge' : null);
    for (let d = entry + 10; d <= entry + 120; d += 10) move(d, lateral);
    assert.equal(read().lastCue, 'plunge');
  }
  audio.update(state, 0.5, false);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  for (let d = sea.return - 320; d <= sea.return - 180; d += 20) move(d);
  assert.equal(read().lastCue, 'swim');
  const swim = latest().destination.destination.pan;
  assert.ok(swim.value < 0);
  for (let d = sea.return - 160; d <= sea.return + 120; d += 20) move(d);
  assert.ok(swim.value > 0);

  audio.resetEnvironment();
  for (let d = exit - 250; d < exit; d += 20) move(d);
  assert.equal(read().lastCue, 'pulse');
  move(exit + 10);
  assert.equal(read().lastCue, 'wall');
  audio.update(state, 0, true);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  move(sea.bulge - 1);
  audio.resetEnvironment();
  move(sea.bulge + 1);
  move(sea.head + 1);
  assert.equal(read().lastCue, null, 'no backlog after reset or seek');
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Nightweir follows Blackstart, the moving train and the ferry during flight', async () => {
  const { nightweirAudio } = await import('../levels/nightweir/sound.js');
  const { POWER } = await import('../levels/nightweir/stations.js');
  const { createNightweirTrack } =
    await import('../levels/nightweir/track/model.js');
  const track = createNightweirTrack();
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...nightweirAudio(() => track),
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  assert.ok(await audio.unlock());
  const read = () => audio.getPresentation();
  const voices = () =>
    context.nodes.filter((n) => n.kind === 'buffer' && !n.loop);
  function move(s, lip) {
    context.currentTime += 0.1;
    const { position } = track.sample(s);
    audio.setEnvironment({
      mode: 'racing',
      state: {
        time: context.currentTime,
        distance: lip ?? s,
        speed: 240,
        lateral: 0,
      },
      camera: { matrixWorld: { elements: [-1, 0, 0] } },
      ship: { group: { position } },
      motion: lip
        ? { mode: 'flight', flight: { velocity: [0, -94, 240], elapsed: 3 } }
        : { mode: 'magnetic' },
    });
  }
  audio.update(state, 0.5, true);
  move(POWER.first - 9);
  move(POWER.first + 2);
  assert.equal(read().lastCue, 'rotor');
  const plant = voices();
  assert.deepEqual(
    plant.map((v) =>
      Math.round((v.startTimes[0] - context.currentTime) * 1000),
    ),
    [0, 190, 360],
  );
  const water = plant[1].buffer;
  assert.notDeepEqual(water.getChannelData(0), water.getChannelData(1));
  move(POWER.first - 1);
  move(POWER.first + 9);
  assert.equal(read().triggerCount, 3);
  audio.update(state, 0.5, false);
  assert.ok(plant.every((v) => v.disconnected && v.stops.length));
  audio.update(state, 0.5, true);
  move(POWER.first + 20);
  assert.equal(read().activeVoices, 0, 'no late startup on resume');
  move(POWER.station - 360);
  move(POWER.station - 320);
  assert.equal(read().lastCue, 'wheels');
  const pan = voices().at(-1).destination.destination.pan;
  assert.ok(pan.value > 0);
  for (let d = -300; d <= 20; d += 20) move(POWER.station + d);
  assert.ok(pan.value < 0, 'wheels cross from right to left');
  assert.equal(read().lastCue, 'breaker');
  const lip = track.jumps.find((j) => j.id === 'harbor-leap').takeoff;
  move(POWER.harbor - 18, lip);
  move(POWER.harbor + 18, lip);
  assert.equal(read().lastCue, 'breaker');
  move(POWER.ferry - 10, lip);
  assert.equal(read().activeVoices, 0, 'seek clears the old district');
  move(POWER.ferry + 10, lip);
  assert.equal(read().lastCue, 'horn');
  assert.ok(voices().at(-1).destination.destination.pan.value > 0);
  audio.update(state, 0, true);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  move(POWER.first - 5);
  audio.resetEnvironment();
  move(POWER.first + 5);
  assert.equal(read().activeVoices, 0);
  for (const { buffer } of voices()) {
    const peak = samplePeak(buffer.getChannelData(0));
    assert.ok(peak > 0.1 && peak < 1);
  }
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Worldspire follows the hull through the airborne Awakening, closes out shaft wind and releases on pause or retry', async () => {
  const { createWorldspireTrack } =
    await import('../levels/worldspire/track/model.js');
  const { mineralLayout } =
    await import('../levels/worldspire/environment/mineral-layout.js');
  const { worldspireAudio } = await import('../levels/worldspire/sound.js');
  const track = createWorldspireTrack();
  const { anchors, shaft } = mineralLayout(track);
  const jump = track.jumps.find((j) => j.id === 'heart-chasm');
  const { opening } = anchors.find(
    (a) => a.hero && a.opening > jump.takeoff && a.opening < jump.landingStart,
  );
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...worldspireAudio(() => track, mineralLayout),
    createContext: () => context,
    fetchAudio,
  });
  assert.ok(await audio.unlock());
  const read = () => audio.getPresentation();
  function move(here, airborne = false) {
    context.currentTime += 0.1;
    const position = airborne
      ? track
          .sample(jump.takeoff)
          .position.lerp(
            track.sample(jump.landingStart).position,
            (here - jump.takeoff) / (jump.landingStart - jump.takeoff),
          )
      : track.sample(here).position;
    audio.setEnvironment({
      mode: 'racing',
      state: {
        time: context.currentTime,
        distance: airborne ? jump.takeoff : here,
        speed: 224,
        lateral: 0,
      },
      camera: { matrixWorld: { elements: [1, 0, 0] } },
      ship: { group: { position } },
      motion: airborne
        ? { mode: 'flight', flight: { velocity: [0, -120, 211], elapsed: 2 } }
        : { mode: 'magnetic' },
    });
  }
  audio.update(state, 0.5, true);
  move(opening - 10, true);
  move(opening + 10, true);
  assert.equal(read().lastCue, 'pressure');
  assert.equal(read().triggerCount, 2);
  move(opening - 1, true);
  move(opening + 9, true);
  assert.equal(read().triggerCount, 2, 'no retrigger on small corrections');
  const clips = context.nodes.filter((n) => n.kind === 'buffer' && !n.loop);
  assert.equal(clips.length, 2);
  const [environment, master] = compressorsFrom(clips[0]);
  assert.ok(environment.threshold.value < master.threshold.value);
  assert.ok(environment.destination.gain.value < 1);
  const wind = context.nodes.filter(
    (n) => n.kind === 'buffer' && n.loop && n.buffer.duration === 2.3,
  );
  assert.equal(wind.length, 2);
  for (const source of [...wind, ...clips])
    assert.deepEqual(compressorsFrom(source), [environment, master]);
  const engine = context.nodes.find((n) => n.kind === 'oscillator');
  assert.deepEqual(compressorsFrom(engine), [master]);
  audio.event({ type: 'jump-launch', payload: { id: jump.id, speed: 224 } });
  audio.event({
    type: 'landing-catch',
    payload: { id: jump.id, at: 5, strength: 1 },
  });
  const feedback = context.nodes.filter((n) => n.kind === 'buffer' && !n.loop);
  assert.equal(feedback.length, 5, 'two rocks, launch, catch and compression');
  for (const source of feedback.slice(2))
    assert.deepEqual(compressorsFrom(source), [master]);
  assert.equal(
    Math.round(1000 * (clips[1].startTimes[0] - clips[0].startTimes[0])),
    380,
  );
  audio.update(state, 0.5, false);
  assert.ok(clips.every((v) => v.disconnected && v.stops.length));
  audio.update(state, 0.5, true);
  move(opening + 16, true);
  assert.equal(read().activeVoices, 0);
  move(shaft.start + 480);
  assert.equal(read().lastCue, 'throat');
  const bed = context.nodes.find(
    (n) =>
      n.kind === 'buffer' &&
      n.loop &&
      n.buffer.duration === 4.6 &&
      !n.disconnected,
  );
  assert.ok(bed.destination.gain.value > 0);
  move(shaft.end - 90);
  const tail = context.nodes.find(
    (n) =>
      n.kind === 'buffer' &&
      n.loop &&
      n.buffer.duration === 4.6 &&
      !n.disconnected,
  );
  for (let d = -70; d < 55; d += 20) move(shaft.end + d);
  assert.equal(tail.destination.gain.value, 0);
  audio.update(state, 0, true);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  move(opening - 10, true);
  audio.resetEnvironment();
  move(opening + 10, true);
  assert.equal(read().activeVoices, 0, 'a retry does not queue earlier cues');
  for (const { buffer } of [...clips, bed]) {
    const data = buffer.getChannelData(0);
    assert.notDeepEqual(data, buffer.getChannelData(1));
    const peak = samplePeak(data);
    assert.ok(peak > 0.1 && peak < 1);
  }
  await audio.dispose();
  assert.ok(environment.disconnected && environment.destination.disconnected);
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Zephyr times the belfry to the simulation and weighs each airborne water strike by actual exposure', async (t) => {
  const { createZephyrTrack } = await import('../levels/zephyr/track/model.js');
  const { createZephyrRuntime } = await import('../levels/zephyr/runtime.js');
  const { createVehicleState } = await import('../physics/index.js');
  const { BELFRY } = await import('../levels/zephyr/environment/atmosphere.js');
  const { SPILLWAY } = await import('../levels/zephyr/spillway.js');
  const { zephyrAudio } = await import('../levels/zephyr/sound.js');
  const track = createZephyrTrack();
  const runtime = createZephyrRuntime({ track });
  t.after(() => runtime.dispose());
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...zephyrAudio(() => track),
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  assert.ok(await audio.unlock());
  const read = () => audio.getPresentation();
  const sources = () =>
    context.nodes.filter((n) => n.kind === 'buffer' && !n.loop);
  function move(time, distance) {
    context.currentTime += 0.05;
    audio.setEnvironment({
      mode: 'racing',
      state: { time, distance, speed: 190, lateral: 0 },
      camera: { matrixWorld: { elements: [-1, 0, 0] } },
      ship: { group: { position: track.sample(distance).position } },
      motion: { mode: 'magnetic' },
      settings: { reducedMotion: true },
    });
  }
  function fly(i, lateral) {
    audio.resetEnvironment();
    const pilot = {
      ...createVehicleState(),
      distance: track.jumps[i].takeoff - 0.8,
      speed: 190,
      lateral,
    };
    runtime.reset({ state: pilot });
    for (let tick = 0; tick < 240; tick++) {
      for (const e of runtime.advance(pilot, { throttle: 1 }, 1 / 120)) {
        audio.event(e);
        if (e.type === 'zephyr-crossing') return e.payload;
      }
    }
    assert.fail('missing crossing');
  }
  audio.update(state, 0.5, true);
  fly(0, 0);
  assert.equal(read().lastCue, 'veil');
  const age = (s) =>
    move(track.zephyrPresentation.towerStart + s, track.jumps[0].landingStart);
  age(BELFRY.split - 0.01);
  age(BELFRY.split + 0.01);
  assert.equal(read().lastCue, 'split');
  age(BELFRY.impact - 0.01);
  age(BELFRY.impact + 0.01);
  assert.equal(read().lastCue, 'cistern');
  audio.update(state, 0.5, false);
  assert.equal(read().activeVoices, 0);
  audio.update(state, 0.5, true);
  age(BELFRY.impact + 1);
  assert.equal(read().activeVoices, 0, 'no late impact after pause');
  const turn =
    (SPILLWAY.period * Math.asin(SPILLWAY.vanePitch / (2 * SPILLWAY.sweep))) /
    (2 * Math.PI);
  for (const lap of [1, 2]) {
    const s = (lap - 1) * track.length + track.jumps[1].takeoff - 200;
    const time = turn + lap * 4 * SPILLWAY.period;
    move(time - 0.06, s);
    move(time + 0.06, s + 24);
    assert.equal(read().lastCue, 'vane');
    assert.ok(sources().at(-1).destination.destination.pan.automation.length);
    audio.resetEnvironment();
  }
  const dry = fly(1, 16);
  assert.equal(dry.exposure, 0);
  assert.equal(read().lastCue, 'cistern');
  const edge = dry.opening + SPILLWAY.opening / 2;
  const graze = fly(1, edge);
  assert.equal(read().lastCue, 'hit');
  const tap = sources().at(-1);
  const wet = fly(1, edge + 3);
  assert.equal(wet.exposure, 1);
  assert.ok(graze.exposure > 0 && graze.exposure < 1);
  const hit = sources().at(-1);
  assert.equal(hit.buffer, tap.buffer);
  assert.equal(
    tap.destination.gain.value,
    graze.exposure * hit.destination.gain.value,
  );
  audio.update(state, 0, true);
  assert.equal(read().activeVoices, 0);
  fly(1, edge + 3);
  assert.equal(read().activeVoices, 0, 'no contact audio while muted');
  await audio.dispose();
  assert.ok(context.nodes.every((n) => n.disconnected));
});

test('Zephyr auditions play each layer through its full decay without clipping', () => {
  const context = sampleContext();
  context.sampleRate = 48000;
  context.state = 'running';
  const entries = soundEffects.filter((s) => s.group === 'Zephyr Basilica');
  assert.equal(entries.length, 8);
  for (const cue of entries) {
    const first = context.nodes.length;
    const owner = cue.circuit(context, context.destination, {});
    assert.ok(owner.trigger(cue.event));
    const sources = context.nodes
      .slice(first)
      .filter((n) => n.kind === 'buffer');
    assert.equal(
      sources.length,
      { 'zephyr-belfry': 3, 'zephyr-spillway': 4 }[cue.id] ?? 1,
    );
    for (const source of sources) {
      assert.ok(
        source.startTimes[0] + source.buffer.duration <= cue.seconds + 1e-6,
      );
      const peak = samplePeak(source.buffer.getChannelData(0));
      assert.ok(peak > 0.1 && peak < 1, cue.id);
    }
    owner.dispose();
    assert.ok(sources.every((s) => s.disconnected));
  }
});

test('Ravel follows the moving sail through its crest and stays quiet off the swell', async () => {
  const { default: createLevel } = await import('../levels/ravel/index.js');
  const { ravelWaveTimeForPhase } = await import('../levels/ravel/waves.js');
  const level = createLevel();
  const track = level.createTrack();
  const zone = track.waveZones[0];
  const station = zone.start + (zone.end - zone.start) * 0.35;
  const peak = ravelWaveTimeForPhase(track, station, 0, 30);
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  assert.ok(await audio.unlock());
  const read = audio.getPresentation;
  function frame(offset, lateral = 30, mode = 'magnetic') {
    context.currentTime += 0.02;
    track.presentationTime = peak + offset;
    audio.setEnvironment({
      mode: 'racing',
      state: {
        time: peak + offset,
        distance: station + 200 * offset,
        lateral,
        speed: 200,
      },
      motion: { mode, flight: { elapsed: 0.4, velocity: [100, -20, 0] } },
    });
  }
  audio.update(state, 0.5, true);
  frame(-0.03, -35);
  assert.equal(read().activeVoices, 0);
  frame(-0.01, 30, 'flight');
  assert.equal(read().load, 0);
  assert.ok(read().flight.turbulence > 0);
  frame(0.01);
  assert.equal(read().crests, 0, 'a catch starts without a stale drum hit');
  audio.resetEnvironment();
  frame(-0.08);
  const rising = read().load;
  frame(-0.01);
  assert.equal(read().crests, 0);
  frame(0.01);
  frame(0.08);
  assert.ok(read().load > 0 && read().load < rising);
  assert.equal(read().crests, 1);
  assert.equal(read().activeVoices, 2);
  for (const end of ['pause', 'mute', 'retry']) {
    if (end === 'retry') audio.resetEnvironment();
    else audio.update(state, end === 'mute' ? 0 : 0.5, end !== 'pause');
    assert.equal(read().activeVoices, 0, end);
    audio.update(state, 0.5, true);
    frame(-0.01);
    assert.equal(read().activeVoices, 1);
  }
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

function checkAuditionLayers(group, count, layers) {
  const context = sampleContext();
  context.sampleRate = 48000;
  context.state = 'running';
  const entries = soundEffects.filter((s) => s.group === group);
  assert.equal(entries.length, count);
  for (const cue of entries) {
    const start = context.nodes.length;
    const owner = cue.circuit(context, context.destination, {});
    assert.ok(owner.trigger(cue.event));
    const sources = context.nodes
      .slice(start)
      .filter((n) => n.kind === 'buffer');
    assert.equal(sources.length, layers[cue.id] ?? 1);
    for (const source of sources) {
      if (!source.loop)
        assert.ok(source.startTimes[0] + source.buffer.duration <= cue.seconds);
      const data = source.buffer.getChannelData(0);
      const energy = data.reduce((sum, sample) => sum + sample * sample, 0);
      assert.ok(energy / data.length > 0.01, cue.id);
    }
    owner.dispose();
    assert.ok(sources.every((s) => s.disconnected));
  }
}

test('Ravel auditions combine the cable and drum in the full swell', () => {
  checkAuditionLayers('Ravel', 3, { 'ravel-swell': 2 });
});

test('Nomad auditions include all three layers of the transfer', () => {
  checkAuditionLayers('Nomad Procession', 4, { 'nomad-transfer': 3 });
});

test('Oriel auditions include the louvres, garden and landing echo', () => {
  checkAuditionLayers('Oriel', 4, { 'oriel-sequence': 3 });
});

test('Oriel follows the collector clock, planted edges and accepted catches on both laps', async () => {
  const { default: createLevel } = await import('../levels/oriel/index.js');
  const { collectorStations, collectorPass } =
    await import('../levels/oriel/collector.js');
  const level = createLevel();
  const track = level.createTrack();
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  assert.ok(await audio.unlock());
  const read = audio.getPresentation;
  function frame(distance, lateral, time, mode = 'magnetic') {
    context.currentTime += 0.02;
    audio.setEnvironment({
      mode: 'racing',
      state: { time, distance, speed: 210, lateral },
      motion: { mode, flight: { elapsed: 1, velocity: [0, 90, 185] } },
    });
  }
  audio.update(state, 0.5, true);
  const stations = collectorStations(track);
  assert.equal(stations.length, 3);
  for (const station of stations) {
    const s = track.length + station;
    const { sweep } = collectorPass(track, s, 8);
    frame(s, sweep, 8);
    const close = read().collector;
    assert.ok(close > 0.1);
    frame(s, sweep > 0 ? -16 : 16, 8);
    assert.ok(read().collector < close);
    frame(s + 194, 0, 8.9);
    assert.equal(read().collector, 0);
  }
  audio.resetEnvironment();
  const ceiling = stations[1];
  const pan = () =>
    context.nodes.findLast((n) => n.kind === 'panner').pan.value;
  const sweep = collectorPass(track, ceiling, 3).sweep;
  frame(ceiling, 0, 3);
  assert.ok(sweep * pan() < 0);
  frame(ceiling, 0, 7.2);
  assert.ok(sweep * pan() > 0, 'half a turn reverses the sound field');
  for (const island of track.challenges.filter((c) => c.kind === 'garden')) {
    const s = island.center;
    frame(s, -6 * island.side, 10);
    const near = read().garden;
    frame(s, -16 * island.side, 10);
    assert.ok(near > read().garden && read().garden > 0);
    frame(s, -6 * island.side, 10, 'flight');
    assert.equal(read().garden, 0);
    assert.equal(read().collector, 0);
    assert.ok(read().flight.turbulence > 0);
  }
  context.currentTime += 0.2;
  frame(0, 0, 10.2, 'flight');
  assert.equal(
    read().activeVoices,
    0,
    'both local loops released after fading',
  );
  for (const [i, jump] of track.jumps.entries()) {
    audio.resetEnvironment();
    const transfer = (outcome, to) =>
      audio.event({
        type: 'jump-transfer',
        payload: { id: jump.id, outcome, to },
      });
    transfer('recovered', jump.recovery);
    transfer('landed', jump.takeoff);
    assert.equal(read().returning, false);
    transfer('landed', i * track.length + jump.landingStart + 10);
    assert.equal(read().returning, true);
  }
  for (const end of ['pause', 'mute', 'retry']) {
    frame(ceiling, 0, 15);
    assert.ok(read().activeVoices > 0);
    if (end === 'retry') audio.resetEnvironment();
    else audio.update(state, end === 'mute' ? 0 : 0.5, end !== 'pause');
    assert.equal(read().activeVoices, 0, end);
    audio.update(state, 0.5, true);
  }
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Shatterline auditions include all four discharges and the passing sled', () => {
  checkAuditionLayers('Shatterline', 4, {
    'shatterline-bank': 4,
    'shatterline-sequence': 5,
  });
});

test('Umbra auditions use one live lensing cue and keep the telescope independent', async () => {
  const cues = soundEffects.filter((s) => s.group === 'Umbra Fold');
  assert.equal(cues.length, 4);
  for (const cue of cues) {
    const tidal = cue.id === 'umbra-reversal';
    const context = sampleContext({ [umbraSamples.lensing]: 4 });
    context.state = 'running';
    const owner = cue.circuit(context, context.destination, { fetchAudio });
    assert.equal(
      owner.trigger(cue.event),
      !tidal,
      'no substitute while loading',
    );
    owner.stop();
    const start = context.nodes.length;
    assert.ok(await owner.prepare());
    assert.ok(owner.trigger(cue.event));
    const voices = context.nodes
      .slice(start)
      .filter((n) => n.kind === 'buffer');
    if (tidal) {
      assert.equal(voices.length, 2);
      assert.equal(voices[0].buffer, voices[1].buffer);
      for (const voice of voices) {
        assert.equal(voice.buffer.sampleUrl, umbraSamples.lensing);
        assert.ok(voice.loop && voice.loopStart < voice.buffer.duration);
        assert.ok(voice.stops[0] <= cue.seconds);
        assert.equal(voice.destination.gain.automation.at(-1).value, 0);
      }
    } else {
      assert.equal(voices.length, cue.id === 'umbra-collapse' ? 6 : 1);
      for (const voice of voices)
        assert.ok(voice.startTimes[0] + voice.buffer.duration <= cue.seconds);
    }
    owner.dispose();
    assert.ok(context.nodes.every((n) => n.disconnected));
  }
});

test('Umbra moves only the shimmer on both laps and fires only the visible fractures', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { default: createLevel } = await import('../levels/umbra/index.js');
  const { tidalResponse, airborneGravity } =
    await import('../levels/umbra/track/forces.js');
  const { UMBRA_FRACTURES, UMBRA_INFALL_START } =
    await import('../levels/umbra/environment/constants.js');
  const level = createLevel();
  const track = level.createTrack();
  const context = sampleContext({ [umbraSamples.lensing]: 4 });
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  assert.ok(await audio.unlock());
  audio.update(state, 0.5, true);
  const camera = new PerspectiveCamera();
  const read = audio.getPresentation;
  function frame(distance, time, lateral = 0, jump) {
    context.currentTime += 0.02;
    audio.setEnvironment({
      mode: 'racing',
      state: { time, distance, lateral, speed: 212 },
      motion: jump
        ? {
            mode: 'flight',
            flight: { id: jump.id, velocity: [0, -30, 210], elapsed: 1 },
          }
        : { mode: 'magnetic' },
      ship: { group: { position: track.sample(distance).position } },
      camera,
    });
  }
  const lens = () =>
    context.nodes.findLast(
      (n) => n.buffer?.sampleUrl === umbraSamples.lensing && !n.disconnected,
    ).destination;
  const pan = () => {
    const edge = lens().destination;
    assert.equal(edge.type, 'highpass');
    const value = edge.destination.destination.pan.value;
    assert.ok(Math.abs(value) < 0.2);
    return value;
  };
  const bearing = track.tidalZones.find((z) => z.id === 'bearing-tide');
  for (const lap of [0, 1]) {
    audio.resetEnvironment();
    const sides = new Set();
    for (let s = bearing.start; s < bearing.end; s += 5) {
      const d = lap * track.length + s;
      const force = tidalResponse(track, d).lateralAcceleration;
      frame(d, 65 * lap + (s - bearing.start) / 212);
      assert.equal(read().pull, -force);
      if (Math.abs(force) < 0.5) continue;
      assert.ok(pan() * force < 0);
      sides.add(Math.sign(force));
    }
    assert.equal(sides.size, 2);
    const entry = lap * track.length + bearing.start + bearing.ramp;
    frame(entry, 65 * lap + 10);
    const exposed = lens().gain.value;
    assert.ok(exposed > 0);
    frame(entry, 65 * lap + 10.1, 16);
    assert.ok(lens().gain.value < exposed, 'shelter quiets the pull');
    for (const jump of track.jumps) {
      const d = lap * track.length + jump.takeoff;
      const position = track.sample(d).position;
      const field = airborneGravity({ jump, position });
      camera.quaternion.setFromUnitVectors(
        new Vector3(1, 0, 0),
        field.normalize(),
      );
      audio.resetEnvironment();
      frame(d, 0, 0, jump);
      assert.ok(pan() > 0 && read().pull > 0);
      camera.rotateZ(Math.PI);
      frame(d, 0.1, 0, jump);
      assert.ok(pan() < 0 && read().pull < 0);
    }
  }
  audio.resetEnvironment();
  for (let i = 0; i < UMBRA_FRACTURES.length; i++) {
    const at = UMBRA_FRACTURES[i];
    for (let t = UMBRA_FRACTURES[i - 1] ?? at - 0.1; t < at; t += 0.1)
      frame(0, t);
    assert.equal(read().fractures, i);
    frame(0, at);
    frame(0, at);
    assert.equal(read().fractures, i + 1);
  }
  for (const end of ['pause', 'mute', 'retry']) {
    frame(0, UMBRA_INFALL_START + 0.1);
    assert.equal(read().fractures, 0, 'seeking never replays a fracture');
    assert.equal(read().activeVoices, 1, 'only the rumble continues');
    if (end === 'retry') audio.resetEnvironment();
    else audio.update(state, end === 'mute' ? 0 : 0.5, end !== 'pause');
    assert.equal(read().activeVoices, 0, end);
    audio.update(state, 0.5, true);
  }
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Colossus previews three short, unclipped one-shots without fetching recordings', async () => {
  const cues = soundEffects.filter((s) => s.group === 'Colossus Works');
  assert.equal(cues.length, 3);
  for (const cue of cues) {
    const context = sampleContext();
    context.state = 'running';
    context.sampleRate = 48000;
    const owner = cue.circuit(context, context.destination, {
      fetchAudio: () => assert.fail('no dedicated samples'),
    });
    assert.ok(await owner.prepare());
    assert.ok(owner.trigger(cue.event));
    const voices = context.nodes.filter((n) => n.kind === 'buffer');
    assert.equal(voices.length, 1);
    const [{ buffer }] = voices;
    assert.ok(buffer.duration <= cue.seconds);
    const samples = buffer.getChannelData(0);
    const peak = samples.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    assert.ok(peak > 0.1 && peak < 1, cue.id);
    assert.equal(Math.abs(samples.at(-1)), 0);
    owner.dispose();
    assert.ok(context.nodes.every((n) => n.disconnected));
    assert.equal(owner.trigger(cue.event), false);
  }
});

test('Colossus warns with the lamps, engages once, then cues the actual lap-two falls', async (t) => {
  const { default: createLevel } = await import('../levels/colossus/index.js');
  const { GEAR_ENGAGE } =
    await import('../levels/colossus/environment/works-cycle.js');
  const { ROCKFALLS } = await import('../levels/colossus/rockfall.js');
  const { PRESS_RULES, EJECTOR_RULES } =
    await import('../levels/colossus/mechanics.js');
  const level = createLevel();
  const track = level.createTrack();
  const context = sampleContext();
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  t.after(() => audio.dispose());
  assert.ok(await audio.unlock());
  audio.update(state, 0.5, true);
  const read = audio.getPresentation;
  const shot = () =>
    context.nodes.findLast((n) => n.kind === 'buffer' && !n.loop);
  function frame(distance, time, jump, position) {
    context.currentTime += 0.02;
    audio.setEnvironment({
      mode: 'racing',
      state: { distance, time, speed: 200, lateral: 0 },
      ship: { group: { position } },
      motion: jump
        ? {
            mode: 'flight',
            flight: { id: jump.id, velocity: [0, -60, 220], elapsed: 2 },
          }
        : { mode: 'magnetic' },
    });
  }
  const valve = [];
  for (const [machine, rules, side] of [
    [track.presses[0], PRESS_RULES, -Math.sign(track.presses[0].lateral)],
    [track.ejectors[0], EJECTOR_RULES, track.ejectors[0].side],
  ]) {
    const at = rules.period - machine.phaseOffset;
    for (const ahead of [-50, 1100, rules.warning * 200]) {
      frame(machine.distance - ahead - 4, at - 0.02);
      frame(machine.distance - ahead, at);
      frame(machine.distance - ahead + 4, at + 0.02);
      assert.equal(read().activeVoices, ahead === rules.warning * 200 ? 1 : 0);
    }
    assert.equal(read().lastCue, 'valve');
    valve.push(shot());
    assert.equal(Math.sign(shot().destination.destination.pan.value), side);
    audio.resetEnvironment();
  }
  assert.equal(valve[0].buffer, valve[1].buffer);
  assert.ok(valve[0].playbackRate.value < valve[1].playbackRate.value);
  for (const d of [-2, 2, -2, 2]) frame(GEAR_ENGAGE + d, context.currentTime);
  assert.equal(read().lastCue, 'gear');
  assert.equal(read().activeVoices, 1);
  audio.resetEnvironment();
  frame(track.length + GEAR_ENGAGE - 1, 94);
  frame(track.length + GEAR_ENGAGE + 1, 94.01);
  assert.equal(read().activeVoices, 0);
  const stones = new Set();
  const jump = track.jumps.at(-1);
  for (const [i, area] of ROCKFALLS.entries()) {
    audio.resetEnvironment();
    const entry = track.length + area.cue;
    if (i === 0) {
      const lip = track.sample(jump.takeoff - 1);
      for (const offset of [-2, 2]) {
        const position = lip.position
          .clone()
          .addScaledVector(lip.tangent, area.cue - jump.takeoff + 1 + offset);
        frame(track.length + jump.takeoff, 70 + offset * 0.005, jump, position);
      }
      assert.equal(read().lastCue, 'rockfall', 'warn in flight');
    } else {
      frame(entry - 2, 70);
      frame(entry + 2, 70.02);
    }
    frame(entry + 6, 70.04);
    assert.equal(read().lastCue, 'rockfall');
    assert.equal(read().activeVoices, 1);
    stones.add(shot().buffer);
    assert.equal(
      Math.sign(shot().destination.destination.pan.value),
      -area.side,
    );
    if (i === 0) audio.update(state, 0.5, false);
    if (i === 1) audio.update(state, 0, true);
    if (i === 2) audio.resetEnvironment();
    assert.equal(read().activeVoices, 0);
    assert.ok(shot().disconnected);
    audio.update(state, 0.5, true);
    frame(entry + 10, 70.06);
    assert.equal(read().activeVoices, 0, 'no replay on resume');
  }
  assert.equal(stones.size, 1);
});

test('Shatterline fires each powered bank once and follows the sled while road distance is frozen', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { default: createLevel } =
    await import('../levels/shatterline/index.js');
  const { coilPower, inductionBanks, sledPose } =
    await import('../levels/shatterline/driver.js');
  const level = createLevel();
  const track = level.createTrack();
  const context = sampleContext();
  context.sampleRate = 48000;
  const audio = createAudio({
    ...level.audio,
    createContext: () => context,
    engine: false,
    fetchAudio,
  });
  assert.ok(await audio.unlock());
  audio.update(state, 0.5, true);
  const read = audio.getPresentation;
  const camera = new PerspectiveCamera();
  function frame(distance, time, position, flight) {
    context.currentTime += 0.02;
    audio.setEnvironment({
      mode: 'racing',
      state: { time, distance, lateral: 0, speed: 220 },
      motion: { mode: flight ? 'flight' : 'magnetic', flight },
      ship: { group: { position } },
      camera,
    });
  }
  const grid = track.sample(0);
  frame(0, 0, grid.position);
  assert.equal(read().sled, 'summit');
  assert.ok(
    Math.abs(
      read().sledRange -
        sledPose(track, { distance: 0, time: 0 }).position.distanceTo(
          grid.position,
        ),
    ) < 1e-6,
  );
  frame(5, 7, grid.position);
  context.currentTime += 0.4;
  frame(6, 7.01, grid.position);
  assert.equal(read().activeVoices, 0);
  const banks = inductionBanks(track);
  assert.equal(banks.length, 12);
  for (const jump of track.jumps.filter((j) => j.hero)) {
    audio.resetEnvironment();
    const group = banks.filter((bank) => bank.jumpId === jump.id);
    assert.equal(group.length, 4);
    for (const bank of group) {
      const s = bank.station;
      assert.equal(coilPower(bank, { distance: s }), 1);
      assert.equal(coilPower(bank, { distance: jump.takeoff }), 0);
      assert.equal(track.surfaceCoverage(s), 1);
      frame(s - 2, (s - 2) / 220);
      assert.equal(read().discharges, bank.index);
      frame(s + 2, (s + 2) / 220);
      frame(s + 2, (s + 2) / 220);
      assert.equal(read().discharges, bank.index + 1);
    }
  }
  audio.resetEnvironment();
  const jump = track.jumps.find((j) => j.id === 'severance');
  const lip = track.sample(jump.takeoff);
  camera.lookAt(lip.tangent);
  camera.updateMatrixWorld();
  const pan = () =>
    context.nodes.findLast((n) => n.kind === 'panner').pan.value;
  function cross(elapsed) {
    const flight = { id: jump.id, elapsed, velocity: [0, -50, 220] };
    const position = lip.position
      .clone()
      .addScaledVector(lip.tangent, 220 * elapsed);
    frame(jump.takeoff, 30 + elapsed, position, flight);
    return sledPose(track, {}, { mode: 'flight', flight });
  }
  cross(0.4);
  assert.equal(read().sled, 'severance');
  assert.ok(pan() < 0);
  const far = read().sledRange;
  const over = cross(1.5);
  assert.ok(read().sledRange < far);
  const path = over.position.clone().sub(lip.position);
  assert.ok(Math.abs(path.dot(lip.right)) < 0.001);
  assert.ok(path.dot(lip.up) < -140);
  assert.ok(path.dot(lip.tangent) > 620);
  const forward = new Vector3(0, 0, 1).applyQuaternion(over.quaternion);
  assert.ok(forward.dot(lip.right) < -0.6);
  cross(2.6);
  assert.ok(pan() > 0);
  assert.equal(read().discharges, 0);
  assert.ok(read().flight.turbulence > 0);
  for (const end of ['pause', 'mute', 'retry']) {
    if (end === 'retry') audio.resetEnvironment();
    else audio.update(state, end === 'mute' ? 0 : 0.5, end !== 'pause');
    assert.equal(read().activeVoices, 0, end);
    audio.update(state, 0.5, true);
    frame(jump.takeoff - 20, 29);
    assert.equal(read().discharges, 0, 'no cue replay after reset or seek');
    cross(0.4);
    assert.equal(read().activeVoices, 1);
  }
  await audio.dispose();
  assert.ok(context.nodes.every((node) => node.disconnected));
});

test('Nomad and Last Convoy hear axle travel, the closing receiver and only accepted transfers', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { default: procession } = await import('../levels/nomad/index.js');
  const { default: eliminator } =
    await import('../levels/eliminator-nomad/index.js');
  for (const level of [procession(), eliminator()]) {
    const track = level.createTrack();
    const motion = level.createRuntime({ track });
    const context = sampleContext();
    const camera = new PerspectiveCamera();
    const audio = createAudio({
      ...level.audio,
      createContext: () => context,
      engine: false,
      fetchAudio,
    });
    assert.ok(await audio.unlock());
    const read = audio.getPresentation;
    const jump = track.jumps.find((j) => j.hero);
    function frame(time, distance, position, flight) {
      track.presentationTime = context.currentTime = time;
      audio.setEnvironment({
        mode: 'racing',
        state: { time, distance, speed: 200, lateral: 0 },
        motion: { mode: flight ? 'flight' : 'magnetic', flight },
        ship: { group: { position } },
        camera,
      });
    }
    audio.update(state, 0.5, true);
    // A rolling hull under a stationary craft still carries axle load.
    for (let tick = 0; tick < 240 && !read().lastCue; tick++) {
      const time = tick / 60;
      frame(time, 50, track.pointAtTime(50, 0, time));
    }
    assert.equal(read().lastCue, 'wheel');
    assert.equal(read().triggerCount, 1);
    audio.update(state, 0.5, false);
    assert.equal(read().activeVoices, 0);
    audio.update(state, 0.5, true);
    const approach = (time, x, closing) => {
      const point = track.pointAtTime(jump.landingStart, 0, time);
      const velocity = track.motionAt(jump.landingStart, time).velocity;
      frame(time, jump.takeoff, point.add(new Vector3(x, 80, -80)), {
        id: jump.id,
        elapsed: 2,
        velocity: velocity.add(new Vector3(0, -closing, closing)).toArray(),
      });
    };
    approach(18, -24, -100);
    assert.equal(read().lastCue, null, 'moving away');
    approach(18.02, -24, 150);
    approach(18.04, -24, 150);
    assert.equal(read().lastCue, 'draw');
    assert.equal(read().triggerCount, 2, 'one intake per approach');
    assert.ok(context.nodes.findLast((n) => n.kind === 'panner').pan.value > 0);
    const transfer = (id, outcome, to) =>
      audio.event({ type: 'jump-transfer', payload: { id, outcome, to } });
    transfer(jump.id, 'recovered', jump.recovery);
    transfer('equipment-jump', 'landed', jump.landingStart);
    transfer(jump.id, 'landed', jump.takeoff);
    assert.equal(read().triggerCount, 2);
    transfer(jump.id, 'landed', jump.landingStart + 5);
    assert.equal(read().lastCue, 'settle');
    audio.update(state, 0, true);
    assert.equal(read().activeVoices, 0);
    audio.update(state, 0.5, true);
    approach(21, 24, 150);
    assert.ok(context.nodes.findLast((n) => n.kind === 'panner').pan.value < 0);
    audio.resetEnvironment();
    assert.equal(read().activeVoices, 0);
    await audio.dispose();
    motion.dispose();
    assert.ok(context.nodes.every((n) => n.disconnected));
  }
});

test('Saffron follows solved pilot and rival sand, the grazer clock and the audio lifecycle', async () => {
  const { saffronAudio } = await import('../levels/saffron/sound.js');
  const { createSaffronTrack } =
    await import('../levels/saffron/track/model.js');
  const { createSandTrail } = await import('../levels/saffron/track/sand.js');
  const context = sampleContext();
  context.sampleRate = 48000;
  const track = createSaffronTrack();
  const rival = createSandTrail({ track, presentation: false });
  const audio = createAudio({
    ...saffronAudio(() => track),
    createContext: () => context,
    fetchAudio,
    engine: false,
  });
  await audio.unlock();
  const voices = () => audio.getPresentation().voices;
  function move(sandExposure, age = -1) {
    context.currentTime += 0.1;
    const { position, right } = track.sample(700);
    const time = context.currentTime;
    const grazer =
      age < 0
        ? { startedAt: null }
        : { startedAt: time - age / 1.4, rate: 1.4 };
    audio.setEnvironment({
      mode: 'racing',
      state: { speed: 196, lateral: 9, distance: 700, time },
      camera: { position, matrixWorld: { elements: right.toArray() } },
      ship: { group: { position } },
      motion: {
        motion: { mode: 'magnetic', saffron: { sandExposure, grazer } },
      },
    });
  }
  audio.update(state, 0.5, true);
  move(0);
  assert.deepEqual(voices(), []);
  move(1);
  const scrape = context.nodes.filter((n) => n.kind === 'buffer').at(-1);
  assert.deepEqual(voices(), ['sand']);
  const full = scrape.destination.gain.value;
  move(0.5);
  assert.equal(scrape.destination.gain.value, full * 0.5);
  rival.publish({ speed: 190, distance: 729, lateral: -2 }, 1);
  move(0);
  move(0);
  assert.ok(scrape.disconnected);
  assert.deepEqual(voices(), ['rivals']);
  rival.dispose();
  move(0, 1.7);
  move(0, 2.1);
  assert.deepEqual(voices(), ['grazer']);
  move(0, 8.8);
  move(0, 9);
  assert.deepEqual(voices(), []);
  move(1);
  audio.update(state, 0.5, false);
  assert.deepEqual(voices(), []);
  audio.update(state, 0.5, true);
  move(0, 4);
  audio.update(state, 0, true);
  assert.deepEqual(voices(), []);
  audio.update(state, 0.5, true);
  move(1);
  audio.resetEnvironment();
  assert.deepEqual(voices(), []);
  await audio.dispose();
  assert.ok(context.nodes.every((n) => n.disconnected));
});
