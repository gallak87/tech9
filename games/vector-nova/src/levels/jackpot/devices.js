import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const m = track.landmarks;
  const hardware = [];
  for (const [id, distance, type, side] of [
    ['parade', m.parade + 168, 'arc', 1],
    ['fountain', m.parade + 618, 'repulsor', -1],
    ['sidewinder', m.slalom + 136, 'ion', 1],
    ['double-down', m.casino + 161, 'arc', -1],
    ['horseshoe', m.horseshoe + 165, 'repulsor', 1],
    ['vault', m.vault - 170, 'ion', -1],
    ['gardens', m.gardens + 276, 'arc', -1],
    ['encore', m.encore + 163, 'repulsor', 1],
  ]) {
    for (const shield of [true, false]) {
      const kind = shield ? 'aegis' : type;
      hardware.push({
        id: id + '-' + kind,
        type: kind,
        label: kind + ' lane',
        distance: distance - (shield ? 66 : 0),
        lateral: side * (shield ? -9 : 9),
        width: 7,
        length: 10,
      });
    }
  }
  for (const [id, distance] of [
    ...track.jumps.map((j) => [j.id, j.takeoff - 95]),
    ['roll', m.barrel + 135],
    ['lobby', m.horseshoe - 198],
    ['home', track.length - 231],
  ])
    hardware.push({
      id: id + '-vector',
      type: 'vector',
      label: 'Vector strip',
      distance,
      lateral: 0,
      width: 22,
      length: 52,
      signalScale: 0.5,
      lowChevronSpacing: 8,
      lowChevronWidth: 1.7,
    });
  return createDeviceLayout(track, hardware).sort(
    (a, b) => a.distance - b.distance,
  );
}
