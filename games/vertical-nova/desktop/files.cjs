const fs = require('node:fs/promises');
const { join, dirname, basename, extname } = require('node:path');
const { randomUUID } = require('node:crypto');

async function atomicWrite(path, text) {
  try {
    const info = await fs.lstat(path);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error('The destination must be a regular file.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const temporary = join(
    dirname(path),
    `.${basename(path)}.${randomUUID()}.tmp`,
  );
  let handle;
  try {
    handle = await fs.open(temporary, 'wx', 0o600);
    await handle.writeFile(text, 'utf8');
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(temporary, path);
  } finally {
    await handle?.close();
    await fs.unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

// Full game only. The renderer supplies a save, never a path or filename.
function registerCareerExport({ ipcMain, dialog, getWindow, trustedSender }) {
  ipcMain.handle('career:export', async (event, text, backup) => {
    const window = getWindow();
    if (!trustedSender(event, window))
      throw new Error('Untrusted career export request.');
    if (
      typeof text !== 'string' ||
      typeof backup !== 'boolean' ||
      Buffer.byteLength(text) > 16 * 1024 * 1024
    )
      throw new Error('Expected a Vertical Nova save under 16 MB.');
    const save = JSON.parse(text);
    if (save?.game !== 'vertical-nova' || save.version !== 1 || !save.profile)
      throw new Error('Expected a Vertical Nova save.');
    const date = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: backup ? 'Export previous backup' : 'Export save',
      defaultPath: `vertical-nova-${backup ? 'backup-' : ''}${date}.json`,
      filters: [{ name: 'Vertical Nova save', extensions: ['json'] }],
      properties: ['showOverwriteConfirmation'],
    });
    if (canceled || !filePath) return false;
    if (extname(filePath).toLowerCase() !== '.json')
      throw new Error('Choose a .json filename.');
    await atomicWrite(filePath, text);
    return true;
  });
}

module.exports = { atomicWrite, registerCareerExport };
