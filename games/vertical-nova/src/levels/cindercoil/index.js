import { roadChase, routeChase } from '../../camera/chase-profile.js';
import { createDevices } from './devices.js';
import { createCindercoilCollisionWorld } from './collision.js';
import * as T from 'three';
import { createCindercoilTrack, createCindercoilRoad } from './track/index.js';
import { createCindercoilEnvironment } from './environment/index.js';
import { createCindercoilBackdrop } from './backdrop/index.js';
import { createCindercoilRuntime } from './runtime.js';
import { createCindercoilCues } from './cues.js';
import { createCindercoilOverlay } from './overlay.js';
import { withCindercoilShipHeatEffects } from './ship-heat.js';
import { cindercoilAudio } from './audio.js';

function rimView(track, state) {
  const s = T.MathUtils.euclideanModulo(state.distance, track.length);
  return (
    T.MathUtils.smoothstep(s, 235, 610) *
    (1 - T.MathUtils.smoothstep(s, 1280, 1680))
  );
}

export default function createLevel({ shape = false }) {
  let track;
  return {
    version: '0.8.2-cindercoil-drawdown',
    audio: shape ? undefined : cindercoilAudio(() => track),
    racing: { createDevices, createMotion: createCindercoilRuntime },
    renderer: {
      world: shape ? 'cindercoil-shape' : 'cindercoil-caldera',
      background: '#303c49',
      fog: { color: '#867c8d', density: 0.00083 },
      bloomStrength: 0.22,
      bloomThreshold: 1.25,
      reflectionFar: 4200,
    },
    camera: {
      preserveFlightView: true,
      ...routeChase(roadChase(3.7, 11.5, 6.3, 14), rimView, 20, 18),
      lookAhead: (track, state) => 42 + rimView(track, state) * 43,
      jumpPreview: { distance: 360, height: 22, back: 32, repeatEachLap: true },
      // Keep the ship above the touch throttle on the steep rim approach.
      safeFrame: (aspect) => ({
        left: -0.9,
        right: 0.9,
        bottom: aspect < 1 ? -0.29 : -0.76,
        top: 0.85,
      }),
      safeFrameInset: 0.05,
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    practiceSectionsUntimed: true,
    railContactSparks: true,
    createTrack: () => (track = createCindercoilTrack()),
    createCollisionWorld: shape ? undefined : createCindercoilCollisionWorld,
    createDynamics: shape
      ? undefined
      : async ({ collisionWorld }) => {
          const { createRapierWorld } =
            await import('../../physics/rapier-world.js');
          return createRapierWorld({ collisionWorld });
        },
    playtests: {
      jump: {
        scenario: 'vent-clean',
        label: 'VENT JUMP · CONTACT TEST',
        automaticRecovery: false,
        cases: [
          {
            id: 'clean',
            label: 'Calm aligned landing',
            scenario: 'vent-clean',
          },
          {
            id: 'short',
            label: 'Short launch / ramp underside',
            scenario: 'vent-short',
          },
          {
            id: 'left',
            label: 'Left barrier catch',
            scenario: 'vent-edge-left',
          },
          {
            id: 'right',
            label: 'Right barrier catch',
            scenario: 'vent-edge-right',
          },
          {
            id: 'erupting',
            label: 'Erupting vent crossing',
            scenario: 'vent-erupting',
          },
        ],
        description:
          'Choose a vent-jump case. W / Shift drive; A/D steer. Falls continue until R repeats the selected case. Untimed solo contact testing.',
      },
    },
    createRoad: (context) => createCindercoilRoad({ ...context, shape }),
    async createEnvironment(context) {
      let world;
      let cues;
      try {
        world = await createCindercoilEnvironment({ ...context, shape });
        cues = createCindercoilCues(context.track, shape);
        const group = new T.Group();
        group.add(world.group, cues.group);
        group.userData.metrics = world.group.userData.metrics;
        group.userData.clearanceReport = world.group.userData.clearanceReport;
        return withCindercoilShipHeatEffects({
          group,
          ready: world.ready,
          update(frame) {
            world.group.userData.setOverview?.(frame.reviewing);
            world.update?.(frame);
            cues.update(frame);
          },
          reset(frame) {
            world.reset?.(frame);
          },
          setReflection(texture) {
            world.setReflection?.(texture);
          },
          dispose() {
            world.dispose();
            cues.dispose();
            group.clear();
          },
        });
      } catch (error) {
        world?.dispose();
        cues?.dispose();
        throw error;
      }
    },
    createBackdrop: ({ settings }) =>
      createCindercoilBackdrop({ shape, settings }),
    createRuntime: createCindercoilRuntime,
    createOverlay: createCindercoilOverlay,
  };
}
