import { fadeSunShadowEdges } from '../../renderer/sun-shadow-edge.js';
import { orbitalPlanet } from './track/model.js';
import metadata from './metadata.js';
import { createDevices } from './devices.js';
import { createOrbitalRuntime } from './runtime.js';
import { orbitalAudio } from './audio.js';
import { createOrbitalCollisionWorld } from './collision.js';
import * as T from 'three';
import {
  createLevel2Track,
  buildLevel2Blockout,
  buildOrbitalTrack,
} from './track/index.js';
import { createOrbitalEnvironment } from './environment/index.js';
import { createOrbitalBackdrop } from './backdrop/index.js';
import { legacyPart } from '../legacy.js';

export default function createLevel({ shape }) {
  return {
    version: '1.0.0-launch-day',
    audio: shape ? undefined : orbitalAudio,
    playtests: {
      jump: {
        scenario: 'jump1-approach',
        cases: ['jump1', 'jump2'].flatMap((key, i) =>
          ['approach', 'success', 'boost', 'short', 'landing'].map((stage) => ({
            id: key + '-' + stage,
            scenario: key + '-' + stage,
            label: (i ? 'Keel run' : 'Gantry leap') + ' · ' + stage,
          })),
        ),
        label: 'Orbital transfers',
        description: 'Cross the launch strip and aim between the blue masts.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: ({ track }) =>
      createOrbitalCollisionWorld({ track, shape }),
    createRuntime: createOrbitalRuntime,
    racing: { createDevices, createMotion: createOrbitalRuntime },
    camera: { preserveFlightView: true },
    renderer: {
      world: shape ? 'orbital-blockout' : 'asterion-orbital',
      background: '#03070d',
      fog: null,
      contact: shape ? undefined : { surfaceStep: 4, opacity: 0.5 },
    },
    ship: { plumeExposure: shape ? 1 : 1.65 },
    effects: { refinedSparks: !shape },
    railContactSparks: !shape,
    createTrack() {
      const track = createLevel2Track();
      if (!shape) {
        track.id = metadata.trackId;
        track.review = {
          ...track.review,
          kind: 'orbital-production',
          phase: 'launch-day',
        };
      }
      return track;
    },
    createRoad({ track, view }) {
      const group = shape
        ? buildLevel2Blockout(track)
        : buildOrbitalTrack(track, view?.renderer);
      if (!shape) fadeSunShadowEdges(group, { boundSpotLights: true });
      return legacyPart(group, (frame) => {
        group.userData.update?.(frame.state.distance);
        group.userData.updateRoadAnimation?.(frame);
      });
    },
    createEnvironment({ track }) {
      const group = shape ? new T.Group() : createOrbitalEnvironment(track);
      if (!shape) fadeSunShadowEdges(group, { boundSpotLights: true });
      return legacyPart(group, (frame) =>
        group.userData.update?.(frame.camera.position, frame),
      );
    },
    async createBackdrop() {
      if (shape)
        return {
          group: new T.Group(),
          sunDirection: new T.Vector3(-0.62, 0.145, 0.77).normalize(),
          dispose() {},
        };
      const backdrop = await createOrbitalBackdrop({ planet: orbitalPlanet });
      return {
        ...backdrop,
        sunColor: '#ffecd1',
        sunIntensity: 3.15,
        ambientSky: '#a8b7d6',
        ambientGround: '#8acbff',
        ambientIntensity: 1.04,
        fillIntensity: 0.43,
        update: ({ camera }) => backdrop.update(camera.position),
      };
    },
  };
}
