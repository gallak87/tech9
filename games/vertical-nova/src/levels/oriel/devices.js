import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const { corkscrew, ceiling } = track.landmarks;
  const [terrace, sunline] = track.jumps;
  const waterside = track.sections.find((s) => s.id === 'waterside');
  const plan = [
    ['departure', 'vector', 120, 0, 42, 15],
    ['terrace-launch', 'vector', terrace.takeoff - 100, 0, 46, 15],
    ['sunline-launch', 'vector', sunline.takeoff - 110, 0, 48, 15],
    ['waterside', 'vector', waterside.start + 210, 0, 42, 15],
    // Both Arcs feed the open side of the next planter. Keep the full
    // diagonal before the narrowing, and give the roll a clear exit.
    ['promenade', 'aegis', 270, 9, 10, 9],
    ['promenade', 'arc', 510, -9, 10, 9],
    ['gardens', 'aegis', corkscrew.end + 130, -9, 10, 9],
    ['gardens', 'ion', corkscrew.end + 350, 9, 10, 9],
    ['borough', 'aegis', ceiling.s - 495, 9, 10, 9],
    ['borough', 'repulsor', ceiling.s - 245, -9, 10, 9],
    ['orchard', 'aegis', sunline.recovery + 90, 9, 10, 9],
    ['orchard', 'arc', sunline.recovery + 335, -9, 10, 9],
  ].map(([id, type, distance, lateral, length, width]) => ({
    id: `oriel-${id}-${type}`,
    type,
    distance,
    lateral,
    length,
    width,
    ...(type === 'vector'
      ? { lowChevronSpacing: 8, lowChevronWidth: 0.98 }
      : {}),
    label: `${id} ${type}`,
  }));
  return createDeviceLayout(track, plan).sort(
    (a, b) => a.distance - b.distance,
  );
}
