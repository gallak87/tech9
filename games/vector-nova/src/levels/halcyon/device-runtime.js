import { createDeviceRuntime } from '../../pickups/runtime.js';
import { createCircuitTransfer } from '../circuit-transfer.js';
import {
  createHalcyonDevices,
  HALCYON_DEVICE_SCENARIOS,
  HALCYON_TRACK_ID,
} from './devices.js';

export function createHalcyonSimulationRuntime(context) {
  const { track, presentation = null } = context;
  if (track.id !== HALCYON_TRACK_ID)
    throw new Error('Halcyon devices require the exact Halcyon track');
  return createDeviceRuntime({
    track,
    devices: createHalcyonDevices(track),
    motion: track.jumps ? createCircuitTransfer(context) : undefined,
    presentation,
    scenarios: HALCYON_DEVICE_SCENARIOS,
  });
}
