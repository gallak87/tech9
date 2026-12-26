import {
  SAGA,
  INVITATIONS,
  eventAvailable,
  eventBuild,
  eventReward,
  meetsObjective,
  pendingChampionship,
  tourOpen,
  worldChampion,
} from './saga.js';
import { IS_DEMO, DEMO_LOADOUT, quadCoreWins } from './edition.js';
import { CUP_IDS } from '../race/cup.js';
import { SHIPS } from '../ships/catalog.js';
import { TUNING_KEYS, TUNING_LIMIT } from '../ships/tuning.js';
import {
  FACTORY_APPEARANCE,
  LOOK_SLOTS,
  migrateAppearance,
  validAppearance,
} from '../ships/appearance.js';
import { pilotFinishAvailable } from '../ships/pilot-finishes.js';
import { addShipStats, shipStats, validShipStats } from './ship-stats.js';
import { isCareerComplete } from './completion.js';
import {
  COURSE_IDS,
  SPECIAL_MODES,
  courseAvailable,
  specialistModeForCourse,
} from '../levels/access.js';
import { specialAvailable, validSpecialBest } from './specials.js';
import { canonicalLevelId } from '../levels/aliases.js';
import {
  REWARDS,
  AVAILABLE_EQUIPMENT,
  ENHANCEMENTS,
  enhancementRanks,
  STANDARD_EQUIPMENT_SLOTS,
  MAX_EQUIPMENT_SLOTS,
} from './catalog.js';
export const PROFILE_KEY = 'vertical-nova.career.v1';
export const CAREER_VERSION = IS_DEMO ? 1 : 5;
const CAREER_SHIPS = SHIPS.map(({ id }) => id);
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
// Only non-centre notches are saved. Use a stable order for run identities,
// independent of the order in which the pilot moved the sliders.
function readTuning(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values))
    return null;
  for (const [key, value] of Object.entries(values)) {
    if (
      !TUNING_KEYS.includes(key) ||
      !Number.isInteger(value) ||
      Math.abs(value) > TUNING_LIMIT
    )
      return null;
  }
  return Object.fromEntries(
    TUNING_KEYS.filter((key) => values[key]).map((key) => [key, values[key]]),
  );
}
const validLookSlot = (index) =>
  Number.isInteger(index) && index >= 0 && index < LOOK_SLOTS;
function readSavedLooks(slots, profile) {
  if (!Array.isArray(slots) || slots.length !== LOOK_SLOTS) return null;
  const looks = Array.from(slots, (look) =>
    migrateAppearance(look, { slot: true }),
  );
  return looks.every((look) => look === null || validAppearance(look, profile))
    ? looks
    : null;
}
const knownInvitation = (id) => INVITATIONS.some((branch) => branch.id === id);
export const starterShip = () => (IS_DEMO ? 'kestrel' : 'shrike');
export function freshProfile() {
  return {
    version: CAREER_VERSION,
    // Only Finish commits the first helmet. Closing setup leaves it pending.
    pilotStyle: null,
    appearances: {},
    savedLooks: {},
    tuning: {},
    shipStats: {},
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
    ...(!IS_DEMO
      ? {
          championship: null,
          apexFinished: false,
          specials: [],
          specialBests: {},
          legacyCourseCredits: [],
        }
      : {}),
    completion: null,
    loadouts: IS_DEMO
      ? { kestrel: [...DEMO_LOADOUT] }
      : Object.fromEntries(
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
const validScene = (scene) =>
  scene &&
  typeof scene === 'object' &&
  !Array.isArray(scene) &&
  CAREER_SHIPS.includes(scene.shipId) &&
  typeof scene.acknowledged === 'boolean' &&
  Object.keys(scene).every((key) => ['shipId', 'acknowledged'].includes(key));

// Original v5 careers counted access toward 37. Only the next course in each
// old chain can have credit without a finish. Preserve that credit separately
// until the pilot clears the course. It never grants a Campaign medal.
function legacyCredits(profile) {
  const cups = {
    freestyle: 'founders',
    eliminator: 'frontier',
    interceptor: 'horizon',
  };
  return SPECIAL_MODES.filter(({ mode }) => profile.cups.includes(cups[mode]))
    .map(({ levelIds }) =>
      levelIds.find((id) => !profile.finishedCourses.includes(id)),
    )
    .filter(Boolean);
}

function readSpecials(next, value) {
  const old = [
    'apexFinished',
    'specials',
    'specialBests',
    'legacyCourseCredits',
  ].every((key) => !Object.hasOwn(value, key));
  if (IS_DEMO) return old;
  const credits = legacyCredits(next);
  if (old) {
    next.legacyCourseCredits = credits;
    // Only Apex had a fifth round. Its one-based race claim also survives a
    // non-winning run, even if the player has since started another cup.
    next.apexFinished =
      next.cups.includes('apex') ||
      next.raceClaims.some((key) => /^[a-f0-9-]{36}:5$/i.test(key));
    return true;
  }
  const { apexFinished, specials, specialBests, legacyCourseCredits } = value;
  if (
    typeof apexFinished !== 'boolean' ||
    (!apexFinished && next.cups.includes('apex')) ||
    !strings(legacyCourseCredits, credits.length, (id) =>
      credits.includes(id),
    ) ||
    !strings(specials, COURSE_IDS.length, (id) =>
      next.finishedCourses.includes(id),
    ) ||
    !specialBests ||
    typeof specialBests !== 'object' ||
    Array.isArray(specialBests)
  )
    return false;
  next.apexFinished = apexFinished;
  next.legacyCourseCredits = [...legacyCourseCredits];
  for (const id of specials) {
    if (!specialAvailable(next, id) || !Object.hasOwn(specialBests, id))
      return false;
    next.specials.push(id);
  }
  for (const [id, best] of Object.entries(specialBests)) {
    const mode = specialistModeForCourse(id)?.mode;
    if (
      !specialAvailable(next, id) ||
      !validSpecialBest(mode, best) ||
      next.specials.includes(id) !== (mode !== 'eliminator' || best === 1)
    )
      return false;
    next.specialBests[id] = best;
  }
  return true;
}

export function validateProfile(value, { developer = false } = {}) {
  // Earlier v5 saves used a different ID for the Frontier Cup reward.
  // Normalize claims and fitted slots before checking ownership and duplicates.
  const claims = Array.isArray(value?.claims)
    ? value.claims.map((id) =>
        id === 'equipment-stabilizer' ? 'equipment-thrusters' : id,
      )
    : null;
  if (
    !value ||
    value.version !== CAREER_VERSION ||
    !Number.isSafeInteger(value.wins) ||
    value.wins < 0 ||
    value.wins > 1000000 ||
    !strings(value.raceClaims, 20000) ||
    !strings(value.cups, CUP_IDS.length, (id) => CUP_IDS.includes(id)) ||
    !strings(value.trialTracks, IS_DEMO ? 0 : 100) ||
    !strings(value.finishedCourses, IS_DEMO ? 0 : COURSE_IDS.length, (id) =>
      COURSE_IDS.includes(id),
    ) ||
    !strings(claims, REWARDS.length, (id) =>
      REWARDS.some((reward) => reward.id === id),
    ) ||
    !(value.exoticShip === null || CAREER_SHIPS.includes(value.exoticShip)) ||
    !value.loadouts ||
    typeof value.loadouts !== 'object' ||
    Array.isArray(value.loadouts) ||
    Object.keys(value.loadouts).some((id) => !CAREER_SHIPS.includes(id))
  )
    return null;
  const next = freshProfile();
  if (
    !strings(value.saga, SAGA.length) ||
    !value.eventBests ||
    typeof value.eventBests !== 'object' ||
    Array.isArray(value.eventBests) ||
    Object.keys(value.eventBests).length !== value.saga.length ||
    !Number.isSafeInteger(value.heatPoints) ||
    value.heatPoints < 0 ||
    value.heatPoints > value.points
  )
    return null;
  if (tourOpen(value)) {
    if (!strings(value.invitations, INVITATIONS.length, knownInvitation))
      return null;
    next.invitations = [...value.invitations];
  } else if (Object.hasOwn(value, 'invitations')) return null;
  for (const id of value.saga) {
    const event = SAGA.find((entry) => entry.id === id);
    if (!event || !eventAvailable(event, next)) return null;
    const position = value.eventBests[id];
    if (!meetsObjective(event, position)) return null;
    next.saga.push(id);
    next.eventBests[id] = position;
  }
  next.heatPoints = value.heatPoints;
  next.claims = claims;
  const bonuses =
    Object.values(next.eventBests).filter((place) => place <= 3).length * 2;
  for (const key of [
    'pilotStyle',
    'wins',
    'raceClaims',
    'cups',
    'trialTracks',
    'finishedCourses',
    'exoticShip',
  ])
    next[key] = copy(value[key]);
  if (
    !Number.isSafeInteger(value.finishes) ||
    value.finishes < next.wins ||
    value.finishes > 1000000 ||
    !Number.isSafeInteger(value.points) ||
    (IS_DEMO
      ? value.points !== 0
      : value.points < value.finishes ||
        value.points > value.finishes * 5 + bonuses) ||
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
  if (
    !readSpecials(next, value) ||
    (next.pilotStyle !== null && !pilotFinishAvailable(next.pilotStyle, next))
  )
    return null;
  // Only a disposable developer session can loan a hull via a URL override.
  if (
    !developer &&
    REWARDS.some(
      ({ kind, id, requirement }) =>
        kind === 'ship' &&
        next.claims.includes(id) !== next.saga.includes(requirement.eventId),
    )
  )
    return null;
  if (IS_DEMO) {
    if (Object.hasOwn(value, 'championship')) return null;
  } else if (next.cups.includes('apex')) {
    const scene = value.championship;
    if (
      !validScene(scene) ||
      !shipUnlocked(next, scene.shipId, developer) ||
      (scene.acknowledged && !worldChampion(next))
    )
      return null;
    next.championship = copy(scene);
  } else if (value.championship !== null) return null;
  if (value.completion !== null) {
    if (
      IS_DEMO ||
      !validScene(value.completion) ||
      !shipUnlocked(next, value.completion.shipId, developer)
    )
      return null;
    next.completion = copy(value.completion);
  }
  if (next.exoticShip && !next.claims.includes('exotic-slot')) return null;
  // Older careers may lack garage fields. Factory loan drives count toward
  // the hull's history, but only owned hulls can be customized.
  for (const key of ['shipStats', 'appearances', 'savedLooks', 'tuning']) {
    if (!Object.hasOwn(value, key)) continue;
    const records = value[key];
    if (!records || typeof records !== 'object' || Array.isArray(records))
      return null;
    for (const [id, raw] of Object.entries(records)) {
      if (!CAREER_SHIPS.includes(id)) return null;
      let record = raw;
      if (key === 'shipStats') {
        if (!validShipStats(record)) return null;
      } else {
        if (!shipUnlocked(next, id, developer)) return null;
        if (key === 'tuning') {
          record = readTuning(raw);
          if (!record) return null;
          if (!Object.keys(record).length) continue;
        } else if (key === 'savedLooks') {
          record = readSavedLooks(raw, next);
          if (!record) return null;
        } else {
          record = migrateAppearance(raw);
          if (!validAppearance(record, next)) return null;
        }
      }
      next[key][id] = copy(record);
    }
  }
  const equipment = availableEquipment(next);
  for (const shipId of CAREER_SHIPS) {
    const saved = value.loadouts[shipId];
    if (!Array.isArray(saved) || saved.length !== next.loadouts[shipId].length)
      return null;
    const slots = Array.from(saved, (id) =>
      id === 'stabilizer' ? 'thrusters' : id,
    );
    const limit = equipmentCapacity(next, shipId);
    if (
      slots.some(
        (id, i) =>
          id !== null &&
          (i >= limit || !equipment.some((item) => item.id === id)),
      ) ||
      new Set(slots.filter(Boolean)).size !== slots.filter(Boolean).length
    )
      return null;
    next.loadouts[shipId] = slots;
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
export function availableEquipment(profile) {
  return IS_DEMO
    ? AVAILABLE_EQUIPMENT
    : AVAILABLE_EQUIPMENT.filter((item) =>
        profile.claims.includes(`equipment-${item.id}`),
      );
}
export function equippedItems(profile, shipId) {
  return (profile.loadouts[shipId] ?? [])
    .slice(0, equipmentCapacity(profile, shipId))
    .map((id) =>
      AVAILABLE_EQUIPMENT.some((item) => item.id === id) ? id : null,
    );
}
export function sessionBuild(profile, shipId, { stock = false, event } = {}) {
  const tuning =
    !stock && !event?.ship && !event?.tutorial && profile.tuning?.[shipId];
  const build = {
    version: 1,
    enhancements: stock ? {} : enhancementRanks(profile),
    equipment: stock ? [] : equippedItems(profile, shipId),
    ...(tuning && { tuning: { ...tuning } }),
  };
  return event && !stock ? eventBuild(event, build, profile) : build;
}
// Race-only eligibility stays separate from equipped gear and trial identity.
export function sessionRivalSetup(profile, shipId) {
  return {
    equipmentPool: availableEquipment(profile).map((item) => item.id),
    slots: equipmentCapacity(profile, shipId),
  };
}
export function buildIdentity(build) {
  const tuning = readTuning(build?.tuning);
  const tuned = tuning && Object.keys(tuning).length > 0;
  if (
    !build ||
    (!tuned &&
      !Object.values(build.enhancements ?? {}).some(Boolean) &&
      !build.equipment?.some(Boolean))
  )
    return null;
  return {
    version: 1,
    enhancements: Object.fromEntries(
      ENHANCEMENTS.map(({ id }) => [id, build.enhancements?.[id] ?? 0]),
    ),
    equipment: [...(build.equipment ?? [])],
    ...(tuned && { tuning }),
  };
}
export const progressPoints = (profile, requirement) =>
  profile.points - (requirement.freePlay ? (profile.heatPoints ?? 0) : 0);
function earned(profile, requirement) {
  if (requirement.eventId) return profile.saga.includes(requirement.eventId);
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
  if (requirement.eventId)
    return [Number(profile.saga.includes(requirement.eventId)), 1];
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
function clearCourse(profile, id) {
  if (!profile.finishedCourses.includes(id)) profile.finishedCourses.push(id);
  profile.legacyCourseCredits = profile.legacyCourseCredits.filter(
    (credit) => credit !== id,
  );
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
      const valid = validateProfile(JSON.parse(raw), { developer });
      if (valid) state = valid;
      else
        notice = IS_DEMO
          ? 'Demo career save could not be read.'
          : 'Career save could not be read. Import a backup to restore it.';
    }
  } catch {
    saved = false;
    notice = IS_DEMO
      ? 'Demo career storage is unavailable.'
      : 'Career storage is unavailable. Export your progress before closing.';
  }
  function persist(next) {
    state = next;
    try {
      storage().setItem(PROFILE_KEY, JSON.stringify(state));
      saved = true;
      notice = '';
    } catch {
      saved = false;
      notice = IS_DEMO
        ? 'Demo progress is kept for this session.'
        : 'Progress is kept for this session. Export a save before closing.';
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
  function setAppearance(id, appearance) {
    if (
      !shipUnlocked(state, id, developer) ||
      (appearance !== null && !validAppearance(appearance, state))
    )
      return false;
    const appearances = { ...state.appearances };
    if (appearance === null) delete appearances[id];
    else appearances[id] = copy(appearance);
    persist({ ...state, appearances });
    return true;
  }
  return {
    snapshot: () => ({ state: copy(state), saved, notice }),
    reload() {
      const next = validateProfile(JSON.parse(storage().getItem(PROFILE_KEY)), {
        developer,
      });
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
      if (!pilotFinishAvailable(id, state) || state.pilotStyle === id)
        return false;
      persist({ ...state, pilotStyle: id });
      return true;
    },
    setAppearance,
    setTuning(id, values) {
      const next = readTuning(values);
      if (!next || !shipUnlocked(state, id, developer)) return false;
      const tuning = { ...state.tuning };
      if (Object.keys(next).length) tuning[id] = next;
      else delete tuning[id];
      persist({ ...state, tuning });
      return true;
    },
    saveLook(id, index) {
      if (!validLookSlot(index) || !shipUnlocked(state, id, developer))
        return false;
      const slots = [...(state.savedLooks[id] ?? Array(LOOK_SLOTS).fill(null))];
      // An empty slot is null. Saving a factory hull is a real, usable look.
      slots[index] = copy(state.appearances[id] ?? FACTORY_APPEARANCE);
      persist({ ...state, savedLooks: { ...state.savedLooks, [id]: slots } });
      return true;
    },
    loadLook(id, index) {
      if (!validLookSlot(index)) return false;
      const look = state.savedLooks[id]?.[index];
      return (
        !!look && setAppearance(id, look.livery === 'factory' ? null : look)
      );
    },
    recordShipStats({ shipId, delta } = {}) {
      if (!CAREER_SHIPS.includes(shipId) || !validShipStats(delta, true))
        return false;
      const stats = addShipStats(shipStats(state, shipId), delta);
      if (!validShipStats(stats)) return false;
      persist({ ...state, shipStats: { ...state.shipStats, [shipId]: stats } });
      return true;
    },
    acknowledgeChampionship() {
      if (!pendingChampionship(state)) return false;
      const next = copy(state);
      next.championship.acknowledged = true;
      persist(next);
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
    acceptInvitation(id) {
      if (
        !tourOpen(state) ||
        state.invitations.includes(id) ||
        !knownInvitation(id)
      )
        return false;
      const next = copy(state);
      next.invitations.push(id);
      persist(next);
      return true;
    },
    completeEvent(id, position) {
      const event = SAGA.find((e) => e.id === id);
      if (!eventAvailable(event, state) || !meetsObjective(event, position))
        return [];
      const best = state.eventBests[id] ?? Infinity;
      if (position >= best) return [];
      const next = copy(state);
      if (!next.saga.includes(id)) {
        next.saga.push(id);
        if (id === 'bastion') next.invitations = [];
      }
      next.eventBests[id] = position;
      if (IS_DEMO) {
        persist(next);
        return [];
      }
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
      if (!IS_DEMO) {
        next.points += score - previous;
        if (campaignHeat) next.heatPoints += score - previous;
      }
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
      return award(next);
    },
    finishApex() {
      if (!IS_DEMO && !state.apexFinished)
        persist({ ...state, apexFinished: true });
    },
    recordCup(id, shipId = starterShip()) {
      if (!CUP_IDS.includes(id) || state.cups.includes(id)) return [];
      const next = copy(state);
      next.cups.push(id);
      // A Cups win can precede either contract. Retain its ship for the
      // ceremony and let worldChampion derive eligibility in either order.
      if (!IS_DEMO && id === 'apex') {
        if (!shipUnlocked(state, shipId, developer)) return [];
        next.apexFinished = true;
        next.championship = { shipId, acknowledged: false };
      }
      return award(next);
    },
    recordTrial(track, valid) {
      if (
        IS_DEMO ||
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
        !courseAvailable(id)
      )
        return false;
      const next = copy(state);
      clearCourse(next, id);
      persist(next);
      return true;
    },
    recordSpecial(id, best) {
      if (!specialAvailable(state, id)) return false;
      const mode = specialistModeForCourse(id).mode;
      if (!validSpecialBest(mode, best)) return false;
      const previous = state.specialBests[id];
      if (
        previous !== undefined &&
        (mode === 'freestyle' ? best <= previous : best >= previous)
      )
        return false;
      const next = copy(state);
      next.specialBests[id] = best;
      const first =
        !state.specials.includes(id) && (mode !== 'eliminator' || best === 1);
      if (first) {
        next.specials.push(id);
        clearCourse(next, id);
      }
      persist(next);
      return first;
    },
    equip(ship, slot, id, { swap = false } = {}) {
      if (
        !shipUnlocked(state, ship, developer) ||
        !state.loadouts[ship] ||
        !Number.isInteger(slot) ||
        slot < 0 ||
        slot >= equipmentCapacity(state, ship) ||
        (id !== null &&
          !availableEquipment(state).some((item) => item.id === id))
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
