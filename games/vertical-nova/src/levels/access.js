import {
  DEMO_CUP_TRACKS,
  DEMO_LEVELS,
  IS_DEMO,
} from '../progression/edition.js';
import { canonicalLevelId } from './aliases.js';

export const BONUS_LEVEL_IDS = Object.freeze(['ravel', 'nomad', 'oriel']);
// Quick Race has free access to every specialist course in the full game.
// The order here applies to the optional Campaign chapter only.
export const SPECIAL_MODES = Object.freeze(
  [
    {
      mode: 'freestyle',
      label: 'Freestyle',
      levelIds: ['zephyr-skywell', 'freestyle-oriel', 'freestyle-ravel'],
    },
    {
      mode: 'eliminator',
      label: 'Eliminator',
      levelIds: [
        'eliminator-glasswake',
        'eliminator-saffron',
        'eliminator-nomad',
      ],
    },
    {
      mode: 'interceptor',
      label: 'Interceptor',
      levelIds: ['interceptor', 'interceptor-helion', 'interceptor-nightweir'],
    },
  ].map((entry) =>
    Object.freeze({ ...entry, levelIds: Object.freeze(entry.levelIds) }),
  ),
);
export const COURSE_IDS = Object.freeze(
  SPECIAL_MODES.flatMap(({ levelIds }) => levelIds),
);

export function specialistMode(mode) {
  return SPECIAL_MODES.find((entry) => entry.mode === mode) ?? null;
}

export function specialistModeForCourse(id) {
  if (typeof id !== 'string') return null;
  id = canonicalLevelId(id);
  return SPECIAL_MODES.find((entry) => entry.levelIds.includes(id)) ?? null;
}

export function modeAvailable(mode) {
  return !IS_DEMO || !specialistMode(mode);
}

export function courseAvailable(id) {
  return !IS_DEMO && !!specialistModeForCourse(id);
}

export function courseEarned(id, profile) {
  id = canonicalLevelId(id);
  return (
    !IS_DEMO &&
    COURSE_IDS.includes(id) &&
    !!(
      profile?.finishedCourses?.includes(id) ||
      profile?.legacyCourseCredits?.includes(id)
    )
  );
}

export function courseCollection(profile) {
  const finished = new Set(profile?.finishedCourses);
  const courses = SPECIAL_MODES.flatMap(({ mode, label, levelIds }) =>
    levelIds.map((id, index) => ({
      id,
      mode,
      label,
      index,
      available: !IS_DEMO,
      completed: finished.has(id),
      collected: courseEarned(id, profile),
    })),
  );
  return {
    total: courses.length,
    completed: courses.filter((course) => course.completed).length,
    collected: courses.filter((course) => course.collected).length,
    courses,
  };
}

export function levelAvailable(
  id,
  { complete = false, exhibition = false, developer = false } = {},
) {
  id = canonicalLevelId(id);
  if (IS_DEMO) return (exhibition ? DEMO_LEVELS : DEMO_CUP_TRACKS).includes(id);
  return !BONUS_LEVEL_IDS.includes(id) || complete || developer;
}

export const previewSelectable = levelAvailable;

export function lockedLevelMessage(id) {
  const entry = specialistModeForCourse(id);
  if (entry)
    return IS_DEMO ? `${entry.label} is available in the full game.` : '';
  return 'Complete all 37 career unlocks to open this course.';
}

export function filterAvailableLevels(levels, access = {}) {
  return levels.filter(({ id }) => levelAvailable(id, access));
}
