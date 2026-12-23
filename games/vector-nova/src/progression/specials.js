import { apexOpen } from './saga.js';
import {
  SPECIAL_MODES,
  specialistModeForCourse,
  specialistMode,
} from '../levels/access.js';

// An early run from Cups counts, but the chapter stays behind the contracts.
export const specialsOpen = (profile) =>
  !!profile && apexOpen(profile) && profile.apexFinished === true;

export function specialAvailable(profile, id) {
  const entry = specialistModeForCourse(id);
  if (!entry || !entry.levelIds.includes(id) || !specialsOpen(profile))
    return false;
  return entry.levelIds
    .slice(0, entry.levelIds.indexOf(id))
    .every((previous) => profile.specials.includes(previous));
}

export function specialist(profile, mode) {
  const entry = specialistMode(mode);
  return (
    !!entry &&
    specialsOpen(profile) &&
    entry.levelIds.every((id) => profile.specials.includes(id))
  );
}

export const tripleCrown = (profile) =>
  SPECIAL_MODES.every(({ mode }) => specialist(profile, mode));

// Each discipline has one numeric PB per course. Only Eliminator records an
// unsuccessful attempt (best place). Interceptor times are in seconds.
export function validSpecialBest(mode, value) {
  if (mode === 'freestyle') return Number.isSafeInteger(value) && value >= 0;
  if (mode === 'eliminator')
    return Number.isInteger(value) && value >= 1 && value <= 10;
  return mode === 'interceptor' && Number.isFinite(value) && value > 0;
}
