import * as T from 'three';
import { createHelionCeramicMaps } from '../../helion/track/ceramic-maps.js';
import { assetURL } from '../../../assets/url.js';

// The licensed dense-mineral substrate is shared with Helion, at its recorded
// 4.4 × 2.2 m scale. Worldspire owns decoded maps and its own coating/joint finish.
export function createWorldspireFinish(renderer, ceramic, mineral) {
  const substrate = createHelionCeramicMaps(renderer, ceramic);
  let disposed = false;
  let mineralMap;
  const ready = Promise.all([
    substrate.ready,
    renderer
      ? new T.TextureLoader()
          .loadAsync(assetURL('assets/levels/worldspire/mineral-v2.png'))
          .then((texture) => {
            if (disposed) {
              texture.dispose();
              return;
            }
            mineralMap = texture;
            texture.colorSpace = T.SRGBColorSpace;
            texture.wrapS = texture.wrapT = T.RepeatWrapping;
            texture.repeat.set(1 / 8, 1 / 12);
            texture.anisotropy = Math.min(
              8,
              renderer.capabilities.getMaxAnisotropy(),
            );
            for (const m of mineral) {
              m.map = texture;
              m.bumpMap = texture;
              m.bumpScale = 0.055;
              m.needsUpdate = true;
            }
          })
      : Promise.resolve(),
  ]).catch((cause) => {
    throw new Error(
      'The Worldspire road finish could not load. Reload to try again.',
      { cause },
    );
  });
  return {
    ready,
    dispose() {
      if (disposed) return;
      disposed = true;
      substrate.dispose();
      mineralMap?.dispose();
    },
  };
}
export function setMetreUV(geometry, profileOffsets) {
  const road = geometry.getAttribute('roadCoord');
  if (!road) return;
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  const sweep = geometry.userData.sweep;
  let face = 0,
    faceStart = 0;
  for (let i = 0; i < road.count; i++) {
    let rowWidth = sweep?.columns[face] ?? 2;
    while (sweep && i >= faceStart + sweep.rows * rowWidth) {
      faceStart += sweep.rows * rowWidth;
      rowWidth = sweep.columns[++face];
    }
    const first = i - ((i - faceStart) % rowWidth);
    const last = first + rowWidth - 1;
    const width = Math.hypot(
      position.getX(last) - position.getX(first),
      position.getY(last) - position.getY(first),
      position.getZ(last) - position.getZ(first),
    );
    const offset = profileOffsets?.[face] ?? road.getY(first);
    uv.setXY(i, offset + uv.getX(i) * width, road.getX(i));
  }
  uv.needsUpdate = true;
}
