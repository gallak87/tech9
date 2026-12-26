import { createVehicleState } from '../physics/index.js';
import { getShip } from '../ships/catalog.js';
import {
  rivalBuildState,
  validateRivalFieldBuild,
  matchesRivalBuild,
} from './rival-build.js';
import { createRace } from './index.js';
import {
  REQUIRED_RACE_PROGRESS_FIELDS,
  captureRaceProgress,
  restoreRaceProgress,
} from './checkpoint.js';
import { courseIdentity, presentationDistance } from './course.js';
import { createRelativeTiming } from './relative-timing.js';
import { controlsFor, driverProfile, REORIENT } from './ai-driver.js';
import { RACECRAFT_RULES, validRacecraftPlan } from './racecraft.js';
import {
  RACE_GRID,
  RACE_OPPONENTS,
  RACE_ORDER,
  createRaceGrid,
} from './roster.js';
export { RACE_GRID, RACE_OPPONENTS } from './roster.js';
export { getRacerControl } from './ai-driver.js';

export const RACE_LAPS = 2;
export const RACE_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const copy = (value) => JSON.parse(JSON.stringify(value));
function finishFrom(race, count = RACE_LAPS) {
  const lapsRequired = race.course.format === 'sprint' ? 1 : count;
  if (race.history.length < lapsRequired) return null;
  const laps = race.history.slice(0, lapsRequired);
  // The route only appends a lap after the ordered finish crossing. A flag
  // against an individual lap time cannot disqualify a completed race.
  return {
    lapTimes: laps.map((lap) => lap.duration),
    lapValidity: laps.map((lap) => lap.valid),
    totalTime: laps.reduce((total, lap) => total + lap.duration, 0),
    valid: true,
  };
}

export function createRacers({
  track,
  devices = [],
  createRuntime,
  dynamics = null,
  continuous = false,
  field = null,
  guide = null,
}) {
  if (typeof createRuntime !== 'function')
    throw new Error('Racers require the circuit simulation factory');
  if (typeof continuous !== 'boolean')
    throw new Error('Continuous racing must be a boolean');
  if (
    field &&
    (typeof field.id !== 'string' ||
      !field.id ||
      field.id.length > 160 ||
      !Array.isArray(field.opponents) ||
      field.opponents.length < 1 ||
      field.opponents.length > 16 ||
      field.opponents.some(
        (specification) =>
          !specification ||
          typeof specification.id !== 'string' ||
          !specification.id ||
          specification.id === 'player' ||
          typeof specification.name !== 'string' ||
          !Number.isFinite(specification.lane) ||
          !Number.isFinite(specification.pace) ||
          specification.pace <= 0 ||
          (specification.team !== undefined &&
            typeof specification.team !== 'string') ||
          (specification.chassisId !== undefined &&
            typeof specification.chassisId !== 'string') ||
          (specification.version !== undefined &&
            (!Number.isSafeInteger(specification.version) ||
              specification.version <= 0)),
      ) ||
      new Set(field.opponents.map((specification) => specification.id)).size !==
        field.opponents.length ||
      !field.grid ||
      Array.isArray(field.grid) ||
      (field.control !== undefined && typeof field.control !== 'function'))
  )
    throw new Error('Invalid custom racing field');
  const specifications = field ? copy(field.opponents) : RACE_OPPONENTS;
  if (field)
    for (const specification of specifications) getShip(specification.shipId);
  const ids = field
    ? ['player', ...specifications.map((specification) => specification.id)]
    : Object.keys(RACE_GRID);
  if (
    field &&
    (Object.keys(field.grid).length !== ids.length ||
      ids.some(
        (id) =>
          !field.grid[id] ||
          !Number.isFinite(field.grid[id].distance) ||
          !Number.isFinite(field.grid[id].lateral) ||
          !Object.values(field.grid[id]).every((value) =>
            Number.isFinite(value),
          ),
      ))
  )
    throw new Error('Custom field needs one finite grid pose for every racer');
  const initialGrid = field ? copy(field.grid) : RACE_GRID;
  const initialOrder = field ? Object.keys(initialGrid) : RACE_ORDER;
  const fieldControl = field?.control;
  const sprint = track.closed === false;
  const standardLaps = continuous
    ? Infinity
    : sprint
      ? 1
      : (field?.laps ?? RACE_LAPS);
  let shortHeat = false,
    lapsRequired = standardLaps;
  const course = courseIdentity(track);
  const relativeTiming = createRelativeTiming(ids);
  const opponents = specifications.map((specification) => ({
    specification,
    state: {
      ...createVehicleState(specification.shipId),
      chassisId: specification.chassisId ?? specification.id,
    },
    prev: null,
    race: null,
    runtime: createRuntime(specification),
    finish: null,
    boostSeconds: 0,
    ...(continuous ? { eliminated: false } : {}),
  }));
  const drivers = Object.fromEntries(
    RACE_DIFFICULTIES.map((level) => [level, driverProfile(track, level)]),
  );
  // Record the actual field configuration instead of a second version stamp.
  // Visual names/colors are deliberately absent from deterministic identity.
  let identity = {
    ...(continuous ? { continuous: true } : {}),
    ...(field ? { field: { id: field.id, order: initialOrder } } : {}),
    ...(guide ? { guide: guide.racer } : {}),
    grid: initialGrid,
    drivers,
    ...(track.aiScaleWithPace ? { aiScaleWithPace: 1 } : {}),
    ...(track.aiHardSpeedScale
      ? { aiHardSpeedScale: track.aiHardSpeedScale }
      : {}),
    reorient: REORIENT,
    racecraft: RACECRAFT_RULES,
    opponents: opponents.map(({ specification, runtime }) => ({
      id: specification.id,
      ship: {
        id: specification.shipId,
        version: getShip(specification.shipId).version,
      },
      lane: specification.lane,
      pace: specification.pace,
      ...(field
        ? {
            chassis: {
              id: specification.chassisId ?? specification.id,
              version: specification.version ?? 1,
            },
            team: specification.team ?? null,
          }
        : {}),
      runtime: {
        id: runtime.id,
        version: runtime.version,
        rulesId: runtime.rulesId,
        ...(runtime.aiRulesId === undefined
          ? {}
          : { aiRulesId: runtime.aiRulesId }),
      },
    })),
  };
  let identityJSON = JSON.stringify(identity);
  let selectedBuild = null;
  let gridPositions;
  const fieldTraffic = new Array(opponents.length + 1);
  const surfaceTraffic = track.forSurface ? new Map() : null;
  const driverTraffic = opponents.map(() => fieldTraffic);
  let enabled = false,
    elapsed = 0,
    playerFinish = null,
    disposed = false,
    difficulty = 'easy';
  let staged = null;
  const sharedDynamics =
    dynamics &&
    opponents.every(
      ({ runtime }) =>
        typeof runtime.beginAdvance === 'function' &&
        typeof runtime.finishAdvance === 'function',
    );

  function projectIdentity(fieldBuild, grid = identity.grid) {
    const projected = copy(identity);
    projected.grid = copy(grid);
    if (fieldBuild) projected.rivalBuild = copy(fieldBuild);
    else delete projected.rivalBuild;
    projected.opponents.forEach((entry, index) => {
      const equipment = fieldBuild?.opponents[index].equipment;
      const policy = opponents[index].runtime.aiEquipmentRulesId;
      if (equipment?.length && policy !== undefined)
        entry.runtime.aiEquipmentRulesId = policy;
      else delete entry.runtime.aiEquipmentRulesId;
    });
    return projected;
  }

  function identityForBuild(fieldBuild = selectedBuild) {
    return projectIdentity(
      fieldBuild === null ? null : validateRivalFieldBuild(fieldBuild),
    );
  }

  function reset({
    enabled: nextEnabled = true,
    singleLap = false,
    fieldBuild = selectedBuild,
    difficulty: nextDifficulty = fieldBuild?.difficulty ?? 'easy',
    gridOrder = initialOrder,
    presentation = true,
  } = {}) {
    if (!RACE_DIFFICULTIES.includes(nextDifficulty))
      throw new Error('Unknown race difficulty');
    const nextBuild =
      fieldBuild === null ? null : validateRivalFieldBuild(fieldBuild);
    if (field && nextBuild)
      throw new Error('Custom racing fields cannot use standard rival builds');
    if (nextBuild && nextBuild.difficulty !== nextDifficulty)
      throw new Error('Rival build difficulty mismatch');
    if (
      field &&
      (!Array.isArray(gridOrder) ||
        gridOrder.length !== ids.length ||
        new Set(gridOrder).size !== ids.length ||
        !gridOrder.every((id) => ids.includes(id)))
    )
      throw new Error(
        'Custom grid order must contain every racer exactly once',
      );
    const grid = field ? copy(initialGrid) : createRaceGrid(gridOrder);
    selectedBuild = nextBuild;
    identity = projectIdentity(selectedBuild, grid);
    shortHeat = singleLap && !field && !sprint && !continuous;
    lapsRequired = shortHeat ? 1 : standardLaps;
    if (shortHeat) identity.singleLap = true;
    else delete identity.singleLap;
    if (field) identity.field.order = [...gridOrder];
    identityJSON = JSON.stringify(identity);
    gridPositions = Object.fromEntries(
      gridOrder.map((id, index) => [id, index]),
    );
    staged = null;
    enabled = nextEnabled === true;
    difficulty = nextDifficulty;
    elapsed = 0;
    playerFinish = null;
    relativeTiming.reset(
      Object.fromEntries(
        Object.entries(grid).map(([id, pose]) => [id, pose.distance]),
      ),
    );
    for (const opponent of opponents) {
      const { specification } = opponent;
      opponent.state = {
        ...createVehicleState(specification.shipId),
        chassisId: specification.chassisId ?? specification.id,
        ...rivalBuildState(selectedBuild, specification.id),
        ...grid[specification.id],
      };
      opponent.prev = { ...opponent.state };
      opponent.race = createRace(track, {
        rulesId: `${opponent.runtime.rulesId}:ai:${specification.id}`,
      });
      opponent.finish = null;
      opponent.boostSeconds = 0;
      opponent.driverPlan = null;
      if (continuous) {
        opponent.eliminated = false;
        opponent.runtime.setEnabled?.(enabled);
      }
      opponent.runtime.reset({
        reason: 'restart',
        state: opponent.state,
        presentation,
      });
    }
  }
  reset({ enabled: false });

  function addSurfaceTraffic(state, pose) {
    // During a transfer the lateral coordinate belongs to neither deck.
    if (pose?.grounded === false) return fieldTraffic;
    const id = pose?.surfaceId ?? null;
    if (!surfaceTraffic.has(id)) surfaceTraffic.set(id, []);
    const group = surfaceTraffic.get(id);
    group.push(state);
    return group;
  }

  function prepareTick(
    step,
    {
      playerState,
      playerRace,
      playerPrevious,
      playerPose,
      presentation = true,
    } = {},
  ) {
    elapsed += step;
    // Share one traffic view per racing surface before anyone advances.
    fieldTraffic.length = 0;
    if (surfaceTraffic) {
      for (const group of surfaceTraffic.values()) group.length = 0;
      opponents.forEach((opponent, index) => {
        if (!opponent.eliminated)
          driverTraffic[index] = addSurfaceTraffic(
            opponent.state,
            opponent.runtime.pose(1),
          );
      });
      if (playerState)
        addSurfaceTraffic(playerPrevious ?? playerState, playerPose);
    } else {
      for (const opponent of opponents)
        if (!opponent.eliminated) fieldTraffic.push(opponent.state);
      if (playerState) fieldTraffic.push(playerPrevious ?? playerState);
    }
    const controls = opponents.map((opponent, index) => {
      if (opponent.eliminated) return null;
      const nearby = driverTraffic[index];
      const defaultControl = controlsFor(
        opponent,
        track,
        devices,
        nearby,
        difficulty,
        elapsed,
        shortHeat && opponent.specification.id === guide?.racer
          ? guide.plan(
              opponent.state,
              playerPrevious ?? playerState,
              elapsed,
              playerPose,
            )
          : null,
        drivers[difficulty],
      );
      if (!fieldControl) return defaultControl;
      const control = fieldControl({
        opponent,
        track,
        devices,
        nearby,
        difficulty,
        defaultControl,
      });
      if (
        !control ||
        !['throttle', 'brake', 'steer'].every(
          (key) => Number.isFinite(control[key]) && Math.abs(control[key]) <= 1,
        ) ||
        control.throttle < 0 ||
        control.brake < 0 ||
        typeof control.boost !== 'boolean' ||
        typeof control.airbrake !== 'boolean'
      )
        throw new Error(
          'Custom field control must return normalized driving inputs',
        );
      return control;
    });
    opponents.forEach((opponent) => {
      if (!opponent.eliminated) opponent.prev = { ...opponent.state };
    });
    return {
      step,
      controls,
      playerState,
      playerRace,
      playerPose,
      presentation,
    };
  }

  function finishTick(
    { step, controls, playerState, playerPose, presentation },
    shared = false,
  ) {
    const events = [];
    opponents.forEach((opponent, index) => {
      if (opponent.eliminated) return;
      const vehicleEvents = shared
        ? opponent.runtime.finishAdvance(opponent.state)
        : opponent.runtime.advance(opponent.state, controls[index], step);
      if (opponent.state.boosting) opponent.boostSeconds += step;
      // Grid positions behind the start line are staging, not a lap crossing.
      opponent.race.step(
        Math.max(0, opponent.prev.distance),
        Math.max(0, opponent.state.distance),
        step,
        vehicleEvents,
        {
          grounded: opponent.runtime.pose(1)?.grounded !== false,
          time: opponent.state.time,
        },
      );
      // Deliver decorative events to attached observers, then drain them even
      // in CPU-only races so feedback never accumulates between simulation ticks.
      opponent.runtime.update(presentation ? {} : { presentation: false });
      relativeTiming.update(
        opponent.specification.id,
        presentationDistance(track, opponent.state, opponent.runtime.pose(1)),
        elapsed,
      );
      const wasFinished = !!opponent.finish;
      if (!continuous && !opponent.finish)
        opponent.finish = finishFrom(opponent.race, lapsRequired);
      if (opponent.finish && !wasFinished)
        events.push({
          type: 'racer-complete',
          payload: {
            id: opponent.specification.id,
            ...copy(opponent.finish),
          },
        });
    });
    if (playerState)
      relativeTiming.update(
        'player',
        presentationDistance(track, playerState, playerPose),
        elapsed,
      );
    return events;
  }

  function finishPlayerRace(playerRace, events) {
    if (!continuous && !playerFinish && playerRace) {
      playerFinish = finishFrom(playerRace, lapsRequired);
      if (playerFinish)
        events.push({
          type: 'player-race-complete',
          payload: copy(playerFinish),
        });
    }
    return events;
  }

  function beginAdvance(dt, context = {}) {
    if (disposed || !enabled || !Number.isFinite(dt) || dt <= 0) return;
    if (staged) throw new Error('Racer advance is already staged');
    staged = prepareTick(dt, context);
    opponents.forEach((opponent, index) => {
      if (!opponent.eliminated)
        opponent.runtime.beginAdvance(
          opponent.state,
          staged.controls[index],
          dt,
        );
    });
  }

  function finishAdvance({ playerPose } = {}) {
    if (!staged) return [];
    if (playerPose !== undefined) staged.playerPose = playerPose;
    const events = finishTick(staged, true);
    finishPlayerRace(staged.playerRace, events);
    staged = null;
    return events;
  }

  function advance(dt, context = {}) {
    if (disposed || !enabled || !Number.isFinite(dt) || dt <= 0) return [];
    // Core advances at 120 Hz. Subdivide verification calls at the same bound.
    const duration = Math.min(0.1, dt);
    const steps = Math.ceil(duration * 120 - 1e-10);
    const events = [];
    for (let tick = 0; tick < steps; tick++) {
      const step = duration / steps;
      if (sharedDynamics) {
        beginAdvance(step, context);
        dynamics.step(step);
        events.push(...finishAdvance());
      } else events.push(...finishTick(prepareTick(step, context)));
    }
    return finishPlayerRace(context.playerRace, events);
  }

  function row(id, name, state, race, finish, pose) {
    const completedLaps = Math.min(lapsRequired, race.history.length);
    const displayDistance = presentationDistance(track, state, pose);
    return {
      id,
      name,
      position: null,
      distance: displayDistance,
      checkpointDistance: state.distance,
      lateral: state.lateral,
      speed: state.speed,
      lap: Math.min(lapsRequired, completedLaps + 1),
      completedLaps,
      progress: continuous
        ? displayDistance / track.length
        : clamp(
            displayDistance /
              (sprint ? track.finishDistance : lapsRequired * track.length),
            0,
            1,
          ),
      lapTimes: finish
        ? [...finish.lapTimes]
        : race.history.slice(0, lapsRequired).map((lap) => lap.duration),
      lapValidity: finish
        ? [...finish.lapValidity]
        : race.history.slice(0, lapsRequired).map((lap) => lap.valid),
      currentLapTime: race.elapsed,
      totalTime: finish?.totalTime ?? null,
      finished: !!finish,
      valid: enabled || !!finish || race.valid,
    };
  }

  function snapshot({ playerState, playerRace, playerPose } = {}) {
    const standings = opponents.map((opponent) => ({
      ...row(
        opponent.specification.id,
        opponent.specification.name,
        opponent.state,
        opponent.race,
        opponent.finish,
        opponent.runtime.pose(1),
      ),
      ...(continuous ? { eliminated: opponent.eliminated } : {}),
      ...(field ? { team: opponent.specification.team ?? null } : {}),
    }));
    const currentFinish = continuous
      ? null
      : (playerFinish ??
        (playerRace ? finishFrom(playerRace, lapsRequired) : null));
    if (playerState && playerRace)
      standings.push(
        row(
          'player',
          `You · ${getShip(playerState.shipId).name}`,
          playerState,
          playerRace,
          currentFinish,
          playerPose,
        ),
      );
    standings.sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished)
        return a.totalTime - b.totalTime || a.id.localeCompare(b.id);
      return (
        b.progress - a.progress ||
        b.distance - a.distance ||
        gridPositions[a.id] - gridPositions[b.id] ||
        a.id.localeCompare(b.id)
      );
    });
    standings.forEach((entry, index) => {
      entry.position = index + 1;
    });
    const playerIndex = standings.findIndex((entry) => entry.id === 'player');
    const player = standings[playerIndex];
    const relative = (entry, ahead) =>
      entry
        ? {
            id: entry.id,
            name: entry.name,
            position: entry.position,
            direction:
              entry.id === 'player' ? 'self' : ahead ? 'ahead' : 'behind',
            seconds:
              entry.id === 'player'
                ? 0
                : relativeTiming.gap(
                    ahead ? entry.id : 'player',
                    ahead ? 'player' : entry.id,
                    elapsed,
                  ),
            lapGap: sprint
              ? 0
              : Math.floor(
                  Math.abs(entry.distance - player.distance) / track.length,
                ),
            finished: entry.finished,
          }
        : null;
    return {
      enabled,
      difficulty,
      laps: continuous ? null : lapsRequired,
      courseFormat: course.format,
      elapsed,
      // Solo career flights also end at the line, unlike open practice.
      playerFinished: (enabled || sprint || shortHeat) && !!currentFinish,
      standings: enabled
        ? standings
        : sprint || shortHeat
          ? standings.filter((entry) => entry.id === 'player')
          : [],
      relative:
        enabled && player && !currentFinish
          ? {
              ahead: relative(standings[playerIndex - 1], true),
              behind: relative(standings[playerIndex + 1], false),
              field: standings.map((entry, index) =>
                relative(entry, index < playerIndex),
              ),
            }
          : null,
      results:
        (enabled || sprint || shortHeat) && currentFinish
          ? {
              laps: lapsRequired,
              courseFormat: course.format,
              difficulty,
              standings: copy(
                enabled
                  ? standings
                  : standings.filter((entry) => entry.id === 'player'),
              ),
              playerLapTimes: [...currentFinish.lapTimes],
              playerTotalTime: currentFinish.totalTime,
              playerValid: currentFinish.valid,
            }
          : null,
    };
  }

  function serialize() {
    return {
      field: copy(identity),
      course: copy(course),
      trackId: track.id,
      relativeTiming: relativeTiming.serialize(),
      enabled,
      difficulty,
      elapsed,
      playerFinish: copy(playerFinish),
      opponents: opponents.map((opponent) => ({
        id: opponent.specification.id,
        state: copy(opponent.state),
        prev: copy(opponent.prev),
        race: captureRaceProgress(opponent.race),
        runtime: opponent.runtime.snapshot(),
        finish: copy(opponent.finish),
        boostSeconds: opponent.boostSeconds,
        driverPlan: copy(opponent.driverPlan),
        ...(continuous ? { eliminated: opponent.eliminated } : {}),
      })),
    };
  }

  function restore(
    data,
    { trusted = false, presentation = true, bindState = false } = {},
  ) {
    // Trusted checkpoints belong to this live field. Public replay restores
    // retain full identity, value and isolated-runtime validation below.
    if (!trusted) {
      if (
        !data ||
        JSON.stringify(data.field) !== identityJSON ||
        JSON.stringify(data.course) !== JSON.stringify(course) ||
        data.trackId !== track.id ||
        typeof data.enabled !== 'boolean' ||
        !RACE_DIFFICULTIES.includes(data.difficulty) ||
        (selectedBuild && data.difficulty !== selectedBuild.difficulty) ||
        !Number.isFinite(data.elapsed) ||
        data.elapsed < 0 ||
        data.opponents?.length !== opponents.length
      )
        throw new Error('Racer state mismatch');
      const finiteTree = (value) =>
        typeof value === 'number'
          ? Number.isFinite(value)
          : !value ||
            typeof value !== 'object' ||
            Object.values(value).every(finiteTree);
      if (!finiteTree(data)) throw new Error('Racer state must remain finite');
      const validFinish = (finish) =>
        finish === null ||
        (!!finish &&
          Array.isArray(finish.lapTimes) &&
          finish.lapTimes.length === lapsRequired &&
          finish.lapTimes.every(
            (duration) => Number.isFinite(duration) && duration > 0,
          ) &&
          Array.isArray(finish.lapValidity) &&
          finish.lapValidity.length === lapsRequired &&
          finish.lapValidity.every((valid) => typeof valid === 'boolean') &&
          Number.isFinite(finish.totalTime) &&
          finish.totalTime > 0 &&
          typeof finish.valid === 'boolean');
      if (!validFinish(data.playerFinish))
        throw new Error('Player race finish mismatch');
      for (const [index, saved] of data.opponents.entries()) {
        const opponent = opponents[index];
        if (
          saved.id !== opponent.specification.id ||
          (continuous && typeof saved.eliminated !== 'boolean') ||
          saved.state?.shipId !== opponent.specification.shipId ||
          !saved.prev ||
          !saved.race ||
          !Array.isArray(saved.race.history) ||
          !Array.isArray(saved.race.completedTransfers) ||
          !saved.race.completedTransfers.every(
            (key) => typeof key === 'string' && /^-?\d+:.+$/.test(key),
          ) ||
          typeof saved.race.complete !== 'boolean' ||
          !REQUIRED_RACE_PROGRESS_FIELDS.every((key) => key in saved.race) ||
          !Number.isFinite(saved.boostSeconds) ||
          saved.boostSeconds < 0 ||
          !validRacecraftPlan(saved.driverPlan)
        )
          throw new Error('Racer identity mismatch');
        const defaults = createVehicleState(opponent.specification.shipId);
        for (const state of [saved.state, saved.prev])
          if (
            !Object.entries(defaults).every(
              ([key, value]) => typeof state[key] === typeof value,
            ) ||
            state.shipId !== opponent.specification.shipId ||
            state.chassisId !==
              (opponent.specification.chassisId ?? opponent.specification.id) ||
            !matchesRivalBuild(state, selectedBuild, opponent.specification.id)
          )
            throw new Error('Racer vehicle state mismatch');
        if (
          !Number.isSafeInteger(saved.race.lap) ||
          saved.race.lap < 1 ||
          !Number.isSafeInteger(saved.race.checkpoint) ||
          saved.race.checkpoint < 0 ||
          saved.race.checkpoint >= track.checkpoints.length ||
          !Number.isFinite(saved.race.elapsed) ||
          saved.race.elapsed < 0 ||
          typeof saved.race.valid !== 'boolean' ||
          (saved.race.splits !== undefined &&
            (!Array.isArray(saved.race.splits) ||
              !saved.race.splits.every(
                (time) => Number.isFinite(time) && time >= 0,
              ))) ||
          (saved.race.completedTime !== undefined &&
            (!Number.isFinite(saved.race.completedTime) ||
              saved.race.completedTime < 0)) ||
          !validFinish(saved.finish) ||
          !saved.race.history.every(
            (lap) =>
              Number.isFinite(lap.duration) &&
              lap.duration > 0 &&
              typeof lap.valid === 'boolean' &&
              typeof lap.rulesId === 'string',
          )
        )
          throw new Error('Racer checkpoint state mismatch');
        // Validate pickup state before changing the live model.
        const engine = dynamics?.snapshot();
        let validation;
        try {
          validation = createRuntime(opponent.specification, {
            validation: true,
          });
          validation.restore(saved.runtime, {
            state: saved.state,
            presentation: false,
          });
        } finally {
          validation?.dispose();
          if (dynamics) dynamics.restore(engine);
        }
      }
    }
    relativeTiming.restore(data.relativeTiming);
    staged = null;
    enabled = data.enabled;
    difficulty = data.difficulty;
    elapsed = data.elapsed;
    playerFinish = copy(data.playerFinish);
    opponents.forEach((opponent, index) => {
      const saved = data.opponents[index];
      const restoredState = copy(saved.state);
      for (const key of Object.keys(opponent.state)) delete opponent.state[key];
      Object.assign(opponent.state, restoredState);
      opponent.prev = copy(saved.prev);
      opponent.driverPlan = copy(saved.driverPlan);
      restoreRaceProgress(opponent.race, saved.race);
      if (continuous) {
        opponent.eliminated = saved.eliminated;
        opponent.runtime.setEnabled?.(enabled && !opponent.eliminated);
        // Restoring logical body state does not deactivate a live query actor.
        // Reset the actor first, then restore the exact saved logical snapshot.
        if (opponent.eliminated)
          opponent.runtime.reset({
            reason: 'eliminated',
            state: opponent.state,
            presentation,
          });
      }
      opponent.runtime.restore(copy(saved.runtime), {
        presentation,
        equipment: opponent.state.equipment,
        ...(bindState ? { state: opponent.state } : {}),
      });
      opponent.finish = copy(saved.finish);
      opponent.boostSeconds = saved.boostSeconds;
    });
  }

  function setEliminated(id) {
    if (!continuous)
      throw new Error('Only continuous event fields eliminate racers');
    if (staged)
      throw new Error('Finish the shared racer step before eliminating');
    const opponent = opponents.find((entry) => entry.specification.id === id);
    if (!opponent) throw new Error(`Unknown rival: ${id}`);
    if (opponent.eliminated) return false;
    opponent.eliminated = true;
    opponent.runtime.setEnabled?.(false);
    // Skipping a future stage alone leaves the previous physical actor moving.
    // Runtime reset disables that actor until its next (now skipped) stage.
    opponent.runtime.reset({ reason: 'eliminated', state: opponent.state });
    return true;
  }

  return {
    get identity() {
      return copy(identity);
    },
    identityForBuild,
    get enabled() {
      return enabled;
    },
    opponents,
    reset,
    advance,
    ...(sharedDynamics ? { beginAdvance, finishAdvance } : {}),
    snapshot,
    serialize,
    restore,
    setEliminated,
    dispose() {
      if (disposed) return;
      disposed = true;
      staged = null;
      opponents.forEach((opponent) => opponent.runtime.dispose());
    },
  };
}

export { createRacerPresentation } from './racer-presentation.js';
