import { createCircuitAudio } from '../../audio/circuit.js';
import { smooth } from '../../audio/propulsion.js';
import { chamberClips } from './sound-bank.js';
import { physicalDistance } from './stations.js';

export const worldspireAudio = (getTrack, mineralLayout) => ({
  environment(context, bus, { fetchAudio } = {}) {
    const track = getTrack();
    const layout = mineralLayout(track);
    return createCircuitAudio(context, bus, {
      track,
      createWorld: (ctx, out) =>
        createWorldspireAudio(ctx, out, { track, layout }),
      flybys: track.jumps.map((jump) => jump.takeoff - 24),
      fetchAudio,
      samples: {},
    });
  },
});

const unit = (v) => Math.max(0, Math.min(1, v));
const gains = { split: 0.45, pressure: 0.35, throat: 0.36 };

export function createWorldspireAudio(context, bus, { track, layout } = {}) {
  const clips = chamberClips(context);
  const voices = new Set();
  let previous,
    throat,
    disposed = false,
    triggerCount = 0,
    lastCue = null;

  function play(id, scale, { delay = 0, rate = 1, loop = false, center } = {}) {
    if (voices.size >= 8) return null;
    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.loop = loop;
    source.playbackRate.value = rate;
    level.gain.value = scale * gains[id];
    source.connect(level).connect(stereo).connect(bus);
    const voice = {
      gain: level.gain,
      pan: stereo.pan,
      center,
      release,
      source,
    };
    function release() {
      voices.delete(voice);
      source.onended = null;
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    }
    voices.add(voice);
    source.onended = release;
    source.start(context.currentTime + delay);
    lastCue = id;
    triggerCount++;
    return voice;
  }

  function stop() {
    for (const voice of voices) {
      voice.source.stop();
      voice.release();
    }
    previous = throat = undefined;
    lastCue = null;
  }

  function open(amp, center, rate = 1) {
    play('split', amp, { center, rate });
    return play('pressure', amp, { delay: 0.38, center, rate });
  }

  function update({ state, mode, ship, camera, cockpit, reset }) {
    if (disposed || context.state !== 'running' || mode !== 'racing')
      return stop();
    if (reset) stop();
    const { position } = ship.group;
    const { speed, time } = state;
    const here = physicalDistance(track, state.distance, position);
    const level = cockpit ? 0.72 : 1;
    if (previous) {
      const dt = time - previous.time;
      const ds = here - previous.here;
      if (dt === 0 && ds === 0) return;
      if (
        dt <= 0 ||
        dt > 0.25 ||
        Math.abs(ds) > 6 + 2.1 * dt * Math.max(previous.speed, speed)
      )
        stop();
    }
    // A small correction at first contact must not re-open a pair of leaves.
    const from = previous?.furthest ?? here;
    previous = { here, time, speed, furthest: Math.max(from, here) };
    for (const anchor of layout.anchors) {
      if (from >= anchor.opening || here < anchor.opening) continue;
      if (anchor.hero) open(level, anchor.center, 0.9);
      else
        play('split', level * 0.57, {
          center: anchor.center,
          rate: 1 + 0.11 * Math.sin(anchor.distance),
        });
    }
    // The mineral faces pass the listener during the decay. Project onto
    // camera right, so the pan reverses naturally on the inverted section.
    const right = camera.matrixWorld.elements;
    for (const voice of voices) {
      if (!voice.center) continue;
      const [x, y, z] = voice.center;
      const dx = x - position.x,
        dy = y - position.y,
        dz = z - position.z;
      const pan =
        (dx * right[0] + dy * right[1] + dz * right[2]) /
        Math.max(1, Math.hypot(dx, dy, dz));
      smooth(voice.pan, 0.8 * pan, context.currentTime);
    }

    // The shaft resonance is driven by enclosure and forward speed. Pull
    // it away sharply as the road emerges into the open air.
    const { start, end } = layout.shaft;
    const enclosed = unit((here - start) / 320) * unit((end - here) / 66);
    if (enclosed && !throat) throat = play('throat', 0, { loop: true });
    if (throat) {
      smooth(
        throat.gain,
        level * gains.throat * enclosed * unit(speed / 235),
        context.currentTime,
        0.052,
      );
      if (here > end + 140 || here < start - 140) {
        throat.source.stop();
        throat.release();
        throat = undefined;
      }
    }
  }

  return {
    update,
    trigger: () => false,
    audition(id) {
      if (disposed || context.state !== 'running') return false;
      stop();
      if (id === 'awakening') return Boolean(open(1));
      return Object.hasOwn(clips, id) && Boolean(play(id, 1));
    },
    getPresentation: () => ({
      activeVoices: voices.size,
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
