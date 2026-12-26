import { CUPS } from '../race/cup.js';
import { SAGA } from './saga.js';

// Standard courses have a comparable lap or sprint time. Specials instead
// keep their own discipline-specific scores in Campaign.
const timedTracks = new Set([
  ...CUPS.flatMap((cup) => cup.tracks),
  ...SAGA.map((event) => event.track).filter(Boolean),
]);

function emptyStats() {
  return {
    entries: 0,
    wins: 0,
    podiums: 0,
    distanceM: 0,
    airtimeS: 0,
    peakKmh: 0,
    bests: {},
  };
}

export const shipStats = (profile, id) =>
  profile.shipStats?.[id] ?? emptyStats();

const fieldCount = Object.keys(emptyStats()).length;
export function validShipStats(stats, delta = false) {
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return false;
  const { entries, wins, podiums, distanceM, airtimeS, peakKmh, bests } = stats;
  return (
    Object.keys(stats).length === fieldCount &&
    [entries, wins, podiums].every(Number.isSafeInteger) &&
    // A finish after pause may have already persisted this attempt's entry.
    (delta ? [0, 1].includes(entries) && podiums <= 1 : entries >= podiums) &&
    podiums >= wins &&
    wins >= 0 &&
    [distanceM, airtimeS, peakKmh].every(
      (n) => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER,
    ) &&
    !!bests &&
    typeof bests === 'object' &&
    !Array.isArray(bests) &&
    Object.entries(bests).every(
      ([id, seconds]) =>
        timedTracks.has(id) &&
        Number.isFinite(seconds) &&
        seconds > 0 &&
        seconds <= Number.MAX_SAFE_INTEGER / 1000,
    )
  );
}

export function addShipStats(previous, delta) {
  const bests = { ...previous.bests };
  for (const [id, seconds] of Object.entries(delta.bests))
    bests[id] = Math.min(bests[id] ?? Infinity, seconds);
  return {
    entries: previous.entries + delta.entries,
    wins: previous.wins + delta.wins,
    podiums: previous.podiums + delta.podiums,
    distanceM: previous.distanceM + delta.distanceM,
    airtimeS: previous.airtimeS + delta.airtimeS,
    peakKmh: Math.max(previous.peakKmh, delta.peakKmh),
    bests,
  };
}

// One owner per attempt, independent of the reward ledger and trial ghosts.
// Only live physics ticks accrue travel. Integrating speed avoids counting
// checkpoint teleports, authored transfers and recovery warps as distance.
export function createShipRun({ shipId, trackId, ranked }, record) {
  const timed = timedTracks.has(trackId);
  let delta = null;
  let started = false;
  let finished = false;
  let best = Infinity;
  function flush() {
    if (!delta) return;
    const batch = delta;
    delta = null;
    if (
      batch.entries ||
      batch.distanceM ||
      batch.airtimeS ||
      batch.podiums ||
      Object.hasOwn(batch.bests, trackId)
    )
      record({ shipId, delta: batch });
  }
  return {
    sample(speed, pose, lapBest, dt) {
      if (finished) return;
      delta ??= emptyStats();
      if (!started) {
        started = true;
        if (ranked) delta.entries++;
      }
      if (!pose?.recovering && Number.isFinite(speed)) {
        delta.distanceM += Math.abs(speed) * dt;
        delta.peakKmh = Math.max(delta.peakKmh, Math.round(speed * 3.6));
        if (pose?.grounded === false) delta.airtimeS += dt;
      }
      // race.best includes only laps that passed timing and route validation.
      if (timed && lapBest > 0 && lapBest < best) {
        best = lapBest;
        delta.bests[trackId] = best;
        // Continuous solo sessions may never reach a results screen. Ranked
        // races can batch their best with the finish or next pause instead.
        if (!ranked) flush();
      }
    },
    flush,
    finish(result) {
      if (!started || finished) return;
      finished = true;
      if (ranked && result.playerValid) {
        const player = result.standings.find((row) => row.id === 'player');
        if (
          player?.finished &&
          player.valid &&
          [1, 2, 3].includes(player.position)
        ) {
          delta ??= emptyStats();
          delta.podiums++;
          if (player.position === 1) delta.wins++;
        }
      }
      flush();
    },
  };
}
