import { Vector3 } from 'three';
import { createCircuitAudio } from '../../audio/circuit.js';
import { nomadWheelAngle } from './motion.js';

export function createNomadAudio(context, bus, track, anchors) {
  return createCircuitAudio(context, bus, {
    track,
    createWorld: (ctx, output) =>
      createConvoyAudio(ctx, output, { track, anchors }),
    samples: {},
    flybys: [],
  });
}

const { sin, exp, PI, tanh } = Math;
const unit = (x) => Math.min(1, Math.max(0, x));
const gain = { wheel: 0.38, draw: 0.32, settle: 0.34 };

// The chassis carries a low pressure front followed by salt grinding away.
// The receiving decks answer with a hydraulic intake and two short strokes.
function chassisClips(context) {
  const rate = Math.min(context.sampleRate, 22050);
  let seed = 32971;
  function render(seconds, cutoff, synth) {
    const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    const pole = 1 - exp((-2 * PI * cutoff) / rate);
    let a = 0,
      b = 0,
      low = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      a += pole * (seed / 2147483648 - 1 - a);
      b += pole * (a - b);
      low += (690 / rate) * (b - low);
      const t = i / rate;
      data[i] =
        Math.min(1, 160 * t, (seconds - t) * 15) * tanh(synth(t, b, low));
    }
    return buffer;
  }
  return {
    wheel: render(1.18, 520, (t, grit, low) => {
      const shell = sin(2 * PI * (41 * t + 1.8 * (1 - exp(-21 * t))));
      const shake = 1 + 0.32 * sin(54 * t + 0.8 * sin(11 * t));
      return (
        (0.9 * shell + 3 * low) * exp(-5.6 * t) +
        (1.7 * grit + 1.5 * low) * shake * unit(13 * t) * exp(-2.7 * t)
      );
    }),
    draw: render(0.95, 460, (t, air, low) => {
      const pump = sin(2 * PI * (57 * t + 19 * t * t));
      return (
        (2.1 * air + 2.7 * low + 0.17 * pump) *
        unit(t * 1.32) *
        unit((0.95 - t) * 5)
      );
    }),
    settle: render(0.72, 570, (t, grit, low) => {
      const stroke = (age, hz) =>
        age < 0
          ? 0
          : unit(age * 180) *
            exp(-10 * age) *
            (0.5 * sin(2 * PI * hz * age) + 2.1 * grit);
      return (
        stroke(t, 93) + 1.3 * stroke(t - 0.145, 59) + 2 * low * exp(-4 * t)
      );
    }),
  };
}

function panTo(camera, offset) {
  const right = camera.matrixWorld.elements;
  return (
    (0.64 * (offset.x * right[0] + offset.y * right[1] + offset.z * right[2])) /
    Math.max(1, offset.length())
  );
}

export function createConvoyAudio(context, bus, { track, anchors } = {}) {
  const clips = chassisClips(context);
  const voices = new Set();
  const offset = new Vector3(),
    relative = new Vector3();
  let previous,
    approaching,
    disposed = false,
    lastCue = null,
    volume = 1,
    count = 0;

  function play(id, pan = 0, scale = 1, delay = 0, rate = 1) {
    if (disposed || context.state !== 'running' || voices.size >= 5)
      return false;
    const source = context.createBufferSource();
    const amp = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = clips[id];
    source.playbackRate.value = rate;
    amp.gain.value = gain[id] * scale * volume;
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
    source.start(context.currentTime + delay);
    lastCue = id;
    count++;
    return true;
  }

  function stop() {
    for (const voice of voices) {
      voice.stop();
      voice.onended();
    }
    previous = approaching = undefined;
    lastCue = null;
    volume = 1;
  }

  return {
    update({ mode, state, ship, camera, motion, cockpit, reset }) {
      if (disposed || context.state !== 'running' || mode !== 'racing' || reset)
        return stop();
      volume = cockpit ? 0.76 : 1;
      const time = track.presentationTime;
      const position = ship.group.position;
      if (motion.mode === 'magnetic') {
        approaching = undefined;
        const carrier = track.carrierAt(state.distance);
        const { translation } = track.motionAt(state.distance, time);
        const radius = anchors[0].rollingRadius * carrier.scale.x;
        // Every fourth revolution carries a heavy load pulse into the floor.
        const beat = Math.floor(
          nomadWheelAngle(track, time, translation.z, radius) / (8 * PI),
        );
        const prior = previous;
        previous = { time, carrier, beat };
        if (
          prior?.carrier !== carrier ||
          beat !== prior.beat + 1 ||
          time <= prior.time ||
          time - prior.time > 0.25
        )
          return;
        let range = Infinity,
          pan = 0;
        for (const anchor of anchors) {
          offset
            .fromArray(anchor.position)
            .multiply(carrier.scale)
            .applyQuaternion(carrier.quaternion)
            .add(carrier.origin)
            .add(translation)
            .sub(position);
          const distance = offset.length();
          if (distance >= range) continue;
          range = distance;
          pan = panTo(camera, offset);
        }
        play(
          'wheel',
          pan,
          1 / (1 + (range / 110) ** 2),
          0,
          0.91 + 0.05 * (beat % 4),
        );
        return;
      }
      previous = undefined;
      // Flight freezes road station. Follow the hull and moving apron,
      // sounding the intake on the last second of their actual convergence.
      if (motion.mode !== 'flight' || approaching === motion.flight.id) return;
      const jump = track.jumps.find((j) => j.id === motion.flight.id);
      if (!jump) return;
      const threshold = track.frameAtTime(jump.landingStart, time);
      const along = relative
        .copy(position)
        .sub(threshold.position)
        .dot(threshold.tangent);
      const station = Math.min(
        jump.landingEnd,
        jump.landingStart + Math.max(0, along),
      );
      offset.copy(track.frameAtTime(station, time).position).sub(position);
      relative
        .fromArray(motion.flight.velocity)
        .sub(track.motionAt(station, time).velocity);
      const closing = relative.dot(offset) / Math.max(1, offset.length());
      if (closing > 0 && offset.length() < closing * 0.95) {
        approaching = jump.id;
        play('draw', panTo(camera, offset), 0.5 + 0.5 * unit(closing / 220));
      }
    },
    trigger({ type, payload }) {
      if (
        type !== 'jump-transfer' ||
        payload?.outcome !== 'landed' ||
        !Number.isFinite(payload.to)
      )
        return false;
      const jump = track.jumps.find((j) => j.id === payload.id);
      if (!jump || track.carrierAt(payload.to)?.id !== jump.receivingCarrierId)
        return false;
      return play('settle', 0, jump.bigAir ? 1 : 0.73);
    },
    audition(id) {
      stop();
      if (id === 'transfer')
        return (
          play('wheel', -0.45) &&
          play('draw', 0.4, 1, 1.1) &&
          play('settle', 0, 1, 2.06)
        );
      return Object.hasOwn(clips, id) && play(id);
    },
    stop,
    getPresentation: () => ({
      activeVoices: voices.size,
      lastCue,
      triggerCount: count,
    }),
    dispose() {
      disposed = true;
      stop();
    },
  };
}
