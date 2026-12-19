import { saltSkyURL } from '../src/industrial.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { LANDSCAPE_ASSETS, FOREST_MATERIAL_ASSETS } from '../src/forest.js';
import {
  livingForestBarkURL,
  livingForestLeafURL,
} from '../src/living-forest.js';
import { iceKitURL, glacierSurfaceURL, auroraSkyURL } from '../src/ice.js';
import {
  calderaKitURL,
  basaltURL,
  ashSkyURL,
  ceramicURLs,
} from '../src/volcanic.js';
import { saplingForestURL } from '../src/living-forest-sapling.js';
import {
  ancientOakURL,
  ancientOakBarkURL,
  ancientOakHeightURL,
  forestSkyURL,
} from '../src/living-forest-ancient-tree.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const scratch = await mkdtemp(path.join(tmpdir(), 'worldkit-package-'));
try {
  const packed = JSON.parse(
    execFileSync(
      'npm',
      [
        'pack',
        '--json',
        '--ignore-scripts',
        '--pack-destination',
        scratch,
        '--cache',
        path.join(scratch, 'cache'),
      ],
      { cwd: root, encoding: 'utf8' },
    ),
  )[0];
  const paths = new Set(packed.files.map((file) => file.path));
  assert.ok(
    ![...paths].some((name) =>
      /^(games|baselines|scaffolds|tools|schemas)\//.test(name),
    ),
    'Legacy applications and orchestration do not ship',
  );
  const manifest = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8'),
  );
  for (const entry of Object.values(manifest.exports))
    assert.ok(paths.has(entry.slice(2)), entry);
  const biomeAssets = [
    ancientOakURL,
    ancientOakBarkURL,
    ancientOakHeightURL,
    forestSkyURL,
    iceKitURL,
    glacierSurfaceURL,
    auroraSkyURL,
    calderaKitURL,
    basaltURL,
    saltSkyURL,
    ashSkyURL,
    ...Object.values(ceramicURLs),
  ];
  const urls = [
    ...biomeAssets,
    livingForestBarkURL,
    livingForestLeafURL,
    saplingForestURL,
    ...Object.values(LANDSCAPE_ASSETS),
    ...Object.values(FOREST_MATERIAL_ASSETS),
  ];
  for (const url of urls)
    assert.ok(paths.has(path.relative(root, fileURLToPath(url))), url);
  for (const notice of [
    'NOTICE.md',
    'modules/landscape/assets/runtime/ASSETS.md',
    'modules/landscape/assets/runtime/textures/SOURCES.md',
    'modules/landscape/assets/art/asset-report.json',
    'modules/landscape/assets/art/sources/manifest.json',
    'modules/pond-water/THREE-LICENSE.txt',
    'modules/pond-water/assets/LICENSE.md',
    'modules/weather/NOTICE.md',
    'modules/industrial/assets/sky/provenance.json',
    'modules/industrial/assets/sky/prompt-v1.txt',
    'modules/comet/README.md',
    'modules/ice/art/PROVENANCE.md',
    'modules/ice/art/asset-manifest-v5.json',
    'modules/volcanic/art/PROVENANCE.md',
    'modules/volcanic/art/SKY_PROVENANCE.md',
    'modules/volcanic/art/reference/prompt.txt',
    'modules/volcanic/art/asset-manifest-v7.json',
    'modules/volcanic/art/ceramic/provenance.json',
    'modules/living-forest/assets/provenance.json',
    'modules/living-forest/art/sapling/README.md',
    'modules/living-forest/art/sapling/settings.json',
    'modules/living-forest/art/sapling/variants.json',
    'modules/living-forest/art/sapling/build_sapling.py',
    'modules/living-forest/art/sapling/foliage.py',
    'modules/living-forest/art/sapling/asset.json',
    'modules/living-forest/art/ancient-oak/README.md',
    'modules/living-forest/art/ancient-oak/build_ancient_oak.py',
    'modules/living-forest/art/ancient-oak/build_canopy.py',
    'modules/living-forest/art/ancient-oak/build_old_growth.py',
    'modules/living-forest/art/ancient-oak/shape.json',
    'modules/living-forest/art/ancient-oak/canopy.json',
    'modules/living-forest/assets/sky-provenance.json',
    'modules/living-forest/art/ancient-oak/ancient-oak-v1.json',
    'modules/living-forest/art/ancient-oak/bark-source/asset.json',
    'modules/living-forest/art/ancient-oak/bark-source/prompt.txt',
  ])
    assert.ok(paths.has(notice), notice);
  assert.ok(
    ![...paths].some((name) => /\.blend(?:\d+)?$/.test(name)),
    'Blender working scenes stay repository-only',
  );

  const consumer = path.join(scratch, 'consumer');
  const installed = path.join(consumer, 'node_modules/@worldkit/environment');
  await mkdir(installed, { recursive: true });
  execFileSync('tar', [
    '-xzf',
    path.join(scratch, packed.filename),
    '--strip-components=1',
    '-C',
    installed,
  ]);
  const threeRoot = path.dirname(fileURLToPath(import.meta.resolve('three')));
  await symlink(
    path.dirname(threeRoot),
    path.join(consumer, 'node_modules/three'),
    'dir',
  );
  await writeFile(
    path.join(consumer, 'package.json'),
    JSON.stringify({ type: 'module', private: true }),
  );
  await writeFile(
    path.join(consumer, 'index.html'),
    '<!doctype html><script type="module" src="/main.js"></script>',
  );
  await writeFile(
    path.join(consumer, 'main.js'),
    `
    import * as comet from '@worldkit/environment/comet';
    import * as basilica from '@worldkit/environment/basilica';
    import * as habitat from '@worldkit/environment/habitat';
    import * as industrial from '@worldkit/environment/industrial';
    import * as worldkit from '@worldkit/environment';
    import * as forest from '@worldkit/environment/forest';
    import * as landscape from '@worldkit/environment/landscape';
    import * as ocean from '@worldkit/environment/ocean';
    import * as water from '@worldkit/environment/water';
    import * as weather from '@worldkit/environment/weather';
    import * as ice from '@worldkit/environment/ice';
    import * as volcanic from '@worldkit/environment/volcanic';
    import * as ancientTree from '@worldkit/environment/living-forest/ancient-tree';
    window.worldkitConsumer = { comet, basilica, habitat, industrial, ancientTree, worldkit, forest, landscape, ocean, water, weather, ice, volcanic };
  `,
  );
  const result = await build({
    root: consumer,
    configFile: false,
    logLevel: 'error',
    base: '/worldkit-consumer/',
    resolve: { dedupe: ['three'] },
    build: { write: false, assetsInlineLimit: 0 },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap(
    (item) => item.output,
  );
  const assets = outputs.filter((output) => output.type === 'asset');
  for (const url of biomeAssets) {
    const bytes = await readFile(new URL(url));
    assert.ok(
      assets.some((asset) => bytes.equals(Buffer.from(asset.source))),
      'Vite emitted ' + url,
    );
  }
  const javascript = outputs
    .filter((output) => output.type === 'chunk')
    .map((output) => output.code)
    .join('\n');
  assert.ok(
    assets.some((asset) => asset.fileName.endsWith('.glb')),
    'Packed GLB emitted by Vite',
  );
  assert.ok(
    assets.filter((asset) => /\.(jpg|png)$/.test(asset.fileName)).length >= 14,
    'Canonical textures emitted',
  );
  assert.ok(
    javascript.includes('/worldkit-consumer/assets/'),
    'Non-root deploy base applied',
  );
  assert.ok(
    !javascript.includes('file:///'),
    'No filesystem URL in browser bundle',
  );
  assert.ok(
    !javascript.includes('../modules/landscape/assets/'),
    'No unresolved source asset URL',
  );
  // Forest kit and procedural orbital hulls ship just the bark and kit assets.
  // Neither forest scenery nor industrial basin panoramas belong in this build.
  await writeFile(
    path.join(consumer, 'main.js'),
    `
    import { BARK_MATERIAL_ASSETS, loadForestKit, prepareForestParts, disposeForestKit } from '@worldkit/environment/forest/kit';
    import { bindOrbitalHull, beveledBoxGeometry } from '@worldkit/environment/industrial/orbital';
    window.worldkitOrbitalConsumer = { bindOrbitalHull, beveledBoxGeometry };
    window.worldkitForestConsumer = { BARK_MATERIAL_ASSETS, loadForestKit, prepareForestParts, disposeForestKit };
  `,
  );
  const narrow = await build({
    root: consumer,
    configFile: false,
    logLevel: 'error',
    base: '/worldkit-consumer/',
    resolve: { dedupe: ['three'] },
    build: { write: false, assetsInlineLimit: 0 },
  });
  const narrowOutputs = (Array.isArray(narrow) ? narrow : [narrow]).flatMap(
    (item) => item.output,
  );
  const narrowArt = narrowOutputs.filter(
    (item) => item.type === 'asset' && /\.(jpg|png|glb)$/.test(item.fileName),
  );
  assert.equal(
    narrowArt.length,
    4,
    `Bark/kit consumer emitted unnecessary assets: ${narrowArt.map((item) => item.fileName).join(', ')}`,
  );
  assert.ok(
    narrowArt.every((item) => /bark_brown_02_|forest-kit-/.test(item.fileName)),
  );
  await writeFile(
    path.join(consumer, 'main.js'),
    `
    import {livingForestBarkURL, livingForestLeafURL, createLivingForestKit, createLivingHollow} from '@worldkit/environment/living-forest';
    window.livingForestConsumer = {livingForestBarkURL, livingForestLeafURL, createLivingForestKit, createLivingHollow};
  `,
  );
  const living = await build({
    root: consumer,
    configFile: false,
    logLevel: 'error',
    base: '/worldkit-consumer/',
    resolve: { dedupe: ['three'] },
    build: { write: false, assetsInlineLimit: 0 },
  });
  const livingOutputs = (Array.isArray(living) ? living : [living]).flatMap(
    (item) => item.output,
  );
  const livingArt = livingOutputs.filter(
    (item) => item.type === 'asset' && /\.(jpg|png|glb)$/.test(item.fileName),
  );
  assert.equal(
    livingArt.length,
    2,
    'The base Living Forest entry emits only shared bark and foliage',
  );
  assert.ok(
    livingArt.some((item) =>
      /silver-bark-color-v1-.*\.png$/.test(item.fileName),
    ),
  );
  assert.ok(
    livingArt.some((item) => /leaf-spray-v1-.*\.png$/.test(item.fileName)),
  );
  assert.ok(
    livingOutputs.some(
      (item) =>
        item.type === 'chunk' &&
        item.code.includes('/worldkit-consumer/assets/silver-bark-color-v1-'),
    ),
  );
  await writeFile(
    path.join(consumer, 'main.js'),
    `
    import {loadSaplingForestKit, saplingForestURL} from '@worldkit/environment/living-forest/sapling';
    window.saplingForestConsumer = {loadSaplingForestKit, saplingForestURL};
  `,
  );
  const sapling = await build({
    root: consumer,
    configFile: false,
    logLevel: 'error',
    base: '/worldkit-consumer/',
    resolve: { dedupe: ['three'] },
    build: { write: false, assetsInlineLimit: 0 },
  });
  const saplingOutputs = (Array.isArray(sapling) ? sapling : [sapling]).flatMap(
    (item) => item.output,
  );
  const saplingArt = saplingOutputs.filter(
    (item) => item.type === 'asset' && /\.(jpg|png|glb)$/.test(item.fileName),
  );
  assert.equal(
    saplingArt.length,
    1,
    'Sapling forest borrows consumer textures',
  );
  assert.match(saplingArt[0].fileName, /sapling-forest-v1-.*\.glb$/);
  assert.ok(
    saplingOutputs.some(
      (item) =>
        item.type === 'chunk' &&
        item.code.includes('/worldkit-consumer/assets/sapling-forest-v1-'),
    ),
    'Sapling forest URL uses the non-root deployment base',
  );
  console.log(
    `Worldkit packed-consumer build passed: ${paths.size} package files, ${assets.length} emitted assets; all exports resolved.`,
  );
} finally {
  await rm(scratch, { recursive: true, force: true });
}
