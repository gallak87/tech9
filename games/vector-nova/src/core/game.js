import { flightLesson } from './flight-lesson.js';
import { createActionHint, flightHint } from '../ui/action-hint.js';
import { createEquipmentPresentation } from '../equipment/presentation.js';
import { buildIdentity } from '../progression/profile.js';
import { createShipRun } from '../progression/ship-stats.js';
import {
  getShip,
  saveShipSelection,
  vehicleHandling,
} from '../ships/catalog.js';
import { createCupFinish } from './cup-finish.js';
import { finishFreestyle } from '../freestyle/records.js';
import { freestylePracticeOutcome } from '../freestyle/feedback.js';
import { withFreestyleCatchFeedback } from '../freestyle/catch-feedback.js';
import {
  createLandingFeedback,
  withLandingFeedback,
} from '../presentation/landing-feedback.js';
import { createLandingVfx } from '../presentation/landing-vfx.js';
import { createRaceGrid, RACE_OPPONENTS, RACE_ORDER } from '../race/roster.js';
import {
  createEliminatorEvent,
  qualifiedEliminatorFinishTime,
} from '../events/eliminator.js';
import { createEliminatorPresentation } from '../events/eliminator-view.js';
import { createInterceptorEvent } from '../events/interceptor.js';
import { createInterceptorPresentation } from '../events/interceptor-view.js';
import { createInterceptorField } from '../events/interceptor-field.js';
import { createInterceptorMotion } from '../events/interceptor-motion.js';
import { createInterceptorChaseMotion } from '../events/interceptor-chase.js';
import { createInterceptorEffects } from '../events/interceptor-effects.js';
import {
  aimWraithScissors,
  aimBulwarkSlab,
} from '../events/interceptor-aim.js';
import { interceptorBoss } from '../events/interceptor-bosses.js';
import {
  PURSUIT_EQUIPMENT,
  PURSUIT_TUNING,
} from '../events/interceptor-loadout.js';
import { createCupClassification } from './cup-classification.js';
import { raceRivalBuild, replayRivalBuild } from './rival-setup.js';
import { interpolateSurfaceLateral } from '../track/surface.js';
import * as T from 'three';
import { createFleetShip } from '../ships/fleet.js';
import { createRivalPreview, rivalModelURL } from '../ships/rivals.js';
import { loadCockpit } from '../ships/cockpit/index.js';
import { createRenderer } from '../renderer/index.js';
import { createAirflow } from '../renderer/airflow.js';
import { createGlideWake } from '../renderer/glide-wake.js';
import {
  createVehicleState,
  STEERING_ASSIST,
  surfaceHullClearance,
  getVehiclePace,
} from '../physics/index.js';
import { createRace } from '../race/index.js';
import { createTimeTrial, trialIdentity } from '../race/time-trial.js';
import { createPersonalGhost } from '../race/ghost.js';
import { courseIdentity } from '../race/course.js';
import { createFinishMarker } from '../race/finish-marker.js';
import { canUseRoadAirbrake, createInput } from '../input/index.js';
import { nextDrivingCamera } from '../camera/modes.js';
import { createCameraRig } from '../camera/index.js';
import { createAudio } from '../audio/index.js';
import { createEffects } from '../effects/index.js';
import { airbrakeSlide, createRaceFeedback } from '../effects/race-feedback.js';
import { createUI } from '../ui/index.js';
import { createRewardToasts } from '../progression/reward-toasts.js';
import '../progression/reward-toasts.css';
import {
  loadSettings,
  saveSettings,
  subscribeSettings,
  effectsVolume,
} from '../progression/index.js';

import { artPassURL } from './art-pass.js';

import { createStartCountdown } from './start-countdown.js';
import { discoverLevels } from '../levels/catalog.js';
import { DEFAULT_LEVEL } from '../progression/edition.js';
import { levelAvailable, lockedLevelMessage } from '../levels/access.js';
import { circuitURL } from '../levels/contract.js';
import { createLevelPresentation } from '../levels/presentation.js';
import { preloadLevelModels } from '../assets/level-preload.js';
import { createLifetime } from './lifecycle.js';
import { simulationLoadStages, waitForLoadPaint } from './load-yield.js';
import { createSimulationWorld, createSimulationActors } from './simulation.js';
import {
  captureSimulationCheckpoint,
  restoreSimulationCheckpoint,
} from './simulation-checkpoint.js';
import {
  createMagneticRuntime,
  readRuntimeFrame,
  runtimeIdentity,
  compatibleRuntime,
  advanceSession,
  stageSessionCountdown,
  recoverSession,
  captureInitial,
  restoreReplayInitial,
  validateReplayInputs,
} from './session-runtime.js';

const LIVE_SIMULATION_BUDGET_MS = 9;

export async function createGame({
  host,
  shipId,
  licenseTier,
  appearance,
  parameters = new URLSearchParams(),
  signal,
  onProgress = () => {},
  onMode = () => {},
  onHome,
  onSettings,
  onTunes,
  onResults,
  onTrialRecord,
  onTrialFinish,
  onShipStats,
  online = null,
  onAttempt,
  trialStorage,
  onCupRetry,
  onCircuit,
  contentAccess = { complete: false },
  pickupPreset,
  customCourse = null,
  customMode = 'test-drive',
} = {}) {
  if (import.meta.env?.VN_DESKTOP)
    parameters = new URLSearchParams({
      level: parameters.get('level') || DEFAULT_LEVEL,
    });
  let api, graphics;
  let suspended = false;
  async function checkpoint(label) {
    signal?.throwIfAborted();
    graphics?.check();
    onProgress(label);
    await waitForLoadPaint(signal);
    signal?.throwIfAborted();
    graphics?.check();
  }
  const errors = [];
  const lifetime = createLifetime();
  const listeners = new AbortController();
  lifetime.defer(() => listeners.abort());
  function fail(error) {
    errors.push(String(error?.stack || error));
    if (onHome) {
      onHome({ error });
      return;
    }
    host.querySelector('#loading')?.remove();
    const panel = document.createElement('div');
    panel.className = 'failure';
    const h = document.createElement('h1');
    h.textContent = 'PROVING GROUND OFFLINE';
    const p = document.createElement('p');
    p.textContent = error?.message || String(error);
    const b = document.createElement('button');
    b.textContent = 'RELOAD';
    b.onclick = () => location.reload();
    const home = document.createElement('button');
    home.textContent = 'RETURN TO PADDOCK';
    home.onclick = () =>
      location.assign(circuitURL(location.href, DEFAULT_LEVEL));
    panel.append(h, p, b, home);
    host.append(panel);
  }
  window.addEventListener('error', (e) => errors.push(e.message), {
    signal: listeners.signal,
  });
  window.addEventListener(
    'unhandledrejection',
    (e) => errors.push(String(e.reason)),
    { signal: listeners.signal },
  );
  async function boot() {
    await checkpoint('Reading circuit');
    const levelCatalog = discoverLevels();
    const requestedLevel =
      parameters.get('level') ||
      (parameters.get('test') === 'jump' ? 'saffron' : undefined);
    const access = {
      exhibition: pickupPreset === 'training',
      complete: contentAccess.complete === true,
      developer:
        !import.meta.env?.VN_DESKTOP &&
        ['1', '2'].includes(parameters.get('dev')),
    };
    let loadedCourse, editorTestTools;
    if (customCourse) {
      if (import.meta.env?.VN_EDITION !== 'demo') {
        const { loadEditorCourse } = await import('../editor/course.js');
        loadedCourse = loadEditorCourse(customCourse, {
          testDrive: customMode === 'test-drive',
        });
        if (customMode === 'test-drive')
          editorTestTools = await import('../editor/test-drive.js');
      } else throw new Error('Track Workshop requires the full edition.');
    } else {
      if (!levelAvailable(requestedLevel, access))
        throw new Error(lockedLevelMessage(requestedLevel, access));
      loadedCourse = await levelCatalog.load(requestedLevel, {
        review: !import.meta.env?.VN_DESKTOP ? parameters.get('review') : null,
      });
    }
    const { metadata, definition, shape: blockout } = loadedCourse;
    const editorTestRecorder =
      editorTestTools?.createEditorTestAttemptRecorder();
    let editorTestRequest = null;
    const VERSION = definition.version;
    const freestyle = Boolean(definition.freestyle);
    let eventPresentation = null,
      lastEliminationWarning = null;
    let interceptor = null;
    const pendingMissionFire = [];
    const settings = loadSettings();
    const preloadRivals =
      !blockout &&
      !freestyle &&
      definition.racing &&
      !definition.racing.loadRival &&
      (!customCourse || customMode === 'race');
    const modelURLs = blockout ? [] : [...(definition.preloadModels ?? [])];
    if (preloadRivals)
      modelURLs.push(...RACE_OPPONENTS.map(({ id }) => rivalModelURL(id)));
    const preparedModels = modelURLs.length
      ? lifetime.own(preloadLevelModels(modelURLs, { signal }))
      : null;
    await checkpoint('Preparing route');
    const simulation = lifetime.own(
      await createSimulationWorld(definition, {
        shape: blockout,
        signal,
        onStage(stage) {
          const label = simulationLoadStages[stage];
          if (
            label &&
            (stage !== 'collision' || definition.createCollisionWorld)
          )
            return checkpoint(label);
        },
      }),
    );
    const { track, collisionWorld, dynamics, racingEnabled } = simulation;
    if (definition.event?.finishAtCourseEnd && track.closed !== false)
      throw new Error('Eliminator terminal finishes require an open sprint');
    const eliminator =
      !freestyle && definition.event?.type === 'eliminator'
        ? createEliminatorEvent({
            ids: RACE_ORDER,
            gridOrder: RACE_ORDER,
            ...definition.event,
            ...(definition.event.finishAtCourseEnd
              ? { finishDistance: track.finishDistance }
              : {}),
          })
        : null;
    const missionBoss =
      definition.event?.type === 'interceptor'
        ? interceptorBoss(definition.event.bossId ?? definition.event.targetId)
        : null;
    const newInterceptor = (difficulty = settings.difficulty) =>
      createInterceptorEvent({
        targetId: definition.event.targetId,
        bossId: missionBoss.id,
        health: definition.event.health,
        difficulty,
        routeLength: track.length,
        escapeDistance: track.length * definition.event.escapeLaps,
      });
    if (!freestyle && definition.event?.type === 'interceptor')
      interceptor = newInterceptor();
    const raceField =
      online?.field ??
      (interceptor
        ? createInterceptorField({
            track,
            bossId: missionBoss.id,
            getCounterattack: () => interceptor.snapshot().counterattack,
          })
        : null);
    if (online) dynamics.setRacerContacts(online.rules.combat && online.host);
    const eventIdentity = () =>
      eliminator
        ? { ...definition.event, rulesId: eliminator.rulesId }
        : interceptor
          ? {
              ...definition.event,
              rulesId: interceptor.rulesId,
              issuedEquipment: PURSUIT_EQUIPMENT,
              equipmentTuning: PURSUIT_TUNING,
            }
          : null;
    const playtestName = parameters.get('test');
    const playtest =
      !import.meta.env?.VN_DESKTOP &&
      Object.hasOwn(definition.playtests ?? {}, playtestName)
        ? definition.playtests[playtestName]
        : null;
    let testLaunch = null;
    const playtestCases = playtest
      ? (playtest.cases ?? [
          { id: 'default', label: playtest.label, scenario: playtest.scenario },
        ])
      : [];
    let selectedPlaytestCase = parameters.has('case')
      ? playtestCases.find((entry) => entry.id === parameters.get('case'))
      : playtestCases.find((entry) => entry.scenario === playtest?.scenario);
    if (playtest && !selectedPlaytestCase)
      throw new Error('Unknown playtest case');
    await checkpoint('Preparing graphics');
    const view = lifetime.own(
      await createRenderer(host, settings, {
        ...definition.renderer,
        shape: blockout,
        createBackdrop: customCourse
          ? (options) => definition.createBackdrop({ ...options, track })
          : definition.createBackdrop,
        signal,
      }),
    );
    const { scene, camera, renderer } = view;
    graphics = view.graphics;
    await checkpoint('Building world');
    const world = lifetime.own(
      await createLevelPresentation(definition, {
        track,
        collisionWorld,
        view,
        host,
        settings,
        checkpoint,
        loadEnvironmentAsset: definition.preloadModels?.length
          ? preparedModels?.loadAsset
          : undefined,
        developer: access.developer,
        ...(freestyle && access.developer
          ? {
              freestyleActions: {
                practiceTransfer: (id) => practiceFreestyleTransfer(id),
                startFullRun: () => startFreestyleRun(),
                getPractice: () => structuredClone(freestylePractice),
              },
            }
          : {}),
      }),
    );
    const { road, environment } = world;
    let finishMarker = null;
    if (!blockout) {
      finishMarker = lifetime.own(
        createFinishMarker(track, definition.racing?.finishMarker),
      );
      road.add(finishMarker.group);
    }
    const reviewCamera =
      !import.meta.env.VN_DESKTOP && metadata.review
        ? (await import('./review-camera.js')).createReviewCamera(track, camera)
        : null;
    const signatureReview = parameters.get('review') === 'signature';
    await checkpoint('Preparing ships');
    const ship = lifetime.own(
      await createFleetShip({
        ...definition.ship,
        id: shipId,
        licenseTier,
        appearance,
      }),
    );
    let shipLoading = false;
    lifetime.defer(() => ship.group.removeFromParent());
    const shipBounds = new T.Box3().setFromObject(ship.group);
    scene.add(ship.group);
    const glideWake = racingEnabled ? lifetime.own(createGlideWake()) : null;
    if (glideWake) scene.add(glideWake.mesh);
    const airflow = racingEnabled ? lifetime.own(createAirflow()) : null;
    if (airflow) scene.add(airflow.mesh);
    // One district-scale radiance probe gives the craft real nearby architecture
    // in its reflections. It is a static approximation, generated from this scene.
    const reflectionPoint = track
      .sample(100)
      .position.add(new T.Vector3(0, 8, 0));
    view.follow(reflectionPoint);
    const cityReflection = view.bakeCityReflection(reflectionPoint, [
      ship.group,
    ]);
    ship.group.traverse((object) => {
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material])
        if (material?.isMeshStandardMaterial) material.envMap = cityReflection;
    });
    world.setReflection(cityReflection);
    let pilotCabin = await loadCockpit(ship.selected, cityReflection);
    pilotCabin.setAppearance(appearance);
    view.setCabin(pilotCabin);
    pilotCabin.fitHull(ship);
    let playerBuild = { version: 1, enhancements: {}, equipment: [] };
    let rivalSetup = null,
      heatGrid,
      lesson,
      campaignSpecial = false,
      singleLap = false;
    const playerState = (stock = false) => ({
      ...createVehicleState(ship.selected.id),
      ...(interceptor
        ? { enhancements: {}, equipment: [...PURSUIT_EQUIPMENT] }
        : !stock && !freestyle && buildIdentity(playerBuild)
          ? {
              enhancements: { ...playerBuild.enhancements },
              equipment: [...playerBuild.equipment],
              ...(!online && playerBuild.tuning
                ? { tuning: { ...playerBuild.tuning } }
                : {}),
            }
          : {}),
    });
    let state = playerState(),
      prev = { ...state },
      race,
      mode = 'title',
      cameraMode = settings.cameraMode,
      scenario = 'staging',
      seed = 7,
      tick = 0,
      accumulator = 0,
      last = 0,
      time = 0,
      raf = 0,
      active = true,
      freestylePractice = null;
    const inputLog = [],
      events = [],
      audio = lifetime.own(createAudio(definition.audio)),
      effects = lifetime.own(createEffects(scene, definition.effects));
    let rig = createCameraRig(camera, definition.camera, shipBounds);
    const raceFeedback = createRaceFeedback();
    let roadSteering = false,
      drafting = false,
      slide = 0;
    const landingFeedback = createLandingFeedback();
    const landingVfx = freestyle
      ? null
      : lifetime.own(createLandingVfx({ track }));
    if (landingVfx) scene.add(landingVfx.group);
    function resetMotionFeedback() {
      roadSteering = canUseRoadAirbrake(runtime.pose(1), freestyle);
      drafting = false;
      slide = 0;
      landingFeedback?.reset(state.time);
      landingVfx?.reset();
    }
    lifetime.defer(() => {
      active = false;
      cancelAnimationFrame(raf);
      api && (api.ready = false);
    });
    const emit = (e) => {
      lesson?.event(e);
      const event = { ...e, tick, time: state.time };
      if (e.type === 'player-race-complete') {
        const finish = racers?.snapshot({
          playerState: state,
          playerRace: race,
        });
        event.payload = {
          ...e.payload,
          position: finish?.standings.find((entry) => entry.id === 'player')
            ?.position,
        };
      }
      events.push(event);
      if (events.length > 500) events.shift();
      if (editorTestRequest)
        editorTestRecorder.event(event, state, trialPose());
      if (e.type === 'jump-transfer' || e.type === 'road-recovery')
        prev = { ...state };
      raceFeedback.event(event);
      landingFeedback?.event(event);
      if (
        freestylePractice &&
        e.type === 'jump-launch' &&
        e.payload?.id === freestylePractice.id
      )
        freestylePractice.launchSpeed = e.payload.speed;
      if (
        freestylePractice &&
        !freestylePractice.outcome &&
        e.payload?.id === freestylePractice.id &&
        // A provisional miss can regain real support and earn Good. Practice
        // pauses only after the same final bank verdict as a full run.
        e.type === 'freestyle-bank'
      )
        freestylePractice.outcome = freestylePracticeOutcome(e);
      try {
        if (e.type === 'lap' && competition) {
          // A one-lap heat goes straight to the player-race-complete cue.
          if (!singleLap && !eliminator && race.history.length === 1)
            audio.event({ type: 'final-lap' });
        } else if (e.type === 'eliminator-warning') {
          audio.event({ type: 'countdown-beep', payload: e.payload });
        } else audio.event(event);
      } catch {
        /* Decorative audio must not interrupt physics. */
      }
      if (e.type === 'impact') {
        const impactDistance = e.payload.distance ?? state.distance;
        const impactLateral =
          e.payload.lateral ??
          (definition.railContactSparks
            ? Number.isFinite(e.payload.railLateral)
              ? e.payload.railLateral - e.payload.side * 0.4
              : e.payload.side * (track.width / 2 - 0.4)
            : state.lateral);
        const activeRoad =
          track.forSurface?.(runtime.pose(1)?.surfaceId) ?? track;
        const impactSurface = activeRoad.sampleSurface?.(
          impactDistance,
          impactLateral,
        );
        effects.impact(
          impactSurface || activeRoad.sample(impactDistance),
          impactSurface ? 0 : impactLateral,
          e.payload.position && e.payload.normal ? e.payload : null,
        );
      }
    };
    const runtimeContext = {
      track,
      road,
      collisionWorld,
      dynamics,
      playtest,
      scene,
      ship,
      host,
      settings,
      emit,
      audioImmersion: definition.audio?.immersion,
      // Magnetic flight and the equipment wrapper opt in separately.
      equipment: !freestyle,
      equipmentEnabled: !freestyle,
      ...(interceptor
        ? {
            team: 'hunters',
            equipmentTuning: PURSUIT_TUNING,
            beforeCombat: drainMissionFire,
          }
        : {}),
    };
    const simulationActors = lifetime.own(
      createSimulationActors(simulation, {
        settings,
        signal,
        pickupPreset,
        forceCombat: !!interceptor || !!pickupPreset,
        ...(online?.rules.combat
          ? { combatOptions: { network: online.combat } }
          : {}),
        ...(interceptor
          ? {
              combatOptions: {
                onHit(payload) {
                  const target = racers?.opponents.find(
                    (entry) => entry.specification.id === missionBoss.id,
                  );
                  const pose = target?.runtime.pose(1);
                  const hitLocal =
                    pose && payload.position
                      ? new T.Vector3()
                          .fromArray(payload.position)
                          .sub(pose.position)
                          .applyQuaternion(pose.quaternion.clone().invert())
                          .toArray()
                      : null;
                  for (const hit of interceptor.hit({
                    ...payload,
                    hitLocal,
                    key: `${payload.hitId}:${payload.source}:${payload.target}`,
                  })) {
                    if (hit.type === 'interceptor-breakwater')
                      combat.stopIon(missionBoss.id);
                    emit(hit);
                  }
                },
              },
            }
          : {}),
      }),
    );
    const wrapPlayer = racingEnabled
      ? (await import('../pickups/index.js')).createCircuitDeviceRuntime
      : undefined;
    const { runtime } = await simulationActors.createPlayer(runtimeContext, {
      wrap: wrapPlayer,
      ...(interceptor
        ? {
            motionFactory: (context) =>
              createInterceptorChaseMotion(context, {
                createMotion: definition.createRuntime ?? createMagneticRuntime,
                getTarget: () =>
                  racers?.opponents.find(
                    (opponent) => opponent.specification.id === missionBoss.id,
                  ),
              }),
          }
        : {}),
    });
    const { combat, devices } = simulationActors.prepareRacing();
    const lessonHint =
      pickupPreset === 'training'
        ? lifetime.own(
            createActionHint(
              { host, track, showCountdown: true },
              (_, frame) => flightHint(lesson, frame),
              'banner',
            ),
          )
        : null;
    const { createDeviceRuntime } = interceptor
      ? await import('../pickups/runtime.js')
      : {};
    // Solo Workshop drives and library sessions keep the ordinary road devices
    // without allocating a rival field. Library Quick Race uses the full roster.
    const racers =
      customCourse && customMode !== 'race'
        ? null
        : await simulationActors.createField({
            continuous: !!eliminator || !!interceptor,
            field: raceField,
            ...(interceptor
              ? {
                  createRuntime(specification, { context, combat, devices }) {
                    const motion =
                      specification.id === missionBoss.id
                        ? createInterceptorMotion(context, {
                            createMotion:
                              definition.racing.createMotion ??
                              createMagneticRuntime,
                            getYaw: () =>
                              interceptor.snapshot().counterattack.yaw,
                          })
                        : (
                            definition.racing.createMotion ??
                            createMagneticRuntime
                          )(context);
                    try {
                      return createDeviceRuntime({
                        combat,
                        combatId: specification.id,
                        team: specification.team,
                        hitBounds: specification.hitBounds,
                        ...(specification.id === missionBoss.id
                          ? { combatResistance: 0.9, damageDuringGrace: true }
                          : {}),
                        track,
                        devices:
                          specification.id === missionBoss.id
                            ? devices.filter(
                                (device) => device.type === 'aegis',
                              )
                            : devices,
                        identity: definition.racing.identity,
                        motion,
                      });
                    } catch (error) {
                      motion.dispose();
                      throw error;
                    }
                  },
                }
              : {}),
          });
    // Freestyle retains its CPU checkpoint layout, but its sessions are solo.
    const racerModule =
      racers && !freestyle ? await import('../race/racers.js') : null;
    const racerPresentation = racerModule
      ? lifetime.own(
          await racerModule.createRacerPresentation({
            racers,
            scene,
            track,
            combat,
            settings,
            loadRival: online
              ? async (id) => {
                  const spec = raceField.opponents.find((p) => p.id === id);
                  return createFleetShip({ id: spec.shipId });
                }
              : preloadRivals
                ? (id, options) =>
                    createRivalPreview(id, {
                      ...options,
                      loadAsset: preparedModels.loadAsset,
                    })
                : definition.racing.loadRival,
            signal,
          }),
        )
      : null;
    preparedModels?.dispose();
    const interceptorEffects = interceptor
      ? lifetime.own(
          createInterceptorEffects({
            scene,
            track,
            bossId: missionBoss.id,
            boss: racerPresentation.getShip(missionBoss.id).group,
            racers,
            combat,
          }),
        )
      : null;
    let sessionActive = false,
      finishAt = null,
      resultsDismissed = false;
    const rewardToasts = lifetime.own(
      createRewardToasts({
        overlay: host.parentElement ?? host,
        getSettings: () => settings,
        audio,
      }),
    );
    const ghost = lifetime.own(createPersonalGhost(scene));
    let cupRace = null,
      cupClassifier = null,
      cupFinish = null,
      cupProgress = null,
      cupFinishFrameAt = null,
      cupFinalResult = null;
    lifetime.defer(() => {
      cupFinish?.dispose();
      cupClassifier?.dispose();
    });
    document.addEventListener(
      'visibilitychange',
      () => {
        cupFinishFrameAt = null;
      },
      { signal: listeners.signal },
    );
    let timeTrial = false,
      trial = null,
      ghostSamples = null;
    let competition = false,
      lastResults = null,
      raceDifficulty = settings.difficulty,
      countdownReady = false,
      pausedCountdown = false,
      goUntil = 0;
    const countdown = createStartCountdown();
    let shipRun = null;
    lifetime.defer(() => shipRun?.flush());
    let onlineBeat = null;
    const makeRace = () =>
      createRace(track, {
        rulesId: `${runtime.rulesId}:ship-${ship.selected.id}-v${ship.selected.version}${competition ? `:difficulty-${raceDifficulty}` : ''}`,
        untimed: Boolean(playtest || editorTestRequest),
        laps: freestyle || (timeTrial && track.closed === false) ? 1 : Infinity,
        continuous: timeTrial && track.closed !== false,
      });
    const resetRuntime = (reason) => {
      pendingMissionFire.length = 0;
      if (reason !== 'manual-recover') {
        shipRun?.flush();
        shipRun =
          reason === 'fresh-lap' &&
          onShipStats &&
          !online &&
          !playtest &&
          !customCourse
            ? createShipRun(
                {
                  shipId: state.shipId,
                  trackId: metadata.id,
                  ranked: competition && !interceptor,
                },
                onShipStats,
              )
            : null;
        eliminator?.reset();
        if (interceptor) {
          if (interceptor.snapshot().difficulty !== raceDifficulty)
            interceptor = newInterceptor(raceDifficulty);
          else interceptor.reset();
        }
        eventPresentation?.reset();
        lastEliminationWarning = null;
        rewardToasts.reset();
        finishAt = null;
        cupFinish?.dispose();
        cupClassifier?.dispose();
        cupClassifier = cupRace
          ? createCupClassification({ levelId: metadata.id, settings })
          : null;
        cupFinish = null;
        cupProgress = null;
        cupFinishFrameAt = null;
        cupFinalResult = null;
        resultsDismissed = false;
        lastResults = null;
      }
      runtime.setEnabled?.(!timeTrial && (!online || online.rules.combat));
      if (online)
        for (const p of racers.opponents)
          p.runtime.setEnabled(online.rules.combat);
      runtime.reset({ reason, state, scenario, seed });
      if (reason !== 'manual-recover') {
        trial = timeTrial
          ? createTimeTrial({
              identity: trialIdentity({
                track,
                ship: ship.selected,
                version: VERSION,
                runtime: runtimeIdentity(runtime),
                build: timeTrial ? null : buildIdentity(playerBuild),
              }),
              race,
              ...(trialStorage ? { store: trialStorage } : {}),
              onRecord: onTrialRecord,
              onValidFinish: onTrialFinish,
            })
          : null;
        ghostSamples = trial?.reference?.samples;
        ghost.reset(ship.hull, ghostSamples);
        trial?.capture(trialPose());
      }
      audio.resetEnvironment();
      effects.reset();
      glideWake?.reset();
      if (reason !== 'manual-recover') racerPresentation?.resetWakes();
      raceFeedback.reset();
      resetMotionFeedback();
      world.reset();
    };
    const advance = (control) => {
      const result = advanceSession({
        state,
        input: control,
        dt: 1 / 120,
        runtime,
        race,
        emit,
        dynamics,
        racers,
      });
      return result;
    };
    function trialPose() {
      const physical = runtime.pose(1);
      if (physical) return physical;
      const frame = track.sample(state.distance);
      return {
        position: frame.position
          .clone()
          .addScaledVector(frame.right, state.lateral)
          .addScaledVector(frame.up, 0.72),
        quaternion: frame.quaternion
          .clone()
          .multiply(
            new T.Quaternion().setFromAxisAngle(
              new T.Vector3(0, 1, 0),
              state.heading,
            ),
          ),
      };
    }
    function finishEvent() {
      shipRun?.finish(lastResults);
      // Commit rewards at the event finish, while the circuit is still visible.
      ui.setResultsAvailable(true);
      onResults?.(lastResults, { present: false });
      if (!rewardToasts.pending) {
        showResults();
        return;
      }
      finishAt = state.time;
      input.clear();
    }
    function advanceTick(control) {
      if (
        (freestyle && runtime.snapshot().freestyle?.result) ||
        eliminator?.snapshot().result ||
        interceptor?.snapshot().result
      )
        return;
      prev = { ...state };
      if (!import.meta.env?.VN_DESKTOP) {
        inputLog.push({ tick, input: { ...control } });
        if (inputLog.length > 36000) inputLog.shift();
      }
      online?.beforeTick(combat);
      advance(control);
      online?.step({
        state,
        racers,
        dynamics,
        control,
        tick: tick + 1,
        race,
        runtime,
      });
      const support = runtime.pose(1);
      roadSteering = canUseRoadAirbrake(support, freestyle);
      slide = roadSteering
        ? airbrakeSlide(slide, support, state.speed, 1 / 120)
        : 0;
      if (mode === 'racing' && finishAt === null)
        shipRun?.sample(state.speed, support, race.best, 1 / 120);
      if (landingFeedback) {
        const cue = landingFeedback.sample({
          clock: state.time,
          grounded: support?.grounded,
          recovering: support?.recovering,
        });
        // Jump Drive retains its dedicated equipment landing sample;
        // its common contact envelope still supplies seating and catch VFX.
        if (cue && mode === 'racing' && cue.payload.id !== 'equipment-jump') {
          try {
            audio.event(cue);
          } catch {
            /* Decorative audio must not interrupt physics. */
          }
        }
      }
      tick++;
      if (freestylePractice?.outcome && !freestylePractice.notified) {
        freestylePractice.notified = true;
        pause({ practiceComplete: true });
        return;
      }
      const freestyleResult = freestyle && runtime.snapshot().freestyle?.result;
      if (freestyleResult && lastResults?.mode !== 'freestyle') {
        lastResults = finishFreestyle(
          freestyleResult,
          `${track.id}:${VERSION}:${runtime.rulesId}:${ship.selected.id}:${ship.selected.version}`,
          trialStorage,
        );
        audio.event({
          type: 'player-race-complete',
          payload: { valid: lastResults.playerValid, position: 1 },
        });
        finishEvent();
        return;
      }
      if (interceptor && competition) {
        const target = racers.opponents.find(
          (opponent) => opponent.specification.id === missionBoss.id,
        );
        for (const event of interceptor.step(1 / 120, {
          targetDistance: target.state.distance,
          playerDistance: state.distance,
          playerLateral: state.lateral,
          targetLateral: target.state.lateral,
          playerBoost: !!control.boost,
          playerBoosting: !!state.boosting,
        })) {
          if (event.type === 'interceptor-fire')
            pendingMissionFire.push(event.payload);
          else {
            if (event.type === 'interceptor-wake-stop')
              combat.stopIon(missionBoss.id);
            emit(event);
          }
        }
        const status = interceptor.snapshot();
        if (status.result) {
          lastResults = {
            ...status.result,
            difficulty: raceDifficulty,
            shipId: state.shipId,
          };
          if (
            lastResults.won &&
            ['goliath', 'wraith', 'bulwark'].includes(missionBoss.id)
          )
            emit({
              type: 'interceptor-cue',
              payload: {
                bossId: missionBoss.id,
                cue: 'disable',
                elapsed: state.time,
              },
            });
          else
            audio.event({
              type: 'player-race-complete',
              payload: {
                valid: lastResults.won && lastResults.playerValid,
                position: lastResults.won ? 1 : 10,
              },
            });
          finishEvent();
          return;
        }
      }
      if (eliminator && competition) {
        const field = racers.snapshot({
          playerState: state,
          playerRace: race,
          playerPose: runtime.pose(1),
        });
        const rows = definition.event.finishAtCourseEnd
          ? field.standings.map((row) => {
              const progress =
                row.id === 'player'
                  ? race
                  : racers.opponents.find(
                      (opponent) => opponent.specification.id === row.id,
                    )?.race;
              return {
                ...row,
                // createRace validates checkpoint order and transfers, and
                // supplies the exact time of the terminal crossing.
                finishTime: qualifiedEliminatorFinishTime(progress),
              };
            })
          : field.standings;
        for (const event of eliminator.step(1 / 120, rows)) {
          if (event.type === 'eliminator-cut') {
            const rival = racers.opponents.find(
              (opponent) => opponent.specification.id === event.payload.id,
            );
            const position = rival?.runtime.pose(1)?.position?.toArray();
            eventPresentation?.trigger({
              ...event,
              payload: { ...event.payload, position },
            });
            if (rival) racers.setEliminated(event.payload.id);
          }
          emit(event);
        }
        const status = eliminator.snapshot();
        const warning = Math.ceil(status.nextCut - status.elapsed);
        if (
          !status.result &&
          warning > 0 &&
          warning <= 3 &&
          warning !== lastEliminationWarning
        ) {
          emit({ type: 'eliminator-warning', payload: { seconds: warning } });
        }
        lastEliminationWarning = warning;
        if (status.result) {
          lastResults = { ...status.result, difficulty: raceDifficulty };
          audio.event({
            type: 'player-race-complete',
            payload: {
              valid: lastResults.won && lastResults.playerValid,
              position: lastResults.playerPosition,
            },
          });
          finishEvent();
          return;
        }
      }
      const trialResult =
        !trial?.result && trial?.capture(trialPose(), 1 / 120);
      if (ghostSamples !== trial?.reference?.samples) {
        ghostSamples = trial?.reference?.samples;
        ghost.reset(ship.hull, ghostSamples);
      }
      if (trialResult) {
        lastResults = trial.result;
        finishEvent();
      }
    }
    // Capture once after feedback is drained. Classification owns a separate
    // worker world; it never swaps checkpoints into the visible simulation.
    const captureCupFinish = () =>
      captureSimulationCheckpoint({
        settings,
        state,
        race,
        runtime,
        racers,
        dynamics,
      });
    function persistCupResult(result) {
      if (!cupFinalResult) {
        cupFinalResult = {
          ...structuredClone(result),
          mode: 'cup',
          final: true,
        };
        cupClassifier?.dispose();
        cupClassifier = null;
        shipRun?.finish(cupFinalResult);
        // Saving scores and rewards cannot depend on remaining on this screen.
        onResults?.(cupFinalResult, { present: false });
      }
    }
    function advanceCupFinish() {
      if (!cupFinish) return;
      const now = performance.now();
      cupProgress = cupFinish.advance(
        cupFinishFrameAt === null ? 0 : (now - cupFinishFrameAt) / 1000,
      );
      cupFinishFrameAt = now;
    }
    function resetRacers(enabled = competition, fieldBuild) {
      dynamics?.reset();
      racers?.reset({
        playerState: state,
        playerRace: race,
        enabled,
        difficulty: raceDifficulty,
        singleLap,
        gridOrder: cupRace?.gridOrder ?? heatGrid,
        fieldBuild:
          enabled && !raceField
            ? (fieldBuild ??
              raceRivalBuild({
                build: playerBuild,
                rivals: rivalSetup,
                difficulty: raceDifficulty,
                seed: Math.floor(Math.random() * 0x100000000),
              }))
            : null,
      });
    }
    function drainMissionFire() {
      if (!interceptor || !competition || interceptor.snapshot().result) {
        pendingMissionFire.length = 0;
        return;
      }
      const target = racers.opponents.find(
        (opponent) => opponent.specification.id === missionBoss.id,
      );
      for (const command of pendingMissionFire.splice(0)) {
        if (command.source === missionBoss.id) {
          if (
            command.kind === 'lance' ||
            (command.kind === 'arc' && command.muzzle)
          ) {
            let fired;
            if (Number.isFinite(command.aimLane) && command.muzzle) {
              const physical = target.runtime.pose(1);
              const origin = new T.Vector3()
                .fromArray(command.muzzle)
                .applyQuaternion(physical.quaternion)
                .add(physical.position);
              const ahead = track.sample(state.distance);
              const destination = ahead.position
                .clone()
                .addScaledVector(ahead.right, command.aimLane)
                .addScaledVector(ahead.up, 1.8);
              const direction = destination.sub(origin).normalize();
              const quaternion = new T.Quaternion().setFromRotationMatrix(
                new T.Matrix4().lookAt(
                  new T.Vector3(),
                  direction.clone().negate(),
                  ahead.up,
                ),
              );
              const shot = {
                pose: { position: origin, quaternion },
                signature:
                  command.kind === 'arc'
                    ? 'wraith-scissor'
                    : missionBoss.id === 'bulwark'
                      ? 'bulwark-slab'
                      : 'goliath-pressure',
              };
              if (command.kind === 'arc' || missionBoss.id === 'bulwark') {
                const aimed = (
                  command.kind === 'arc' ? aimWraithScissors : aimBulwarkSlab
                )({
                  track,
                  bossPose: physical,
                  muzzle: command.muzzle,
                  player: state,
                  aimLane: command.aimLane,
                  sourceSpeed: target.state.speed,
                });
                shot.pose = {
                  position: aimed.position,
                  quaternion: aimed.quaternion,
                };
              }
              fired =
                command.kind === 'arc'
                  ? combat.fireArc(missionBoss.id, shot)
                  : combat.fireLance(missionBoss.id, shot);
            } else fired = combat.fireLance(missionBoss.id);
            if (fired)
              emit({
                type: 'interceptor-cue',
                payload: {
                  bossId: missionBoss.id,
                  cue: 'fire',
                  elapsed: state.time,
                  attackIndex: command.attackIndex,
                  shotIndex: command.shotIndex,
                },
              });
          } else
            combat.request(missionBoss.id, {
              type: 'pickup-activate',
              payload: {
                kind: command.kind,
                deviceId: `${missionBoss.id}-countermeasure`,
                ...(missionBoss.id === 'bulwark' && command.kind === 'ion'
                  ? { wakeMuzzle: [0, 0.15, -10.4] }
                  : {}),
                fraction: 0,
              },
            });
        } else {
          const source = racers.opponents.find(
            (opponent) => opponent.specification.id === command.source,
          );
          const gap = target.state.distance - source.state.distance;
          if (
            gap > 25 &&
            gap < 500 &&
            Math.abs(source.state.lateral - target.state.lateral) < 12 &&
            source.runtime.pose(1)?.grounded !== false
          )
            combat.fireLance(command.source);
        }
      }
    }
    function missionSnapshot() {
      if (!interceptor) return null;
      const snapshot = interceptor.snapshot();
      const target = racers.opponents.find(
        (opponent) => opponent.specification.id === missionBoss.id,
      );
      return {
        ...snapshot,
        targetDistance: target.state.distance,
        playerDistance: state.distance,
        gap: target.state.distance - state.distance,
        escapeProgress: Math.max(
          0,
          Math.min(1, target.state.distance / snapshot.escapeDistance),
        ),
      };
    }
    race = makeRace();
    resetRacers(false);
    resetRuntime('initialize');
    let initial = !import.meta.env?.VN_DESKTOP
      ? captureInitial(state, runtime, dynamics)
      : null;
    function sceneShip() {
      if (ship.group.parent !== scene) scene.add(ship.group);
    }
    function armCountdown(resuming = false) {
      countdownReady = false;
      mode = 'countdown';
      pausedCountdown = false;
      accumulator = 0;
      if (!resuming) countdown.begin();
      countdown.pause();
      ui.setMode(mode);
      ui.setCountdown(countdown.snapshot().step ?? 3, cupRace);
      void audio.unlock().catch(() => {});
      // Safari may leave resume() pending until another user gesture after a
      // long load/retry. Sound must not gate driving. The first rendered frame
      // still starts the clock, preserving every countdown light's full beat.
      countdownReady = true;
    }
    function cancelCountdown() {
      countdownReady = false;
      countdown.cancel();
      pausedCountdown = false;
      goUntil = 0;
      ui.setCountdown(null);
    }
    function start({ fromCampaign = false } = {}) {
      if (shipLoading || mode === 'countdown') return;
      if (mode === 'paused') {
        resume();
        return;
      }
      if (mode === 'fly') {
        leaveFly();
        return;
      }
      sceneShip();
      const newRun = mode === 'title' || mode === 'overview';
      if (newRun && playtest) {
        audio.unlock().catch(() => {});
        repeatPlaytest();
        return;
      }
      if (newRun) {
        campaignSpecial = fromCampaign;
        freestylePractice = null;
        sessionActive = true;
        onAttempt?.();
        ui.setFinish(null);
        ui.setResultsAvailable(false);
        raceDifficulty = settings.difficulty;
        timeTrial = false;
        competition = !freestyle && racingEnabled;
        scenario = 'staging';
        state = playerState(timeTrial);
        if (competition)
          Object.assign(
            state,
            raceField?.grid.player ??
              createRaceGrid(cupRace?.gridOrder ?? heatGrid).player,
          );
        prev = { ...state };
        race = makeRace();
        resetRacers();
        resetRuntime('fresh-lap');
        initial = !import.meta.env?.VN_DESKTOP
          ? captureInitial(state, runtime, dynamics)
          : null;
        tick = 0;
        inputLog.length = 0;
        events.length = 0;
        view.resetMetrics();
      }
      mode = 'racing';
      cameraMode = settings.cameraMode;
      accumulator = 0;
      rig.reset();
      audio.unlock().catch(() => {});
      input.clear();
      ui.setMode(mode);
      if (newRun) armCountdown();
      if (
        !import.meta.env?.VN_DESKTOP &&
        newRun &&
        developerSetup &&
        parameters.get('finish') === '1'
      )
        api.devSetup({ finish: true, place: parameters.get('place') ?? 1 });
      // Review links still enter through the real start button/audio gesture.
      // Normal launch and fresh-lap actions retain the complete circuit.
      if (
        !import.meta.env?.VN_DESKTOP &&
        newRun &&
        signatureReview &&
        track.scenarios['signature-entry']
      ) {
        window.__VN.loadScenario('signature-entry', 47219);
      }
    }
    function pause({ practiceComplete = false } = {}) {
      if (online) {
        input.clear();
        return;
      }
      if (practiceComplete) audio.finishPracticeFeedback();
      else audio.cancelFeedbackTail();
      if (!['racing', 'countdown'].includes(mode)) return;
      shipRun?.flush();
      pausedCountdown = mode === 'countdown';
      if (pausedCountdown) {
        countdown.pause();
      }
      lessonHint?.reset();
      mode = 'paused';
      cupFinishFrameAt = null;
      ui.setFinish(null);
      accumulator = 0;
      input.clear();
      ui.setMode(mode);
    }
    function resume() {
      audio.cancelFeedbackTail();
      flyCamera?.leave();
      if (pausedCountdown) {
        armCountdown(true);
        input.clear();
        return;
      }
      mode = 'racing';
      accumulator = 0;
      if (cupFinish) cupFinishFrameAt = performance.now();
      input.clear();
      ui.setMode(mode);
      if (finishAt !== null && !resultsDismissed) ui.setFinish(lastResults);
      audio.unlock().catch(() => {});
    }
    function restart(
      compete = competition,
      withCountdown = false,
      trialMode = timeTrial,
      { fieldBuild, difficulty } = {},
    ) {
      if (shipLoading) return;
      lesson?.reset();
      if (cupRace) onCupRetry?.();
      if (track.closed === false && race?.complete) {
        const results = racers?.snapshot({
          playerState: state,
          playerRace: race,
          playerPose: runtime.pose(1),
        }).results;
        if (results) lastResults = structuredClone(results);
      }
      flyCamera?.leave();
      sessionActive = true;
      onAttempt?.();
      ui.setFinish(null);
      ui.setResultsAvailable(false);
      cancelCountdown();
      scenario = 'staging';
      testLaunch = null;
      sceneShip();
      timeTrial = Boolean(trialMode);
      if (timeTrial || cupRace) seed = 7;
      competition = !freestyle && !timeTrial && racingEnabled && compete;
      if (withCountdown)
        raceDifficulty =
          cupRace?.difficulty ?? difficulty ?? settings.difficulty;
      state = playerState(timeTrial);
      if (competition)
        Object.assign(
          state,
          raceField?.grid.player ??
            createRaceGrid(cupRace?.gridOrder ?? heatGrid).player,
        );
      prev = { ...state };
      race = makeRace();
      resetRacers(competition, fieldBuild);
      resetRuntime('fresh-lap');
      initial = !import.meta.env?.VN_DESKTOP
        ? captureInitial(state, runtime, dynamics)
        : null;
      mode = 'racing';
      cameraMode = settings.cameraMode;
      accumulator = 0;
      tick = 0;
      input.clear();
      inputLog.length = 0;
      events.length = 0;
      rig.reset();
      view.resetMetrics();
      ui.setMode(mode);
      if (withCountdown) armCountdown();
      if (
        !import.meta.env?.VN_DESKTOP &&
        developerSetup &&
        parameters.get('finish') === '1'
      )
        api.devSetup({ finish: true, place: parameters.get('place') ?? 1 });
    }
    function practiceFreestyleTransfer(id) {
      if (!freestyle || !access.developer || shipLoading) return false;
      const index = track.jumps.findIndex((jump) => jump.id === id);
      if (index < 0) return false;
      const jump = track.jumps[index];
      const scenarioId = jump.approachScenario ?? `jump${index + 1}-approach`;
      const approach = track.scenarios[scenarioId];
      if (!approach) return false;
      restart(false, false, false);
      freestylePractice = {
        id,
        label: jump.label,
        outcome: null,
        notified: false,
      };
      scenario = scenarioId;
      Object.assign(state, approach);
      race = makeRace();
      race.placeScenario(state.distance);
      resetRuntime('freestyle-practice');
      initial = !import.meta.env?.VN_DESKTOP
        ? captureInitial(state, runtime, dynamics)
        : null;
      prev = { ...state };
      input.clear();
      rig.reset();
      ui.setMode(mode);
      audio.unlock().catch(() => {});
      return true;
    }
    function startFreestyleRun() {
      if (!freestyle || !access.developer || shipLoading) return;
      freestylePractice = null;
      restart(false, true, false);
      audio.unlock().catch(() => {});
    }
    function retrySession() {
      if (editorTestRequest) return startEditorTest(editorTestRequest);
      if (freestylePractice)
        return practiceFreestyleTransfer(freestylePractice.id);
      return playtest ? repeatPlaytest() : restart(competition, true);
    }
    // A release-build workshop capability, deliberately limited to this loaded
    // custom document and bundled stock speed/reserve choices. It does not use
    // developer scenario injection or alter the shared vehicle/flight rules.
    function startEditorTest(request = {}) {
      if (!editorTestTools || shipLoading) return false;
      const plan = editorTestTools.resolveEditorTestStart(
        customCourse,
        request,
        {
          shipId: ship.selected.id,
          track,
        },
      );
      editorTestRequest = plan.request;
      cupRace = null;
      restart(false, false, false);
      state = { ...playerState(true), ...plan.state };
      scenario = `editor-${plan.kind}`;
      race = makeRace();
      race.placeScenario(state.distance);
      resetRuntime('scenario');
      editorTestRecorder.begin(plan);
      initial = !import.meta.env?.VN_DESKTOP
        ? captureInitial(state, runtime, dynamics)
        : null;
      prev = { ...state };
      input.clear();
      rig.reset();
      last = 0;
      audio.unlock().catch(() => {});
      return plan;
    }
    function repeatPlaytest() {
      window.__VN.loadScenario(selectedPlaytestCase.scenario, 7);
    }
    function selectPlaytestCase(id) {
      const selected = playtestCases.find((entry) => entry.id === id);
      if (
        !selected ||
        !(
          Object.hasOwn(runtime.scenarios ?? {}, selected.scenario) ||
          Object.hasOwn(track.scenarios ?? {}, selected.scenario)
        )
      )
        throw new Error('Unknown playtest case');
      selectedPlaytestCase = selected;
      const url = new URL(location.href);
      url.searchParams.set('case', id);
      history.replaceState(history.state, '', url);
      ui.setPlaytestCase(id);
    }
    function resetPlaytestCase(id = selectedPlaytestCase.id) {
      if (!active || !window.__VN.ready || shipLoading)
        throw new Error('Wait for the playtest to be ready');
      selectPlaytestCase(id);
      repeatPlaytest();
      pause();
    }
    function recover() {
      if (mode !== 'racing') return;
      if (track.closed === false && race.complete)
        return restart(competition, true);
      const recoveryEvents = recoverSession({ state, runtime, race });
      input.resetSteering();
      state.resetCount++;
      resetRuntime('manual-recover');
      prev = { ...state };
      rig.reset();
      recoveryEvents.forEach(emit);
      emit({ type: 'recover', payload: { distance: state.distance } });
    }
    function home() {
      if (mode === 'fly') leaveFly();
      if (sessionActive) {
        rewardToasts.dismiss();
        pause();
        input.clear();
        onHome?.();
        return;
      }
      prepareSession();
      onHome?.();
    }
    // Only an explicit Start replaces a retained run. Menu navigation never
    // resets vehicle/rival clocks, recording, or the loaded world's resources.
    function prepareSession() {
      const results = racers?.snapshot({
        playerState: state,
        playerRace: race,
        playerPose: runtime.pose(1),
      }).results;
      if (results) lastResults = structuredClone(results);
      cancelCountdown();
      flyCamera?.leave();
      sessionActive = false;
      singleLap = false;
      campaignSpecial = false;
      heatGrid = undefined;
      lessonHint?.reset();
      lesson = null;
      ui.setFinish(null);
      ui.setResultsAvailable(false);
      sceneShip();
      mode = 'title';
      scenario = 'staging';
      state = playerState(timeTrial);
      competition = false;
      cupRace = null;
      timeTrial = false;
      race = makeRace();
      resetRacers(false);
      resetRuntime('home');
      initial = !import.meta.env?.VN_DESKTOP
        ? captureInitial(state, runtime, dynamics)
        : null;
      tick = 0;
      accumulator = 0;
      inputLog.length = 0;
      events.length = 0;
      prev = { ...state };
      cameraMode = settings.cameraMode;
      input.clear();
      rig.reset();
      ui.setMode(mode);
    }
    function showResults() {
      if (!lastResults) return;
      if (mode === 'fly') leaveFly();
      mode = 'results';
      resultsDismissed = false;
      ui.setFinish(null);
      input.clear();
      ui.setMode(mode);
      onResults?.(lastResults);
    }
    // A player changing the view must leave the countdown, pause state and
    // focus intact. The developer setCamera action also starts driving.
    function changeDrivingCamera(preset) {
      if (cameraMode === preset) return;
      cameraMode = preset;
      rig.reset();
    }
    function setCamera(preset) {
      if (preset === 'fly') {
        toggleFly();
        return;
      }
      flyCamera?.leave();
      cancelCountdown();
      sceneShip();
      cameraMode = preset;
      mode = 'racing';
      rig.reset();
      ui.setMode(mode);
    }
    function overview(preset = 'perspective') {
      if (!reviewCamera) return;
      flyCamera?.leave();
      sceneShip();
      reviewCamera.select(preset);
      mode = 'overview';
      accumulator = 0;
      input.clear();
      rig.reset();
      ui.setMode(mode);
    }
    let flyReturnMode = 'title';
    function toggleFly() {
      if (
        suspended ||
        !flyCamera ||
        mode === 'results' ||
        (finishAt !== null && !resultsDismissed)
      )
        return;
      if (mode === 'fly') {
        leaveFly();
        return;
      }
      flyReturnMode = mode;
      if (mode === 'countdown') {
        countdown.pause();
      }
      sceneShip();
      flyCamera.enter();
      mode = 'fly';
      accumulator = 0;
      input.clear();
      ui.setMode(mode);
    }
    function leaveFly() {
      if (mode !== 'fly') return;
      flyCamera.leave();
      mode = flyReturnMode;
      accumulator = 0;
      input.clear();
      rig.reset();
      ui.setMode(mode);
      if (mode === 'countdown') armCountdown(true);
    }
    async function selectShip(id, tier, paint) {
      if (shipLoading || !['title', 'overview'].includes(mode)) return false;
      const next = getShip(id);
      if (next.id === ship.selected.id) {
        const selected = await ship.select(id, undefined, tier, paint);
        if (selected) pilotCabin.setAppearance(paint);
        return selected;
      }
      shipLoading = true;
      input.clear();
      let pendingCabin;
      try {
        // Load the cabin before replacing the chassis. If either fails the
        // existing pair remains selectable and the same request can retry.
        pendingCabin = await loadCockpit(next, cityReflection);
        if (
          !active ||
          !(await ship.select(id, pendingCabin.fitHull, tier, paint)) ||
          !active
        )
          return false;
        pendingCabin.setAppearance(paint);
        view.setCabin(pendingCabin);
        pilotCabin = pendingCabin;
        pendingCabin = null;
        shipBounds.min.fromArray(ship.group.userData.bounds.min);
        shipBounds.max.fromArray(ship.group.userData.bounds.max);
        rig = createCameraRig(camera, definition.camera, shipBounds);
        ship.group.traverse((object) => {
          for (const material of Array.isArray(object.material)
            ? object.material
            : [object.material])
            if (material?.isMeshStandardMaterial)
              material.envMap = cityReflection;
        });
        scenario = 'staging';
        state = playerState(timeTrial);
        prev = { ...state };
        competition = false;
        race = makeRace();
        resetRacers(false);
        resetRuntime('ship-change');
        initial = !import.meta.env?.VN_DESKTOP
          ? captureInitial(state, runtime, dynamics)
          : null;
        tick = 0;
        accumulator = 0;
        inputLog.length = 0;
        events.length = 0;
        saveShipSelection(ship.selected.id);
        view.apply();
        view.warmCabin();
        await graphics.compile(ship.group.parent ?? scene, camera);
        return true;
      } catch {
        return false;
      } finally {
        pendingCabin?.dispose();
        shipLoading = false;
      }
    }
    const ui = lifetime.own(
      createUI(
        host,
        {
          start,
          practice() {
            if (shipLoading) return;
            if (playtest) repeatPlaytest();
            else restart(false, true, false);
            audio.unlock().catch(() => {});
          },
          pause: () => (online ? online.menu() : pause()),
          resume,
          restart: retrySession,
          ...(!import.meta.env?.VN_DESKTOP
            ? {
                repeatPlaytest: () => repeatPlaytest(),
                selectPlaytestCase(id) {
                  if (mode === 'paused') resetPlaytestCase(id);
                  else selectPlaytestCase(id);
                },
              }
            : {}),
          home,
          openTunes: onTunes
            ? () => {
                pause();
                input.clear();
                onTunes();
              }
            : null,
          openSettings() {
            pause();
            input.clear();
            onSettings?.();
          },
          results: showResults,
          circuit: onCircuit,
          camera: setCamera,
          selectShip,
          ...(!import.meta.env?.VN_DESKTOP
            ? {
                overview,
                leaveFly,
                artPassURL: () =>
                  artPassURL(location.href, metadata.id, flyCamera.getView()),
              }
            : {}),
          settings: (changes = settings) => {
            saveSettings(changes);
          },
          difficulty(value) {
            if (
              !['title', 'overview', 'paused'].includes(mode) ||
              !['easy', 'medium', 'hard'].includes(value)
            )
              return;
            settings.difficulty = value;
            saveSettings(settings);
          },
        },
        settings,
        track,
        {
          metadata,
          racing: racingEnabled,
          playtest,
          playtestCase: selectedPlaytestCase?.id,
        },
      ),
    );
    if (eliminator)
      eventPresentation = lifetime.own(
        createEliminatorPresentation({
          host: ui.root,
          scene,
          finishAtCourseEnd: definition.event.finishAtCourseEnd === true,
        }),
      );
    if (interceptor)
      eventPresentation = lifetime.own(
        createInterceptorPresentation({ host: ui.root }),
      );
    let appliedQuality = settings.quality,
      appliedMotion = settings.reducedMotion;
    lifetime.defer(
      subscribeSettings((next) => {
        const graphicsChanged =
          next.quality !== appliedQuality ||
          next.reducedMotion !== appliedMotion;
        if (next.cameraMode !== settings.cameraMode)
          changeDrivingCamera(next.cameraMode);
        if (
          next.reducedMotion !== appliedMotion &&
          (cameraMode === 'cockpit' || readRuntimeFrame(runtime)?.cameraOrbit)
        )
          rig.reset();
        Object.assign(settings, next);
        if (graphicsChanged) {
          view.apply();
          appliedQuality = next.quality;
          appliedMotion = next.reducedMotion;
        }
        ui.syncSettings(settings);
      }),
    );
    const setUIMode = ui.setMode.bind(ui);
    ui.setMode = (value) => {
      setUIMode(value);
      onMode(value);
    };
    const input = lifetime.own(
      createInput(
        (command) => {
          if (suspended || mode === 'results' || mode === 'fly') return;
          if (online && ['pause', 'restart', 'start'].includes(command)) {
            if (command === 'pause') online.menu();
            return;
          }
          if (finishAt !== null && !resultsDismissed && command !== 'pause')
            return;
          if (
            (timeTrial || freestyle || eliminator || interceptor) &&
            command === 'restart'
          ) {
            if (freestylePractice)
              practiceFreestyleTransfer(freestylePractice.id);
            else restart(!!eliminator || !!interceptor, true, timeTrial);
            return;
          }
          if (command === 'pause') {
            if (mode === 'paused') resume();
            else if (mode === 'racing' || mode === 'countdown') pause();
            else home();
          }
          if (command === 'restart') {
            if (
              editorTestRequest &&
              ['racing', 'paused', 'countdown'].includes(mode)
            )
              startEditorTest(editorTestRequest);
            else if (
              playtest &&
              ['racing', 'paused', 'countdown'].includes(mode)
            )
              repeatPlaytest();
            else recover();
          }
          if (command === 'start') {
            if (mode === 'paused') resume();
            else if (mode !== 'racing') start();
          }
          if (command === 'camera') {
            changeDrivingCamera(nextDrivingCamera(cameraMode));
            saveSettings({ cameraMode });
          }
        },
        pause,
        () => settings,
        { freestyle },
      ),
    );
    input.bindTouch(ui.root);
    const equipmentPresentation = lifetime.own(
      freestyle
        ? { update() {}, reset() {}, dispose() {} }
        : createEquipmentPresentation({
            host,
            airframe: ship.airframe,
            activate: (slot, held) => {
              if (held === false || (mode === 'racing' && !suspended))
                input.activateEquipment(slot, held);
            },
          }),
    );
    const equipmentEvents = [];
    if (runtime.observePresentation)
      lifetime.defer(
        runtime.observePresentation({
          events(batch) {
            equipmentEvents.push(...batch);
          },
          reset() {
            equipmentEvents.length = 0;
            equipmentPresentation.reset();
          },
        }),
      );
    const unlockDrivingAudio = () => {
      if (!suspended && ['racing', 'countdown'].includes(mode))
        void audio.unlock().catch(() => {});
    };
    for (const type of ['pointerdown', 'keydown'])
      window.addEventListener(type, unlockDrivingAudio, {
        signal: listeners.signal,
      });
    const flyCamera = !import.meta.env.VN_DESKTOP
      ? lifetime.own(
          (await import('./fly-camera.js')).createFlyCamera(
            camera,
            renderer.domElement,
            {
              toggle: toggleFly,
              exit: () => {
                if (!ui.closeFlySettings()) leaveFly();
              },
              settings: () => ui.toggleFlySettings(),
            },
          ),
        )
      : null;
    flyCamera?.bindControls(ui.root);
    renderer.domElement.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        // Boot failures unwind through createGame so the shell can retry.
        if (!api?.ready) return;
        pause();
        fail(
          new Error(
            'The graphics context was lost. Return to race setup and try again.',
          ),
        );
      },
      { signal: listeners.signal },
    );
    const localYaw = new T.Quaternion(),
      localRoll = new T.Quaternion(),
      wakeQuaternion = new T.Quaternion();
    const upAxis = new T.Vector3(0, 1, 0),
      forwardAxis = new T.Vector3(0, 0, 1),
      mapForward = new T.Vector3(),
      wakePosition = new T.Vector3();
    function pose(s, alpha = 1, feedback = {}) {
      const worldPose = runtime.pose?.(alpha);
      const activeRoad = track.forSurface?.(worldPose?.surfaceId) ?? track;
      const surface = activeRoad.sampleSurface?.(s.distance, s.lateral);
      const f = surface || activeRoad.sample(s.distance);
      ship.group.position
        .copy(f.position)
        .addScaledVector(f.right, surface ? 0 : s.lateral)
        .addScaledVector(f.up, 0.72 + surfaceHullClearance(surface, s.heading));
      ship.group.quaternion.copy(f.quaternion);
      localYaw.setFromAxisAngle(upAxis, s.heading);
      localRoll.setFromAxisAngle(forwardAxis, s.steer * 0.08);
      ship.group.quaternion.multiply(localYaw);
      if (worldPose) {
        ship.group.position.copy(worldPose.position);
        ship.group.quaternion.copy(worldPose.quaternion);
      }
      // Sample the driven path before the cosmetic steering roll and rattle.
      wakePosition.copy(ship.group.position);
      wakeQuaternion.copy(ship.group.quaternion);
      if (!worldPose || worldPose.steeringBank)
        ship.group.quaternion.multiply(localRoll);
      if (worldPose?.grounded !== false && feedback.hullHeave) {
        ship.group.translateY(feedback.hullHeave);
        ship.group.rotateX(feedback.hullPitch);
        ship.group.rotateZ(feedback.hullRoll);
      }
      ship.update({
        cockpit: camera.userData.cockpit,
        speed: s.speed,
        boost: s.boosting,
        steer: s.steer,
        time: s.time,
        energy: s.energy / 100,
        reducedMotion: settings.reducedMotion,
      });
      view.follow(ship.group.position);
      view.updateContact(
        activeRoad,
        s,
        worldPose && !worldPose.grounded
          ? () => 0
          : road.userData.surfaceCoverage,
      );
      return { worldPose, roadFrame: f };
    }
    function render(now) {
      if (!active) return;
      const elapsed = last ? (now - last) / 1000 : 1 / 60;
      const dt = Math.min(elapsed, 0.1);
      last = now;
      // The visible finish beat runs on presentation time, even on slow frames.
      if (!suspended && !document.hidden && mode === 'racing')
        advanceCupFinish();
      if (suspended) {
        rewardToasts.update(0, false);
        raf = requestAnimationFrame(render);
        return;
      }
      time += dt;
      const finishing = finishAt !== null && !resultsDismissed;
      // The GO frame can run the first tick with this sample. Discard queued
      // countdown taps before sampling so only equipment still held fires.
      if (mode === 'countdown') input.consumeEquipment();
      const sampledInput = input.sample(
        !suspended &&
          !online?.inMenu &&
          (mode === 'racing' || mode === 'countdown'),
      );
      const handling = vehicleHandling(state);
      const pace =
        getVehiclePace(state.shipId, track.pace, handling) ?? handling;
      audio.update(
        state,
        effectsVolume(settings),
        mode === 'racing' && !finishing,
        {
          pace,
          slide,
          drafting,
          countdown: mode === 'countdown',
          results: mode === 'results' || (mode === 'racing' && finishing),
          practiceComplete:
            mode === 'paused' && freestylePractice?.notified === true,
        },
      );
      rewardToasts.update(
        dt,
        !document.hidden && ['racing', 'results'].includes(mode),
      );
      if (mode === 'countdown') {
        const beat = online?.countdown();
        const step = online
          ? beat === onlineBeat
            ? null
            : beat
          : countdown.advance();
        onlineBeat = beat;
        stageSessionCountdown(
          { state, runtime, racers },
          online ? -(beat ?? 3) : -countdown.snapshot().remaining,
        );
        if (step !== null) {
          ui.setCountdown(step, cupRace);
          audio.event({
            type: step === 0 ? 'countdown-go' : 'countdown-beep',
            payload: { step, apex: cupRace?.cupId === 'apex' },
          });
          if (step === 0) {
            mode = 'racing';
            accumulator = 0;
            goUntil = now + 700;
            ui.setMode(mode);
          }
        }
      }
      if (goUntil && now >= goUntil) {
        ui.setCountdown(null);
        goUntil = 0;
      }
      if (
        (mode === 'racing' || mode === 'results') &&
        !(freestyle && lastResults?.mode === 'freestyle') &&
        !eliminator?.snapshot().result &&
        !interceptor?.snapshot().result
      ) {
        // Keep a bounded backlog when a contact-heavy tick outlasts the
        // frame budget. Rendering and input get a turn before more catch-up.
        const rate =
          lesson && mode === 'racing' && !finishing && !document.hidden
            ? lesson.rate
            : 1;
        accumulator = Math.min(0.1, accumulator + dt * rate);
        const control =
          mode === 'results' || finishing || online?.inMenu
            ? { throttle: 0, brake: 1, steer: 0, boost: false, airbrake: false }
            : sampledInput;
        const deadline = performance.now() + LIVE_SIMULATION_BUDGET_MS;
        while (accumulator >= 1 / 120) {
          accumulator -= 1 / 120;
          // Record the applied steering once per live tick. Replays already
          // contain that trajectory and enter advanceTick directly.
          advanceTick({
            ...control,
            steer: input.stepSteering(
              control.steer,
              1 / 120,
              control.airbrake && roadSteering,
            ),
          });
          input.consumeEquipment();
          if (accumulator >= 1 / 120 && performance.now() >= deadline) break;
        }
      }
      const alpha =
        mode === 'racing' || mode === 'results'
          ? Math.min(1, accumulator * 120)
          : 1;
      const s =
        mode === 'racing' || mode === 'results'
          ? {
              ...state,
              distance: T.MathUtils.lerp(prev.distance, state.distance, alpha),
              lateral: track.sampleSurface
                ? interpolateSurfaceLateral(track, prev, state, alpha)
                : T.MathUtils.lerp(prev.lateral, state.lateral, alpha),
              heading: T.MathUtils.lerp(prev.heading, state.heading, alpha),
              steer: T.MathUtils.lerp(prev.steer, state.steer, alpha),
            }
          : state;
      const cockpit =
        cameraMode === 'cockpit' &&
        !finishing &&
        (mode === 'racing' || mode === 'countdown' || mode === 'paused');
      if (camera.userData.cockpit !== cockpit) {
        camera.userData.cockpit = cockpit;
        ui.root.classList.toggle('cockpit', cockpit);
        rig.reset();
      }
      ship.group.visible = mode !== 'fly';
      const motionFeedback = readRuntimeFrame(runtime) ?? {};
      const catapulting = motionFeedback.vectorActive === true;
      const thermal = motionFeedback.motion ?? motionFeedback;
      // Use the same post-tick sample as the equipment strip and lesson.
      // Like slide, the audio mix reads it before the next simulation step.
      const equipment = runtime.equipment?.(
        mode === 'racing' && !suspended ? s : null,
      );
      drafting = !!equipment?.slots.some(
        (slot) => slot?.id === 'slipstream' && slot.active > 0,
      );
      let feedback = raceFeedback.update({
        state: s,
        mode,
        reducedMotion: settings.reducedMotion,
        catapulting,
        drafting,
        heat:
          thermal.heat !== undefined
            ? thermal.heat / 100
            : thermal.contactId
              ? 0.6
              : 0,
      });
      if (freestyle)
        feedback = withFreestyleCatchFeedback(
          feedback,
          motionFeedback.freestyle ?? motionFeedback.motion?.freestyle,
          { reducedMotion: settings.reducedMotion, mode },
        );
      else
        feedback = withLandingFeedback(feedback, landingFeedback.read(), {
          reducedMotion: settings.reducedMotion,
          mode,
        });
      camera.clearViewOffset();
      const { worldPose, roadFrame } = pose(s, alpha, feedback);
      // The cockpit sits in the rendered hull. Keep its eye on the driving
      // pose in reduced motion, while external views still see the wipeout.
      const visualYaw = motionFeedback.visualYaw;
      if (visualYaw && (!cockpit || !settings.reducedMotion))
        ship.group.rotateY(visualYaw);
      {
        const reviewing = mode === 'overview' || (blockout && mode === 'title');
        if (mode === 'fly') {
          flyCamera.update(dt);
          view.follow(camera.position);
        } else if (reviewCamera && reviewing) {
          reviewCamera.update();
        } else if (mode === 'title') {
          const f = track.sample(0);
          camera.position
            .copy(f.position)
            .addScaledVector(f.right, -13)
            .addScaledVector(f.up, 6.1)
            .addScaledVector(f.tangent, -18);
          camera.up.copy(f.up);
          camera.fov = 55;
          camera.setViewOffset(
            innerWidth,
            innerHeight,
            -innerWidth * 0.16,
            0,
            innerWidth,
            innerHeight,
          );
          camera.lookAt(
            ship.group.position.clone().addScaledVector(f.tangent, 5),
          );
          camera.updateProjectionMatrix();
        } else if (
          mode === 'results' &&
          ['wraith', 'bulwark'].includes(missionBoss?.id) &&
          interceptor.snapshot().result
        ) {
          // A long-range takedown still deserves a readable view of the actual
          // target. Only the camera cuts; the recorded pursuit stays untouched.
          const target = racers.opponents.find(
            (r) => r.specification.id === missionBoss.id,
          );
          const body = target.runtime.pose(1);
          const up = new T.Vector3(0, 1, 0).applyQuaternion(body.quaternion);
          const forward = new T.Vector3(0, 0, 1).applyQuaternion(
            body.quaternion,
          );
          const right = new T.Vector3(1, 0, 0).applyQuaternion(body.quaternion);
          camera.position
            .copy(body.position)
            .addScaledVector(forward, -26)
            .addScaledVector(up, 6)
            .addScaledVector(right, -6);
          camera.up.copy(up);
          camera.fov = 55;
          camera.lookAt(body.position.clone().addScaledVector(up, 1));
          view.follow(body.position);
        } else
          rig.update(track, s, dt, {
            mode: !cockpit && cameraMode === 'cockpit' ? 'chase' : cameraMode,
            reducedMotion: settings.reducedMotion,
            time,
            worldPose,
            roadFrame,
            catapulting,
            subject: ship.group,
            cameraOrbit: motionFeedback.cameraOrbit,
            gridReveal:
              mode === 'countdown' && cupRace?.cupId === 'apex'
                ? T.MathUtils.smoothstep(
                    countdown.snapshot().remaining,
                    0.85,
                    3,
                  )
                : 0,
            paused: mode === 'paused',
            feedback,
            finish: finishing
              ? T.MathUtils.smoothstep(state.time - finishAt, 0, 1.8)
              : 0,
          });
        // Keep the target hull in the clear part of the results composition.
        // This is projection only: results and earned progress remain immediate.
        if (mode === 'results' && interceptor?.snapshot().result) {
          camera.setViewOffset(
            innerWidth,
            innerHeight,
            innerWidth * 0.2,
            0,
            innerWidth,
            innerHeight,
          );
          camera.updateProjectionMatrix();
        }
      }
      const frame = {
        state: s,
        boostSpeed: pace.boostSpeed,
        cockpit,
        pilotOffset: rig.pilotOffset,
        dt:
          mode === 'racing' ||
          (mode === 'results' && !freestyle && !eliminator && !interceptor)
            ? dt
            : 0,
        presentationDt: mode === 'results' ? dt : 0,
        time: s.time,
        mode,
        camera,
        settings,
        ship,
        motion: motionFeedback,
        ...(landingFeedback ? { landing: landingFeedback.read() } : {}),
        eliminator: competition ? eliminator?.snapshot() : null,
        interceptor: competition ? missionSnapshot() : null,
        gamepad: input.usingGamepad,
        touch: input.usingTouch,
        ...(freestyle
          ? { freestylePractice: structuredClone(freestylePractice) }
          : {}),
        reviewing: mode === 'overview' || (blockout && mode === 'title'),
      };
      audio.setImmersion(
        definition.audio?.immersion?.({ ...frame, track }) ?? 0,
      );
      runtime.update?.(frame);
      audio.setEnvironment(frame);
      landingVfx?.update(frame);
      eventPresentation?.update(frame);
      if (
        lesson &&
        !lesson.finished &&
        mode === 'racing' &&
        !finishing &&
        !document.hidden
      )
        lesson.update(elapsed, {
          state,
          input: sampledInput,
          equipment,
          grounded: runtime.pose(1)?.grounded !== false,
          opponents: racers.opponents,
          emitters: combat.view().emitters,
        });
      equipmentPresentation.update({
        equipment,
        cockpit,
        pose: runtime.pose(alpha),
        mode,
        suspended,
        gamepad: frame.gamepad,
        touch: frame.touch,
        reducedMotion: settings.reducedMotion,
        settings,
        events: equipmentEvents.splice(0),
        motion: {
          airborne: runtime.pose(alpha)?.grounded === false,
          lateralSpeed: s.lateralSpeed,
          speed: s.speed,
          reserve: s.energy,
        },
      });
      frame.rivals = racerPresentation?.update({
        alpha,
        mode,
        settings,
        interceptor: frame.interceptor,
        cameraPosition: camera.position,
      });
      interceptorEffects?.update(frame);
      const airborne = worldPose?.grounded === false;
      const glideBoost = catapulting
        ? 1
        : (feedback.boost ?? Number(s.boosting));
      airflow?.update(
        mode === 'racing' &&
          !settings.reducedMotion &&
          !worldPose?.recovering &&
          (cameraMode === 'chase' || cockpit),
        s.speed,
        feedback,
        catapulting,
      );
      view.setRacingFeedback?.({
        mode,
        speed: s.speed,
        boosting: s.boosting,
        catapulting,
        enabled: racingEnabled,
        feedback,
        subjectPosition: ship.group.position,
        time: s.time,
      });
      effects.update(mode === 'racing' || mode === 'results' ? dt : 0, {
        visible: mode !== 'fly',
      });
      ghost.update(
        trial?.snapshot().elapsed ?? 0,
        timeTrial && ['racing', 'paused', 'countdown'].includes(mode),
        ship.group.position,
      );
      world.update(frame);
      lessonHint?.update(frame);
      const wakeActive = mode === 'racing' || mode === 'paused';
      const wakeTime = T.MathUtils.lerp(prev.time, state.time, alpha);
      glideWake?.update({
        active:
          wakeActive &&
          !worldPose?.recovering &&
          worldPose?.wakeVisibility !== 0,
        visibility: worldPose?.wakeVisibility,
        paused: mode === 'paused',
        time: wakeTime,
        resetCount: s.resetCount,
        position: airborne ? ship.group.position : wakePosition,
        quaternion: airborne ? ship.group.quaternion : wakeQuaternion,
        bounds: ship.group.userData.bounds,
        accent: ship.liveryAccent,
        speed: s.speed,
        boost: glideBoost,
        slide,
        reducedMotion: settings.reducedMotion,
      });
      finishMarker?.update();
      view.render(now);
      ui.updateDevTools(now, renderer.info.render);
      world.afterRender(frame);
      for (const event of view.drainStormEvents()) audio.event(event);
      const standings = racers?.snapshot({
        playerState: state,
        playerRace: race,
        playerPose: runtime.pose(1),
      });
      // The HUD updates before the finish banner, including on the crossing
      // frame. Keep its standalone sprint buttons from stealing focus.
      const usesEventResults = Boolean(
        freestyle || eliminator || interceptor || timeTrial,
      );
      const eventResultsPending =
        usesEventResults && finishAt !== null && !resultsDismissed;
      const raceResultsPending =
        !online &&
        onResults &&
        !usesEventResults &&
        !playtest &&
        !resultsDismissed &&
        (competition || singleLap || track.closed === false) &&
        standings?.playerFinished;
      ui.update(state, race, motionFeedback, {
        boostSpeed: frame.boostSpeed,
        practice: definition.practiceSectionsUntimed && scenario !== 'staging',
        competition: standings,
        resultsPending: raceResultsPending || eventResultsPending,
        mapPosition: ship.group.position,
        mapForward: mapForward
          .copy(forwardAxis)
          .applyQuaternion(visualYaw ? wakeQuaternion : ship.group.quaternion),
        lastResults,
        gamepad: input.usingGamepad,
        trial: trial?.snapshot(),
        cup: cupRace,
        campaignHeat: singleLap || campaignSpecial,
        freestylePractice,
      });
      if (mode === 'racing' && eventResultsPending && !rewardToasts.pending)
        showResults();
      if (raceResultsPending) {
        // The field already returns an isolated result snapshot. Carry the ship
        // into award settlement so the front end can reuse it at results reveal.
        const liveResults = { ...standings.results, shipId: state.shipId };
        lastResults = cupRace
          ? cupFinalResult && !rewardToasts.pending
            ? cupFinalResult
            : { ...liveResults, mode: 'cup', final: false }
          : liveResults;
        if (finishAt === null) {
          finishAt = state.time;
          ui.setFinish(lastResults);
          if (cupRace) {
            accumulator = 0;
            input.clear();
            cupFinish = createCupFinish({
              resolve: () => cupClassifier.resolve(captureCupFinish()),
              onComplete: persistCupResult,
              onError: fail,
            });
            advanceCupFinish();
          } else shipRun?.finish(lastResults);
          onResults(lastResults, { present: false });
        }
        const finalCupRace = cupRace?.eventIndex === cupRace?.eventCount - 1;
        // Let the regular results actions appear on time during a long
        // finish cue. Keep an already visible toast over the same scene.
        if (
          mode === 'racing' &&
          (!rewardToasts.pending || (!cupRace && rewardToasts.waiting)) &&
          (cupRace
            ? cupProgress?.ready && (!finalCupRace || cupFinalResult)
            : state.time - finishAt >= 2.4)
        ) {
          mode = 'results';
          ui.setFinish(null);
          input.clear();
          ui.setMode(mode);
        }
        if (mode === 'results') onResults(lastResults);
      }
      if (mode === 'countdown' && countdownReady) {
        countdownReady = false;
        countdown.resume();
      }
      raf = requestAnimationFrame(render);
    }
    const developerSetup =
      !import.meta.env?.VN_DESKTOP && ['1', '2'].includes(parameters.get('dev'))
        ? (await import('../progression/developer-runtime.js'))
            .setupDeveloperRace
        : null;
    api = {
      ready: false,
      ...(!import.meta.env?.VN_DESKTOP && online
        ? {
            network: () => ({
              tick,
              latest: online.tick,
              me: online.me,
              green: online.green,
              distance: state.distance,
              opponents: racers.opponents.map((p) => p.state.distance),
            }),
          }
        : {}),
      ...(!import.meta.env?.VN_DESKTOP && developerSetup
        ? {
            devSetup(options = {}) {
              if (!sessionActive)
                throw new Error(
                  'Start a session before using developer setup.',
                );
              cancelCountdown();
              // A seeded finish or arbitrary initial velocity is not a drive.
              shipRun = null;
              developerSetup(
                { track, state, race, runtime, racers, timeTrial, singleLap },
                options,
              );
              resetMotionFeedback();
              audio.resetEnvironment();
              prev = { ...state };
              initial = captureInitial(state, runtime, dynamics);
              input.clear();
              accumulator = 0;
              mode = 'racing';
              rig.reset();
              ui.setMode(mode);
              return api.getSnapshot();
            },
          }
        : {}),
      version: VERSION,
      ...(!import.meta.env?.VN_DESKTOP && playtest
        ? {
            test: {
              cases: playtestCases.map((entry) => ({ ...entry })),
              targets: structuredClone(collisionWorld?.targets ?? []),
              jumps: structuredClone(track.jumps ?? []),
              solids() {
                const solids = [];
                for (const [owner, group] of [
                  ['road', road],
                  ['environment', environment],
                ]) {
                  group.updateWorldMatrix(true, true);
                  group.traverse((object) => {
                    if (!object.isMesh || !object.geometry?.attributes.position)
                      return;
                    object.geometry.computeBoundingBox();
                    const local = object.geometry.boundingBox;
                    for (
                      let index = 0;
                      index < (object.isInstancedMesh ? object.count : 1);
                      index++
                    ) {
                      const matrix = object.matrixWorld.clone();
                      if (object.isInstancedMesh) {
                        const instance = new T.Matrix4();
                        object.getMatrixAt(index, instance);
                        matrix.multiply(instance);
                      }
                      const bounds = local.clone().applyMatrix4(matrix);
                      const size = bounds.getSize(new T.Vector3());
                      if (Math.max(...size.toArray()) < 3) continue;
                      solids.push({
                        owner,
                        name: object.name || object.parent?.name || '',
                        index,
                        drivingSurface: !!object.userData.drivingSurface,
                        min: bounds.min.toArray(),
                        max: bounds.max.toArray(),
                      });
                    }
                  });
                }
                return solids;
              },
              frame(distance, lateral) {
                if (!Number.isFinite(distance))
                  throw new Error('Frame distance must be finite');
                if (lateral !== undefined && !Number.isFinite(lateral))
                  throw new Error('Frame lateral must be finite');
                const frame =
                  (lateral !== undefined &&
                    track.sampleSurface?.(distance, lateral)) ||
                  track.sample(distance);
                return Object.fromEntries(
                  ['position', 'right', 'up', 'tangent', 'quaternion'].map(
                    (key) => [key, frame[key].toArray()],
                  ),
                );
              },
              ...(runtime.launch
                ? {
                    launch(setup) {
                      if (
                        !active ||
                        !window.__VN.ready ||
                        shipLoading ||
                        mode !== 'paused' ||
                        pausedCountdown ||
                        tick !== 0
                      )
                        throw new Error(
                          'Reset a playtest case before launching',
                        );
                      runtime.launch(state, setup);
                      testLaunch = structuredClone(setup);
                      initial = !import.meta.env?.VN_DESKTOP
                        ? captureInitial(state, runtime, dynamics)
                        : null;
                      prev = { ...state };
                      rig.reset();
                      pose(state, 1);
                      return this.getState();
                    },
                  }
                : {}),
              reset(id) {
                resetPlaytestCase(id);
                return this.getState();
              },
              step(ticks, controls = {}) {
                if (
                  !active ||
                  !window.__VN.ready ||
                  shipLoading ||
                  mode !== 'paused' ||
                  pausedCountdown
                )
                  throw new Error('Reset a playtest case before stepping');
                if (!Number.isInteger(ticks) || ticks < 1 || ticks > 600)
                  throw new Error('Step requires 1–600 fixed ticks');
                if (
                  !controls ||
                  typeof controls !== 'object' ||
                  Array.isArray(controls)
                )
                  throw new Error('Invalid playtest controls');
                const control = {
                  throttle: controls.throttle ?? 0,
                  brake: controls.brake ?? 0,
                  steer: controls.steer ?? 0,
                  boost: controls.boost ?? false,
                  airbrake: controls.airbrake ?? false,
                };
                if (
                  !['throttle', 'brake'].every(
                    (key) =>
                      Number.isFinite(control[key]) &&
                      control[key] >= 0 &&
                      control[key] <= 1,
                  ) ||
                  !Number.isFinite(control.steer) ||
                  Math.abs(control.steer) > 1 ||
                  typeof control.boost !== 'boolean' ||
                  typeof control.airbrake !== 'boolean'
                )
                  throw new Error('Invalid playtest controls');
                for (let i = 0; i < ticks; i++) advanceTick(control);
                prev = { ...state };
                pose(state, 1);
                return this.getState();
              },
              getState() {
                return {
                  version: VERSION,
                  runtime: runtimeIdentity(runtime),
                  build: timeTrial ? null : buildIdentity(playerBuild),
                  case: selectedPlaytestCase.id,
                  scenario,
                  mode,
                  tick,
                  vehicle: { ...state },
                  motion: runtime.snapshot(),
                  events: structuredClone(events),
                  errors: [...errors],
                };
              },
            },
          }
        : {}),
      ...(!import.meta.env?.VN_DESKTOP
        ? {
            /**
             * Load a deterministic internal verification scenario.
             * @deprecated Remove after all levels are merged. Keep using this API while
             * level development or its verification depends on scenario loading.
             */
            loadScenario(name = 'staging', newSeed = 7) {
              if (shipLoading)
                throw new Error('Wait for ship loading to finish');
              restart(false, false, false);
              scenario = name;
              seed = newSeed;
              const source =
                runtime.scenarios?.[name]?.state ||
                track.scenarios?.[name] ||
                {};
              Object.assign(state, source);
              if (name === 'impact') {
                state.lateral = -track.width / 2 + 2.3;
                state.speed = 85;
              }
              resetRuntime('scenario');
              initial = !import.meta.env?.VN_DESKTOP
                ? captureInitial(state, runtime, dynamics)
                : null;
              prev = { ...state };
              race.placeScenario(state.distance);
              rig.reset();
              view.resetMetrics();
              return this.getSnapshot();
            },
            setCamera,
            overview,
            fly: toggleFly,
            setFlyView(view = {}) {
              if (mode !== 'fly') toggleFly();
              if (mode !== 'fly') return false;
              flyCamera.setView(view);
              return true;
            },
            getArtPassURL: () =>
              artPassURL(location.href, metadata.id, flyCamera.getView()),
            openDevTools() {
              if (mode === 'fly') ui.openFlySettings();
            },
            leaveFly,
          }
        : {}),
      setBuild(build, { rivals = null } = {}) {
        if (sessionActive)
          throw new Error('Prepare a new session before changing the build.');
        playerBuild = structuredClone(build);
        rivalSetup = structuredClone(rivals);
      },
      start,
      startHeat({ gridOrder, difficulty }) {
        singleLap = true;
        heatGrid = gridOrder;
        lesson = lessonHint ? flightLesson(devices) : null;
        restart(true, true, false, { difficulty });
        audio.unlock().catch(() => {});
      },
      startCup(options) {
        cupRace = structuredClone(options);
        restart(true, true, false);
        audio.unlock().catch(() => {});
      },
      announceRewards(rewards, options) {
        return rewardToasts.show(rewards, options);
      },
      revealRewards(onDismiss) {
        return mode === 'results' && rewardToasts.reveal(onDismiss);
      },
      get rewardsPending() {
        return rewardToasts.pending;
      },
      celebrateCup() {
        if (!cupRace || mode !== 'results') return 0.6;
        return audio.event({ type: 'cup-champion' }) ?? 0.6;
      },
      timeTrial: () => {
        restart(false, true, true);
        audio.unlock().catch(() => {});
      },
      practice: () => {
        restart(false, false, false);
        audio.unlock().catch(() => {});
      },
      ...(editorTestTools
        ? {
            startEditorTest,
            getEditorTestAttempt: () =>
              editorTestRecorder.read(state, trialPose()),
          }
        : {}),
      pause,
      hasSession: () => sessionActive,
      prepareSession,
      returnToSetup: home,
      resumeSession() {
        if (!sessionActive) return;
        suspended = false;
        input.setEnabled(true);
        if (mode === 'results') showResults();
        else {
          if (mode === 'fly') leaveFly();
          pause();
          input.clear();
          // Menu return restores the scene, with an explicit Resume still
          // required in the pause panel before its simulation advances.
          ui.setMode(mode);
        }
      },
      showResults,
      continueDriving() {
        resultsDismissed = true;
        rewardToasts.dismiss();
        ui.setFinish(null);
        mode = 'racing';
        input.clear();
        ui.setMode(mode);
      },
      setSuspended(value) {
        if (value && mode === 'countdown' && countdown.snapshot().running) {
          countdown.pause();
          countdownReady = true;
        }
        if (value) lessonHint?.reset();
        suspended = value;
        if (value) cupFinishFrameAt = null;
        ui.setSuspended(value);
        // Disabling input clears it. Reannouncing an active game at green must
        // preserve controls held through the countdown (Shift has no repeat).
        input.setEnabled(!value);
        if (value) audio.update(state, 0, false);
      },
      configure(next) {
        saveSettings(next);
      },
      clearInput: () => input.clear(),
      selectShip,
      ...(!import.meta.env?.VN_DESKTOP
        ? {
            getPlaytestCases: () =>
              playtestCases.map(({ id, label }) => ({ id, label })),
            selectPlaytestCase,
          }
        : {}),
      restartRace: retrySession,
      ...(!import.meta.env?.VN_DESKTOP
        ? {
            getTrack: () => track,
            getScene: () => ({
              scene,
              camera,
              renderer,
              quality: appliedQuality,
              // Draw a staged, frozen frame through the same passes as gameplay.
              renderFrame: () => view.render(performance.now()),
            }),
            restart: () => (playtest ? repeatPlaytest() : restart()),
            resume,
            home,
            getReplay() {
              if (timeTrial)
                throw new Error(
                  'Time Trial ghosts use the player record format, not developer replays',
                );
              validateReplayInputs(inputLog, tick);
              if (state.resetCount)
                throw new Error(
                  'Recovery session cannot be replayed; restart for a clean recording',
                );
              return {
                version: VERSION,
                trackId: track.id,
                physicsVersion: 3,
                ...(track.closed === false
                  ? { course: courseIdentity(track) }
                  : {}),
                ship: { id: ship.selected.id, version: ship.selected.version },
                runtime: runtimeIdentity(runtime),
                ...(eventIdentity()
                  ? {
                      event: eventIdentity(),
                    }
                  : {}),
                build: timeTrial ? null : buildIdentity(playerBuild),
                initial: JSON.parse(JSON.stringify(initial)),
                seed,
                scenario,
                competition,
                untimed: Boolean(playtest || editorTestRequest),
                ...(competition ? { field: racers.identity } : {}),
                ...(testLaunch
                  ? { testLaunch: structuredClone(testLaunch) }
                  : {}),
                difficulty: raceDifficulty,
                inputs: inputLog.map((e) => ({ ...e, input: { ...e.input } })),
              };
            },
            playReplay(replay) {
              if (timeTrial)
                throw new Error(
                  'Leave Time Trials before playing developer replays',
                );
              if (
                replay.version !== VERSION ||
                replay.trackId !== track.id ||
                replay.physicsVersion !== 3 ||
                JSON.stringify(replay.event ?? null) !==
                  JSON.stringify(eventIdentity()) ||
                (replay.competition &&
                  (!racingEnabled ||
                    !racers ||
                    (!raceField && !replay.field?.rivalBuild))) ||
                (interceptor &&
                  replay.difficulty !== interceptor.snapshot().difficulty) ||
                (track.closed === false &&
                  JSON.stringify(replay.course) !==
                    JSON.stringify(courseIdentity(track))) ||
                Boolean(replay.untimed) !==
                  Boolean(playtest || editorTestRequest) ||
                replay.ship?.id !== ship.selected.id ||
                replay.ship?.version !== ship.selected.version ||
                !compatibleRuntime(runtime, replay.runtime)
              )
                throw new Error('Replay version mismatch');
              let fieldBuild;
              if (replay.competition) {
                if (!['easy', 'medium', 'hard'].includes(replay.difficulty))
                  throw new Error('Replay difficulty mismatch');
                fieldBuild = raceField
                  ? null
                  : replayRivalBuild(replay.field?.rivalBuild, {
                      build: playerBuild,
                      rivals: rivalSetup,
                      difficulty: replay.difficulty,
                    });
                if (
                  JSON.stringify(replay.field) !==
                  JSON.stringify(racers.identityForBuild(fieldBuild))
                )
                  throw new Error('Replay version mismatch');
              }
              validateReplayInputs(replay.inputs);
              if (mode === 'fly') leaveFly();
              const retained = {
                shipRun,
                state,
                prev,
                race,
                mode,
                sessionActive,
                finishAt,
                cupClassifier,
                cupFinish,
                cupProgress,
                cupFinishFrameAt,
                cupFinalResult,
                resultsDismissed,
                cameraMode,
                scenario,
                seed,
                tick,
                accumulator,
                initial,
                testLaunch,
                simulation: captureSimulationCheckpoint({
                  state,
                  race,
                  runtime,
                  racers,
                  dynamics,
                }),
                eliminator: eliminator?.snapshot(),
                interceptor: interceptor?.snapshot(),
                pendingMissionFire: structuredClone(pendingMissionFire),
                lastEliminationWarning,
                competition,
                lastResults,
                raceDifficulty,
                countdown: countdown.snapshot(),
                pausedCountdown,
                goUntil,
                inputs: [...inputLog],
                events: [...events],
              };
              // Validation may reset the simulation before rejecting a replay.
              // Keep its current classification owners alive until that succeeds.
              cupClassifier = null;
              cupFinish = null;
              cupProgress = null;
              cupFinishFrameAt = null;
              cupFinalResult = null;
              try {
                raceDifficulty = replay.difficulty ?? 'easy';
                this.loadScenario(replay.scenario || 'staging', replay.seed);
                if (replay.competition) {
                  if (!racingEnabled || replay.scenario !== 'staging')
                    throw new Error('Replay competition mismatch');
                  restart(true, false, false, { fieldBuild });
                }
                if (replay.testLaunch) {
                  if (!playtest || !runtime.launch || replay.competition)
                    throw new Error('Replay contact launch mismatch');
                  runtime.launch(state, replay.testLaunch);
                  testLaunch = structuredClone(replay.testLaunch);
                  initial = !import.meta.env?.VN_DESKTOP
                    ? captureInitial(state, runtime, dynamics)
                    : null;
                }
                restoreReplayInitial(
                  replay.initial,
                  initial,
                  state,
                  runtime,
                  dynamics,
                );
              } catch (error) {
                cupFinish?.dispose();
                cupClassifier?.dispose();
                ({
                  shipRun,
                  state,
                  prev,
                  race,
                  mode,
                  sessionActive,
                  finishAt,
                  cupClassifier,
                  cupFinish,
                  cupProgress,
                  cupFinishFrameAt,
                  cupFinalResult,
                  resultsDismissed,
                  cameraMode,
                  scenario,
                  seed,
                  tick,
                  accumulator,
                  initial,
                  testLaunch,
                  competition,
                  lastResults,
                  raceDifficulty,
                  pausedCountdown,
                  goUntil,
                } = retained);
                restoreSimulationCheckpoint(retained.simulation, {
                  state,
                  race,
                  runtime,
                  racers,
                  dynamics,
                });
                if (eliminator) eliminator.restore(retained.eliminator);
                if (interceptor) interceptor.restore(retained.interceptor);
                pendingMissionFire.splice(
                  0,
                  pendingMissionFire.length,
                  ...retained.pendingMissionFire,
                );
                lastEliminationWarning = retained.lastEliminationWarning;
                countdown.restore(retained.countdown);
                if (mode === 'countdown')
                  ui.setCountdown(retained.countdown.step ?? 3);
                if (mode === 'countdown' && !retained.countdown.running)
                  armCountdown(true);
                world.reset();
                resetMotionFeedback();
                audio.resetEnvironment();
                inputLog.splice(0, inputLog.length, ...retained.inputs);
                events.splice(0, events.length, ...retained.events);
                sceneShip();
                rig.reset();
                ui.setMode(mode);
                ui.setResultsAvailable(Boolean(lastResults));
                ui.setFinish(
                  mode === 'racing' && finishAt !== null && !resultsDismissed
                    ? lastResults
                    : null,
                );
                throw error;
              }
              retained.cupFinish?.dispose();
              retained.cupClassifier?.dispose();
              shipRun = null;
              prev = { ...state };
              for (const entry of replay.inputs) {
                advanceTick(entry.input);
              }
              resetMotionFeedback();
              audio.resetEnvironment();
              pause();
              return this.getSnapshot();
            },
          }
        : {}),
      getSnapshot() {
        const playerPose = runtime.pose(1);
        const activeRoad = track.forSurface?.(playerPose?.surfaceId) ?? track;
        const surface = activeRoad.sampleSurface?.(
          state.distance,
          state.lateral,
        );
        const frame = surface || activeRoad.sample(state.distance);
        return {
          version: VERSION,
          mode,
          scenario,
          sessionActive,
          ...(freestyle
            ? { freestylePractice: structuredClone(freestylePractice) }
            : {}),
          timeTrial: trial?.snapshot() ?? null,
          cup: cupRace
            ? { ...structuredClone(cupRace), final: !!cupFinalResult }
            : null,
          seed,
          tick,
          settings: { ...settings },
          handling: {
            steeringAssist: STEERING_ASSIST,
            ...vehicleHandling(state),
          },
          runtime: { ...runtimeIdentity(runtime), state: runtime.snapshot() },
          ...(eliminator ? { eliminator: eliminator.snapshot() } : {}),
          ...(interceptor ? { interceptor: missionSnapshot() } : {}),
          trackFrame: {
            surface: surface
              ? {
                  id: surface.id,
                  kind: surface.kind,
                  period: surface.period,
                  bounds: surface.bounds,
                }
              : null,
            bank: frame.bank,
            roll: frame.roll ?? frame.bank,
            grade: frame.tangent.y,
            lateralGrade: frame.right.y,
            up: frame.up.toArray(),
            tangent: frame.tangent.toArray(),
            position: frame.position.toArray(),
          },
          vehicle: { ...state },
          competition:
            racers?.snapshot({
              playerState: state,
              playerRace: race,
              playerPose,
            }) ?? null,
          countdown:
            mode === 'countdown' || pausedCountdown
              ? countdown.snapshot()
              : null,
          lastResults,
          ship: {
            id: ship.selected.id,
            loading: shipLoading,
            version: ship.selected.version,
            position: ship.group.position.toArray(),
            quaternion: ship.group.quaternion.toArray(),
          },
          camera: {
            mode: cameraMode,
            position: camera.position.toArray(),
            quaternion: camera.quaternion.toArray(),
            up: camera.up.toArray(),
            fov: camera.fov,
            playerScreenX: ship.group.position.clone().project(camera).x,
            roadScreenX: activeRoad
              .sample(state.distance)
              .position.clone()
              .addScaledVector(activeRoad.sample(state.distance).up, 0.72)
              .project(camera).x,
          },
          lap: {
            complete: race.complete,
            course: race.course,
            lap: race.lap,
            checkpoint: race.checkpoint,
            elapsed: race.elapsed,
            lastLap: race.lastLap,
            best: race.best,
            valid: race.valid,
            rulesId: race.rulesId,
            history: [...race.history],
          },
          track: {
            id: track.id,
            name: track.name,
            review: track.review,
            length: track.length,
            closed: track.closed !== false,
            finishDistance: track.finishDistance,
            width: track.width,
            sections: track.sections,
            signature: track.signature,
            waterY: track.waterY,
            jumps: track.jumps,
            sourceBudgets: road.userData.sourceBudgets,
            featureZones: track.featureZones,
            scenarios: [
              ...new Set([
                ...Object.keys(track.scenarios || {}),
                ...Object.keys(runtime.scenarios || {}),
              ]),
            ],
          },
          environment: {
            ...world.getPresentation(),
            ...(landingVfx ? { landing: landingVfx.getPresentation() } : {}),
            storm: view.getPresentation(),
            thunder: audio.getPresentation(),
            audio: audio.getStatus(),
            devices: runtime.getPresentation?.() ?? null,
            water: environment.userData.getWaterPresentation?.(),
            ocean: environment.userData.getOceanPresentation?.(),
            leviathan: environment.userData.getLeviathanPresentation?.(),
            metrics: environment.userData.metrics,
            clearance: environment.userData.clearanceReport
              ? {
                  ...environment.userData.clearanceReport,
                  placements:
                    environment.userData.clearanceReport.placements.map(
                      ({ bounds, ...placement }) => ({
                        ...placement,
                        partCount: bounds?.length ?? placement.partCount ?? 1,
                      }),
                    ),
                }
              : undefined,
          },
          events: [...events],
          errors: [...errors],
          gamepadPresent: input.gamepadPresent,
          input: input.sample(),
        };
      },
      ...(!import.meta.env?.VN_DESKTOP
        ? {
            getMetrics: () => view.getMetrics(),
            getInputLog: () =>
              inputLog.map((e) => ({ tick: e.tick, input: { ...e.input } })),
          }
        : {}),
      dispose: () => lifetime.dispose(),
    };
    if (!import.meta.env?.VN_DESKTOP) window.__VN = api;
    pose(state);
    rig.update(track, state, 1, { mode: 'chase' });
    world.update({
      state,
      dt: 0,
      time: state.time,
      mode: 'title',
      camera,
      settings,
      ship,
      reviewing: blockout,
    });
    await checkpoint('Warming graphics');
    ui.warmRaceFlags();
    await view.warm();
    await checkpoint('Ready');
    host.querySelector('#loading')?.remove();
    api.ready = true;
    ui.setMode('title');
    raf = requestAnimationFrame(render);
    return api;
  }
  return boot().catch((error) => {
    const failure = graphics?.normalize(error) ?? error;
    try {
      lifetime.dispose();
    } catch (cleanupError) {
      errors.push(String(cleanupError));
    }
    throw failure;
  });
}
