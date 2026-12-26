import { GRID_SIZE, raceGrid } from './grid.js';
import { RACE_OPPONENTS } from '../race/roster.js';

const idle = { throttle: 0, brake: 0, steer: 0, boost: false, airbrake: false };
const brake = { ...idle, brake: 1 };
const bounded = (n, max) => Number.isFinite(n) && Math.abs(n) <= max;
const round = (x) => Math.round(x * 1000) / 1000;
function encode(c) {
  return [
    round(c.throttle),
    round(c.brake),
    round(c.steer),
    +!!c.boost,
    +!!c.airbrake,
  ];
}
export function decode(a) {
  if (
    !Array.isArray(a) ||
    a.length !== 5 ||
    !a.every((x) => bounded(x, 1)) ||
    a[0] < 0 ||
    a[1] < 0
  )
    return null;
  return {
    throttle: a[0],
    brake: a[1],
    steer: a[2],
    boost: !!a[3],
    airbrake: !!a[4],
  };
}
// Slots are stable across clients. The game renders its own slot as 'player'.
export function raceField(players, local, rules, control) {
  const opponents = [],
    grid = {};
  for (let i = 0; i < players.length; i++) {
    const peer = players[i],
      spec = RACE_OPPONENTS[(i || local) - 1];
    const id = i === local ? 'player' : spec.id;
    grid[id] = { distance: -12 * Math.floor(i / 2), lateral: i % 2 ? 4 : -4 };
    if (i !== local)
      opponents.push({
        ...spec,
        slot: i,
        name: peer.name,
        shipId: peer.ship,
        chassisId: peer.ship,
        pace: peer.bot ? spec.pace : 1,
      });
  }
  return { id: 'online', laps: rules.laps, opponents, grid, control };
}
export function createRaceLink({
  players: pilots,
  rules,
  room,
  platform,
  now = () => performance.now(),
  onEnd,
}) {
  const players = raceGrid(pilots, rules.ai);
  const me = pilots.findIndex((p) => p.id === platform.status.id),
    host = me === 0;
  if (
    me < 0 ||
    pilots.length < 2 ||
    pilots.length > GRID_SIZE ||
    new Set(pilots.map((p) => p.id)).size !== pilots.length ||
    players[0].id !== rules.host
  )
    throw Error('Invalid race roster');
  const roundId = room + '/' + rules.version;
  const signature = JSON.stringify([
    rules.track,
    rules.laps,
    rules.combat,
    rules.ai,
    players.map((p) => [p.id, p.ship]),
  ]);
  const peers = players.map(() => ({
    last: now(),
    loaded: false,
    control: idle,
    seq: 0,
    inputAt: -Infinity,
  }));
  // Never remove or renumber a slot. Its ship, physics and pickups survive
  // the handoff, even in a race that started without spare AI drivers.
  const takeovers = new Set();
  let stopped = false,
    loaded = false,
    green = null,
    offset = 0,
    rtt = Infinity,
    latest = 0,
    correction = null,
    finalTick = Infinity;
  const field = raceField(
    players,
    me,
    rules,
    ({ opponent, defaultControl }) => {
      const slot = opponent.specification.slot;
      const driver = peers[slot];
      if (host && (players[slot].bot || takeovers.has(slot))) {
        driver.control = defaultControl;
        return defaultControl;
      }
      return now() - driver.inputAt > 400 ? brake : driver.control;
    },
  );
  function send(to, kind, payload, reliable = false) {
    platform.bridge.send(
      players[to].id,
      JSON.stringify([roundId, kind, payload]),
      reliable,
    );
  }
  function all(kind, data, reliable) {
    if (!host) return send(0, kind, data, reliable);
    const packet = JSON.stringify([roundId, kind, data]);
    pilots.forEach((p, i) => {
      if (i && !takeovers.has(i)) platform.bridge.send(p.id, packet, reliable);
    });
  }
  function end(result, notify = true) {
    if (stopped) return;
    stopped = true;
    if (notify) all(result.rows ? 'finish' : 'quit', result.rows || null, true);
    onEnd(result);
  }
  function checkRoom(current) {
    if (stopped) return;
    const present = new Set(current?.members?.map((p) => p.id));
    if (
      current?.id !== room ||
      current.owner !== rules.host ||
      !present.has(rules.host) ||
      !present.has(pilots[me].id)
    )
      return end({ message: 'Lost connection to the race.' }, false);
    if (host)
      pilots.forEach((p, i) => {
        if (!present.has(p.id)) takeovers.add(i);
      });
  }
  function receive(event) {
    if (
      stopped ||
      event.type !== 'packet' ||
      typeof event.data !== 'string' ||
      event.data.length > 16384
    )
      return;
    const slot = pilots.findIndex((p) => p.id === event.from);
    if (slot < 0 || slot === me || (!host && slot !== 0) || takeovers.has(slot))
      return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!Array.isArray(msg) || msg[0] !== roundId) return;
    const [, kind, data] = msg,
      peer = peers[slot],
      time = now();
    peer.last = time;
    if (kind === 'quit') {
      if (!host) return end({ message: 'The host ended the race.' }, false);
      takeovers.add(slot);
      return;
    }
    if (host) {
      if (kind === 'ping' && Array.isArray(data) && bounded(data[0], 1e12)) {
        if (data[1] !== signature)
          return end({ message: 'Incompatible race settings.' });
        peer.loaded = data[2] === true;
        send(slot, 'pong', [data[0], time, green]);
      }
      if (
        kind === 'input' &&
        Array.isArray(data) &&
        Number.isSafeInteger(data[0]) &&
        data[0] > peer.seq
      ) {
        const control = decode(data[1]);
        if (!control) return;
        Object.assign(peer, { seq: data[0], control, inputAt: time });
      }
      return;
    }
    if (
      rules.combat &&
      kind === 'combat' &&
      Array.isArray(data) &&
      combatQueue.length < 64
    ) {
      const [seq, source, weapon, target, position, shielded] = data;
      if (
        !Number.isSafeInteger(seq) ||
        seq <= lastEvent ||
        !Number.isInteger(source) ||
        !names[source] ||
        !['arc', 'ion', 'repulsor'].includes(weapon)
      )
        return;
      if (typeof target === 'string' && target.length <= 96) {
        combatQueue.push((c) => c.remoteFire(names[source], weapon, target));
      } else if (
        Number.isInteger(target) &&
        names[target] &&
        target !== source &&
        Array.isArray(position) &&
        position.length === 3 &&
        position.every((v) => bounded(v, 100000)) &&
        typeof shielded === 'boolean'
      ) {
        combatQueue.push((c) =>
          c.remoteHit({
            source: names[source],
            target: names[target],
            kind: weapon,
            position,
            shielded,
          }),
        );
      } else return;
      lastEvent = seq;
    }
    if (
      kind === 'pong' &&
      Array.isArray(data) &&
      bounded(data[0], 1e12) &&
      bounded(data[1], 1e12)
    ) {
      const delay = time - data[0];
      if (delay >= 0 && delay < rtt) {
        rtt = delay;
        offset = data[1] + delay / 2 - time;
      }
      if (green === null && bounded(data[2], 1e12)) green = data[2] - offset;
    }
    if (
      kind === 'start' &&
      green === null &&
      bounded(data, 1e12) &&
      rtt < Infinity
    )
      green = data - offset;
    if (
      kind === 'state' &&
      Array.isArray(data) &&
      Number.isSafeInteger(data[0]) &&
      data[0] > latest
    ) {
      const [tick, entries] = data;
      if (
        !Array.isArray(entries) ||
        entries.length !== players.length ||
        !entries.every(validEntry)
      )
        return;
      latest = tick;
      correction = entries;
      entries.forEach((e, i) => {
        if (e.takeover === true && i > 0 && i < pilots.length && i !== me)
          takeovers.add(i);
        if (i !== me)
          Object.assign(peers[i], { control: decode(e.input), inputAt: time });
      });
    }
    if (
      kind === 'finish' &&
      Array.isArray(data) &&
      data.length === players.length &&
      new Set(data.map((r) => r?.slot)).size === players.length &&
      data.every(
        (r) =>
          r &&
          Number.isInteger(r.slot) &&
          players[r.slot] &&
          (r.time === null || bounded(r.time, 36000)),
      )
    )
      end({ rows: data }, false);
  }
  const off = platform.subscribe(receive);
  const born = now();
  function pulse() {
    if (stopped) return;
    const time = now();
    if (green === null && time - born > 150000)
      return end({ message: 'Timed out waiting for pilots.' });
    if (!host) {
      if (green !== null && time - peers[0].last > 10000)
        return end({ message: 'Lost connection to the race.' });
      return send(0, 'ping', [time, signature, loaded]);
    }
    for (let i = 1; i < pilots.length; i++) {
      if (green !== null && time - peers[i].last > 10000 && !takeovers.has(i)) {
        takeovers.add(i);
        send(i, 'quit', null, true);
      }
    }
    if (
      green === null &&
      loaded &&
      pilots.every((_, i) => !i || takeovers.has(i) || peers[i].loaded)
    ) {
      green = time + 3650;
      all('start', green, true);
    }
  }
  function validEntry(e) {
    return (
      e &&
      decode(e.input) &&
      Array.isArray(e.body) &&
      e.body.length === 13 &&
      e.body.every((v, i) =>
        bounded(v, i < 3 ? 100000 : i < 7 ? 1.01 : 2000),
      ) &&
      Math.abs(Math.hypot(...e.body.slice(3, 7)) - 1) < 0.01 &&
      Array.isArray(e.state) &&
      e.state.length === 5 &&
      e.state.every((v, i) => bounded(v, [200000, 1000, 4, 1000, 100][i]))
    );
  }
  const names = Object.keys(field.grid);
  const slotOf = (id) => names.indexOf(id);
  const fields = ['distance', 'lateral', 'heading', 'speed', 'energy'];
  const combatQueue = [];
  let lastEvent = 0;
  const combat = {
    replica: !host,
    fire(source, kind, deviceId) {
      if (host)
        all('combat', [++lastEvent, slotOf(source), kind, deviceId], true);
    },
    hit({ source, target, kind, position, shielded }) {
      if (host)
        all(
          'combat',
          [
            ++lastEvent,
            slotOf(source),
            kind,
            slotOf(target),
            position,
            shielded,
          ],
          true,
        );
    },
  };
  function beforeTick(system) {
    if (system && combatQueue.length)
      for (const apply of combatQueue.splice(0)) apply(system);
  }
  function step({ state, racers, dynamics, control, tick, race, runtime }) {
    if (stopped) return;
    if (!host && tick % 3 === 0) send(0, 'input', [tick, encode(control)]);
    if (host ? tick % 5 !== 0 : !correction) return;
    const autos = [state, ...racers.opponents.map((p) => p.state)];
    const bodies = dynamics.networkBodies();
    const runtimes = [runtime, ...racers.opponents.map((p) => p.runtime)];
    if (bodies.length !== autos.length)
      return end({ message: 'This track has an unsupported grid.' });
    const slots = [me, ...field.opponents.map((p) => p.slot)];
    if (host) {
      const entries = [];
      autos.forEach((s, i) => {
        const slot = slots[i];
        entries[slot] = {
          ...(takeovers.has(slot) ? { takeover: true } : {}),
          state: fields.map((k) => round(s[k])),
          body: bodies[i].map(round),
          ...(rules.combat ? { pickups: runtimes[i].networkPickups() } : {}),
          input: encode(i === 0 ? control : peers[slot].control),
        };
      });
      all('state', [tick, entries]);
      const standings = racers.snapshot({
        playerState: state,
        playerRace: race,
      }).standings;
      if (
        standings.some(
          (r) =>
            r.finished &&
            slotOf(r.id) < pilots.length &&
            !takeovers.has(slotOf(r.id)),
        )
      )
        finalTick = Math.min(finalTick, tick + 3600);
      if (tick >= finalTick || standings.every((r) => r.finished)) {
        end({
          rows: standings.map((r) => ({
            slot: slotOf(r.id),
            takeover: takeovers.has(slotOf(r.id)),
            time: r.finished ? r.totalTime : null,
            valid: r.valid,
          })),
        });
      }
    } else {
      autos.forEach((s, i) => {
        const e = correction[slots[i]];
        const lead = Math.min(0.12, rtt / 2000);
        const diff = e.state[0] + e.state[3] * lead - s.distance;
        const amount = Math.abs(diff) > 12 ? 1 : i === 0 ? 0.18 : 0.65;
        s.distance += amount * diff;
        s.lateral += (e.state[1] - s.lateral) * amount;
        s.speed += (e.state[3] - s.speed) * amount;
        s.energy = e.state[4];
        if (rules.combat) runtimes[i].syncPickups(e.pickups);
        dynamics.reconcileBody(i, e.body, amount, lead);
      });
      correction = null;
    }
  }
  const timer = setInterval(pulse, 250);
  return {
    field,
    combat,
    beforeTick,
    me,
    host,
    rules,
    step,
    pulse,
    receive,
    checkRoom,
    get humans() {
      return pilots.length - takeovers.size;
    },
    get bots() {
      return players.length - pilots.length + takeovers.size;
    },
    loaded() {
      loaded = true;
      pulse();
    },
    get green() {
      return green;
    },
    get tick() {
      return latest;
    },
    get latency() {
      return rtt;
    },
    countdown() {
      return green === null
        ? null
        : Math.max(0, Math.ceil((green - now()) / 1000));
    },
    leave() {
      end({ message: 'Left the race.' });
    },
    dispose() {
      off();
      clearInterval(timer);
      stopped = true;
    },
  };
}
