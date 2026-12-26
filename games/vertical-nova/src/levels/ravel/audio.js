import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';

export function createRavelAudio(context, bus, { track }) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: createSailAudio,
    samples: {},
    flybys: track.jumps.filter((j) => !j.optional).map((j) => j.takeoff - 24),
  });
}

// Strands rubbing under rising tension, then a loaded drum settling on its
// stop. Fold a short tail into the loop so the cable never clicks at the join.
function cableBuffers(context) {
  const rate = Math.min(22050, context.sampleRate);
  const { exp, sin, tanh, PI } = Math;
  let seed = 8117;
  function render(seconds, cutoff, loop, synth) {
    const n = Math.round(seconds * rate);
    const wrap = loop ? Math.round(rate * 0.12) : 0;
    const buffer = context.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    const k = 1 - exp((-2 * PI * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = 0; i < n + wrap; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      a += k * (seed / 2147483648 - 1 - a);
      b += k * (a - b);
      low += (530 / rate) * (b - low);
      const signal = tanh(synth(i / rate, b, low));
      if (i < n) data[i] = signal;
      else {
        const j = i - n;
        data[j] = signal + ((data[j] - signal) * j) / wrap;
      }
    }
    return buffer;
  }
  return {
    strain: render(2.5, 420, true, (t, grit, low) => {
      const body = 2 * PI * 59 * t + sin(19 * t) + 0.8 * sin(7 * t);
      const pull = (0.5 + 0.5 * sin(41 * t + 2.3 * sin(13 * t))) ** 3;
      const twist = sin(body) + 0.37 * sin(1.57 * body + 1.7 * sin(31 * t));
      return 1.8 * low + (0.31 + pull) * (0.22 * twist + 1.4 * grit);
    }),
    crest: render(0.65, 540, false, (t, grit, low) => {
      const phase = 2 * PI * (43 * t + 1.9 * (1 - exp(-31 * t)));
      const shock = 0.62 * sin(phase) + 0.21 * sin(1.48 * phase) + 2 * grit;
      return (
        Math.min(1, 160 * t, (0.65 - t) * 20) *
        (exp(-10 * t) * shock + 2.4 * low * exp(-5 * t))
      );
    }),
  };
}

const unit = (x) => Math.min(1, Math.max(0, x));

export function createSailAudio(context, bus, { track } = {}) {
  const buffers = cableBuffers(context);
  const voices = new Set();
  let previous,
    cable,
    load = 0,
    crests = 0,
    disposed = false;

  function play(id, level, delay = 0) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    source.buffer = buffers[id];
    source.loop = id === 'strain';
    amp.gain.value = level;
    source.connect(amp).connect(bus);
    const voice = { source, gain: amp.gain, release };
    function release() {
      source.onended = null;
      voices.delete(voice);
      source.disconnect();
      amp.disconnect();
    }
    voices.add(voice);
    source.onended = release;
    source.start(context.currentTime + delay);
    return voice;
  }

  function stop() {
    for (const voice of voices) {
      voice.source.stop();
      voice.release();
    }
    previous = cable = undefined;
    load = 0;
  }

  return {
    update({ mode, state, motion, cockpit, reset }) {
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      const { distance, lateral, speed } = state;
      const now = context.currentTime;
      // Use the same interpolated clock as the rendered sail. Exclude the
      // fixed launch ramp and the suspended station during ballistic flight.
      const time = track.presentationTime;
      const wave =
        motion.mode === 'magnetic' ? track.waveAt(distance, lateral) : null;
      const height = unit((wave?.dynamicHeight ?? 0) / 16);
      const lift = unit((wave?.materialVelocity ?? 0) / 12);
      load = 0.45 * height + 0.55 * lift;
      const level = cockpit ? 0.78 : 1;
      if (load > 0.001) {
        cable ??= play('strain', 0);
        cable.silentSince = undefined;
        smooth(cable.gain, 0.42 * level * load, now, 0.035);
        smooth(cable.source.playbackRate, 0.78 + 0.32 * height, now, 0.06);
      } else if (cable) {
        if (cable.silentSince === undefined) {
          cable.silentSince = now;
          smooth(cable.gain, 0, now, 0.025);
        } else if (now - cable.silentSince > 0.18) {
          cable.source.stop();
          cable.release();
          cable = undefined;
        }
      }
      // Only the positive-to-negative turn of a supported swell loads the
      // drum. Ignore phase changes from respawns, seeks and other ribbons.
      const prior = previous;
      previous = wave?.id ? { distance, time, wave } : null;
      if (!prior || !previous || wave.id !== prior.wave.id) return;
      const dt = time - prior.time;
      const delta = distance - prior.distance;
      if (
        dt > 0 &&
        dt < 0.25 &&
        Math.abs(delta) < 1.6 * speed * dt + 5 &&
        prior.wave.materialVelocity > 0 &&
        wave.materialVelocity <= 0 &&
        height > 0.1 &&
        voices.size < 3
      ) {
        play('crest', 0.39 * level * height);
        crests++;
      }
    },
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'strain' || id === 'swell') {
        const { gain } = play('strain', 0);
        const now = context.currentTime;
        gain.setValueAtTime(0, now);
        gain.linearRampToValueAtTime(0.36, now + 0.55);
        gain.linearRampToValueAtTime(0.19, now + 0.92);
        gain.linearRampToValueAtTime(0, now + 1.56);
        if (id === 'swell') play('crest', 0.39, 0.92);
      } else if (id === 'crest') play('crest', 0.39);
      else return false;
      return true;
    },
    getPresentation: () => ({ activeVoices: voices.size, load, crests }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
