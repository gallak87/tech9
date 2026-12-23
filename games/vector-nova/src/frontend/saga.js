import {
  SAGA,
  OPENING,
  INVITATIONS,
  CONTRACTS,
  REQUIRED_INVITATIONS,
  tourOpen,
  invitationFor,
  invitationComplete,
  nextInvitationEvent,
  contractsOpen,
  apexOpen,
  qualifiedCount,
  heatLength,
  nextEvent,
  eventAvailable,
  eventBuild,
  eventObjective,
  eventReward,
  licenseName,
  licenseMark,
  licenseTier,
  worldChampion,
  medal,
} from '../progression/saga.js';
import { sessionBuild } from '../progression/profile.js';
import { IS_DEMO } from '../progression/edition.js';
import {
  formatLicenseMark,
  licenseBadgeImage,
} from '../progression/license-badge.js';
import { equipmentById } from '../progression/catalog.js';
import { rewardIcon } from '../progression/view.js';
import { cupDefinition, cupComplete } from '../race/cup.js';
import { cupPositionText } from './cup.js';
import { cupArt } from './cup-art.js';
import { difficultyButtons, difficultyLabel } from './difficulty.js';
import { escapeHTML as esc } from '../ui/html.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import { PILOT_FINISHES, pilotPortrait } from '../ships/pilot-finishes.js';

const tag = (s) => `<span class="saga-tag">${esc(s)}</span>`;
const podiumBonus = 'First podium · +2 race points';
const shipName = (id) => SHIPS.find((ship) => ship.id === id)?.name;
const shipArt = (id) =>
  `<img class="saga-ship" src="${assetURL('assets/menu/ships/' + id + '.jpg')}" alt="">`;
const medalView = (place) =>
  medal(place)
    ? `<span class="saga-medal" data-medal="${place}">${medal(place)}</span>`
    : '';

// The pilot wears the exhibition colours until the first ship is earned.
function garageCards(profile, shipId, hasShip) {
  const helmet = PILOT_FINISHES.find(({ id }) => id === profile.pilotStyle);
  const ship = hasShip
    ? `<button class="saga-card saga-ship-slot" data-action="saga-ship" aria-label="Open Garage, selected ship ${esc(shipName(shipId))}">
        ${shipArt(shipId)}
        <span>${tag('Garage')}<strong>${esc(shipName(shipId))}</strong></span>
      </button>`
    : `<div class="saga-card saga-ship-slot is-empty">
        <svg viewBox="0 0 100 70" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M6 22V9h14m60 0h14v13M6 48v13h14m60 0h14V48"/>
          <path stroke-dasharray="4 3" d="M15 48 54 26l21-9-4 13 13-2-8 9 2 12-17-3-21 12 8-17z"/>
        </svg>
        <span>${tag('Your ship')}<strong>Empty</strong><small>Finish exhibition</small></span>
      </div>`;
  return `<section class="saga-garage" aria-label="Garage">
    <button class="saga-card saga-pilot" data-action="saga-pilot" aria-label="Choose pilot helmet, selected ${esc(helmet.name)}">
      <img src="${assetURL(pilotPortrait(helmet.id, hasShip ? shipId : SAGA[0].ship))}" alt="">
      <span>${tag('Pilot')}<strong>${esc(helmet.name)}</strong></span>
    </button>
    ${ship}
  </section>`;
}

function opponentPicker(difficulty) {
  return `<div class="saga-difficulty" role="group" aria-label="Opponent difficulty">
    <span>Opponents</span>${difficultyButtons(difficulty)}
  </div>`;
}

function sectionHeading(title, progress = '', controls = '') {
  return `<header class="saga-heading">
    <h2>${esc(title)}</h2>${progress ? tag(progress) : ''}${controls}
  </header>`;
}

function trophyRoom(cups, awards, profile) {
  const won = cups.filter((cup) => awards[cup.id]).length;
  const heading = sectionHeading(
    'Trophy room',
    won + ' / ' + cups.length + ' won',
  );
  const title = worldChampion(profile)
    ? `<button class="champion-replay" data-action="saga-ceremony">
        ${licenseBadgeImage('champion')}
        <strong>#01 &nbsp; World Champion</strong>
        <span>Replay ceremony →</span>
      </button>`
    : '';
  return `${heading}${title}<div class="saga-cups" style="--cup-count:${cups.length}">${cups
    .map((cup) => {
      const art = cupArt(cup.id),
        record = awards[cup.id];
      return `<article tabindex="0" data-trophy="${cup.id}" aria-label="${esc(cup.name)}, ${record ? 'trophy earned' : 'not yet won'}" style="--metal:${art.accent}" class="${record ? 'won' : ''}">
   <img src="${art.trophy}" alt=""><h2>${esc(cup.name)}</h2>
   ${tag(record ? `${record.points} pts · ${difficultyLabel(record.difficulty)}` : `${cup.tracks.length} races`)}
   ${record ? `<p>Won ${new Date(record.earnedAt).toLocaleDateString()}</p>` : ''}</article>`;
    })
    .join('')}</div>`;
}

// This panel previews the build the race will actually use, including holes
// between occupied slots. A factory loan never edits a pilot's loadout.
function loadout(model, equipment, factory, binding) {
  const items = equipment
    .map((id, i) => {
      if (!id) return '';
      const gear = equipmentById(id);
      const action = 'equipment' + (i + 1);
      return `<span>${rewardIcon('equipment-' + id)}<b data-hint="${action}">${esc(binding(action))}</b>${esc(gear.name)}</span>`;
    })
    .join('');
  return `<aside class="saga-loadout">
  <div>${shipArt(model)}<div>${tag(factory ? 'Factory loan' : 'Race entry')}<strong>${esc(shipName(model))}</strong></div></div>
  ${items || '<span>No equipment fitted</span>'}
  </aside>`;
}

function objective(event, profile, done) {
  const prize = eventReward(event, profile);
  const best = profile.eventBests[event.id];
  const bonus = !IS_DEMO && !event.tutorial && !medal(best);
  const label = done
    ? best
      ? 'Best finish · P' + best
      : 'Completed'
    : eventObjective(event);
  const title = done
    ? best === 1
      ? 'Gold secured'
      : 'Improve your finish'
    : (prize?.name ?? event.prize ?? invitationGoal(event));
  return `<div class="saga-goal">
  ${prize ? rewardIcon(prize.id) : !IS_DEMO && !done && event.tutorial ? shipArt('shrike') : ''}
  <div>${tag(label)}<strong>${esc(title)}</strong>
  ${bonus ? `<small>${podiumBonus}</small>` : medalView(best)}</div></div>`;
}

function apexEntry(cup, catalog, savedCup, trophy, focus) {
  const art = cupArt(cup.id);
  const saved = cupComplete(savedCup) ? null : savedCup;
  const won = Boolean(trophy);
  const name = (id) => catalog.find((level) => level.id === id).name;
  let detail = trophy
    ? `${trophy.points} pts · ${difficultyLabel(trophy.difficulty)} · ${cup.tracks.length} races`
    : `${cup.tracks.length} races · ${name(cup.tracks[0])} to ${name(cup.tracks.at(-1))}`;
  let action = won ? 'Defend trophy' : 'Enter cup';
  if (saved?.cupId === cup.id) {
    const index = saved.results.length;
    detail = `Round ${index + 1} / ${cup.tracks.length} · ${name(cup.tracks[index])}`;
    if (index) detail += ` · ${cupPositionText(saved)}`;
    detail += ` · ${difficultyLabel(saved.difficulty)} (locked)`;
    action = 'Continue cup';
  } else if (saved) {
    detail = `Finish or abandon your ${cupDefinition(saved.cupId).name} run to enter Apex.`;
    action = 'Manage saved cup';
  }
  return `<button class="saga-apex${won ? ' complete' : ''}" data-action="saga-apex"${focus(cup)}>
    <img class="saga-apex-art" src="${art.background}" alt="">
    <img class="saga-apex-trophy" src="${art.trophy}" alt="">
    <strong>${cup.name}</strong>
    <span class="saga-apex-detail">${won ? '<b>✓ Trophy won</b> ' : ''}${esc(detail)}</span>
    <span class="saga-link">${action} →</span>
  </button>`;
}

function tourHub(profile, catalog, resume, savedCup, trophy, difficulty) {
  const qualified = Math.min(REQUIRED_INVITATIONS, qualifiedCount(profile));
  const open = contractsOpen(profile);
  const signed = CONTRACTS.filter((event) =>
    profile.saga.includes(event.id),
  ).length;
  const pausedContract = CONTRACTS.includes(resume) ? resume : null;
  const apex = apexOpen(profile) ? cupDefinition('apex') : null;
  const pending = INVITATIONS.filter(
    (branch) => !invitationComplete(branch, profile),
  );
  const accepted = (branch) => profile.invitations.includes(branch.id);
  // Keep the single contracts entry focused until both ships are earned.
  const target =
    invitationFor(resume) ??
    (open && (pausedContract || !apex) ? CONTRACTS : null) ??
    apex ??
    pending.find(accepted) ??
    pending[0] ??
    INVITATIONS[0];
  const focus = (item) => (item === target ? ' data-tour-focus' : '');
  const cards = INVITATIONS.map((branch) => {
    const done = !pending.includes(branch);
    const status = done
      ? '✓ Qualified'
      : profile.saga.includes(branch.events[0].id)
        ? '1 / 2 complete'
        : accepted(branch)
          ? 'Accepted · 2 events'
          : '2 events';
    const label = branch.events.includes(resume)
      ? 'Resume event'
      : done
        ? 'Replay'
        : accepted(branch)
          ? 'Continue'
          : 'View invitation';
    const tracks = branch.events
      .map(
        (step) =>
          `<span>${esc(step.name)} ${medalView(profile.eventBests[step.id])}</span>`,
      )
      .join('');
    return `<button class="saga-invite${done ? ' complete' : ''}" data-invitation="${branch.id}"${focus(branch)}>
      <img src="${assetURL('assets/menu/' + branch.events[0].track + '.webp')}" alt="">
      ${tag(status)}
      <strong>${branch.name}</strong>
      <span class="saga-stops">${tracks}</span>
      <span class="saga-link">${label} →</span>
    </button>`;
  }).join('');
  const ships = pausedContract
    ? `Resume ${shipName(pausedContract.ship)}`
    : CONTRACTS.map(
        ({ ship, id }) =>
          shipName(ship) + (!apex && profile.saga.includes(id) ? ' ✓' : ''),
      ).join(' · ');
  const heading = sectionHeading(
    'World Tour',
    qualified + ' / ' + REQUIRED_INVITATIONS + ' qualified',
    opponentPicker(difficulty) +
      '<button data-action="saga-opening">↶ Replay opening series</button>',
  );
  return `<section class="saga-tour" aria-label="World Tour">
    ${heading}
    ${apex ? apexEntry(apex, catalog, savedCup, trophy, focus) : ''}
    <div class="saga-invitations">${cards}</div>
    <button class="saga-contracts${apex ? ' complete' : ''}" data-action="saga-contracts"${focus(CONTRACTS)}${open ? '' : ' disabled'}>
      <span class="saga-contract-ships">${CONTRACTS.map(({ ship }) => shipArt(ship)).join('')}</span>
      <span><strong>Factory Contracts</strong>${tag(ships)}</span>
      <span class="saga-link">${open ? `${signed} / ${CONTRACTS.length} signed →` : 'Complete two invitations to unlock'}</span>
    </button>
  </section>`;
}

function timeline(profile, event, current, steps = OPENING) {
  const demo = IS_DEMO
    ? `<div class="saga-row">${tag('Demo  /  Choose an event')}${tag(profile.saga.length + ' of ' + steps.length + ' complete')}</div>`
    : '';
  return `${demo}<div class="saga-route${steps.length === 2 ? ' short-route' : ''}">${steps
    .map((step, i) => {
      const name = step.cup ? cupDefinition(step.cup).name : step.name;
      const best = profile.eventBests[step.id];
      const done = profile.saga.includes(step.id);
      const available = eventAvailable(step, profile);
      const active = step === current && available;
      const status = done
        ? 'Completed'
        : active
          ? 'Current'
          : available
            ? 'Available'
            : 'Preview';
      return `<button data-beat="${SAGA.indexOf(step)}" class="${done ? 'complete' : active ? 'current' : ''}" aria-pressed="${step === event}" aria-label="${esc(name)} · ${status}${best ? ' · P' + best : ''}">
 <small>${done ? '✓' : active ? '▶' : '0' + (i + 1)} &nbsp;${medalView(best) || step.chapter}</small><strong>${esc(name)}</strong></button>`;
    })
    .join('')}</div>`;
}

function demoFinale(profile) {
  const circuits = [
    ['momiji', 'Momiji Pass'],
    ['alpine', 'Alpine Rush'],
    ['narrows', 'Neon Narrows'],
  ];
  const best = profile.eventBests['demo-cup'];
  return (
    `<article class="saga-hero demo-finale" data-demo-finale>
    <div class="saga-brief">
      ${tag('Demo Cup  /  Best finish · P' + best)}
      <h2>${best === 1 ? 'Cup champion' : 'Demo complete'}</h2>
      <p>Take another shot at the cup or chase your ghost in Time Trial. In the full game, earn your own fleet and race for a place on the World Tour.</p>
      <div class="saga-cta"><button class="primary" data-action="saga-play">Quick Race →</button><button data-action="saga-replay">Replay cup</button></div>
    </div>
    <section class="demo-showcase" aria-label="In the full game">
      ${tag('In the full game')}
      ${circuits.map(([id, name]) => `<figure><img src="${assetURL('assets/menu/' + id + '.webp')}" alt=""><figcaption>${name}</figcaption></figure>`).join('')}
      ${['Shrike', 'Bastion', 'Needle'].map((name) => `<figure>${shipArt(name.toLowerCase())}<figcaption>${name}</figcaption></figure>`).join('')}
    </section>
  </article>` + timeline(profile, null, null)
  );
}

export function sagaView({
  profile,
  tab,
  preview,
  collection,
  cups,
  awards,
  savedCup,
  catalog,
  shipId,
  hasShip,
  difficulty,
  resumeSnapshot,
  binding,
  resume,
}) {
  const nav = `<nav class="saga-nav" aria-label="Campaign pages">${[
    ['story', IS_DEMO ? 'Factory series' : 'The tenth seat'],
    ['trophies', 'Trophy room'],
    ...(IS_DEMO ? [] : [['collection', 'Collection & saves']]),
  ]
    .map(
      ([id, name]) =>
        `<button data-action="saga-${id}" aria-pressed="${id === tab}">${name}</button>`,
    )
    .join('')}</nav>`;
  const header = garageCards(profile, shipId, hasShip) + nav;
  if (!IS_DEMO && tab === 'collection')
    return {
      header,
      content: `<div class="saga-library">${sectionHeading('Collection & saves')}${collection()}</div>`,
    };
  if (tab === 'trophies')
    return { header, content: trophyRoom(cups, awards, profile) };
  const opening = nextEvent(profile, savedCup);
  const event = SAGA[preview] ?? opening;
  if (!event)
    return {
      header,
      content: IS_DEMO
        ? demoFinale(profile)
        : tourHub(profile, catalog, resume, savedCup, awards.apex, difficulty),
    };
  const branch = invitationFor(event);
  const current = branch ? nextInvitationEvent(branch, profile) : opening;
  const contract = CONTRACTS.includes(event);
  const steps = branch?.events ?? (contract ? CONTRACTS : OPENING);
  const count = steps.filter((step) => profile.saga.includes(step.id)).length;
  const offer = branch && !profile.invitations.includes(branch.id);
  const cup = event.cup && cupDefinition(event.cup);
  const state =
    cup && savedCup?.cupId === cup.id && !cupComplete(savedCup)
      ? savedCup
      : null;
  const blocked = cup && savedCup && !state && !cupComplete(savedCup);
  const suspended = resume === event ? resumeSnapshot : null;
  const fixedDifficulty =
    state?.difficulty ?? suspended?.competition?.difficulty;
  const picker = fixedDifficulty || blocked ? '' : opponentPicker(difficulty);
  const heading = IS_DEMO
    ? picker
    : sectionHeading(
        branch
          ? branch.name + ' invitation'
          : contract
            ? 'Factory contracts'
            : 'Opening series',
        count + ' / ' + steps.length + ' complete',
        picker +
          (tourOpen(profile)
            ? '<button data-action="saga-tour">← World Tour</button>'
            : ''),
      );
  const index = state ? state.results.length : 0;
  const track = cup ? cup.tracks[index] : event.track;
  const level = catalog.find((entry) => entry.id === track);
  const done = profile.saga.includes(event.id);
  const locked = !eventAvailable(event, profile);
  const model = suspended?.ship.id ?? event.ship ?? state?.shipId ?? shipId;
  const factory = !!event.kit;
  const equipment = suspended
    ? (suspended.vehicle.equipment ?? [])
    : eventBuild(event, sessionBuild(profile, model)).equipment;
  const [action, label] = offer
    ? ['saga-accept', 'Accept invitation']
    : locked
      ? ['saga-current', 'Back to current event']
      : blocked
        ? ['saga-play', 'Manage saved cup']
        : resume === event
          ? ['saga-play', 'Resume event']
          : cup
            ? ['saga-play', state ? 'Continue cup' : 'Start cup']
            : [
                'saga-play',
                done
                  ? 'Replay heat'
                  : event.tutorial
                    ? 'Start exhibition'
                    : 'Start heat',
              ];
  const note = blocked
    ? `Finish or abandon your saved ${cupDefinition(savedCup.cupId).name} before entering this cup.`
    : event.story;
  const facts = [
    cup ? `Round ${index + 1} / ${cup.tracks.length}` : heatLength(event),
    cup ? shipName(model) : 'Grid P' + event.grid + ' / 10',
    ...(fixedDifficulty ? [fixedDifficulty + ' opponents'] : []),
    ...(event.pickupPreset === 'noncombat' ? ['Boost + shield gates'] : []),
  ];
  const chapter = branch
    ? `World Tour  /  Event ${steps.indexOf(event) + 1} of ${steps.length}`
    : `${contract ? 'Factory loan' : event.chapter}  /  ${level.name}`;
  return {
    header,
    content:
      heading +
      `<article class="saga-hero">
 <img class="saga-world" src="${assetURL(`assets/menu/${track}.webp`)}" alt="">
 <div class="saga-brief">
 ${tag((locked ? 'Preview  /  ' : '') + chapter)}
 <h2>${esc(cup?.name ?? event.name)}</h2>
 <div class="saga-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>
 <p>${esc(note)}</p>
 ${!blocked ? objective(event, profile, done) : ''}
 <div class="saga-cta"><button class="primary" data-action="${action}">${label} →</button></div>
 </div>
 ${cup ? `<img class="saga-metal" src="${cupArt(cup.id).trophy}" alt="">` : ''}
 ${!blocked ? loadout(model, equipment, factory, binding) : ''}
 </article>` +
      timeline(profile, event, current, steps),
  };
}

function invitationGoal(event) {
  const branch = invitationFor(event);
  if (!branch) return 'Advance the campaign';
  return branch.events[0] === event
    ? 'Advance to ' + branch.events[1].name
    : 'Complete ' + branch.name;
}

function invitationResult(branch, after, reward) {
  const count = qualifiedCount(after);
  const next =
    count < REQUIRED_INVITATIONS
      ? 'Complete one more invitation to qualify for factory contracts.'
      : count === REQUIRED_INVITATIONS
        ? 'Factory contracts are open. Race for Needle or Kestrel first.'
        : 'All three invitations complete.';
  return `${branch.name} complete. ${reward ? reward.name + ' unlocked. ' : ''}${next}`;
}

export function sagaDebrief(event, before, after, place) {
  const previous = before.eventBests[event.id];
  const replay = before.saga.includes(event.id);
  const tier = licenseTier(after);
  const promoted = licenseTier(before) !== tier;
  const bonus = !IS_DEMO && !event.tutorial && !medal(previous) && medal(place);
  const best = after.eventBests[event.id];
  const reward = eventReward(event, before);
  const branch = invitationFor(event);
  let message = event.result;
  if (replay) {
    message =
      (best < previous ? 'New best finish · P' : 'Best finish · P') + best;
  } else if (branch && invitationComplete(branch, after)) {
    message = invitationResult(branch, after, reward);
  } else if (
    CONTRACTS.includes(event) &&
    apexOpen(after) &&
    !worldChampion(after)
  ) {
    message += ' Enter the Apex Cup from World Tour.';
  } else if (event.reward && reward?.id !== event.reward) {
    if (CONTRACTS.includes(event)) {
      message =
        'Contract signed.' + (reward ? ' ' + reward.name + ' unlocked.' : '');
    } else if (event.chapter === 'Reserve' && event.id !== 'qualify') {
      message = reward
        ? 'Heat complete. Your next upgrade is ready in the garage.'
        : 'Heat complete. Your next entry is confirmed.';
    }
  }
  const next = branch ? nextInvitationEvent(branch, after) : nextEvent(after);
  return `<div class="saga-debrief">
    ${promoted ? `<strong class="saga-promotion" data-license-tier="${tier}">${licenseBadgeImage(tier)}${formatLicenseMark(licenseMark(after))} &nbsp; / &nbsp; ${esc(licenseName(after))}</strong>` : ''}
    ${medalView(place)}${bonus ? tag(podiumBonus) : ''}
    <p>${esc(message)}</p>
    ${next ? tag('Next  /  ' + (next.cup ? cupDefinition(next.cup).name : next.name)) : ''}
    </div>`;
}
