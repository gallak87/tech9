import { roadChase } from '../../camera/chase-profile.js';
import { createUmbraCollisionWorld } from './collision.js';
import * as T from 'three';
import { createUmbraAudio } from './audio.js';
import { createDevices } from './devices.js';
import { createUmbraTrack, buildUmbraRoad } from './track/index.js';
import { createUmbraRuntime } from './track/runtime.js';
import { createUmbraEnvironment } from './environment/index.js';
import { createUmbraBackdrop } from './backdrop/index.js';
import { createUmbraOverlay } from './overlay.js';
import { loadUmbraSurface } from './environment/surfaces.js';

export default function createLevel({ shape = false } = {}) {
  let track;
  return {
    version: '0.6.0-umbra-bearing',
    audio: {
      environment: (context, bus, { fetchAudio }) =>
        createUmbraAudio(context, bus, { track, fetchAudio }),
    },
    playtests: {
      jump: {
        scenario: 'jump1-success',
        label: 'Jump collision playtest',
        description: 'Production contacts; reset manually between launches.',
        automaticRecovery: false,
      },
    },
    createCollisionWorld: shape ? undefined : createUmbraCollisionWorld,
    racing: { createDevices, createMotion: createUmbraRuntime },
    renderer: {
      world: shape ? 'umbra-shape' : 'umbra-fold',
      background: '#050912',
      fog: null,
      bloomStrength: 0.1,
      bloomThreshold: 1.6,
      reflectionFar: 2600,
      // Retained member-contact shading supplies recess depth without another
      // full architecture normal pass. Bound the nearby dynamic shadow field.
      ambientOcclusion: { enabled: false },
      sunShadowSize: 1536,
    },
    camera: {
      preserveFlightView: true,
      flightViewScale: 0.67,
      flightChaseBlend: 0.78,
      ...roadChase(3.5, 10.5, 6, 12.5),
      lookAhead: 52,
      jumpPreview: {
        repeatEachLap: true,
        distance: 395,
        height: (_track, _state, jump) => (jump?.id === 'knot-leap' ? 46 : 35),
        // See the lower deck 150 m out, then settle to the compact
        // takeoff height as the foreground lip drops below the sightline.
        minHeight: (t, s, j) => {
          const remaining =
            j.takeoff - T.MathUtils.euclideanModulo(s.distance, t.length);
          const knot = j.id === 'knot-leap';
          return knot
            ? T.MathUtils.lerp(
                24,
                41,
                T.MathUtils.smoothstep(remaining, 80, 165),
              )
            : T.MathUtils.lerp(
                19,
                22,
                T.MathUtils.smoothstep(remaining, 42, 150),
              );
        },
        back: 34,
      },
      safeFrame: { left: -0.68, right: 0.68, bottom: -0.66, top: 0.55 },
      portraitAspect: 0.64,
      maxPortraitScale: 1.5,
    },
    practiceSectionsUntimed: true,
    railContactSparks: true,
    createTrack() {
      track = createUmbraTrack();
      for (const zone of track.tidalZones) {
        track.scenarios[`${zone.id}-test`] = {
          distance: zone.start - 80,
          speed: 201.6,
          lateral: 0,
          heading: 0,
        };
      }
      for (const [phase, time] of [
        ['intact', 14],
        ['stretch', 24],
        ['fragment', 32],
        ['consume', 50],
      ]) {
        track.scenarios[`accretion-${phase}`] = {
          distance: 7830,
          speed: 0,
          lateral: 0,
          heading: 0,
          time,
        };
      }
      track.featureZones = track.tidalZones;
      return track;
    },
    async createRoad({ track, settings, view }) {
      if (shape) return buildUmbraRoad(track, { shape, settings });
      const surfaceTexture = await loadUmbraSurface();
      try {
        const road = buildUmbraRoad(track, { shape, settings, surfaceTexture });
        view?.registerStaticShadowCasters?.(road.group);
        return road;
      } catch (error) {
        surfaceTexture.dispose();
        throw error;
      }
    },
    createEnvironment: (context) =>
      shape
        ? { group: new T.Group(), dispose() {} }
        : createUmbraEnvironment(context),
    createBackdrop: (context) =>
      shape
        ? {
            group: new T.Group(),
            sunDirection: new T.Vector3(-0.5, 0.8, -0.3).normalize(),
            ambientIntensity: 1.4,
            dispose() {},
          }
        : createUmbraBackdrop({ ...context, track }).then((sky) => ({
            ...sky,
            // Keep the strongest glancing reflection off the first Aegis pad.
            sunDirection: new T.Vector3(-0.51, 0.4, -0.78).normalize(),
            sunColor: '#ffca95',
            sunIntensity: 2.55,
            ambientSky: '#b6cce5',
            ambientGround: '#748da8',
            ambientIntensity: 1.13,
            fillIntensity: 0.84,
          })),
    createRuntime: createUmbraRuntime,
    createOverlay: (context) => createUmbraOverlay({ ...context, shape }),
  };
}
