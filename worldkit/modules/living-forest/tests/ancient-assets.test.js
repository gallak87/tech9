import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import {
  ancientOakURL,
  ancientOakBarkURL,
  ancientOakHeightURL,
  forestSkyURL,
  createAncientOakBark,
  createForestSkyMaterial,
} from '@worldkit/environment/living-forest/ancient-tree';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const metadata = async (path) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('the public ancient oak, coarse bark and night sky match the retained art', async () => {
  const oak = await metadata('../art/ancient-oak/ancient-oak-v1.json');
  const bytes = await readFile(new URL(ancientOakURL));
  assert.equal(bytes.length, oak.glbBytes);
  assert.equal(digest(bytes), oak.glbSHA256);
  for (const [file, hash] of [
    ['shape.json', oak.shapeSHA256],
    ['canopy.json', oak.canopyRecipeSHA256],
    ['build_old_growth.py', oak.oldGrowthSHA256],
  ]) {
    assert.equal(
      digest(
        await readFile(new URL('../art/ancient-oak/' + file, import.meta.url)),
      ),
      hash,
    );
  }
  const bark = await metadata('../art/ancient-oak/bark-source/asset.json');
  assert.equal(
    digest(
      await readFile(
        new URL(
          '../art/ancient-oak/bark-source/' + bark.source,
          import.meta.url,
        ),
      ),
    ),
    bark.sourceSHA256,
  );
  for (const url of [ancientOakBarkURL, ancientOakHeightURL]) {
    const output = bark.outputs.find(({ file }) => url.endsWith('/' + file));
    const data = await readFile(new URL(url));
    assert.equal(data.length, output.bytes);
    assert.equal(digest(data), output.sha256);
  }
  const sky = await metadata('../assets/sky-provenance.json');
  assert.ok(forestSkyURL.endsWith('/' + sky.file));
  assert.equal(digest(await readFile(new URL(forestSkyURL))), sky.sha256);
});

test('oak bark registers each loaded texture and the cloned palette with its owner', async () => {
  const resources = [];
  const urls = [];
  const wood = new T.MeshStandardMaterial({ color: 0x513b28 });
  const material = await createAncientOakBark({
    wood,
    lifetime: {
      own(resource) {
        resources.push(resource);
        return resource;
      },
    },
    loader: {
      async loadAsync(url) {
        urls.push(url);
        return new T.Texture();
      },
    },
  });
  assert.deepEqual(urls, [ancientOakBarkURL, ancientOakHeightURL]);
  assert.notEqual(material, wood);
  assert.equal(wood.map, null);
  assert.equal(wood.color.getHex(), 0x513b28);
  assert.deepEqual(resources, [material.map, material.bumpMap, material]);
  assert.equal(material.map.colorSpace, T.SRGBColorSpace);
  assert.equal(material.bumpMap.colorSpace, T.NoColorSpace);
  for (const texture of [material.map, material.bumpMap]) {
    assert.equal(texture.wrapS, T.RepeatWrapping);
    assert.equal(texture.wrapT, T.RepeatWrapping);
    assert.deepEqual(texture.repeat.toArray(), [0.125, 0.125]);
  }
  for (const resource of resources) resource.dispose();
  wood.dispose();
});

test('the camera sphere material borrows its panorama', () => {
  const panorama = new T.Texture();
  let released = false;
  panorama.addEventListener('dispose', () => {
    released = true;
  });
  const material = createForestSkyMaterial(panorama);
  assert.equal(material.side, T.BackSide);
  assert.equal(material.depthWrite, false);
  assert.equal(material.uniforms.panorama.value, panorama);
  material.dispose();
  assert.equal(released, false);
  panorama.dispose();
  assert.throws(() => createForestSkyMaterial(), /panorama/);
});
