import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { createShatterlineTrack } from '../levels/shatterline/track/model.js';
import { createDevices } from '../levels/shatterline/devices.js';
import {
  loadCompletionRun,
  validateCompletionRun,
  sampleCompletionRun,
} from './completion-run.js';
import {
  COMPLETION_CAPTURE,
  COMPLETION_DURATION,
  COMPLETION_SHIPS,
} from './completion-config.js';

const base = new URL(
  '../../public/assets/completion/shatterline-v1/',
  import.meta.url,
);
const manifest = JSON.parse(
  await readFile(new URL('manifest.json', base), 'utf8'),
);
const records = new Map();
const compressed = new Map();
const raw = new Map();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
for (const shipId of COMPLETION_SHIPS) {
  const bytes = await readFile(new URL(`${shipId}.json.gz`, base));
  const json = gunzipSync(bytes, {
    maxOutputLength: COMPLETION_CAPTURE.maxRawBytes,
  });
  compressed.set(shipId, bytes);
  raw.set(shipId, json);
  records.set(shipId, JSON.parse(json));
}
const currentTrack = createShatterlineTrack();

test('the recorded final leg matches the production jump, devices and checker', () => {
  const jump = currentTrack.jumps.at(-1);
  assert.equal(jump.id, 'horizon-transfer');
  assert.deepEqual(manifest.route, {
    trackId: currentTrack.id,
    length: currentTrack.length,
    finishDistance: currentTrack.finishDistance,
    jumpId: jump.id,
    takeoffDistance: jump.takeoff,
    landingDistance: jump.landingStart,
  });
  const devices = createDevices(currentTrack);
  for (const [ship, run] of records) {
    const { startDistance, weaponDistance, vectorDistance, launchTime } =
      run.landmarks;
    assert.deepEqual(
      run.devices,
      devices.filter((device) => device.distance >= startDistance - 50),
      `${ship} uses the current final approach`,
    );
    for (const [id, distance] of [
      ['horizon-approach-repulsor', weaponDistance],
      ['horizon-transfer-vector', vectorDistance],
    ]) {
      assert.equal(
        devices.find((device) => device.id === id).distance,
        distance,
      );
      assert.ok(
        run.events.some(
          (e) =>
            e.actor === 'hero' &&
            e.type === 'pickup-activate' &&
            e.payload.deviceId === id &&
            e.time < launchTime,
        ),
        `${ship} must activate ${id} before the final flight`,
      );
    }
  }
});

test('a stale launch device cannot be replayed at the current transfer', () => {
  const run = records.get('needle');
  const [repulsor, vector] = run.devices;
  for (const devices of [
    [repulsor],
    [repulsor, { ...vector, distance: vector.distance + 1 }],
    [repulsor, { ...vector, type: 'aegis' }],
    [vector, repulsor],
  ])
    assert.throws(
      () => validateCompletionRun({ ...run, devices }, { shipId: 'needle' }),
      /invalid events or devices/,
    );
});

function fetchAssets(t, { decoded = false, corrupt = false } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    if (url.endsWith('/manifest.json'))
      return new Response(JSON.stringify(manifest));
    const shipId = url.split('/').at(-1).replace('.json.gz', '');
    let bytes = decoded ? raw.get(shipId) : compressed.get(shipId);
    if (corrupt) {
      bytes = Uint8Array.from(bytes);
      bytes[bytes.length - 1] ^= 1;
    }
    return new Response(bytes);
  });
  return calls;
}

test('four final shipped records preserve native combat, landing and the actual winning checker crossing', () => {
  for (const shipId of COMPLETION_SHIPS) {
    const run = validateCompletionRun(records.get(shipId), {
      shipId,
      track: currentTrack,
    });
    const entry = manifest.records[shipId];
    assert.equal(raw.get(shipId).length, entry.rawBytes);
    assert.equal(compressed.get(shipId).length, entry.compressedBytes);
    assert.equal(hash(raw.get(shipId)), entry.rawSha256);
    assert.equal(hash(compressed.get(shipId)), entry.compressedSha256);
    assert.equal(run.duration, COMPLETION_DURATION);
    assert.equal(
      run.frames.length,
      Math.round(COMPLETION_DURATION / run.step) + 1,
    );
    assert.equal(run.outcome.heroPosition, 1);
    assert.ok(run.landmarks.finishTime < run.landmarks.finishTimes.rook);
    assert.ok(run.landmarks.finishTime < run.landmarks.finishTimes.manta);
    assert.ok(
      run.events.some(
        (event) =>
          event.actor === 'hero' &&
          event.type === 'combat-confirm' &&
          event.payload.kind === 'repulsor' &&
          !event.payload.shielded,
      ),
    );
    for (const { id } of run.actors) {
      const landing = run.events.filter(
        (event) => event.actor === id && event.type === 'jump-transfer',
      );
      assert.equal(landing.length, 1);
      assert.equal(landing[0].payload.id, 'horizon-transfer');
      assert.equal(landing[0].payload.outcome, 'landed');
      const crossing = run.frames.findIndex(
        (frame) => frame[id].state.distance >= currentTrack.finishDistance,
      );
      const before = run.frames[crossing - 1],
        after = run.frames[crossing];
      assert.ok(before[id].grounded && after[id].grounded);
      const time =
        before.time +
        (run.step * (currentTrack.finishDistance - before[id].state.distance)) /
          (after[id].state.distance - before[id].state.distance);
      assert.ok(Math.abs(time - run.landmarks.finishTimes[id]) < 1e-9);
      assert.ok(
        run.frames.every(
          (frame) => frame[id].state.resetCount === 0 && !frame[id].recovering,
        ),
      );
      assert.ok(
        run.frames.at(-1)[id].state.speed >= 0,
        'the native runout never reverses',
      );
    }
    assert.equal(
      run.events.some(({ type }) =>
        ['jump-miss', 'road-recovery'].includes(type),
      ),
      false,
    );
  }
});

test('final capture provenance matches the current race and finish sources without timestamps or machine paths', async () => {
  assert.equal(
    manifest.provenance.generator,
    'tools/capture-completion-runs.mjs',
  );
  assert.equal(manifest.duration, COMPLETION_DURATION);
  for (const [path, expected] of Object.entries(
    manifest.provenance.sourceFiles,
  )) {
    assert.ok(!path.startsWith('/') && !path.includes('\\'));
    assert.equal(
      hash(await readFile(new URL(`../../${path}`, import.meta.url))),
      expected,
      path,
    );
  }
});

test('the browser loads only the selected final recording and reports bounded progress', async (t) => {
  const calls = fetchAssets(t);
  const progress = [];
  const run = await loadCompletionRun({
    shipId: 'shrike',
    track: currentTrack,
    onProgress: (value) => progress.push(value),
  });
  assert.equal(run.frames[0].hero.state.shipId, 'shrike');
  assert.deepEqual(
    calls.map((url) => url.split('/').at(-1)),
    ['manifest.json', 'shrike.json.gz'],
  );
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((value) => value >= 0 && value <= 1));
});

test('hosts that already decode gzip still validate the raw recording', async (t) => {
  fetchAssets(t, { decoded: true });
  assert.equal(
    (await loadCompletionRun({ shipId: 'kestrel' })).outcome.winner,
    'hero',
  );
});

test('corrupt, oversized or stale captures fail honestly', async (t) => {
  fetchAssets(t, { corrupt: true });
  await assert.rejects(loadCompletionRun({ shipId: 'needle' }), /checksum/);
  assert.throws(
    () =>
      validateCompletionRun(records.get('needle'), {
        shipId: 'needle',
        track: {
          ...currentTrack,
          finishDistance: currentTrack.finishDistance + 0.01,
        },
      }),
    /current track/,
  );
  const wrong = structuredClone(records.get('needle'));
  wrong.metadata.hullsId = 'stale';
  assert.throws(
    () => validateCompletionRun(wrong, { shipId: 'needle' }),
    /stale/,
  );
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('manifest.json')
      ? new Response(JSON.stringify(manifest))
      : new Response(new Uint8Array(manifest.records.needle.rawBytes + 1)),
  );
  await assert.rejects(loadCompletionRun({ shipId: 'needle' }), /size budget/);
  const oversizedGzip = new Uint8Array(
    manifest.records.needle.compressedBytes + 1,
  );
  oversizedGzip.set([0x1f, 0x8b]);
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('manifest.json')
      ? new Response(JSON.stringify(manifest))
      : new Response(oversizedGzip),
  );
  await assert.rejects(loadCompletionRun({ shipId: 'needle' }), /size budget/);
});

test('cancellation stops before loading or between the manifest and selected recording', async (t) => {
  const calls = fetchAssets(t);
  const before = new AbortController();
  before.abort();
  await assert.rejects(
    loadCompletionRun({ shipId: 'kestrel', signal: before.signal }),
    { name: 'AbortError' },
  );
  assert.equal(calls.length, 0);
  const during = new AbortController();
  await assert.rejects(
    loadCompletionRun({
      shipId: 'kestrel',
      signal: during.signal,
      onProgress: () => during.abort(),
    }),
    { name: 'AbortError' },
  );
  assert.equal(calls.length, 1);
});

test('playback interpolates the shipped world poses and retains crossed events without changing records', () => {
  const run = records.get('kestrel');
  for (const frame of run.frames)
    assert.equal(
      sampleCompletionRun(run, frame.time).hero.state.time,
      frame.hero.state.time,
    );
  const a = run.frames[500],
    b = run.frames[501];
  const sample = sampleCompletionRun(run, (a.time + b.time) / 2);
  const expected = new T.Vector3()
    .fromArray(a.hero.position)
    .lerp(new T.Vector3().fromArray(b.hero.position), 0.5);
  assert.ok(
    new T.Vector3().fromArray(sample.hero.position).distanceTo(expected) <
      1e-10,
  );
  const originalSpeed = a.hero.state.speed;
  sample.hero.position[0] += 99;
  sample.hero.state.speed = -99;
  assert.equal(a.hero.state.speed, originalSpeed);
  assert.notEqual(sample.hero.position[0], a.hero.position[0]);
  assert.ok(
    sampleCompletionRun(
      run,
      run.landmarks.firstFireTime + 1 / 60,
    ).eventsThroughTime.some((event) => event.type === 'combat-fire'),
  );
});

test('playback sustains ordinary boost through the drift and releases it at the recorded stop', () => {
  for (const run of records.values()) {
    const { slideStartTime: start, slideStopTime: stop } = run.landmarks;
    for (const time of [start, start + 0.8, stop - run.step]) {
      const sample = sampleCompletionRun(run, time);
      assert.equal(sample.hero.state.boosting, true);
      assert.equal(sample.hero.boost, true);
      for (const id of ['rook', 'manta']) {
        const frame = run.frames.findLast((frame) => frame.time <= time);
        assert.equal(sample[id].state.boosting, frame[id].state.boosting);
      }
    }
    for (const time of [stop, stop + 1]) {
      const sample = sampleCompletionRun(run, time);
      const frame = run.frames.findLast((frame) => frame.time <= time);
      assert.equal(sample.hero.state.boosting, false);
      assert.equal(sample.hero.boost, false);
      assert.deepEqual(sample.hero.position, frame.hero.position);
      assert.ok(
        sample.hero.quaternion.every(
          (value, index) =>
            Math.abs(value - frame.hero.quaternion[index]) < 1e-12,
        ),
      );
    }
    assert.equal(
      run.frames.find((frame) => frame.time === start).hero.state.boosting,
      false,
      'presentation does not rewrite the recording',
    );
  }
});

test('the choreographed finish preserves native racing, drifts sideways at speed and holds a full stop', () => {
  for (const shipId of COMPLETION_SHIPS) {
    const run = records.get(shipId);
    assert.equal(run.metadata.raceMotion, 'native');
    assert.equal(run.metadata.finishMotion, 'choreographed-drift');
    const crossingTick =
      Math.ceil(run.landmarks.finishTime / run.step) * run.step;
    const prefix = JSON.stringify({
      frames: run.frames.filter((frame) => frame.time <= crossingTick + 1e-9),
      events: run.events.filter((event) => event.time <= crossingTick + 1e-9),
    });
    assert.equal(hash(prefix), manifest.records[shipId].preFinishSha256);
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
    assert.ok(slideStartTime < slidePeakTime && slidePeakTime < slideStopTime);
    assert.equal(slideEndTime, slideStopTime);
    assert.ok(Math.abs(slideStopTime - slideStartTime - 1.9) < 1e-9);
    assert.ok(run.duration - slideStopTime >= 1.7);
    const drift = run.frames.filter(
      (frame) => frame.hero.effects.slide?.active,
    );
    assert.ok(drift[0].hero.effects.slide.linearSpeed > 90);
    assert.ok(
      drift.some(
        (frame) =>
          Math.abs(frame.hero.state.heading) >= (65 * Math.PI) / 180 &&
          frame.hero.effects.slide.linearSpeed >= 60,
      ),
      'sideways orientation develops while the ship still has racing momentum',
    );
    const all = run.frames.filter((frame) => frame.time >= slideStartTime);
    let previous = -1;
    for (const frame of all) {
      const slide = frame.hero.effects.slide;
      assert.equal(slide.source, 'choreographed-finish');
      assert.ok(
        slide.progress >= previous &&
          slide.progress >= 0 &&
          slide.progress <= 1,
      );
      previous = slide.progress;
      assert.ok(slide.clearance > 4);
      assert.ok(
        run.actors.every(
          ({ id }) => frame[id].grounded && !frame[id].recovering,
        ),
      );
      const velocity = new T.Vector3().fromArray(slide.velocity);
      const forward = new T.Vector3(0, 0, 1).applyQuaternion(
        new T.Quaternion().fromArray(frame.hero.quaternion),
      );
      assert.ok(
        Math.abs(frame.hero.state.speed - velocity.dot(forward)) < 1e-7,
        'displayed speed is derived from the recorded trajectory and orientation',
      );
    }
    for (let index = 1; index < drift.length - 1; index++) {
      const frame = drift[index],
        indexInRun = Math.round(frame.time / run.step);
      const actualVelocity = new T.Vector3()
        .fromArray(run.frames[indexInRun + 1].hero.position)
        .sub(
          new T.Vector3().fromArray(run.frames[indexInRun - 1].hero.position),
        )
        .divideScalar(2 * run.step);
      assert.ok(
        actualVelocity.distanceTo(
          new T.Vector3().fromArray(frame.hero.effects.slide.velocity),
        ) < 1e-7,
      );
    }
    const held = run.frames.filter((frame) => frame.time >= slideStopTime),
      stopped = held[0].hero;
    assert.ok(
      Math.abs(stopped.state.heading) >= (65 * Math.PI) / 180 &&
        Math.abs(stopped.state.heading) <= (90 * Math.PI) / 180,
    );
    for (const frame of held) {
      assert.deepEqual(frame.hero.position, stopped.position);
      assert.deepEqual(frame.hero.quaternion, stopped.quaternion);
      assert.equal(frame.hero.effects.slide.phase, 'stopped');
      assert.equal(frame.hero.effects.slide.active, false);
      assert.equal(frame.hero.effects.slide.progress, 1);
      assert.ok(Math.abs(frame.hero.state.speed) < 0.01);
      assert.ok(Math.abs(frame.hero.state.lateralSpeed) < 0.01);
    }
    assert.equal(
      run.events.some(
        (event) =>
          event.time > finishTime &&
          ['impact', 'road-departure', 'road-recovery'].includes(event.type),
      ),
      false,
    );
  }
});

test('missing, reversed or prefinish slide anchors reject a stale recording', () => {
  const original = records.get('shrike');
  for (const change of [
    (run) => {
      delete run.landmarks.slideEndTime;
    },
    (run) => {
      delete run.landmarks.slideStopTime;
    },
    (run) => {
      run.landmarks.slideStartTime = run.landmarks.finishTime - 0.1;
    },
    (run) => {
      run.landmarks.slidePeakTime = run.landmarks.slideEndTime + 0.1;
    },
  ]) {
    const run = structuredClone(original);
    change(run);
    assert.throws(() => validateCompletionRun(run, { shipId: 'shrike' }));
  }
});
