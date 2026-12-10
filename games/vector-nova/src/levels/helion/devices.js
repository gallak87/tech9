import { createDeviceLayout } from '../../pickups/layout.js';

function thermalZone(track, id) {
  return track.thermalZones.find((entry) => entry.id === id);
}

function zoneMidpoint(track, id) {
  const { start, end } = thermalZone(track, id);
  return (start + end) / 2;
}

function aegis(id, distance, lateral) {
  return {
    id: `${id}-aegis`,
    type: 'aegis',
    distance,
    lateral,
    width: 8,
    length: 8,
    label: `${id} Aegis`,
  };
}

export function createHelionSupportShields(track) {
  return [
    aegis('shield-wall', thermalZone(track, 'wall-shade').start - 20, -4),
    aegis('exchange', zoneMidpoint(track, 'cooling-umbrae'), 4),
    aegis('coronal', thermalZone(track, 'prominence-sweep').start - 40, 4),
    aegis('afterglow', thermalZone(track, 'afterglow-sweep').end + 45, -4),
  ];
}

// Cooling shelves feed fast furnace crossings, with shields for heat and combat.
export function createDevices(track) {
  const vectors = [
    ['dock', 100],
    ['wall-exit', zoneMidpoint(track, 'cooling-wall-exit')],
    ['return', zoneMidpoint(track, 'cooling-return')],
  ];
  const supportShields = createHelionSupportShields(track);
  supportShields.find(({ id }) => id === 'afterglow-aegis').lateral = -7;
  const shields = [
    ...supportShields,
    aegis('dock', 144, 7),
    aegis('umbrae', 2200, -7),
    aegis('coronal-chase', thermalZone(track, 'prominence-sweep').end + 9, 7),
  ];
  // Keep both vaults and the changing wall-ride bank free of attack gates.
  // Ion starts after the Prominence sweep on the long Coronal chase, with
  // shields before it and at Afterglow. The following Arc waits out that wake.
  const combat = [
    ['dock-arc', 'arc', 180, -6],
    ['exchange-repulsor', 'repulsor', 2280, 6],
    ['coronal-ion', 'ion', 3550, -6],
    ['afterglow-arc', 'arc', 4400, 6],
  ].map(([id, type, distance, lateral]) => ({
    id,
    type,
    distance,
    lateral,
    width: 5,
    length: 10,
    label: id.replaceAll('-', ' '),
  }));
  const plan = [
    ...vectors.map(([id, distance]) => ({
      id: `${id}-vector`,
      type: 'vector',
      distance,
      lateral: 0,
      width: 14,
      length: 48,
      label: `${id} Vector`,
    })),
    ...shields,
    ...combat,
  ];
  return createDeviceLayout(
    track,
    plan.sort((a, b) => a.distance - b.distance),
  );
}
