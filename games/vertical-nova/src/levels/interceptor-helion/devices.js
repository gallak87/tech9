import { createHelionSupportShields } from '../helion/devices.js';
import { createInterceptorDevices } from '../interceptor/devices.js';

export function createHelionBreachDevices(track) {
  // Preserve the firing alley behind Wraith on both flat receiving roads.
  // Also leave room for the approach shield preceding every attack.
  const attackExclusions = [
    ...track.pursuitPath.intervals.map(({ start, end }) => ({
      start,
      end: end + 70,
    })),
    {
      start: track.wallRide.start - 60,
      end: track.wallRide.end + 75,
    },
    ...track.thermalZones
      .filter(({ kind }) => ['flare', 'furnace', 'eclipse'].includes(kind))
      .map(({ start, end }) => ({ start: start - 40, end: end + 75 })),
  ];
  return createInterceptorDevices(track, {
    prefix: 'helion-breach',
    supportDevices: createHelionSupportShields(),
    attackExclusions,
  });
}
