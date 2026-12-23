import { DEMO_KIT_ICONS, IS_DEMO } from './edition.js';
import { availableCups, cupDefinition } from '../race/cup.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import {
  ENHANCEMENTS,
  enhancementRanks,
  upgradedHandling,
  REWARDS,
  RARITIES,
  requirementText,
} from './catalog.js';
import { hasFleet, rewardProgress, shipUnlocked } from './profile.js';
import { escapeHTML } from '../ui/html.js';
import {
  courseCollection,
  courseUnlockMessage,
  courseUnlockRequirement,
  MODE_UNLOCKS,
} from '../levels/access.js';
import { trackChallenge } from '../frontend/track-challenge.js';
import { careerUnlockProgress, isCareerComplete } from './completion.js';
import { collectionTarget } from './collection-target.js';
export { escapeHTML };
const paths = {
  speed: 'm4 17 8-10 8 10M7 17l5-6 5 6',
  acceleration: 'm5 17 7-5-7-5m8 10 7-5-7-5',
  handling: 'M5 18v-5a6 6 0 0 1 6-6h7m-4-4 4 4-4 4',
  braking: 'M5 5v14m14-14v14M8 8l4 4-4 4m8-8-4 4 4 4',
  boost: 'm13 3-8 11h6l-1 7 9-12h-6z',
  toughness: 'm12 3 8 4v5c0 5-8 9-8 9s-8-4-8-9V7zM8 12l3 3 5-6',
  jump: 'M4 19h16M7 11l5-7 5 7m-5-7v12',
  shield: 'm12 3 8 4v5c0 5-8 9-8 9s-8-4-8-9V7z',
  slipstream: 'M3 6h10l-3 4h11M3 18h10l-3-4h11',
  stabilizer: 'M3 12h18M12 3v18M5 5l4 4m10-4-4 4M5 19l4-4m10 4-4-4',
  equipment: 'M8 3h8l5 9-5 9H8l-5-9zM8 12h8m-4-4v8',
  lance: 'm5 19 14-14m-9 1 9-1-1 9M3 14l7 7',
  ship: 'm12 3 8 17-8-4-8 4z',
  exotic: 'm12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
};
export function rewardIcon(id, className = '') {
  if (
    IS_DEMO
      ? DEMO_KIT_ICONS.includes(id)
      : REWARDS.some((reward) => reward.id === id)
  )
    return `<img class="reward-icon reward-art ${className}" src="${assetURL(`assets/rewards/icons-v2/${id}.png`)}" width="128" height="128" alt="" aria-hidden="true" decoding="async">`;
  return `<svg class="reward-icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id] ?? paths.exotic}"/></svg>`;
}
const statValue = (handling, id) =>
  ({
    speed: handling.cruiseSpeed,
    acceleration: handling.thrust,
    handling: handling.turn,
    braking: handling.braking,
    boost: 100 / handling.boostDrain,
    toughness: 0,
  })[id];
export function performanceView(ship, profile, { stock = false } = {}) {
  const ranks = stock ? {} : enhancementRanks(profile);
  const effective = upgradedHandling(ship.handling, ranks);
  return `<div class="performance-grid" aria-label="Ship performance">${ENHANCEMENTS.map(
    (stat) => {
      const rank = ranks[stat.id] ?? 0;
      const gain = stat.gains[rank];
      const rated = ['speed', 'acceleration', 'handling', 'braking'].includes(
        stat.id,
      );
      const name = stat.id === 'speed' ? 'Speed' : stat.name;
      const unit = rated ? '/10' : stat.unit;
      const base = statValue(ship.handling, stat.id);
      const maximum =
        stat.id === 'toughness'
          ? 100
          : Math.max(...SHIPS.map((s) => statValue(s.handling, stat.id))) *
            (1 + stat.gains.at(-1));
      const value =
        stat.id === 'toughness' ? gain * 100 : statValue(effective, stat.id);
      const digits = stat.id === 'toughness' ? 0 : 1;
      const display = (v) => (rated ? (v / maximum) * 10 : v).toFixed(digits);
      // Round endpoints before subtracting so the visible parts add up to
      // the announced total. Keep the actual ratios for the segmented bar.
      const stockValue = display(base);
      const total = display(value);
      const delta = (Number(total) - Number(stockValue)).toFixed(digits);
      const baseWidth = (base / maximum) * 100;
      const notchScale = stat.id === 'toughness' ? 100 : baseWidth;
      const notches = Array.from({ length: rank }, (_, i) => {
        const width = notchScale * (stat.gains[i + 1] - stat.gains[i]);
        return `<span class="stat-notch" style="width:${width}%" title="${name} ${i + 1}"></span>`;
      }).join('');
      const label = `${name} ${total} ${unit}, ${rank ? `${Math.round(gain * 100)}% fleet improvement` : 'stock'}`;
      return `<div class="performance-stat" data-stat="${stat.id}"><div class="performance-label"><span>${name}</span><b>${stockValue}${rank ? `<em> +${delta}</em>` : ''} <small>${unit}</small></b></div><div class="enhancement-meter" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${rated ? 10 : maximum}" aria-valuenow="${total}" aria-valuetext="${label}"><span class="stat-base" style="width:${baseWidth}%"></span>${notches}</div></div>`;
    },
  ).join('')}</div>`;
}
// The results panel and on-track notices share one reveal order. Give Quad
// Core its own entrance, then fit the remaining cards before the toast fades.
export function rewardSequence(rewards) {
  const quad = rewards.find((reward) => reward.id === 'exotic-slot');
  const others = quad ? rewards.filter((reward) => reward !== quad) : rewards;
  const start = quad ? 880 : 0;
  const step = Math.min(
    85,
    Math.floor((1600 - start) / Math.max(1, others.length - 1)),
  );
  const sequence = others.map((reward, index) => ({
    reward,
    delay: start + index * step,
  }));
  if (quad) sequence.unshift({ reward: quad, delay: 0 });
  return sequence;
}
export function rewardsView(rewards, { heading = 'Earned this run' } = {}) {
  if (!rewards?.length) return '';
  const title = rewards.length > 3 ? `${heading} · ${rewards.length}` : heading;
  return `<section class="earned-rewards" aria-label="${heading}"><h3>${title}</h3><div>${rewardSequence(
    rewards,
  )
    .map(
      ({ reward, delay }) =>
        `<article class="earned-reward rarity-${reward.rarity}" data-reward-id="${escapeHTML(reward.id)}" style="--reward-delay:${delay}ms">${rewardIcon(reward.id)}<span><small>${RARITIES[reward.rarity]}${reward.kind === 'enhancement' ? ' · Fleet upgrade unlocked' : ''}</small><strong>${reward.name}</strong><p>${reward.description}${reward.kind === 'enhancement' ? ' · Applies automatically to every ship.' : ''}</p></span></article>`,
    )
    .join('')}</div></section>`;
}
export function courseRequirementText(id, access, catalog = []) {
  const requirement = courseUnlockRequirement(id, access);
  const previous = catalog.find((entry) => entry.id === requirement?.courseId);
  return previous
    ? `${requirement.winRequired ? 'Win' : 'Complete'} ${previous.name} to unlock this course.`
    : courseUnlockMessage(id, access);
}
export function courseResultsView(before, after, catalog = []) {
  if (IS_DEMO || !before) return '';
  const previous = courseCollection(before),
    current = courseCollection(after);
  const completed = current.courses.filter(
    (course) =>
      course.completed &&
      !previous.courses.find((old) => old.id === course.id)?.completed,
  );
  const opened = current.courses.filter(
    (course) =>
      course.available &&
      !previous.courses.find((old) => old.id === course.id)?.available,
  );
  if (!completed.length && !opened.length) return '';
  const title = (id) =>
    escapeHTML(catalog.find((entry) => entry.id === id)?.name ?? id);
  return `<section class="race-reward-progress course-result-progress"><h3>${completed.length ? 'Course complete' : 'New course unlocked'}</h3>${completed.map((course) => `<p>${title(course.id)} completed.</p>`).join('')}${opened.map((course) => `<p><strong>${title(course.id)}</strong> unlocked.</p>`).join('')}${completed.length && !opened.length ? '<p>All three courses in this mode are complete.</p>' : ''}</section>`;
}
export function cupProgressText(profile) {
  const cups = availableCups({ complete: isCareerComplete(profile) });
  const wins = cups.filter(({ id }) => profile.cups.includes(id)).length;
  return `${wins} / ${cups.length}`;
}

function destinationName(target, catalog) {
  if (target.mode === 'campaign') return target.event?.name ?? 'World Tour';
  if (target.mode === 'cup') return cupDefinition(target.cupId).name;
  if (target.mode === 'time-trial') return 'Time Trial';
  if (target.mode === 'race') return 'Quick Race';
  return (
    catalog.find((entry) => entry.id === target.levelId)?.name ?? target.mode
  );
}

function collectionAction(profile, id, label, catalog) {
  const target = collectionTarget(profile, id);
  if (!target) return `disabled aria-label="${escapeHTML(label)}"`;
  const action = 'Open ' + escapeHTML(destinationName(target, catalog));
  return `type="button" data-collection-item="${id}" aria-label="${escapeHTML(label)} · ${action}" title="${action}"`;
}

function collectionGoal(profile, requirement) {
  const [value, total] = rewardProgress(profile, requirement);
  const progress = value + '/' + total;
  if (requirement.points) {
    const kind = requirement.freePlay
      ? 'points outside Campaign'
      : 'race points';
    const alternative = requirement.event ? ' or ' + requirement.event : '';
    return `${progress} ${kind}${alternative}`;
  }
  if (requirement.trials) {
    const previous = REWARDS.find((entry) => entry.id === requirement.after);
    const prerequisite =
      previous && !profile.claims.includes(previous.id)
        ? ' · Requires ' + previous.name
        : '';
    return `${progress} clean Time Trial ${total === 1 ? 'track' : 'tracks'}${prerequisite}`;
  }
  return requirementText(requirement) + (total > 1 ? ' · ' + progress : '');
}

function rewardCard(profile, reward, catalog) {
  const { id, name, requirement } = reward;
  const owned = profile.claims.includes(id);
  const tag = owned ? 'article' : 'button';
  const label = name + (owned ? ' · Unlocked' : ' · Locked');
  const goal = owned ? '' : collectionGoal(profile, requirement);
  const attrs = owned
    ? `aria-label="${escapeHTML(label)}"`
    : collectionAction(profile, id, label + ' · ' + goal, catalog);
  const description =
    !owned && reward.kind === 'ship'
      ? ''
      : `<span class="reward-description">${escapeHTML(reward.description)}</span>`;
  return `<${tag} class="reward-milestone rarity-${reward.rarity} ${owned ? 'earned' : 'locked'}" ${attrs}>${rewardIcon(id)}<span class="reward-copy"><strong>${escapeHTML(name)}</strong>${description}${owned ? '' : `<small>${escapeHTML(goal)}</small>`}</span></${tag}>`;
}

function collectionMeter(progress) {
  return `<div class="career-progress-bar" role="progressbar" aria-label="Career unlocks" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.collected}" aria-valuetext="${progress.collected} of ${progress.total} unlocks collected" style="--reward-count:${progress.total}">${Array.from(
    { length: progress.total },
    (_, index) =>
      `<span class="career-progress-notch${index < progress.collected ? ' is-earned' : ''}" aria-hidden="true"></span>`,
  ).join('')}</div>`;
}
export function careerView(profile, { catalog = [] } = {}) {
  const progress = careerUnlockProgress(profile);
  const groups = [
    [
      'enhancements',
      'Fleet upgrades',
      REWARDS.filter((reward) => reward.kind === 'enhancement'),
    ],
    ['ships', 'Ships', REWARDS.filter((reward) => reward.kind === 'ship')],
    [
      'equipment',
      'Equipment',
      REWARDS.filter((reward) => ['equipment', 'exotic'].includes(reward.kind)),
    ],
  ].filter(([, , rewards]) => rewards.length);
  const roadmap = groups
    .map(([id, label, rewards]) => {
      const earned = rewards.filter((reward) =>
        profile.claims.includes(reward.id),
      ).length;
      return `<section class="career-reward-group"${earned === rewards.length ? ' tabindex="0"' : ''} data-reward-group="${id}" aria-label="${label}"><header><h2>${label}</h2><span>${earned} / ${rewards.length}</span></header><div class="reward-roadmap">${rewards
        .map((reward) => rewardCard(profile, reward, catalog))
        .join('')}</div></section>`;
    })
    .join('');
  const collection = courseCollection(profile);
  const access = {
    cupWins: profile.cups,
    finishedCourses: profile.finishedCourses ?? [],
  };
  const courses = `<section class="career-collection career-courses" aria-label="Course unlocks"><header class="career-collection-heading"><h2>Courses <small>${collection.unlocked} / ${collection.total} unlocked</small></h2><span>${collection.completed} completed</span></header><p class="career-collection-intro">Finish a Freestyle course or win an Eliminator or Interceptor event to open the next course.</p>${MODE_UNLOCKS.map(
    (mode) => {
      const entries = collection.courses.filter(
        (course) => course.mode === mode.mode,
      );
      const needsCup = entries[0].requirement?.type === 'cup';
      const groupGoal = needsCup ? `<span>Win ${mode.cupName}</span>` : '';
      return `<section class="career-course-group" aria-label="${mode.label} courses"><h3>${mode.label}${groupGoal}</h3><div class="career-course-grid">${entries
        .map((course) => {
          const name =
            catalog.find((entry) => entry.id === course.id)?.name ??
            `${mode.label} ${course.index + 1}`;
          const status = {
            locked: 'Locked',
            available: 'Available',
            completed: 'Completed',
          }[course.status];
          const message = courseRequirementText(course.id, access, catalog);
          const attrs = collectionAction(
            profile,
            course.id,
            [name, status, message].filter(Boolean).join(' · '),
            catalog,
          );
          const goal =
            needsCup || !message
              ? ''
              : `<span class="career-course-goal">${escapeHTML(message)}</span>`;
          return `<button class="career-course-card is-${course.status}" data-course="${course.id}" ${attrs}><span class="career-course-meta"><span class="career-course-tier">${trackChallenge(course.id)}</span><span class="career-course-status">${status}</span></span><strong>${escapeHTML(name)}</strong>${goal}</button>`;
        })
        .join('')}</div></section>`;
    },
  ).join('')}</section>`;
  return `<div class="career-summary menu-card"><strong>${progress.collected}<small> / ${progress.total} unlocks</small></strong><span>${profile.points} race points</span><span>${profile.finishes} finishes · ${profile.wins} wins</span><span>${cupProgressText(profile)} cup wins</span><span>${Math.min(profile.trialTracks.length, 2)} / 2 Time Trial tracks</span>${collectionMeter(progress)}</div><section class="career-unlocks" aria-label="Career unlock collection"><section class="career-collection career-gear" aria-label="Reward unlocks"><header class="career-collection-heading"><h2>Rewards <small>${progress.rewardCount} / ${REWARDS.length} collected</small></h2></header><details class="career-rules"><summary tabindex="0">How to earn rewards</summary><p class="career-intro">Earn ships in Campaign. Fleet upgrades apply automatically to every ship. First place earns 5 points, second earns 4 and third earns 3. Fourth and fifth earn 2 points. Every other finish earns 1. Freestyle medals and Interceptor results also count. Set clean Time Trial records on two different tracks for Boost upgrades. Collect all 37 unlocks to open Encore Cup.</p></details><div class="career-rewards">${roadmap}</div></section>${courses}</section>`;
}
export function shipLockText(profile, id) {
  if (!hasFleet(profile)) return 'Finish the factory exhibition.';
  if (shipUnlocked(profile, id)) return '';
  return requirementText(
    REWARDS.find((reward) => reward.ship === id).requirement,
  );
}
