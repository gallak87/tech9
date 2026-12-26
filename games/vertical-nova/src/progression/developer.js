import { CUP_COLLECTION_KEY, createCupCollection } from './cup-collection.js';
import { createMemoryStorage } from './careers.js';
// Dynamically imported only by browser builds. Never a durable career writer.
import {
  freshProfile,
  PROFILE_KEY,
  createProfileStore,
  validateProfile,
  equipmentCapacity,
  starterShip,
} from './profile.js';
import { IS_DEMO } from './edition.js';
import { SAGA, INVITATIONS } from './saga.js';
import { REWARDS, AVAILABLE_EQUIPMENT } from './catalog.js';
import { CUPS, CUP_STORAGE_KEY, createCupStore } from '../race/cup.js';
import { RACE_OPPONENTS } from '../race/roster.js';
import { PILOT_FINISHES } from '../ships/pilot-finishes.js';
import {
  SHIPS,
  loadShipSelection,
  saveShipSelection,
} from '../ships/catalog.js';
import { COURSE_IDS } from '../levels/access.js';

const PAINT_KEY = 'vertical-nova.dev2.paint.v1';

// Keep paint and tuning across reloads of this tab. Race state and URL overrides
// always come from the new session, even if storage is stale or unavailable.
function restoreGarage(state, tabStorage) {
  try {
    const saved = JSON.parse(tabStorage()?.getItem(PAINT_KEY) ?? 'null');
    if (!saved) return;
    const { appearances, savedLooks, tuning = {} } = saved;
    const restored = validateProfile(
      { ...state, appearances, savedLooks, tuning },
      { developer: true },
    );
    if (restored) {
      state.appearances = restored.appearances;
      state.savedLooks = restored.savedLooks;
      state.tuning = restored.tuning;
    }
  } catch {
    // Opening a sandbox must still work with blocked or malformed storage.
  }
}

export function createDeveloperSession(
  parameters,
  sourceStorage = null,
  tabStorage = () => globalThis.sessionStorage,
) {
  const storage = createMemoryStorage();
  const completionShowcase =
    !IS_DEMO &&
    ['1', '2'].includes(parameters.get('dev')) &&
    parameters.get('showcase') === '1';
  const fullCollection =
    !IS_DEMO && (parameters.get('dev') === '2' || completionShowcase);
  if (!fullCollection && sourceStorage)
    for (let i = 0; i < sourceStorage.length; i++) {
      const key = sourceStorage.key(i);
      if (key !== null) storage.setItem(key, sourceStorage.getItem(key));
    }
  const state = fullCollection
    ? freshProfile()
    : sourceStorage
      ? createProfileStore(() => sourceStorage).snapshot().state
      : freshProfile();
  // Skip first-time setup only in the temporary playtest copy.
  if (state.pilotStyle === null) state.pilotStyle = PILOT_FINISHES[0].id;
  // Seed the menu, Quad Core and URL overrides from the same sandbox ship.
  const shipId =
    SHIPS.find((ship) => ship.id === parameters.get('ship'))?.id ??
    (fullCollection ? loadShipSelection(storage).id : starterShip());
  if (fullCollection) {
    saveShipSelection(shipId, storage);
    state.wins = 24;
    state.finishes = 24;
    state.points = 120;
    state.cups = CUPS.map((cup) => cup.id);
    state.saga = SAGA.map(({ id }) => id);
    state.eventBests = Object.fromEntries(state.saga.map((id) => [id, 5]));
    state.invitations = INVITATIONS.map(({ id }) => id);
    state.championship = { shipId, acknowledged: true };
    state.apexFinished = true;
    state.trialTracks = ['orbital', 'nacre'];
    state.claims = REWARDS.map((reward) => reward.id);
    state.finishedCourses = [...COURSE_IDS];
    state.exoticShip =
      SHIPS.find((s) => s.id === parameters.get('exotic'))?.id ?? shipId;
    for (const ship of SHIPS)
      state.loadouts[ship.id] = [
        'jump',
        'injector',
        ...(state.exoticShip === ship.id
          ? ['deflector', 'lance']
          : [null, null]),
      ];
  }
  const rank = Number(parameters.get('upgrades'));
  if (
    !IS_DEMO &&
    parameters.has('upgrades') &&
    Number.isInteger(rank) &&
    rank >= 0 &&
    rank <= 3
  ) {
    state.claims = state.claims.filter(
      (id) => !REWARDS.some((r) => r.id === id && r.kind === 'enhancement'),
    );
    state.claims.push(
      ...REWARDS.filter((r) => r.kind === 'enhancement' && r.rank <= rank).map(
        (r) => r.id,
      ),
    );
  }
  const loadout = [
    ...new Set(
      parameters
        .get('equipment')
        ?.split(',')
        .filter((id) => AVAILABLE_EQUIPMENT.some((item) => item.id === id)) ??
        [],
    ),
  ];
  if (loadout?.length) {
    if (shipId !== starterShip() && !state.claims.includes(`ship-${shipId}`))
      state.claims.push(`ship-${shipId}`);
    if (!IS_DEMO) {
      for (const id of loadout)
        if (!state.claims.includes(`equipment-${id}`))
          state.claims.push(`equipment-${id}`);
    }
    state.loadouts[shipId] = state.loadouts[shipId].map((_, i) =>
      i < equipmentCapacity(state, shipId) ? (loadout[i] ?? null) : null,
    );
  }
  const cup = CUPS.find((entry) => entry.id === parameters.get('cup'));
  if (cup && parameters.get('event') === 'final') {
    const store = createCupStore(() => storage);
    if (shipId !== starterShip() && !state.claims.includes(`ship-${shipId}`))
      state.claims.push(`ship-${shipId}`);
    const saved = store.start(cup.id, shipId, 'easy');
    saved.eventIndex = cup.tracks.length - 1;
    saved.results = Array.from({ length: saved.eventIndex }, () =>
      ['player', ...RACE_OPPONENTS.map((r) => r.id)].map((id, i) => ({
        id,
        status: 'finished',
        timeMs: 120000 + i * 1000,
      })),
    );
    storage.setItem(CUP_STORAGE_KEY, JSON.stringify(saved));
  }
  const trophies = fullCollection
    ? Object.fromEntries(
        CUPS.map((cup) => [
          cup.id,
          {
            earnedAt: Date.now(),
            difficulty: 'hard',
            points: cup.tracks.length * 25,
          },
        ]),
      )
    : sourceStorage
      ? createCupCollection(() => sourceStorage).snapshot().cups
      : {};
  if (completionShowcase) {
    state.cups = state.cups.filter((id) => id !== 'encore');
    delete trophies.encore;
  }
  storage.setItem(
    CUP_COLLECTION_KEY,
    JSON.stringify({ version: 1, cups: trophies }),
  );
  const keepGarage = fullCollection && !completionShowcase;
  if (keepGarage) restoreGarage(state, tabStorage);
  storage.setItem(PROFILE_KEY, JSON.stringify(state));
  const profileStore = createProfileStore(() => storage, { developer: true });
  if (completionShowcase) profileStore.queueCompletion(shipId);
  if (keepGarage)
    profileStore.subscribe(({ appearances, savedLooks, tuning }) => {
      try {
        tabStorage()?.setItem(
          PAINT_KEY,
          JSON.stringify({ appearances, savedLooks, tuning }),
        );
      } catch {
        // Keep editing the in-memory look if the browser denies writes.
      }
    });
  return {
    profileStore,
    storage: () => storage,
    parameters: new URLSearchParams(parameters),
  };
}
