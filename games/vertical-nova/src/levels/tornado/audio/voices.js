import { createPrairieSounds } from './synthesis.js';

const levels = {
  warning: 0.21,
  gust: 0.22,
  pressure: 0.23,
  swirl: 0.16,
  funnel: 0.29,
  clatter: 0.38,
  diesel: 0.32,
};
const shots = {
  thunder: 0.36,
  debris: 0.31,
  skim: 0.21,
  horn: 0.23,
  roof: 0.53,
  pole: 0.48,
};

// Auditions and the circuit share the same recordings, synthesis, filters
// and mix. Only the driver's approach and exit are scripted in the picker.
export function createPrairieVoices(context, bus, sample) {
  let sounds = createPrairieSounds(context);
  const playing = new Set();
  const loops = new Map();

  function voice(buffer, at, pan, rate, loop = false, cutoff = 0) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const panner = context.createStereoPanner();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    gain.gain.value = 0;
    panner.pan.value = pan;
    const filter = cutoff ? context.createBiquadFilter() : null;
    if (filter) {
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.8;
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    gain.connect(panner).connect(bus);
    function release() {
      playing.delete(v);
      source.onended = null;
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
      panner.disconnect();
    }
    const v = {
      gain: gain.gain,
      pan: panner.pan,
      rate: source.playbackRate,
      filter,
      end: (time) => source.stop(time),
      stop() {
        source.stop();
        release();
      },
    };
    playing.add(v);
    source.onended = release;
    source.start(at);
    return v;
  }

  function layer(id, at, pan, rate) {
    let buffer = sounds[id];
    if (id === 'diesel' || id === 'funnel') buffer = sample(id);
    if (id === 'warning') buffer = sounds.swirl;
    if (!buffer) return null;
    const sweep = id === 'warning' || id === 'swirl';
    const v = voice(buffer, at, pan, rate, true, sweep ? 940 : 0);
    if (sweep) {
      v.filter.type = 'bandpass';
      v.filter.Q.value = id === 'warning' ? 2.3 : 1.1;
    }
    return v;
  }

  function follow(id, amount, pan, rate = 1, frequency = 0) {
    const now = context.currentTime;
    let v = loops.get(id);
    if (amount < 0.001) {
      if (v) {
        v.gain.setTargetAtTime(0, now, 0.036);
        v.end(now + 0.2);
        loops.delete(id);
      }
      return;
    }
    if (!v) {
      v = layer(id, now, pan, rate);
      // The course can already be running while the recording decodes.
      // Try again next frame, without latching a different loop in its place.
      if (!v) return;
      loops.set(id, v);
    }
    v.gain.setTargetAtTime(amount * levels[id], now, 0.057);
    v.pan.setTargetAtTime(pan, now, 0.06);
    v.rate.setTargetAtTime(rate, now, 0.11);
    if (frequency) v.filter.frequency.setTargetAtTime(frequency, now, 0.08);
  }

  function strike(id, pan, level = 1, delay = 0, rate = 1, solo) {
    const at = context.currentTime + delay;
    const volume = shots[id] * level;
    function play(buffer, strength, duration, pitch, cutoff = 0) {
      const v = voice(buffer, at, pan, pitch, false, cutoff);
      v.gain.setValueAtTime(0, at);
      v.gain.linearRampToValueAtTime(strength, at + 0.004);
      v.gain.setValueAtTime(strength, at + duration * 0.86);
      v.gain.linearRampToValueAtTime(0, at + duration);
      v.end(at + duration);
      return v;
    }

    if (id === 'thunder') {
      play(sounds.thunder, volume, 2.95, rate, 1600 + 1200 * level);
    } else if (id === 'horn') {
      const v = play(sounds.horn, volume, 2.2, rate, 3100);
      v.rate.setValueAtTime(rate, at + 0.5);
      v.rate.linearRampToValueAtTime(rate * 0.955, at + 1.6);
    } else if (id === 'skim') {
      const v = play(sounds.swirl, volume, 0.33, 0.82, 3400);
      v.rate.setValueAtTime(0.82, at);
      v.rate.linearRampToValueAtTime(1.65, at + 0.28);
    } else if (id === 'debris') {
      const v = play(sounds.debris, volume, 1.3, rate);
      v.pan.setValueAtTime(pan, at);
      v.pan.linearRampToValueAtTime(-pan * 0.7, at + 0.75);
      v.rate.setValueAtTime(rate * 1.21, at);
      v.rate.linearRampToValueAtTime(rate * 0.83, at + 0.6);
    } else if (id === 'roof' || id === 'pole') {
      // The complete strike needs both layers. Only an explicit solo in
      // the picker plays the strain or wire at full volume on its own.
      if (solo !== 'synthesis') {
        const recording = sample(id);
        if (!recording) return false;
        play(recording, volume, Math.min(recording.duration, 2.8), 1);
      }
      if (solo !== 'sample')
        play(sounds[id], volume * (solo === 'synthesis' ? 1 : 0.49), 2.8, rate);
    } else return false;
    return true;
  }

  function audition(id) {
    const part = {
      wire: ['pole', 'synthesis'],
      timber: ['roof', 'synthesis'],
      'roof-sample': ['roof', 'sample'],
      'pole-sample': ['pole', 'sample'],
    }[id];
    if ((id === 'diesel' || id === 'train') && !sample('diesel')) return false;
    if ((id === 'funnel' || id === 'tornado') && !sample('funnel'))
      return false;
    if (Array.isArray(part)) {
      stop();
      return strike(part[0], 0, 1, 0, 1, part[1]);
    }
    if (
      !Object.hasOwn(levels, id) &&
      !Object.hasOwn(shots, id) &&
      id !== 'train' &&
      id !== 'tornado'
    )
      return false;
    stop();
    const now = context.currentTime;
    function pass(name, duration, from, to) {
      const v = layer(name, now, from, 1);
      const peak = name === 'warning' ? 0.83 : 0.52;
      v.gain.setValueAtTime(0, now);
      v.gain.linearRampToValueAtTime(levels[name], now + duration * peak);
      v.gain.linearRampToValueAtTime(0, now + duration);
      v.pan.setValueAtTime(from, now);
      v.pan.linearRampToValueAtTime(to, now + duration);
      v.rate.setValueAtTime(1.08, now);
      v.rate.linearRampToValueAtTime(0.91, now + duration);
      if (v.filter) {
        v.filter.frequency.setValueAtTime(630, now);
        v.filter.frequency.linearRampToValueAtTime(1710, now + duration * peak);
        v.filter.frequency.linearRampToValueAtTime(740, now + duration);
      }
      v.end(now + duration);
    }
    if (id === 'train') {
      pass('diesel', 3.5, -0.65, 0.77);
      pass('clatter', 3.5, -0.83, 0.48);
      strike('horn', -0.45, 0.9, 0.52, 1.025);
    } else if (id === 'tornado') {
      pass('pressure', 3.5, 0.21, -0.17);
      pass('swirl', 3.5, 0.8, -0.66);
      pass('funnel', 3.5, 0.61, -0.13);
      strike('debris', 0.79, 1, 1.53);
    } else if (Object.hasOwn(shots, id)) {
      return strike(id, id === 'debris' ? 0.8 : 0.24);
    } else if (id === 'warning') pass(id, 1.2, -0.77, -0.57);
    else if (id === 'gust') pass(id, 2.8, 0.55, 0.55);
    else pass(id, 2.8, -0.55, 0.55);
    return true;
  }

  function stop() {
    for (const v of playing) v.stop();
    loops.clear();
  }

  return {
    follow,
    strike,
    audition,
    stop,
    get size() {
      return playing.size;
    },
    dispose() {
      stop();
      sounds = undefined;
    },
  };
}
