import {
  CAREER_SLOTS_KEY,
  createMemoryStorage,
} from '../../src/progression/careers.js';
import { DEMO_CAREER_SLOTS_KEY } from '../../src/progression/edition.js';
import {
  createVerificationProfile,
  earnFleet,
} from '../verification-career.mjs';
import { COURSE_IDS } from '../../src/levels/access.js';
import {
  createCupStore,
  cupStandings,
  cupComplete,
} from '../../src/race/cup.js';
import { createCupCollection } from '../../src/progression/cup-collection.js';
import { createSaveTransfer } from '../../src/progression/save-transfer.js';

// These helpers run under Node, outside the renderer's build-time edition.
export const registryKey = (edition) =>
  edition === 'demo' ? DEMO_CAREER_SLOTS_KEY : CAREER_SLOTS_KEY;

// The external verifier observes public storage; release code has no test hooks.
export function activeCareerKey(registry, key, edition) {
  if (
    registry?.version !== 1 ||
    ![1, 2, 3].includes(registry.active) ||
    !registry.slots?.[registry.active - 1]
  )
    throw new Error('Desktop verification requires a selected career.');
  return `${registryKey(edition)}.slot.${registry.active}.${key}`;
}

// Drive the packaged Campaign import UI without writing renderer storage.
export async function importCareer(text, { click, wait, evaluate }) {
  await click('.menu-top-tabs [data-action="career"]');
  await click('[data-action="saga-collection"]');
  await wait(`!!document.querySelector('[data-save-file]')`);
  await evaluate(`(() => {
    const input = document.querySelector('[data-save-file]');
    const files = new DataTransfer();
    files.items.add(new File([${JSON.stringify(text)}], 'desktop-career.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await click('[data-confirm-import]');
  await wait(
    `document.querySelector('.progression-notice')?.textContent.includes('Save imported.')`,
  );
}

// Start packaged Quick Race and Editor checks with just the exhibition completed.
export function starterCareerSave() {
  const storage = createMemoryStorage();
  return createSaveTransfer({
    profileStore: createVerificationProfile(storage),
    cupStore: createCupStore(() => storage),
    storage: () => storage,
  }).export();
}

// Earn the three hull rewards through normal CPU stores, then export a complete
// current save for the public import flow. No developer flags or raw unlock keys.
export function unlockedCareerSave({ complete = false } = {}) {
  const storage = createMemoryStorage();
  const profileStore = createVerificationProfile(storage);
  earnFleet(profileStore);
  const cupStore = createCupStore(() => storage);
  const cupCollection = createCupCollection(() => storage);
  for (const id of complete
    ? ['founders', 'frontier', 'horizon', 'apex']
    : ['founders', 'frontier', 'horizon']) {
    cupStore.start(id, 'shrike', 'easy');
    const field = cupStandings(cupStore.snapshot().state).map((row) => row.id);
    while (!cupComplete(cupStore.snapshot().state)) {
      cupStore.finish({
        standings: field.map((racer, index) => ({
          id: racer,
          finished: true,
          valid: true,
          totalTime: racer === 'player' ? 60 : 70 + index,
        })),
      });
      if (!cupComplete(cupStore.snapshot().state)) cupStore.next();
    }
    cupCollection.award(cupStore.snapshot().state);
    profileStore.recordCup(id);
    cupStore.abandon();
  }
  if (complete) {
    profileStore.acknowledgeChampionship();
    for (const id of COURSE_IDS) profileStore.recordCourseFinish(id);
    for (let i = 0; i < 24; i++)
      profileStore.recordRace({ id: `release-check-${i}`, won: true });
    profileStore.recordTrial('nacre', true);
    profileStore.recordTrial('orbital', true);
  }
  return createSaveTransfer({
    profileStore,
    cupStore,
    cupCollection,
    storage: () => storage,
  }).export();
}
