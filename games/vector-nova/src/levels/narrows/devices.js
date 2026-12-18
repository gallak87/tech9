import { createDeviceLayout } from '../../pickups/layout.js';
export function createDevices(track) {
  const m = track.landmarks,
    plan = [];
  for (const [id, distance, side, type] of [
    ['market', 154, 1, 'arc'],
    ['galleria', m.arcade + 130, -1, 'ion'],
    ['riser', m.spiral + 235, -1, 'repulsor'],
    ['sky', m.spiral + 960, 1, 'arc'],
    ['roof', m.roofs + 324, -1, 'ion'],
    ['harbour', m.harbour + 85, 1, 'repulsor'],
    ['lantern', m.hook + 282, -1, 'arc'],
    ['temple', m.home + 172, 1, 'ion'],
  ]) {
    for (const shield of [true, false]) {
      const kind = shield ? 'aegis' : type;
      plan.push({
        id: id + '-' + kind,
        type: kind,
        label: kind + ' lane',
        distance: distance - (shield ? 62 : 0),
        lateral: side * (shield ? -9 : 9),
        width: 7,
        length: 10,
      });
    }
  }
  for (const [id, distance] of [
    ['mall', m.arcade + 268],
    ['crest', m.roofs - 115],
    ['launch', m.leap - 73],
    ['finish', track.length - 254],
  ]) {
    plan.push({
      id: id + '-vector',
      type: 'vector',
      label: 'Vector strip',
      distance,
      lateral: 0,
      width: 22,
      length: 54,
      signalScale: 0.55,
      lowChevronSpacing: 8,
      lowChevronWidth: 1.7,
    });
  }
  return createDeviceLayout(track, plan).sort(
    (a, b) => a.distance - b.distance,
  );
}
