import {
  CAREER_SLOTS_KEY,
  createCareerSlots,
  createMemoryStorage,
} from '../src/progression/careers.js';
import {
  createProfileStore,
  shipUnlocked,
} from '../src/progression/profile.js';
import {
  OPENING,
  INVITATIONS,
  REQUIRED_INVITATIONS,
  CONTRACTS,
} from '../src/progression/saga.js';

// Quick Race, Editor and the first owned hull all open after the exhibition.
// Exercise the same two writes as a new player, without earning later rewards.
export function createVerificationProfile(storage) {
  const profile = createProfileStore(() => storage);
  profile.setPilotStyle('carbon');
  profile.completeEvent('delivery', 1);
  return profile;
}

// Earn the requested hull (or the whole fleet) without adding race or podium
// points. Tests control those separately through recordRace.
export function earnFleet(profile, shipId) {
  for (const event of OPENING) {
    profile.completeEvent(event.id, 5);
    if (shipId && shipUnlocked(profile.snapshot().state, shipId)) return;
  }
  for (const invitation of INVITATIONS.slice(0, REQUIRED_INVITATIONS)) {
    profile.acceptInvitation(invitation.id);
    for (const event of invitation.events) profile.completeEvent(event.id, 5);
  }
  for (const event of CONTRACTS) {
    profile.completeEvent(event.id, 5);
    if (event.ship === shipId) return;
  }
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
