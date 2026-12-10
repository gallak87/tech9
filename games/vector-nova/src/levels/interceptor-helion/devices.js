import { createHelionSupportShields } from '../helion/devices.js';
import { createInterceptorDevices } from '../interceptor/devices.js';

export function createHelionBreachDevices(track) {
  const attackExclusions = [
    ...track.jumps.map((jump) => ({
      start: jump.takeoff - 60,
      end: jump.recovery + 30,
    })),
    {
      start: track.wallRide.start - 60,
      end: track.wallRide.end + 45,
    },
  ];
  return createInterceptorDevices(track, {
    prefix: 'helion-breach',
    supportDevices: createHelionSupportShields(track),
    attackExclusions,
  });
}
