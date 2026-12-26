import { roadChase } from '../../camera/chase-profile.js';
import { createJackpotAudio, jackpotSamples } from './audio.js';
import { createCircuitAudio } from '../../audio/circuit.js';
import { createJackpotTrack } from './track/model.js';
import { createJackpotRoad } from './track/road.js';
import { createJackpotRuntime } from './runtime.js';
import { createDevices } from './devices.js';
import { archStations } from './environment/theatre.js';
import { createBoulevard } from './environment/index.js';
import { createMidnightSky } from './sky.js';
import { createJackpotCollisionWorld } from './collision.js';

export default function createLevel({ shape = false } = {}) {
  let track,
    showTime = 0;
  return {
    version: '0.1.0-jackpot',
    audio: shape
      ? undefined
      : {
          environment: (context, bus, { fetchAudio }) =>
            createCircuitAudio(context, bus, {
              createWorld: createJackpotAudio,
              track,
              showTime: () => showTime,
              flybys: archStations,
              samples: jackpotSamples,
              fetchAudio,
            }),
        },
    renderer: {
      world: 'jackpot',
      background: '#0a1028',
      near: 0.54,
      fog: { color: '#1d1d38', density: 0.00078 },
      sunShadowSize: 1536,
      sunShadowExtent: 154,
      sunShadowIntensity: 0.66,
      reflectionFar: 5200,
      bloomStrength: 0.059,
      bloomThreshold: 1.28,
      ambientOcclusion: { enabled: false },
    },
    camera: {
      preserveFlightView: true,
      lookAhead: (t, state) => {
        // Let the player see the curved exit before entering the pocket bank.
        const s = state.distance % t.length;
        const x = Math.max(0, 1 - Math.abs(s - 222) / 146);
        return 45 + 32 * x * x * (3 - 2 * x);
      },
      ...roadChase(3.5, 10.5, 7.35, 15.6),
      jumpPreview: {
        distance: 280,
        ramp: 225,
        height: (_t, _s, j) => 14.5 + j.drop * 0.031,
        back: (_t, _s, j) => 21 + j.drop * 0.022,
        aim: 0,
        repeatEachLap: true,
      },
      flightViewScale: 0.85,
      flightChaseBlend: 0.67,
    },
    playtests: {
      jump: {
        scenario: 'crown-approach',
        label: 'Jackpot Boulevard transfers',
        description:
          'Clear the Crown Leap and Jackpot Drop. Manual recovery repeats the selected jump.',
        automaticRecovery: false,
        cases: ['crown', 'chute'].flatMap((name) =>
          ['approach', 'launch', 'short', 'landing'].map((stage) => ({
            id: name + '-' + stage,
            label: name + ' ' + stage,
            scenario: name + '-' + stage,
          })),
        ),
      },
    },
    createTrack() {
      track = createJackpotTrack();
      return track;
    },
    createRoad: (c) => createJackpotRoad({ ...c, shape }),
    createEnvironment: (c) =>
      createBoulevard({
        ...c,
        shape,
        onShowTime: (value) => {
          showTime = value;
        },
      }),
    createBackdrop: createMidnightSky,
    createCollisionWorld: createJackpotCollisionWorld,
    createRuntime: createJackpotRuntime,
    racing: { createDevices, createMotion: createJackpotRuntime },
    railContactSparks: true,
    practiceSectionsUntimed: true,
  };
}
