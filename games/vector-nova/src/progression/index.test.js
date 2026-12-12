import test from 'node:test';
import assert from 'node:assert/strict';

test('phone defaults use Low in either orientation and preserve saved choices', async () => {
  let index = 0;
  for (const [coarse, fine, saved, blocked, expected] of [
    [true, false, {}, false, 'low'],
    [true, false, {}, true, 'low'],
    [true, false, { quality: 'high' }, false, 'high'],
    [false, true, {}, false, 'high'],
    [true, true, {}, false, 'high'],
  ]) {
    globalThis.matchMedia = (query) => ({
      matches: query === '(pointer: coarse)' ? coarse : fine,
    });
    globalThis.localStorage = {
      getItem: () => {
        if (blocked) throw new Error('Storage blocked');
        return JSON.stringify(saved);
      },
    };
    try {
      const { loadSettings } = await import(`./index.js?device=${index++}`);
      assert.equal(loadSettings().quality, expected);
    } finally {
      delete globalThis.matchMedia;
      delete globalThis.localStorage;
    }
  }
});

test('settings stay synchronized between menu/runtime and survive unavailable storage', async () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  };
  try {
    const { loadSettings, saveSettings, subscribeSettings } =
      await import('./index.js');
    const menu = loadSettings();
    const runtime = loadSettings();
    const unsubscribeMenu = subscribeSettings((value) =>
      Object.assign(menu, value),
    );
    const unsubscribeRuntime = subscribeSettings((value) =>
      Object.assign(runtime, value),
    );
    saveSettings({ volume: 0.25, quality: 'low' });
    assert.equal(menu.volume, 0.25);
    assert.equal(runtime.quality, 'low');
    assert.equal(
      JSON.parse(storage.get('vector-nova.settings')).quality,
      'low',
    );
    runtime.volume = 0.7;
    assert.equal(menu.volume, 0.25, 'borrowed snapshots are independent');
    saveSettings(runtime);
    assert.equal(menu.volume, 0.7);
    globalThis.localStorage.setItem = () => {
      throw new Error('Storage blocked');
    };
    assert.equal(saveSettings({ reducedMotion: true }), false);
    assert.equal(menu.reducedMotion, true);
    assert.equal(runtime.reducedMotion, true);
    assert.equal(loadSettings().reducedMotion, true);
    unsubscribeMenu();
    unsubscribeRuntime();
    saveSettings({
      volume: -5,
      difficulty: 'invalid',
    });
    assert.equal(loadSettings().volume, 0);
    assert.equal(loadSettings().difficulty, 'easy');
    assert.equal(menu.volume, 0.7, 'disposed consumers receive no updates');
  } finally {
    delete globalThis.localStorage;
  }
});

test('only driving cameras persist, with Chase for old or invalid preferences', async (t) => {
  let saved = JSON.stringify({ quality: 'low' });
  globalThis.localStorage = {
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  };
  t.after(() => {
    delete globalThis.localStorage;
  });
  const store = await import('./index.js?camera');
  assert.equal(store.loadSettings().cameraMode, 'chase');
  for (const cameraMode of ['cockpit', 'vista', 'chase']) {
    store.saveSettings({ cameraMode });
    const reloaded = await import(`./index.js?camera=${cameraMode}`);
    assert.equal(reloaded.loadSettings().cameraMode, cameraMode);
    assert.equal(reloaded.loadSettings().quality, 'low');
  }
  store.saveSettings({ cameraMode: 'fly' });
  assert.equal(store.loadSettings().cameraMode, 'chase');
});

test('controller preferences migrate old saves, persist, validate and reset independently', async () => {
  let saved = JSON.stringify({ volume: 0.4 });
  globalThis.localStorage = {
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  };
  try {
    const store = await import('./index.js?controller-settings');
    assert.equal(store.loadSettings().controllerPreset, 'classic');
    assert.equal(store.loadSettings().steeringDeadZone, 0.15);
    store.saveSettings({
      controllerPreset: 'shoulders',
      steeringDeadZone: 0.23,
    });
    const reloaded = await import('./index.js?controller-reloaded');
    assert.equal(reloaded.loadSettings().controllerPreset, 'shoulders');
    assert.equal(reloaded.loadSettings().steeringDeadZone, 0.23);
    store.saveSettings({
      controllerPreset: 'unrecognized',
      steeringDeadZone: Infinity,
    });
    assert.equal(store.loadSettings().controllerPreset, 'classic');
    assert.equal(store.loadSettings().steeringDeadZone, 0.15);
    assert.equal(store.loadSettings().volume, 0.4);
  } finally {
    delete globalThis.localStorage;
  }
});

test('audio lanes persist independently and master scales effects exactly once', async () => {
  let saved = JSON.stringify({ volume: 0.35 });
  globalThis.localStorage = {
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  };
  try {
    const store = await import('./index.js?audio-lanes');
    assert.equal(store.loadSettings().masterVolume, 1);
    assert.equal(store.loadSettings().musicVolume, 0.4);
    store.saveSettings({ masterVolume: 0.5, volume: 0.6, musicVolume: 0.8 });
    assert.equal(store.effectsVolume(store.loadSettings()), 0.3);
    const reloaded = await import('./index.js?audio-lanes-reloaded');
    assert.equal(reloaded.loadSettings().masterVolume, 0.5);
    assert.equal(reloaded.loadSettings().volume, 0.6);
    assert.equal(reloaded.loadSettings().musicVolume, 0.8);
    store.saveSettings({ masterVolume: 0 });
    assert.equal(store.effectsVolume(store.loadSettings()), 0);
    assert.equal(store.loadSettings().volume, 0.6);
    assert.equal(store.loadSettings().musicVolume, 0.8);
    store.saveSettings({ masterVolume: 2, volume: -1, musicVolume: Infinity });
    assert.equal(store.loadSettings().masterVolume, 1);
    assert.equal(store.loadSettings().volume, 0);
    assert.equal(store.loadSettings().musicVolume, 0.4);
    assert.equal(store.effectsVolume(), 0.35);
    assert.equal(
      store.effectsVolume({ muted: true, masterVolume: 1, volume: 1 }),
      0,
    );
  } finally {
    delete globalThis.localStorage;
  }
});
