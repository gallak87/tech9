import {
  CAREER_SLOTS_KEY,
  createCareerSlots,
  createMemoryStorage,
} from '../src/progression/careers.js';
import { createProfileStore } from '../src/progression/profile.js';

// Quick Race, Editor and the first owned hull all open after the exhibition.
// Exercise the same two writes as a new player, without earning later rewards.
export function createVerificationProfile(storage) {
  const profile = createProfileStore(() => storage);
  profile.setPilotStyle('carbon');
  profile.completeEvent('delivery', 1);
  return profile;
}

// Preserve the isolated career on reload so persistence assertions exercise production.
const storage = createMemoryStorage();
const careers = createCareerSlots({ storage: () => storage, now: () => 1 });
careers.create(1);
createVerificationProfile(careers.storageFor(1));
const entries = Array.from({ length: storage.length }, (_, index) => {
  const key = storage.key(index);
  return [key, storage.getItem(key)];
});
export const careerKey = (key) => `${CAREER_SLOTS_KEY}.slot.1.${key}`;

export async function seedVerificationCareer(context) {
  await context.addInitScript(
    ({ registryKey, entries }) => {
      if (localStorage.getItem(registryKey) === null)
        for (const [key, value] of entries) localStorage.setItem(key, value);
    },
    { registryKey: CAREER_SLOTS_KEY, entries },
  );
}
