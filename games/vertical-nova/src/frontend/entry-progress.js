import { IS_DEMO } from '../progression/edition.js';
import { licenseBadgeImage } from '../progression/license-badge.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  REQUIRED_INVITATIONS,
  apexOpen,
  licenseTier,
  licenseName,
  tourOpen,
  worldChampion,
} from '../progression/saga.js';
import { cupProgressText } from '../progression/view.js';
import { cupDefinition } from '../race/cup.js';
import { escapeHTML } from '../ui/html.js';

const count = (profile, events) =>
  events.filter(({ id }) => profile.saga.includes(id)).length;

export function worldTourProgress(profile) {
  // Count the two furthest invitations. Splitting the first races across
  // all three branches must not look like finishing a second invitation.
  const routes = INVITATIONS.map(({ events }) => count(profile, events))
    .sort((a, b) => b - a)
    .slice(0, REQUIRED_INVITATIONS);
  return {
    completed:
      routes.reduce((sum, n) => sum + n, 0) + count(profile, CONTRACTS),
    total:
      REQUIRED_INVITATIONS * INVITATIONS[0].events.length + CONTRACTS.length,
  };
}

export function campaignProgress(profile, cup) {
  const tour = worldTourProgress(profile);
  const apex = cupDefinition('apex');
  const rounds = apex.tracks.length;
  const qualified = apexOpen(profile);
  const won = worldChampion(profile);
  // The final race only closes the campaign when Apex is won on points.
  const scored = qualified && cup?.cupId === apex.id ? cup.results.length : 0;
  const chapter = won
    ? licenseName(profile)
    : qualified
      ? apex.name
      : tourOpen(profile)
        ? 'World Tour'
        : 'Pilot Trials';
  return {
    chapter,
    completed:
      count(profile, OPENING) +
      tour.completed +
      (won ? rounds : Math.min(scored, rounds - 1)),
    total: OPENING.length + tour.total + rounds,
  };
}

export function entryProgressView(profile, cup) {
  const championship = cup && cupDefinition(cup.cupId);
  const details = [
    `${profile.wins} ${profile.wins === 1 ? 'win' : 'wins'}`,
    `${cupProgressText(profile)} cups`,
  ];
  if (championship)
    details.push(
      `${escapeHTML(championship.name)} ${cup.eventIndex + 1}/${championship.tracks.length}`,
    );
  let campaign = '';
  if (!IS_DEMO) {
    const { chapter, completed, total } = campaignProgress(profile, cup);
    const tier = licenseTier(profile);
    const rank = licenseName(profile);
    if (rank !== chapter) details.unshift(escapeHTML(rank));
    campaign = `<div class="entry-campaign" data-license-tier="${tier}">
      ${licenseBadgeImage(tier)}
      <div class="entry-chapter"><strong>${escapeHTML(chapter)}</strong><span>${completed} / ${total} races</span></div>
      <div role="progressbar" aria-label="Campaign progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${completed}" aria-valuetext="${completed} of ${total} races" style="--campaign-fill:${(completed / total) * 100}%"></div>
    </div>`;
  }
  return `${campaign}<span class="entry-career-detail">${details.join(' <span>·</span> ')}</span>`;
}
