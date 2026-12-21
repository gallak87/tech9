import { Vector3 } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { inductionBanks, sledPose } from './driver.js';

export function createShatterlineAudio(context, bus, { track }) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: createDriverAudio,
    samples: {},
    flybys: [],
  });
}

const tau = Math.PI * 2;
const { exp, sin, tanh } = Math;
const unit = (v) => Math.max(0, Math.min(1, v));

// A low pressure front, the mount shuddering against its stops, then a
// softer reflection off the mountain. The sled has a sustained induction
// growl with a beating pair of windings under the displaced air.
function driverBuffers(context) {
  const rate = Math.min(context.sampleRate, 22050);
  let seed = 4709;
  function render(seconds, cutoff, signal) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const pole = 1 - exp((-tau * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    // Prime both poles with the end of the same noise for a clean loop.
    for (let i = -Math.round(rate / 10); i < data.length; i++) {
      a += pole * (data.at(i) - a);
      b += pole * (a - b);
      low += (610 / rate) * (b - low);
      if (i >= 0) data[i] = tanh(signal(i / rate, b, low));
    }
    return buffer;
  }
  return {
    coil: render(0.96, 560, (t, air, low) => {
      const front = sin(tau * (41 * t + 2 * (1 - exp(-26 * t))));
      const recoil = sin(tau * 108 * t) * exp(-17 * Math.abs(t - 0.093));
      const echo = exp(-7 * Math.abs(t - 0.32));
      return (
        Math.min(1, 210 * t, 18 * (0.96 - t)) *
        ((0.92 * front + 2 * air) * exp(-8.5 * t) +
          0.26 * recoil +
          (2.8 * low + air) * echo)
      );
    }),
    sled: render(2, 420, (t, air, low) => {
      const breath = 1 + 0.27 * sin(tau * 4.5 * t);
      const shaft = tau * 59 * t + 1.6 * sin(tau * 2 * t);
      return (
        2.3 * low +
        1.5 * air * breath +
        0.19 * sin(shaft) +
        0.11 * sin(shaft + tau * 3.5 * t)
      );
    }),
  };
}

export function createDriverAudio(context, bus, { track } = {}) {
  const clips = driverBuffers(context);
  const banks = track ? inductionBanks(track) : [];
  const voices = new Set();
  const offset = new Vector3();
  let previous,
    sled,
    disposed = false,
    discharges = 0;

  function play(id, level, delay = 0, rate = 1, pan = 0) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = id === 'sled';
    source.playbackRate.value = rate;
    amp.gain.value = level;
    stereo.pan.value = pan;
    source.connect(amp).connect(stereo).connect(bus);
    const voice = { source, gain: amp.gain, pan: stereo.pan };
    voices.add(voice);
    source.onended = () => {
      source.onended = null;
      voices.delete(voice);
      source.disconnect();
      amp.disconnect();
      stereo.disconnect();
    };
    source.start(context.currentTime + delay);
    return voice;
  }

  function stop() {
    for (const voice of voices) {
      voice.source.stop();
      voice.source.onended();
    }
    previous = sled = undefined;
    discharges = 0;
  }

  function discharge(index, level, delay = 0, pan = 0) {
    if (voices.size >= 6) return;
    play(
      'coil',
      (0.29 + 0.047 * index) * level,
      delay,
      1.06 - 0.06 * index,
      pan,
    );
    discharges++;
  }

  function followSled(pose, ship, camera, dt, level) {
    const now = context.currentTime;
    if (!pose.visible) {
      if (sled && sled.fade === undefined) {
        smooth(sled.gain, 0, now, 0.05);
        sled.fade = now;
      } else if (sled && now - sled.fade > 0.32) {
        sled.source.stop();
        sled.source.onended();
        sled = undefined;
      }
      return;
    }
    // A flight keeps the road station at the lip. Use the presented hull
    // and camera for both stereo direction and actual closing velocity.
    offset.copy(pose.position).sub(ship.group.position);
    const range = Math.max(1, offset.length());
    const right = camera.matrixWorld.elements;
    const pan =
      (offset.x * right[0] + offset.y * right[1] + offset.z * right[2]) / range;
    const closing =
      sled?.pass === pose.pass && dt > 0 && dt < 0.25
        ? (sled.range - range) / dt
        : 0;
    const power = unit(pose.speed / 320);
    const mix = ((0.21 + 0.19 * power) * level) / (1 + (range / 240) ** 2);
    sled ??= play('sled', 0);
    sled.pass = pose.pass;
    sled.range = range;
    sled.fade = undefined;
    smooth(sled.gain, mix, now, 0.07);
    smooth(sled.pan, 0.76 * pan, now, 0.045);
    smooth(
      sled.source.playbackRate,
      0.74 + 0.26 * power + 0.16 * tanh(closing / 220),
      now,
      0.08,
    );
  }

  return {
    update({ state, motion, ship, camera, mode, cockpit, reset }) {
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      const { time, distance, lateral, speed } = state;
      const prior = previous;
      const dt = time - prior?.time;
      const level = cockpit ? 0.75 : 1;
      followSled(sledPose(track, state, motion), ship, camera, dt, level);
      previous = { time, distance, mode: motion.mode };
      if (
        motion.mode !== 'magnetic' ||
        prior?.mode !== 'magnetic' ||
        !(dt > 0 && dt < 0.25) ||
        distance <= prior.distance ||
        distance - prior.distance > 1.7 * speed * dt + 5
      )
        return;
      for (const bank of banks)
        if (prior.distance < bank.station && distance >= bank.station)
          discharge(bank.index, level, 0, -0.4 * tanh(lateral / 20));
    },
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'coil') discharge(2, 1);
      if (id === 'bank' || id === 'sequence')
        for (let i = 0; i < 4; i++) discharge(i, 1, 0.48 * i);
      if (id === 'sled' || id === 'sequence') {
        const at = context.currentTime + (id === 'sequence' ? 1.62 : 0);
        sled = play('sled', 0, at - context.currentTime);
        sled.gain.setValueAtTime(0, at);
        sled.gain.linearRampToValueAtTime(0.31, at + 1.16);
        sled.gain.linearRampToValueAtTime(0, at + 2.8);
        sled.pan.setValueAtTime(-0.66, at);
        sled.pan.linearRampToValueAtTime(0.66, at + 2.4);
        sled.source.playbackRate.setValueAtTime(1.13, at);
        sled.source.playbackRate.linearRampToValueAtTime(0.84, at + 2.5);
      }
      return voices.size > 0;
    },
    getPresentation: () => ({
      activeVoices: voices.size,
      discharges,
      sled: sled?.pass ?? null,
      sledRange: sled?.range ?? null,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
