import { MathUtils } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { trains } from './trains.js';
import { panelCue, panelLead } from './panels.js';

export function narrowsAudio(context, bus, { track, fetchAudio }) {
  const m = track.landmarks;
  return createCircuitAudio(context, bus, {
    track,
    fetchAudio,
    createWorld: createNarrowsAudio,
    samples: {},
    flybys: [m.arcade, m.train, m.spiral],
  });
}

// The approach plays an open fifth. The coil winds up or down on release,
// then resolves on the destination deck only after magnetic contact.
function voices(context) {
  const rate = Math.min(context.sampleRate, 24000);
  const { sin, exp, PI } = Math;
  const tau = PI * 2;
  let seed = 137;
  function sound(seconds, sample) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    let low = 0,
      high = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += (noise - low) * (1200 / rate);
      high += (noise - high) * (7400 / rate);
      const t = i / rate;
      data[i] =
        Math.min(1, t * 450, (seconds - t) * 22) * sample(t, high - low);
    }
    return buffer;
  }
  function ping(t, hz) {
    if (t < 0) return 0;
    const phase = tau * hz * t;
    return (sin(phase) + 0.36 * sin(phase * 2.01)) * 0.071 * exp(-10 * t);
  }
  function coil(from, to) {
    return sound(0.71, (t, air) => {
      const phase = tau * (from * t + ((to - from) * t * t) / 1.42);
      const sweep = sin((PI * t) / 0.71);
      return (
        (0.12 * air +
          0.064 * sin(phase + 1.1 * sin(phase * 2.01)) +
          0.045 * sin(phase * 0.5)) *
          sweep +
        0.16 * exp(-27 * t) * sin(tau * 92 * t)
      );
    });
  }
  return {
    approach: sound(0.49, (t) => ping(t, 523.25) + ping(t - 0.105, 784)),
    rise: coil(102, 523.25),
    fall: coil(523.25, 102),
    lock: sound(0.54, (t, air) => {
      const phase = tau * (54 * t + 3.7 * (1 - exp(-41 * t)));
      return (
        0.21 * exp(-11 * t) * sin(phase) +
        0.26 * air * exp(-42 * t) +
        ping(t, 1046.5) * 0.68
      );
    }),
    // Paired axle joints, traction motor and air wash. Join on a quiet
    // patch between bogies so the short loop stays continuous.
    rail: sound(2, (t, air) => {
      const phase = tau * 81 * t;
      const joint = (t + 0.08) % 0.25;
      const clack = exp(-56 * joint) + exp(-56 * ((joint + 0.18) % 0.25));
      return (
        0.041 * sin(phase) +
        0.024 * sin(phase * 6 + 0.14 * sin(phase)) +
        0.012 * sin(phase * 9) +
        0.12 * air +
        clack * (0.13 * air + 0.066 * sin(phase * 2))
      );
    }),
  };
}

export function createNarrowsAudio(context, bus, { track } = {}) {
  const clips = voices(context);
  const active = new Map();
  let disposed = false,
    previousTime,
    previousDistance,
    rail,
    lastCue = null;
  function play(id, delay = 0, loop = false) {
    if (active.size >= 8) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = loop;
    level.gain.value = loop ? 0 : 1;
    source.connect(level).connect(stereo).connect(bus);
    function release() {
      source.onended = null;
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
      active.delete(source);
    }
    source.onended = release;
    active.set(source, release);
    source.start(context.currentTime + delay);
    if (!loop) lastCue = id;
    return { gain: level.gain, pan: stereo.pan };
  }
  function stop() {
    for (const [source, release] of active) {
      source.stop();
      release();
    }
    previousTime = previousDistance = rail = undefined;
    lastCue = null;
  }
  function train(frame) {
    const cars = trains.get(track);
    const p = frame.ship.group.position;
    let near = 335,
      closest;
    if (cars && !frame.settings.reducedMotion)
      for (const car of cars) {
        const range = car.distanceTo(p);
        if (range < near) {
          near = range;
          closest = car;
        }
      }
    if (!closest && !rail) return;
    rail ??= play('rail', 0, true);
    if (!rail) return;
    const now = context.currentTime;
    smooth(rail.gain, 1 - MathUtils.smoothstep(near, 36, 335), now, 0.075);
    if (closest) {
      // Camera right rolls with the player in a polarity change.
      const right = frame.camera.matrixWorld.elements;
      const dot =
        (closest.x - p.x) * right[0] +
        (closest.y - p.y) * right[1] +
        (closest.z - p.z) * right[2];
      smooth(rail.pan, (0.85 * dot) / Math.max(1, near), now, 0.055);
    }
  }
  return {
    update(frame) {
      if (disposed) return;
      if (frame.mode !== 'racing' || context.state !== 'running') return stop();
      if (frame.reset) stop();
      const { distance, speed, time } = frame.state;
      const dt = time - previousTime,
        delta = distance - previousDistance;
      if (dt > 0 && dt < 0.25 && delta > 0 && delta < speed * dt * 1.6 + 4) {
        const cue = panelCue(track, frame);
        if (cue && cue.ahead + delta > panelLead) play('approach');
      }
      previousTime = time;
      previousDistance = distance;
      train(frame);
    },
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        typeof payload?.upper !== 'boolean'
      )
        return false;
      if (type === 'polarity-launch')
        return !!play(payload.upper ? 'rise' : 'fall');
      if (type === 'polarity-land') return !!play('lock');
      return false;
    },
    audition(id) {
      if (disposed) return false;
      stop();
      if (id === 'sequence') {
        play('approach');
        play('rise', 0.74);
        play('lock', 1.48);
        return true;
      }
      return Object.hasOwn(clips, id) && !!play(id);
    },
    stop,
    getPresentation: () => ({ lastCue, activeVoices: active.size }),
    dispose() {
      disposed = true;
      stop();
    },
  };
}
