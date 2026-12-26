import { SHIPS } from '../ships/catalog.js';
import { escapeHTML as esc } from '../ui/html.js';
import { formatTime, formatDelta } from '../race/timing.js';

// Increase the season when incompatible physics or route changes ship.
export const boardName = (track, start, ship) =>
  'vn_v1_' + track + '_' + start + '_' + ship;
const fleet = ['shrike', 'kestrel', 'needle', 'bastion'];
export function createBoards(platform) {
  const service = platform.bridge;
  const earned = new Set(),
    best = new Map();
  let uploads = Promise.resolve();
  async function award(id) {
    if (!platform.status.online || earned.has(id)) return;
    if (await service.award(id).catch(() => false)) earned.add(id);
  }
  function submit(track, run) {
    const ms = Math.round(run.playerTotalTime * 1000);
    const ship = fleet.indexOf(run.shipId);
    if (
      !platform.status.online ||
      !run.playerValid ||
      ship < 0 ||
      !Number.isSafeInteger(ms) ||
      ms <= 0
    )
      return;
    void award('VN_CLEAN');
    for (const category of ['all', run.shipId]) {
      const board = boardName(track, run.start, category);
      uploads = uploads
        .then(async () => {
          if (ms >= (best.get(board) ?? Infinity)) return;
          const result = await service.submit(board, ms, ship);
          if (!result) return;
          best.set(board, ms);
          if (result.improved && category === 'all')
            notify(
              'New ' +
                (platform.status.sample ? 'test' : 'global') +
                ' best · #' +
                result.rank +
                ' · ' +
                formatTime(ms / 1000),
            );
        })
        .catch(() => {});
    }
    return uploads;
  }
  function notify(text) {
    if (typeof document === 'undefined') return;
    const toast = document.createElement('div');
    toast.className = 'vn-rank';
    toast.setAttribute('role', 'status');
    toast.textContent = text;
    document.body.append(toast);
    setTimeout(() => toast.remove(), 4200);
  }
  async function load(root, { track, ship, start, scope, page }) {
    if (!root) return;
    const rows = await service
      .scores(boardName(track, start, ship), scope, page)
      .catch(() => false);
    if (!root.isConnected) return;
    if (!rows) {
      root.textContent =
        'Rankings unavailable. Your personal records are still here.';
      return;
    }
    const entries =
      scope === 'friends' ? rows.slice(page * 10, page * 10 + 11) : rows;
    root.innerHTML =
      '<ol class="records-list">' +
      entries
        .slice(0, scope === 'near' ? 11 : 10)
        .map((r, i) => {
          const self = r.id === platform.status.id;
          const hull = SHIPS.find((s) => s.id === fleet[r.ship]);
          const delta =
            self && i > 0
              ? ' · ' +
                formatDelta((r.ms - entries[i - 1].ms) / 1000) +
                ' to #' +
                entries[i - 1].rank
              : '';
          return `<li class="vn-pilot" data-self="${self}"><h3>#${r.rank} · ${esc(r.name)}${self ? ' · YOU' : ''}</h3><strong>${formatTime(r.ms / 1000)}</strong><small>${hull?.name ?? '—'}${delta}</small></li>`;
        })
        .join('') +
      '</ol>' +
      (entries.length ? '' : '<p>No times here yet.</p>') +
      (scope === 'near'
        ? ''
        : `<nav class="board-nav"><button data-action="board-prev" ${page ? '' : 'disabled'}>← Previous</button><span>Page ${page + 1}</span><button data-action="board-next" ${entries.length > 10 ? '' : 'disabled'}>Next →</button></nav>`);
  }
  return { submit, award, load };
}
export function boardPanel(state, tracks, sample, personal) {
  const filter = (key, label, values, value) =>
    `<label>${label}<select data-record-filter="${key}" data-controller-keyboard="ArrowLeft ArrowRight">${values.map(([id, text]) => `<option value="${id}" ${value === id ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  const scopes = filter(
    'scope',
    'Rankings',
    [
      ['personal', 'Personal'],
      ['friends', 'Friends'],
      ['global', 'Global'],
      ['near', 'Around me'],
    ],
    state.scope,
  );
  const header = `<div class="records-toolbar board-header">${scopes}<span>${sample ? 'Local test data' : 'Steam'}</span></div>`;
  if (state.scope === 'personal') return header + personal;
  return `<section class="records-panel">${header}<div class="records-toolbar">
    ${filter(
      'track',
      'Track',
      tracks.map((t) => [t.id, t.name]),
      state.track,
    )}
    ${filter('ship', 'Ship', [['all', 'All'], ...SHIPS.map((s) => [s.id, s.name])], state.ship)}
    ${filter(
      'start',
      'Run',
      state.start === 'sprint'
        ? [['sprint', 'Sprint']]
        : [
            ['standing', 'Standing lap'],
            ['flying', 'Flying lap'],
          ],
      state.start,
    )}
    <button data-action="record-trial">Set up trial →</button></div>
    <div class="board-data" role="status">Loading rankings…</div></section>`;
}
