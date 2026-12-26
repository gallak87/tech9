import { readFile } from 'node:fs/promises';

/** Exercise the actual public GLB loader in Node without browser image loading. */
export function allowWorldkitAssetReads(t) {
  // The compact fern and grass GLB has embedded PNG/JPEG maps. Exercise
  // GLTFLoader's bitmap and blob lifecycle without a browser image decoder.
  if (!globalThis.self) {
    globalThis.self = globalThis;
    t.after(() => delete globalThis.self);
  }
  if (!globalThis.createImageBitmap) {
    globalThis.createImageBitmap = async () => ({ close() {} });
    t.after(() => delete globalThis.createImageBitmap);
  }
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (request, options) => {
    let url = typeof request === 'string' ? request : request.url;
    if (url === '/assets/levels/vesper-forest/understory.glb.gz')
      url = new URL('../../../../public' + url, import.meta.url).href;
    if (!url.startsWith('file:')) return fetch(request, options);
    const bytes = await readFile(new URL(url));
    return new Response(bytes, {
      headers: { 'Content-Length': String(bytes.byteLength) },
    });
  });
  if (!globalThis.ProgressEvent) {
    globalThis.ProgressEvent = class ProgressEvent {
      constructor(type, values) {
        this.type = type;
        Object.assign(this, values);
      }
    };
    t.after(() => delete globalThis.ProgressEvent);
  }
}
