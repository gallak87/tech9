import { COMBAT_RULES } from '../pickups/combat.js';
import { Vector3 } from 'three';
import { sampleIonContact } from '../pickups/ion-contact.js';
import { EQUIPMENT, equipmentById } from '../progression/catalog.js';
import { LANDING_PREVIEWS } from './landing-demonstration.js';
import {
  equipmentDemonstration,
  PREVIEW_TARGET_DISTANCE,
  THRUSTER_COUNTER_TIME,
} from './equipment-demonstration.js';
export { PREVIEW_TARGET_DISTANCE } from './equipment-demonstration.js';
import {
  AEGIS_DURATION,
  AEGIS_BREAK_DURATION,
  AEGIS_RELEASE_DURATION,
  ARC_SHOT_HEIGHT,
  ARC_MUZZLE_HEIGHT,
  ARC_TARGET_HALF_LENGTH,
  ION_WAKE_RADIUS,
  LANCE_SPEED,
  LANCE_LIFETIME,
} from '../pickups/rules.js';

export const PICKUP_PREVIEWS = [
  { id: 'vector', label: 'Vector · catapult' },
  { id: 'aegis', label: 'Aegis · shield' },
  { id: 'aegis-hit', label: 'Aegis · absorb + break' },
  { id: 'repulsor', label: 'Repulsor · charge + pulse' },
  { id: 'arc', label: 'Arc · activate + burst' },
  { id: 'ion', label: 'Ion · incoming wake' },
];

export const DEVICE_PREVIEWS = [
  ...LANDING_PREVIEWS,
  ...PICKUP_PREVIEWS.map((entry) => ({ ...entry, group: 'Road pickups' })),
  ...EQUIPMENT.map(({ id, name, detail }) => ({
    id,
    label: `${name} · ${{ jump: 'launch + landing', injector: 'restore reserve', slipstream: 'close the gap', thrusters: 'burst + counterthrust', lance: 'fire + impact', deflector: 'protect + expire' }[id]}`,
    group: 'Equipped abilities',
    detail,
  })),
  {
    id: 'deflector-hit',
    label: 'Deflector · absorb + break',
    group: 'Equipped abilities',
    detail: 'Protect your ship, then absorb an incoming hit.',
  },
  {
    id: 'fire-contact',
    label: 'Fire · heat + recovery',
    group: 'World contact',
    detail:
      'Fire contact with a red hull pulse, smoke, flames and shared fire sound, followed by cooling.',
  },
];

const quaternion = [0, 0, 0, 1];
const event = (type, kind) => ({ type, payload: { kind } });
const vectorContact = 2.5;
const speed = 400 / 3.6;
const playerPosition = new Vector3();

// Samples of presentation state, never a race, collision world or vehicle
// simulation. Combat timings/speeds come directly from the game's rules.
// Equipped abilities add bounded studio demonstrations. Ion's wake travels
// through the inspection frame. Neither imports a level or physics.
export function pickupPreviewFrame(
  kind,
  time,
  previous = -1,
  target = false,
  shielded = false,
  reducedMotion = false,
) {
  const breakShield = kind === 'aegis-hit' || kind === 'deflector-hit';
  if (breakShield) kind = kind === 'aegis-hit' ? 'aegis' : 'deflector';
  const item = equipmentById(kind);
  const demo = equipmentDemonstration(
    breakShield ? 'deflector-hit' : kind,
    time,
    reducedMotion,
  );
  const events = [];
  const effects = {};
  const combat = { time, emitters: {}, shots: [], flashes: [], wakes: [] };
  const equipment = {
    time,
    slots: item
      ? [
          {
            id: kind,
            remaining: Math.max(0, item.cooldown - time),
            active: Math.max(0, item.duration - time),
          },
        ]
      : [],
    shield: kind === 'deflector' && time < (breakShield ? 1.5 : item.duration),
  };
  let targetShield = shielded;
  const crossed = (at) => previous < at && time >= at;
  function targetHit(at, position, confirmed = true, hitKind = kind) {
    const blocked = confirmed && targetShield;
    if (confirmed) targetShield = false;
    if (crossed(at))
      events.push({
        type: confirmed ? 'combat-confirm' : 'combat-contact',
        payload: {
          kind: hitKind,
          source: 'player',
          target: 'rook',
          shielded: blocked,
          position,
          ...(item?.id === 'lance' ? { equipment: 'lance' } : {}),
        },
      });
    const age = time - at;
    if (age >= 0 && age < 0.55)
      combat.flashes.push({
        kind: blocked ? 'aegis' : hitKind,
        target: 'rook',
        position,
        quaternion,
        age,
        radius: 4,
        ...(item?.id === 'lance' ? { equipment: 'lance' } : {}),
      });
  }
  if (kind !== 'thrusters' && crossed(0))
    events.push(event(item ? 'equipment-activate' : 'pickup-activate', kind));
  let end = 0;
  if (kind === 'thrusters') {
    end = demo.end;
    const slot = equipment.slots[0];
    slot.secondRemaining = 0;
    for (const [at, direction] of [
      [0, -1],
      [THRUSTER_COUNTER_TIME, 1],
    ]) {
      if (time < at) continue;
      slot.remaining = slot.secondRemaining;
      slot.secondRemaining = Math.max(0, item.cooldown - (time - at));
      slot.active =
        time >= at + item.duration ? 0 : item.duration - (time - at);
      slot.direction = slot.active ? direction : 0;
      if (crossed(at))
        events.push({
          type: 'equipment-activate',
          payload: { kind, direction, slot: 0, time: at },
        });
      if (crossed(at + item.duration))
        events.push(event('equipment-expire', kind));
    }
  } else if (item) {
    end = Math.max(Math.max(0.8, item.duration) + 0.3, demo.end);
    if (kind === 'jump' && crossed(44 / 26))
      events.push({
        type: 'jump-transfer',
        payload: { id: 'equipment-jump', outcome: 'landed' },
      });
    if (item.duration > 0 && !breakShield && crossed(item.duration))
      events.push(event('equipment-expire', kind));
    if (kind === 'deflector' && breakShield) {
      equipment.slots[0].active = time < 1.5 ? item.duration - time : 0;
      if (crossed(1.5))
        events.push({
          type: 'equipment-block',
          ...(time > 1.5 ? { age: time - 1.5 } : {}),
          payload: { kind, direction: [0, 0, 1] },
        });
      const distance = PREVIEW_TARGET_DISTANCE - ARC_TARGET_HALF_LENGTH;
      const launch = 1.5 - distance / COMBAT_RULES.arcSpeed;
      if (time >= launch && time < 1.5)
        combat.shots.push({
          position: [
            0,
            ARC_SHOT_HEIGHT,
            PREVIEW_TARGET_DISTANCE - (time - launch) * COMBAT_RULES.arcSpeed,
          ],
          quaternion: [0, 1, 0, 0],
          age: time - launch,
        });
      end = 2.05;
    }
    if (kind === 'lance') {
      const distance = PREVIEW_TARGET_DISTANCE - ARC_TARGET_HALF_LENGTH;
      const travel = target ? distance / LANCE_SPEED : LANCE_LIFETIME;
      if (crossed(0))
        events.push({
          type: 'combat-fire',
          payload: { kind: 'arc', equipment: 'lance' },
        });
      if (time < 0.12)
        combat.flashes.push({
          kind: 'arc',
          type: 'muzzle',
          source: 'player',
          position: [0, ARC_MUZZLE_HEIGHT, 0],
          quaternion,
          age: time,
          radius: 1.5,
          equipment: 'lance',
        });
      if (time < travel)
        combat.shots.push({
          heavy: true,
          position: [0, ARC_SHOT_HEIGHT, time * LANCE_SPEED],
          quaternion,
          age: time,
        });
      if (target)
        targetHit(travel, [0, ARC_SHOT_HEIGHT, distance], true, 'repulsor');
      end = travel + 0.55;
    }
  } else if (kind === 'vector') {
    effects.vectorActive = time < vectorContact;
    if (crossed(vectorContact)) events.push(event('pickup-exit', kind));
    end = vectorContact;
  } else if (kind === 'aegis') {
    const finish = breakShield ? 1.5 : AEGIS_DURATION;
    effects.aegisRemaining = time < finish ? AEGIS_DURATION - time : 0;
    if (crossed(finish)) {
      const tail = event(breakShield ? 'shield-hit' : 'pickup-expire', kind);
      // Preserve the elapsed part of a break or release on a paused seek.
      if (time > finish) tail.age = time - finish;
      events.push(tail);
    }
    end =
      finish + (breakShield ? AEGIS_BREAK_DURATION : AEGIS_RELEASE_DURATION);
  } else if (kind === 'repulsor') {
    if (time < COMBAT_RULES.pulseDelay)
      combat.emitters.player = { kind, elapsed: time };
    const age = time - COMBAT_RULES.pulseDelay;
    if (age >= 0 && age < 0.55)
      combat.flashes.push({
        kind,
        position: [0, 0, 0],
        quaternion,
        age,
        radius: COMBAT_RULES.pulseRadius,
      });
    if (crossed(COMBAT_RULES.pulseDelay))
      events.push(event('combat-fire', kind), event('pickup-expire', kind));
    if (target)
      targetHit(COMBAT_RULES.pulseDelay, [0, 0, PREVIEW_TARGET_DISTANCE]);
    end = COMBAT_RULES.pulseDelay + 0.55;
  } else if (kind === 'arc') {
    let shots = 0;
    let lastHit = -Infinity;
    const hitDistance = PREVIEW_TARGET_DISTANCE - ARC_TARGET_HALF_LENGTH;
    const travelTime = target
      ? hitDistance / COMBAT_RULES.arcSpeed
      : COMBAT_RULES.arcLifetime;
    for (let index = 0; index < 3; index++) {
      const at = COMBAT_RULES.arcDelay + index * COMBAT_RULES.arcInterval;
      const age = time - at;
      if (crossed(at)) events.push(event('combat-fire', kind));
      if (age < 0) continue;
      shots++;
      if (age < 0.12)
        combat.flashes.push({
          kind,
          type: 'muzzle',
          source: 'player',
          position: [0, ARC_MUZZLE_HEIGHT, 0],
          quaternion,
          age,
          radius: 1.5,
        });
      if (age < travelTime)
        combat.shots.push({
          position: [0, ARC_SHOT_HEIGHT, age * COMBAT_RULES.arcSpeed],
          quaternion,
          age,
        });
      // Every contact gets a visual pulse; damage/confirmation still follows
      // the game's shared hit grace.
      const hitAt = at + travelTime;
      if (target) {
        const confirmed = hitAt - lastHit >= COMBAT_RULES.hitGrace;
        targetHit(hitAt, [0, ARC_SHOT_HEIGHT, hitDistance], confirmed);
        if (confirmed) lastHit = hitAt;
      }
    }
    if (shots < 3) combat.emitters.player = { kind, elapsed: time, shots };
    const last = COMBAT_RULES.arcDelay + 2 * COMBAT_RULES.arcInterval;
    if (crossed(last)) events.push(event('pickup-expire', kind));
    end = last + travelTime + (target ? 0.55 : 0);
  } else if (kind === 'ion') {
    const { wakeDuration, wakeLifetime, wakeInterval } = COMBAT_RULES;
    const origin = target ? PREVIEW_TARGET_DISTANCE : 0;
    const source = target ? 'rook' : 'player';
    const count = Math.floor(Math.min(time, wakeDuration) / wakeInterval);
    if (time < wakeDuration)
      combat.emitters[source] = {
        kind,
        elapsed: time,
        burst: 0,
        tail: [0, 0, origin - 5 - (time - count * wakeInterval) * speed],
      };
    for (let index = 1; index <= count; index++) {
      const age = time - index * wakeInterval;
      if (age >= wakeLifetime) continue;
      combat.wakes.push({
        age,
        burst: 0,
        source,
        quaternion,
        a: [0, 0, origin - 5 - (age + wakeInterval) * speed],
        b: [0, 0, origin - 5 - age * speed],
      });
    }
    if (target) {
      // First contact with the leading hull, at the real preview speed.
      // A wake burst can hit each racer only once, even after a shield breaks.
      const hitAt = Math.max(
        wakeInterval,
        (origin - 5 - ION_WAKE_RADIUS) / speed,
      );
      effects.aegisRemaining = shielded && time < hitAt ? AEGIS_DURATION : 0;
      if (crossed(hitAt)) {
        events.push({
          type: 'combat-hit',
          payload: {
            kind,
            source,
            target: 'player',
            shielded,
            position: [0, 0, ION_WAKE_RADIUS],
          },
        });
        if (shielded)
          events.push({
            type: 'shield-hit',
            payload: { kind: 'aegis', combat: true },
          });
      }
      const age = time - hitAt;
      if (age >= 0 && age < 0.55)
        combat.flashes.push({
          kind: shielded ? 'aegis' : kind,
          target: 'player',
          position: [0, 0, ION_WAKE_RADIUS],
          quaternion,
          age,
          radius: 4,
        });
    }
    if (crossed(wakeDuration)) events.push(event('pickup-expire', kind));
    end = wakeDuration + wakeLifetime;
  }
  return {
    events,
    effects,
    combat,
    equipment,
    demo,
    end,
    ionContact:
      !effects.aegisRemaining &&
      !combat.flashes.some(
        (flash) => flash.target === 'player' && flash.kind === 'aegis',
      )
        ? sampleIonContact(
            combat.wakes,
            playerPosition,
            'player',
            COMBAT_RULES.wakeLifetime,
          )
        : 0,
    beds: {
      vector: !!effects.vectorActive,
      ion: Object.values(combat.emitters).some(
        (emitter) => emitter.kind === 'ion',
      ),
    },
  };
}
