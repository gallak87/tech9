import { createCircuitAudio } from '../../audio/circuit.js';
import { createHazardContactAudio } from '../../audio/hazard-contact.js';
import { readCindercoilHeatFeedback } from './ship-heat.js';
import {
  CINDERCOIL_RULES as rules,
  breathInterval,
  sampleCindercoilEvent,
  sampleSurge,
  warningStation,
} from './mechanics.js';

// Only the live level owns the bonfire loop. Its gain follows the same solved
// contact and five-second cooling envelope as the hull in both camera modes.
export const cindercoilAudio = (getTrack) => ({
  environment(context, bus, { fetchAudio } = {}) {
    const track = getTrack();
    const contact = createHazardContactAudio(context, bus, {
      readFeedback: readCindercoilHeatFeedback,
      fetchAudio,
    });
    const circuit = createCircuitAudio(context, bus, {
      track,
      createWorld: createCindercoilAudio,
      fetchAudio,
      samples: {},
      flybys: track.surgeZones
        .filter((zone) => zone.kind !== 'spill')
        .map(warningStation),
    });
    return {
      ...circuit,
      prepare: () => Promise.all([circuit.prepare(), contact.prepare()]),
      update(frame) {
        contact.update(frame);
        // The lava adapter nests the shared flight snapshot under flight.
        circuit.update({
          ...frame,
          motion: frame.motion.flight ?? frame.motion,
        });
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
  },
});

// Model the hollow rush of gas with two low-pass poles and a low resonant
// body. A short series of reflected shocks gives the vent a rolling tail.
function pressureClips(context) {
  const rate = context.sampleRate;
  const tau = 2 * Math.PI;
  let seed = 392043;
  function clip(seconds, cutoff, sample) {
    const buffer = context.createBuffer(1, Math.ceil(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    const pole = 1 - Math.exp((-tau * cutoff) / rate);
    let a = 0,
      b = 0,
      body = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const t = i / rate;
      a += pole * (seed / 2147483648 - 1 - a);
      b += pole * (a - b);
      body += (620 / rate) * (b - body);
      const edge = Math.min(1, t * 240, (seconds - t) * 16);
      data[i] = edge * Math.tanh(sample(t, b, body));
    }
    return buffer;
  }
  const { sin, exp } = Math;
  return {
    breath: clip(0.85, 490, (t, gas, body) => {
      const impact = sin(tau * (48 * t + 1.9 * (1 - exp(-25 * t))));
      const puff = Math.min(1, t * 19) * exp(-4 * t);
      return impact * 0.48 * exp(-12 * t) + puff * (2.5 * gas + 3 * body);
    }),
    spill: clip(
      1.6,
      350,
      (t, gas, body) =>
        (gas * 1.4 + body * 4.2) * Math.min(1, t * 8) * exp(-1.6 * t),
    ),
    intake: clip(rules.ventWarning, 310, (t, gas, body) => {
      const pull = (t / rules.ventWarning) ** 1.35;
      return pull * (1 + 0.17 * sin(13 * t)) * (gas * 2.2 + body * 3.4);
    }),
    crack: clip(2.5, 670, (t, gas, body) => {
      let roll = 0;
      for (const dt of [t, t - 0.13, t - 0.36, t - 0.62]) {
        if (dt >= 0) roll += exp(-7 * dt) * Math.min(1, 200 * dt);
      }
      const blast = sin(tau * (36 * t + 1.55 * (1 - exp(-42 * t))));
      return (
        0.68 * blast * exp(-6 * t) +
        (roll * gas * 1.9 + body * 5.2) * exp(-1.16 * t)
      );
    }),
  };
}

export function createCindercoilAudio(context, bus, { track } = {}) {
  const clips = pressureClips(context);
  const active = new Map();
  const banks = track?.surgeZones.filter((zone) => zone.kind !== 'spill');
  let disposed = false,
    previous,
    lastCue = null,
    triggerCount = 0;

  function play(id, side = 0, delay = 0, level = 0.54) {
    if (disposed || context.state !== 'running' || active.size >= 4)
      return false;
    const source = context.createBufferSource();
    const stereo = context.createStereoPanner();
    const gain = context.createGain();
    source.buffer = clips[id];
    gain.gain.value = level;
    stereo.pan.value = -side * 0.5;
    source.connect(gain).connect(stereo).connect(bus);
    const release = () => {
      active.delete(source);
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      stereo.disconnect();
    };
    active.set(source, release);
    source.onended = release;
    source.start(context.currentTime + delay);
    triggerCount++;
    lastCue = id;
    return true;
  }
  function stop() {
    for (const [source, release] of active) {
      source.stop();
      release();
    }
    previous = undefined;
    lastCue = null;
  }
  function breath(side, i, delay = 0) {
    return play('breath', side, delay, 0.42 + 0.08 * i);
  }
  return {
    update({ state, mode, reset, motion }) {
      if (
        disposed ||
        !state ||
        mode !== 'racing' ||
        context.state !== 'running'
      )
        return stop();
      if (reset) stop();
      const last = previous;
      const delta = state.time - last;
      previous = state.time;
      // No delayed warning bursts after a seek, restore or mute. Each sound
      // fires only on crossing the corresponding shared simulation phase.
      if (!(delta > 0 && delta < 0.26)) return;
      const here = state.distance % track.length;
      for (const zone of banks) {
        if (here < warningStation(zone) - 475 || here > zone.end) continue;
        const before = sampleSurge(last, zone);
        const cue = sampleSurge(state.time, zone);
        if (cue.breaths > before.breaths) breath(zone.side, cue.breaths - 1);
        if (cue.active && !before.active) play('spill', zone.side);
      }
      const remaining = track.jumps[0].takeoff - here;
      // Station holds at the lip in flight. Do not start a second warning
      // while flying away from the vent or during off-road recovery.
      if (
        remaining < 0 ||
        remaining > 780 ||
        (motion?.mode && motion.mode !== 'magnetic')
      )
        return;
      const before = sampleCindercoilEvent(last).ventWarning;
      const warning = sampleCindercoilEvent(state.time).ventWarning;
      if (!before && warning) play('intake');
      if (before && !warning) play('crack');
    },
    trigger: () => false,
    audition(id) {
      stop();
      if (id === 'bank') {
        for (let i = 0; i < rules.breaths; i++)
          breath(-1, i, i * breathInterval);
        return play('spill', -1, rules.warningDuration);
      }
      if (id === 'vent') {
        play('intake');
        return play('crack', 0, rules.ventWarning);
      }
      return Object.hasOwn(clips, id) && play(id);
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
