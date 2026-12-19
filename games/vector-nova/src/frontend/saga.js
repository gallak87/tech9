import { SAGA, nextEvent } from '../progression/saga.js';
import { REWARDS } from '../progression/catalog.js';
import { rewardIcon } from '../progression/view.js';
import { cupDefinition, cupComplete } from '../race/cup.js';
import { cupArt } from './cup-art.js';
import { escapeHTML as esc } from '../ui/html.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import './saga.css';

const tag = (s) => `<span class="saga-tag">${esc(s)}</span>`;
const shipName = (id) => SHIPS.find((ship) => ship.id === id)?.name;
const eventPrize = (event) =>
  event.prize ?? REWARDS.find((r) => r.id === event.reward)?.name;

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

export function sagaView({
  profile,
  tab,
  preview,
  collection,
  cups,
  awards,
  savedCup,
  route,
  catalog,
  shipId,
  fitJump,
  difficulty,
  binding,
  resume,
}) {
  const current = nextEvent(profile);
  const count = profile.saga.length;
  const nav = `<nav class="saga-nav" aria-label="Career pages">${[
    ['story', 'The tenth seat'],
    ['trophies', 'Trophy room'],
    ['collection', 'Collection & saves'],
  ]
    .map(
      ([id, name]) =>
        `<button data-action="saga-${id}" aria-pressed="${id === tab}">${name}</button>`,
    )
    .join('')}</nav>`;
  if (tab === 'collection') return nav + collection();
  if (tab === 'trophies') return nav + trophyRoom(cups, awards);
  const event = SAGA[preview] ?? current;
  const cup = event?.cup && cupDefinition(event.cup);
  const state =
    cup && savedCup?.cupId === cup.id && !cupComplete(savedCup)
      ? savedCup
      : null;
  const blocked = cup && savedCup && !state && !cupComplete(savedCup);
  const index = state ? state.results.length : 0;
  const track = cup ? cup.tracks[index] : (event?.track ?? 'cindercoil');
  const level = catalog.find((entry) => entry.id === track);
  const art = route(track);
  const active = event === current;
  const done = event && count > SAGA.indexOf(event);
  const model = event?.ship ?? state?.shipId ?? shipId;
  const factory = ['delivery', 'bastion'].includes(event?.id);
  const prize = event && eventPrize(event);
  const label = !active
    ? 'Back to current event'
    : !event
      ? 'View championships'
      : blocked
        ? 'Manage saved cup'
        : resume
          ? 'Resume event'
          : cup
            ? state
              ? 'Continue cup'
              : fitJump
                ? 'Fit Jump Drive & start cup'
                : 'Start cup'
            : event.solo
              ? 'Start flight'
              : 'Start heat';
  const ownsBastion = profile.claims.includes('ship-bastion');
  const note = blocked
    ? `Finish or abandon your saved ${cupDefinition(savedCup.cupId).name} before entering this championship.`
    : !event
      ? SAGA.at(-1).result
      : done
        ? event.result
        : event.id === 'bastion' && ownsBastion
          ? 'Take the factory version of your Bastion through the furnace at Cindercoil. Finish in the top five to close the opening series.'
          : event.story;
  const facts = event
    ? [
        factory ? 'Factory ' + shipName(model) : shipName(model),
        cup ? `Round ${index + 1} / ${cup.tracks.length}` : '1 lap',
        event.solo ? 'Solo' : (state?.difficulty ?? difficulty),
      ]
    : ['World Tour', 'Independent pilot'];
  const item =
    event?.id === 'flight'
      ? 'Jump Drive'
      : event?.id === 'bastion'
        ? 'Deflector'
        : null;
  const title = cup?.name ?? event?.name ?? 'Tour unlocked';
  return (
    nav +
    `<article class="saga-hero">
 <img class="saga-world" src="${assetURL(art.preview)}" alt="">
 <div class="saga-brief">
 ${tag(event ? `${event.chapter}  //  ${level.name}` : 'Opening series complete')}
 <h2>${esc(title)}</h2>
 <div class="saga-facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>
 <p>${esc(note)}</p>
 ${event ? `<div class="saga-goal">${event.reward ? rewardIcon(event.reward) : ''}<div>${tag(event.objective ?? 'Finish in any position')}<strong>${esc(prize)}${profile.claims.includes(event.reward) ? ' · Owned' : ''}</strong></div></div>` : ''}
 <div class="saga-cta"><button class="primary" data-action="${active ? 'saga-play' : 'saga-story'}">${label} →</button>
 ${item ? `<span class="saga-control"><b data-hint="equipment1">${esc(binding)}</b> ${item}</span>` : ''}</div>
 </div>
 ${cup ? `<img class="saga-metal" src="${cupArt(cup.id).trophy}" alt="">` : ''}
 </article>
 <div class="saga-row">${tag('Season 01  /  Opening series')}${tag(count + ' of ' + SAGA.length + ' complete')}</div>
 <div class="saga-route">${SAGA.map(
   (
     step,
     i,
   ) => `<button data-beat="${i}" class="${i < count ? 'complete' : i === count ? 'current' : ''}" aria-pressed="${step === event}" aria-label="${esc(step.name)} · ${i < count ? 'Completed' : i === count ? 'Current' : 'Preview'}">
 <small>${i < count ? '✓' : i === count ? '▶' : '0' + (i + 1)} &nbsp;${step.chapter}</small><strong>${step.cup ? cupDefinition(step.cup).name : esc(step.name)}</strong></button>`,
 ).join('')}</div>`
  );
}
