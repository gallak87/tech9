import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { validateDefinition } from '../src/levels/contract.js';
import { RACE_DIFFICULTIES } from '../src/race/racers.js';
import { loadLevel } from './level-checks/level-contract.mjs';
import { HZ, runHeat } from './ai-benchmark/heat.mjs';

const targets = {
  easy: { target: 16, min: 13, max: 19 },
  medium: { target: 6, min: 4, max: 8 },
  hard: { target: 1.5, min: 0, max: 3 },
};

function checkPilot(pilot, label, failures) {
  if (pilot.seconds === null)
    failures.push(
      `${label} timed out at ${Math.round(pilot.stoppedAt.distance)} m (checkpoint ${pilot.stoppedAt.checkpoint})`,
    );
  else if (!pilot.valid) failures.push(`${label} had an invalid lap`);
  if (pilot.crashes || pilot.misses || pilot.recoveries)
    failures.push(
      `${label} had ${pilot.crashes} crashes, ${pilot.misses} misses and ${pilot.recoveries} recoveries`,
    );
}

export function evaluate({ reference, calibration, validation }) {
  const failures = [];
  if (reference) {
    checkPilot(reference, 'Solo Kestrel', failures);
    if (reference.impacts)
      failures.push(`Solo Kestrel had ${reference.impacts} impacts`);
  }
  const clean = reference && !failures.length;
  for (const [mode, heats] of Object.entries({ calibration, validation })) {
    let previous;
    for (const heat of heats ?? []) {
      const { difficulty, pilots } = heat;
      const label = `${mode} ${difficulty}`;
      for (const pilot of pilots)
        checkPilot(pilot, `${label} ${pilot.id}`, failures);
      const rivals = pilots.filter((p) => p.id !== 'player');
      const fastest = rivals
        .filter((p) => p.valid)
        .sort((a, b) => a.seconds - b.seconds)[0];
      heat.fastest = fastest
        ? { id: fastest.id, seconds: fastest.seconds }
        : null;
      const rook = rivals.find((p) => p.id === 'rook');
      heat.rookSeconds = rook.seconds;
      if (mode !== 'calibration') continue;
      const { min, max, target } = targets[difficulty];
      heat.targetPercent = target;
      heat.rangePercent = [min, max];
      heat.gapPercent =
        clean && rook.valid
          ? 100 * (rook.seconds / reference.seconds - 1)
          : null;
      if (
        heat.gapPercent !== null &&
        (heat.gapPercent < min - 1e-9 || heat.gapPercent > max + 1e-9)
      )
        failures.push(
          `${label} Rook gap ${heat.gapPercent.toFixed(2)}% outside ${min}–${max}%`,
        );
      for (const pilot of rivals) {
        const slower = previous?.pilots.find((p) => p.id === pilot.id);
        if (pilot.valid && slower?.valid && pilot.seconds >= slower.seconds)
          failures.push(
            `${label} ${pilot.id} did not improve on ${previous.difficulty}`,
          );
      }
      previous = heat;
    }
  }
  return failures;
}

export async function benchmark(
  definition,
  { mode = 'both', maxSeconds = 300 } = {},
) {
  if (!definition.racing || definition.freestyle || definition.event)
    throw new Error('Choose a standard racing circuit or sprint.');
  if (!['both', 'calibration', 'validation'].includes(mode))
    throw new Error('Use --mode calibration, validation or both.');
  if (!Number.isInteger(maxSeconds) || maxSeconds < 1 || maxSeconds > 900)
    throw new Error('Use an integer --max-seconds from 1 to 900 per heat.');
  const report = { tickHz: HZ, maxSeconds };
  for (const kind of ['calibration', 'validation']) {
    if (mode !== 'both' && mode !== kind) continue;
    const run = (difficulty) =>
      runHeat(definition, { mode: kind, difficulty, maxSeconds });
    if (kind === 'calibration') report.reference = (await run()).pilots[0];
    report[kind] = [];
    for (const difficulty of RACE_DIFFICULTIES)
      report[kind].push(await run(difficulty));
  }
  report.failures = evaluate(report);
  return report;
}

const usage = `Usage: npm run benchmark:ai -- <slug> [options]
  --mode calibration|validation|both   Run solo and rival pace checks, full physical races, or both (default)
  --max-seconds <1-900>                Simulated time limit per heat (default 300)
  --json                               Print full timing and incident data`;

const time = (value) => (value === null ? 'DNF' : value.toFixed(3) + 's');

function printReport(report) {
  const { level, name, calibration, validation, reference, failures } = report;
  const { laps, metres } = (calibration ?? validation)[0];
  console.log(
    `${name} (${level}) · ${laps === 1 ? 'sprint' : laps + ' laps'} · ${metres.toFixed(0)} m · ${HZ} Hz`,
  );
  if (reference)
    console.log('Calibration · solo Kestrel', time(reference.seconds));
  for (const heat of calibration ?? []) {
    const gap =
      heat.gapPercent === null
        ? 'unavailable'
        : heat.gapPercent.toFixed(2) + '%';
    const leader = heat.fastest;
    console.log(
      `  ${heat.difficulty} · Rook ${time(heat.rookSeconds)} · gap ${gap} (target ${heat.targetPercent}%, range ${heat.rangePercent.join('–')}%) · fastest ${leader ? leader.id + ' ' + time(leader.seconds) : 'none'}`,
    );
  }
  if (validation) console.log('Validation · ten ships with shared physics');
  for (const heat of validation ?? []) {
    const sum = (key) => heat.pilots.reduce((n, p) => n + p[key], 0);
    const valid = heat.pilots.filter((p) => p.valid).length;
    console.log(
      `  ${heat.difficulty} · ${valid}/${heat.pilots.length} valid · Rook ${time(heat.rookSeconds)} · ${sum('landings')} landings · ${sum('impacts')} impacts (${sum('racerContacts')} ship-to-ship) · ${sum('crashes')} crashes · ${sum('misses')} misses · ${sum('recoveries')} recoveries`,
    );
  }
  for (const failure of failures) console.log('FAIL', failure);
  if (failures.length) console.log('Use --json for lap times and incidents.');
  else console.log('PASS');
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      mode: { type: 'string' },
      'max-seconds': { type: 'string', default: '300' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(usage);
  if (positionals.length !== 1) throw new Error(usage);
  const [level] = positionals;
  const { metadata, createLevel } = await loadLevel(level);
  const definition = validateDefinition(
    await createLevel({ shape: false }),
    level,
  );
  const report = {
    level,
    name: metadata.name,
    ...(await benchmark(definition, {
      mode: values.mode,
      maxSeconds: Number(values['max-seconds']),
    })),
  };
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  if (report.failures.length) process.exitCode = 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await main();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
