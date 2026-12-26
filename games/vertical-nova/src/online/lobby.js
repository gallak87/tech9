import { SHIPS } from '../ships/catalog.js';
import { GRID_SIZE } from './grid.js';
import { lobbyView, raceRow } from './lobby-view.js';

const searchMs = 15000;
const startMs = 10000;
const parse = (text) => {
  try {
    return JSON.parse(text) || {};
  } catch {
    return {};
  }
};
const knownShip = (id) => SHIPS.some((s) => s.id === id);
export function createLobby({
  platform,
  tracks: getTracks,
  sprint,
  preview,
  updatePicker,
  shipId,
  selected,
  onRace,
  show,
  close,
  focus,
}) {
  const api = platform.bridge,
    me = platform.status.id;
  const service = (...args) => api.lobby(...args);
  let tracks = getTracks();
  const find = (id) => tracks.find((t) => t.id === id);
  const fallback = () => find(selected()) || find('jackpot') || tracks[0];
  let panel = null,
    controls = null,
    timer,
    epoch = 0,
    scanning = false,
    nextScan = 0,
    nextRead = 0;
  let tab = 'maps',
    map = fallback(),
    ship = shipId(),
    mode = 'combat',
    random = false;
  let room = null,
    owner = null,
    rules,
    pilot,
    working = '',
    invite = null,
    results = null,
    playing = false;
  let hostAt = 0,
    launchAt = 0,
    notice = '',
    rows = null,
    reading = false,
    pendingAction = null,
    previous = '',
    listing = 0;
  const host = () => room?.owner === me;
  const live = () => panel?.isConnected && !playing;
  const inFeed = () => !room && (tab === 'races' || tab === 'friends');
  const key = (k) =>
    panel?.querySelector('[data-room="' + CSS.escape(k) + '"]') ??
    controls?.querySelector('[data-room="' + CSS.escape(k) + '"]');
  const go = (k) =>
    focus(
      k === 'ships'
        ? controls.querySelector('[data-action="ship-step"]')
        : key(k),
    );
  function roster() {
    return room.members
      .map((m) => {
        const data = m.id === me ? pilot : parse(m.pilot);
        return {
          id: m.id,
          name: String(m.name).slice(0, 32),
          ship: data.ship,
          ready: knownShip(data.ship) && data.ready === rules.version,
        };
      })
      .sort((a, b) =>
        a.id === owner ? -1 : b.id === owner ? 1 : a.id.localeCompare(b.id),
      );
  }
  const ready = () =>
    room &&
    room.members.length >= 2 &&
    room.members.length <= GRID_SIZE &&
    roster().every((p) => p.ready);
  function valid(r) {
    return !!(
      find(r.track) &&
      [1, 2, 3].includes(r.laps) &&
      typeof r.combat === 'boolean' &&
      typeof r.ai === 'boolean' &&
      Number.isSafeInteger(r.version) &&
      ['open', 'race'].includes(r.phase) &&
      typeof r.host === 'string'
    );
  }
  let lastFeed, lastRows;
  function paintFeed() {
    const feed = panel?.querySelector('.online-feed');
    if (!feed) return;
    const html = !rows
      ? '<p>Looking for races…</p>'
      : rows.length
        ? rows.map((r) => raceRow(r, preview)).join('')
        : `<p>${tab === 'friends' ? 'No friends racing right now.' : 'No open races yet.'}</p>`;
    if (feed === lastFeed && html === lastRows) return;
    const focused = feed.contains(document.activeElement)
      ? document.activeElement.dataset.room
      : null;
    feed.innerHTML = html;
    lastFeed = feed;
    lastRows = html;
    if (focused)
      go(key(focused) && !key(focused).disabled ? focused : 'refresh');
  }
  const compatible = (info) =>
    info.phase === 'open' &&
    info.private === false &&
    info.combat === (mode === 'combat') &&
    (random || info.track === map.id);
  const match = () =>
    rows?.find((row) => row.count < GRID_SIZE && compatible(row.rules));
  function paintClock() {
    const clock = panel?.querySelector('[data-clock]');
    if (clock) {
      const remaining = Math.max(0, hostAt - performance.now());
      panel.querySelector('[data-decision]').textContent = match()
        ? 'Joining in'
        : 'Hosting in';
      clock.textContent = Math.ceil(remaining / 1000) + 's';
      panel.querySelector('.online-search progress').value = remaining / 1000;
    }
    const text = panel?.querySelector('[data-launch]');
    if (text && !results)
      text.textContent = launchAt
        ? 'Starting in ' +
          Math.max(0, Math.ceil((launchAt - Date.now()) / 1000)) +
          's'
        : ready()
          ? 'Waiting for host'
          : 'Waiting for pilots';
  }
  function draw(target) {
    if (!live()) return;
    const before = panel.ownerDocument.activeElement?.dataset.room;
    const view = lobbyView({
      me,
      tab,
      ship,
      mode,
      random,
      searching: !!hostAt,
      room,
      rules,
      players: room ? roster() : [],
      results,
      name: platform.status.name,
      sample: platform.status.sample,
      notice,
      invite,
      ready: ready(),
      working,
    });
    updatePicker({
      track: room ? find(rules.track) : map,
      craft: SHIPS.find((s) => s.id === ship),
      random: random && !room,
      locked: !!room || !!working,
      showMaps: !room && tab === 'maps',
      view,
    });
    paintFeed();
    paintClock();
    if (target) go(target);
    else if (before) key(before)?.focus({ preventScroll: true });
  }
  function stop() {
    hostAt = 0;
    listing++;
    nextScan = 0;
    rows = null;
  }
  function switchTab(next) {
    stop();
    tab = next;
    draw(tab === 'ships' ? 'ship-' + ship : tab);
    if (inFeed()) void scan();
  }
  async function scan() {
    if (scanning || !live() || working || !inFeed()) return;
    const revision = listing;
    scanning = true;
    nextScan = performance.now() + 3000;
    try {
      const data = await service(tab === 'friends' ? 'friends' : 'feed');
      if (revision !== listing || !live()) return;
      if (!Array.isArray(data)) throw Error();
      rows = data
        .flatMap((r) => {
          const info = parse(r.rules);
          if (
            !valid(info) ||
            typeof r.id !== 'string' ||
            !Number.isInteger(r.count) ||
            r.count < 1 ||
            r.count > GRID_SIZE ||
            info.host === me
          )
            return [];
          return [
            { id: r.id, count: r.count, track: find(info.track), rules: info },
          ];
        })
        .sort(
          (a, b) =>
            Number(a.rules.phase === 'race' || a.count === GRID_SIZE) -
              Number(b.rules.phase === 'race' || b.count === GRID_SIZE) ||
            Number(compatible(b.rules)) - Number(compatible(a.rules)) ||
            Number(b.rules.combat === (mode === 'combat')) -
              Number(a.rules.combat === (mode === 'combat')) ||
            b.count - a.count,
        );
      paintFeed();
    } catch {
      if (revision === listing && live()) {
        const feed = panel.querySelector('.online-feed');
        lastFeed = null;
        if (feed) feed.textContent = 'Could not load races. Retrying…';
      }
    } finally {
      scanning = false;
    }
  }
  async function publish() {
    if (
      !(await service('rules', JSON.stringify(rules), rules.phase === 'open'))
    )
      throw Error('Could not update race.');
  }
  async function publishPilot() {
    pilot = { ship, ready: rules.version };
    if (!(await service('pilot', JSON.stringify(pilot))))
      throw Error('Could not join the grid.');
  }
  function leave(message = '') {
    ++epoch;
    stop();
    if (room || working) void service('leave');
    room = results = pilot = null;
    working = previous = '';
    pendingAction = null;
    launchAt = 0;
    tab = 'maps';
    notice = message;
    draw(mode === 'private' ? 'create' : 'find');
  }
  async function enter(joinId, automatic = false) {
    if (working || room || !live()) return;
    stop();
    const id = ++epoch;
    working = joinId ? 'Joining…' : 'Creating…';
    draw();
    try {
      const joined = await service(
        joinId ? 'join' : 'create',
        joinId ?? (mode === 'private' ? 'private' : 'public'),
      );
      if (id !== epoch) {
        if (joined) await service('leave');
        return;
      }
      if (!joined) throw Error('Race unavailable. Please try again.');
      const data = await service('room');
      if (id !== epoch) return;
      owner = data.owner;
      rules = joinId
        ? parse(data.rules)
        : {
            host: me,
            name: platform.status.name.slice(0, 32),
            track: map.id,
            laps: sprint(map.id) ? 1 : 2,
            sprint: sprint(map.id),
            private: mode === 'private',
            combat: mode !== 'pure',
            ai: true,
            version: 1,
            phase: 'open',
          };
      if (
        !valid(rules) ||
        rules.host !== owner ||
        rules.phase !== 'open' ||
        data.members.length > GRID_SIZE ||
        (automatic && !compatible(rules))
      )
        throw Error('That race has already started or uses a different build.');
      if (!joinId) await publish();
      if (id !== epoch) return;
      await publishPilot();
      if (id !== epoch) return;
      working = '';
      notice = '';
      invite = null;
      room = data;
      draw('leave');
    } catch (error) {
      if (id !== epoch) return;
      leave(error.message);
      // The selected room may have filled or locked since the last feed poll.
      if (automatic) await enter();
    }
  }
  async function refresh(action) {
    if (!room || !live() || results) return;
    if (reading) {
      if (action) pendingAction = action;
      return;
    }
    reading = true;
    const id = epoch;
    nextRead = performance.now() + 350;
    try {
      const data = await service('room');
      if (id !== epoch) return;
      if (
        !data ||
        data.owner !== owner ||
        !data.members.some((m) => m.id === me)
      )
        return leave('The host closed the lobby.');
      const next = parse(data.rules);
      if (!valid(next) || next.host !== owner)
        return leave('This race uses a different build.');
      if (
        next.version < rules.version ||
        (!pilot.ready && next.version === rules.version)
      )
        return;
      rules = next;
      room = data;
      if (pilot.ready !== rules.version) await publishPilot();
      if (id !== epoch) return;
      if (host() && rules.phase === 'open') {
        if (action === 'ai') {
          rules.ai = !rules.ai;
          await publish();
          previous = '';
        } else if (
          ready() &&
          (action === 'start' || (launchAt && Date.now() >= launchAt))
        ) {
          rules.pilots = roster().map((p) => p.id);
          rules.phase = 'race';
          await publish();
        } else if (!rules.private && Boolean(rules.startAt) !== !!ready()) {
          rules.startAt = ready() ? Date.now() + startMs : 0;
          await publish();
        }
      }
      if (id !== epoch) return;
      launchAt = Number.isFinite(rules.startAt) ? rules.startAt : 0;
      if (rules.phase === 'race') {
        const players = roster();
        if (
          !Array.isArray(rules.pilots) ||
          rules.pilots.length !== players.length ||
          players.some((p, i) => rules.pilots[i] !== p.id)
        )
          return leave('The starting grid changed. Please find another race.');
        if (!ready()) return;
        playing = true;
        const result = await onRace({
          rules: { ...rules },
          players,
          room: room.id,
        });
        playing = false;
        if (id !== epoch) return;
        if (!result?.rows) return leave(result?.message || 'Race ended.');
        results = result.rows;
        launchAt = 0;
        draw('again');
        return;
      }
      const signature = JSON.stringify([data, notice, pilot]);
      if (previous !== signature) {
        previous = signature;
        draw();
      }
    } catch (error) {
      playing = false;
      if (id === epoch) leave(error.message);
    } finally {
      reading = false;
      if (pendingAction) {
        const next = pendingAction;
        pendingAction = null;
        if (id === epoch) void refresh(next);
      }
    }
  }
  function update() {
    if (!live() || working || results) return;
    const now = performance.now();
    if (room && now >= nextRead) void refresh();
    if (inFeed() && now >= nextScan) void scan();
    if (hostAt && now >= hostAt) {
      const target = match();
      void enter(target?.id, !!target);
      return;
    }
    paintClock();
  }
  async function click(k) {
    if (!live() || working) return;
    notice = '';
    if (k === 'leave') return leave();
    if (room) {
      if (k === 'again' && results) {
        if (host()) {
          rules = {
            ...rules,
            version: rules.version + 1,
            startAt: 0,
            pilots: undefined,
            phase: 'open',
          };
          await publish();
          await publishPilot();
        } else {
          // Stay out of the finished heat until the host reopens the room.
          pilot.ready = 0;
          await service('pilot', JSON.stringify(pilot));
        }
        results = null;
        previous = '';
        draw('leave');
      }
      if (k === 'invite' && !(await service('invite'))) {
        notice = 'Steam overlay unavailable.';
        draw();
      }
      if (host() && (k === 'ai' || (k === 'start' && ready())))
        await refresh(k);
      return;
    }
    if (k === 'accept' && invite) return enter(invite);
    if (k === 'decline') {
      invite = null;
      return draw(mode === 'private' ? 'create' : 'find');
    }
    if (k === 'refresh') {
      nextScan = 0;
      return scan();
    }
    if (k.startsWith('join-')) return enter(k.slice(5));
    if (k === 'create') return enter();
    if (k === 'find') {
      if (tab !== 'races') stop();
      tab = 'races';
      hostAt = performance.now() + searchMs;
      draw('stop');
      void scan();
      return;
    }
    if (k === 'stop') {
      hostAt = 0;
      draw('find');
      return;
    }
    if (['maps', 'races', 'friends', 'ships'].includes(k)) {
      if (k === tab) return;
      return switchTab(k);
    }
    if (k.startsWith('ship-') && knownShip(k.slice(5))) {
      ship = k.slice(5);
      tab = 'maps';
      return draw('ships');
    }
    if (k === 'select') return selectTrack(map.id);
    stop();
    if (['combat', 'pure', 'private'].includes(k)) {
      mode = k;
      tab = 'maps';
      return draw(k);
    }
    if (k === 'random') {
      const others = tracks.filter((t) => t !== map);
      map = others[Math.floor(Math.random() * others.length)] || map;
      random = true;
    }
    draw(k);
  }
  function selectTrack(id) {
    const track = find(id);
    if (!track || room || working || !live()) return;
    stop();
    map = track;
    tab = 'maps';
    random = false;
    notice = '';
    draw();
    focus(panel.querySelector('[data-level="' + CSS.escape(map.id) + '"]'));
  }
  function back() {
    if (room || working) return leave();
    if (hostAt) return void click('stop');
    if (tab !== 'maps') return switchTab('maps');
    close();
  }
  const off = platform.subscribe((e) => {
    if (e.type !== 'invite' || playing || room) return;
    stop();
    invite = e.id;
    if (live()) draw('accept');
    else show();
  });
  return {
    get track() {
      return room ? rules.track : map.id;
    },
    selectTrack,
    click: (k) => click(k).catch((err) => leave(err.message)),
    back,
    mount(left, right) {
      controls = left;
      panel = right;
      tracks = getTracks();
      if (!timer) {
        map = fallback();
        ship = shipId();
        random = false;
        timer = setInterval(update, 150);
      }
      draw();
    },
    hide() {
      if (playing) return;
      clearInterval(timer);
      timer = null;
      controls = panel = lastFeed = null;
      leave();
    },
    dispose() {
      off();
      clearInterval(timer);
      controls = panel = null;
      leave();
    },
  };
}
