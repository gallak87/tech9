import { IS_DEMO } from './edition.js';
import { eventPassed, SAGA } from './saga.js';
import {
  cupChampion,
  cupRewardRaceId,
  cupComplete,
  cupStandings,
} from '../race/cup.js';
import { raceProgressPoints } from './profile.js';
import { specialistModeForCourse } from '../levels/access.js';
import { specialist, tripleCrown } from './specials.js';
import { assetURL } from '../assets/url.js';
import { pilotPortrait } from '../ships/pilot-finishes.js';

const freestylePositions = { Gold: 1, Silver: 2, Bronze: 3, Complete: 10 };

export function freestyleProgressPosition(data) {
  const complete =
    data?.mode === 'freestyle' &&
    data.playerValid === true &&
    Object.hasOwn(freestylePositions, data.medal) &&
    Number.isInteger(data.landed) &&
    data.landed >= 0 &&
    data.landed <= 5 &&
    Array.isArray(data.legs) &&
    data.legs.length === 5 &&
    [...data.legs].every(
      (leg, index) =>
        leg?.id === `transfer-${index + 1}` && typeof leg.landed === 'boolean',
    ) &&
    data.legs.filter((leg) => leg.landed).length === data.landed;
  return complete ? freestylePositions[data.medal] : null;
}

// Store APIs own validation, idempotence and storage-failure behavior. This
// coordinator sequences durable awards without owning any presentation state.
export function settleRaceResult(
  { profileStore, cupStore, cupCollection },
  data,
  {
    sessionIntent,
    sessionCup,
    attemptId,
    getShipId,
    courseId,
    sagaEvent,
    specialId = null,
  } = {},
) {
  const rewards = [];
  let celebration = null;
  const player = data.standings?.find((row) => row.id === 'player');
  const freestylePosition =
    sessionIntent === 'freestyle' ? freestyleProgressPosition(data) : null;
  const freestyleComplete = freestylePosition != null;
  const interceptorComplete =
    data.mode === 'interceptor' &&
    sessionIntent === 'interceptor' &&
    !!data.playerValid;
  const eliminatorComplete =
    data.mode === 'eliminator' &&
    sessionIntent === 'eliminator' &&
    !!data.playerValid &&
    !!player?.valid &&
    !!player?.finished &&
    raceProgressPoints(player.position) > 0;
  if (data.mode === 'freestyle' && sessionIntent === 'freestyle') {
    rewards.push(
      ...profileStore.recordRace({
        id: attemptId,
        position: freestylePosition,
        finished: freestyleComplete,
      }),
    );
  } else if (data.mode === 'interceptor' && sessionIntent === 'interceptor') {
    rewards.push(
      ...profileStore.recordRace({
        id: attemptId,
        position: data.won ? 1 : 10,
        finished: interceptorComplete,
      }),
    );
  } else if (
    data.mode === 'cup' &&
    sessionCup &&
    data.final &&
    cupStore.finish(data)
  ) {
    const saved = cupStore.snapshot().state;
    rewards.push(
      ...profileStore.recordRace({
        id: cupRewardRaceId(saved),
        position: player?.position,
        finished: !!player?.finished,
      }),
    );
    const event = SAGA.find((e) => e.cup === saved.cupId);
    if (
      event?.cup === saved.cupId &&
      cupComplete(saved) &&
      saved.results.every((rows) =>
        rows.some((row) => row.id === 'player' && row.status === 'finished'),
      )
    )
      rewards.push(
        ...profileStore.completeEvent(
          event.id,
          cupStandings(saved).find((row) => row.id === 'player').position,
        ),
      );
    if (cupChampion(saved)) {
      rewards.push(...profileStore.recordCup(saved.cupId, saved.shipId));
      celebration = {
        fresh: cupCollection.award(saved),
        runId: saved.runId,
      };
    } else if (saved.cupId === 'apex' && cupComplete(saved))
      profileStore.finishApex();
  } else if (
    data.mode !== 'cup' &&
    data.mode !== 'time-trial' &&
    ['race', 'eliminator'].includes(sessionIntent)
  ) {
    const heat =
      sessionIntent === 'race' && sagaEvent?.track === courseId && sagaEvent;
    if (heat && eventPassed(heat, data))
      rewards.push(...profileStore.completeEvent(heat.id, player.position));
    if (!heat?.tutorial)
      rewards.push(
        ...profileStore.recordRace({
          id: attemptId,
          campaignHeat: !!heat,
          position: player?.position,
          finished:
            sessionIntent === 'eliminator'
              ? eliminatorComplete
              : !!player?.finished,
        }),
      );
  }
  const classifiedFinish =
    (data.mode === 'cup'
      ? sessionCup && data.final
      : sessionIntent === 'race') &&
    !!player?.finished &&
    raceProgressPoints(player.position) > 0;
  const trialWin =
    data.mode === 'time-trial' && data.playerValid && data.improved;
  const championshipWin =
    data.mode === 'cup' &&
    sessionCup &&
    data.final &&
    cupChampion(cupStore.snapshot().state);
  const completionEligible =
    !IS_DEMO &&
    !!(
      classifiedFinish ||
      trialWin ||
      championshipWin ||
      freestyleComplete ||
      interceptorComplete ||
      eliminatorComplete
    );
  const courseFinished =
    freestyleComplete ||
    (eliminatorComplete && data.won === true && player.position === 1) ||
    (interceptorComplete && data.won === true);
  const entry = specialistModeForCourse(courseId);
  if (entry && entry.mode === sessionIntent) {
    if (specialId === null) {
      if (courseFinished) profileStore.recordCourseFinish(courseId);
    } else if (
      specialId === courseId &&
      (courseFinished || (eliminatorComplete && player.position > 1))
    ) {
      const best = freestyleComplete
        ? data.score
        : eliminatorComplete
          ? player.position
          : data.elapsed;
      if (profileStore.recordSpecial(specialId, best)) {
        const profile = profileStore.snapshot().state;
        if (specialist(profile, entry.mode))
          rewards.push({
            id: `specialist-${entry.mode}`,
            kind: 'badge',
            label: 'Badge earned',
            name: `${entry.label} Specialist`,
            description: 'Added to your pilot license.',
            rarity: 3,
            iconURL: assetURL(`assets/menu/specials/${entry.mode}.svg`),
          });
        if (tripleCrown(profile))
          rewards.push({
            id: 'helmet-crown',
            kind: 'helmet',
            label: 'Helmet unlocked',
            name: 'Triple Crown',
            description: 'Equip your gold helmet in the Garage.',
            rarity: 4,
            iconURL: assetURL(pilotPortrait('crown', 'kestrel')),
          });
      }
    }
  }
  if (completionEligible)
    profileStore.queueCompletion(data.shipId ?? getShipId?.());
  // Eligibility is deliberately independent of whether queuing was new: a
  // later presentation callback must still be able to reveal a pending finale.
  return { rewards, celebration, completionEligible };
}

export function settleTrialRecord(
  profileStore,
  data,
  { trackId, getShipId } = {},
) {
  if (IS_DEMO) return { rewards: [], completionEligible: false };
  const completionEligible = !!(data.playerValid && data.improved);
  const rewards = profileStore.recordTrial(
    trackId,
    data.playerValid && data.improved,
  );
  if (completionEligible)
    profileStore.queueCompletion(data.shipId ?? getShipId?.());
  return { rewards, completionEligible };
}
