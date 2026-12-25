import { DEMO_KIT_ICONS, IS_DEMO } from './edition.js';
import { availableCups, cupDefinition } from '../race/cup.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import { tunedHandling, TUNING_LIMIT } from '../ships/tuning.js';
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
  SPECIAL_MODES,
  specialistModeForCourse,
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
// Keep the /10 benchmark at the best upgraded chassis. Reserve room on
// each Garage meter for either end of its tuning range, even at neutral.
const maxRanks = Object.fromEntries(
  ENHANCEMENTS.map(({ id, gains }) => [id, gains.length - 1]),
);
const upgradedFleet = SHIPS.map(({ handling }) =>
  upgradedHandling(handling, maxRanks),
);
const metrics = [
  { id: 'speed', name: 'Speed', axis: 'power', read: (h) => h.cruiseSpeed },
  { id: 'acceleration', axis: 'power', read: (h) => h.thrust },
  { id: 'handling', axis: 'grip', read: (h) => h.turn },
  {
    id: 'grip',
    name: 'Magnetic grip',
    axis: 'grip',
    unit: '×',
    read: (h) => h.grip,
  },
  { id: 'boost', axis: 'boost', unit: 's', read: (h) => 100 / h.boostDrain },
  {
    id: 'intensity',
    name: 'Boost intensity',
    axis: 'boost',
    upgrade: 'acceleration',
    unit: 'm/s²',
    read: (h) => h.boostThrust - h.thrust,
  },
  {
    id: 'airbrake',
    name: 'Airbrake',
    axis: 'airbrake',
    unit: '×',
    read: (h) => h.airbrakeResponse ?? 1,
  },
  {
    id: 'air',
    name: 'Air steering',
    axis: 'air',
    unit: '×',
    read: (h) => h.airControl ?? 1,
  },
  { id: 'braking', read: (h) => h.braking },
  { id: 'toughness', unit: '%', read: (_, gain = 0) => gain * 100 },
].map(({ id, name, axis, unit = '/10', upgrade = id, read }) => {
  const stat = ENHANCEMENTS.find((entry) => entry.id === upgrade);
  const benchmark =
    id === 'toughness' ? 100 : Math.max(...upgradedFleet.map(read));
  const limits = axis
    ? upgradedFleet.flatMap((h) =>
        [-TUNING_LIMIT, TUNING_LIMIT].map((step) =>
          read(tunedHandling(h, { [axis]: step })),
        ),
      )
    : [];
  return {
    id,
    name: name ?? stat.name,
    axis,
    unit,
    upgrade,
    read,
    gains: stat?.gains,
    benchmark,
    ceiling: Math.max(benchmark, ...limits),
  };
});
const inspectionMetrics = ENHANCEMENTS.map(({ id }) =>
  metrics.find((entry) => entry.id === id),
);

// Initial rendering and live slider updates share the same values and scale.
export function performanceRows(
  ship,
  profile,
  { stock = false, tuning, garage = true } = {},
) {
  const ranks = stock ? {} : enhancementRanks(profile);
  const fleet = upgradedHandling(ship.handling, ranks);
  const tuned = stock ? fleet : tunedHandling(fleet, tuning);
  return (garage ? metrics : inspectionMetrics).map((metric) => {
    const { name, unit, read, gains, upgrade, benchmark, ceiling } = metric;
    const rank = ranks[upgrade] ?? 0;
    const gain = gains?.[rank] ?? 0;
    const base = read(ship.handling);
    const value = read(fleet, gain);
    const adjusted = read(tuned, gain);
    const scale = garage ? ceiling : Math.max(benchmark, adjusted);
    const rate = (v) => (unit === '/10' ? (v / benchmark) * 10 : v);
    const before = rate(value);
    const after = rate(adjusted);
    // A single speed step can be smaller than a tenth of a point. Avoid
    // rounding it away, or showing a phantom step from floating point noise.
    const fine =
      before.toFixed(1) === after.toFixed(1) &&
      before.toFixed(2) !== after.toFixed(2);
    const digits = unit === '%' ? 0 : unit === '×' || fine ? 2 : 1;
    const stockValue = rate(base).toFixed(digits);
    const fleetValue = Number(before.toFixed(digits));
    const total = after.toFixed(digits);
    const offset = Number(total) - fleetValue;
    const change = Math.abs(offset).toFixed(digits);
    const direction = offset > 0 ? 'gain' : offset < 0 ? 'loss' : 'inactive';
    const delta = offset ? (offset > 0 ? '↑ ' : '↓ ') + change : '';
    const baseline = rank
      ? `${Math.round(gain * 100)}% fleet improvement`
      : 'stock';
    const adjustment = offset
      ? `, tuning ${offset > 0 ? '+' : '−'}${change}`
      : '';
    return {
      ...metric,
      rank,
      total,
      delta,
      direction,
      label: `${name} ${total} ${unit}, ${baseline}${adjustment}`,
      max: garage
        ? Number(rate(scale).toFixed(digits))
        : Math.max(rate(scale), Number(total)),
      baseWidth: (base / scale) * 100,
      left: `${(Math.min(value, adjusted) / scale) * 100}%`,
      width: offset ? `${(Math.abs(adjusted - value) / scale) * 100}%` : '0%',
      stockValue,
      fleetGain: (fleetValue - Number(stockValue)).toFixed(digits),
    };
  });
}

function upgradeSegments({ id, upgrade, gains, rank, name, baseWidth }) {
  // Acceleration also improves boost kick, but awards only one set of ranks.
  if (rank && id !== upgrade)
    return `<span class="stat-bonus" style="width:${baseWidth * gains[rank]}%" title="Acceleration ${rank}"></span>`;
  const scale = id === 'toughness' ? 100 : baseWidth;
  return Array.from({ length: rank }, (_, i) => {
    const width = scale * (gains[i + 1] - gains[i]);
    return `<span class="stat-notch" style="width:${width}%" title="${name} ${i + 1}"></span>`;
  }).join('');
}

export function performanceView(
  ship,
  profile,
  { stock, tuning, garage = !!tuning } = {},
) {
  const rows = performanceRows(ship, profile, { garage, stock, tuning });
  const bars = rows.map((row) => {
    const { id, axis, name, unit, rank, total, delta, label, max, baseWidth } =
      row;
    const axisAttr = garage && axis ? ` data-axis="${axis}"` : '';
    const display = garage
      ? `<span class="stat-total">${total}</span> <small>${unit}</small> <span class="tune-value">${delta}</span>`
      : `${row.stockValue}${rank ? `<em> +${row.fleetGain}</em>` : ''} <small>${unit}</small>`;
    const marker = garage
      ? `<span class="stat-tuning ${row.direction}" style="left:${row.left};width:${row.width}"></span>`
      : '';
    return `<div class="performance-stat" data-stat="${id}"${axisAttr}><div class="performance-label"><span>${name}</span><b>${display}</b></div><div class="enhancement-meter" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${total}" aria-valuetext="${label}"><span class="stat-base" style="width:${baseWidth}%"></span>${upgradeSegments(row)}${marker}</div></div>`;
  });
  return `<div class="performance-grid" aria-label="Ship performance">${bars.join('')}</div>`;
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
export function earnedIcon(reward) {
  return reward.iconURL
    ? `<img class="reward-icon" src="${escapeHTML(reward.iconURL)}" alt="" aria-hidden="true" decoding="async">`
    : rewardIcon(reward.id);
}
export function rewardsView(rewards, { heading = 'Earned this run' } = {}) {
  if (!rewards?.length) return '';
  const title = rewards.length > 3 ? `${heading} · ${rewards.length}` : heading;
  return `<section class="earned-rewards" aria-label="${heading}"><h3>${title}</h3><div>${rewardSequence(
    rewards,
  )
    .map(
      ({ reward, delay }) =>
        `<article class="earned-reward rarity-${reward.rarity}" data-reward-id="${escapeHTML(reward.id)}" style="--reward-delay:${delay}ms">${earnedIcon(reward)}<span><small>${reward.label ?? RARITIES[reward.rarity]}${reward.kind === 'enhancement' ? ' · Fleet upgrade unlocked' : ''}</small><strong>${reward.name}</strong><p>${reward.description}${reward.kind === 'enhancement' ? ' · Applies automatically to every ship.' : ''}</p></span></article>`,
    )
    .join('')}</div></section>`;
}
export function courseResultsView(
  before,
  after,
  catalog = [],
  specialId = null,
) {
  if (IS_DEMO || !before) return '';
  const key = specialId ? 'specials' : 'finishedCourses';
  const id = after[key].find((id) => !before[key].includes(id));
  const mode = specialistModeForCourse(id);
  if (!mode) return '';
  const title = (id) =>
    escapeHTML(catalog.find((entry) => entry.id === id)?.name ?? id);
  const count = mode.levelIds.filter((id) => after[key].includes(id)).length;
  const next = specialId && mode.levelIds[count];
  const detail =
    count === mode.levelIds.length
      ? 'All three courses in this mode are complete.'
      : next
        ? `Next up · ${title(next)}`
        : `${mode.label} · ${count} / ${mode.levelIds.length} complete`;
  return `<section class="race-reward-progress course-result-progress"><h3>${specialId ? 'Special complete' : 'Course complete'}</h3><p>${title(id)} completed.</p><p>${detail}</p></section>`;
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
  const credits = collection.collected - collection.completed;
  const courses = `<section class="career-collection career-courses" aria-label="Course collection"><header class="career-collection-heading"><h2>Courses <small>${collection.collected} / ${collection.total} collected</small></h2>${credits ? `<span>${collection.completed} completed · ${credits} legacy</span>` : ''}</header><p class="career-collection-intro">Complete a ranked Freestyle run or win in Eliminator or Interceptor. Play in Quick Race or Campaign Specials. Each course counts once.${credits ? ' Legacy credits keep progress earned in earlier versions.' : ''}</p>${SPECIAL_MODES.map(
    (mode) => {
      const entries = collection.courses.filter(
        (course) => course.mode === mode.mode,
      );
      const groupGoal = `<span>${entries.filter((course) => course.collected).length} / ${entries.length}</span>`;
      return `<section class="career-course-group" aria-label="${mode.label} courses"><h3>${mode.label}${groupGoal}</h3><div class="career-course-grid">${entries
        .map((course) => {
          const name =
            catalog.find((entry) => entry.id === course.id)?.name ??
            `${mode.label} ${course.index + 1}`;
          const status = course.completed
            ? 'Completed'
            : course.collected
              ? 'Legacy credit'
              : 'Available';
          const attrs = collectionAction(
            profile,
            course.id,
            name + ' · ' + status,
            catalog,
          );
          return `<button class="career-course-card is-${course.collected ? 'completed' : 'available'}" data-course="${course.id}" ${attrs}><span class="career-course-meta"><span class="career-course-tier">${trackChallenge(course.id)}</span><span class="career-course-status">${status}</span></span><strong>${escapeHTML(name)}</strong></button>`;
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
