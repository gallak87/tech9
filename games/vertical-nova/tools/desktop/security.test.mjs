import { prairieURL } from '@worldkit/environment/prairie';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { saltSkyURL } from '@worldkit/environment/industrial';
import {
  ancientOakURL,
  ancientOakBarkURL,
  ancientOakHeightURL,
  forestSkyURL,
} from '@worldkit/environment/living-forest/ancient-tree';
import {
  calderaKitURL,
  basaltURL,
  ashSkyURL,
  ceramicURLs,
} from '@worldkit/environment/volcanic';
import {
  editionPolicy,
  includePublic,
  forbiddenModules,
  verifyWorldkitBiomeAssets,
} from './policy.mjs';
import { menuIntent } from '../../src/input/menu-gamepad.js';
import { musicTracks } from '../../src/audio/tracks.js';
import {
  DEMO_CUP_TRACKS,
  DEMO_DEFAULT_LEVEL,
  DEMO_KIT_ICONS,
} from '../../src/progression/edition.js';
const { resourcePath, forbiddenArguments, trustedSender, CSP } = createRequire(
  import.meta.url,
)('../../desktop/security.cjs');

test('demo ships Asterion for the exhibition and opens Quick Race on Jackpot', () => {
  assert.equal(DEMO_DEFAULT_LEVEL, 'jackpot');
  assert.deepEqual(DEMO_CUP_TRACKS, ['nacre', 'jackpot']);
  assert.deepEqual(editionPolicy('demo').levels, [
    'orbital',
    'nacre',
    'jackpot',
  ]);
  assert.deepEqual(editionPolicy('demo').ships, ['kestrel']);
  for (const path of [
    'assets/menu/orbital.webp',
    'assets/levels/orbital/asterion-surface.webp',
    'assets/levels/orbital/deck/color.ktx2',
    'assets/menu/jackpot.webp',
    'assets/menu/nacre.webp',
    'assets/levels/nacre/nacre-storm-sky-v1.png',
    'assets/levels/nacre/leviathan/nacre-leviathan-v2.glb.gz',
    ...musicTracks.map(({ path }) => path),
    'assets/ships/kestrel/kestrel.glb',
    'assets/menu/ships/kestrel.jpg',
    'assets/ships/rivals/rook/rook.glb',
    'assets/ships/decoder/basis_transcoder.wasm',
  ])
    assert(includePublic(path, 'demo'), path);
  for (const path of [
    'assets/ships/needle/needle.glb',
    'assets/menu/ships/needle.png',
    'assets/levels/colossus/colossus-sky-v1.png',
    'assets/music/unused.mp3',
    'assets/levels/helion/thermal-observatory.glb.gz',
    'assets/levels/nightweir/sky-v1.png',
    'assets/menu/previews.json',
    'assets/levels/jackpot/source.blend',
  ])
    assert(!includePublic(path, 'demo'), path);
  for (const map of ['arm', 'color', 'normal']) {
    const path = 'assets/track/asphalt/' + map + '.ktx2';
    assert(includePublic(path, 'full'), path);
    assert(!includePublic(path, 'demo'), path);
  }
  assert.throws(() => editionPolicy('unlocked'));
});
test('full packages every original and bonus course without exposing bonus content in the demo', () => {
  assert.equal(editionPolicy('full').levels.length, 31);
  for (const id of [
    'ravel',
    'nomad',
    'oriel',
    'tornado',
    'costa',
    'momiji',
    'alpine',
    'narrows',
  ]) {
    assert.equal(editionPolicy('full').levels.includes(id), true);
    assert.equal(includePublic(`assets/menu/${id}.webp`, 'full'), true);
    assert.equal(
      includePublic(`assets/menu/${id}.webp`, 'demo'),
      ['momiji', 'alpine', 'narrows'].includes(id),
    );
    assert.equal(editionPolicy('demo').levels.includes(id), false);
    assert.equal(includePublic(`assets/levels/${id}/world.glb`, 'full'), true);
    assert.equal(includePublic(`assets/levels/${id}/world.glb`, 'demo'), false);
  }
});
test('large track previews ship only for the playable levels in each edition', () => {
  for (const edition of ['demo', 'full']) {
    const playable = new Set(editionPolicy(edition).levels);
    for (const id of [...editionPolicy('full').levels, 'unlisted']) {
      const path = `assets/menu/hero/${id}.webp`;
      assert.equal(includePublic(path, edition), playable.has(id), path);
    }
  }
});
test('Workshop assets ship in full only, with registered runtime files', () => {
  for (const path of [
    'assets/editor/environments/oriel-civic-gardens-v1.webp',
    'assets/editor/environments/worldspire-mineral-spires-v1.webp',
    'assets/editor/nightweir/nightweir-editor-kit.glb',
    'assets/editor/surfaces/rock-boulder-normal-1k.jpg',
  ]) {
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), false, path);
  }
  for (const path of [
    'assets/editor/environments/oriel-civic-gardens-v1.json',
    'assets/editor/environments/worldspire-scratch.webp',
    'assets/editor/glasswake/glacier-kit.glb',
  ])
    assert.equal(includePublic(path, 'full'), false, path);
});
test('the full policy includes all nine sequential mode courses and their runtime stills, while the demo excludes them', () => {
  const expected = [
    'zephyr-skywell',
    'freestyle-oriel',
    'freestyle-ravel',
    'eliminator-glasswake',
    'eliminator-saffron',
    'eliminator-nomad',
    'interceptor',
    'interceptor-helion',
    'interceptor-nightweir',
  ];
  const full = editionPolicy('full');
  assert.equal(new Set(full.levels).size, full.levels.length);
  for (const id of expected) {
    const assetDirectory = id === 'zephyr-skywell' ? 'launchworks' : id;
    assert.equal(full.levels.includes(id), true, id);
    assert.equal(editionPolicy('demo').levels.includes(id), false, id);
    for (const path of [
      `assets/menu/${id}.webp`,
      `assets/levels/${assetDirectory}/runtime.glb`,
      `assets/levels/${assetDirectory}/finish.png`,
    ]) {
      assert.equal(includePublic(path, 'full'), true, path);
      assert.equal(includePublic(path, 'demo'), false, path);
    }
    for (const path of [
      `assets/levels/${id}/source.blend`,
      `assets/levels/${id}/build.py`,
      `assets/levels/${id}/README.md`,
    ])
      assert.equal(includePublic(path, 'full'), false, path);
  }
  assert.equal(includePublic('assets/menu/unlisted.webp', 'full'), false);
  assert.equal(
    includePublic('assets/levels/unlisted/world.glb', 'full'),
    false,
  );
});
test('Worldkit forest, prairie, industrial sky and volcanic assets are emitted once in full and absent in demo regardless of filename', async () => {
  const files = await Promise.all(
    [
      ancientOakBarkURL,
      ancientOakHeightURL,
      forestSkyURL,
      prairieURL,
      saltSkyURL,
      calderaKitURL,
      basaltURL,
      ashSkyURL,
      ceramicURLs.color,
      ceramicURLs.normal,
      ceramicURLs.arm,
    ].map(async (url, i) => ({
      path: `dist/assets/hashed-${i}`,
      sha256: createHash('sha256')
        .update(await readFile(new URL(url)))
        .digest('hex'),
    })),
  );
  await verifyWorldkitBiomeAssets(files, 'full');
  const unusedOak = {
    path: 'dist/assets/unused.glb',
    sha256: createHash('sha256')
      .update(await readFile(new URL(ancientOakURL)))
      .digest('hex'),
  };
  for (const edition of ['demo', 'full'])
    await assert.rejects(
      verifyWorldkitBiomeAssets([unusedOak, ...files], edition),
      /Expected 0 copies of ancient-oak-v1/,
    );
  await verifyWorldkitBiomeAssets([], 'demo');
  await assert.rejects(
    verifyWorldkitBiomeAssets(
      [{ ...files[0], path: 'notices/copy' }, ...files.slice(1)],
      'full',
    ),
    /Expected 1/,
  );
  for (const file of files) {
    await assert.rejects(
      verifyWorldkitBiomeAssets([file], 'demo'),
      /Expected 0/,
    );
    await assert.rejects(
      verifyWorldkitBiomeAssets(
        files.filter((f) => f !== file),
        'full',
      ),
      /Expected 1/,
    );
    await assert.rejects(
      verifyWorldkitBiomeAssets([...files, file], 'full'),
      /Expected 1/,
    );
  }
});
test('mode courses retain their borrowed canonical biome exports without pulling the worlds into the demo', () => {
  for (const path of [
    'assets/levels/launchworks/arrival-beacon.glb.gz',
    'assets/levels/launchworks/veil-spill-lip.glb.gz',
    'assets/levels/zephyr/cathedral-facade.glb.gz',
    'assets/levels/zephyr/zephyr-limestone-v1.png',
    'assets/levels/oriel/oriel-civic-kit.glb.gz',
    'assets/levels/ravel/anchor-fleet.glb.gz',
    'assets/levels/saffron/leviathan-kit.glb.gz',
    'assets/levels/nomad/carrier-kit.glb.gz',
    'assets/levels/colossus/colossus-sky-v1.png',
    'assets/levels/nightweir/sky-v1.png',
    'assets/levels/nightweir/fired-brick-v1.png',
    'assets/levels/nightweir/zinc-roof-v1.png',
    'assets/levels/nightweir/gorge-strata-v1.png',
    'assets/levels/nightweir/damp-scree-v1.png',
    'assets/levels/helion/ceramic/normal.ktx2',
    'assets/levels/shatterline/limestone-v1.png',
    'assets/levels/helion/thermal-observatory.glb.gz',
  ]) {
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), false, path);
  }
});
test('only the four final native finale records and provenance manifest ship in the full edition', () => {
  for (const file of [
    'kestrel.json.gz',
    'shrike.json.gz',
    'bastion.json.gz',
    'needle.json.gz',
    'manifest.json',
  ]) {
    const path = `assets/completion/shatterline-v1/${file}`;
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), false, path);
  }
  for (const file of [
    'kestrel.json',
    'test.json.gz',
    'kestrel.webm',
    'capture.log',
    'source.js',
    '../needle.json.gz',
  ])
    assert.equal(
      includePublic(`assets/completion/shatterline-v1/${file}`, 'full'),
      false,
      file,
    );
  assert.equal(
    includePublic('assets/completion/old/needle.json.gz', 'full'),
    false,
  );
  for (const tool of ['completion-capture', 'capture-completion-runs'])
    assert.equal(
      forbiddenModules.test(`/project/tools/${tool}.mjs`),
      true,
      'offline capture tools never enter the renderer bundle',
    );
  assert.equal(
    forbiddenModules.test('/project/src/frontend/completion-run.js'),
    false,
  );
});
test('custom protocol confines requests to the renderer root', () => {
  const root = resolve('example/dist');
  assert.equal(resourcePath('vn-game://app/', root), root + sep + 'index.html');
  assert.equal(
    resourcePath('vn-game://app/assets/menu/nacre.webp?anything=1', root),
    resolve(root, 'assets/menu/nacre.webp'),
  );
  for (const url of [
    'file:///etc/passwd',
    'https://app/index.html',
    'vn-game://other/index.html',
    'vn-game://user@app/index.html',
    'vn-game://app/%2e%2e%2fmain.cjs',
    'vn-game://app/%5c..%5cmain.cjs',
    'vn-game://app/%00',
    'vn-game://app/%zz',
  ])
    assert.equal(resourcePath(url, root), null, url);
  assert(!CSP.includes("'unsafe-eval'"));
  assert(CSP.includes("connect-src 'self'"));
});

test('the full game ships all five pilot badges and no other badge exports', () => {
  for (const tier of [
    'factory',
    'reserve',
    'independent',
    'tour',
    'champion',
  ]) {
    const path = `assets/menu/badges/${tier}.webp`;
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), false, path);
  }
  assert.equal(includePublic('assets/menu/badges/blank.webp', 'full'), false);
  assert.equal(includePublic('assets/menu/badges/tour.png', 'full'), false);
});

test('only the full edition includes the three Specials emblems', async () => {
  for (const mode of ['freestyle', 'eliminator', 'interceptor']) {
    const path = `assets/menu/specials/${mode}.svg`;
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), false, path);
    const svg = await readFile(
      new URL('../../public/' + path, import.meta.url),
      'utf8',
    );
    assert.match(svg, /<svg\b/);
  }
  assert.equal(includePublic('assets/menu/specials/study.svg', 'full'), false);
});

test('cup art ships only approved runtime exports for each edition', () => {
  for (const cup of [
    'founders',
    'frontier',
    'horizon',
    'high-stakes',
    'velocity',
    'apex',
  ])
    for (const kind of ['trophy', 'background']) {
      const path = `assets/menu/cups/${cup}-${kind}.webp`;
      assert.equal(includePublic(path, 'full'), true);
      assert.equal(includePublic(path, 'demo'), cup === 'founders');
    }
  assert.equal(includePublic('assets/menu/cups/source.png', 'full'), false);
  assert.equal(
    includePublic('assets/menu/cups/encore-trophy.webp', 'full'),
    true,
  );
  assert.equal(
    includePublic('assets/menu/cups/encore-trophy.webp', 'demo'),
    false,
  );
  assert.equal(
    includePublic('assets/menu/cups/encore-background.webp', 'full'),
    false,
  );
  assert.equal(
    includePublic('assets/menu/cups/encore-trophy.png', 'full'),
    false,
  );
});
test('native operations require the window main frame', () => {
  const mainFrame = { url: 'vn-game://app/index.html' };
  const webContents = { mainFrame };
  const window = { isDestroyed: () => false, webContents };
  assert(
    trustedSender({ sender: webContents, senderFrame: mainFrame }, window),
  );
  assert(
    !trustedSender(
      { sender: webContents, senderFrame: { url: mainFrame.url } },
      window,
    ),
  );
  mainFrame.url = 'https://app.example/';
  assert(
    !trustedSender({ sender: webContents, senderFrame: mainFrame }, window),
  );
});
test('debugging and unsafe launch flags are rejected', () => {
  for (const arg of [
    '--inspect',
    '--inspect-brk=0',
    '--remote-debugging-port=9222',
    '--remote-debugging-pipe',
    '--no-sandbox',
    '--load-extension=/tmp/ext',
    '--js-flags=--expose-gc',
  ])
    assert(forbiddenArguments([arg]));
  assert(
    !forbiddenArguments([
      'VerticalNova.exe',
      '--fullscreen',
      '-applaunch',
      '123',
    ]),
  );
});
test('controller navigation dead zone and buttons are independent from driving', () => {
  assert.deepEqual(menuIntent(null), {
    accept: false,
    back: false,
    secondary: false,
    leftShoulder: false,
    rightShoulder: false,
    pause: false,
    music: false,
    x: 0,
    y: 0,
  });
  const pad = {
    axes: [0.2, -0.8],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
  };
  pad.buttons[9].pressed = true;
  assert.deepEqual(menuIntent(pad), {
    accept: false,
    back: false,
    secondary: false,
    leftShoulder: false,
    rightShoulder: false,
    pause: true,
    music: false,
    x: 0,
    y: -1,
  });
  pad.buttons[3].pressed = true;
  assert.equal(menuIntent(pad).secondary, true);
  assert.equal(menuIntent(pad).accept, false);
  assert.equal(menuIntent(pad).back, false);
});

test('local asset streaming supports music ranges and confines the decoder eval policy', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { serveResource } = createRequire(import.meta.url)(
    '../../desktop/security.cjs',
  );
  const root = await mkdtemp(join(tmpdir(), 'vn-resource-'));
  try {
    await mkdir(join(root, 'assets'));
    await writeFile(join(root, 'assets/music.mp3'), '0123456789');
    await writeFile(join(root, 'assets/decoder-worker.js'), 'worker');
    const request = (path, options) =>
      new Request(`vn-game://app/${path}`, options);
    const response = await serveResource(
      request('assets/music.mp3', { headers: { range: 'bytes=2-5' } }),
      root,
    );
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes 2-5/10');
    assert.equal(await response.text(), '2345');
    assert(
      !response.headers
        .get('content-security-policy')
        .includes("'unsafe-eval'"),
    );
    const suffix = await serveResource(
      request('assets/music.mp3', { headers: { range: 'bytes=-2' } }),
      root,
    );
    assert.equal(await suffix.text(), '89');
    const head = await serveResource(
      request('assets/music.mp3', { method: 'HEAD' }),
      root,
    );
    assert.equal(head.headers.get('content-length'), '10');
    assert.equal(await head.text(), '');
    assert.equal(
      (
        await serveResource(
          request('assets/music.mp3', { headers: { range: 'bytes=99-' } }),
          root,
        )
      ).status,
      416,
    );
    assert.equal((await serveResource(request('missing'), root)).status, 404);
    const worker = await serveResource(
      request('assets/decoder-worker.js'),
      root,
    );
    assert(
      worker.headers.get('content-security-policy').includes("'unsafe-eval'"),
    );
    assert.equal(await worker.text(), 'worker');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('full desktop staging preserves registered Worldkit provenance byte-for-byte while demo omits it', async () => {
  const { mkdtemp, readdir, rm, stat } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const { copyWorldkitNotices } = await import('./notices.mjs');
  const scratch = await mkdtemp(join(tmpdir(), 'vn-worldkit-notices-'));
  const appRoot = fileURLToPath(new URL('../..', import.meta.url));
  try {
    const demo = join(scratch, 'demo');
    assert.deepEqual(
      await copyWorldkitNotices(demo, editionPolicy('demo')),
      [],
    );
    await assert.rejects(stat(demo), { code: 'ENOENT' });
    const full = join(scratch, 'full');
    const staged = await copyWorldkitNotices(full, editionPolicy('full'));
    const manifest = JSON.parse(
      await readFile(join(appRoot, 'docs/ASSET_MANIFEST.json'), 'utf8'),
    );
    const registered = [
      'worldkit-forest-art',
      'vesper-ancient-oak',
      'vesper-ancient-oak-bark',
      'vesper-forest-sky',
      'cindercoil-caldera',
      'cindercoil-fired-ceramic',
    ];
    const assets = manifest.assets.filter((entry) =>
      registered.includes(entry.id),
    );
    assert.equal(assets.length, registered.length);
    const convoy = manifest.assets.find(
      (asset) => asset.id === 'nomad-moving-convoy',
    );
    const industrial = [
      ...convoy.provenanceRecords,
      ...convoy.promptRecords,
    ].filter((path) => path.startsWith('../../worldkit/modules/industrial/'));
    assert.equal(
      industrial.length,
      4,
      'Steel, enamel, salt sky and sky prompt',
    );
    for (const record of new Set([
      ...assets.flatMap(
        (asset) => asset.provenanceRecords ?? asset.provenanceRecord,
      ),
      ...industrial,
    ])) {
      const relative = record.replace(/^\.\.\/\.\.\/worldkit\//, 'worldkit/');
      assert.ok(
        staged.includes(relative),
        `Registered provenance is staged: ${record}`,
      );
      assert.deepEqual(
        await readFile(join(full, relative)),
        await readFile(resolve(appRoot, record)),
      );
    }
    assert.ok(staged.includes('worldkit/modules/landscape/THREE-LICENSE.txt'));
    assert.ok(
      staged.includes(
        'worldkit/modules/landscape/assets/runtime/textures/SOURCES.md',
      ),
    );
    const guides = [
      'modules/living-forest/art/sapling/README.md',
      'modules/living-forest/art/ancient-oak/README.md',
      'modules/volcanic/art/PROVENANCE.md',
      'modules/volcanic/art/SKY_PROVENANCE.md',
    ];
    for (const guide of guides) {
      assert.ok(staged.includes(`worldkit/${guide}`));
      assert.deepEqual(
        await readFile(join(full, 'worldkit', guide)),
        await readFile(resolve(appRoot, '../../worldkit', guide)),
      );
    }
    for (const record of ['NOTICE.md', ...guides]) {
      const document = await readFile(join(full, 'worldkit', record), 'utf8');
      for (const [, link] of document.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        if (/^https?:/.test(link) || link.startsWith('#')) continue;
        const target = new URL(
          link,
          pathToFileURL(join(full, 'worldkit', record)),
        );
        assert.ok(
          (await stat(target)).isFile(),
          `Staged attribution link resolves: ${record} -> ${link}`,
        );
      }
    }
    assert.ok(
      staged.every((path) => /\.(md|txt|json)$/.test(path)),
      'Only notices and source metadata, no copied runtime art',
    );
    assert.deepEqual(await readdir(full), ['worldkit']);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('demo finale includes fleet stills but only the Kestrel model', () => {
  for (const id of editionPolicy('full').ships) {
    for (const edition of ['full', 'demo'])
      assert.equal(includePublic(`assets/menu/ships/${id}.jpg`, edition), true);
    assert.equal(
      includePublic(`assets/ships/${id}/${id}.glb`, 'demo'),
      id === 'kestrel',
    );
  }
  assert.equal(includePublic('assets/menu/ships/README.md', 'full'), false);
});

test('Garage portraits match the available ships and Triple Crown stays in the full edition', async () => {
  const { PILOT_FINISHES, pilotPortrait } =
    await import('../../src/ships/pilot-finishes.js');
  const images = new Map([
    ['assets/ships/pilot-garage.png', true],
    ['assets/ships/factory-07.webp', true],
    ['assets/ships/factory-07-light.webp', true],
  ]);
  for (const ship of editionPolicy('full').ships)
    for (const helmet of PILOT_FINISHES)
      images.set(
        pilotPortrait(helmet.id, ship),
        ship === 'kestrel' && helmet.id !== 'crown',
      );
  for (const [path, demo] of images) {
    assert.equal(includePublic(path, 'full'), true, path);
    assert.equal(includePublic(path, 'demo'), demo, path);
    const data = await readFile(
      new URL('../../public/' + path, import.meta.url),
    );
    assert.ok(data.length > 0, path);
  }
  assert.equal(includePublic('assets/menu/pilots/study.png', 'full'), false);
});

test('desktop editions include their reward icons but omit artwork sources and prompts', async () => {
  const { REWARDS } = await import('../../src/progression/catalog.js');
  assert.deepEqual([...DEMO_KIT_ICONS].sort(), [
    'acceleration-1',
    'boost-1',
    'equipment-deflector',
    'equipment-jump',
    'equipment-slipstream',
    'handling-1',
    'speed-1',
  ]);
  for (const edition of ['demo', 'full']) {
    for (const reward of REWARDS)
      assert.equal(
        includePublic(`assets/rewards/icons-v2/${reward.id}.png`, edition),
        edition === 'full' || DEMO_KIT_ICONS.includes(reward.id),
      );
    for (const file of ['source/speed-1.png', 'provenance.json', 'unknown.png'])
      assert.equal(
        includePublic(`assets/rewards/icons-v2/${file}`, edition),
        false,
      );
  }
});
