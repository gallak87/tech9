import { GRID_SIZE } from './grid.js';

// All development tabs on one origin share discovery, never control authority.
// Clients keep their own state. Only the host can mutate the roster or rules.
export function localRooms(
  id,
  name,
  { channel = 'vn-local-3', lag = 0, loss = 0, jitter = 0 } = {},
) {
  const bus = new BroadcastChannel(channel),
    listeners = new Set(),
    seen = new Map(),
    pulse = new Map();
  let room = null,
    open = true,
    waiting = null;
  const broadcast = (type, data = {}) =>
    bus.postMessage({ type, ...data, from: id });
  const announce = () => {
    if (room?.owner === id) broadcast('state', { room, open });
  };
  function leave() {
    if (room) broadcast('leave', { roomId: room.id });
    room = null;
    pulse.clear();
    waiting?.(false);
  }
  function receive({ data: m }) {
    if (m.type === 'state' && m.room.owner === m.from) {
      seen.set(m.room.id, { ...m, time: Date.now() });
      if (m.room.id === room?.id && m.from === room.owner) {
        if (!m.room.members.some((p) => p.id === id)) return leave();
        room = m.room;
        waiting?.(room.id);
      }
      return;
    }
    if (m.type === 'leave') seen.delete(m.roomId);
    if (m.type === 'discover') return announce();
    if (!room || m.roomId !== room.id) return;
    if (m.type === 'leave' && m.from === room.owner) return leave();
    const member = room.members.find((p) => p.id === m.from);
    if (
      m.type === 'data' &&
      member &&
      m.to === id &&
      (room.owner === id || m.from === room.owner)
    ) {
      for (const fn of listeners)
        fn({ type: 'packet', from: m.from, data: m.data });
      return;
    }
    if (room.owner !== id) return;
    if (
      m.type === 'join' &&
      open &&
      !member &&
      room.members.length < GRID_SIZE
    ) {
      room.members.push({ id: m.from, name: m.name, pilot: '' });
      pulse.set(m.from, Date.now());
      announce();
    }
    if (!member) return;
    pulse.set(m.from, Date.now());
    if (m.type === 'pilot') {
      member.pilot = m.pilot;
      announce();
    }
    if (m.type === 'leave') {
      room.members = room.members.filter((p) => p.id !== m.from);
      announce();
    }
  }
  bus.onmessage = receive;
  const timer = setInterval(() => {
    if (!room) return;
    if (room.owner === id) {
      room.members = room.members.filter(
        (p) => p.id === id || Date.now() - pulse.get(p.id) < 12000,
      );
      announce();
    } else if (Date.now() - (seen.get(room.id)?.time ?? 0) > 12000) leave();
    else broadcast('ping', { roomId: room.id });
  }, 900);
  async function lobby(action, arg, joinable) {
    if (action === 'create') {
      room = {
        id: crypto.randomUUID(),
        owner: id,
        members: [{ id, name, pilot: '' }],
        rules: '',
        access: arg,
      };
      open = true;
      return room.id;
    }
    if (action === 'list' || action === 'friends' || action === 'feed') {
      broadcast('discover');
      await new Promise((resolve) => setTimeout(resolve, 180));
      return [...seen.values()]
        .filter(
          (s) =>
            (s.open || action === 'feed') &&
            Date.now() - s.time < 3000 &&
            (s.room.members.length < GRID_SIZE || action === 'feed') &&
            (action === 'friends' || s.room.access === 'public'),
        )
        .map((s) => ({ ...s.room, count: s.room.members.length }));
    }
    if (action === 'join') {
      const listing = seen.get(arg);
      if (!listing?.open || listing.room.members.length >= GRID_SIZE)
        return false;
      room = listing.room;
      broadcast('join', { roomId: room.id, name });
      return new Promise((resolve) => {
        const timeout = setTimeout(() => leave(), 3000);
        waiting = (result) => {
          clearTimeout(timeout);
          waiting = null;
          resolve(result);
        };
      });
    }
    if (action === 'leave') {
      leave();
      return true;
    }
    if (!room) return false;
    if (action === 'room') return structuredClone(room);
    if (action === 'rules' && room.owner === id) {
      room.rules = arg;
      open = joinable;
      announce();
      return true;
    }
    if (action === 'pilot') {
      if (room.owner === id) {
        room.members[0].pilot = arg;
        announce();
      } else broadcast('pilot', { roomId: room.id, pilot: arg });
      return true;
    }
    return false;
  }
  let reliableAt = 0,
    closed = false;
  function send(to, data, reliable) {
    if (!room || (!reliable && Math.random() * 100 < loss)) return;
    const roomId = room.id;
    const due =
      performance.now() +
      Math.max(0, lag / 2 + (Math.random() * 2 - 1) * jitter);
    if (reliable) reliableAt = Math.max(due, reliableAt);
    setTimeout(
      () => {
        if (!closed && roomId === room?.id)
          broadcast('data', { to, data, roomId });
      },
      (reliable ? reliableAt : due) - performance.now(),
    );
  }
  return {
    lobby,
    send,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose() {
      closed = true;
      clearInterval(timer);
      leave();
      bus.close();
      listeners.clear();
    },
  };
}
