import { createCircuitAudio } from '../../audio/circuit.js';
import { GEAR_ENGAGE, processStation } from './environment/works-cycle.js';
import {
  EJECTOR_RULES,
  PRESS_RULES,
  sampleEjector,
  samplePress,
} from './mechanics.js';
import { rockfallCue } from './rockfall.js';

export function createColossusAudio(context, bus, { track }) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: createWorksAudio,
    samples: {},
    flybys: [],
  });
}

const { sin, PI, exp } = Math;
const tau = 2 * PI;
const levels = { valve: 0.31, gear: 0.46, rockfall: 0.38 };

// Three short mono buffers built once at unlock. The race bus already owns
// engine, flight, magnetic catch and actual hull strikes.
function worksClips(context) {
  const rate = Math.min(22050, context.sampleRate);
  let seed = 3592;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function render(seconds, write) {
    const buffer = context.createBuffer(1, Math.round(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    // Accumulate overlapping strikes in the buffer, using one voice per cue.
    write((at, duration, sample) => {
      const start = Math.floor(at * rate);
      const end = Math.min(data.length, start + Math.round(duration * rate));
      for (let i = start; i < end; i++) data[i] += sample((i - start) / rate);
    });
    for (let i = 0; i < data.length; i++)
      data[i] =
        Math.tanh(data[i]) * Math.min(1, i / 24, (data.length - 1 - i) / 220);
    return buffer;
  }

  // Two short gulps of air as the pressure valve narrows and snaps shut.
  const valve = render(0.73, (add) => {
    let low = 0,
      band = 0;
    add(0, 0.73, (t) => {
      const pole = 2 * sin((PI * (320 + 1950 * t * t)) / rate);
      low += pole * band;
      band += pole * (2 * random() - 1 - low - 0.33 * band);
      const opening =
        t < 0.19 ? 0.64 * sin((PI * t) / 0.19) : sin((PI * (t - 0.19)) / 0.54);
      return band * opening * 1.4;
    });
  });

  // A broad iron pinion hits its seat, takes up the slack and loads one
  // tooth after another. The housing rings between the shortening beats.
  const gear = render(1.72, (add) => {
    for (const [i, at] of [
      0, 0.084, 0.47, 0.76, 0.99, 1.18, 1.34, 1.48,
    ].entries()) {
      const load = i === 0 ? 1.45 : 0.71 - 0.058 * i;
      add(
        at,
        0.65,
        (t) =>
          load *
          (0.62 * sin(tau * 67 * t) * exp(-7 * t) +
            0.55 * sin(tau * 173 * t) * exp(-10 * t) +
            0.34 * sin(tau * 461 * t) * exp(-19 * t) +
            (random() - 0.5) * exp(-86 * t)),
      );
    }
  });

  // A few chips precede the larger stones. Each gets its own size and a
  // quieter second bounce, with no regular pulse underneath the cascade.
  const rockfall = render(1.04, (add) => {
    for (let i = 0; i < 67; i++) {
      const at = 0.81 * (1 - Math.sqrt(random()));
      const size = 0.1 + random() ** 2 * (0.5 + at);
      const pitch = (tau * (190 + random() * 350)) / size;
      const chip = (t) =>
        size *
        (0.51 * sin(pitch * t) + 1.8 * (random() - 0.5)) *
        exp((-72 * t) / size);
      add(at, 0.09, chip);
      add(at + 0.04 + 0.14 * random(), 0.07, (t) => chip(t) * 0.46);
    }
  });
  return { valve, gear, rockfall };
}

export function createWorksAudio(context, bus, { track } = {}) {
  const clips = worksClips(context);
  const voices = new Set();
  let previous,
    disposed = false,
    engaged = false,
    lastCue = null;

  function play(id, pan = 0, rate = 1, volume = 1) {
    if (disposed || context.state !== 'running' || voices.size >= 3)
      return false;
    const source = context.createBufferSource();
    const amp = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    amp.gain.value = levels[id] * volume;
    stereo.pan.value = pan;
    source.connect(amp).connect(stereo).connect(bus);
    voices.add(source);
    source.onended = () => {
      source.onended = null;
      voices.delete(source);
      source.disconnect();
      amp.disconnect();
      stereo.disconnect();
    };
    source.start(context.currentTime);
    lastCue = id;
    return true;
  }

  function stop() {
    for (const source of voices) {
      source.stop();
      source.onended();
    }
    previous = undefined;
    engaged = false;
    lastCue = null;
  }

  return {
    update(frame) {
      const { state, motion, cockpit, mode, reset } = frame;
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      const { time, speed } = state;
      // A long boosted flight can cross the gravel warning before touchdown.
      const distance = processStation(track, frame);
      const dt = time - previous?.time;
      const fall = rockfallCue(track, time, distance);
      const prior = previous;
      const airborne = motion.mode === 'flight';
      previous = { time, distance, fall: fall?.id, airborne };
      if (
        !prior ||
        dt <= 0 ||
        dt > 0.25 ||
        (!airborne && motion.mode !== 'magnetic')
      )
        return;
      const volume = cockpit ? 0.8 : 1;
      const travel = distance - prior.distance;
      if (travel < 0 || (!prior.airborne && travel > speed * dt * 2 + 5))
        return;
      if (fall && fall.id !== prior.fall) {
        const rate =
          fall.id === 'gravel' ? 1.15 : fall.id === 'breaker' ? 0.82 : 1;
        play('rockfall', -0.55 * fall.side, rate, volume);
      }
      if (!engaged && prior.distance < GEAR_ENGAGE && distance >= GEAR_ENGAGE)
        engaged = play('gear', 0, 1, volume);
      if (airborne) return;

      // Follow the amber lamps at the actual machine phase. Only alert on
      // approach, never on every tick of a warning or after passing the die.
      const station = distance % track.length;
      function warning(machine, pose, lead) {
        const arrival = (machine.distance - station) / Math.max(40, speed);
        if (arrival < lead - 0.3 || arrival > lead + 1.05) return false;
        return pose(time, machine).phase < pose(prior.time, machine).phase;
      }
      for (const press of track.presses)
        if (warning(press, samplePress, PRESS_RULES.warning))
          play('valve', -0.48 * Math.sign(press.lateral), 1, volume);
      for (const ram of track.ejectors)
        if (warning(ram, sampleEjector, EJECTOR_RULES.warning))
          play('valve', 0.62 * ram.side, 1.36, volume);
    },
    trigger: () => false,
    audition(id) {
      stop();
      return Object.hasOwn(clips, id) && play(id);
    },
    getPresentation: () => ({ activeVoices: voices.size, lastCue }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
