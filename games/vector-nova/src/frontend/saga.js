import {
  SAGA,
  nextEvent,
  eventAvailable,
  eventBuild,
  eventObjective,
  eventReward,
  licenseName,
  licenseMark,
  medal,
} from '../progression/saga.js';
import { sessionBuild } from '../progression/profile.js';
import { IS_DEMO } from '../progression/edition.js';
import { equipmentById } from '../progression/catalog.js';
import { rewardIcon } from '../progression/view.js';
import { cupDefinition, cupComplete } from '../race/cup.js';
import { cupArt } from './cup-art.js';
import { escapeHTML as esc } from '../ui/html.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import { PILOT_FINISHES, pilotPortrait } from '../ships/pilot-finishes.js';
import './saga.css';

const tag = (s) => `<span class="saga-tag">${esc(s)}</span>`;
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
        <span>${tag('Your ship')}<strong>${esc(shipName(shipId))}</strong></span>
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

function trophyRoom(cups, awards) {
  return `<div class="saga-cups">${cups
    .map((cup) => {
      const art = cupArt(cup.id),
        record = awards[cup.id];
      return `<article style="--metal:${art.accent}" class="${record ? 'won' : ''}">
   <img src="${art.trophy}" alt=""><h2>${esc(cup.name)}</h2>
   ${tag(record ? `${record.points} pts · ${record.difficulty}` : `${cup.tracks.length} races`)}
   <p>${record ? 'Won ' + new Date(record.earnedAt).toLocaleDateString() : 'Win the championship'}</p></article>`;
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
    : (prize?.name ?? event.prize ?? 'Advance the campaign');
  return `<div class="saga-goal">
  ${prize ? rewardIcon(prize.id) : !IS_DEMO && !done && event.tutorial ? shipArt('shrike') : ''}
  <div>${tag(label)}<strong>${esc(title)}</strong>
  ${bonus ? '<small>Optional · First podium +2 XP</small>' : medalView(best)}</div></div>`;
}

function timeline(profile, event, current) {
  const count = profile.saga.length;
  return `<div class="saga-row">${tag(IS_DEMO ? 'Demo  /  Choose an event' : 'Season 01  /  Opening series')}${tag(count + ' of ' + SAGA.length + ' complete')}</div>
 <div class="saga-route${IS_DEMO ? ' demo-route' : ''}">${SAGA.map(
   (step, i) => {
     const name = step.cup ? cupDefinition(step.cup).name : step.name;
     const best = profile.eventBests[step.id];
     const done = profile.saga.includes(step.id);
     const active = step === current;
     const status = done
       ? 'Completed'
       : active
         ? 'Current'
         : IS_DEMO
           ? 'Available'
           : 'Preview';
     return `<button data-beat="${i}" class="${done ? 'complete' : active ? 'current' : ''}" aria-pressed="${step === event}" aria-label="${esc(name)} · ${status}${best ? ' · P' + best : ''}">
 <small>${done ? '✓' : active ? '▶' : '0' + (i + 1)} &nbsp;${medalView(best) || step.chapter}</small><strong>${esc(name)}</strong></button>`;
   },
 ).join('')}</div>`;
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
  cupEquipment,
  difficulty,
  binding,
  resume,
  canAdjust,
}) {
  const current = nextEvent(profile, savedCup);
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
    return { header, content: collection() };
  if (tab === 'trophies') return { header, content: trophyRoom(cups, awards) };
  const event = SAGA[preview] ?? current;
  if (IS_DEMO && !event) return { header, content: demoFinale(profile) };
  const cup = event?.cup && cupDefinition(event.cup);
  const state =
    cup && savedCup?.cupId === cup.id && !cupComplete(savedCup)
      ? savedCup
      : null;
  const blocked = cup && savedCup && !state && !cupComplete(savedCup);
  const index = state ? state.results.length : 0;
  const track = cup ? cup.tracks[index] : (event?.track ?? 'cindercoil');
  const level = catalog.find((entry) => entry.id === track);
  const done = event && profile.saga.includes(event.id);
  const locked = event && !eventAvailable(event, profile);
  const model = event?.ship ?? state?.shipId ?? shipId;
  const factory = !!event?.kit;
  const fitting = cup && !state && cupEquipment.length > 0;
  const build = sessionBuild(profile, model);
  const equipment = cup
    ? [...build.equipment]
    : event
      ? eventBuild(event, build).equipment
      : [];
  if (fitting) for (const { slot, id } of cupEquipment) equipment[slot] = id;
  const label = locked
    ? 'Back to current event'
    : !event
      ? 'View championships'
      : blocked
        ? 'Manage saved cup'
        : resume === event
          ? 'Resume event'
          : cup
            ? state
              ? 'Continue cup'
              : fitting
                ? 'Fit gear & start cup'
                : 'Start cup'
            : done
              ? 'Replay heat'
              : event.tutorial
                ? 'Start exhibition'
                : 'Start heat';
  const note = blocked
    ? `Finish or abandon your saved ${cupDefinition(savedCup.cupId).name} before entering this championship.`
    : !event
      ? SAGA.at(-1).result
      : event.story;
  const facts = event
    ? [
        cup ? `Round ${index + 1} / ${cup.tracks.length}` : '1 lap',
        cup ? shipName(model) : 'Grid P' + event.grid + ' / 10',
        state?.difficulty ?? difficulty,
        ...(event.pickupPreset === 'noncombat' ? ['Boost + shield gates'] : []),
      ]
    : ['World Tour', licenseName(profile)];
  const title = cup?.name ?? event?.name ?? 'Tour unlocked';
  const adjust =
    event &&
    !locked &&
    !factory &&
    !blocked &&
    canAdjust &&
    !state &&
    resume !== event;
  return {
    header,
    content:
      `<article class="saga-hero">
 <img class="saga-world" src="${assetURL(`assets/menu/${track}.webp`)}" alt="">
 <div class="saga-brief">
 ${tag(event ? `${locked ? 'Preview  /  ' : ''}${event.chapter}  //  ${level.name}` : 'Opening series complete')}
 <h2>${esc(title)}</h2>
 <div class="saga-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>
 <p>${esc(note)}</p>
 ${event && !blocked ? objective(event, profile, done) : ''}
 <div class="saga-cta"><button class="primary" data-action="${locked ? 'saga-story' : 'saga-play'}">${label} →</button>
 ${adjust ? '<button data-action="saga-garage">Garage</button>' : ''}</div>
 </div>
 ${cup ? `<img class="saga-metal" src="${cupArt(cup.id).trophy}" alt="">` : ''}
 ${event && !blocked ? loadout(model, equipment, factory, binding) : ''}
 </article>` + timeline(profile, event, current),
  };
}

export function sagaDebrief(event, before, after, place) {
  const previous = before.eventBests[event.id];
  const replay = before.saga.includes(event.id);
  const promoted = licenseName(before) !== licenseName(after);
  const bonus = !IS_DEMO && !event.tutorial && !medal(previous) && medal(place);
  const best = after.eventBests[event.id];
  const reward = eventReward(event, before);
  const message = replay
    ? best < (previous ?? Infinity)
      ? 'New best finish · P' + best
      : 'Best finish · P' + best
    : event.reward &&
        reward?.id !== event.reward &&
        event.chapter === 'Reserve' &&
        event.id !== 'qualify'
      ? reward
        ? 'Heat complete. Your next upgrade is ready in the garage.'
        : 'Heat complete. Your next entry is confirmed.'
      : event.result;
  const next = nextEvent(after);
  return `<div class="saga-debrief">
    ${promoted ? `<strong class="saga-promotion">${licenseMark(after)} &nbsp; / &nbsp; ${esc(licenseName(after))}</strong>` : ''}
    ${medalView(place)}${bonus ? tag('First podium · +2 XP') : ''}
    <p>${esc(message)}</p>
    ${next ? tag('Next  /  ' + (next.cup ? cupDefinition(next.cup).name : next.name)) : ''}
    </div>`;
}
