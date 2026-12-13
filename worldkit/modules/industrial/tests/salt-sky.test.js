import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import {
  createBasinSkyMaterial,
  saltSkyURL,
} from '@worldkit/environment/industrial';

test('the basin sky retains the original image, generation prompt and dimensions', async () => {
  const record = new URL('../assets/sky/provenance.json', import.meta.url);
  const manifest = JSON.parse(await readFile(record, 'utf8'));
  assert.equal(new URL(manifest.runtimeAsset, record).href, saltSkyURL);
  const image = await readFile(new URL(saltSkyURL));
  assert.equal(image.readUInt32BE(0), 0x89504e47);
  assert.equal(image.readUInt32BE(16), manifest.width);
  assert.equal(image.readUInt32BE(20), manifest.height);
  assert.equal(image.length, manifest.bytes);
  assert.equal(
    createHash('sha256').update(image).digest('hex'),
    manifest.sha256,
  );
  assert.match(
    await readFile(new URL(manifest.exactPrompt, record), 'utf8'),
    /panorama/i,
  );
});

test('salt-basin sky borrows its texture with explicit longitude alignment', () => {
  const texture = new T.Texture();
  let released = false;
  texture.addEventListener('dispose', () => {
    released = true;
  });
  const material = createBasinSkyMaterial({ texture, yaw: 0.34 });
  assert.equal(material.side, T.BackSide);
  assert.equal(material.depthWrite, false);
  assert.equal(material.uniforms.cloudSky.value, texture);
  assert.equal(material.uniforms.panoramaYaw.value, 0.34);
  material.dispose();
  assert.equal(released, false);
  texture.dispose();
});
