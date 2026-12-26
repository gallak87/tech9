import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { GRID_SIZE } from '../../src/online/grid.js';

const root = resolve(import.meta.dirname, '../..');
function sdkPath() {
  if (process.env.STEAMWORKS_SDK) return resolve(process.env.STEAMWORKS_SDK);
  // A linked worktree may be nested below the main checkout.
  for (let dir = resolve(root, '../../..'); ; dir = dirname(dir)) {
    const path = join(dir, 'steam', 'sdk');
    if (existsSync(join(path, 'public', 'steam', 'steam_api.h'))) return path;
    if (dirname(dir) === dir) break;
  }
  throw Error(
    'Set STEAMWORKS_SDK to the extracted SDK directory containing public/steam.',
  );
}
const sdk = sdkPath();
const source = join(root, 'desktop/native');
const out = join(root, '.desktop/steam');
const addon = join(out, 'vn_steam.node');
const build = (tool, args) =>
  execFileSync(tool, args, { cwd: out, stdio: 'inherit' });
mkdirSync(out, { recursive: true });
if (process.platform === 'darwin') {
  const system = execFileSync('xcrun', ['--show-sdk-path'], {
    encoding: 'utf8',
  }).trim();
  build('clang++', [
    '-std=c++17',
    '-O2',
    '-DNAPI_VERSION=8',
    '-bundle',
    '-undefined',
    'dynamic_lookup',
    '-isystem',
    join(system, 'usr/include/c++/v1'),
    '-I',
    resolve(dirname(process.execPath), '../include/node'),
    '-I',
    join(sdk, 'public'),
    join(source, 'steam.cpp'),
    '-L',
    join(sdk, 'redistributable_bin/osx'),
    '-lsteam_api',
    '-o',
    addon,
  ]);
  cpSync(
    join(sdk, 'redistributable_bin/osx/libsteam_api.dylib'),
    join(out, 'libsteam_api.dylib'),
  );
} else if (process.platform === 'win32' && process.arch === 'x64') {
  process.env.STEAMWORKS_SDK = sdk;
  for (const file of ['steam.cpp', 'binding.gyp'])
    cpSync(join(source, file), join(out, file));
  const gyp =
    process.env.npm_config_node_gyp ||
    resolve(
      dirname(process.env.npm_execpath),
      '../node_modules/node-gyp/bin/node-gyp.js',
    );
  build(process.execPath, [gyp, 'rebuild']);
  cpSync(join(out, 'build/Release/vn_steam.node'), addon);
  cpSync(
    join(sdk, 'redistributable_bin/win64/steam_api64.dll'),
    join(out, 'steam_api64.dll'),
  );
} else throw new Error('Build the Steam module on macOS or Windows x64');
const invoke = createRequire(import.meta.url)(addon);
assert.equal(invoke('status'), false);
assert.equal(invoke('capacity'), GRID_SIZE);
console.log('Loaded Steamworks native module:', addon);
if (process.argv.includes('--launch')) {
  // Only the local development working directory gets the Spacewar override.
  writeFileSync(join(out, 'steam_appid.txt'), '480\n');
  const electron = createRequire(import.meta.url)('electron');
  build(electron, [join(root, '.desktop/full'), '--vn-steam-test']);
}
