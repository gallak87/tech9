const { sin, exp, PI, min } = Math;
const tau = 2 * PI;
// A short pitch drop into a resonant body, with enough midrange to
// carry the attack on speakers that roll off the fundamental.
function impact(t, hz, decay) {
  if (t < 0) return 0;
  const phase = tau * (hz * t + 2.8 * (1 - exp(-35 * t)));
  return (
    min(1, t * 340) *
    exp(-decay * t) *
    (0.34 * sin(phase) +
      0.13 * sin(phase * 2.01) +
      0.08 * sin(phase * 3) +
      0.065 * exp(-14 * t) * sin(phase * 5.04))
  );
}

const chargeRate = (charge) => 0.95 + 0.65 * charge;

function voices(context) {
  const rate = min(context.sampleRate, 24000);
  function voice(seconds, signal, echo = 0.17) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const delay = Math.round(rate * echo);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      // The turbine uses whole cycles with no envelope at the loop point.
      if (!delay) {
        data[i] = signal(t);
        continue;
      }
      const reflected = i >= delay ? data[i - delay] * 0.17 : 0;
      data[i] = min(1, t * 550, (seconds - t) * 15) * (signal(t) + reflected);
    }
    return buffer;
  }
  // Keep the two locks in sync with the physical foil travel.
  function servo(stroke, frequency, sweep, latch) {
    return voice(
      stroke + 0.25,
      (t) => {
        const u = min(1, t / stroke);
        const phase = tau * t * (frequency + sweep * u * 0.5);
        return (
          0.6 * impact(t, frequency, 20) +
          sin(PI * u) * (0.17 * sin(phase) + 0.076 * sin(phase * 2.01)) +
          impact(t - stroke, latch, 13)
        );
      },
      0.059,
    );
  }
  return {
    deploy: servo(0.2, 65, 86, 81),
    tuck: servo(0.14, 143, -84, 63),
    ready: voice(
      0.67,
      (t) => 0.55 * (impact(t, 108, 12) + impact(t - 0.17, 81, 8)),
    ),
    charge: voice(
      1,
      (t) =>
        0.088 * sin(tau * 64 * t) +
        0.044 * sin(tau * 128 * t) +
        0.028 * sin(tau * 131 * t) +
        0.016 * sin(tau * 256 * t),
      0,
    ),
    // The rising double hit is the driver's release window, before the tuck.
    release: voice(
      0.54,
      (t) => impact(t, 88, 11) + impact(t - 0.105, 132, 7),
      0.14,
    ),
    landing: voice(1.18, (t) => {
      const thrust = tau * (76 * t + 55 * t * t);
      return (
        1.22 * impact(t, 56, 4.8) +
        0.63 * impact(t - 0.065, 85, 5) +
        min(1, t * 12) *
          exp(-2.7 * t) *
          (0.2 * sin(thrust) + 0.075 * sin(thrust * 2.02))
      );
    }),
    belfry: voice(
      3.45,
      (t) => {
        const w = tau * 196 * t;
        return (
          min(1, 88 * t) *
          ((0.073 * sin(w) + 0.05 * sin(w * 1.006)) * exp(-1.52 * t) +
            (0.057 * sin(w * 2.03) + 0.038 * sin(w * 2.42)) * exp(-2.42 * t) +
            (0.054 * sin(w * 3.14) + 0.018 * sin(w * 5.4)) * exp(-7 * t))
        );
      },
      0.31,
    ),
  };
}

export function createAlpineAudio(context, bus, { track } = {}) {
  const clips = voices(context);
  const active = new Map();
  let disposed = false,
    lastCue = null,
    previous,
    turbine;
  const stations = track
    ? [
        ...track.jumps.map((j) => ({ distance: j.approach, id: 'ready' })),
        { distance: track.churchStation - 210, id: 'belfry' },
      ]
    : [];
  function play(id, delay = 0, loop = false) {
    if (
      disposed ||
      context.state !== 'running' ||
      active.size >= 8 ||
      !Object.hasOwn(clips, id)
    )
      return false;
    const source = context.createBufferSource();
    const pan = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = id === 'charge';
    const start = context.currentTime + delay;
    const level = id === 'charge' ? context.createGain() : null;
    if (level) {
      source.connect(level).connect(pan);
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(1, start + 0.025);
      if (loop) turbine = { source, level };
      else {
        // Auditions compress the complete charge sweep into one second.
        source.playbackRate.setValueAtTime(chargeRate(0), start);
        source.playbackRate.linearRampToValueAtTime(chargeRate(1), start + 1);
        level.gain.setValueAtTime(1, start + 0.97);
        level.gain.linearRampToValueAtTime(0, start + 1);
      }
    } else source.connect(pan);
    pan.pan.value = id === 'belfry' ? 0.57 : 0;
    pan.connect(bus);
    function release() {
      if (turbine?.source === source) turbine = null;
      active.delete(source);
      source.onended = null;
      source.disconnect();
      level?.disconnect();
      pan.disconnect();
    }
    source.onended = release;
    active.set(source, release);
    source.start(start);
    if (level && !loop) source.stop(start + 1);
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
  return {
    trigger({ type, payload }) {
      if (!track?.jumps.some((j) => j.id === payload?.id)) return false;
      if (type === 'alpine-deploy') return play('deploy');
      if (type === 'alpine-tuck') return play('tuck');
      if (type === 'alpine-release') return play('release');
      if (type === 'alpine-supercharge') return play('landing');
      return false;
    },
    update({ mode, state, motion, reset }) {
      if (reset || mode !== 'racing' || context.state !== 'running')
        return stop();
      const glide = motion?.glide;
      if (glide?.open && !glide.ready) {
        if (!turbine) play('charge', 0, true);
        turbine?.source.playbackRate.setTargetAtTime(
          chargeRate(glide.charge),
          context.currentTime,
          0.05,
        );
      } else if (turbine) {
        const { source, level } = turbine;
        turbine = null;
        const now = context.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setValueAtTime(level.gain.value, now);
        level.gain.linearRampToValueAtTime(0, now + 0.025);
        source.stop(now + 0.025);
      }
      const { time, distance, speed } = state;
      const dt = time - previous?.time,
        ds = distance - previous?.distance;
      if (
        motion?.mode === 'magnetic' &&
        dt > 0 &&
        dt < 0.26 &&
        ds > 0 &&
        ds < speed * dt * 1.6 + 5
      )
        for (const s of stations)
          if (previous.distance < s.distance && distance >= s.distance)
            play(s.id);
      previous = { time, distance };
    },
    audition(id) {
      stop();
      if (id !== 'sequence') return play(id);
      play('ready');
      play('deploy', 1.25);
      play('charge', 1.32);
      play('release', 2.35);
      play('tuck', 2.73);
      return play('landing', 3.29);
    },
    getPresentation: () => ({ activeVoices: active.size, lastCue }),
    stop,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
