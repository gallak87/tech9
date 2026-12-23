import { IS_DEMO } from '../progression/edition.js';
import {
  formatLicenseMark,
  licenseBadgeImage,
} from '../progression/license-badge.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  REQUIRED_INVITATIONS,
  apexOpen,
  contractsOpen,
  licenseMark,
  licenseTier,
  licenseName,
  nextEvent,
  worldChampion,
} from '../progression/saga.js';
import { cupProgressText } from '../progression/view.js';
import { cupDefinition } from '../race/cup.js';
import { escapeHTML } from '../ui/html.js';

export function campaignProgress(profile, cup) {
  const count = (events) =>
    events.filter(({ id }) => profile.saga.includes(id)).length;
  // Count the two furthest invitations. Splitting the first races across
  // all three branches must not look like finishing a second invitation.
  const routes = INVITATIONS.map(({ events }) => count(events))
    .sort((a, b) => b - a)
    .slice(0, REQUIRED_INVITATIONS);
  const apex = cupDefinition('apex');
  const rounds = apex.tracks.length;
  const qualified = apexOpen(profile);
  const won = worldChampion(profile);
  // The final race only closes the campaign when Apex is won on points.
  const scored = qualified && cup?.cupId === apex.id ? cup.results.length : 0;
  const chapter =
    nextEvent(profile)?.chapter ??
    (won
      ? licenseName(profile)
      : qualified
        ? apex.name
        : contractsOpen(profile)
          ? CONTRACTS[0].chapter
          : 'World Tour');
  return {
    chapter,
    completed:
      count(OPENING) +
      routes.reduce((sum, n) => sum + n, 0) +
      count(CONTRACTS) +
      (won ? rounds : Math.min(scored, rounds - 1)),
    total:
      OPENING.length +
      REQUIRED_INVITATIONS * INVITATIONS[0].events.length +
      CONTRACTS.length +
      rounds,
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
    details.unshift(`License ${formatLicenseMark(licenseMark(profile))}`);
    campaign = `<div class="entry-campaign" data-license-tier="${tier}">
      ${licenseBadgeImage(tier)}
      <div class="entry-chapter"><strong>${escapeHTML(chapter)}</strong><span>${completed} / ${total} races</span></div>
      <div role="progressbar" aria-label="Campaign progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${completed}" aria-valuetext="${completed} of ${total} races" style="--campaign-fill:${(completed / total) * 100}%"></div>
    </div>`;
  }
  return `${campaign}<span class="entry-career-detail">${details.join(' <span>·</span> ')}</span>`;
}
