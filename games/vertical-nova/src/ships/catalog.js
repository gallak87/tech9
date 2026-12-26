import { upgradedHandling } from '../progression/catalog.js';
import { tunedHandling } from './tuning.js';
// Asset-free fleet identity and deterministic handling. Reserve is displayed
// as a percentage; endurance is expressed through drain/recharge rates.
const baseline = {
  cruiseSpeed: 112,
  boostSpeed: 157,
  thrust: 42,
  boostThrust: 59,
  braking: 83,
  turn: 1,
  response: 1,
  grip: 1,
  boostDrain: 21,
  recharge: 5.5,
};
const ship = (
  id,
  name,
  role,
  description,
  design,
  tuning,
  liveryAccent,
  plumeWidth = 1,
  { version = 1 } = {},
) =>
  Object.freeze({
    id,
    name,
    role,
    description,
    design,
    version,
    plumeWidth,
    liveryAccent,
    exhausts: id === 'needle' ? ['Exhaust_C'] : ['Exhaust_L', 'Exhaust_R'],
    asset: `assets/ships/${id}/${id}.glb`,
    handling: Object.freeze({ ...baseline, ...tuning }),
  });

export const SHIPS = Object.freeze([
  ship(
    'kestrel',
    'Kestrel',
    'Balanced',
    'The original all-rounder. Predictable turn-in, balanced speed and braking.',
    'Split prow / swept ceramic chassis',
    {},
    0xff674f,
  ),
  ...(import.meta.env?.VN_EDITION === 'demo'
    ? []
    : [
        ship(
          'shrike',
          'Shrike',
          'Acceleration',
          'Launches hard and quickly regains speed out of corners, with steady steering.',
          'Crescent wings / compact central prow',
          {
            cruiseSpeed: 109,
            boostSpeed: 152,
            thrust: 52,
            boostThrust: 68,
            braking: 90,
            turn: 1.08,
            response: 1.12,
            grip: 1.12,
          },
          0x40e3dc,
          0.82,
          { version: 2 },
        ),
        ship(
          'bastion',
          'Bastion',
          'Endurance',
          'Planted and deliberate. Slower to accelerate and turn, with a longer boost reserve.',
          'Slim catamaran / twin chisel prows',
          {
            cruiseSpeed: 106,
            boostSpeed: 151,
            thrust: 35,
            boostThrust: 52,
            braking: 77,
            turn: 0.78,
            response: 0.78,
            grip: 1.2,
            boostDrain: 15.5,
          },
          0xffaf59,
          1.22,
        ),
        ship(
          'needle',
          'Needle',
          'Speed',
          'The fastest in a straight line. Brake early and commit to each corner.',
          'Spear fuselage / single core engine',
          {
            cruiseSpeed: 126,
            boostSpeed: 173,
            thrust: 40,
            boostThrust: 60,
            braking: 65,
            turn: 0.88,
            response: 0.92,
            grip: 0.92,
            boostDrain: 25,
          },
          0xbc80ff,
          1.65,
        ),
      ]),
]);

export function getShip(id) {
  return SHIPS.find((entry) => entry.id === id) ?? SHIPS[0];
}

export function loadShipSelection(storage = null, initialId) {
  try {
    return getShip(storage?.getItem('vertical-nova.ship') ?? initialId);
  } catch {
    return getShip(initialId);
  }
}

export function saveShipSelection(id, storage = null) {
  try {
    storage?.setItem('vertical-nova.ship', getShip(id).id);
  } catch {
    /* The current session still works without storage. */
  }
}

// Session bonuses never mutate the chassis catalog. Stock trials omit them;
// rivals can carry the same earned ranks at their declared difficulty scale.
export function vehicleHandling(state) {
  const base = upgradedHandling(
    getShip(state.shipId).handling,
    state.enhancements,
    state.enhancementScale ?? 1,
  );
  return tunedHandling(base, state.tuning);
}
