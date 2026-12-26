import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { collectorPass, collectorPhase } from './collector.js';
import { orielIslandEdge, orielIslandWeight } from './hazards.js';

export function createOrielAudio(context, bus, { track }) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: createHabitatAudio,
    samples: {},
    flybys: [],
  });
}

const { exp, sin, tanh, PI } = Math;
const turn = 2 * PI;
const unit = (x) => Math.min(1, Math.max(0, x));

function habitatBuffers(context) {
  const rate = Math.min(context.sampleRate, 22050);
  let seed = 17197;
  function render(seconds, cutoff, synth) {
    const n = Math.round(rate * seconds);
    const buffer = context.createBuffer(1, n, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    // Warm the filters on the tail of this same noise, so the two sustained
    // voices loop continuously even when a pilot lingers beneath a gallery.
    const k = 1 - exp((-turn * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = -Math.round(0.1 * rate); i < n; i++) {
      a += k * (data[i < 0 ? n + i : i] - a);
      b += k * (a - b);
      low += (670 / rate) * (b - low);
      if (i >= 0) data[i] = tanh(synth(i / rate, b, low));
    }
    return buffer;
  }
  return {
    collector: render(
      2,
      330,
      (t, air, low) => 3.6 * low + (1.1 + 0.42 * sin(turn * 2.5 * t)) * air,
    ),
    garden: render(2, 650, (t, leaves, water) => {
      const swell = sin(turn * 1.5 * t);
      const flutter = 0.5 + 0.5 * sin(turn * 9 * t + 2.6 * swell);
      const stream = sin(turn * 132 * t + 2.4 * sin(turn * 17 * t));
      return (
        (3.4 + swell) * water +
        (0.6 + flutter) * leaves +
        0.16 * flutter ** 3 * stream
      );
    }),
    return: render(0.9, 360, (t, air, low) => {
      // A broad reflection from the limestone, just behind the catch.
      const echo = sin(turn * (68 * t + 1.1 * (1 - exp(-19 * t))));
      return (
        Math.min(1, 14 * t, (0.9 - t) * 16) *
        exp(-3.8 * t) *
        (4 * low + 2.3 * air + 0.36 * echo)
      );
    }),
  };
}

// In the +Z-forward frame a positive road offset is on the pilot's left,
// including when the pilot is on the opposite wall of the cylinder.
function galleryMix({ distance, sweep, phase }, lateral) {
  const offset = lateral - sweep;
  const pressure = unit(1 - (distance / 184) ** 2) ** 2;
  const slats = 0.76 + 0.24 * Math.cos((turn * distance) / 36 + phase);
  return {
    level: (0.38 * slats * pressure) / (1 + (offset / 23) ** 2),
    pan: 0.65 * tanh(offset / 18),
  };
}

export function createHabitatAudio(context, bus, { track } = {}) {
  const clips = habitatBuffers(context);
  const voices = new Map();
  let disposed = false,
    volume = 1;

  function play(id, delay = 0) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = id !== 'return';
    gain.gain.value = source.loop ? 0 : 0.32 * volume;
    source.connect(gain).connect(stereo).connect(bus);
    const voice = { source, gain: gain.gain, pan: stereo.pan };
    source.onended = () => {
      source.onended = null;
      voices.delete(id);
      source.disconnect();
      stereo.disconnect();
      gain.disconnect();
    };
    voices.set(id, voice);
    source.start(context.currentTime + delay);
    return voice;
  }

  function silence(voice) {
    voice.source.stop();
    voice.source.onended();
  }

  function stop() {
    for (const voice of voices.values()) silence(voice);
    volume = 1;
  }

  function follow(id, level, pan) {
    const now = context.currentTime;
    const active = voices.get(id);
    if (level < 0.001) {
      if (active && active.fade === undefined) {
        smooth(active.gain, 0, now, 0.025);
        active.fade = now;
      } else if (active && now - active.fade > 0.16) silence(active);
      return;
    }
    const voice = active ?? play(id);
    voice.fade = undefined;
    smooth(voice.gain, volume * level, now, 0.024);
    smooth(voice.pan, pan, now, 0.05);
  }

  return {
    update({ state, mode, motion, cockpit, reset }) {
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      volume = cockpit ? 0.74 : 1;
      const { distance, speed, lateral, time } = state;
      // Flight holds the last supported station. Never replay its local
      // acoustic field while the ship is out over the cylinder.
      const pace = motion.mode === 'magnetic' ? unit(speed / 210) : 0;
      const pass = collectorPass(track, distance, time);
      const gallery = galleryMix(pass, lateral);
      follow('collector', pace * gallery.level, gallery.pan);
      const s = distance % track.length;
      const island = track.challenges.find(
        (c) => c.kind === 'garden' && s >= c.start && s <= c.end,
      );
      const range = island ? lateral - orielIslandEdge(island, s) : 0;
      const bed = island ? orielIslandWeight(island, s) : 0;
      follow(
        'garden',
        (0.29 * pace * bed) / (1 + (range / 13) ** 2),
        -0.62 * (island?.side ?? 0),
      );
    },
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        type !== 'jump-transfer' ||
        payload?.outcome !== 'landed' ||
        voices.has('return')
      )
        return false;
      const jump = track.jumps.find((entry) => entry.id === payload.id);
      const s = payload.to % track.length;
      if (!jump || !(s >= jump.landingStart && s <= jump.landingEnd))
        return false;
      play('return');
      return true;
    },
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      const all = id === 'sequence';
      if (all || id === 'collector') {
        const voice = play('collector');
        for (let i = 0; i <= 80; i++) {
          const t = i / 80;
          const phase = PI + collectorPhase(0, 1.9 * (t - 0.5));
          const { level, pan } = galleryMix(
            { distance: 380 * (t - 0.5), sweep: 15 * sin(phase), phase },
            0,
          );
          const at = context.currentTime + 1.9 * t;
          voice.gain.linearRampToValueAtTime(level, at);
          voice.pan.linearRampToValueAtTime(pan, at);
        }
      }
      if (all || id === 'garden') {
        const offset = all ? 1.54 : 0;
        const voice = play('garden', offset);
        const start = context.currentTime + offset;
        voice.pan.value = -0.62;
        voice.gain.setValueAtTime(0, start);
        voice.gain.linearRampToValueAtTime(0.23, start + 0.58);
        voice.gain.linearRampToValueAtTime(0.18, start + 0.82);
        voice.gain.linearRampToValueAtTime(0, start + 1.4);
      }
      if (all || id === 'return') play('return', all ? 2.96 : 0);
      return voices.size > 0;
    },
    getPresentation: () => ({
      activeVoices: voices.size,
      collector: voices.get('collector')?.gain.value ?? 0,
      garden: voices.get('garden')?.gain.value ?? 0,
      returning: voices.has('return'),
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
