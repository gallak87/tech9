import { Vector3 } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { airborneGravity, tidalResponse } from './track/forces.js';
import {
  UMBRA_FRACTURES,
  UMBRA_FRACTURE_START,
  UMBRA_INFALL_START,
} from './environment/constants.js';

export const umbraSamples = {
  lensing: new URL(
    '../../../assets/audio/sfx/circuits/umbra-lensing.wav',
    import.meta.url,
  ).href,
};

export function createUmbraAudio(context, bus, { track, fetchAudio }) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: createTidalAudio,
    samples: umbraSamples,
    fetchAudio,
    flybys: [],
  });
}

const { exp, sin, tanh, PI } = Math;
const turn = 2 * PI;

function telescopeBuffers(context) {
  let seed = 4202280797;
  function render(seconds, cutoff, synth) {
    const rate = Math.min(context.sampleRate, cutoff < 400 ? 8000 : 16000);
    const n = Math.round(seconds * rate);
    const buffer = context.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    // Warm the filters on the tail of the same noise for a seamless loop.
    const pole = 1 - exp((-turn * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = -Math.round(rate / 10); i < n; i++) {
      a += pole * (data[i < 0 ? n + i : i] - a);
      b += pole * (a - b);
      low += (570 / rate) * (b - low);
      if (i >= 0) data[i] = tanh(synth(i / rate, b, low));
    }
    return buffer;
  }
  return {
    // The telescope sheds whole ribs. Short splinters give way to the
    // housing's much longer, lower response.
    snap: render(1.36, 1180, (t, grain, low) => {
      const split = exp(-23 * t) + 0.53 * exp(-47 * Math.abs(t - 0.14));
      const recoil = sin(turn * (79 * t + 3 * (1 - exp(-18 * t))));
      return (
        Math.min(1, t * 270, (1.36 - t) * 8) *
        (5 * grain * split +
          0.62 * recoil * exp(-6 * t) +
          (4.2 * low + grain) * exp(-3.2 * Math.abs(t - 0.22)))
      );
    }),
    rumble: render(6, 275, (t, grain, low) => {
      const fall = exp(-0.58 * t);
      const vibration = sin(turn * (36 * t + 67 * (1 - fall)));
      return (
        Math.min(1, t * 3, 6 - t) *
        fall *
        (4.2 * low + (0.7 + 1.2 * fall) * grain + 0.24 * vibration)
      );
    }),
  };
}

export function createTidalAudio(context, bus, { track, sample }) {
  const clips = telescopeBuffers(context);
  const voices = new Set();
  const listenerRight = new Vector3();
  let disposed = false,
    previousTime,
    lens;
  let pull = 0,
    fractures = 0;

  function own(source, ...nodes) {
    voices.add(source);
    source.onended = () => {
      source.onended = null;
      voices.delete(source);
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
  }

  function play(id, gain, rate = 1, delay = 0, offset = 0) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    amp.gain.value = gain;
    source.connect(amp).connect(stereo).connect(bus);
    own(source, amp, stereo);
    source.start(context.currentTime + delay, offset);
  }

  function stop() {
    for (const source of voices) {
      source.stop();
      source.onended();
    }
    previousTime = lens = undefined;
    pull = fractures = 0;
  }

  function signedPull({ state, motion, ship, camera }) {
    const movement = motion.motion ?? motion;
    if (movement.mode === 'magnetic') {
      // Positive lateral acceleration is pilot left throughout the roll.
      const tide = tidalResponse(track, state.distance, state.lateral);
      return -tide.lateralAcceleration;
    }
    if (movement.mode !== 'flight') return 0;
    const jump = track.jumps.find((j) => j.id === movement.flight.id);
    if (!jump) return 0;
    // The station stays at the lip. Project the field at the flying ship.
    const field = airborneGravity({ jump, position: ship.group.position });
    camera.updateMatrixWorld();
    return field.dot(listenerRight.setFromMatrixColumn(camera.matrixWorld, 0));
  }

  function openLens(at, side, buffer) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 1;
    amp.gain.value = 0;
    source.connect(amp).connect(bus);

    // Leave the full body in the middle. Only the extra shimmer that
    // carries over the drive moves with the stretched edge of the hull.
    const edge = context.createBiquadFilter();
    edge.type = 'highpass';
    edge.frequency.value = 320;
    edge.Q.value = 0.65;
    const lift = context.createGain();
    lift.gain.value = 0.55;
    const stereo = context.createStereoPanner();
    amp.connect(edge).connect(lift).connect(stereo).connect(bus);
    own(source, amp, edge, lift, stereo);
    source.start(at);
    return { source, side, gain: amp.gain, pan: stereo.pan };
  }

  function bend(force, delay) {
    const at = context.currentTime + (delay ?? 0);
    const size = Math.abs(force);
    const side = Math.sign(force);
    const preview = delay !== undefined;
    function adjust(param, value, response) {
      if (preview) param.linearRampToValueAtTime(value, at);
      else smooth(param, value, at, response);
    }
    // Cross zero on the actual roll, even if boost skips the zero frame.
    // Let each new pull acquire its own descending tone and slowing ripples.
    if (lens && (size < 0.25 || side !== lens.side)) {
      adjust(lens.gain, 0, 0.018);
      lens.source.stop(at + 0.12);
      lens = undefined;
    }
    if (!lens) {
      if (size < 0.5) return;
      const buffer = sample('lensing');
      if (!buffer) return;
      lens = openLens(at, side, buffer);
    }
    const load = tanh(size / 21);
    const swell = 0.64 * load ** 0.78 * Math.min(1, size / 5);
    adjust(lens.gain, swell, size < 5 ? 0.016 : 0.035);
    adjust(lens.pan, 0.18 * tanh(force / 18), 0.075);
    adjust(lens.source.playbackRate, 1.24 - 0.26 * load, 0.055);
  }

  function fracture(index, delay = 0) {
    const rate = [1.08, 0.94, 1.17, 0.87, 0.76][index];
    play('snap', 0.28 + 0.04 * index, rate, delay);
    fractures++;
  }

  return {
    update(frame) {
      if (
        disposed ||
        context.state !== 'running' ||
        frame.mode !== 'racing' ||
        frame.reset
      )
        return stop();
      const { time } = frame.state;
      const dt = time - previousTime;
      if (dt < 0 || dt > 0.3) stop();
      pull = signedPull(frame);
      bend(pull);
      // Cross each visible breakaway once. On resume, only the surviving
      // rumble can continue, at the matching offset in simulation time.
      for (const [index, at] of UMBRA_FRACTURES.entries())
        if (previousTime < at && time >= at) fracture(index);
      const offset = time - UMBRA_INFALL_START;
      if (
        (previousTime === undefined || previousTime < UMBRA_INFALL_START) &&
        offset >= 0 &&
        offset < clips.rumble.duration
      )
        play('rumble', 0.36, 1, 0, offset);
      previousTime = time;
    },
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'reversal') {
        // Exposed Kestrel through the Bearing, including the longer return.
        for (const [at, force] of [
          [0, 0.5],
          [0.25, 10],
          [0.75, 38],
          [1.4, 34],
          [1.85, 14],
          [2.08, 0],
          [2.1, -1],
          [2.5, -24],
          [2.87, -39],
          [3.5, -33],
          [4.75, -28],
          [5.5, -21],
          [5.95, -2],
          [6.05, 0],
        ])
          bend(force, at);
      }
      if (id === 'snap') fracture(0);
      if (id === 'rumble') play(id, 0.36);
      if (id === 'collapse') {
        UMBRA_FRACTURES.forEach((at, i) =>
          fracture(i, at - UMBRA_FRACTURE_START),
        );
        play('rumble', 0.36, 1, UMBRA_INFALL_START - UMBRA_FRACTURE_START);
      }
      return voices.size > 0;
    },
    getPresentation: () => ({ activeVoices: voices.size, pull, fractures }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
