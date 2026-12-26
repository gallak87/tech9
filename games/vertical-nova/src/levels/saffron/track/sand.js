// +X is the pilot's left. The low tip of each crescent sweeps across the
// inside line. Drivers in clear air can clip the tip or stay on long glass.
const DRIFTS = [
  ['rib-drift', 700, 172, 9, 10.5, 0.48, 0],
  ['scarp', 1460, 144, -8, 12, 0.42, 1.7],
  ['sandfall', 9270, 178, -9, 11.5, 0.54, 2.3],
  ['amber-drift', 9830, 170, 8, 12, 0.48, 3.1],
  ['last-rib', 10800, 226, 7, 15, 0.62, null],
].map(([id, center, length, lateral, halfWidth, depth, phase]) =>
  Object.freeze({ id, center, length, lateral, halfWidth, depth, phase }),
);
export const SAND_RULES = Object.freeze({
  version: 2,
  drifts: Object.freeze(DRIFTS),
  width: 8,
  refill: 3,
  leeLines: 2,
});
const wrap = (track, s) => ((s % track.length) + track.length) % track.length;

// A hull over the drift in midair neither throws grains nor opens a lane.
export function sandContact(motion) {
  return (motion?.motion ?? motion)?.saffron?.sandExposure ?? 0;
}

function driftAt(drift, time) {
  const sheltered = drift.phase === null;
  const phase = time / 32 + drift.phase;
  const start =
    drift.center - drift.length / 2 + (sheltered ? 0 : Math.sin(phase) * 8);
  return {
    ...drift,
    start,
    end: start + drift.length,
    lateral: drift.lateral + (sheltered ? 0 : Math.sin(phase * 0.73) * 1.5),
    sheltered,
  };
}

export function sampleSaffronDeposits(track, time = 0) {
  return DRIFTS.map((d) => driftAt(d, time));
}

export function saffronSandSection(zone, fraction) {
  const u = Math.max(0, Math.min(1, fraction));
  const profile = Math.sin(Math.PI * u);
  return {
    distance: zone.start + zone.length * u,
    lateral:
      zone.lateral +
      Math.sign(zone.lateral) *
        (5 * (1 - 2 * u) + Math.sin(u * Math.PI * 2) * 1.6),
    halfWidth: zone.halfWidth * profile ** 0.55,
    depth: zone.depth * profile ** 1.4,
  };
}

// Each simulation world shares the *view* of the field, never mutable
// checkpoints. Each pilot owns, restores and releases just its own rows.
// Coordinate-only races (no native world) supply a fresh track per session.
const fields = new WeakMap();
const liveViews = new WeakMap();
const visibleField = (track) =>
  liveViews.get(track)?.field ?? fields.get(track);

// Keep the audio emitter positions on the same contacts as the pressure
// wakes. Callers only ask for them on audio frames, never per physics step.
export function getSandContacts(track) {
  const contacts = [];
  for (const contact of visibleField(track)?.rivals ?? [])
    if (contact.sandExposure > 0) contacts.push({ ...contact });
  return contacts;
}

function radiusAt(cut, time) {
  if (time < cut.time) return 0;
  if (cut.sheltered) return SAND_RULES.width / 2;
  const age = (time - cut.time) / SAND_RULES.refill;
  // A light wind nibbles at the edges, then the lee face slumps inward.
  // Leave the last quarter-metre visible in the mask until the same
  // simulation instant that the seam fills in under the hull.
  return age >= 1
    ? 0
    : Math.max(0.125, (SAND_RULES.width / 2) * (1 - age ** 4));
}

export function visitSaffronCuts(track, time, visit) {
  const field = visibleField(track);
  if (!field) return;
  for (const rows of field.rows)
    for (const [row, cut] of rows) {
      const radius = radiusAt(cut, time);
      if (radius > 0) visit(row, cut.lateral, radius);
    }
}

function coverage(zone, s, lateral, time, field) {
  if (s <= zone.start || s >= zone.end) return 0;
  const slice = saffronSandSection(zone, (s - zone.start) / zone.length);
  let thickness = slice.halfWidth - Math.abs(lateral - slice.lateral);
  if (thickness <= 0) return 0;
  if (field) {
    for (const rows of field.rows) {
      const cut = rows.get(Math.floor(s));
      if (!cut) continue;
      const radius = radiusAt(cut, time);
      if (radius > 0)
        thickness = Math.min(
          thickness,
          Math.abs(lateral - cut.lateral) - radius,
        );
    }
  }
  return Math.max(0, Math.min(1, thickness / 0.7));
}

function driftNear(s) {
  return DRIFTS.find((d) => Math.abs(s - d.center) <= d.length / 2 + 8);
}

export function saffronSandExposure(track, distance, lateral, time = 0) {
  const s = wrap(track, distance);
  const drift = driftNear(s);
  return drift
    ? coverage(driftAt(drift, time), s, lateral, time, visibleField(track))
    : 0;
}

// Only deep furrows in the sheltered bed survive the wind. Repeated brushing
// along the edge of an existing furrow cannot widen it indefinitely.
function holdsOver(field, row, lateral, zone) {
  if (!zone.sheltered) return false;
  const slice = saffronSandSection(
    zone,
    (row + 0.5 - zone.start) / zone.length,
  );
  if (slice.halfWidth - Math.abs(lateral - slice.lateral) < 2) return false;
  let count = 0;
  for (const rows of field.rows) {
    const cut = rows.get(row);
    if (!cut?.sheltered) continue;
    if (
      ++count >= SAND_RULES.leeLines ||
      Math.abs(cut.lateral - lateral) < SAND_RULES.width + 1
    )
      return false;
  }
  return true;
}

export function createSandTrail({ track, dynamics, presentation }) {
  const session = dynamics ?? track;
  let field = fields.get(session);
  if (!field) {
    field = { rows: new Set(), rivals: new Set() };
    fields.set(session, field);
  }
  const wind = new Map();
  const lee = new Map();
  field.rows.add(wind);
  field.rows.add(lee);
  const view = { field };
  const emitter = { distance: 0, lateral: 0, speed: 0, sandExposure: 0 };
  if (presentation !== false) liveViews.set(track, view);
  else field.rivals.add(emitter);

  function publish({ distance, lateral, speed }, sandExposure) {
    emitter.distance = distance;
    emitter.lateral = lateral;
    emitter.speed = speed;
    emitter.sandExposure = sandExposure;
  }

  function contact(state) {
    const s = wrap(track, state.distance);
    const drift = driftNear(s);
    if (!drift) return 0;
    return coverage(
      driftAt(drift, state.time),
      s,
      state.lateral,
      state.time,
      field,
    );
  }

  // Sweep the solved path. Commit a one-metre strip only as the craft leaves
  // that strip. A pilot can never clear the sand beneath its own leading edge.
  function advance(before, state, grounded) {
    const time = state.time;
    for (const [row, cut] of wind) {
      if (time - cut.time < SAND_RULES.refill) break;
      wind.delete(row);
    }
    const delta = state.distance - before.distance;
    if (
      !grounded ||
      !before.grounded ||
      !(time > before.time) ||
      !delta ||
      Math.abs(delta) > 50
    )
      return;
    const from = wrap(track, before.distance);
    const to = from + delta;
    const drift =
      driftNear((from + to) / 2) ?? driftNear(from) ?? driftNear(to);
    if (!drift) return;
    const direction = Math.sign(delta);
    const end = Math.floor(to);
    for (let row = Math.floor(from); row !== end; row += direction) {
      const u = Math.max(0, (row + 0.5 - from) / delta);
      const lateral = before.lateral + (state.lateral - before.lateral) * u;
      const zone = driftAt(drift, time);
      if (!coverage(zone, row + 0.5, lateral, time, field)) continue;
      const sheltered = !lee.has(row) && holdsOver(field, row, lateral, zone);
      const rows = sheltered ? lee : wind;
      rows.delete(row);
      rows.set(row, { lateral, time, sheltered });
    }
  }

  // Look at the sand that will remain on arrival, including the actual widths
  // of recent cuts. A short line is worth taking through a thin tip. A driver
  // already on the wide glass has no reason to dive across the whole pack.
  function aiHazardPlan(state, { hazardLead = 0, laneSpeedLimit = 9 } = {}) {
    const s = wrap(track, state.distance);
    const speed = Math.max(70, state.speed);
    const look = speed * (1.05 + hazardLead);
    const drift = DRIFTS.find(
      (d) =>
        s < d.center + d.length / 2 + 8 &&
        s + (d.phase === null ? Math.max(265, look) : look) >=
          d.center - d.length / 2,
    );
    if (!drift) return null;
    const arrival = state.time + Math.max(0, drift.center - s) / speed;
    const zone = driftAt(drift, arrival);
    if (s >= zone.end) return null;
    const side = Math.sign(zone.lateral);
    const wide = zone.lateral - side * (zone.halfWidth + 4);
    const inside = side * 21;
    const lanes = [wide, inside];
    const check = Math.floor(Math.max(s, zone.center));
    for (const rows of field.rows) {
      const cut = rows.get(check);
      if (!cut || radiusAt(cut, arrival) <= 2) continue;
      // Hold a usable groove once inside it. A long turn toward an
      // apparently cheaper tip would cross the remaining sand first.
      if (s >= zone.start && Math.abs(state.lateral - cut.lateral) < 2)
        return { lane: cut.lateral };
      lanes.push(cut.lateral);
    }
    // A pilot already on the short side can skim the windward tip.
    // Under the last rib that same line pays off over the pair of laps.
    const committed = side * state.lateral;
    const bite = committed >= 3.5 ? (zone.sheltered ? 0.7 : 1.4) : 4;
    let lane = wide;
    let best = Infinity;
    for (const x of lanes) {
      const change = Math.abs(state.lateral - x);
      const reach = laneSpeedLimit * Math.max(0, arrival - state.time);
      let score = change * 0.55 + Math.max(0, change - reach) - side * x * 0.18;
      // Staying on the inside avoids a blind crossover when the ship has
      // already turned in. A fresh, full-width drift can still outweigh it.
      if (x === wide && !zone.sheltered && committed >= 3.5) score += 10;
      for (let d = Math.max(zone.start + 12, s); d < zone.end; d += 20) {
        const at = state.time + (d - s) / speed;
        score += coverage(zone, d, x, at, field) * (x === inside ? bite : 4);
      }
      if (score < best) {
        best = score;
        lane = x;
      }
    }
    return { lane };
  }

  function reset() {
    wind.clear();
    lee.clear();
    emitter.distance =
      emitter.lateral =
      emitter.speed =
      emitter.sandExposure =
        0;
  }
  return {
    contact,
    publish,
    advance,
    aiHazardPlan,
    reset,
    emitter: () => ({ ...emitter }),
    snapshot: () =>
      [wind, lee].flatMap((rows) =>
        Array.from(rows, ([row, c]) => [row, c.lateral, c.time, c.sheltered]),
      ),
    restore(cuts = [], savedEmitter) {
      reset();
      if (savedEmitter) publish(savedEmitter, savedEmitter.sandExposure);
      for (const [row, lateral, time, sheltered] of cuts) {
        if (
          !Number.isInteger(row) ||
          !driftNear(row + 0.5) ||
          !Number.isFinite(lateral) ||
          Math.abs(lateral) > track.width / 2 ||
          !Number.isFinite(time) ||
          typeof sheltered !== 'boolean'
        )
          throw new Error('Invalid Saffron trail');
        (sheltered ? lee : wind).set(row, { lateral, time, sheltered });
      }
    },
    dispose() {
      reset();
      field.rows.delete(wind);
      field.rows.delete(lee);
      field.rivals.delete(emitter);
      if (!field.rows.size && fields.get(session) === field)
        fields.delete(session);
      if (liveViews.get(track) === view) liveViews.delete(track);
    },
  };
}
