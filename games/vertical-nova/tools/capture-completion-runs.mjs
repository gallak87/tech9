import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';
import * as T from 'three';
import { getCollisionHull } from '../src/ships/collision-hulls.js';
import createLevel from '../src/levels/shatterline/index.js';
import { generateCompletionRun } from './completion-capture.mjs';
import { validateCompletionRun } from '../src/frontend/completion-run.js';
import {
  COMPLETION_CAPTURE,
  COMPLETION_DURATION,
  COMPLETION_SHIPS,
} from '../src/frontend/completion-config.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = path.join(root, 'public', COMPLETION_CAPTURE.directory);
const {
  values: {
    'refresh-finish-rule-id': refreshFinishRuleId,
    'new-race': newRace,
  },
} = parseArgs({
  options: {
    'refresh-finish-rule-id': { type: 'boolean' },
    'new-race': { type: 'boolean' },
  },
});
if (newRace) {
  assert.ok(
    !refreshFinishRuleId,
    'Choose either a new race or a rule ID refresh',
  );
  const prior = JSON.parse(
    await readFile(path.join(directory, 'manifest.json'), 'utf8'),
  );
  assert.ok(
    COMPLETION_CAPTURE.version > prior.captureVersion,
    'Bump the capture version before recording a changed race',
  );
}
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function sources(file, retained = new Map()) {
  if (retained.has(file)) return retained;
  const text = await readFile(file, 'utf8');
  retained.set(file, sha256(text));
  for (const match of text.matchAll(
    /\b(?:from\s*|import\s*\(\s*|import\s*)['"]([^'"]+)['"]/g,
  )) {
    const name = match[1];
    let resolved;
    if (name.startsWith('.')) resolved = path.resolve(path.dirname(file), name);
    else if (name.startsWith('@worldkit/'))
      resolved = createRequire(file).resolve(name);
    if (resolved?.endsWith('.js') || resolved?.endsWith('.mjs'))
      await sources(resolved, retained);
  }
  return retained;
}

function prefix(run, replacer) {
  const crossingTick =
    Math.ceil(run.landmarks.finishTime / run.step) * run.step;
  return JSON.stringify(
    {
      frames: run.frames.filter((frame) => frame.time <= crossingTick + 1e-9),
      events: run.events.filter((event) => event.time <= crossingTick + 1e-9),
    },
    replacer,
  );
}

// An explicit metadata refresh can adopt a new sprint rule identity only when
// the native recording is otherwise identical through the checker crossing.
function omitSprintFinishRuleId(_key, value) {
  if (
    value?.type !== 'sprint-complete' ||
    typeof value.payload?.rulesId !== 'string'
  )
    return value;
  const payload = { ...value.payload };
  delete payload.rulesId;
  return { ...value, payload };
}
function validateSlide(run, track) {
  const frames = run.frames.filter(
    (frame) => frame.time > run.landmarks.finishTime,
  );
  const active = frames.filter((frame) => frame.hero.effects.slide?.active);
  assert.ok(active.length > 0);
  assert.equal(run.metadata.raceMotion, 'native');
  assert.equal(run.metadata.finishMotion, 'choreographed-drift');
  const {
    finishTime,
    slideStartTime,
    slidePeakTime,
    slideStopTime,
    slideEndTime,
  } = run.landmarks;
  assert.ok(
    slideStartTime - finishTime >= 0.5 &&
      slideStartTime - finishTime <= 0.5 + run.step,
  );
  assert.equal(slideEndTime, slideStopTime);
  assert.ok(slidePeakTime >= slideStartTime && slidePeakTime < slideStopTime);
  assert.ok(slideStopTime - slideStartTime >= 1.8);
  assert.ok(run.duration - slideStopTime >= 1.7);
  assert.ok(
    active[0].hero.effects.slide.linearSpeed >= 90,
    'the staged drift begins with the recorded racing momentum',
  );
  assert.ok(
    active.some(
      (frame) =>
        Math.abs(frame.hero.state.heading) >= (65 * Math.PI) / 180 &&
        frame.hero.effects.slide.linearSpeed >= 60,
    ),
    'the hero is visibly sideways while still travelling at speed',
  );
  const held = frames.filter((frame) => frame.time >= slideStopTime);
  const stopped = held[0].hero;
  assert.ok(
    Math.abs(stopped.state.heading) >= (65 * Math.PI) / 180 &&
      Math.abs(stopped.state.heading) <= (90 * Math.PI) / 180,
  );
  for (const frame of held) {
    assert.deepEqual(frame.hero.position, stopped.position);
    assert.deepEqual(frame.hero.quaternion, stopped.quaternion);
    assert.ok(Math.abs(frame.hero.state.speed) < 0.01);
    assert.ok(Math.abs(frame.hero.state.lateralSpeed) < 0.01);
    assert.equal(frame.hero.effects.slide.active, false);
    assert.equal(frame.hero.effects.slide.phase, 'stopped');
    assert.equal(frame.hero.effects.slide.progress, 1);
  }
  assert.ok(
    Math.min(
      ...frames.map((frame) => frame.hero.effects.slide?.clearance ?? Infinity),
    ) > 4,
  );
  assert.ok(
    frames.every((frame) =>
      run.actors.every(({ id }) => frame[id].grounded && !frame[id].recovering),
    ),
  );
  assert.equal(
    run.events.some(
      (event) =>
        event.time > finishTime &&
        ['impact', 'road-departure', 'road-recovery'].includes(event.type),
    ),
    false,
  );
  const basis = track.sample(track.finishDistance);
  const axes = [basis.right, basis.up, basis.tangent];
  const vertex = new T.Vector3(),
    origin = new T.Vector3(),
    quaternion = new T.Quaternion();
  const bounds = (actor) => {
    const result = axes.map(() => [Infinity, -Infinity]);
    const vertices = getCollisionHull(actor.state.chassisId).vertices;
    quaternion.fromArray(actor.quaternion);
    origin.fromArray(actor.position);
    for (let i = 0; i < vertices.length; i += 3) {
      vertex.fromArray(vertices, i).applyQuaternion(quaternion).add(origin);
      axes.forEach((axis, index) => {
        const value = vertex.dot(axis);
        result[index][0] = Math.min(result[index][0], value);
        result[index][1] = Math.max(result[index][1], value);
      });
    }
    return result;
  };
  // Three ships can be abreast over the drop. Test the full flight as well
  // as the drift, using the actual transformed hulls at each recorded tick.
  for (const frame of run.frames) {
    const hulls = Object.fromEntries(
      run.actors.map(({ id }) => [id, bounds(frame[id])]),
    );
    for (const [a, b] of [
      ['hero', 'rook'],
      ['hero', 'manta'],
      ['rook', 'manta'],
    ])
      assert.ok(
        axes.some(
          (_, axis) =>
            hulls[a][axis][1] < hulls[b][axis][0] ||
            hulls[b][axis][1] < hulls[a][axis][0],
        ),
        `${a} and ${b} need clear separation at ${frame.time}s`,
      );
  }
  return {
    source: 'choreographed-finish',
    start: slideStartTime,
    entrySpeed: active[0].hero.effects.slide.linearSpeed,
    peak: slidePeakTime,
    stop: slideStopTime,
    end: slideEndTime,
    peakYaw: Math.max(
      ...active.map((frame) => Math.abs(frame.hero.state.heading)),
    ),
    peakSlip: Math.max(
      ...active.map((frame) => Math.abs(frame.hero.effects.slide.slipAngle)),
    ),
    peakSlipSpeed: Math.max(
      ...active.map((frame) => Math.abs(frame.hero.effects.slide.slipSpeed)),
    ),
    minClearance: Math.min(
      ...frames.map((frame) => frame.hero.effects.slide?.clearance ?? Infinity),
    ),
  };
}

await mkdir(directory, { recursive: true });
const track = createLevel().createTrack();
assert.equal(
  track.geometryVersion,
  COMPLETION_CAPTURE.geometryVersion,
  'Update the course identity in completion-config.js before recording',
);
const entries = {};
const recordings = new Map();
const compareFinish = refreshFinishRuleId ? omitSprintFinishRuleId : undefined;
for (const shipId of COMPLETION_SHIPS) {
  // A new version must reproduce the same race independently. Routine
  // rebuilds still have to match the committed race through the checker.
  const previous = newRace
    ? await generateCompletionRun({ track, shipId })
    : JSON.parse(
        gunzipSync(
          await readFile(path.join(directory, `${shipId}.json.gz`)),
        ).toString('utf8'),
      );
  const run = await generateCompletionRun({ track, shipId });
  assert.equal(
    prefix(run, compareFinish),
    prefix(previous, compareFinish),
    'all native poses, controls and events through the real checker stay byte-equivalent',
  );
  const slide = validateSlide(run, track);
  assert.equal(run.duration, COMPLETION_DURATION);
  assert.equal(run.metadata.hullsId, COMPLETION_CAPTURE.hullsId);
  assert.equal(
    run.metadata.geometryVersion,
    COMPLETION_CAPTURE.geometryVersion,
  );
  assert.equal(run.outcome.winner, 'hero');
  assert.equal(run.outcome.heroPosition, 1);
  for (const id of ['horizon-approach-repulsor', 'horizon-transfer-vector'])
    assert.ok(
      run.events.some(
        (event) =>
          event.actor === 'hero' &&
          event.type === 'pickup-activate' &&
          event.payload.deviceId === id &&
          event.time < run.landmarks.launchTime,
      ),
      `${shipId} missed ${id} before launch`,
    );
  assert.ok(
    run.events.some(
      (event) =>
        event.actor === 'hero' &&
        event.type === 'combat-confirm' &&
        event.payload.kind === 'repulsor' &&
        !event.payload.shielded,
    ),
    `${shipId} must land the recorded Repulsor hit`,
  );
  for (const actor of run.actors) {
    assert.ok(Number.isFinite(run.landmarks.finishTimes[actor.id]));
    assert.ok(
      run.events.some(
        (event) =>
          event.actor === actor.id &&
          event.type === 'jump-transfer' &&
          event.payload.outcome === 'landed',
      ),
    );
    assert.equal(run.frames.at(-1)[actor.id].state.resetCount, 0);
    assert.equal(run.frames.at(-1)[actor.id].race.complete, true);
  }
  assert.equal(
    run.events.some((event) =>
      ['jump-miss', 'road-recovery'].includes(event.type),
    ),
    false,
  );
  const raw = Buffer.from(JSON.stringify(run));
  validateCompletionRun(JSON.parse(raw.toString('utf8')), { shipId, track });
  const compressed = gzipSync(raw, { level: 9 });
  assert.ok(raw.length <= COMPLETION_CAPTURE.maxRawBytes);
  assert.ok(compressed.length <= COMPLETION_CAPTURE.maxCompressedBytes);
  const file = `${shipId}.json.gz`;
  recordings.set(file, compressed);
  entries[shipId] = {
    file,
    rawBytes: raw.length,
    compressedBytes: compressed.length,
    rawSha256: sha256(raw),
    compressedSha256: sha256(compressed),
    identity: run.identity,
    frames: run.frames.length,
    finishTimes: run.landmarks.finishTimes,
    preFinishSha256: sha256(prefix(run)),
    slide,
  };
  console.log(
    JSON.stringify({
      shipId,
      compressedBytes: compressed.length,
      finish: run.landmarks.finishTime,
      slide,
    }),
  );
}
const provenance = await sources(
  fileURLToPath(new URL('./completion-capture.mjs', import.meta.url)),
);
const sourceFiles = Object.fromEntries(
  [...provenance]
    .map(([file, hash]) => [
      path.relative(root, file).replaceAll(path.sep, '/'),
      hash,
    ])
    .sort(([a], [b]) => a.localeCompare(b)),
);
sourceFiles['tools/capture-completion-runs.mjs'] = sha256(
  await readFile(new URL('./capture-completion-runs.mjs', import.meta.url)),
);
const packageJSON = JSON.parse(
  await readFile(new URL('../package.json', import.meta.url), 'utf8'),
);
const manifest = {
  format: 'vertical-nova-completion-race',
  version: 1,
  captureVersion: COMPLETION_CAPTURE.version,
  course: COMPLETION_CAPTURE.course,
  geometryVersion: track.geometryVersion,
  hullsId: COMPLETION_CAPTURE.hullsId,
  duration: COMPLETION_DURATION,
  step: COMPLETION_CAPTURE.step,
  route: {
    trackId: track.id,
    length: track.length,
    finishDistance: track.finishDistance,
    jumpId: track.jumps.at(-1).id,
    takeoffDistance: track.jumps.at(-1).takeoff,
    landingDistance: track.jumps.at(-1).landingStart,
  },
  provenance: {
    generator: 'tools/capture-completion-runs.mjs',
    dependencies: {
      three: packageJSON.dependencies.three,
      rapier: packageJSON.dependencies['@dimforge/rapier3d-compat'],
    },
    sourceFiles,
  },
  records: entries,
};
const json = JSON.stringify(manifest, null, 2) + '\n';
assert.ok(Buffer.byteLength(json) <= COMPLETION_CAPTURE.maxManifestBytes);
// Keep the prior set intact if any chassis fails validation.
for (const [file, bytes] of recordings)
  await writeFile(path.join(directory, file), bytes);
await writeFile(path.join(directory, 'manifest.json'), json);
console.log(
  'Wrote the four final race recordings with choreographed finish drifts and provenance.',
);
