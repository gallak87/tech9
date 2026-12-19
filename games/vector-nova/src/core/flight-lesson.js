// The same layout feeds presentation, player physics and AI. Never mutate a
// level's shared plan or change its Quick Race version.
export function heatDevices(devices, preset) {
  if (preset === 'training')
    return devices.map((d) =>
      d.id === 'rise-aegis' ? { ...d, lateral: 2, width: 14 } : d,
    );
  if (preset === 'noncombat')
    return devices.filter((d) => ['vector', 'aegis'].includes(d.type));
  return devices;
}

// Countdown, pause, menus and the hidden tab don't spend the reading budget.
// Each cue has a single window, even if the pilot stops or misses the gate.
export function flightLesson(gate, display) {
  let shieldDone, slipDone, cue, elapsed;
  function close() {
    if (cue === 'shield') shieldDone = true;
    if (cue === 'slipstream') slipDone = true;
    cue = null;
    elapsed = 0;
    display(null);
  }
  function reset() {
    close();
    shieldDone = !gate;
    slipDone = false;
  }
  reset();
  return {
    reset,
    hide: () => display(null),
    event({ type, payload }) {
      if (type === 'pickup-activate' && payload.deviceId === gate?.id) {
        shieldDone = true;
        if (cue === 'shield') close();
      }
      if (type === 'equipment-activate' && payload.kind === 'slipstream') {
        slipDone = true;
        if (cue === 'slipstream') close();
      }
    },
    update(seconds, distance, hasTarget) {
      if (!shieldDone && distance >= gate.distance) {
        shieldDone = true;
        if (cue === 'shield') close();
      }
      if (!shieldDone && distance >= gate.distance - 105) cue = 'shield';
      if (!slipDone && distance >= (gate?.distance ?? 245) + 55) {
        if (distance > 1250 || (cue && !hasTarget())) {
          slipDone = true;
          if (cue) close();
        } else if (!cue && hasTarget()) cue = 'slipstream';
      }
      if (!cue) return 1;
      elapsed += seconds;
      if (elapsed >= 2.8) {
        close();
        return 1;
      }
      display(cue);
      return 0.32;
    },
  };
}
