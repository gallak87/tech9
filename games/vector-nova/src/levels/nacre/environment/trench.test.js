import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLevel3Track } from '../track/model.js';
import { createNacreEnvironment } from './index.js';
import { nacreSupportSprayAnchors } from './marine-weather.js';
import {
  NACRE_WAVE_HEIGHT_BOUND,
  NACRE_WAVE_HORIZONTAL_BOUND,
} from './ocean-waves.js';

test('Nacre keeps the ceiling, light shafts and sea contacts aligned on both grids', () => {
  const track = createLevel3Track();
  const env = createNacreEnvironment(track);
  const scene = new T.Scene();
  const ocean = env.children.find(
    (mesh) => mesh.material?.uniforms?.trenchHaze,
  );
  const shafts = env.getObjectByName('Nacre / refracted light in the trench');
  const contacts = nacreSupportSprayAnchors(track);
  const point = new T.Vector3();
  try {
    assert.ok(shafts.renderOrder > ocean.renderOrder);
    for (const quality of ['low', 'high']) {
      env.userData.updateScene(scene, track.sample(2750).position, 12, {
        quality,
      });
      assert.equal(shafts.visible, true);
      assert.equal(shafts.material.uniforms.time.value, 12);
      assert.equal(
        ocean.material.uniforms.trenchDensity.value,
        scene.fog.density,
      );
      assert.equal(
        ocean.material.uniforms.trenchHaze.value.getHex(),
        scene.fog.color.getHex(),
      );
      const { position, seaContact } = ocean.geometry.attributes;
      assert.equal(seaContact.count, position.count);
      assert.equal(seaContact.normalized, true);
      const peaks = contacts.map(() => 0);
      let longest = 0;
      const index = ocean.geometry.index;
      for (let i = 0; i < position.count; i++) {
        if (seaContact.getX(i) === 0) continue;
        point.fromBufferAttribute(position, i).add(ocean.position);
        contacts.forEach((site, j) => {
          if (point.distanceToSquared(site.position) < 100)
            peaks[j] = Math.max(peaks[j], seaContact.getX(i));
        });
      }
      assert.ok(peaks.length && peaks.every((weight) => weight > 0.85));
      // The early out must be beyond *every* incident triangle, including
      // the coarsest offshore cell and any displacement of its neighbours.
      const other = new T.Vector3();
      for (let i = 0; i < index.count; i += 3) {
        for (let j = 0; j < 3; j++) {
          point.fromBufferAttribute(position, index.getX(i + j));
          other.fromBufferAttribute(position, index.getX(i + ((j + 1) % 3)));
          longest = Math.max(longest, point.distanceToSquared(other));
        }
      }
      assert.ok(
        Number(ocean.material.defines.NACRE_WAVE_GUARD) >=
          Math.sqrt(longest) +
            Math.hypot(NACRE_WAVE_HEIGHT_BOUND, NACRE_WAVE_HORIZONTAL_BOUND),
      );
      env.userData.updateScene(scene, track.sample(2750).position, 14, {
        quality,
        reducedMotion: true,
      });
      assert.equal(shafts.material.uniforms.time.value, 0);
      env.userData.updateScene(scene, track.sample(0).position, 15, {
        quality,
      });
      assert.equal(shafts.visible, false);
    }
  } finally {
    env.userData.dispose();
  }
});
