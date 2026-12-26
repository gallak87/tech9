import { Group } from 'three';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { disposeScene } from '../batch.js';
import { costaNoise } from '../grain.js';
import { ferryX } from '../bridges.js';
import { costaLand } from './land.js';
import { coastline } from './coast.js';
import { signalFort } from './fort.js';
import { gardens } from './gardens.js';
import { viaducts, wayfinding } from './bridges.js';
import { createTown } from './town/index.js';
import { createMarina } from './marina/index.js';

export function createRiviera({ track, shape }) {
  const group = new Group();
  if (shape)
    return {
      group,
      dispose() {
        group.clear();
      },
    };
  group.name = 'Costa Aurea / Gulf of the Sun';
  const land = costaLand(track),
    grain = costaNoise();
  const water = coastline(group, track, grain);
  const town = createTown({ track, land }),
    marina = createMarina({ track, land });
  group.add(town.group, marina.group);
  signalFort(group, town.material);
  const updateGardens = gardens(group, track, land, grain, town.material);
  viaducts(group, track);
  const breeze = wayfinding(group, track);
  const districts = town.group.children;
  for (const block of districts) block.geometry.computeBoundingBox();
  const ambient = createAmbientClock();
  const stations = track.bridges.map((j) => track.sample(j.takeoff).position.x);
  function update(frame) {
    const { time = 0, settings } = frame;
    const reducedMotion = settings?.reducedMotion;
    const seconds = ambient(frame);
    if (frame.camera) {
      const eye = frame.camera.position;
      updateGardens(eye);
      for (const block of districts) {
        const d = block.geometry.boundingBox.distanceToPoint(eye);
        block.visible = d < 3150;
        block.castShadow = d < 450;
      }
    }
    breeze.value = reducedMotion ? 0 : seconds * 3.3;
    water.update(frame, reducedMotion ? 0 : seconds);
    const crossings = track.bridges.map((j, i) => ferryX(j, stations[i], time));
    marina.update({ time: seconds, crossings, reducedMotion });
  }
  update({ time: 0, mode: 'title' });
  fadeSunShadowEdges(group);
  return {
    group,
    update,
    dispose() {
      water.dispose();
      disposeScene(group);
      grain.dispose();
    },
  };
}
