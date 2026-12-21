import { createDeviceLayout } from '../../pickups/layout.js';

function vector(id, distance) {
  return {
    id: id + '-vector',
    label: id + ' Vector',
    type: 'vector',
    distance,
    lateral: 0,
    width: 15,
    length: 54,
  };
}

function pair(id, type, shield, attack, lateral) {
  return [
    {
      id: id + '-aegis',
      label: id + ' Aegis',
      type: 'aegis',
      distance: shield,
      lateral,
      width: 7,
      length: 8,
    },
    {
      id: id + '-' + type,
      label: id + ' ' + type,
      type,
      distance: attack,
      lateral: -lateral,
      width: 5,
      length: 10,
    },
  ];
}

// Leave both receivers and the full travelling ridge and dive free of gates.
export function createDevices(track) {
  return createDeviceLayout(track, [
    vector('anchorage', 70),
    ...pair('survey', 'arc', 232, 464, 7),
    ...pair('ribshadow', 'ion', 1700, 1990, -7),
    vector('spine-one', 3675),
    ...pair('atlas', 'repulsor', 4830, 5090, 7),
    vector('spine-two', 5470),
    ...pair('sandfall', 'arc', 10055, 10320, -7),
    vector('home', 11360),
  ]);
}
