import { smooth } from '../../audio/propulsion.js';
import { createVoices, pitches } from './audio/voices.js';
import { createStage } from './audio/stage.js';

const wheelSounds = ['motor', 'ball', 'clicks', 'roulette'];
const waterSounds = ['parade', 'crown', 'chute'];

export function createJackpotAudio(
  context,
  bus,
  { track, showTime, sample } = {},
) {
  const voices = createVoices(context);
  const active = new Map(),
    beds = new Map();
  const stage = createStage(track, loop, strike);
  let disposed = false,
    last = null,
    chain = 0,
    pace = 1;
  let lastCue = null;

  function play(buffer, at, gain, pan, rate, looping = false, offset = 0) {
    // Fourteen short voices cover a full picker sweep, even when scheduled
    // ahead of time. Leave room for the wheel, a spray bank and release tails.
    if (!buffer || active.size >= 20) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    level.gain.value = gain;
    stereo.pan.value = pan;
    let filter;
    if (looping) {
      source.loop = true;
      filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.64;
      source.connect(filter).connect(level);
    } else source.connect(level);
    level.connect(stereo).connect(bus);
    function disconnect() {
      active.delete(source);
      source.disconnect();
      filter?.disconnect();
      level.disconnect();
      stereo.disconnect();
      source.onended = null;
    }
    active.set(source, disconnect);
    source.onended = disconnect;
    source.start(at, buffer.duration * offset);
    return { source, level: level.gain, pan: stereo.pan, filter };
  }

  function strike(id, at, pan, gain = 1, rate = 1) {
    if (play(voices[id], at, gain, pan, rate)) lastCue = id;
  }

  function release(id, bed, at) {
    smooth(bed.level, 0, at, 0.026);
    bed.source.stop(at + 0.18);
    beds.delete(id);
  }

  // Keep the phase continuous through camera motion. Silent beds release
  // their nodes so distant landmarks have no audio processing cost.
  function loop(id, at, gain, pan, rate, cutoff, offset = 0) {
    let bed = beds.get(id);
    if (gain < 0.0005) {
      if (bed) release(id, bed, at);
      return;
    }
    if (!bed) {
      const synth = voices[id];
      bed = play(synth ?? sample?.('fountain'), at, 0, pan, rate, true, offset);
      if (!bed) return;
      if (synth) bed.source.loopStart = 0.04;
      bed.filter.frequency.value = cutoff;
      beds.set(id, bed);
    }
    smooth(bed.level, gain, at, 0.044);
    smooth(bed.pan, pan, at, 0.04);
    smooth(bed.filter.frequency, cutoff, at, 0.05);
    smooth(bed.source.playbackRate, rate, at, 0.075);
  }

  function hit(at, suit, side, count) {
    const pan = -side * 0.46;
    const force = 0.72 + 0.28 * pace;
    const pitch = 0.94 + 0.06 * pace + 0.022 * (count - 1);
    strike('impact', at, pan, force, pitch);
    strike('spring', at + 0.023, pan, force, pitch);
    strike(suit, at + 0.036, pan * 0.84);
    strike('kick', at + 0.054, -pan * 0.38, force, pitch);
    if (count === 2) strike('accent', at + 0.134, pan * 0.26);
    if (count === 3) strike('coins', at + 0.149, 0);
  }

  function stop() {
    for (const [source, disconnect] of active) {
      source.stop();
      disconnect();
    }
    beds.clear();
    stage.reset();
    last = lastCue = null;
    chain = 0;
    pace = 1;
  }

  return {
    update(frame) {
      if (disposed || !track) return;
      if (context.state !== 'running' || frame.mode !== 'racing') return stop();
      pace = Math.min(1.32, Math.max(0, (frame.state.speed ?? 148) / 148));
      const time = showTime?.() ?? frame.time ?? frame.state.time;
      stage.update(
        frame,
        frame.settings?.reducedMotion ? 0 : time,
        context.currentTime,
      );
    },
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        type !== 'jackpot-bumper' ||
        !Object.hasOwn(pitches, payload?.suit)
      )
        return false;
      const { suit, side, time, distance, id } = payload;
      if (last && id === last.id && time === last.time) return false;
      // Count successive contacts within one bank only. No scoring or
      // simulation state is involved, and a rewind breaks the sequence.
      const next =
        last &&
        id !== last.id &&
        time > last.time &&
        time - last.time < 0.82 &&
        distance > last.distance &&
        distance - last.distance < 78;
      chain = next ? chain + 1 : 1;
      last = payload;
      hit(context.currentTime, suit, side, chain);
      return true;
    },
    audition(id) {
      if (disposed) return false;
      stop();
      const start = context.currentTime;
      if (waterSounds.includes(id) && !sample?.('fountain')) return false;
      if (wheelSounds.includes(id) || waterSounds.includes(id)) {
        stage.audition(id, start);
        for (const [name, bed] of beds) release(name, bed, start + 2.81);
      } else if (['bumper', 'combo', 'flourish'].includes(id)) {
        hit(start, 'spade', -1, 1);
        if (id !== 'bumper') hit(start + 0.38, 'heart', -1, 2);
        if (id === 'flourish') hit(start + 0.76, 'diamond', -1, 3);
      } else if (Object.hasOwn(voices, id)) strike(id, start, 0);
      return active.size > 0;
    },
    getPresentation: () => ({
      activeVoices: active.size,
      activeLoops: [...beds.keys()],
      chain,
      lastCue,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
