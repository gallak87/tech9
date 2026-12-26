import { prairieURL } from '@worldkit/environment/prairie';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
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
import { musicTracks } from '../../src/audio/tracks.js';
import {
  STARTER_FINISHES,
  pilotPortrait,
} from '../../src/ships/pilot-finishes.js';
import { DEMO_LEVELS, DEMO_KIT_ICONS } from '../../src/progression/edition.js';
import { COURSE_IDS, SPECIAL_MODES } from '../../src/levels/access.js';
import { EDITOR_BIOMES } from '../../src/editor/biomes.js';
import { environmentThumbnailPath } from '../../src/editor/environment-thumbnails.js';

const fullShips = ['kestrel', 'shrike', 'bastion', 'needle'];
const careerArt = new Set([
  ...['factory', 'reserve', 'independent', 'tour', 'champion'].map(
    (tier) => `assets/menu/badges/${tier}.webp`,
  ),
  ...SPECIAL_MODES.map(({ mode }) => `assets/menu/specials/${mode}.svg`),
  ...fullShips.map((ship) => pilotPortrait('crown', ship)),
]);
export const fullLevels = [
  'orbital',
  'nacre',
  'vesper-forest',
  'glasswake',
  'cindercoil',
  'saffron',
  'umbra',
  'zephyr',
  'helion',
  'shatterline',
  'worldspire',
  'nightweir',
  'colossus',
  'ravel',
  'nomad',
  'oriel',
  'tornado',
  'jackpot',
  'costa',
  'momiji',
  'alpine',
  'narrows',
  ...COURSE_IDS,
];
export function editionPolicy(edition) {
  if (!['demo', 'full'].includes(edition))
    throw new Error('Edition must be demo or full');
  return Object.freeze({
    edition,
    name: edition === 'demo' ? 'Vertical Nova Demo' : 'Vertical Nova',
    executable: edition === 'demo' ? 'VerticalNovaDemo' : 'VerticalNova',
    id: `com.verticalnova.${edition}`,
    levels: edition === 'demo' ? DEMO_LEVELS : fullLevels,
    ships: edition === 'demo' ? ['kestrel'] : fullShips,
  });
}
// Vite emits imported Worldkit assets under hashed names outside the public
// copy step. Check their bytes in the final inventory, including duplicates.
export async function verifyWorldkitBiomeAssets(files, edition) {
  for (const source of [
    ancientOakURL,
    ancientOakBarkURL,
    ancientOakHeightURL,
    forestSkyURL,
    prairieURL,
    saltSkyURL,
    calderaKitURL,
    basaltURL,
    ashSkyURL,
    ...Object.values(ceramicURLs),
  ]) {
    // The procedural Vesper shell uses the bark maps alone.
    const expected = edition === 'full' && source !== ancientOakURL ? 1 : 0;
    const bytes = await readFile(new URL(source));
    const digest = createHash('sha256').update(bytes).digest('hex');
    const matches = files.filter(({ sha256 }) => sha256 === digest);
    if (
      matches.length !== expected ||
      matches.some(({ path }) => !path.startsWith('dist/assets/'))
    )
      throw new Error(
        `Expected ${expected} copies of ${source.split('/').at(-1)} under dist/assets/ in ${edition}, found ${matches.length} (${matches.map(({ path }) => path).join(', ')})`,
      );
  }
}
const musicFiles = new Set(musicTracks.map(({ path }) => path));
const garageBackdrops = new Set([
  'assets/ships/pilot-garage.png',
  'assets/ships/factory-07.webp',
  'assets/ships/factory-07-light.webp',
]);
// The closing showcase gets stills only. Ship models, cockpit portraits
// and world modules remain restricted to the playable edition catalog.
const showcaseStills = new Set([
  ...['momiji', 'alpine', 'narrows'].map((id) => `assets/menu/${id}.webp`),
  ...fullShips.map((id) => `assets/menu/ships/${id}.jpg`),
]);
const workshopAssets = new Set([
  ...EDITOR_BIOMES.flatMap(({ id, presets }) =>
    presets.map((preset) => environmentThumbnailPath(id, preset.id)),
  ),
  'assets/editor/nightweir/nightweir-editor-kit.glb',
  ...[
    'forest-granite-diff.jpg',
    'rock-boulder-normal-1k.jpg',
    'leaf-spray-v1.png',
    'worn-enamel-v1.png',
    'rolled-steel-v1.png',
    'silver-bark-color-v1.png',
  ].map((name) => `assets/editor/surfaces/${name}`),
]);
export function includePublic(path, edition) {
  const policy = editionPolicy(edition);
  if (/\.(?:map|blend|py|md|wav)$/.test(path) || path.endsWith('previews.json'))
    return false;
  if (path.startsWith('assets/track/'))
    return (
      edition === 'full' &&
      /^assets\/track\/asphalt\/(arm|color|normal)\.ktx2$/.test(path)
    );
  if (path.startsWith('assets/editor/'))
    return edition === 'full' && workshopAssets.has(path);
  if (/^assets\/completion\//.test(path))
    return (
      edition === 'full' &&
      /^assets\/completion\/shatterline-v1\/(?:(?:kestrel|shrike|bastion|needle)\.json\.gz|manifest\.json)$/.test(
        path,
      )
    );
  if (
    /^assets\/rewards\/icons-v2\/(?:(?:speed|acceleration|handling|braking|boost|toughness)-[123]|equipment-(?:jump|injector|slipstream|deflector|thrusters|lance)|ship-(?:bastion|needle|kestrel)|exotic-slot)\.png$/.test(
      path,
    )
  )
    return (
      edition === 'full' ||
      DEMO_KIT_ICONS.includes(path.split('/').at(-1).slice(0, -4))
    );
  if (
    policy.levels.some((id) =>
      path.startsWith(
        `assets/levels/${id === 'zephyr-skywell' ? 'launchworks' : id}/`,
      ),
    )
  )
    return true;
  if (
    policy.levels.some(
      (id) =>
        path === `assets/menu/${id}.webp` ||
        path === `assets/menu/hero/${id}.webp`,
    )
  )
    return true;
  if (showcaseStills.has(path)) return true;
  if (garageBackdrops.has(path)) return true;
  if (careerArt.has(path)) return edition === 'full';
  if (path.startsWith('assets/menu/pilots/'))
    return policy.ships.some((ship) =>
      STARTER_FINISHES.some(({ id }) => path === pilotPortrait(id, ship)),
    );
  if (path === 'assets/menu/cups/encore-trophy.webp') return edition === 'full';
  if (
    /^assets\/menu\/cups\/(founders|frontier|horizon|high-stakes|velocity|apex)-(trophy|background)\.webp$/.test(
      path,
    )
  )
    return edition === 'full' || path.startsWith('assets/menu/cups/founders-');
  if (policy.ships.some((id) => path.startsWith(`assets/ships/${id}/`)))
    return true;
  if (
    path.startsWith('assets/ships/rivals/') ||
    path.startsWith('assets/ships/decoder/')
  )
    return true;
  return musicFiles.has(path);
}
// Check both the staged release and the packaged manifest. Public file
// filtering alone cannot detect a missing preview or a leaked JS module.
export function verifyEditionContent({ edition, modules, files }) {
  const full = edition === 'full';
  const paths = new Set(files.map(({ path }) => path));
  for (const path of garageBackdrops)
    if (!paths.has(`dist/${path}`))
      throw new Error(`${edition} is missing ${path}`);
  for (const id of editionPolicy(edition).levels)
    for (const path of [
      `assets/menu/${id}.webp`,
      `assets/menu/hero/${id}.webp`,
    ])
      if (!paths.has(`dist/${path}`))
        throw new Error(`${edition} is missing ${path}`);
  if (modules.includes('src/progression/save-transfer.js') !== full)
    throw new Error('Save transfer must ship in the full game only.');
  for (const path of careerArt)
    if (paths.has(`dist/${path}`) !== full)
      throw new Error(`${path} must ship in the full game only.`);
  for (const file of [
    'files.cjs',
    'platform.cjs',
    'tracks.cjs',
    'track-file/track-file.js',
  ])
    if (paths.has(file) !== full)
      throw new Error(`${file} must ship in the full game only.`);
  if (!full) {
    for (const path of [
      ...showcaseStills,
      ...DEMO_KIT_ICONS.map((id) => `assets/rewards/icons-v2/${id}.png`),
      ...STARTER_FINISHES.map(({ id }) => pilotPortrait(id, 'kestrel')),
      'assets/menu/cups/founders-background.webp',
      'assets/menu/cups/founders-trophy.webp',
    ])
      if (!paths.has(`dist/${path}`))
        throw new Error(`Demo is missing ${path}`);
  }
}
export const forbiddenModules =
  /\/(?:src\/(?:core\/(?:fly-camera|review-camera)\.js|ui\/dev-tools\.js|audio\/sound-panel\.js|ships\/(?:pickup|fleet-upgrade)-inspector\.js|progression\/(?:developer(?:-runtime)?|campaign-preview)\.js)|tools\/(?:completion-capture|capture-completion-runs)\.mjs)/;
export const forbiddenRendererText = [
  '__VN',
  'devSetup',
  'setupDeveloperRace',
  'createDeveloperSession',
  'openDevTools',
  'getArtPassURL',
  'getReplay()',
  'playReplay(',
  'COPY VIEW LINK',
  'DEV TOOLS · P',
];
