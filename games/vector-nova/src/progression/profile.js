import { SAGA, nextEvent, eventReward } from './saga.js';
import { IS_DEMO, CAREER_SHIPS, quadCoreWins } from './edition.js';
import { ALL_CUP_IDS } from '../race/cup.js';
import { SHIPS } from '../ships/catalog.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';
import { isCareerComplete } from './completion.js';
import { COURSE_IDS, courseAvailable } from '../levels/access.js';
import { canonicalLevelId } from '../levels/aliases.js';
import {
  REWARDS,
  ALL_REWARDS,
  AVAILABLE_EQUIPMENT,
  EQUIPMENT,
  enhancementRanks,
  STANDARD_EQUIPMENT_SLOTS,
  MAX_EQUIPMENT_SLOTS,
} from './catalog.js';
export const PROFILE_KEY = 'vector-nova.career.v1';
export const CAREER_VERSION = 3;
export const raceProgressPoints = (position) =>
  Number.isInteger(position) && position >= 1 && position <= 10
    ? position <= 3
      ? 6 - position
      : position <= 5
        ? 2
        : 1
    : 0;
export const equipmentCapacity = (profile, shipId) =>
  !IS_DEMO && profile.exoticShip === shipId
    ? MAX_EQUIPMENT_SLOTS
    : STANDARD_EQUIPMENT_SLOTS;
const copy = (value) => structuredClone(value);
const knownPilotStyle = (id) =>
  PILOT_FINISHES.some((finish) => finish.id === id);
export const starterShip = () =>
  SHIPS.some((ship) => ship.id === 'shrike') ? 'shrike' : SHIPS[0].id;
export function freshProfile() {
  return {
    version: CAREER_VERSION,
    // Only Finish commits the first helmet. Closing setup leaves it pending.
    pilotStyle: IS_DEMO ? PILOT_FINISHES[0].id : null,
    saga: [],
    eventBests: {},
    heatPoints: 0,
    wins: 0,
    finishes: 0,
    points: 0,
    raceScores: {},
    raceClaims: [],
    cups: [],
    trialTracks: [],
    finishedCourses: [],
    claims: [],
    exoticShip: null,
    completion: null,
    loadouts: Object.fromEntries(
      CAREER_SHIPS.map((id) => [id, Array(MAX_EQUIPMENT_SLOTS).fill(null)]),
    ),
  };
}
const strings = (value, max, valid = () => true) =>
  Array.isArray(value) &&
  value.length <= max &&
  new Set(value).size === value.length &&
  value.every(
    (entry) => typeof entry === 'string' && entry.length <= 160 && valid(entry),
  );
export function validateProfile(value) {
  const finishedCourses = Array.isArray(value?.finishedCourses)
    ? value.finishedCourses.map((id) =>
        typeof id === 'string' ? canonicalLevelId(id) : id,
      )
    : value?.finishedCourses;
  if (
    !value ||
    value.version !== CAREER_VERSION ||
    (value.pilotStyle !== null && !knownPilotStyle(value.pilotStyle)) ||
    !Number.isSafeInteger(value.wins) ||
    value.wins < 0 ||
    value.wins > 1000000 ||
    !strings(value.raceClaims, 20000) ||
    !strings(value.cups, ALL_CUP_IDS.length, (id) =>
      ALL_CUP_IDS.includes(id),
    ) ||
    !strings(value.trialTracks, 100) ||
    (value.finishedCourses !== undefined &&
      !strings(finishedCourses, COURSE_IDS.length, (id) =>
        COURSE_IDS.includes(id),
      )) ||
    !strings(value.claims, ALL_REWARDS.length, (id) =>
      ALL_REWARDS.some((reward) => reward.id === id),
    ) ||
    !(value.exoticShip === null || CAREER_SHIPS.includes(value.exoticShip)) ||
    !value.loadouts ||
    typeof value.loadouts !== 'object' ||
    Array.isArray(value.loadouts) ||
    Object.keys(value.loadouts).some((id) => !CAREER_SHIPS.includes(id))
  )
    return null;
  const next = freshProfile();
  const stages = value.saga === undefined ? [] : value.saga;
  const previous = [
    'delivery',
    'debut',
    'canopy',
    'coast',
    'flight',
    'license',
    'bastion',
  ];
  if (!Array.isArray(stages) || stages.length > SAGA.length) return null;
  if (stages.every((id, i) => id === SAGA[i].id)) next.saga = [...stages];
  else if (
    value.eventBests === undefined &&
    stages.length <= previous.length &&
    stages.every((id, i) => id === previous[i])
  ) {
    // Keep the player's chapter, existing claims and any in-progress cup.
    next.saga = SAGA.slice(0, stages.length + (stages.length >= 5 ? 1 : 0)).map(
      (e) => e.id,
    );
  } else return null;
  if (value.eventBests !== undefined) {
    if (
      !value.eventBests ||
      typeof value.eventBests !== 'object' ||
      Array.isArray(value.eventBests)
    )
      return null;
    for (const [id, position] of Object.entries(value.eventBests)) {
      if (
        !next.saga.includes(id) ||
        !Number.isInteger(position) ||
        position < 1 ||
        position > 10
      )
        return null;
      next.eventBests[id] = position;
    }
  }
  if (value.heatPoints !== undefined) {
    if (
      !Number.isSafeInteger(value.heatPoints) ||
      value.heatPoints < 0 ||
      value.heatPoints > value.points
    )
      return null;
    next.heatPoints = value.heatPoints;
  }
  const bonuses =
    Object.values(next.eventBests).filter((place) => place <= 3).length * 2;
  for (const key of [
    'pilotStyle',
    'wins',
    'raceClaims',
    'cups',
    'trialTracks',
    'claims',
    'exoticShip',
  ])
    next[key] = copy(value[key]);
  if (value.eventBests === undefined && stages.length) {
    for (const event of SAGA)
      if (
        next.saga.includes(event.id) &&
        event.reward &&
        !next.claims.includes(event.reward)
      )
        next.claims.push(event.reward);
  }
  next.finishedCourses = copy(finishedCourses ?? []);
  if (
    !Number.isSafeInteger(value.finishes) ||
    value.finishes < next.wins ||
    value.finishes > 1000000 ||
    !Number.isSafeInteger(value.points) ||
    value.points < value.finishes ||
    value.points > value.finishes * 5 + bonuses ||
    !value.raceScores ||
    typeof value.raceScores !== 'object' ||
    Array.isArray(value.raceScores) ||
    Object.keys(value.raceScores).length !== next.raceClaims.length ||
    next.raceClaims.some(
      (id) =>
        !Object.hasOwn(value.raceScores, id) ||
        !Number.isInteger(value.raceScores[id]) ||
        value.raceScores[id] < 1 ||
        value.raceScores[id] > 5,
    )
  )
    return null;
  next.finishes = value.finishes;
  next.points = value.points;
  next.raceScores = copy(value.raceScores);
  if (value.completion !== undefined && value.completion !== null) {
    const completion = value.completion;
    if (
      typeof completion !== 'object' ||
      Array.isArray(completion) ||
      !CAREER_SHIPS.includes(completion.shipId) ||
      typeof completion.acknowledged !== 'boolean' ||
      Object.keys(completion).some(
        (key) => !['shipId', 'acknowledged'].includes(key),
      )
    )
      return null;
    next.completion = {
      shipId: completion.shipId,
      acknowledged: completion.acknowledged,
    };
  }
  if (next.exoticShip && !next.claims.includes('exotic-slot')) return null;
  for (const shipId of CAREER_SHIPS) {
    const slots = value.loadouts[shipId];
    const limit =
      next.exoticShip === shipId
        ? MAX_EQUIPMENT_SLOTS
        : STANDARD_EQUIPMENT_SLOTS;
    if (
      !Array.isArray(slots) ||
      slots.length !== MAX_EQUIPMENT_SLOTS ||
      slots.some(
        (id, i) =>
          id !== null &&
          (i >= limit ||
            !EQUIPMENT.some((item) => item.id === id) ||
            !next.claims.includes(`equipment-${id}`)),
      ) ||
      new Set(slots.filter(Boolean)).size !== slots.filter(Boolean).length
    )
      return null;
    next.loadouts[shipId] = [...slots];
  }
  return next;
}
export const hasFleet = (profile, developer = false) =>
  IS_DEMO || developer || profile.saga.includes(SAGA[0].id);
export function shipUnlocked(profile, id, developer = false) {
  return (
    hasFleet(profile, developer) &&
    SHIPS.some((ship) => ship.id === id) &&
    (id === starterShip() || profile.claims.includes(`ship-${id}`))
  );
}
export function equippedItems(profile, shipId) {
  return (profile.loadouts[shipId] ?? [])
    .slice(0, equipmentCapacity(profile, shipId))
    .map((id) =>
      AVAILABLE_EQUIPMENT.some((item) => item.id === id) ? id : null,
    );
}
export function sessionBuild(profile, shipId, { stock = false } = {}) {
  return {
    version: 1,
    enhancements: stock ? {} : enhancementRanks(profile),
    equipment: stock ? [] : equippedItems(profile, shipId),
  };
}
// Race-only eligibility stays separate from equipped gear and trial identity.
export function sessionRivalSetup(profile, shipId) {
  return {
    equipmentPool: AVAILABLE_EQUIPMENT.filter((item) =>
      profile.claims.includes(`equipment-${item.id}`),
    ).map((item) => item.id),
    slots: equipmentCapacity(profile, shipId),
  };
}
export function buildIdentity(build) {
  if (
    !build ||
    (!Object.values(build.enhancements ?? {}).some(Boolean) &&
      !build.equipment?.some(Boolean))
  )
    return null;
  return {
    version: 1,
    enhancements: enhancementRanks({
      claims: REWARDS.filter(
        (r) =>
          r.kind === 'enhancement' &&
          r.rank <= (build.enhancements?.[r.stat] ?? 0),
      ).map((r) => r.id),
    }),
    equipment: [...(build.equipment ?? [])],
  };
}
export const progressPoints = (profile, requirement) =>
  profile.points - (requirement.freePlay ? (profile.heatPoints ?? 0) : 0);
function earned(profile, requirement) {
  if (requirement.after && !profile.claims.includes(requirement.after))
    return false;
  if (requirement.finishes) return profile.finishes >= requirement.finishes;
  if (requirement.points)
    return progressPoints(profile, requirement) >= requirement.points;
  if (requirement.trials)
    return profile.trialTracks.length >= requirement.trials;
  if (requirement.cup) return profile.cups.includes(requirement.cup);
  return quadCoreWins(profile) >= requirement.cups;
}
export function rewardProgress(profile, requirement) {
  if (requirement.finishes)
    return [
      Math.min(profile.finishes, requirement.finishes),
      requirement.finishes,
    ];
  if (requirement.points)
    return [
      Math.min(progressPoints(profile, requirement), requirement.points),
      requirement.points,
    ];
  if (requirement.trials)
    return [
      Math.min(profile.trialTracks.length, requirement.trials),
      requirement.trials,
    ];
  if (requirement.cup)
    return [Number(profile.cups.includes(requirement.cup)), 1];
  return [Math.min(quadCoreWins(profile), requirement.cups), requirement.cups];
}
export function createProfileStore(
  storage = () => localStorage,
  { developer = false } = {},
) {
  let state = freshProfile(),
    saved = true,
    notice = '';
  const listeners = new Set();
  try {
    const raw = storage()?.getItem(PROFILE_KEY);
    if (raw) {
      const valid = validateProfile(JSON.parse(raw));
      if (valid) state = valid;
      else
        notice =
          'Career save could not be read. Import a backup to restore it.';
    }
  } catch {
    saved = false;
    notice =
      'Career storage is unavailable. Export your progress before closing.';
  }
  function persist(next) {
    state = next;
    try {
      storage().setItem(PROFILE_KEY, JSON.stringify(state));
      saved = true;
      notice = '';
    } catch {
      saved = false;
      notice =
        'Progress is kept for this session. Export a save before closing.';
    }
    for (const listener of listeners) listener(copy(state));
    return copy(state);
  }
  function award(next, guaranteed = null) {
    const rewards = [];
    for (const reward of REWARDS) {
      if (
        next.claims.includes(reward.id) ||
        (reward.id !== guaranteed && !earned(next, reward.requirement))
      )
        continue;
      next.claims.push(reward.id);
      rewards.push(reward);
    }
    persist(next);
    return copy(rewards);
  }
  return {
    snapshot: () => ({ state: copy(state), saved, notice }),
    reload() {
      const next = validateProfile(JSON.parse(storage().getItem(PROFILE_KEY)));
      if (!next) throw new Error('Invalid career save.');
      state = next;
      saved = true;
      notice = '';
      for (const listener of listeners) listener(copy(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPilotStyle(id) {
      if (!knownPilotStyle(id) || state.pilotStyle === id) return false;
      persist({ ...state, pilotStyle: id });
      return true;
    },
    queueCompletion(shipId) {
      if (
        !isCareerComplete(state) ||
        !CAREER_SHIPS.includes(shipId) ||
        state.completion
      )
        return false;
      const next = copy(state);
      next.completion = { shipId, acknowledged: false };
      persist(next);
      return true;
    },
    acknowledgeCompletion() {
      if (
        !isCareerComplete(state) ||
        !state.completion ||
        state.completion.acknowledged
      )
        return false;
      const next = copy(state);
      next.completion.acknowledged = true;
      persist(next);
      return true;
    },
    completeEvent(id, position) {
      const event = SAGA.find((e) => e.id === id);
      if (
        IS_DEMO ||
        !event ||
        (!state.saga.includes(id) && event !== nextEvent(state)) ||
        !Number.isInteger(position) ||
        position < 1 ||
        position > (event.top ?? 10)
      )
        return [];
      const best = state.eventBests[id] ?? Infinity;
      if (position >= best) return [];
      const next = copy(state);
      if (!next.saga.includes(id)) next.saga.push(id);
      next.eventBests[id] = position;
      if (!event.tutorial && best > 3 && position <= 3) {
        next.points += 2;
        next.heatPoints += 2;
      }
      return award(next, eventReward(event, state)?.id);
    },
    recordRace({
      id,
      position,
      finished = true,
      won = false,
      campaignHeat = false,
      cup = null,
    }) {
      const score = finished
        ? raceProgressPoints(position ?? (won ? 1 : null))
        : 0;
      if (!score || typeof id !== 'string' || !id || id.length > 160) return [];
      const previous = Object.hasOwn(state.raceScores, id)
        ? state.raceScores[id]
        : 0;
      if (score <= previous) return [];
      const next = copy(state);
      next.points += score - previous;
      if (campaignHeat) next.heatPoints += score - previous;
      if (score === 5) next.wins++;
      if (!previous) {
        next.finishes++;
        next.raceClaims.push(id);
        if (next.raceClaims.length > 20000)
          delete next.raceScores[next.raceClaims.shift()];
      }
      Object.defineProperty(next.raceScores, id, {
        value: score,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      if (score === 5 && ALL_CUP_IDS.includes(cup) && !next.cups.includes(cup))
        next.cups.push(cup);
      return award(next);
    },
    recordCup(id) {
      if (!ALL_CUP_IDS.includes(id) || state.cups.includes(id)) return [];
      const next = copy(state);
      next.cups.push(id);
      return award(next);
    },
    recordTrial(track, valid) {
      if (
        !valid ||
        typeof track !== 'string' ||
        !track ||
        track.length > 160 ||
        state.trialTracks.includes(track)
      )
        return [];
      const next = copy(state);
      next.trialTracks.push(track);
      return award(next);
    },
    recordCourseFinish(id) {
      if (typeof id === 'string') id = canonicalLevelId(id);
      if (
        !COURSE_IDS.includes(id) ||
        state.finishedCourses.includes(id) ||
        !courseAvailable(id, {
          cupWins: state.cups,
          finishedCourses: state.finishedCourses,
        })
      )
        return false;
      const next = copy(state);
      next.finishedCourses.push(id);
      persist(next);
      return true;
    },
    equip(ship, slot, id, { swap = false } = {}) {
      if (
        !shipUnlocked(state, ship, developer) ||
        !state.loadouts[ship] ||
        !Number.isInteger(slot) ||
        slot < 0 ||
        slot >= equipmentCapacity(state, ship) ||
        (id !== null &&
          (!AVAILABLE_EQUIPMENT.some((item) => item.id === id) ||
            !state.claims.includes(`equipment-${id}`)))
      )
        return false;
      const next = copy(state);
      if (id)
        next.loadouts[ship] = next.loadouts[ship].map((value) =>
          value === id ? (swap ? state.loadouts[ship][slot] : null) : value,
        );
      next.loadouts[ship][slot] = id;
      persist(next);
      return true;
    },
    chooseExotic(ship) {
      if (
        IS_DEMO ||
        state.exoticShip === ship ||
        !state.claims.includes('exotic-slot') ||
        !shipUnlocked(state, ship, developer)
      )
        return false;
      const next = copy(state);
      if (next.exoticShip)
        next.loadouts[next.exoticShip].fill(null, STANDARD_EQUIPMENT_SLOTS);
      next.exoticShip = ship;
      persist(next);
      return true;
    },
    removeExotic() {
      if (IS_DEMO || !state.exoticShip) return false;
      const next = copy(state);
      next.loadouts[next.exoticShip].fill(null, STANDARD_EQUIPMENT_SLOTS);
      next.exoticShip = null;
      persist(next);
      return true;
    },
  };
}
