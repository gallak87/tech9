import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, getVehiclePace } from '../../physics/index.js';
import { getRacerControl } from '../../race/ai-driver.js';
import { vehicleHandling } from '../../ships/catalog.js';
import { createNarrowsTrack } from './track/model.js';

const track = createNarrowsTrack();
const { cut, spiral, leap } = track.landmarks;

test('Hard carries upgraded cruise through Rail Cut, Sky Coil and Harbour Leap', () => {
  const state = {
    ...createVehicleState('kestrel'),
    enhancements: { speed: 3, handling: 3 },
  };
  const pace = getVehiclePace(state.shipId, track.pace, vehicleHandling(state));
  for (const distance of [cut + 75, spiral + 700, track.length + leap - 18]) {
    const drive = (speed, energy = 100, difficulty = 'hard') =>
      getRacerControl({ ...state, distance, speed, energy }, track, {
        difficulty,
      });
    const cruise = drive(pace.cruiseSpeed);
    assert.equal(cruise.throttle, 1);
    assert.equal(cruise.brake, 0);
    assert.equal(cruise.boost, true);
    assert.equal(drive(pace.cruiseSpeed, 0).boost, false);
    assert.ok(drive(pace.boostSpeed).brake > 0);
    for (const difficulty of ['easy', 'medium'])
      assert.ok(drive(pace.cruiseSpeed, 100, difficulty).brake > 0);
  }
});
