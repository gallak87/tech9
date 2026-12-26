import { specialistModeForCourse } from '../levels/access.js';
import { REWARDS } from './catalog.js';
import { IS_DEMO, QUAD_CORE_CUPS } from './edition.js';
import { hasFleet } from './profile.js';
import { SAGA, eventAvailable, nextEvent } from './saga.js';

// Always point at something the pilot can enter now, even when the item is
// several races away. Starting a race still goes through the normal setup.
export function collectionTarget(profile, id) {
  if (IS_DEMO || profile.claims.includes(id)) return null;
  const reward = REWARDS.find((item) => item.id === id);
  const course = specialistModeForCourse(id);
  if (!reward && !course?.levelIds.includes(id)) return null;
  const current = nextEvent(profile);
  if (!hasFleet(profile)) return { mode: 'campaign', event: current };

  if (course) return { mode: course.mode, levelId: id };

  const { requirement } = reward;
  if (requirement.eventId) {
    const event = SAGA.find((entry) => entry.id === requirement.eventId);
    return {
      mode: 'campaign',
      event: eventAvailable(event, profile) ? event : current,
    };
  }
  if (current?.reward === id) return { mode: 'campaign', event: current };
  if (requirement.cup) return { mode: 'cup', cupId: requirement.cup };
  if (requirement.cups) {
    const cupId = QUAD_CORE_CUPS.find((cup) => !profile.cups.includes(cup));
    return cupId ? { mode: 'cup', cupId } : null;
  }
  // Clean records can be banked before Boost I. Once banked, the only
  // remaining prerequisite is race progress.
  if (requirement.trials > profile.trialTracks.length)
    return { mode: 'time-trial' };
  return { mode: 'race' };
}
