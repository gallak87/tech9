import { escapeHTML as esc } from '../ui/html.js';
import { assetURL } from '../assets/url.js';
import { SHIPS } from '../ships/catalog.js';
import { formatTime } from '../race/timing.js';
import { raceGrid, GRID_SIZE } from './grid.js';

const hull = (id) => SHIPS.find((s) => s.id === id);
const choice = (id, label, selected) =>
  `<button data-room="${esc(id)}" aria-pressed="${!!selected}">${esc(label)}</button>`;
const button = (id, label) =>
  `<button data-room="${esc(id)}">${esc(label)}</button>`;
const primary = (id, label, detail, disabled = false) =>
  `<button class="primary" data-room="${id}" ${disabled ? 'disabled' : ''}><strong>${label}</strong><small>${esc(detail)}</small></button>`;
const modeName = (rules) => (rules.combat ? 'Combat' : 'Pure racing');
const laps = (rules) =>
  rules.sprint
    ? 'Sprint'
    : rules.laps + ' ' + (rules.laps === 1 ? 'lap' : 'laps');
const shuffleIcon =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-4-4 4 4-4 4"/></svg>';
function switcher(label, options) {
  return `<div class="race-difficulty" role="group" aria-label="${label}">${options.map((o) => choice(...o)).join('')}</div>`;
}
export function raceRow(entry, preview) {
  const { id, rules, count, track } = entry;
  const playing = rules.phase === 'race';
  const locked = playing || count >= GRID_SIZE;
  return `<button class="race-strip" data-room="join-${esc(id)}" ${locked ? 'disabled' : ''}>
 ${preview(track.id)}
 <span class="strip-course"><strong>${esc(track.name)}</strong><small>${esc(rules.name || 'Host')} · ${modeName(rules)} · ${laps(rules)}</small></span>
 <span class="strip-count">${count}<small> / ${GRID_SIZE}</small></span>
 <b>${playing ? 'Racing' : locked ? 'Full' : 'Join →'}</b></button>`;
}
function pilotRow(p, me, owner, score) {
  const ship = hull(p.ship);
  const label = p.bot
    ? ' · AI'
    : score?.takeover
      ? ' · AI takeover'
      : p.id === me
        ? ' · YOU'
        : '';
  return `<li><img src="${assetURL('assets/menu/ships/' + (ship?.id ?? 'shrike') + '.jpg')}" alt=""><strong>${esc(p.name)}${label}</strong><span>${esc(ship?.name ?? 'Joining…')}</span><b>${score ? (score.time === null ? 'DNF' : score.valid ? formatTime(score.time) : 'Invalid') : p.id === owner ? 'Host' : p.ready ? 'Ready' : 'Joining'}</b></li>`;
}

export function lobbyView({
  me,
  tab,
  ship,
  mode,
  random,
  searching,
  room,
  rules,
  players,
  results,
  name,
  sample,
  notice,
  invite,
  ready,
  working,
}) {
  const host = room?.owner === me;
  const priv = mode === 'private';
  const occupancy = players.length + ' / ' + GRID_SIZE + ' pilots';
  const actions =
    '<div class="race-actions">' +
    (working
      ? primary('working', working, '', true)
      : results
        ? primary('again', 'Return to lobby →', 'Next race')
        : room
          ? host
            ? primary('start', 'Start race →', occupancy, !ready)
            : primary('waiting', 'Joined', occupancy, true)
          : searching
            ? primary(
                'searching',
                'Finding race…',
                modeName({ combat: mode === 'combat' }),
                true,
              )
            : priv
              ? primary('create', 'Create lobby →', 'Private')
              : primary(
                  'find',
                  'Find race →',
                  mode === 'combat' ? 'Combat' : 'Pure racing',
                )) +
    (!room
      ? switcher('Online race mode', [
          ['combat', 'Combat', mode === 'combat'],
          ['pure', 'Pure racing', mode === 'pure'],
          ['private', 'Private', priv],
        ])
      : `<div class="menu-extras">${sample ? '' : button('invite', 'Invite friends')}${button('leave', 'Leave lobby')}</div>`) +
    '</div>';
  const heading = results ? 'Race results' : room ? 'Starting grid' : '';
  const tabs = heading
    ? `<h2 class="records-heading">${heading}</h2>`
    : choice('maps', 'Maps', tab === 'maps') +
      choice('races', 'Races', tab === 'races') +
      choice('friends', 'Friends', tab === 'friends');
  const top = `<header class="course-sources online-tabs">${tabs}<span class="online-account"><i></i>${esc(name)} · ${sample ? 'Local' : 'Steam'}</span></header>`;
  let content;
  if (room) {
    const grid = raceGrid(players, rules.ai);
    const fill = rules.ai ? grid.length - players.length : 0;
    const ai = fill ? fill + ' AI' : 'No AI';
    const rows = results
      ? results.map((r) => pilotRow(grid[r.slot], me, room.owner, r))
      : players.map((p) => pilotRow(p, me, room.owner));
    const fillControl =
      results || players.length >= GRID_SIZE
        ? ''
        : host
          ? choice('ai', 'AI fill · ' + (rules.ai ? fill : 'Off'), rules.ai)
          : `<span>${ai}</span>`;
    content = `<div class="online-label"><b>${results ? 'Classification' : modeName(rules) + ' · ' + laps(rules) + ' · ' + (rules.private ? 'Private' : 'Public')}</b>${fillControl}<span data-launch></span></div><ol class="online-grid">${rows.join('')}</ol>`;
  } else if (tab === 'maps') {
    content = `<div class="race-difficulty map-preset" role="group" aria-label="Map selection"><button data-room="random" aria-pressed="${random}">${shuffleIcon} Random map</button>${choice('select', 'Select map', !random)}</div>`;
  } else if (tab === 'ships') {
    content = `<div class="online-label"><b>Choose a ship</b></div><div class="online-ships">${SHIPS.map((s) => `<button data-room="ship-${s.id}" aria-pressed="${s.id === ship}"><img src="${assetURL('assets/menu/ships/' + s.id + '.jpg')}" alt=""><strong>${s.name}</strong></button>`).join('')}</div>`;
  } else {
    const timer = searching
      ? `<div class="online-search"><div><span data-decision>Hosting in</span> <b data-clock></b></div><div class="race-difficulty">${button('stop', 'Stop')}${button('create', 'Create now')}</div><progress max="15" value="15" aria-label="Seconds to match"></progress></div>`
      : '';
    content =
      timer +
      `<div class="online-label"><b>${tab === 'friends' ? 'Friends racing' : 'Available races'}</b>${button('refresh', 'Refresh ↻')}</div><div class="online-feed" aria-live="polite"></div>`;
  }
  const invitation = invite
    ? `<div class="online-label"><b>Race invitation</b>${button('accept', 'Join →')}${button('decline', 'Dismiss')}</div>`
    : '';
  return {
    actions,
    header: top + invitation,
    content:
      content + `<p role="status" class="online-note">${esc(notice)}</p>`,
  };
}
