import { createCircuitAudio } from '../../audio/circuit.js';
import { createHazardContactAudio } from '../../audio/hazard-contact.js';
import { HELION_ECLIPSE } from './thermal.js';

export function createHelionAudio(
  context,
  bus,
  { track, readFeedback, fetchAudio },
) {
  const contact = createHazardContactAudio(context, bus, {
    readFeedback,
    fetchAudio,
  });
  if (!track) return contact;
  const circuit = createCircuitAudio(context, bus, {
    track,
    createWorld: createShutterAudio,
    samples: {},
    fetchAudio,
    flybys: track.jumps.map((jump) => jump.takeoff - 25),
  });
  return {
    ...circuit,
    prepare: () => Promise.all([circuit.prepare(), contact.prepare()]),
    update(frame) {
      contact.update(frame);
      const motion = frame.motion?.motion ?? frame.motion ?? {};
      circuit.update({ ...frame, motion: motion.flight ?? motion });
    },
    stop() {
      contact.stop();
      circuit.stop();
    },
    getPresentation: () => ({
      ...circuit.getPresentation(),
      contact: contact.getPresentation(),
    }),
    dispose() {
      circuit.dispose();
      contact.dispose();
    },
  };
}

// Two steel latches and the release of pressure in the cold rail.
// Render once at the output sample rate. The audition owns the same clips.
function shutterClips(context) {
  const rate = context.sampleRate;
  let seed = 27851;
  const { sin, exp, PI, tanh } = Math;
  function render(seconds, cutoff, sound) {
    const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const pole = 1 - exp((-2 * PI * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      a += pole * (seed / 2147483648 - 1 - a);
      b += pole * (a - b);
      low += (780 / rate) * (b - low);
      const t = i / rate;
      data[i] =
        Math.min(1, t * 300, (seconds - t) * 20) * tanh(sound(t, b, low));
    }
    return buffer;
  }
  return {
    shutter: render(0.88, 850, (t, grit, low) => {
      const plate = sin(2 * PI * (62 * t + 1.21 * (1 - exp(-38 * t))));
      const frame = sin(2 * PI * 139 * t);
      return (
        exp(-9 * t) * (0.8 * plate + 0.3 * frame + 3.2 * grit) +
        2.7 * low * exp(-3.5 * t)
      );
    }),
    coolant: render(
      1.24,
      620,
      (t, air, low) =>
        (air * 2.4 + low * 3.3) * Math.min(1, t * 13) * exp(-2.8 * t),
    ),
  };
}

export function createShutterAudio(context, bus, { track } = {}) {
  const clips = shutterClips(context);
  const voices = new Map();
  let previous,
    lastCue,
    disposed = false,
    triggerCount = 0;
  function play(id, level, pan, delay = 0, pitch = 1) {
    if (disposed || context.state !== 'running' || voices.size >= 4)
      return false;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    gain.gain.value = level;
    stereo.pan.value = pan;
    source.playbackRate.value = pitch;
    source.connect(gain).connect(stereo).connect(bus);
    function release() {
      voices.delete(source);
      source.onended = null;
      source.disconnect();
      stereo.disconnect();
      gain.disconnect();
    }
    voices.set(source, release);
    source.onended = release;
    source.start(context.currentTime + delay);
    triggerCount++;
    lastCue = id;
    return true;
  }
  function warn(level) {
    return (
      play('shutter', 0.45 * level, -0.4) &&
      play('shutter', 0.54 * level, 0.42, 0.31, 0.83)
    );
  }
  function stop() {
    for (const [source, release] of voices) {
      source.stop();
      release();
    }
    previous = undefined;
    lastCue = null;
  }
  return {
    update({ state, reset, cockpit, mode, motion }) {
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      const { distance, time, speed } = state;
      const prior = previous;
      previous = { distance, time };
      if (!prior || motion.mode !== 'magnetic') return;
      const delta = distance - prior.distance,
        dt = time - prior.time;
      if (delta <= 0 || dt <= 0 || dt > 0.25 || delta > speed * dt * 1.6 + 5)
        return;
      const s = distance % track.length;
      const crossed = (point) => s >= point && s - delta < point;
      const level = cockpit ? 0.74 : 1;
      for (const zone of track.thermalZones) {
        if (zone.warning && crossed(zone.start - HELION_ECLIPSE.warning))
          warn(level);
        if (zone.kind === 'cooling' && crossed(zone.start))
          play('coolant', 0.37 * level, 0);
      }
    },
    trigger: () => false,
    audition(id) {
      stop();
      if (id === 'shutter') return warn(1);
      if (id === 'coolant') return play('coolant', 0.37, 0);
      return false;
    },
    stop,
    getPresentation: () => ({
      type: 'helion',
      triggerCount,
      lastCue,
      activeVoices: voices.size,
    }),
    dispose() {
      disposed = true;
      stop();
    },
  };
}
