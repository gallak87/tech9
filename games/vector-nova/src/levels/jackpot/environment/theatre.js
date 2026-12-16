import * as T from 'three';
import { foundations } from './foundations.js';
import { gameMaterial } from './games/salon.js';
import {
  cabinet,
  install,
  V,
  brass,
  bronze,
  black,
  gold,
  honey,
  red,
  ice,
} from './theatre/cabinet.js';
import { cage, footing, crossbeam } from './theatre/structure.js';
import { arch, bay, arcade } from './theatre/marquee.js';
import { portal, card, crown, dialBase } from './theatre/vault.js';

function pier() {
  const c = cabinet();
  c.panel(black, 0, 0, 0, 1, 1, 1);
  for (const side of [-1, 1]) {
    c.panel(bronze, 0.47 * side, 0, 0, 0.19, 1, 1.08);
    c.panel(gold, 0.568 * side, 0, 0, 0.012, 1, 0.24);
  }
  for (const y of [-0.45, 0.43]) {
    c.panel(black, 0, y, 0, 1.48, 0.1, 1.45);
    c.panel(brass, 0, y, 0, 1.52, 0.02, 1.52);
  }
  return c.assemble('Jackpot / viaduct piers');
}
function buttress() {
  const c = cabinet();
  c.panel(black, 0, 0, 0, 1, 1, 1);
  for (const sign of [-1, 1]) {
    c.panel(brass, 0.41 * sign, 0, -0.496, 0.135, 0.93, 0.11);
    c.panel(honey, 0.41 * sign, 0, -0.56, 0.059, 0.78, 0.035);
    c.panel(red, sign * 0.505, 0, 0, 0.028, 1, 0.53);
  }
  for (const y of [-0.44, 0.44]) {
    c.panel(bronze, 0, y, 0, 1.22, 0.12, 1.16);
    c.panel(ice, 0, y, 0, 1.23, 0.027, 1.17);
  }
  return c.assemble('Jackpot / receiving arch foundations');
}

function lintel() {
  const c = cabinet();
  c.panel(black, 0, 0, 0, 1, 1, 1);
  for (const y of [-0.38, 0.39]) {
    c.panel(brass, 0, y, 0, 1.01, 0.16, 1.04);
    c.panel(ice, 0, y, -0.527, 1, 0.08, 0.039);
  }
  for (let i = -3; i <= 3; i++) {
    c.panel(red, i * 0.14, 0, -0.517, 0.131, 0.54, 0.075);
    c.panel(honey, i * 0.14, 0, -0.559, 0.08, 0.11, 0.018);
  }
  return c.assemble('Jackpot / receiving arch crosshead');
}

function pylon(catchDeck) {
  const c = cabinet(),
    light = catchDeck ? ice : honey;
  c.panel(red, 0, 0, 0, 1, 1, 1);
  for (const s of [-1, 1]) {
    c.panel(brass, s * 0.43, 0, 0, 0.13, 1, 1.03);
    c.panel(light, s * 0.511, 0, 0, 0.03, 0.76, 0.6);
  }
  c.panel(light, 0, 0.04, -0.509, 0.58, 0.74, 0.024);
  for (const y of [-0.36, 0.36, 0.46]) {
    c.panel(black, 0, y, 0, 1.08, 0.075, 1.08);
    c.panel(light, 0, y, 0, 1.11, 0.037, 1.11);
  }
  c.panel(light, 0, 0.501, 0, 0.86, 0.007, 0.88);
  return c.assemble(
    catchDeck ? 'Jackpot / catch lights' : 'Jackpot / launch lights',
  );
}

export const archStations = [28, 81, 2350, 2610, 4700, 5460, 8786, 8990];

export function createTheatre({ track, marquee }) {
  const group = new T.Group(),
    time = { value: 0 };
  group.name = 'Jackpot / casino architecture';
  const material = gameMaterial(marquee, time);
  const { place, build } = install(group, material);
  const pose = (s) => {
    const { position, quaternion } = track.sample(s);
    return new T.Matrix4().compose(position, quaternion, V(1, 1, 1));
  };
  const translation = (x, y, z = 0) => new T.Matrix4().makeTranslation(x, y, z);
  const tilt = (a) => new T.Matrix4().makeRotationZ(a);
  for (const { kind, matrix } of foundations(track)) {
    const buildSupport =
      { pier, buttress, lintel }[kind] ?? (() => pylon(kind === 'catch'));
    place(kind, buildSupport, matrix);
  }
  place('crown', crown, translation(1100, 0, -500));
  for (const s of archStations) {
    place('arch', arch, pose(s));
    place('crossbeam', crossbeam, pose(s));
  }
  for (const [start, end] of [
    [2402, 2580],
    [4765, 5410],
    [8820, 8970],
  ]) {
    for (let s = start; s < end; s += 74) {
      place('arcade', arcade, pose(s));
      place('crossbeam', crossbeam, pose(s));
    }
  }
  // The inside opens over the wheel, then again at the horseshoe fountain.
  for (const [start, end, sign] of [
    [29, 343, -1],
    [24, 78, 1],
    [2356, 2610, -1],
    [4700, 5460, 1],
    [8776, 8988, 1],
    [8776, 8988, -1],
  ]) {
    const count = Math.ceil((end - start) / 17.6),
      step = (end - start) / count;
    for (let i = 0; i < count; i++) {
      const s = start + (i + 0.5) * step;
      const f = track.sample(s),
        x = sign * 25.6;
      const scale = ((1 - f.curvature * x) * step) / 17.65;
      const m = pose(s)
        .multiply(translation(x, 0))
        .multiply(new T.Matrix4().makeRotationY((sign * Math.PI) / 2))
        .scale(V(scale, 1, 1));
      place('bay' + (i % 4), () => bay(i % 4), m);
      place('footing', footing, m);
    }
  }

  for (const [start, end, vault] of [
    [3155, 3880, false],
    [5520, 6323, true],
  ]) {
    const interval = vault ? 68 : 46;
    const last = start + interval * Math.floor((end - start) / interval);
    place(
      'ties' + start,
      () => cage(track, start, last, vault),
      new T.Matrix4(),
    );
    for (let s = start, i = 0; s < end; s += interval, i++) {
      const base = pose(s).multiply(translation(0, 3.2));
      place('coupling', dialBase, base);
      const dial = vault ? 'Vault' : 'Flush';
      const oriented = base.clone().multiply(tilt(i * 0.114));
      place(dial, () => portal(vault), oriented);
      if (!vault) {
        for (const sign of [-1, 1]) {
          // Stagger the cards between the cage ties. A continuous
          // rotation would run the diagonal beams through the suits.
          const angle = 0.44 * Math.sin(i * 0.61) + sign * Math.PI * 0.5;
          const face = (i + (sign + 1)) % 4;
          place(
            'card' + face,
            () => card(face),
            base
              .clone()
              .multiply(tilt(angle))
              .multiply(translation(0, 32, -3.4)),
          );
        }
      }
    }
  }

  build();
  return {
    group,
    update(frame) {
      time.value = frame.showTime;
      // Keep distant silhouettes, drop the small carvings deep in fog.
      for (const mesh of group.children) {
        const { center, radius } = mesh.boundingSphere;
        mesh.visible =
          !frame.camera ||
          frame.reviewing ||
          center.distanceToSquared(frame.camera.position) <
            (radius + 1360) ** 2;
      }
    },
  };
}
