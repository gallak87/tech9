import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import {
  ashSkyURL,
  basaltURL,
  calderaKitURL,
  ceramicURLs,
} from '@worldkit/environment/volcanic';

test('the caldera export retains the authored kit nodes and its two separate PNGs', async () => {
  const manifest = new URL('../art/asset-manifest-v7.json', import.meta.url);
  const record = JSON.parse(await readFile(manifest, 'utf8'));
  assert.equal(new URL(record.runtimeAsset, manifest).href, calderaKitURL);
  const packed = await readFile(new URL(calderaKitURL));
  assert.equal(packed.length, record.runtimeBytes);
  const glb = gunzipSync(packed);
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  const gltf = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  const nodes = new Set(gltf.nodes.map((node) => node.name));
  for (const name of record.modules) assert.ok(nodes.has(name), name);
  for (const url of [ashSkyURL, basaltURL]) {
    const bytes = await readFile(new URL(url));
    assert.equal(bytes.readUInt32BE(0), 0x89504e47);
  }
});

test('ceramic sources and exported channels match the CC0 provenance checksums', async () => {
  const manifest = new URL('../art/ceramic/provenance.json', import.meta.url);
  const record = JSON.parse(await readFile(manifest, 'utf8'));
  assert.equal(record.license, 'CC0-1.0');
  async function check(url, expected) {
    const bytes = await readFile(url);
    const hash = createHash('sha256').update(bytes).digest('hex');
    assert.equal(hash, expected.sha256, expected.file);
  }
  for (const source of record.sources)
    await check(new URL(source.file, manifest), source);
  for (const [channel, url] of Object.entries(ceramicURLs)) {
    const runtime = record.runtime.find(
      (item) => item.file === channel + '.ktx2',
    );
    assert.ok(runtime, channel);
    await check(new URL(url), runtime);
  }
});
