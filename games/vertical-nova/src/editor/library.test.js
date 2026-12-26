import test from 'node:test';
import assert from 'node:assert/strict';
import { CAREER_SLOTS_KEY } from '../progression/careers.js';
import { createDocument } from './document.js';
import { createDraftRecovery, EDITOR_DRAFT_KEY } from './draft-recovery.js';
import { parseTrackFile, serializeTrack } from './track-file.js';
import { createTrackLibrary, TRACK_LIBRARY_KEY } from './library.js';

function memoryStorage() {
  const values = new Map();
  return {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('browser track library saves blank drafts independently of career saves', async () => {
  const storage = memoryStorage(),
    library = createTrackLibrary({ storage });
  storage.setItem(CAREER_SLOTS_KEY, 'career');
  const draft = createDocument({ seed: 7, blank: true });
  const saved = await library.save(draft);
  assert.deepEqual(saved, draft);
  saved.name = 'Mutated return value';
  assert.deepEqual(await library.read(draft.id), draft);
  const list = await library.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, draft.id);
  assert.equal(list[0].name, draft.name);
  assert(list[0].updatedAt > 0);
  assert.equal(await library.remove(draft.id), true);
  assert.equal(await library.remove(draft.id), false);
  assert.equal(await library.read(draft.id), null);
  assert.equal(storage.getItem(CAREER_SLOTS_KEY), 'career');
});

test('retired Glasswake saves, drafts and imports keep the road without rewriting storage', async () => {
  const storage = memoryStorage();
  const library = createTrackLibrary({ storage });
  const recovery = createDraftRecovery({ storage });
  const expected = createDocument({ biome: 'orbital' });
  expected.settings.sceneryPreset = 'observatory-v1';
  const key = TRACK_LIBRARY_KEY + expected.id;
  const saved = { ...expected, biome: 'glasswake' };
  for (const sceneryPreset of ['glacier-v1', 'frozen-shelf-v1']) {
    saved.settings = { ...expected.settings, sceneryPreset };
    const raw = JSON.stringify({ version: 1, updatedAt: 10, document: saved });
    storage.setItem(key, raw);
    storage.setItem(EDITOR_DRAFT_KEY, raw);
    assert.equal((await library.list())[0].biome, 'orbital');
    assert.deepEqual(await library.read(saved.id), expected);
    assert.deepEqual(recovery.read().document, expected);
    assert.deepEqual(parseTrackFile(JSON.stringify(saved)), expected);
    assert.equal(storage.getItem(key), raw);
    assert.equal(storage.getItem(EDITOR_DRAFT_KEY), raw);
    assert.throws(() => serializeTrack(saved), /supported/);
  }
  saved.settings.sceneryPreset = 'unknown';
  assert.throws(() => parseTrackFile(JSON.stringify(saved)), /supported/);
});

test('a damaged browser item does not hide valid saved tracks; failed writes preserve prior content', async () => {
  const storage = memoryStorage(),
    library = createTrackLibrary({ storage: () => storage });
  const draft = createDocument({ blank: true });
  await library.save(draft);
  storage.setItem(TRACK_LIBRARY_KEY + 'track-broken', '{bad');
  assert.deepEqual(
    (await library.list()).map((entry) => entry.id),
    [draft.id],
  );
  const setItem = storage.setItem;
  storage.setItem = () => {
    throw new Error('Storage full');
  };
  await assert.rejects(
    () => library.save({ ...draft, name: 'New title' }),
    /Storage full/,
  );
  storage.setItem = setItem;
  assert.equal((await library.read(draft.id)).name, draft.name);
  await assert.rejects(() => library.read('../other'), /track ID/);
  await assert.rejects(() => library.save({ ...draft, biome: 'unknown' }));
});

test('desktop adapter canonicalizes track documents and preserves cancel results', async (t) => {
  const draft = createDocument({ blank: true });
  const calls = [];
  globalThis.verticalNovaDesktop = {
    tracks: {
      list: async () => [],
      read: async () => ({ ...draft, unknown: true }),
      save: async (value) => {
        calls.push(value);
        return value;
      },
      remove: async () => true,
      import: async () => null,
      export: async () => null,
    },
  };
  t.after(() => {
    delete globalThis.verticalNovaDesktop;
  });
  const library = createTrackLibrary();
  assert.deepEqual(await library.read(draft.id), draft);
  assert.deepEqual(await library.save({ ...draft, unknown: true }), draft);
  assert.deepEqual(calls, [draft]);
  assert.equal(await library.import(), null);
  assert.equal(await library.export(draft), null);
});
