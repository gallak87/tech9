import {
  CUPS,
  availableCups,
  cupDefinition,
  cupComplete,
  cupStandings,
  cupRaceRows,
  cupChampion,
  cupGridOrder,
} from '../race/cup.js';
import { apexFinalRound, cupCard, cupModeUnlock } from './cup-art.js';
import { SHIPS } from '../ships/catalog.js';
import { formatTime } from '../race/timing.js';
import { trackChallenge } from './track-challenge.js';
import { assetURL } from '../assets/url.js';
import { escapeHTML as esc } from '../ui/html.js';
import {
  classificationColors,
  classificationRowAttributes,
} from '../ui/race-classification.js';
import { difficultyDescriptionView } from './difficulty.js';
const button = (action, label, primary = false) =>
  `<button data-action="${action}" class="${primary ? 'primary' : ''}">${label}</button>`;
const time = (ms) => formatTime(ms == null ? null : ms / 1000);

export function cupPositionText(state) {
  const standings = cupStandings(state);
  const player = standings.find((row) => row.id === 'player');
  const tied = standings.some(
    (row) => row !== player && row.position === player.position,
  );
  return `${tied ? 'Joint ' : ''}P${player.position} · ${player.points} pts`;
}
// Preserve the actual ranks when showing the player's part of the field.
function nearby(rows, complete = false) {
  const player = rows.findIndex((row) => row.id === 'player');
  return complete ? rows : rows.slice(Math.max(0, player - 2), player + 3);
}
function raceTable(rows, complete, colors) {
  return `<table class="cup-table"><caption>Race classification</caption><thead><tr><th scope="col">Pos</th><th scope="col">Pilot</th><th scope="col">Time</th><th scope="col">Pts</th></tr></thead><tbody>${nearby(
    cupRaceRows(rows),
    complete,
  )
    .map(
      (r) =>
        `<tr ${classificationRowAttributes(r.id, colors)}><td>${r.position ?? '—'}</td><th scope="row">${r.name}</th><td>${r.status === 'finished' ? time(r.timeMs) : 'DNF'}</td><td>+${r.points}</td></tr>`,
    )
    .join('')}</tbody></table>`;
}
function standingsTable(rows, complete, colors) {
  return `<table class="cup-table cup-standings"><caption>${complete ? 'Final cup standings' : 'Cup standings'}</caption><thead><tr><th scope="col">Pos</th><th scope="col">Pilot</th><th scope="col">Pts</th></tr></thead><tbody>${nearby(
    rows,
    complete,
  )
    .map(
      (r) =>
        `<tr ${classificationRowAttributes(r.id, colors)}><td>${r.position}</td><th scope="row">${esc(r.name)}</th><td>${r.points}</td></tr>`,
    )
    .join('')}</tbody></table>`;
}
function confirmation(action) {
  const abandon = action === 'abandon';
  return `<div class="cup-confirm menu-card" role="group" aria-label="Confirm ${action}"><p><strong>${abandon ? 'Abandon this cup?' : 'Restart this cup?'}</strong> Saved scores will be deleted.</p><div class="front-actions">${button('cup-cancel', 'Cancel')}${button('cup-confirm', abandon ? 'Abandon cup' : 'Restart cup', true)}</div></div>`;
}

function pointsGap(standings) {
  const player = standings.find((row) => row.id === 'player');
  const rival = standings.find((row) => row.id !== 'player');
  const gap = player.points - rival.points;
  if (gap === 0) {
    // Equal points need not mean equal rank. Wins and times break ties.
    if (player.position !== rival.position)
      return `Level on points with ${rival.name} · P${player.position} on tiebreak`;
    return standings.filter((row) => row.position === 1).length > 2
      ? 'Tied for the lead'
      : `Tied for the lead with ${rival.name}`;
  }
  const points = Math.abs(gap);
  return `${points} ${points === 1 ? 'point' : 'points'} ${gap > 0 ? 'ahead of' : 'behind'} ${rival.name}`;
}

function gridSummary(state, cup, standings) {
  if (cupComplete(state)) return '';
  const next = state?.phase === 'results';
  const position = cupGridOrder(state, { next }).indexOf('player') + 1;
  const hint = state?.results.length
    ? `<span class="cup-points-gap">${esc(pointsGap(standings))}</span>`
    : cup.id === 'apex'
      ? 'Win on total points over five races.'
      : 'Strong finishes move you forward. Poor results set you back.';
  return `<p class="cup-summary cup-grid-progress"><strong>${next ? 'Next grid' : 'Starting grid'}: P${String(position).padStart(2, '0')} / 10</strong> · ${hint}</p>`;
}

export function roundScore(rows) {
  const score = cupRaceRows(rows).find((row) => row.id === 'player');
  return score.position
    ? `P${score.position} · +${score.points} pts`
    : 'DNF · 0 pts';
}

function resultsView({
  state,
  cup,
  title,
  complete,
  standings,
  colors,
  trackName,
  eventFormat,
  routes,
  notice,
  confirm,
}) {
  const finale = apexFinalRound(cup, state);
  const nextLabel = finale ? 'Final round' : 'Up next';
  const race = cupRaceRows(state.results[state.eventIndex]);
  const player = race.find((row) => row.id === 'player');
  const route = `<ol class="cup-route" style="--cup-events:${cup.tracks.length}">${cup.tracks
    .map((id, i) => {
      const preview = routes.find((entry) => entry.id === id)?.preview;
      return `<li ${state.eventIndex === i ? 'aria-current="step"' : ''} class="${state.results[i] ? 'scored' : ''}">${preview ? `<img src="${esc(assetURL(preview))}" alt="">` : ''}<span class="cup-event-number">${String(i + 1).padStart(2, '0')}</span><strong>${esc(trackName(id))}</strong><small>${state.results[i] ? roundScore(state.results[i]) : eventFormat(id) + ' · ' + (i === state.eventIndex + 1 ? nextLabel : 'Upcoming')}</small></li>`;
    })
    .join('')}</ol>`;
  const actions = complete
    ? `<div class="cup-result-actions front-actions">${button('cup-hub', 'Choose another cup →', true)}${button('race-tab', 'Quick Race')}</div>`
    : confirm
      ? confirmation(confirm)
      : `<div class="cup-result-actions"><div class="front-actions">${button('cup-next', 'Next race →', true)}${button('cup-retry', 'Retry race')}${button('home', 'Back to Cups')}</div><details class="cup-options"><summary>Cup options</summary><div class="front-actions">${button('cup-restart', 'Restart cup')}${button('cup-abandon', 'Abandon cup')}</div></details></div>`;
  return `<section class="cup-panel cup-results-panel" ${finale ? 'data-apex="final"' : ''} aria-label="${esc(cup.name)}"><div class="cup-result-heading"><div class="front-heading"><span class="kicker">${complete ? esc(cup.name.toUpperCase()) + ' / FINAL' : `${esc(cup.name.toUpperCase())} / RACE ${state.eventIndex + 1} OF ${cup.tracks.length}`}</span><h1 tabindex="-1">${title}</h1></div><dl class="cup-personal"><div><dt>Race finish</dt><dd>${player.position ? `<span class="cup-place-prefix">P</span>${String(player.position).padStart(2, '0')}` : 'DNF'}</dd></div><div><dt>Points</dt><dd>+${player.points}</dd></div><div><dt>Race time</dt><dd class="cup-personal-time">${player.status === 'finished' ? time(player.timeMs) : '—'}</dd></div></dl></div>${actions}${gridSummary(state, cup, standings)}${route}${notice ? `<p class="cup-save" role="status">${esc(notice)}</p>` : ''}${standingsTable(standings, complete, colors)}<details class="cup-race-details"><summary>Race results</summary>${state.results.map((rows, i) => `<section><h2>Race ${i + 1} · ${esc(trackName(cup.tracks[i]))}</h2>${raceTable(rows, complete, colors)}</section>`).join('')}</details></section>`;
}
// The primary action follows the saved championship phase.
export function cupLaunch(state, cupId, live = false) {
  const cup = cupDefinition(state?.cupId ?? cupId);
  if (!state)
    return {
      action: 'cup-start',
      label: 'Start cup →',
      detail: `${cup.tracks.length} races · 9 rivals`,
    };
  if (cupComplete(state))
    return {
      action: 'cup-hub',
      label: 'Choose another cup →',
      detail: cupChampion(state) ? 'Cup champion' : 'Final standings',
    };
  const finale = apexFinalRound(cup, state);
  if (state.phase === 'results')
    return {
      action: 'cup-next',
      label: finale ? 'Start final race →' : 'Next race →',
      detail: `Race ${state.eventIndex + 2} / ${cup.tracks.length}`,
    };
  return {
    action: 'cup-resume',
    label: `${live ? 'Resume' : 'Start'} ${finale ? 'final ' : ''}race →`,
    detail: `Race ${state.eventIndex + 1} / ${cup.tracks.length}`,
  };
}
export function cupView({
  state,
  notice,
  catalog,
  routes,
  shipId,
  difficulty,
  cupId = CUPS[0].id,
  live = false,
  confirm = null,
  menu = null,
  collection = {},
  cups = availableCups(),
}) {
  const cup = cupDefinition(state?.cupId ?? cupId) ?? CUPS[0];
  const trackName = (id) => catalog.find((l) => l.id === id)?.name ?? id;
  const eventFormat = (id) =>
    routes.find((route) => route.id === id)?.closed === false
      ? 'Sprint · 1 descent'
      : 'Circuit · 2 laps';
  const complete = cupComplete(state);
  const modeUnlock = cupModeUnlock(
    cup.id,
    !!collection[cup.id] || !!(complete && cupChampion(state)),
  );
  const standings = state ? cupStandings(state) : [];
  const colors = classificationColors(state?.shipId ?? shipId);
  const player = standings.find((r) => r.id === 'player');
  const tied =
    complete &&
    standings.filter((r) => r.position === player.position).length > 1;
  const title = complete
    ? `${tied ? 'Joint ' : ''}${cupChampion(state) ? 'Cup champion.' : `Cup finished · ${player.position}/10`}`
    : cup.name;
  if (!menu && state?.phase === 'results')
    return resultsView({
      state,
      cup,
      title: complete ? title : esc(trackName(cup.tracks[state.eventIndex])),
      complete,
      standings,
      colors,
      trackName,
      eventFormat,
      routes,
      notice,
      confirm,
    });
  const apex = cup.id === 'apex';
  const finale = apexFinalRound(cup, state);
  const stage = finale ? 'final' : state ? 'active' : 'start';
  // The previous score can still be open. Highlight the first unscored
  // round, which is what the saved cup's launch button will start.
  const current = state?.results.length;
  function roundDetail(id, i) {
    const rows = state?.results[i];
    if (apex) {
      if (!rows) return eventFormat(id);
      return roundScore(rows);
    }
    const status = rows
      ? 'Scored'
      : current === i
        ? 'Current race'
        : state
          ? 'Upcoming'
          : trackChallenge(id);
    return `${eventFormat(id)} · ${status}`;
  }
  const route = `<ol class="cup-route" style="--cup-events:${cup.tracks.length}">${cup.tracks
    .map(
      (id, i) => `<li ${current === i ? 'aria-current="step"' : ''}>
        <span>${apex ? String(i + 1).padStart(2, '0') : i + 1}</span>
        ${menu ? `<span class="cup-event-art">${menu.eventArt(id)}</span>` : ''}
        <strong>${esc(trackName(id))}</strong><small>${roundDetail(id, i)}</small>
      </li>`,
    )
    .join('')}</ol>`;
  // Narrow setup and the cup picker are separate pages. Keep the five
  // rounds visible on setup without duplicating the picker's controls.
  if (apex && menu?.overview) {
    return `<section class="cup-panel cup-menu-panel cup-overview" data-apex="${stage}" aria-label="${esc(cup.name)}">${menu.hero(title)}${gridSummary(state, cup, standings)}${route}</section>`;
  }
  const retry =
    state && (live || state.phase === 'results')
      ? button('cup-retry', `Retry race ${state.eventIndex + 1}`)
      : '';
  const controls = `${retry}${button('cup-restart', 'Restart cup')}${button('cup-abandon', 'Abandon cup')}`;
  let actions;
  if (confirm && !complete) {
    actions = confirmation(confirm);
  } else if (!state) {
    actions = `<div class="front-actions">${button('cup-start', `Start ${esc(cup.name)} →`, true)}${button('home', 'Back to Cups')}</div>`;
  } else if (complete) {
    actions = `<div class="front-actions">${button('cup-hub', 'Choose another cup →', true)}${button('race-tab', 'Quick Race')}</div>`;
  } else {
    const next = state.phase === 'results';
    actions = `<div class="front-actions cup-actions">${next ? button('cup-next', `Continue → ${esc(trackName(cup.tracks[state.eventIndex + 1]))}`, true) : button('cup-resume', `${live ? 'Resume' : 'Start'} race ${state.eventIndex + 1} →`, true)}${controls}${button('home', 'Save & return to setup')}</div>`;
  }
  const scores = state?.results.length
    ? `<div class="cup-results-grid"><section>${state.results.map((rows, i) => `<details id="cup-score-race-${i + 1}"><summary>Race ${i + 1} · ${esc(trackName(cup.tracks[i]))} · ${eventFormat(cup.tracks[i])}</summary>${raceTable(rows, complete, colors)}</details>`).join('')}</section><section>${standingsTable(standings, complete, colors)}</section></div>`
    : '';
  if (menu) {
    const picker = !state
      ? `<fieldset class="cup-picker" aria-label="Choose a cup">${cups.map((entry) => cupCard(entry, cup.id, collection)).join('')}</fieldset>`
      : '';
    const management =
      confirm && !complete
        ? actions
        : state && !complete
          ? `<div class="cup-management">${controls}</div>`
          : '';
    return `<section class="cup-panel cup-menu-panel" ${apex ? `data-apex="${stage}"` : ''} aria-label="${esc(cup.name)}">${menu.hero(title)}${picker}${route}${gridSummary(state, cup, standings)}${notice ? `<p class="cup-save" role="status">${esc(notice)}</p>` : ''}${management}${scores ? `<details class="cup-scores"><summary>Standings & race results · ${state.results.length}/${cup.tracks.length} scored</summary>${scores}</details>` : ''}${menu.actions ?? ''}</section>`;
  }
  return `<section class="cup-panel"><div class="front-heading"><span class="kicker">CUPS / ${esc(cup.name.toUpperCase())}</span><h1 tabindex="-1">${title}</h1></div>${!state ? `<fieldset class="cup-picker"><legend>Choose a cup</legend>${cups.map((entry) => cupCard(entry, cup.id, collection)).join('')}</fieldset>` : ''}${route}${gridSummary(state, cup, standings)}<p class="cup-summary">${state ? `${esc(SHIPS.find((s) => s.id === state.shipId).name)} · ${state.difficulty} · locked for this cup · ${state.results.length}/${cup.tracks.length} races scored${complete ? ` · ${player.points} points` : ''}` : `${cup.tracks.length} races · 10 pilots`}</p>${modeUnlock ? `<p class="cup-mode-unlock">${modeUnlock}</p>` : ''}${notice ? `<p class="cup-save" role="status">${esc(notice)}</p>` : ''}${!state ? `<section class="cup-setup" aria-label="Cup setup"><fieldset><legend>Ship for all ${cup.tracks.length} races</legend>${SHIPS.map((s) => `<button data-ship="${s.id}" aria-pressed="${shipId === s.id}">${s.name}</button>`).join('')}</fieldset><fieldset aria-describedby="cup-difficulty-description"><legend>Opponent difficulty</legend>${['easy', 'medium', 'hard'].map((d) => `<button data-difficulty="${d}" aria-pressed="${difficulty === d}">${d}</button>`).join('')}</fieldset>${difficultyDescriptionView(difficulty, 'cup-difficulty-description')}</section>` : ''}${actions}${scores}</section>`;
}

function waitingRows(data, shipId) {
  const colors = classificationColors(shipId);
  return nearby(data.standings)
    .map(
      (r) =>
        `<li ${classificationRowAttributes(r.id, colors)}><span>${r.finished ? r.position : '—'}</span><b>${r.id === 'player' ? 'YOU' : esc(r.name)}</b><span>${r.finished ? formatTime(r.totalTime) : 'ON TRACK'}</span></li>`,
    )
    .join('');
}
export function cupWaitingView(data, shipId = data.shipId) {
  return `<section class="result-panel cup-waiting"><div class="front-heading"><span class="kicker">CUP / ${data.courseFormat === 'sprint' ? 'SPRINT' : 'RACE'} FINISH</span><h1 tabindex="-1">Race finished.</h1></div><p>Your time: ${formatTime(data.playerTotalTime)}</p><ol class="results-list" aria-label="Live race classification">${waitingRows(data, shipId)}</ol><p class="results-note" role="status">Finalizing race standings…</p><div class="front-actions">${button('cup-hub', 'Back to Cups', true)}${button('cup-retry', 'Retry this race')}</div></section>`;
}
export function updateCupWaitingView(panel, data, shipId = data.shipId) {
  // Keep the animated panel and focused controls mounted as rivals finish.
  const list = panel.querySelector('.results-list');
  const rows = waitingRows(data, shipId);
  if (list.innerHTML !== rows) list.innerHTML = rows;
}
