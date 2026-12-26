import { SPEED_CUE_MAX_KMH, speedCue } from '../presentation/speed.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value) => (Number.isFinite(value) ? value : 0);

// The five points span the shared speed cue (idle to 1,300 km/h). Each
// pair describes a continuous oscillator's frequency in Hz and gain in
// thousandths. Use the same anchors for matching voices across the fleet.
// Shape the balance as well as the pitch: a spool can recede at high speed.
const engines = {
  kestrel: {
    // Twin turbines. The higher intake overtakes the rotors, then falls away.
    response: 0.095,
    core: [
      [68, 98, 146, 218, 268],
      [16, 34, 34, 21, 29],
    ],
    rotor: [
      [84, 118, 166, 265, 368],
      [5, 16, 12, 13, 11],
    ],
    whine: [
      [680, 1170, 1820, 2740, 3740],
      [1, 2, 6, 24, 5],
    ],
    edge: [
      [139, 196, 298, 402, 480],
      [2, 7, 18, 21, 5],
    ],
    hover: [
      [43, 49, 72, 106, 138],
      [11, 14, 11, 8, 25],
    ],
    air: 0.6,
  },
  shrike: {
    // Fast, smooth ion sweep. Two semitones below the audition's lead.
    response: 0.055,
    core: [
      [76, 110, 158, 218, 288],
      [11, 12, 14, 17, 19],
    ],
    rotor: [
      [138, 214, 326, 465, 612],
      [4, 5, 7, 12, 15],
    ],
    whine: [
      [326, 478, 682, 1000, 1374],
      [14, 39, 40, 34, 28],
    ],
    edge: [
      [192, 275, 410, 566, 742],
      [2, 3, 5, 10, 9],
    ],
    hover: [
      [50, 58, 73, 81, 88],
      [12, 11, 10, 9, 8],
    ],
    air: 0.48,
  },
  bastion: {
    // Keep a deep hover under the two rising field resonances. Hand the
    // lead to the upper voices under thrust instead of swelling the bass.
    response: 0.115,
    core: [
      [55, 85, 124, 176, 236],
      [25, 38, 36, 32, 28],
    ],
    rotor: [
      [46, 63, 86, 113, 146],
      [9, 13, 16, 17, 16],
    ],
    whine: [
      [176, 338, 590, 910, 1220],
      [2, 6, 11, 16, 19],
    ],
    edge: [
      [112, 197, 315, 482, 674],
      [5, 11, 18, 24, 25],
    ],
    hover: [
      [36, 42, 58, 68, 80],
      [21, 20, 22, 21, 19],
    ],
    air: 0.24,
  },
  needle: {
    // Direct drive. The upper harmonics become audible in succession.
    response: 0.075,
    core: [
      [56, 122, 210, 328, 406],
      [15, 28, 28, 22, 16],
    ],
    rotor: [
      [112, 244, 420, 656, 812],
      [8, 15, 13, 8, 5],
    ],
    whine: [
      [448, 976, 1680, 2624, 3248],
      [1, 8, 13, 17, 18],
    ],
    edge: [
      [224, 488, 840, 1312, 1624],
      [4, 12, 16, 18, 18],
    ],
    hover: [
      [42, 52, 67, 82, 94],
      [10, 9, 7, 6, 6],
    ],
    air: 0.56,
  },
};

function sweep(points, speed) {
  const x = speed * (points.length - 1);
  const i = Math.min(Math.floor(x), points.length - 2);
  return points[i] + (points[i + 1] - points[i]) * (x - i);
}

// Leave the whole road-speed sweep intact. Above it, use half the mean
// cruise/boost target as extra pitch travel, with a floor for stock courses.
// A soft limit lets even a fully upgraded downhill run keep winding up.
function overspeedCue(velocity, pace) {
  const excess = velocity - SPEED_CUE_MAX_KMH / 3.6;
  if (excess <= 0) return 0;
  const span = Math.max(
    400 / 3.6,
    (finite(pace?.cruiseSpeed) + finite(pace?.boostSpeed)) / 4,
  );
  return Math.tanh(excess / span);
}

// AudioParam targets preserve phase and converge continuously when simulation
// speed, boost or volume changes. Holding first bounds queued automation.
export function smooth(param, value, time, response = 0.08) {
  param.cancelAndHoldAtTime(time);
  param.setTargetAtTime(value, time, response);
}

export function createPropulsion(context, destination) {
  const nodes = [];
  const sources = [];
  const own = (node) => {
    nodes.push(node);
    return node;
  };
  const gain = (value = 0) => {
    const node = own(context.createGain());
    node.gain.value = value;
    return node;
  };
  const filter = (type, frequency, q = 0.6) => {
    const node = own(context.createBiquadFilter());
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  };

  // One fixed graph for the active ship. Keep the low end centred, steering
  // only the two upper voices.
  const bodyFilter = filter('lowpass', 360);
  bodyFilter.connect(destination);
  const voice = (name, output, partials, side = 0) => {
    const source = own(context.createOscillator());
    sources.push(source);
    if (partials) {
      source.setPeriodicWave(
        context.createPeriodicWave(
          new Float32Array(partials.length),
          new Float32Array(partials),
        ),
      );
    }
    const volume = gain();
    source.connect(volume);
    const pan = side ? own(context.createStereoPanner()) : null;
    if (pan) volume.connect(pan).connect(output);
    else volume.connect(output);
    return { name, source, volume, pan, side };
  };
  const core = voice('core', bodyFilter, [0, 1, 0.28, 0.12, 0.05, 0.016]);
  const rotor = voice('rotor', bodyFilter, [0, 1, 0.22, 0.08, 0.035]);
  const whine = voice('whine', destination, [0, 1, 0.13], 1);
  const edge = voice('edge', destination, null, -1);
  const hover = voice('hover', destination);
  const voices = [core, rotor, whine, edge, hover];

  // Seamless original stereo noise: a short wrap crossfade avoids a loop-edge
  // impulse. Mostly shared channels keep airflow centred with a little width.
  const buffer = context.createBuffer(
    2,
    Math.round(context.sampleRate * 3),
    context.sampleRate,
  );
  const blendLength = Math.round(context.sampleRate * 0.04);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let seed = 73 + channel * 941;
    for (let index = 0; index < data.length; index++) {
      seed = (seed * 16807) % 2147483647;
      data[index] = seed / 1073741824 - 1;
    }
  }
  const leftNoise = buffer.getChannelData(0);
  const rightNoise = buffer.getChannelData(1);
  for (let index = 0; index < leftNoise.length; index++)
    rightNoise[index] = leftNoise[index] * 0.8 + rightNoise[index] * 0.2;
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < blendLength; index++) {
      const mix = index / (blendLength - 1);
      const tail = data.length - blendLength + index;
      data[tail] = data[tail] * (1 - mix) + data[index] * mix;
    }
  }
  const noise = own(context.createBufferSource());
  noise.buffer = buffer;
  noise.loop = true;
  noise.loopStart = blendLength / context.sampleRate;
  noise.loopEnd = buffer.duration;
  sources.push(noise);
  // Keep held notes alive without a repeating vibrato. Slow fluctuations in
  // airflow vary the upper voices by a few cents around their target pitch.
  const flutter = filter('lowpass', 46);
  const drift = gain(460);
  noise.connect(flutter).connect(drift);
  drift.connect(rotor.source.detune);
  drift.connect(edge.source.detune);
  const turbulence = gain(760);
  flutter.connect(turbulence).connect(whine.source.detune);
  const intake = filter('bandpass', 800, 8);
  const intakeGain = gain();
  noise.connect(intake).connect(intakeGain).connect(destination);
  const airHighpass = filter('highpass', 350);
  const airLowpass = filter('lowpass', 1800, 0.55);
  const airGain = gain();
  noise.connect(airHighpass).connect(airLowpass).connect(airGain);
  airGain.connect(destination);
  const boostFilter = filter('bandpass', 1100, 0.65);
  const boostGain = gain();
  noise.connect(boostFilter).connect(boostGain).connect(destination);
  // Reuse the drive noise for a short, directional rush on the sliding
  // side. Positive lateral motion is to the pilot's left.
  const slideFilter = filter('bandpass', 420, 1.4);
  const slideGain = gain();
  const slidePan = own(context.createStereoPanner());
  noise
    .connect(slideFilter)
    .connect(slideGain)
    .connect(slidePan)
    .connect(destination);
  for (const source of sources) source.start();

  let previousTime, previousEngine;
  let previousSpeed = 0;
  let previousSlide = 0;
  let load = 0;
  let disposed = false;
  return {
    update(
      state,
      time = context.currentTime,
      pace,
      slide = 0,
      drafting = false,
    ) {
      if (disposed) return;
      const velocity = Math.max(0, finite(state?.speed));
      const simulationTime = finite(state?.time);
      const engine = Object.hasOwn(engines, state?.shipId)
        ? engines[state.shipId]
        : engines.kestrel;
      const elapsed =
        engine === previousEngine ? simulationTime - previousTime : -1;
      if (elapsed > 0 && elapsed <= 0.2) {
        const acceleration = clamp(
          (velocity - previousSpeed) / elapsed,
          -90,
          65,
        );
        load +=
          (clamp(acceleration / 42, -1, 1) - load) * -Math.expm1(-elapsed * 7);
      } else if (elapsed < 0 || elapsed > 0.2) {
        // Reset/scenario jumps must not impersonate an engine acceleration.
        load = 0;
      }
      previousTime = simulationTime;
      previousSpeed = velocity;
      const speed = speedCue(velocity);
      const overspeed = overspeedCue(velocity, pace);
      const boost = state?.boosting ? 1 : 0;
      const steering = clamp(finite(state?.steer), -1, 1);
      const braking = Math.max(0, -load);
      const power = Math.max(0, load);
      const pitch = (1 + load * 0.021 + boost * 0.05) * (1 + overspeed * 0.36);
      const thrust = 1 + power * 0.17 + boost * 0.18 - braking * 0.28;
      const brightness =
        0.6 + power * 0.65 + boost * 0.5 - braking * 0.36 + overspeed * 0.24;
      for (const { name, source, volume, pan, side } of voices) {
        const [hz, level] = engine[name];
        const frequency = sweep(hz, speed) * pitch;
        const amplitude = sweep(level, speed) * (pan ? brightness : thrust);
        if (!previousEngine) source.frequency.setValueAtTime(frequency, time);
        else smooth(source.frequency, frequency, time, engine.response);
        smooth(volume.gain, amplitude / 1000, time);
        if (pan) smooth(pan.pan, side * 0.22 + steering * 0.045, time, 0.18);
      }
      smooth(
        bodyFilter.frequency,
        310 + speed * 1000 + power * 220 + boost * 390 - braking * 120,
        time,
        0.14,
      );
      previousEngine = engine;
      smooth(
        intake.frequency,
        sweep(engine.whine[0], speed) * pitch,
        time,
        engine.response,
      );
      smooth(intakeGain.gain, (0.018 + speed * 0.07) * brightness, time, 0.12);
      // Slipstream shelters the hull. Let the motor and the activation cue
      // come through, then reopen the airflow as the ship leaves the draft.
      const exposure = drafting ? 0.5 : 1;
      smooth(airLowpass.frequency, 1800 + speed * 3200 * exposure, time, 0.2);
      smooth(
        airGain.gain,
        speed ** 1.8 * 0.12 * engine.air * exposure,
        time,
        drafting ? 0.08 : 0.16,
      );
      smooth(boostFilter.frequency, 1000 + speed * 1000, time, 0.15);
      smooth(
        boostGain.gain,
        boost * 0.045 * exposure,
        time,
        boost ? 0.09 : 0.18,
      );
      const driftSide = clamp(finite(slide), -1, 1);
      if (driftSide !== previousSlide) {
        previousSlide = driftSide;
        const amount = Math.abs(driftSide);
        smooth(slideFilter.frequency, 420 + amount * 880, time, 0.025);
        // Keep the initial scrub audible but leave headroom under Shrike.
        smooth(slideGain.gain, amount * (0.06 - amount * 0.015), time, 0.025);
        smooth(slidePan.pan, -driftSide * 0.55, time, 0.035);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const source of sources) source.stop();
      for (const node of nodes) node.disconnect();
      noise.buffer = null;
    },
  };
}
