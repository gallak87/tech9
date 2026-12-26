import { MathUtils } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { spill, spillPhase, spillPoint } from './spill-phase.js';

export const vesperAudio = (getTrack) => ({
  environment: (context, bus, { fetchAudio }) =>
    createCircuitAudio(context, bus, {
      track: getTrack(),
      createWorld: createVesperAudio,
      fetchAudio,
      samples: {},
      flybys: [520, 1170, 1520, 3440, 3790, 7470, 7940],
    }),
});

const { smoothstep } = MathUtils;
const { sin, exp, PI } = Math;
const tau = PI * 2;

// Short seeded beds. Each folds its extra tail into the first 90 ms so the
// timber's resonance, water and sticky filaments continue through loop wraps.
function voices(context) {
  const rate = Math.min(22050, context.sampleRate);
  let seed = 60235;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function clip(seconds, cutoff, sample, repeat = true) {
    const count = Math.round(rate * seconds);
    const tail = repeat ? Math.round(rate * 0.09) : 0;
    const buffer = context.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);
    const pole = 1 - exp((-tau * cutoff) / rate);
    let b = 0,
      a = 0,
      low = 0;
    for (let i = 0; i < count + tail; i++) {
      a += (random() * 2 - 1 - a) * pole;
      b += (a - b) * pole;
      low += (b - low) * (510 / rate);
      const t = i / rate;
      const signal = sample(t, b, low);
      if (i >= count) {
        const j = i - count;
        data[j] = MathUtils.lerp(signal, data[j], j / tail);
      } else {
        const edge = repeat ? 1 : Math.min(1, t * 85, (seconds - t) * 12);
        data[i] = signal * edge;
      }
    }
    return buffer;
  }
  // Closely spaced suction pops accelerating as the strands separate.
  let release = 0,
    previous = 0,
    pitch,
    width,
    strength;
  const sap = clip(1.61, 890, (t, noise, low) => {
    if (t >= release) {
      previous = t;
      pitch = 69 + 90 * random();
      width = 10 + 20 * random();
      strength = 0.15 + 0.16 * random();
      release = t + 0.022 + random() ** 2 * 0.12;
    }
    const dt = t - previous;
    const pulse = Math.min(1, dt * 250) * exp(-dt * width);
    const pop = sin(tau * pitch * dt * (1 + 4 * dt));
    return pulse * (pop * strength + 0.41 * noise) + low;
  });
  return {
    sap,
    leaves: clip(2.81, 1350, (t, noise, low) => {
      const rustle = sin(39 * t + 2.9 * sin(15 * t));
      const gust = sin(3.71 * t + 1.4 * sin(5.1 * t));
      return (noise - low) * (0.32 + 0.13 * rustle + 0.17 * gust);
    }),
    hollow: clip(3.23, 320, (t, noise, low) => {
      const wood = sin(tau * 59 * t) + 0.47 * sin(tau * 92.3 * t);
      return 0.37 * noise + low * (1.13 + wood * 0.86);
    }),
    falls: clip(
      2.97,
      995,
      (t, noise, low) =>
        (noise * 0.52 + low * 1.51) * (0.87 + 0.11 * sin(7 * t + sin(11 * t))),
    ),
    bow: clip(
      2.24,
      465,
      (t, noise, low) => {
        const p = 7 * t + 0.42 * sin(t * 19);
        const pulses = 0.27 + 0.57 * (0.5 + 0.5 * sin(p)) ** 4;
        const flex = tau * (87 * t - 10 * t ** 2) + 0.9 * sin(31 * t);
        const grain = sin(flex) + 0.46 * sin(1.47 * flex);
        return (
          pulses *
          (grain * 0.21 + 0.55 * noise + 0.95 * low) *
          Math.min(1, t * 2.8, 2.24 - t)
        );
      },
      false,
    ),
    impact: clip(
      2.6,
      560,
      (t, noise, low) => {
        const wave = sin(tau * (34 * t + 3.7 * (1 - exp(-13 * t))));
        const pressure = 0.38 * wave * exp(-4.2 * t);
        const surge = 0.88 * noise + 2.35 * low;
        return pressure + surge * Math.min(1, t * 18) * exp(-1.21 * t);
      },
      false,
    ),
  };
}

const gains = {
  leaves: 0.23,
  hollow: 0.26,
  sap: 0.45,
  falls: 0.43,
  bow: 0.52,
  impact: 0.54,
};

export function createVesperAudio(context, bus, { track } = {}) {
  const clips = voices(context);
  const active = new Map();
  let previous,
    disposed = false,
    lastCue = null,
    triggerCount = 0;

  function start(id, pan, loop = false, delay = 0) {
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = loop;
    level.gain.value = loop ? 0 : gains[id];
    stereo.pan.value = pan;
    source.connect(level).connect(stereo).connect(bus);
    source.onended = () => {
      source.onended = null;
      active.delete(id);
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    };
    active.set(id, { source, level: level.gain, pan: stereo.pan });
    source.start(context.currentTime + delay);
    triggerCount++;
    lastCue = id;
  }

  function follow(id, amount, pan) {
    const now = context.currentTime;
    let v = active.get(id);
    if (amount <= 0.001) {
      if (!v) return;
      if (v.release === undefined) {
        v.release = now + 0.21;
        smooth(v.level, 0, now, 0.034);
      } else if (now >= v.release) {
        v.source.stop();
        v.source.onended();
      }
      return;
    }
    if (!v) {
      start(id, pan, true);
      v = active.get(id);
    }
    v.release = undefined;
    smooth(v.level, amount * gains[id], now, id === 'sap' ? 0.02 : 0.065);
    smooth(v.pan, pan, now);
  }

  function stop() {
    for (const { source } of active.values()) {
      source.stop();
      source.onended();
    }
    previous = undefined;
    lastCue = null;
  }

  return {
    update({ mode, state, motion, camera, ship, reset }) {
      if (disposed || mode !== 'racing' || context.state !== 'running')
        return stop();
      if (reset) stop();
      const station = state.distance % track.length;
      const { x, y, z } = ship.group.position;
      const right = camera.matrixWorld.elements;
      function pan([px, py, pz]) {
        const dx = px - x,
          dy = py - y,
          dz = pz - z;
        return (
          (0.74 * (right[0] * dx + right[1] * dy + right[2] * dz)) /
          Math.max(1, Math.hypot(dx, dy, dz))
        );
      }
      const { front, flow } = spillPhase(station);
      const edge = spillPoint(front);
      const range = Math.hypot(edge[0] - x, edge[1] - y, edge[2] - z);
      const { entry, exit, center } = track.landmarks.hollow;
      const inside =
        smoothstep(station, entry - 110, entry + 150) *
        (1 - smoothstep(station, exit - 210, exit));
      const trees = 1 - smoothstep(y, 150, 455);
      follow('leaves', trees * (1 - inside), 0.3 * sin(station / 155));
      follow('hollow', inside, 0);
      follow('sap', motion.surface?.id === 'sap' ? 1 : 0, 0);
      follow(
        'falls',
        inside * 0.47 + flow * (1 - smoothstep(range, 155, 690)),
        inside ? pan([center[0], y, center[2]]) : pan(edge),
      );
      // Do not deliver a backlog after seeking, resetting or unmuting.
      for (const cue of ['bow', 'impact']) {
        if (
          previous < spill[cue] &&
          station >= spill[cue] &&
          station - previous < 105 &&
          !active.has(cue)
        )
          start(cue, pan(cue === 'bow' ? spill.source : spill.pool));
      }
      previous = station;
    },
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'sequence') {
        start('bow', -0.57);
        start('falls', -0.35, false, 0.87);
        start('impact', -0.18, false, 3.35);
      } else if (Object.hasOwn(clips, id)) start(id, 0);
      else return false;
      return true;
    },
    getPresentation: () => ({
      activeVoices: active.size,
      lastCue,
      triggerCount,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
