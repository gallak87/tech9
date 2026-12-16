import * as T from 'three';
import { gameMaterial } from './games/salon.js';
import { roulette } from './games/wheel.js';
import { bumperBanks } from './games/bumpers.js';

export function createGames({ track, settings, marquee: map }) {
  const group = new T.Group();
  group.name = 'Jackpot / house games';

  const clock = { value: 0 };
  const material = gameMaterial(map, clock);
  const turnWheel = roulette({ group, track, material });
  const strike = bumperBanks({ group, track, material, map, clock });
  turnWheel(0);
  return {
    group,
    update(frame, hit) {
      const still = (frame.settings ?? settings)?.reducedMotion;
      clock.value = still ? 0 : (frame.showTime ?? frame.time ?? 0);
      turnWheel(clock.value, frame.state?.distance, still);
      strike(hit, still, frame.camera);
    },
  };
}
