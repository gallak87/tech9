import { createActionHint } from '../../ui/action-hint.js';
import { slingHint } from './hints.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { createMomijiTrack } from './track/model.js';
import { createMomijiRoad } from './track/road.js';
import { createMomijiRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { createMomijiCollisionWorld } from './collision.js';
import { createAutumnSky } from './sky.js';
import { createMomijiWorld } from './environment/index.js';
import { createMomijiAudio } from './audio.js';

function jumpView(track, state) {
  const station = state.distance % track.length;
  const jump = track.jumps.find((j) => j.takeoff >= station);
  if (!jump || jump.takeoff - station > 290) return 0;
  const distance = jump.takeoff - station;
  const t = Math.min(1, (290 - distance) / 230);
  return t * t * (3 - 2 * t);
}

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.1.0-momiji',
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            createCircuitAudio(context, bus, {
              createWorld: createMomijiAudio,
              track,
              fetchAudio,
              samples: {},
              flybys: [
                track.landmarks.torii,
                track.landmarks.torii + 64,
                track.landmarks.torii + 132,
                track.landmarks.pagoda + 250,
              ],
            }),
        },
    renderer: {
      world: 'momiji',
      background: '#df9988',
      near: 0.52,
      fog: { color: '#cea8ad', density: 0.00057 },
      sunShadowSize: 1536,
      sunShadowExtent: 152,
      sunShadowIntensity: 0.74,
      reflectionFar: 5200,
      bloomStrength: 0.079,
      bloomThreshold: 1.18,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      lookAhead: (track, state) => {
        const s = state.distance % track.length;
        const arc = track.bells.find(
          (b) => s >= b.start - 184 && s < b.end + 10,
        );
        if (!arc) return 44;
        // Turn the driver's gaze into each hairpin as the tether comes
        // within reach, then settle onto the exit before the release bars.
        const ease = (t) => t * t * (3 - 2 * t);
        const lead =
          ease(Math.min(1, (s - arc.start + 184) / 97)) *
          ease(Math.min(1, (arc.end + 10 - s) / 99));
        const aim =
          102 + 49 * ease(Math.min(1, Math.max(0, (arc.start + 8 - s) / 87)));
        return 44 + lead * (aim - 44 - Math.min(42, state.speed * 0.18));
      },
      chaseHeight: (t, state) => 7.5 + 7.8 * jumpView(t, state),
      chaseDistance: (t, state) => 16 + 4 * jumpView(t, state),
      flightViewScale: 0.86,
      flightChaseBlend: 0.65,
    },
    playtests: {
      jump: {
        scenario: 'lake-approach',
        label: 'Momiji Pass jumps',
        description:
          'Fly across the lake or drop from Ginkgo Ridge into the home straight. Recover to retry.',
        automaticRecovery: false,
        cases: ['lake', 'ravine'].flatMap((id) =>
          ['approach', 'launch', 'short', 'landing'].map((stage) => ({
            id: id + '-' + stage,
            label: (id === 'lake' ? 'Lake ' : 'Ravine ') + stage,
            scenario: id + '-' + stage,
          })),
        ),
      },
    },
    createTrack() {
      track = createMomijiTrack();
      return track;
    },
    createRoad: (context) => createMomijiRoad({ ...context, shape }),
    createEnvironment: (context) => createMomijiWorld({ ...context, shape }),
    createBackdrop: createAutumnSky,
    createOverlay: shape
      ? undefined
      : (context) => createActionHint(context, slingHint),
    createCollisionWorld: createMomijiCollisionWorld,
    createRuntime: createMomijiRuntime,
    racing: {
      createDevices,
      createMotion: (ctx) => createMomijiRuntime(ctx, { rival: true }),
    },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
