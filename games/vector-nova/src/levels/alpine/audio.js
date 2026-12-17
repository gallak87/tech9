const { sin, exp, PI, min } = Math;
const tau = 2 * PI;
const chime = (t, hz) =>
  t < 0
    ? 0
    : min(1, 100 * t) *
      exp(-6 * t) *
      (0.09 * sin(tau * hz * t) + 0.028 * sin(tau * hz * 2.02 * t));

function voices(context) {
  const rate = min(context.sampleRate, 24000);
  function voice(seconds, signal, echo = 0.17) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const delay = Math.round(rate * echo);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const reflected = i >= delay ? data[i - delay] * 0.17 : 0;
      data[i] = min(1, t * 550, (seconds - t) * 15) * (signal(t) + reflected);
    }
    return buffer;
  }
  // A sliding actuator and a short ratchet at the end of its stroke.
  function servo(stroke, frequency, sweep) {
    return voice(
      stroke + 0.23,
      (t) => {
        const u = min(1, t / stroke);
        const phase = tau * t * (frequency + sweep * u * 0.5);
        const glide =
          sin(PI * u) * (0.075 * sin(phase) + 0.026 * sin(phase * 2.01));
        const hit = Math.max(0, t - stroke);
        return (
          glide +
          exp(-43 * hit) *
            (0.127 * sin(tau * 147 * hit) +
              0.082 * sin(tau * 1317 * hit) +
              0.047 * sin(tau * 2081 * hit))
        );
      },
      0.059,
    );
  }
  return {
    deploy: servo(0.2, 265, 485),
    tuck: servo(0.14, 655, -470),
    ready: voice(0.67, (t) => chime(t, 880) + chime(t - 0.142, 880)),
    landing: voice(
      1.18,
      (t) => chime(t, 660) + chime(t - 0.096, 880) + chime(t - 0.19, 1320),
    ),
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
    previous;
  const stations = track
    ? [
        ...track.jumps.map((j) => ({ distance: j.approach, id: 'ready' })),
        { distance: track.churchStation - 210, id: 'belfry' },
      ]
    : [];
  function play(id, delay = 0) {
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
    pan.pan.value = id === 'belfry' ? 0.57 : 0;
    source.connect(pan).connect(bus);
    function release() {
      active.delete(source);
      source.onended = null;
      source.disconnect();
      pan.disconnect();
    }
    source.onended = release;
    active.set(source, release);
    source.start(context.currentTime + delay);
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
      if (type === 'alpine-landing') return play('landing');
      return false;
    },
    update({ mode, state, motion, reset }) {
      if (reset || mode !== 'racing' || context.state !== 'running')
        return stop();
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
