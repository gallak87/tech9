import test from 'node:test';
import assert from 'node:assert/strict';
import createNomadLevel from '../../nomad/index.js';
import createLevel from '../index.js';
import { createNomadEliminatorTrack } from './model.js';
import { sampleCarrierMotion } from '../../nomad/motion.js';
import metadata from '../metadata.js';
import { createRace } from '../../../race/index.js';
import { RACE_ORDER } from '../../../race/roster.js';
import {
  createEliminatorEvent,
  qualifiedEliminatorFinishTime,
} from '../../../events/eliminator.js';

const tick = 1 / 120;
const cuts = [22, 35, 48, 61, 74, 87, 100, 113, 126];

function lastConvoy() {
  const level = createLevel();
  const track = level.createTrack();
  assert.equal(level.event.interval, metadata.cutInterval);
  const event = createEliminatorEvent({
    ids: RACE_ORDER,
    ...level.event,
    finishDistance: track.finishDistance,
  });
  return { track, event };
}

function field(time, arrival) {
  return RACE_ORDER.map((id, index) =>
    id === arrival?.id ? arrival : { id, distance: time * (199 - index) },
  );
}

test('Last Convoy cuts nine ships on the scheduled ticks and resets to the same field', () => {
  const { event } = lastConvoy();
  const initial = event.snapshot();
  for (const [i, deadline] of cuts.entries()) {
    const before = deadline - tick;
    const { elapsed, nextCut } = event.snapshot();
    assert.equal(nextCut, deadline);
    assert.deepEqual(event.step(before - elapsed, field(before)), []);
    const [cut, completion] = event.step(tick, field(deadline));
    assert.equal(cut.type, 'eliminator-cut');
    assert.equal(cut.payload.id, RACE_ORDER.at(-1 - i));
    assert.equal(cut.payload.elapsed, deadline);
    assert.equal(cut.payload.remaining, 9 - i);
    if (i < 8) assert.equal(completion, undefined);
    else assert.equal(completion.payload.reason, 'last-survivor');
  }
  const ended = event.snapshot();
  assert.equal(ended.result.won, true);
  assert.equal(ended.result.elapsed, 126);
  assert.deepEqual(event.step(tick, []), []);
  assert.deepEqual(event.snapshot(), ended);
  event.reset();
  assert.deepEqual(event.snapshot(), initial);
  event.step(126, field(126));
  assert.deepEqual(
    event.snapshot().eliminated.map((cut) => cut.at),
    cuts,
  );
});

test('Last Convoy requires all moving-deck checkpoints and honors a finish half a tick before the last cut', () => {
  const { track, event } = lastConvoy();
  const before = cuts.at(-1) - tick;
  const from = track.finishDistance - 1;
  const through = track.finishDistance + 1;
  const skipped = createRace(track);
  skipped.step(0, through, before);
  assert.equal(skipped.valid, false);
  assert.equal(qualifiedEliminatorFinishTime(skipped), null);
  // Neither a raw standings distance nor an invalid route owns a finish.
  for (const valid of [true, skipped.valid]) {
    event.step(
      before,
      field(before, { id: 'player', distance: through, valid }),
    );
    assert.equal(event.snapshot().result, null);
    assert.equal(event.snapshot().remaining, 2);
    event.reset();
  }
  for (const id of ['player', 'rook']) {
    const race = createRace(track, { continuous: id !== 'player' });
    assert.equal(race.course.format, 'sprint');
    assert.equal(race.course.finishDistance, track.finishDistance);
    // Submit the same departure/landing witnesses as the motion adapter.
    // Allocate the synthetic timeline by distance, leaving one tick to race.
    let distance = 0;
    function advance(to, events = []) {
      race.step(distance, to, (before * (to - distance)) / from, events);
      distance = to;
    }
    for (const jump of track.jumps) {
      advance(jump.takeoff);
      const to = jump.landingStart + 5;
      advance(to, [
        {
          type: 'jump-transfer',
          payload: { id: jump.id, outcome: 'landed', from: jump.takeoff, to },
        },
      ]);
    }
    advance(from);
    assert.equal(race.completedTransfers.length, track.jumps.length);
    assert.equal(qualifiedEliminatorFinishTime(race), null);
    event.step(before, field(before, { id, distance: from }));
    race.step(from, through, tick, [], { grounded: true });
    assert.equal(race.valid, true);
    const finishTime = qualifiedEliminatorFinishTime(race);
    assert.ok(Math.abs(finishTime - (before + tick / 2)) < 1e-8);
    const events = event.step(
      tick,
      field(126, { id, distance: through, finishTime }),
    );
    assert.deepEqual(
      events.map((e) => e.type),
      ['eliminator-complete'],
    );
    const { result, eliminated } = event.snapshot();
    assert.equal(result.winnerId, id);
    assert.equal(result.reason, 'finish-line');
    assert.equal(result.elapsed, finishTime);
    assert.equal(eliminated.length, 8);
    event.reset();
  }
});

test('Last Convoy retains the complete native moving-deck stack under a separate Eliminator identity', () => {
  const original = createNomadLevel(),
    level = createLevel();
  const track = createNomadEliminatorTrack();
  assert.equal(level.event.type, 'eliminator');
  assert.equal(level.event.finishAtCourseEnd, true);
  assert.equal(level.createRuntime, original.createRuntime);
  assert.equal(level.createDynamics, original.createDynamics);
  assert.equal(level.createCollisionWorld, original.createCollisionWorld);
  assert.equal(track.id, 'nomad-last-convoy');
  assert.equal(original.createTrack().id, 'nomad-procession');
  assert.equal(track.closed, false);
  assert.equal(track.movingSurfaces, true);
  assert.equal(track.carriers.length, 11);
  assert.equal(track.roadRuns.length, 11);
  assert.equal(track.jumps.length, 10);
  assert.ok(track.finishDistance < track.length);
  for (const jump of track.jumps) {
    assert.equal(
      track.surfaceCoverage((jump.takeoff + jump.landingStart) / 2),
      0,
      'transfers remain real open space between physical carrier decks',
    );
    assert.notEqual(jump.departureCarrierId, jump.receivingCarrierId);
  }
});

test('Every displayed deck follows the same physical carrier clock and the receivers move relative to departures', () => {
  const level = createLevel(),
    track = level.createTrack();
  const road = level.createRoad({ track, shape: true, collisionOnly: true });
  try {
    const at = 11;
    track.presentationTime = at;
    road.update();
    for (const carrier of track.carriers) {
      const motion = sampleCarrierMotion(carrier, at);
      assert.ok(
        road.owners.get(carrier.id).position.distanceTo(motion.translation) <
          1e-7,
        'visible deck and native rigid support share the carrier translation',
      );
      const s = (carrier.start + carrier.end) / 2;
      const nominal = track.nominalSample(s).position;
      assert.ok(
        track
          .frameAtTime(s, at)
          .position.clone()
          .sub(nominal)
          .distanceTo(motion.translation) < 1e-7,
      );
    }
    const departure = sampleCarrierMotion(track.carriers[5], at);
    const receiver = sampleCarrierMotion(track.carriers[6], at);
    assert.ok(
      departure.translation.distanceTo(receiver.translation) > 5,
      'the passing transfer is a genuinely moving interception, not a static scenery animation',
    );
  } finally {
    road.dispose();
  }
});
