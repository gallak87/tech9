import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registerCareerExport } from '../../desktop/files.cjs';
import { MAX_SAVE_BYTES } from '../../src/progression/save-transfer.js';
import { starterCareerSave } from './probe-helpers.mjs';

test('native save and backup exports require a trusted request and a user-selected JSON path', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vn-export-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const window = {};
  const dialogs = [];
  let exportCareer,
    result = { canceled: true };
  registerCareerExport({
    ipcMain: {
      handle(channel, callback) {
        assert.equal(channel, 'career:export');
        exportCareer = callback;
      },
    },
    dialog: {
      async showSaveDialog(owner, options) {
        assert.equal(owner, window);
        dialogs.push(options);
        return result;
      },
    },
    getWindow: () => window,
    trustedSender: (event, owner) => event.sender === owner,
  });
  const save = starterCareerSave();
  const event = { sender: window };
  await assert.rejects(exportCareer({}, save, false), /Untrusted/);
  for (const value of [null, 'invalid', '{}', 'x'.repeat(MAX_SAVE_BYTES + 1)])
    await assert.rejects(exportCareer(event, value, false));
  await assert.rejects(exportCareer(event, save, 'other.json'));
  assert.equal(dialogs.length, 0);

  assert.equal(await exportCareer(event, save, false), false);
  assert.deepEqual(await readdir(root), []);
  result = { canceled: false, filePath: join(root, 'save.json') };
  assert.equal(await exportCareer(event, save, false), true);
  assert.equal(await readFile(result.filePath, 'utf8'), save);
  assert.match(
    dialogs.at(-1).defaultPath,
    /^vertical-nova-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const backup = JSON.stringify(JSON.parse(save));
  assert.equal(await exportCareer(event, backup, true), true);
  assert.match(dialogs.at(-1).defaultPath, /^vertical-nova-backup-/);
  assert.equal(await readFile(result.filePath, 'utf8'), backup);
  result.filePath = join(root, 'other.txt');
  await assert.rejects(exportCareer(event, save, false), /\.json/);
  result.filePath = join(root, 'link.json');
  await symlink(join(root, 'save.json'), result.filePath);
  await assert.rejects(exportCareer(event, save, false), /regular file/);
  assert.equal(await readFile(join(root, 'save.json'), 'utf8'), backup);
  assert.deepEqual((await readdir(root)).sort(), ['link.json', 'save.json']);
});
