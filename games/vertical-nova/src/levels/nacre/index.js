import { roadChase } from '../../camera/chase-profile.js';
import { nacreAudio } from './sound.js';
import { createNacreCollisionWorld } from './collision.js';
import { assetURL } from '../../assets/url.js';
import * as T from 'three';
import {
  createLevel3Track,
  buildLevel3Blockout,
  buildNacreTrack,
  createNacreRuntime,
} from './track/index.js';
import { createNacreEnvironment } from './environment/index.js';
import { createNacreBackdrop } from './backdrop/index.js';
import { createNacreImmersion } from './overlay.js';
import { sampleNacreWater } from './environment/atmosphere.js';
import { createAmbientClock } from '../../presentation/ambient-clock.js';
import { createDevices } from './devices.js';
import { legacyPart } from '../legacy.js';

export default function createLevel({ shape }) {
  let track;
  let focusPoints;
  return {
    version: '0.5.0-nacre-divided-sea',
    playtests: {
      jump: {
        scenario: 'jump1-success',
        label: 'Jump collision playtest',
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: shape ? undefined : createNacreCollisionWorld,
    racing: { createDevices, createMotion: createNacreRuntime },
    renderer: {
      world: shape ? 'nacre-shape' : 'nacre-tempest',
      racingSubjects: shape
        ? undefined
        : {
            positions: () => focusPoints?.(),
            radius: 67,
            fadeStart: 900,
            fadeEnd: 1200,
          },
      background: '#77899d',
      fog: { color: '#8195af', density: 0.00025 },
    },
    audio: {
      nacre: !shape,
      ...(!shape && nacreAudio(() => track)),
      immersion: shape
        ? undefined
        : ({ camera, track }) =>
            sampleNacreWater(camera.position.y, track.waterY).submerged,
    },
    camera: {
      preserveFlightView: true,
      ...roadChase(4.25, 10.5, 5, 12.5),
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    practiceSectionsUntimed: true,
    createTrack() {
      track = createLevel3Track();
      if (!shape)
        track.review = {
          ...track.review,
          kind: 'nacre-production',
          phase: 'divided-sea',
        };
      return track;
    },
    createRoad({ track, view }) {
      if (shape) return legacyPart(buildLevel3Blockout(track));
      const road = buildNacreTrack(
        track,
        view?.renderer,
        view?.assets?.skyTexture,
      );
      return legacyPart(road, ({ time, settings }) => {
        road.userData.finishTime.value = settings?.reducedMotion ? 0 : time;
      });
    },
    createEnvironment({ track, view }) {
      const group = createNacreEnvironment(track, {
        blockout: shape,
        skyTexture: view.assets.skyTexture,
      });
      focusPoints = group.userData.focusPoints;
      const oceanClock = createAmbientClock();
      return legacyPart(group, (frame) => {
        group.userData.setOverview?.(frame.reviewing);
        group.userData.updateVehicle?.({
          position: frame.ship.group.position,
          quaternion: frame.ship.group.quaternion,
          speed: frame.state.speed,
          distance: frame.state.distance,
          time: frame.time,
          mode: frame.mode,
          reset: frame.reset,
          motion: frame.motion,
        });
        group.userData.updateScene?.(
          view.scene,
          frame.camera.position,
          frame.time,
          frame.settings,
          oceanClock(frame),
        );
      });
    },
    async createBackdrop({ settings }) {
      let skyTexture = null;
      try {
        if (!shape) {
          skyTexture = await new T.TextureLoader().loadAsync(
            assetURL('assets/levels/nacre/nacre-storm-sky-v1.png'),
          );
          skyTexture.colorSpace = T.SRGBColorSpace;
          skyTexture.wrapS = T.RepeatWrapping;
          skyTexture.minFilter = T.LinearMipmapLinearFilter;
          skyTexture.magFilter = T.LinearFilter;
          skyTexture.generateMipmaps = true;
        }
        const backdrop = createNacreBackdrop({
          waterY: 0,
          blockout: shape,
          settings,
          skyTexture,
        });
        const direction = new T.Vector3();
        return {
          ...backdrop,
          assets: { skyTexture },
          update: (frame) => {
            frame.camera.getWorldDirection(direction);
            backdrop.update?.(
              frame.camera.position,
              frame.time,
              frame.settings,
              {
                direction,
                enabled: frame.mode === 'racing' || frame.mode === 'paused',
                reset: frame.reset,
              },
            );
          },
        };
      } catch (error) {
        skyTexture?.dispose();
        throw error;
      }
    },
    createRuntime: createNacreRuntime,
    createOverlay: shape
      ? undefined
      : ({ host, track, view }) => {
          const immersion = createNacreImmersion(host);
          return {
            update: (frame) =>
              immersion.update(
                frame.camera.position.y,
                track.waterY ?? 0,
                !frame.reviewing && ['racing', 'paused'].includes(frame.mode),
              ),
            afterRender: (frame) =>
              immersion.updateStorm(
                frame.mode === 'inspection' ? null : view.getPresentation(),
              ),
            getPresentation: () => ({ immersion: immersion.getPresentation() }),
            dispose: () => immersion.dispose(),
          };
        },
  };
}
