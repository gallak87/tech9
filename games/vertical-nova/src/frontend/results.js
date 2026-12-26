import { eventPassed } from '../progression/saga.js';
import { formatTime } from '../race/timing.js';
import { escapeHTML as escape } from '../ui/html.js';
import {
  classificationColors,
  classificationRowAttributes,
} from '../ui/race-classification.js';

export function heading(kicker, title) {
  return `<div class="front-heading"><span class="kicker">${kicker}</span><h1 tabindex="-1">${title}</h1></div>`;
}

export function campaignResultsView({
  event,
  courseName,
  results,
  message,
  actions,
}) {
  const title = eventPassed(event, results) ? escape(event.name) : 'Try again';
  const rank = results.standings.find((row) => row.id === 'player')?.position;
  return `<section class="result-panel saga-result">${heading(escape(event.chapter + ' / ' + courseName), title)}
    <div class="front-actions results-actions">${actions}</div>
    <div class="result-personal"><span class="kicker">FINAL POSITION · P${rank}</span><strong>${formatTime(results.playerTotalTime)}</strong>${message}</div>
    <div><ol class="results-list" aria-label="Race classification"></ol><p class="results-note" role="status"></p></div></section>`;
}

export function renderStandings(container, results, shipId = results.shipId) {
  const list = container.querySelector('.results-list');
  const colors = classificationColors(shipId);
  list.innerHTML = results.standings
    .map(
      (e) =>
        `<li ${classificationRowAttributes(e.id, colors)}><span>${e.position == null ? '—' : String(e.position).padStart(2, '0')}</span><b>${e.id === 'player' ? 'YOU' : escape(e.name)}</b><span>${e.finished ? formatTime(e.totalTime) : 'ON TRACK'}</span></li>`,
    )
    .join('');
  const note = container.querySelector('.results-note');
  if (note)
    note.textContent = results.standings.some((entry) => !entry.finished)
      ? 'Classification updates as the field finishes.'
      : 'Final classification';
}

function bindResultList(list) {
  list.tabIndex = 0;
  list.dataset.controllerKeyboard = 'ArrowUp ArrowDown';
  list.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return;
    const previous = list.scrollTop;
    list.scrollTop += event.code === 'ArrowUp' ? -40 : 40;
    // Let controller navigation leave the list at either end.
    if (list.scrollTop !== previous) event.preventDefault();
  });
}

export function layoutResults(panel, progression) {
  panel.classList.add('hud-card');
  const classification = panel.querySelector('.results-list');
  if (classification) bindResultList(classification);
  const actions = panel.querySelector('.results-actions, .cup-result-actions');
  if (actions?.matches('.results-actions')) {
    const heading = panel.querySelector(':scope > .front-heading');
    if (heading && heading.nextElementSibling !== actions)
      heading.after(actions);
  }
  if (progression) {
    const heading = panel.firstElementChild;
    const main = document.createElement('div');
    main.className = 'results-main';
    main.append(...panel.childNodes);
    const rewards = document.createElement('aside');
    rewards.className = 'result-rewards';
    rewards.setAttribute('aria-label', 'Rewards');
    rewards.innerHTML = progression;
    const cards = rewards.querySelector('.earned-rewards > div');
    if (cards?.children.length > 3) bindResultList(cards);
    panel.classList.add('results-with-rewards');
    panel.append(heading);
    if (actions) panel.append(actions);
    panel.append(rewards, main);
  }
  return actions;
}
