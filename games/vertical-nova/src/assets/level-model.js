import { LoaderUtils } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function fetchModelBytes(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Could not load model ${url}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (!url.endsWith('.gz')) return bytes;
  // HTTP Content-Encoding may already have decoded the gzip payload.
  const signature = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (signature[0] !== 0x1f || signature[1] !== 0x8b) return bytes;
  const decoded = new Response(bytes).body.pipeThrough(
    new DecompressionStream('gzip'),
    { signal },
  );
  return new Response(decoded).arrayBuffer();
}

export async function loadLevelModel(url, loader = new GLTFLoader(), signal) {
  if (!url.endsWith('.gz')) return loader.loadAsync(url);
  const bytes = await fetchModelBytes(url, signal);
  signal?.throwIfAborted();
  return loader.parseAsync(bytes, LoaderUtils.extractUrlBase(url));
}
