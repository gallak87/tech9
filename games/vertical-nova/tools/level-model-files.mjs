import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';

export async function readModelFile(path) {
  const bytes = await readFile(path);
  return String(path).endsWith('.gz') ? gunzipSync(bytes) : bytes;
}

export function mockLevelModelFetch(t, packageURLs = []) {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (packageURLs.includes(url))
      return new Response(await readFile(new URL(url)));
    const path = new URL(url, 'https://fixtures.invalid').pathname;
    assert.match(
      path,
      /^\/assets\/(?:levels|editor)\/[a-zA-Z0-9_./-]+\.glb\.gz$/,
    );
    assert(!path.includes('..'));
    return new Response(
      await readFile(new URL(`../public${path}`, import.meta.url)),
    );
  });
}
