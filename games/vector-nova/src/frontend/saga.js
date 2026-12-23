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
  licenseTier,
  worldChampion,
  medal,
} from '../progression/saga.js';
import { worldTourProgress } from './entry-progress.js';
import { sessionBuild } from '../progression/profile.js';
import { IS_DEMO } from '../progression/edition.js';
import { licenseBadgeImage } from '../progression/license-badge.js';
import { equipmentById } from '../progression/catalog.js';
import { rewardIcon } from '../progression/view.js';
import { cupDefinition, cupComplete } from '../race/cup.js';
import { cupLaunch, cupPositionText, roundScore } from './cup.js';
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

function sectionHeading(title, progress = '') {
  return `<header class="saga-heading">
    <h2>${esc(title)}</h2>${progress ? tag(progress) : ''}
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
        <strong>World Champion</strong>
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
  const contractShip = CONTRACTS.includes(event) && prize?.kind === 'ship';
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
    : contractShip
      ? 'Unlock ' + prize.name
      : (prize?.name ?? event.prize ?? invitationGoal(event));
  return `<div class="saga-goal">
  ${prize && !contractShip ? rewardIcon(prize.id) : !IS_DEMO && !done && event.tutorial ? shipArt('shrike') : ''}
  <div>${tag(label)}<strong>${esc(title)}</strong>
  ${bonus ? `<small>${podiumBonus}</small>` : medalView(best)}</div></div>`;
}

function apexEntry(
  cup,
  catalog,
  { savedCup, trophy, cupPaused, cupFinishing, apexRound },
) {
  const art = cupArt(cup.id);
  const finishing = cupFinishing && savedCup?.cupId === cup.id;
  const saved = !finishing && cupComplete(savedCup) ? null : savedCup;
  const run = saved?.cupId === cup.id ? saved : null;
  const index = finishing ? run.eventIndex : (run?.results.length ?? 0);
  const selected = apexRound ?? index;
  const preview = selected !== index;
  const won = Boolean(trophy);
  const name = (id) => catalog.find((level) => level.id === id).name;
  let detail = trophy
    ? `${trophy.points} pts · ${difficultyLabel(trophy.difficulty)} · Round 1 / ${cup.tracks.length} · ${name(cup.tracks[0])}`
    : `${cup.tracks.length} races · ${name(cup.tracks[0])} to ${name(cup.tracks.at(-1))}`;
  let action = won ? 'Replay race →' : 'Start cup →';
  if (saved && !run) {
    detail = `Finish or abandon your ${cupDefinition(saved.cupId).name} run to enter Apex.`;
    action = 'Manage saved cup →';
  } else if (preview) {
    const result = run?.results[selected];
    detail = `Round ${selected + 1} / ${cup.tracks.length} · ${name(cup.tracks[selected])}`;
    if (result) detail += ` · ${roundScore(result)}`;
    if (!run && won) action = 'Replay from round 1 →';
    else action = `${cupPaused ? 'Resume' : 'Start'} round ${index + 1} →`;
  } else if (run) {
    detail = `Round ${index + 1} / ${cup.tracks.length} · ${name(cup.tracks[index])}`;
    if (index) detail += ` · ${cupPositionText(run)}`;
    detail += ` · ${shipName(run.shipId)}`;
    action = cupLaunch(run, cup.id, cupPaused).label;
  }
  if (finishing) action = 'View race finish →';
  const rounds = cup.tracks
    .map((track, i) => {
      const marker =
        i < index || (won && !saved)
          ? '<span class="gallery-tick">✓</span>'
          : i > index
            ? lock
            : '';
      return `<button class="gallery-heat" data-apex-round="${i}" aria-pressed="${selected === i}" ${index === i ? 'aria-current="step"' : ''}>${still(track)}<span class="gallery-order">${pad(i + 1)}${marker}</span><strong>${esc(name(track))}</strong></button>`;
    })
    .join('');
  return `<div class="saga-apex">
 <div class="apex-rounds" style="--heat-columns:${heatColumns(cup.tracks, cup.tracks[selected])}">${rounds}</div>
 <div class="apex-summary"><img src="${art.trophy}" alt=""><span id="apex-detail">${won ? '<b>✓ Trophy won</b> · ' : ''}${esc(detail)}</span><button class="primary" data-action="saga-apex" data-tour-focus aria-describedby="apex-detail">${action}</button></div></div>`;
}

const still = (track) =>
  `<img class="gallery-still" alt="" src="${assetURL(`assets/menu/${track}.webp`)}">`;
const pad = (n) => String(n).padStart(2, '0');
const chevron =
  '<svg class="gallery-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const lock =
  '<svg class="gallery-lock" viewBox="0 0 22 22" aria-label="Locked"><path d="M5 10h12v10H5zM7 10V7a4 4 0 0 1 8 0v3m-4 4v2" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
const marks = {
  flight:
    'M1 9 18 15 25 5 32 15 49 9 40 21 31 23 25 32 19 23 10 21Z M8 26 19 29 25 36 31 29 42 26 32 33 25 41 18 33Z',
  precision:
    'M25 1 45 21 25 41 5 21Z M25 6 10 21 25 36 40 21Z M25 10 36 21 25 32 14 21Z M25 15 19 21 25 27 31 21Z M0 19H10V23H0ZM40 19H50V23H40Z',
  pursuit: 'M10 4H22L31 21 10 38H0L20 21ZM28 4H39L48 21 28 38H17L37 21Z',
};
export function campaignChapter(profile, preview, chapter) {
  const event = SAGA[preview];
  if (OPENING.includes(event)) return 'trials';
  if (chapter === 'closed') return chapter;
  if (!tourOpen(profile) || chapter === 'trials') return 'trials';
  if (event || chapter === 'tour' || !apexOpen(profile)) return 'tour';
  return 'apex';
}
function chapterRow(id, title, count, summary, image, current, body) {
  const active = current === id;
  const number = { trials: '01', tour: '02', apex: '03' }[id];
  return `<section class="gallery-chapter ${id}">
 <h2 class="saga-heading"><button data-chapter="${id}" aria-expanded="${active}" aria-controls="gallery-${id}" ${current === 'closed' && id === 'trials' ? 'data-tour-focus' : ''}>
 ${image}<small>${number}</small><strong>${title}</strong><span class="gallery-count">${count} <span>${summary}</span></span>${chevron}</button></h2>
 <div id="gallery-${id}" ${active ? '' : 'hidden'}>${active ? body() : ''}</div></section>`;
}
function heatColumns(steps, selected) {
  return steps
    .map((step) => (step === selected ? 'minmax(0,4.4fr)' : 'minmax(0,1fr)'))
    .join(' ');
}

function trialCards(selected, profile, catalog) {
  const steps = OPENING;
  return `<div class="saga-trials" style="--heat-columns:${heatColumns(steps, selected)}">${steps
    .map((step, index) => {
      const name =
        catalog.find((level) => level.id === step.track)?.name ?? step.name;
      const best = profile.eventBests[step.id];
      const finished = profile.saga.includes(step.id);
      const available = eventAvailable(step, profile);
      const status = finished
        ? 'Completed'
        : available
          ? 'Available'
          : 'Preview';
      const marker = finished
        ? medalView(best) || '<span class="gallery-tick">✓</span>'
        : available
          ? ''
          : lock;
      return `<button class="gallery-heat" data-beat="${SAGA.indexOf(step)}" aria-pressed="${selected === step}" aria-label="${esc(name)} · ${status}${best ? ' · P' + best : ''}">
 ${still(step.track)}<span class="gallery-order">${pad(index + 1)}${marker}</span><strong>${esc(name)}</strong></button>`;
    })
    .join('')}</div>`;
}
// Both the brief and its action target this race before the first click.
export function tourEvent(profile, resume) {
  if (invitationFor(resume) || CONTRACTS.includes(resume)) return resume;
  if (contractsOpen(profile)) {
    const unsigned = CONTRACTS.find((step) => !profile.saga.includes(step.id));
    if (unsigned) return unsigned;
  }
  const pending = INVITATIONS.filter(
    (branch) => !invitationComplete(branch, profile),
  );
  const branch =
    pending.find(({ id }) => profile.invitations.includes(id)) ?? pending[0];
  return branch
    ? nextInvitationEvent(branch, profile)
    : INVITATIONS[0].events[0];
}

function worldTour(profile, catalog, selected, resume, brief, focusSelection) {
  const open = contractsOpen(profile);
  const qualified = qualifiedCount(profile);
  const choice = (step) =>
    `data-beat="${SAGA.indexOf(step)}" aria-pressed="${selected === step}"${focusSelection && selected === step ? ' data-tour-focus' : ''}`;
  const cards = INVITATIONS.map((branch) => {
    const done = invitationComplete(branch, profile);
    const [first, second] = branch.events;
    const state = branch.events.includes(resume)
      ? 'Paused'
      : done
        ? '✓ Complete'
        : profile.saga.includes(first.id)
          ? '1 / 2'
          : profile.invitations.includes(branch.id)
            ? 'Accepted'
            : open
              ? 'Optional'
              : '';
    const art = branch.events.includes(selected)
      ? selected
      : branch.id === 'pursuit'
        ? first
        : second;
    const stops = branch.events
      .map((step, i) => {
        const best = profile.eventBests[step.id];
        const locked = i > 0 && !profile.saga.includes(first.id);
        const finished = profile.saga.includes(step.id);
        const marker = finished
          ? medalView(best) || '<span class="gallery-tick">✓</span>'
          : locked
            ? lock
            : '';
        const status = finished
          ? 'Completed'
          : locked
            ? 'Locked preview'
            : 'Available';
        return `<button ${choice(step)} aria-label="${esc(step.name)} · ${status}${best ? ' · P' + best : ''}">
        <b>${pad(i + 1)}</b>${esc(step.name)}${marker}</button>`;
      })
      .join('');
    return `<section class="gallery-series" data-invitation="${branch.id}" aria-label="${branch.name}">
      ${still(art.track)}
      <div class="saga-invite${done ? ' complete' : ''}">
        <svg class="invite-symbol" viewBox="0 0 50 43" aria-hidden="true"><path fill-rule="evenodd" d="${marks[branch.id]}"/></svg>
        <strong>${branch.name}</strong>${state ? tag(state) : ''}
      </div>
      <div class="saga-stops">${stops}</div>
    </section>`;
  }).join('');
  let contracts = '';
  if (open) {
    const signed = CONTRACTS.filter(({ id }) =>
      profile.saga.includes(id),
    ).length;
    contracts =
      sectionHeading(
        'Factory contracts',
        signed + ' / ' + CONTRACTS.length + ' signed',
      ) +
      `<div class="saga-contracts">${CONTRACTS.map((step) => {
        const track = catalog.find((level) => level.id === step.track).name;
        const status =
          resume === step
            ? 'Paused'
            : profile.saga.includes(step.id)
              ? '✓ Signed'
              : '';
        return `<button class="gallery-contract" ${choice(step)}>${still(step.track)}${shipArt(step.ship)}
          <span>${tag(track)}<strong>${esc(shipName(step.ship))}</strong></span>
          ${status ? `<span class="contract-state">${status}</span>` : ''}</button>`;
      }).join('')}</div>`;
  }
  const prompt = open
    ? qualified + ' of ' + INVITATIONS.length + ' complete'
    : qualified
      ? 'Finish one more series'
      : 'Finish any two series';
  return `<div class="saga-tour">${sectionHeading('Invitations', prompt)}<div class="saga-invitations">${cards}</div>${contracts}${brief}</div>`;
}
function gallery({
  profile,
  chapter,
  event,
  focusSelection,
  brief,
  catalog,
  resume,
  savedCup,
  trophy,
  cupPaused,
  cupFinishing,
  apexRound,
}) {
  const count = OPENING.filter((step) => profile.saga.includes(step.id)).length;
  let html = chapterRow(
    'trials',
    'Pilot Trials',
    count + ' / ' + OPENING.length,
    count === OPENING.length ? '✓ Complete' : 'races',
    still(OPENING[0].track),
    chapter,
    () => trialCards(event, profile, catalog) + brief,
  );
  if (tourOpen(profile)) {
    const open = contractsOpen(profile);
    const { completed, total } = open
      ? worldTourProgress(profile)
      : { completed: qualifiedCount(profile), total: REQUIRED_INVITATIONS };
    html += chapterRow(
      'tour',
      'World Tour',
      completed + ' / ' + total,
      open
        ? completed === total
          ? '✓ Complete'
          : 'required races'
        : 'invitations',
      still('momiji'),
      chapter,
      () => worldTour(profile, catalog, event, resume, brief, focusSelection),
    );
  }
  if (apexOpen(profile)) {
    const cup = cupDefinition('apex');
    const results = savedCup?.cupId === cup.id ? savedCup.results.length : 0;
    const art = cupArt(cup.id);
    html += chapterRow(
      'apex',
      cup.name,
      trophy ? '✓' : `${results} / ${cup.tracks.length}`,
      trophy ? 'World Champion' : 'scored',
      `<img class="gallery-still" src="${art.background}" alt="">`,
      chapter,
      () =>
        apexEntry(cup, catalog, {
          savedCup,
          trophy,
          cupPaused,
          cupFinishing,
          apexRound,
        }),
    );
  }
  return `<div class="campaign-gallery">${html}</div>`;
}

function eventBrief({ event, profile, catalog, shipId, binding, suspended }) {
  const branch = invitationFor(event);
  const contract = CONTRACTS.includes(event);
  const offer =
    branch &&
    event === branch.events[0] &&
    !profile.invitations.includes(branch.id);
  const locked = !eventAvailable(event, profile);
  const done = profile.saga.includes(event.id);
  const model = suspended?.ship.id ?? event.ship ?? shipId;
  const equipment = suspended
    ? (suspended.vehicle.equipment ?? [])
    : eventBuild(event, sessionBuild(profile, model)).equipment;
  const level = catalog.find((entry) => entry.id === event.track);
  const [action, label] = offer
    ? ['saga-accept', 'Accept invitation']
    : locked
      ? [
          'saga-current',
          branch ? 'View ' + branch.events[0].name : 'Back to current event',
        ]
      : [
          'saga-play',
          suspended
            ? 'Resume event'
            : done
              ? 'Replay heat'
              : event.tutorial
                ? 'Start exhibition'
                : contract
                  ? 'Start contract'
                  : 'Start heat',
        ];
  const facts = [heatLength(event), 'Grid P' + event.grid + ' / 10'];
  const labelPath =
    (locked && !offer ? 'Preview  /  ' : '') +
    event.chapter +
    (branch ? '' : '  /  ' + level.name);
  return `<article class="saga-brief">
 <div class="gallery-info">${tag(labelPath)}<h2>${esc(event.name)}</h2>
 <p>${esc(event.story)}</p>${objective(event, profile, done)}
 </div>
 <div class="gallery-setup">
 ${loadout(model, equipment, !!event.kit, binding)}
 <div class="saga-cta"><button class="primary" data-action="${action}">${label} →</button>
 <small>${facts.join(' · ')}</small></div></div></article>`;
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
  chapter: requested,
  collection,
  cups,
  awards,
  savedCup,
  apexRound,
  cupPaused,
  cupFinishing,
  catalog,
  shipId,
  hasShip,
  difficulty,
  resumeSnapshot,
  binding,
  resume,
}) {
  const nav = `<nav class="saga-nav" aria-label="Campaign pages">${[
    ['story', IS_DEMO ? 'Factory series' : 'Road to Apex'],
    ['trophies', 'Trophy room'],
    ...(IS_DEMO ? [] : [['collection', 'Collection & saves']]),
  ]
    .map(
      ([id, name]) =>
        `<button data-action="saga-${id}" aria-pressed="${id === tab}">${name}</button>`,
    )
    .join('')}</nav>`;
  const garage = garageCards(profile, shipId, hasShip);
  const header = garage + nav;
  if (!IS_DEMO && tab === 'collection')
    return {
      header,
      content: `<div class="saga-library">${sectionHeading('Collection & saves')}${collection()}</div>`,
    };
  if (tab === 'trophies')
    return { header, content: trophyRoom(cups, awards, profile) };
  const opening = nextEvent(profile, savedCup);
  const chapter = IS_DEMO ? null : campaignChapter(profile, preview, requested);
  const event =
    SAGA[preview] ??
    (chapter === 'tour' ? tourEvent(profile, resume) : opening);
  const suspended = event && resume === event ? resumeSnapshot : null;
  const held =
    chapter === 'apex' && savedCup?.cupId === 'apex' && !cupComplete(savedCup)
      ? savedCup
      : null;
  const fixedDifficulty =
    held?.difficulty ?? suspended?.competition?.difficulty;
  const picker = fixedDifficulty
    ? `<div class="saga-difficulty">${lock}${tag(difficultyLabel(fixedDifficulty) + ' opponents')}</div>`
    : opponentPicker(difficulty);
  if (!IS_DEMO) {
    const brief = event
      ? eventBrief({ event, profile, catalog, shipId, binding, suspended })
      : '';
    return {
      header: garage + `<div class="gallery-tools">${nav}${picker}</div>`,
      content: gallery({
        profile,
        chapter,
        event,
        focusSelection: preview == null,
        brief,
        catalog,
        resume,
        savedCup,
        apexRound,
        cupPaused,
        cupFinishing,
        trophy: awards.apex,
      }),
    };
  }
  if (!event) return { header, content: demoFinale(profile) };
  const cup = event.cup && cupDefinition(event.cup);
  const state =
    cup && savedCup?.cupId === cup.id && !cupComplete(savedCup)
      ? savedCup
      : null;
  const blocked = cup && savedCup && !state && !cupComplete(savedCup);
  const heading = blocked || state ? '' : picker;
  const index = state ? state.results.length : 0;
  const track = cup ? cup.tracks[index] : event.track;
  const level = catalog.find((entry) => entry.id === track);
  const done = profile.saga.includes(event.id);
  const model = suspended?.ship.id ?? event.ship ?? state?.shipId ?? shipId;
  const factory = !!event.kit;
  const equipment = suspended
    ? (suspended.vehicle.equipment ?? [])
    : eventBuild(event, sessionBuild(profile, model)).equipment;
  const [action, label] = blocked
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
    ...((state?.difficulty ?? fixedDifficulty)
      ? [(state?.difficulty ?? fixedDifficulty) + ' opponents']
      : []),
  ];
  const caption = event.chapter + '  /  ' + level.name;
  return {
    header,
    content:
      heading +
      `<article class="saga-hero">
 <img class="saga-world" src="${assetURL(`assets/menu/${track}.webp`)}" alt="">
 <div class="saga-brief">
 ${tag(caption)}
 <h2>${esc(cup?.name ?? event.name)}</h2>
 <div class="saga-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>
 <p>${esc(note)}</p>
 ${!blocked ? objective(event, profile, done) : ''}
 <div class="saga-cta"><button class="primary" data-action="${action}">${label} →</button></div>
 </div>
 ${cup ? `<img class="saga-metal" src="${cupArt(cup.id).trophy}" alt="">` : ''}
 ${!blocked ? loadout(model, equipment, factory, binding) : ''}
 </article>` +
      timeline(profile, event, opening),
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
    message += ' Apex Cup is open.';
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
    ${promoted ? `<strong class="saga-promotion" data-license-tier="${tier}">${licenseBadgeImage(tier)}${esc(licenseName(after))}</strong>` : ''}
    ${medalView(place)}${bonus ? tag(podiumBonus) : ''}
    <p>${esc(message)}</p>
    ${next ? tag('Next  /  ' + (next.cup ? cupDefinition(next.cup).name : next.name)) : ''}
    </div>`;
}
