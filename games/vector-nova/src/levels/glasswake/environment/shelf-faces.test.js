import { iceKitURL } from '@worldkit/environment/ice';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readModelFile } from '../../../../tools/level-model-files.mjs';
import { createGlasswakeTrack } from '../track/model.js';
import { createGlasswakeEnvironment } from './index.js';

test('fractures stay on the splitting faces and snow follows the same release after a seek', async (t) => {
  const bytes = await readModelFile(new URL(iceKitURL));
  const track = createGlasswakeTrack();
  const env = createGlasswakeEnvironment({
    track,
    loadAsset: () =>
      new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        '',
      ),
  });
  t.after(() => env.dispose());
  await env.ready;
  const { group } = env;
  const opening = group.getObjectByName('Glasswake / opening sheet fracture');
  const seams = group.getObjectsByProperty('name', 'Propagating fracture seam');
  assert.equal(seams.length, 8);
  const shot = (distance, openingShelf, quality = 'high') => {
    env.update({
      state: { distance },
      motion: { openingShelf },
      settings: { quality },
    });
    group.updateMatrixWorld(true);
  };
  const checkFit = (seam, face) => {
    assert.ok(seam.material.visible);
    assert.ok(seam.matrixWorld.equals(face.matrixWorld));
    assert.equal(
      seam.geometry.attributes.position,
      face.geometry.attributes.position,
    );
  };
  const roof = group.getObjectByName(
    'Glasswake / progressively fractured opening sheet',
  );
  shot(350, 0.81);
  checkFit(opening, roof.children[0]);
  const near = group.getObjectByName('Glasswake / opening sheet powder');
  const far = group.getObjectByName('Glasswake / calving ice powder');
  assert.ok(near.visible && !far.visible);
  const distance = track.jumps[1].takeoff + 80;
  shot(distance, 3.4);
  assert.ok(far.visible && !near.visible);
  for (const seam of seams) checkFit(seam, seam.parent.children[0]);
  const phase = far.material.uniforms.separation.value;
  const count = far.geometry.instanceCount;
  assert.ok(phase > 0 && phase < 1);
  shot(0, null);
  assert.ok(!near.visible && !far.visible);
  shot(distance, 3.4, 'low');
  assert.ok(far.geometry.instanceCount < count);
  const chips = far.children[0];
  assert.equal(chips.geometry.instanceCount, far.geometry.instanceCount);
  assert.equal(chips.material.uniforms.separation.value, phase);
  assert.equal(far.material.uniforms.separation.value, phase);
});
