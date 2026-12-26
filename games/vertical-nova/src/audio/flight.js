import { SPEED_CUE_MAX_KMH, speedCue } from '../presentation/speed.js';
import { feedbackOutput } from './environment-mix.js';
import { smooth } from './propulsion.js';

const unit = (x) => Math.max(0, Math.min(x, 1));

// Calibrated against absolute ship speed, independently of a circuit's
// cruise/boost multipliers. Leave the existing drive's upper hiss alone.
function airMix(speed, airborne, cockpit) {
  const pace = speedCue(speed, 240 / 3.6);
  const sink = airborne ? unit(Math.abs(airborne.velocity[1]) / 65) : 0;
  const lift = airborne ? unit(airborne.elapsed / 0.48) : 0;
  const air = lift * (0.25 + 0.36 * pace + 0.39 * sink);
  // Pressure and turbulence overlap on long descents. Ease both back by
  // 6 dB as the second band opens, leaving the grounded mix untouched.
  const windGain = 1 - 0.5 * lift;
  return {
    pressure: pace * (cockpit ? 0.14 : 0.22) * windGain,
    bodyHz: (110 + pace * 190) * (cockpit ? 0.72 : 1),
    turbulence: air * (cockpit ? 0.1 : 0.155) * windGain,
    flutterHz: (290 + 540 * pace + 940 * sink) * (cockpit ? 0.49 : 1),
  };
}

export function createFlightAudio(context, bus, { track, flybys }) {
  const rate = context.sampleRate;
  const shots = new Map();
  let seed = 32897;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  // One stereo noise source, sampled at independent offsets through two
  // bandpass filters. The second band opens as the ship leaves the road.
  const wind = context.createBuffer(2, Math.round(rate * 2.3), rate);
  for (const channel of [0, 1]) {
    const data = wind.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = random();
  }

  function band(offset) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = wind;
    source.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = 0.74;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(bus);
    source.start(context.currentTime, offset);
    return {
      gain: gain.gain,
      hz: filter.frequency,
      dispose() {
        source.stop();
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      },
    };
  }

  // Precompute the very short pitch sweeps. The release peels up from the
  // motor, while the touchdown drops quickly into the sub register.
  function sweep(seconds, start, end, level, attack, decay, hiss) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    let phase = 0,
      low = 0,
      high = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const relax = Math.exp((-2.6 * t) / decay);
      const hz = end + (start - end) * relax;
      phase += (2 * Math.PI * hz) / rate;
      const air = random();
      high += (air - high) * Math.min(1, (2500 + 9100 * relax) / rate);
      low += (air - low) * (560 / rate);
      const envelope =
        Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / decay);
      data[i] =
        envelope *
        (level * (Math.sin(phase) + 0.22 * Math.sin(phase * 2.01)) +
          hiss * (high - low));
    }
    return buffer;
  }
  const clips = {
    release: sweep(0.48, 92, 397, 0.063, 0.015, 0.076, 0.26),
    compression: sweep(0.42, 147, 45, 0.183, 0.005, 0.067, 0.095),
    pass: sweep(0.33, 182, 72, 0.023, 0.052, 0.052, 0.29),
  };
  let body,
    flutter,
    lastDistance,
    lastTime,
    disposed = false;
  let pressure = 0,
    turbulence = 0,
    lastCue = null,
    passes = 0;
  function play(id, at, level = 1, pan = 0, pitch = 1) {
    if (shots.size >= 6) return false;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.playbackRate.value = pitch;
    gain.gain.value = level;
    stereo.pan.value = pan;
    source.connect(gain).connect(stereo);
    stereo.connect(id === 'pass' ? bus : feedbackOutput(bus));
    function disconnect() {
      source.onended = null;
      shots.delete(source);
      source.disconnect();
      gain.disconnect();
      stereo.disconnect();
    }
    shots.set(source, disconnect);
    source.onended = disconnect;
    source.start(at);
    lastCue = id;
    return true;
  }

  function stop() {
    for (const [shot, disconnect] of shots) {
      shot.stop();
      disconnect();
    }
    body?.dispose();
    flutter?.dispose();
    body = flutter = lastDistance = lastTime = undefined;
    pressure = turbulence = passes = 0;
    lastCue = null;
  }

  return {
    update({ state, motion, mode, cockpit }) {
      if (disposed || context.state !== 'running' || mode !== 'racing')
        return stop();
      const { distance, speed, lateral, time } = state;
      const airborne = motion.mode === 'flight' ? motion.flight : null;
      const mix = airMix(speed, airborne, cockpit);
      const now = context.currentTime;
      pressure = mix.pressure;
      turbulence = mix.turbulence;
      if (pressure || body) {
        body ??= band(0);
        smooth(body.gain, pressure, now, 0.11);
        smooth(body.hz, mix.bodyHz, now, 0.1);
      }
      if (turbulence || flutter) {
        flutter ??= band(0.93);
        smooth(flutter.gain, turbulence, now, 0.052);
        smooth(flutter.hz, mix.flutterHz, now, 0.07);
      }

      // Cross the leading edge only once. Skip jumps, seeks and resets.
      const dt = time - lastTime;
      const delta = distance - lastDistance;
      if (
        motion.mode === 'magnetic' &&
        speed > 85 &&
        dt > 0 &&
        dt < 0.26 &&
        delta > 0 &&
        delta < 1.6 * speed * dt + 5
      ) {
        const here = distance % track.length;
        if (
          flybys.some(
            (station) => here >= station - 9 && here - delta < station - 9,
          )
        ) {
          const pan = Math.max(-0.7, Math.min(0.7, -lateral / 18));
          play(
            'pass',
            now,
            unit((speed - 85) / 94) * (cockpit ? 0.5 : 1),
            pan,
            0.77 + speed * 0.0015,
          );
          passes++;
        }
      }
      lastTime = time;
      lastDistance = distance;
    },
    trigger({ type, payload }) {
      if (
        disposed ||
        context.state !== 'running' ||
        payload?.id === 'equipment-jump'
      )
        return false;
      if (type === 'jump-launch' && Number.isFinite(payload?.speed))
        return play(
          'release',
          context.currentTime,
          0.64 + 0.36 * unit(payload.speed / 190),
        );
      if (type === 'landing-catch' && payload?.strength > 0.8)
        return play(
          'compression',
          context.currentTime,
          unit((payload.strength - 0.8) * 5),
        );
      return false;
    },
    audition(id) {
      if (disposed) return false;
      stop();
      const now = context.currentTime;
      if (id === 'pass') {
        for (let i = 0; i < 3; i++)
          play(id, now + i * 0.35, 1, 0.56 - i * 0.56, 0.92 + i * 0.08);
        return true;
      }
      if (Object.hasOwn(clips, id)) return play(id, now);
      if (!['speed', 'cockpit', 'turbulence'].includes(id)) return false;
      const air = id === 'turbulence';
      const voice = air ? (flutter = band(0.93)) : (body = band(0));
      voice.gain.setValueAtTime(0, now);
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const at = now + 0.08 + t * 2.66;
        const mix = airMix(
          (400 + (SPEED_CUE_MAX_KMH - 400) * t) / 3.6,
          {
            elapsed: t * 3,
            velocity: [0, 32 - 103 * t, 0],
          },
          id === 'cockpit',
        );
        voice.hz.linearRampToValueAtTime(air ? mix.flutterHz : mix.bodyHz, at);
        voice.gain.linearRampToValueAtTime(
          air ? mix.turbulence : mix.pressure,
          at,
        );
      }
      voice.gain.linearRampToValueAtTime(0, now + 2.94);
      return true;
    },
    getPresentation: () => ({ pressure, turbulence, lastCue, passes }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
