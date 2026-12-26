import { REWARDS } from './catalog.js';
import { IS_DEMO } from './edition.js';
import { COURSE_IDS, SPECIAL_MODES, courseEarned } from '../levels/access.js';

function collectedItems(profile) {
  if (IS_DEMO) return [];
  const claims = new Set(profile?.claims ?? []);
  return [
    ...REWARDS.map(({ id }) => ({
      id,
      kind: 'reward',
      collected: claims.has(id),
    })),
    ...COURSE_IDS.map((id) => ({
      id,
      kind: 'course',
      collected: courseEarned(id, profile),
    })),
  ];
}

// Playing a course and earning its collection credit are separate. The nine
// Campaign medals and their cosmetic rewards do not inflate the 37-item total.
export function careerUnlockProgress(profile) {
  const items = collectedItems(profile);
  return {
    collected: items.filter((item) => item.collected).length,
    total: items.length,
    rewardCount: items.filter(
      (item) => item.kind === 'reward' && item.collected,
    ).length,
    courseCount: items.filter(
      (item) => item.kind === 'course' && item.collected,
    ).length,
    items,
  };
}

export function isCareerComplete(profile) {
  return (
    !IS_DEMO &&
    Array.isArray(profile?.claims) &&
    collectedItems(profile).every((item) => item.collected)
  );
}

export function remainingModeUnlocks(profile) {
  const claims = new Set(profile?.claims ?? []);
  const counts = {
    race: 0,
    cup: 0,
    freestyle: 0,
    eliminator: 0,
    interceptor: 0,
    'time-trial': 0,
    practice: 0,
  };
  for (const reward of REWARDS) {
    if (claims.has(reward.id)) continue;
    const requirement = reward.requirement;
    if (requirement.points || requirement.finishes) {
      counts.race++;
      counts.cup++;
    } else if (requirement.trials) counts['time-trial']++;
    else if (requirement.cup || requirement.cups) counts.cup++;
  }
  if (!IS_DEMO)
    for (const { mode, levelIds } of SPECIAL_MODES)
      counts[mode] = levelIds.filter((id) => !courseEarned(id, profile)).length;
  return counts;
}
