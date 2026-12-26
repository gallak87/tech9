import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { NACRE_ENCOUNTERS as sea } from './encounters.js';

export const nacreAudio = (getTrack) => ({
  environment(context, bus, { fetchAudio } = {}) {
    const track = getTrack();
    return createCircuitAudio(context, bus, {
      track,
      createWorld: createNacreAudio,
      fetchAudio,
      samples: {},
      flybys: track.jumps.map((jump) => jump.takeoff - 32),
    });
  },
});

const { exp, sin, PI } = Math;
const tau = 2 * PI;
const clamp = (x) => Math.max(-1, Math.min(1, x));

// Damped hull resonance underneath two bands of moving water. The broad
// spray has independent left and right turbulence, with a common impact.
function oceanClips(context) {
  const rate = Math.min(24000, context.sampleRate);
  let seed = 98271;
  function clip(seconds, channels, cutoff, sample) {
    const count = Math.round(rate * seconds);
    const buffer = context.createBuffer(channels, count, rate);
    const pole = 1 - exp((-tau * cutoff) / rate);
    for (let c = 0; c < channels; c++) {
      const data = buffer.getChannelData(c);
      let a = 0,
        wash = 0,
        deep = 0;
      for (let i = 0; i < count; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        a += pole * (seed / 2147483648 - 1 - a);
        wash += pole * (a - wash);
        deep += (540 / rate) * (wash - deep);
        const t = i / rate;
        const edge = Math.min(1, t * 130, (seconds - t) * 6);
        data[i] = edge * Math.tanh(sample(t, wash, deep));
      }
    }
    return buffer;
  }

  function thump(t) {
    if (t < 0) return 0;
    const phase = tau * (43 * t + 3.3 * (1 - exp(-14 * t)));
    return (
      (sin(phase) + 0.24 * sin(1.94 * phase)) *
      Math.min(1, 85 * t) *
      exp(-6 * t)
    );
  }
  return {
    pulse: clip(
      1.15,
      1,
      230,
      (t, wash) => (0.76 * thump(t) + thump(t - 0.34)) * (1 + wash),
    ),
    wall: clip(3.8, 2, 790, (t, wash, deep) => {
      const surge = Math.min(1, t * 18) * exp(-0.76 * t);
      const foam = 0.91 + 0.18 * sin(8 * t + 0.52 * sin(32 * t));
      const breakage = thump(t) + 0.46 * thump(t - 0.21);
      return 0.53 * breakage + surge * (1.25 * foam * wash + 3.9 * deep);
    }),
    plunge: clip(1.7, 2, 770, (t, wash, deep) => {
      const spray = 1.65 * wash * exp(-4.5 * t);
      const trough = 3.2 * deep * Math.min(1, t * 12) * exp(-1.7 * t);
      return spray + trough + 0.27 * thump(t);
    }),
    swim: clip(2.8, 1, 250, (t, wash, deep) => {
      const pass = sin((PI * t) / 2.8) ** 2;
      const fins = 1 + 0.25 * sin(14 * t + 0.8 * sin(t * 5));
      const body = sin(tau * (65 * t - 5.1 * t ** 2));
      return pass * (0.18 * body + fins * (wash + 2.8 * deep));
    }),
  };
}

const gains = { pulse: 0.48, wall: 0.43, plunge: 0.38, swim: 0.55 };

export function createNacreAudio(context, bus, { track } = {}) {
  const clips = oceanClips(context);
  const voices = new Map();
  let previous,
    disposed = false,
    lastCue = null,
    triggerCount = 0;

  function play(id, from = 0, { to, sweep, delay = 0, rate = 1 } = {}) {
    if (voices.size >= 4 || voices.has(id)) return false;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    const start = context.currentTime + delay;
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    level.gain.value = gains[id];
    stereo.pan.setValueAtTime(from, start);
    if (sweep) stereo.pan.linearRampToValueAtTime(to, start + sweep);
    source.connect(level).connect(stereo).connect(bus);
    const release = () => {
      source.onended = null;
      voices.delete(id);
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    };
    source.onended = release;
    voices.set(id, { source, release, pan: stereo.pan });
    source.start(start);
    triggerCount++;
    lastCue = id;
    return true;
  }
  function stop() {
    for (const { source, release } of voices.values()) {
      source.stop();
      release();
    }
    previous = undefined;
    lastCue = null;
  }

  return {
    update({ state, mode, ship, reset }) {
      if (disposed || mode !== 'racing' || context.state !== 'running')
        return stop();
      if (reset) stop();
      const { distance, speed, time } = state;
      const station = distance % track.length;
      const height = ship.group.position.y - track.waterY;
      const last = previous;
      previous = { distance, time, speed, height };
      if (!last || time === last.time) return;
      const dt = time - last.time;
      const delta = distance - last.distance;
      // Crossing a gate by recovery, seeking or unmuting creates no backlog.
      if (
        dt < 0 ||
        dt > 0.25 ||
        delta > 2 + 2.2 * dt * Math.max(speed, last.speed)
      )
        return stop();
      if (delta <= 0) return;
      const crossed = (s) => station - delta < s && station >= s;
      if (crossed(sea.bulge)) play('pulse', 0.27);
      if (crossed(sea.head)) play('wall', 0.54);
      if (crossed(sea.return - 300)) play('pulse', -0.48);
      if (crossed(sea.return - 210))
        play('swim', -0.67, {
          rate: Math.max(0.78, Math.min(1.35, speed / 164)),
        });

      // Pan by progress across the animal, even on an accelerating approach.
      const wall = voices.get('wall');
      if (wall && station < track.jumps[0].takeoff)
        smooth(
          wall.pan,
          0.54 * clamp((sea.breach - station) / (sea.breach - sea.head)),
          context.currentTime,
        );
      const swim = voices.get('swim');
      if (swim)
        smooth(
          swim.pan,
          0.67 * clamp((station - sea.return) / 210),
          context.currentTime,
        );

      // The inner lane enters first on the bank. Use actual hull height for
      // the transient. The shared immersion mix separately follows the ear.
      const [entry, exit] = track.surfaceCrossings;
      if (Math.abs(station - entry) < 300 && last.height > 0 && height <= 0)
        play('plunge', 0.56, { to: -0.56, sweep: 0.72 });
      if (Math.abs(station - exit) < 350) {
        if (last.height < -48 && height >= -48) play('pulse');
        if (last.height < 0 && height >= 0)
          play('wall', 0.36, { to: -0.36, sweep: 0.8 });
      }
    },
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'breach') {
        play('pulse', 0.27);
        return play('wall', 0.54, {
          to: -0.54,
          sweep: 3.7,
          delay: (sea.head - sea.bulge) / 175,
        });
      }
      if (id === 'return') {
        play('pulse', -0.48);
        return play('swim', -0.67, { to: 0.67, sweep: 2.55, delay: 0.52 });
      }
      if (id === 'ascent') {
        play('pulse');
        return play('wall', 0.36, { to: -0.36, sweep: 0.8, delay: 0.87 });
      }
      if (id === 'plunge') return play(id, 0.56, { to: -0.56, sweep: 0.72 });
      return Object.hasOwn(clips, id) && play(id);
    },
    getPresentation: () => ({
      activeVoices: voices.size,
      triggerCount,
      lastCue,
    }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
