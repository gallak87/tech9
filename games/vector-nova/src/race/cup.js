import {
  IS_DEMO,
  CAREER_SHIPS,
  DEMO_CUP_TRACKS,
} from '../progression/edition.js';
import { RACE_OPPONENTS } from './roster.js';
import { SHIPS } from '../ships/catalog.js';

export const ALL_CUPS = Object.freeze(
  [
    { id: 'demo', name: 'Demo Cup', tracks: DEMO_CUP_TRACKS },
    {
      id: 'founders',
      name: 'Founders Cup',
      tracks: ['orbital', 'nacre'],
    },
    {
      id: 'frontier',
      name: 'Frontier Cup',
      tracks: ['vesper-forest', 'glasswake', 'cindercoil'],
    },
    {
      id: 'horizon',
      name: 'Horizon Cup',
      tracks: ['saffron', 'zephyr', 'shatterline'],
    },
    {
      id: 'high-stakes',
      name: 'High Stakes Cup',
      tracks: ['costa', 'jackpot', 'tornado'],
    },
    {
      id: 'apex',
      name: 'Apex Cup',
      tracks: ['worldspire', 'helion', 'nightweir', 'umbra', 'colossus'],
    },
    {
      id: 'encore',
      name: 'Encore Cup',
      tracks: ['oriel', 'ravel', 'nomad'],
      bonus: true,
    },
  ].map(Object.freeze),
);
export const ALL_CUP_IDS = Object.freeze(ALL_CUPS.map(({ id }) => id));
export const CUPS = Object.freeze(
  ALL_CUPS.filter((cup) => (IS_DEMO ? cup.id === 'demo' : cup.id !== 'demo')),
);
export const availableCups = ({ complete = false, developer = false } = {}) =>
  CUPS.filter((cup) => !cup.bonus || complete || developer);
export const CUP_POINTS = Object.freeze([25, 18, 15, 12, 10, 8, 6, 4, 2, 1]);
export const CUP_FINISH_GRACE = 30;
export const CUP_STORAGE_KEY = 'vector-nova.cup.v1';
// Both schedules dropped their original Halcyon opener in version 2.
// Only the Demo Cup also gained a new finale, Jackpot Boulevard.
const V1_HALCYON_CUP_LENGTHS = new Map([
  ['founders', 3],
  ['demo', 2],
]);
const cupVersion = (id) => (V1_HALCYON_CUP_LENGTHS.has(id) ? 2 : 1);
const field = ['player', ...RACE_OPPONENTS.map(({ id }) => id)];
const names = Object.fromEntries([
  ['player', 'YOU'],
  ...RACE_OPPONENTS.map(({ id, name }) => [id, name]),
]);
const copy = (value) => structuredClone(value);
const validTime = (value) => Number.isSafeInteger(value) && value > 0;
export const cupDefinition = (id) => CUPS.find((cup) => cup.id === id);
export const cupComplete = (state) =>
  !!state && state.results.length === cupDefinition(state.cupId).tracks.length;
export function cupRewardRaceId({ runId, cupId, eventIndex }) {
  // Reserve index 0 for Halcyon so retries keep their original career credit.
  return `${runId}:${eventIndex + Number(V1_HALCYON_CUP_LENGTHS.has(cupId))}`;
}

// Grid promotion is earned across completed events, independently of championship
// points. Later cups advance more slowly and punish poor finishes more strongly.
const GRID_PROGRESSION = Object.freeze({
  demo: { advance: 7, setback: 1 },
  founders: { advance: 7, setback: 1 },
  frontier: { advance: 5, setback: 1.25 },
  horizon: { advance: 3.5, setback: 1.5 },
  'high-stakes': { advance: 3, setback: 1.75 },
  apex: { advance: 2.5, setback: 2 },
  encore: { advance: 2.5, setback: 2 },
});

// A results screen may preview the next grid. Default callers always use only
// earlier races, so retry/reload cannot promote a player using this race's result.
export function cupGridOrder(state, { next = false } = {}) {
  const completed = state
    ? state.results.slice(0, state.eventIndex + Number(next))
    : [];
  const rivals = completed.length
    ? completed
        .at(-1)
        .filter((row) => row.id !== 'player')
        .map((row) => row.id)
    : RACE_OPPONENTS.map(({ id }) => id);
  const rules = GRID_PROGRESSION[state?.cupId] ?? GRID_PROGRESSION.founders;
  let progress = 0;
  for (const rows of completed) {
    const player = scored(rows).find((row) => row.id === 'player');
    const change =
      player.status !== 'finished'
        ? -2 * rules.setback
        : player.points >= CUP_POINTS[4]
          ? (rules.advance * (player.points - CUP_POINTS[4])) /
            (CUP_POINTS[0] - CUP_POINTS[4])
          : (-rules.setback * (CUP_POINTS[4] - player.points)) /
            (CUP_POINTS[4] - CUP_POINTS.at(-1));
    progress = Math.max(0, Math.min(field.length - 1, progress + change));
  }
  const position = field.length - Math.floor(progress + 1e-9);
  rivals.splice(position - 1, 0, 'player');
  return rivals;
}

// Only actual, valid finishes earn points. Missing times sort behind complete
// totals; equal points/wins/time share a rank, with stable IDs for display only.
export function classifyCupRace(results) {
  if (
    !results ||
    results.standings.length !== field.length ||
    new Set(results.standings.map((r) => r.id)).size !== field.length
  )
    throw new Error('Cup results require the complete field');
  const rows = results.standings.map((row) => {
    if (!field.includes(row.id)) throw new Error('Unknown cup racer');
    const status = !row.finished ? 'dnf' : row.valid ? 'finished' : 'invalid';
    const timeMs =
      status === 'finished' ? Math.round(row.totalTime * 1000) : null;
    if (status === 'finished' && !validTime(timeMs))
      throw new Error('Invalid cup finish time');
    return { id: row.id, status, timeMs };
  });
  rows.sort(
    (a, b) =>
      (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity) ||
      a.id.localeCompare(b.id),
  );
  return rows;
}

function scored(rows) {
  let place = 0;
  return rows.map((row) => ({
    ...row,
    position: row.status === 'finished' ? ++place : null,
    points: row.status === 'finished' ? CUP_POINTS[place - 1] : 0,
  }));
}
export const cupRaceRows = (rows) =>
  scored(rows).map((row) => ({ ...row, name: names[row.id] }));
export function cupStandings(state) {
  const rows = field.map((id) => ({
    id,
    name: names[id],
    points: 0,
    wins: 0,
    timeMs: 0,
    unclassified: 0,
  }));
  for (const result of state.results) {
    for (const entry of scored(result)) {
      const row = rows.find((r) => r.id === entry.id);
      row.points += entry.points;
      row.wins += Number(entry.position === 1);
      row.timeMs += entry.timeMs ?? 0;
      row.unclassified += Number(entry.status !== 'finished');
    }
  }
  const total = (r) => (r.unclassified ? Infinity : r.timeMs);
  const compare = (a, b) =>
    b.points - a.points ||
    b.wins - a.wins ||
    (total(a) === total(b) ? 0 : total(a) - total(b));
  rows.sort((a, b) => compare(a, b) || a.id.localeCompare(b.id));
  rows.forEach((row, i) => {
    row.position =
      i && compare(row, rows[i - 1]) === 0 ? rows[i - 1].position : i + 1;
  });
  return rows;
}
// Completion of the schedule and winning its championship are separate facts.
// Exact first-place ties retain the scoring system's shared rank. An all-DNF
// field has no champion, even though its zero-point rows also share rank one.
export function cupChampion(state) {
  if (
    !cupDefinition(state?.cupId) ||
    state.phase !== 'results' ||
    !cupComplete(state)
  )
    return null;
  const player = cupStandings(state).find((row) => row.id === 'player');
  return player.position === 1 && player.points > 0 ? player : null;
}
export function validateCup(value, { crossEdition = false } = {}) {
  const cup = (crossEdition ? ALL_CUPS : CUPS).find(
    (entry) => entry.id === value?.cupId,
  );
  const version = cupVersion(cup?.id);
  const legacyCount =
    value?.version === 1 && V1_HALCYON_CUP_LENGTHS.get(cup?.id);
  if (
    !cup ||
    (value.version !== version && !legacyCount) ||
    typeof value.runId !== 'string' ||
    value.runId.length === 0 ||
    value.runId.length > 100 ||
    !(crossEdition
      ? CAREER_SHIPS.includes(value.shipId)
      : SHIPS.some((s) => s.id === value.shipId)) ||
    !['easy', 'medium', 'hard'].includes(value.difficulty) ||
    !['racing', 'results'].includes(value.phase) ||
    !Number.isInteger(value.eventIndex) ||
    value.eventIndex < 0 ||
    value.eventIndex >= (legacyCount || cup.tracks.length) ||
    !Array.isArray(value.results) ||
    value.results.length !==
      value.eventIndex + Number(value.phase === 'results')
  )
    return null;
  for (const rows of value.results) {
    if (
      !Array.isArray(rows) ||
      rows.length !== field.length ||
      new Set(rows.map((r) => r?.id)).size !== field.length
    )
      return null;
    for (const r of rows)
      if (
        !field.includes(r?.id) ||
        !['finished', 'dnf', 'invalid'].includes(r.status) ||
        (r.status === 'finished' ? !validTime(r.timeMs) : r.timeMs !== null)
      )
        return null;
    rows.sort(
      (a, b) =>
        (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity) ||
        a.id.localeCompare(b.id),
    );
  }
  // Drop only Halcyon's score. A finished v1 Demo Cup resumes at Nacre
  // results, ready to advance to Jackpot. Earned trophies live separately.
  return {
    version,
    runId: value.runId,
    cupId: cup.id,
    shipId: value.shipId,
    difficulty: value.difficulty,
    eventIndex: legacyCount
      ? Math.max(0, value.eventIndex - 1)
      : value.eventIndex,
    phase: legacyCount && value.eventIndex === 0 ? 'racing' : value.phase,
    results: copy(legacyCount ? value.results.slice(1) : value.results),
  };
}

export function createCupStore(storage = () => localStorage) {
  let state = null,
    otherEdition = null,
    saved = true,
    notice = '';
  function restore(raw) {
    const valid =
      raw && raw !== 'null'
        ? validateCup(JSON.parse(raw), { crossEdition: true })
        : null;
    state = valid && validateCup(valid);
    otherEdition = state ? null : valid;
    notice = otherEdition
      ? 'Saved championship resumes in the other edition. Your career and trophies are kept.'
      : raw && raw !== 'null' && !state
        ? 'Saved cup is incompatible or damaged. Start a new cup.'
        : '';
  }
  try {
    const raw = storage().getItem(CUP_STORAGE_KEY);
    restore(raw);
  } catch {
    saved = false;
    notice = 'Cup storage is unavailable. Progress lasts for this page only.';
  }
  function persist(next) {
    state = next;
    otherEdition = null;
    try {
      storage().setItem(CUP_STORAGE_KEY, JSON.stringify(next));
      saved = true;
      notice = '';
    } catch {
      saved = false;
      notice =
        'Cup progress could not be saved. Keep this page open; reloading may restore older progress.';
    }
    return copy(state);
  }
  return {
    snapshot: () => ({ state: copy(state), saved, notice }),
    exportState: () => copy(otherEdition ?? state),
    reload() {
      const raw = storage().getItem(CUP_STORAGE_KEY);
      restore(raw);
      saved = true;
    },
    start(cupId, shipId, difficulty) {
      const next = validateCup({
        version: cupVersion(cupId),
        runId: crypto.randomUUID(),
        cupId,
        shipId,
        difficulty,
        eventIndex: 0,
        phase: 'racing',
        results: [],
      });
      if (!next) throw new Error('Invalid cup setup');
      return persist(next);
    },
    finish(results) {
      if (!state || state.phase !== 'racing') return false;
      const rows = classifyCupRace(results);
      persist({
        ...state,
        phase: 'results',
        results: [...state.results, rows],
      });
      return true;
    },
    next() {
      if (!state || state.phase !== 'results' || cupComplete(state))
        return false;
      persist({ ...state, phase: 'racing', eventIndex: state.eventIndex + 1 });
      return true;
    },
    retry() {
      if (!state) return false;
      persist({
        ...state,
        phase: 'racing',
        results: state.results.slice(0, state.eventIndex),
      });
      return true;
    },
    abandon: () => persist(null),
  };
}
