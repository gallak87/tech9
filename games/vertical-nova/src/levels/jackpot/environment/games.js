import * as T from 'three';
import { gameMaterial } from './games/salon.js';
import { roulette } from './games/wheel.js';
import { bumperBanks } from './games/bumpers.js';

export function createGames({ track, marquee: map }) {
  const group = new T.Group();
  group.name = 'Jackpot / house games';

  const clock = { value: 0 };
  const material = gameMaterial(map, clock);
  const turnWheel = roulette({ group, track, material });
  const strike = bumperBanks({ group, track, material, map, clock });
  turnWheel(0, 0, false);
  return {
    group,
    update(frame, hit) {
      clock.value = frame.showTime;
      turnWheel(clock.value, frame.distance, frame.reducedMotion);
      strike(hit, frame.reducedMotion, frame.camera);
    },
  };
}
