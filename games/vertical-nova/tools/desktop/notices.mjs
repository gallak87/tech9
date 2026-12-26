import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const fontNoticeFiles = ['barlow-condensed.txt', 'saira.txt'];

// Preserve package-relative links and original metadata, without shipping source
// code, editable Blender projects, or another copy of the runtime art.
const WORLDKIT_NOTICES = [
  'NOTICE.md',
  'modules/living-forest/assets/provenance.json',
  'modules/living-forest/art/sapling/README.md',
  'modules/living-forest/art/ancient-oak/README.md',
  'modules/living-forest/assets/sky-provenance.json',
  'modules/living-forest/art/ancient-oak/ancient-oak-v1.json',
  'modules/living-forest/art/ancient-oak/bark-source/asset.json',
  'modules/living-forest/art/ancient-oak/bark-source/prompt.txt',
  'modules/landscape/THREE-LICENSE.txt',
  'modules/landscape/assets/runtime/ASSETS.md',
  'modules/landscape/assets/runtime/textures/SOURCES.md',
  'modules/landscape/assets/art/sources/manifest.json',
  'modules/landscape/assets/art/asset-report.json',
  'modules/pond-water/THREE-LICENSE.txt',
  'modules/pond-water/assets/LICENSE.md',
  'modules/weather/NOTICE.md',
  'modules/industrial/assets/provenance.json',
  'modules/industrial/assets/enamel-provenance.json',
  'modules/industrial/assets/sky/provenance.json',
  'modules/industrial/assets/sky/prompt-v1.txt',
  'modules/volcanic/art/PROVENANCE.md',
  'modules/volcanic/art/SKY_PROVENANCE.md',
  'modules/volcanic/art/asset-manifest-v7.json',
  'modules/volcanic/art/ceramic/provenance.json',
  'modules/volcanic/art/reference/prompt.txt',
  'modules/volcanic/art/sky-prompt-v2.txt',
  'modules/volcanic/art/basalt-prompt-v1.txt',
];

export async function copyWorldkitNotices(notices, { levels }) {
  if (!levels.includes('vesper-forest')) return [];
  const packageRoot = dirname(
    fileURLToPath(import.meta.resolve('@worldkit/environment/package.json')),
  );
  for (const path of WORLDKIT_NOTICES) {
    const target = resolve(notices, 'worldkit', path);
    await mkdir(dirname(target), { recursive: true });
    await cp(resolve(packageRoot, path), target);
  }
  return WORLDKIT_NOTICES.map((path) => `worldkit/${path}`);
}
