import { equipmentById, MAX_EQUIPMENT_SLOTS } from '../progression/catalog.js';
const copy = (value) => structuredClone(value);
export function createEquipmentSystem({
  motion,
  combat,
  actorId = 'player',
  tuning = {},
}) {
  for (const [id, rule] of Object.entries(tuning)) {
    if (
      !equipmentById(id) ||
      !rule ||
      Object.keys(rule).some(
        (key) => !['cooldown', 'autoRepeat'].includes(key),
      ) ||
      (rule.cooldown !== undefined &&
        (!Number.isFinite(rule.cooldown) ||
          rule.cooldown < 0.15 ||
          rule.cooldown > 120)) ||
      (rule.autoRepeat !== undefined && typeof rule.autoRepeat !== 'boolean')
    )
      throw new Error('Invalid issued equipment tuning.');
  }
  const itemFor = (id) => {
    const item = equipmentById(id);
    return item ? { ...item, ...tuning[id] } : null;
  };
  let slots = [],
    held = Array(MAX_EQUIPMENT_SLOTS).fill(false),
    time = 0,
    shield = false;
  // Internal borrowed scalar view: AI decisions never clone slot snapshots.
  const readiness = {
    time: 0,
    readyMask: 0,
    heldMask: 0,
    activeMask: 0,
    shield: false,
    shieldRemaining: 0,
    thrustersRemaining: 0,
    thrustersDirection: 0,
    slipstreamRemaining: 0,
  };
  function reset({ reason, state } = {}) {
    if (['recover', 'manual-recover'].includes(reason)) {
      for (const slot of slots) {
        if (!slot) continue;
        slot.active = 0;
        if (slot.id === 'thrusters') slot.direction = 0;
      }
      shield = false;
      held = Array(MAX_EQUIPMENT_SLOTS).fill(false);
      return;
    }
    slots = (state?.equipment ?? []).slice(0, MAX_EQUIPMENT_SLOTS).map((id) =>
      equipmentById(id)
        ? {
            id,
            ...(tuning[id] ? { cooldown: itemFor(id).cooldown } : {}),
            remaining: 0,
            active: 0,
            ...(id === 'thrusters' ? { secondRemaining: 0, direction: 0 } : {}),
          }
        : null,
    );
    held = Array(MAX_EQUIPMENT_SLOTS).fill(false);
    time = 0;
    shield = false;
  }
  // Presentation reads between simulation ticks, after combat clears its touched set.
  function blockedReason(id, state) {
    if (id === 'injector' && state.energy >= 100) return 'Full';
    if (id === 'slipstream' && !combat?.draftTarget(actorId, false))
      return 'No target';
    if (id === 'lance' && !combat?.canFireLance(actorId)) return 'Land';
    if (id === 'jump' && !motion.jump) return 'Unavailable';
    if (id === 'thrusters' && !motion.lateralThrust) return 'Unavailable';
    return '';
  }
  function activate(slot, state, input) {
    const item = itemFor(slot.id);
    if (slot.remaining > 0) return false;
    if (slot.id === 'jump') {
      const burst = slots.find((entry) => entry?.id === 'thrusters');
      if (!motion.jump?.(state, burst?.direction ?? 0)) return false;
    }
    if (slot.id === 'injector') {
      if (state.energy >= 100) return false;
      state.energy = Math.min(100, state.energy + 45);
    }
    if (slot?.id === 'slipstream' && !combat?.draftTarget(actorId))
      return false;
    if (slot.id === 'lance' && !combat?.fireLance(actorId)) return false;
    if (slot.id === 'deflector') shield = true;
    if (slot.id === 'thrusters') {
      const impulse = motion.lateralThrust?.(
        state,
        input.equipmentSteer ?? input.steer ?? 0,
      );
      if (!impulse) return false;
      slot.direction = Math.sign(impulse);
      // Keep the two independent timers ordered. The first is always time
      // until the next usable charge, including when both are recharging.
      slot.remaining = slot.secondRemaining;
      slot.secondRemaining = item.cooldown;
    } else slot.remaining = item.cooldown;
    slot.active = item.duration;
    return true;
  }
  function fire(i, state, input, events) {
    const slot = slots[i];
    if (!activate(slot, state, input)) return;
    events.push({
      type: 'equipment-activate',
      payload: {
        kind: slot.id,
        slot: i,
        time,
        ...(slot.direction ? { direction: slot.direction } : {}),
      },
    });
  }
  return {
    reset,
    hud(state) {
      return {
        time,
        shield,
        held: [...held],
        slots: slots.map(
          (slot) =>
            slot && {
              ...slot,
              autoRepeat: !!tuning[slot.id]?.autoRepeat,
              blocked: slot.remaining > 0 ? '' : blockedReason(slot.id, state),
            },
        ),
      };
    },
    onCooldown(id) {
      return slots.some((slot) => slot?.id === id && slot.remaining > 0);
    },
    readiness() {
      readiness.time = time;
      readiness.readyMask = readiness.heldMask = readiness.activeMask = 0;
      readiness.shield = shield;
      readiness.shieldRemaining = readiness.slipstreamRemaining = 0;
      readiness.thrustersRemaining = readiness.thrustersDirection = 0;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (!slot) continue;
        if (slot.remaining <= 0) readiness.readyMask |= 1 << i;
        if (held[i]) readiness.heldMask |= 1 << i;
        if (slot.active > 0) readiness.activeMask |= 1 << i;
        if (slot.id === 'deflector' && shield)
          readiness.shieldRemaining = slot.active;
        if (slot.id === 'thrusters') {
          readiness.thrustersRemaining = slot.active;
          readiness.thrustersDirection = slot.direction;
        }
        if (slot.id === 'slipstream')
          readiness.slipstreamRemaining = slot.active;
      }
      return readiness;
    },
    beforeStep(state, input, dt, { enabled = true } = {}) {
      time += dt;
      const events = [];
      let burst = -1;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (!slot) {
          held[i] = false;
          continue;
        }
        const wasActive = slot.active > 0;
        slot.remaining = Math.max(0, slot.remaining - dt);
        slot.active = Math.max(0, slot.active - dt);
        if (slot.id === 'thrusters') {
          slot.secondRemaining = Math.max(0, slot.secondRemaining - dt);
          if (!slot.active) slot.direction = 0;
        }
        if (wasActive && slot.active === 0)
          events.push({ type: 'equipment-expire', payload: { kind: slot.id } });
        if (slot.id === 'deflector' && !slot.active) shield = false;
        const pressed = enabled && !!input?.[`equipment${i + 1}`];
        if (pressed && (!held[i] || itemFor(slot.id).autoRepeat)) {
          // Resolve Jump before a simultaneous burst in either slot order.
          if (slot.id === 'thrusters') burst = i;
          else fire(i, state, input, events);
        }
        held[i] = pressed;
      }
      if (burst >= 0) fire(burst, state, input, events);
      const modifiers = {};
      for (const slot of slots) {
        if (!slot?.active) continue;
        if (slot.id === 'slipstream') modifiers.slipstream = true;
        if (slot.id === 'thrusters') modifiers.thrustDirection = slot.direction;
      }
      return { events, modifiers };
    },
    absorbHit() {
      if (!shield) return false;
      shield = false;
      const slot = slots.find((entry) => entry?.id === 'deflector');
      if (slot) slot.active = 0;
      return true;
    },
    snapshot: () => ({
      version: 1,
      time,
      slots: copy(slots),
      held: [...held],
      shield,
    }),
    restore(data) {
      if (
        !data ||
        data.version !== 1 ||
        !Number.isFinite(data.time) ||
        data.time < 0 ||
        !Array.isArray(data.slots) ||
        data.slots.length > MAX_EQUIPMENT_SLOTS ||
        data.slots.some(
          (slot) =>
            slot !== null &&
            (!equipmentById(slot.id) ||
              !Number.isFinite(slot.remaining) ||
              slot.remaining < 0 ||
              slot.remaining > itemFor(slot.id).cooldown ||
              (slot.id === 'thrusters' &&
                (!Number.isFinite(slot.secondRemaining) ||
                  slot.secondRemaining < slot.remaining ||
                  slot.secondRemaining > itemFor(slot.id).cooldown ||
                  (slot.active
                    ? ![-1, 1].includes(slot.direction)
                    : slot.direction !== 0))) ||
              (slot.cooldown !== undefined &&
                slot.cooldown !== itemFor(slot.id).cooldown) ||
              !Number.isFinite(slot.active) ||
              slot.active < 0 ||
              slot.active > equipmentById(slot.id).duration),
        ) ||
        !Array.isArray(data.held) ||
        ![2, MAX_EQUIPMENT_SLOTS].includes(data.held.length) ||
        data.held.length < data.slots.length ||
        data.held.some((v) => typeof v !== 'boolean') ||
        typeof data.shield !== 'boolean'
      )
        throw new Error('Invalid equipment replay state.');
      ({ time, slots, held, shield } = copy(data));
      held = Array.from(
        { length: MAX_EQUIPMENT_SLOTS },
        (_, i) => held[i] ?? false,
      );
    },
  };
}
