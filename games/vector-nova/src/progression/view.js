import { DEMO_KIT_ICONS, IS_DEMO } from './edition.js';
import { availableCups, cupDefinition } from '../race/cup.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import { tunedHandling, tuningDeltas } from '../ships/tuning.js';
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
const statValue = (handling, id) =>
  ({
    speed: handling.cruiseSpeed,
    acceleration: handling.thrust,
    handling: handling.turn,
    braking: handling.braking,
    boost: 100 / handling.boostDrain,
    toughness: 0,
  })[id];
export function performanceView(ship, profile, { stock = false, tuning } = {}) {
  const ranks = stock ? {} : enhancementRanks(profile);
  const effective = upgradedHandling(ship.handling, ranks);
  const tuned = stock ? effective : tunedHandling(effective, tuning);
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
      const adjusted =
        stat.id === 'toughness' ? value : statValue(tuned, stat.id);
      const changed = adjusted !== value;
      // A tuned leader can exceed the ten-point fleet benchmark. Give its
      // cyan segment headroom without changing anyone's stock rating.
      const scale = Math.max(maximum, adjusted);
      const rating = (v) => (rated ? (v / maximum) * 10 : v);
      const digits =
        stat.id === 'toughness'
          ? 0
          : changed && rating(value).toFixed(1) === rating(adjusted).toFixed(1)
            ? 2
            : 1;
      const display = (v) => rating(v).toFixed(digits);
      // Round endpoints before subtracting so the visible parts add up to
      // the announced total. Keep the actual ratios for the segmented bar.
      const stockValue = display(base);
      const fleet = display(value);
      const total = display(adjusted);
      const delta = (Number(fleet) - Number(stockValue)).toFixed(digits);
      const offset = Number(total) - Number(fleet);
      const signed =
        (offset > 0 ? '+' : '−') + Math.abs(offset).toFixed(digits);
      const baseWidth = (base / scale) * 100;
      const notchScale = stat.id === 'toughness' ? 100 : baseWidth;
      const notches = Array.from({ length: rank }, (_, i) => {
        const width = notchScale * (stat.gains[i + 1] - stat.gains[i]);
        return `<span class="stat-notch" style="width:${width}%" title="${name} ${i + 1}"></span>`;
      }).join('');
      const label = `${name} ${total} ${unit}, ${rank ? `${Math.round(gain * 100)}% fleet improvement` : 'stock'}${changed ? `, tuning ${signed}` : ''}`;
      const marker = changed
        ? `<span class="stat-tuning ${offset < 0 ? 'loss' : 'gain'}" style="left:${(Math.min(adjusted, value) / scale) * 100}%;width:${(Math.abs(adjusted - value) / scale) * 100}%"></span>`
        : '';
      return `<div class="performance-stat" data-stat="${stat.id}"><div class="performance-label"><span>${name}</span><b>${stockValue}${rank ? `<em> +${delta}</em>` : ''}${changed ? `<span class="tune-value"> ${signed}</span>` : ''} <small>${unit}</small></b></div><div class="enhancement-meter" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${Math.max(rated ? 10 : maximum, Number(total))}" aria-valuenow="${total}" aria-valuetext="${label}"><span class="stat-base" style="width:${baseWidth}%"></span>${notches}${marker}</div></div>`;
    },
  ).join('')}</div>`;
}
// Compare the earned fleet build against its tuned handling. These are chassis
// values before course pacing, road devices, gradients or drafting.
const tuningStats = {
  power: [
    ['thrust', 'Launch thrust', 'm/s²', 1, (h) => h.thrust],
    ['speed', 'Cruise speed', 'km/h', 0, (h) => h.cruiseSpeed * 3.6],
  ],
  grip: [
    ['grip', 'Magnetic grip', '×', 2, (h) => h.grip],
    ['turn', 'Turn rate', '×', 2, (h) => h.turn],
  ],
  boost: [
    ['intensity', 'Boost kick', 'm/s²', 1, (h) => h.boostThrust - h.thrust],
    ['duration', 'Boost duration', 's', 2, (h) => 100 / h.boostDrain],
  ],
  airbrake: [
    [
      'airbrake',
      'Airbrake response & drag',
      '×',
      2,
      (h) => h.airbrakeResponse ?? 1,
    ],
  ],
  air: [['air', 'Air steering', '×', 2, (h) => h.airControl ?? 1]],
};
export function tuningStatsView(ship, profile, values, active) {
  const fleet = upgradedHandling(ship.handling, enhancementRanks(profile));
  const tuned = tunedHandling(fleet, values);
  const deltas = tuningDeltas(values);
  return `<div class="tune-pair">${tuningStats[active]
    .map(([stat, label, unit, precision, read]) => {
      const change = deltas[stat];
      const before = read(fleet).toFixed(precision);
      const after = read(tuned).toFixed(precision);
      return `<div class="tune-stat" data-metric="${stat}">
      <div>${label}${change ? `<span>${change > 0 ? '+' : '−'}${Math.abs(change)}%</span>` : ''}</div>
      <div>${change ? `<span>${before} → </span>` : ''}<b>${after}</b> <small>${unit}</small></div>
    </div>`;
    })
    .join('')}</div>`;
}

// Only show effects that do not have a matching performance bar. Airbrake
// response is separate from the ship's normal braking force.
export function tuningSummary(values) {
  const delta = tuningDeltas(values);
  const extra = {
    grip: 'Magnetic grip',
    intensity: 'Boost kick',
    airbrake: 'Airbrake',
    air: 'Air steering',
  };
  const rows = Object.entries(extra).filter(([key]) => delta[key]);
  if (!rows.length) return '';
  return `<div class="tune-summary">${rows.map(([key, name]) => `<span>${name}<b>${delta[key] > 0 ? '+' : '−'}${Math.abs(delta[key])}%</b></span>`).join('')}</div>`;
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
