import { escapeHTML as esc } from '../ui/html.js';
import { SHIPS } from '../ships/catalog.js';
import './lobby.css';

const button = (key, label, disabled = false) =>
  `<button data-room="${key}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
const select = (key, label, items, current) =>
  `<label>${label}<select data-pick="${key}">${items.map(([key, title]) => `<option value="${key}" ${key === current ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`;
function parse(text) {
  try {
    return JSON.parse(text) || {};
  } catch {
    return {};
  }
}
export function createLobby({ platform, tracks, preview, shipId, onRace }) {
  const api = platform.bridge,
    me = platform.status.id;
  const dialog = document.createElement('dialog');
  dialog.className = 'vn-lobby';
  dialog.setAttribute('aria-label', 'Online racing');
  document.body.append(dialog);
  let timer,
    room,
    owner,
    active = false,
    previous = '',
    notice = '',
    access = 'public',
    rules,
    pilot,
    busy = false,
    joining = null;
  const track = (id) => tracks.find((t) => t.id === id);
  const fleet = (id) => SHIPS.find((s) => s.id === id);
  const service = (...args) => api.lobby(...args);
  const current = () => room?.owner === me;
  function draw(title, html, focus) {
    const before = document.activeElement?.dataset;
    const restore = before?.room || before?.pick;
    dialog.innerHTML = `<header><div><small>ONLINE / ${platform.status.sample ? 'LOCAL TEST' : 'STEAM'}</small><h2>${esc(title)}</h2></div><span>${esc(platform.status.name)}</span></header>${html}<p role="status">${esc(notice)}</p>`;
    const controls = [...dialog.querySelectorAll('button:enabled,select')];
    (
      controls.find(
        (c) => (c.dataset.room || c.dataset.pick) === (focus || restore),
      ) || controls[0]
    )?.focus({ preventScroll: true });
  }
  function home() {
    draw(
      'Online racing',
      `<div class="room-actions">${button('quick', 'Quick match')}${button('list', 'Browse lobbies')}${button('friends', 'Join friends')}${button('host', 'Host race')}</div>${button('close', '← Back')}`,
    );
  }
  function open(invite) {
    if (active || dialog.open) return;
    dialog.showModal();
    notice = '';
    if (invite) {
      joining = invite;
      draw(
        'Race invitation',
        button('accept', 'Join lobby') + button('close', 'Decline'),
      );
    } else home();
  }
  async function leave(message = '') {
    clearInterval(timer);
    active = false;
    room = null;
    previous = '';
    await service('leave');
    notice = message;
    if (dialog.open) home();
  }
  function valid(r) {
    return (
      r &&
      track(r.track) &&
      [1, 2, 3].includes(r.laps) &&
      typeof r.combat === 'boolean' &&
      typeof r.ai === 'boolean' &&
      Number.isSafeInteger(r.version) &&
      ['open', 'race'].includes(r.phase) &&
      r.host === owner
    );
  }
  function roster() {
    return room.members
      .map((m) => {
        const data = parse(m.pilot);
        return {
          id: m.id,
          name: String(m.name).slice(0, 32),
          ship: data.ship,
          ready: !!fleet(data.ship) && data.ready === rules.version,
        };
      })
      .sort((a, b) =>
        a.id === owner ? -1 : b.id === owner ? 1 : a.id.localeCompare(b.id),
      );
  }
  function ready() {
    return roster().length >= 2 && roster().every((m) => m.ready);
  }
  function view() {
    const players = roster();
    const host = current();
    const controls = host
      ? select(
          'track',
          'Track',
          tracks.map((t) => [t.id, t.name]),
          rules.track,
        ) +
        select(
          'laps',
          'Laps',
          [1, 2, 3].map((n) => [n, String(n)]),
          rules.laps,
        ) +
        select(
          'combat',
          'Contact & weapons',
          [
            [false, 'Off'],
            [true, 'On'],
          ],
          rules.combat,
        ) +
        select(
          'ai',
          'Fill with AI',
          [
            [false, 'Off'],
            [true, 'On'],
          ],
          rules.ai,
        )
      : `<p>${esc(track(rules.track).name)} · ${rules.laps} laps · ${rules.combat ? 'Combat' : 'No contact'} · ${rules.ai ? 'AI fill' : 'Players only'}</p>`;
    draw(
      'Race lobby · ' + players.length + '/4',
      `
    <div class="room-course">${preview(rules.track)}<div class="room-settings">${controls}</div></div>
    <ol>${players.map((p) => `<li><b>${esc(p.name)}${p.id === owner ? ' · HOST' : ''}</b><span>${fleet(p.ship)?.name ?? 'Joining'}</span><strong>${p.ready ? 'READY' : 'WAITING'}</strong></li>`).join('')}</ol>
    <div class="room-controls">${select(
      'ship',
      'Your ship',
      SHIPS.map((s) => [s.id, s.name]),
      pilot.ship,
    )}
    ${!platform.status.sample ? button('invite', 'Invite friends') : ''}
    ${host ? button('start', 'Start race', !ready() || !onRace) : button('ready', pilot.ready === rules.version ? 'Unready' : 'Ready up')}</div>
    ${button('leave', '← Leave lobby')}`,
    );
  }
  async function publish() {
    await service('pilot', JSON.stringify(pilot));
  }
  async function update() {
    if (
      !(await service('rules', JSON.stringify(rules), rules.phase === 'open'))
    )
      throw Error('Could not update lobby');
  }
  async function refresh() {
    const data = await service('room');
    if (!dialog.open || active) return;
    if (!data || data.owner !== owner || !data.members.some((p) => p.id === me))
      return leave('The host closed the room.');
    const next = parse(data.rules);
    if (!valid(next))
      return leave('This lobby uses a different course or build.');
    rules = next;
    room = data;
    room.members.find((p) => p.id === me).pilot = JSON.stringify(pilot);
    if (rules.phase === 'race' && onRace) {
      if (!ready()) return;
      active = true;
      dialog.close();
      clearInterval(timer);
      const result = await onRace({
        rules: { ...rules },
        players: roster(),
        room: room.id,
      }).catch((error) => ({ message: error.message }));
      if (!active) return;
      active = false;
      dialog.showModal();
      if (!result?.rematch) return leave(result?.message || 'Race ended.');
      if (current()) {
        rules.phase = 'open';
        rules.version++;
        await update();
      }
      pilot.ready = current() ? rules.version : 0;
      await publish();
      previous = '';
      watch();
      return;
    }
    const signature = JSON.stringify([data, notice]);
    if (previous !== signature) {
      previous = signature;
      view();
    }
  }
  function watch() {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!busy) void run(refresh);
    }, 400);
  }
  async function enter(host, id) {
    const joined = await service(host ? 'create' : 'join', host ? access : id);
    if (!joined)
      throw Error('Could not enter this lobby. Refresh and try again.');
    const data = await service('room');
    owner = data.owner;
    if (host) {
      rules = {
        host: me,
        track: 'jackpot',
        laps: 2,
        ai: false,
        combat: false,
        version: 1,
        phase: 'open',
      };
      await update();
    }
    pilot = { ship: shipId(), ready: host ? 1 : 0 };
    await publish();
    watch();
    await refresh();
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (error) {
      await leave(error.message);
    } finally {
      busy = false;
    }
  }
  async function click(key) {
    notice = '';
    if (key === 'close') return dialog.close();
    if (key === 'back') return home();
    if (key === 'host')
      return draw(
        'Host race',
        select(
          'access',
          'Visibility',
          [
            ['public', 'Public'],
            ['friends', 'Friends only'],
            ['private', 'Invite only'],
          ],
          access,
        ) +
          button('create', 'Create lobby') +
          button('back', '← Back'),
      );
    if (key === 'create') return enter(true);
    if (key === 'leave') return leave();
    if (key === 'accept' || key.startsWith('join-'))
      return enter(false, key === 'accept' ? joining : key.slice(5));
    if (['quick', 'list', 'friends'].includes(key)) {
      const data = await service(key === 'friends' ? 'friends' : 'list');
      if (!data) throw Error('Could not reach matchmaking.');
      const rows = data.filter(
        (r) =>
          track(parse(r.rules).track) &&
          parse(r.rules).phase === 'open' &&
          r.count < 4,
      );
      if (key === 'quick' && rows.length) return enter(false, rows[0].id);
      if (!rows.length) notice = 'No open races. Host a race or refresh.';
      return draw(
        key === 'friends' ? 'Friends' : 'Open races',
        `<div class="room-actions">${rows.map((r) => button('join-' + r.id, track(parse(r.rules).track).name + ' · ' + r.count + '/4')).join('')}</div>` +
          button(key, 'Refresh') +
          button('host', 'Host race') +
          button('back', '← Back'),
      );
    }
    if (key === 'invite' && !(await service('invite')))
      notice = 'Steam overlay unavailable.';
    if (key === 'ready') {
      pilot.ready = pilot.ready === rules.version ? 0 : rules.version;
      await publish();
    }
    if (key === 'start' && current() && ready() && onRace) {
      rules.phase = 'race';
      await update();
    }
    await refresh();
  }
  dialog.addEventListener('click', (e) => {
    const key = e.target.closest('button')?.dataset.room;
    if (key) void run(() => click(key));
  });
  dialog.addEventListener(
    'change',
    (e) =>
      void run(async () => {
        const {
          value,
          dataset: { pick },
        } = e.target;
        if (pick === 'access') {
          access = value;
          return;
        }
        if (pick === 'ship') {
          pilot.ship = value;
          pilot.ready = current() ? rules.version : 0;
        } else if (current()) {
          rules[pick] = pick === 'track' ? value : JSON.parse(value);
          rules.version++;
          pilot.ready = rules.version;
          await update();
        }
        await publish();
        await refresh();
      }),
  );
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (busy) return;
    if (room) void run(() => leave());
    else dialog.close();
  });
  const off = platform.subscribe((e) => {
    if (e.type === 'invite') open(e.id);
  });
  return {
    open,
    dispose() {
      off();
      clearInterval(timer);
      if (room) void service('leave');
      active = false;
      dialog.remove();
    },
  };
}
