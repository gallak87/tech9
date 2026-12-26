// External verifier: never copied into either release. It runs the unchanged
// staged main/preload/renderer with native DevTools still disabled, and drives
// the public DOM/input through Electron's main-process test API.
const { app, BrowserWindow, session, Menu, dialog } = require('electron');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { writeFileSync, mkdirSync, readFileSync } = require('node:fs');
const stage = process.env.VN_PROBE_STAGE;
const manifest = require(join(stage, 'release-manifest.json'));
assert.equal(manifest.edition, process.env.VN_PROBE_EDITION);
const demo = manifest.edition === 'demo';
app.setPath('appData', process.env.VN_PROBE_PROFILE);
// Keep autonomous verification hidden. This override lives only in this file.
BrowserWindow.prototype.show = function () {};
// Redirect native exports into this probe's disposable profile.
const exportFile = (backup) =>
  join(process.env.VN_PROBE_PROFILE, backup ? 'backup.json' : 'career.json');
dialog.showSaveDialog = async (_window, { defaultPath }) => ({
  canceled: false,
  filePath: exportFile(defaultPath.startsWith('vertical-nova-backup-')),
});
const failures = [];
app.on('web-contents-created', (_event, contents) => {
  contents.setAudioMuted(true);
  contents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 3) {
      failures.push(event.message);
      console.error('Renderer:', event.message);
    }
  });
});
require(join(stage, 'main.cjs'));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let window;
async function evaluate(expression) {
  return window.webContents.executeJavaScript(expression, true);
}
async function wait(expression, timeout = 120000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (window.isDestroyed()) throw new Error('Window closed unexpectedly');
    if (await evaluate(expression).catch(() => false)) return;
    await delay(150);
  }
  throw new Error(
    `Timed out: ${expression}\n${await evaluate('document.body.innerText')}\n${failures.join('\n')}`,
  );
}
async function click(selector) {
  const target = `Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(element => element.getClientRects().length && !element.closest('[hidden], [inert]'))`;
  await wait(
    `(() => { const element = ${target}; return !!element && !element.disabled; })()`,
  );
  await evaluate(`(() => {
    const element = ${target};
    element.focus();
    // Focus previews may replace a card; activate its current native control.
    (${target}).click();
  })()`);
}
async function key(keyCode, type = 'keyDown') {
  // Native sendInputEvent requires an OS-focused window. The external verifier
  // stays hidden, so deliver trusted browser input without stealing host focus.
  const letter = /^[A-Z]$/.test(keyCode);
  await window.webContents.debugger.sendCommand('Input.dispatchKeyEvent', {
    type,
    key: letter ? keyCode.toLowerCase() : keyCode,
    code: letter ? `Key${keyCode}` : keyCode,
    text:
      type === 'keyDown'
        ? keyCode === 'Enter'
          ? '\r'
          : letter
            ? keyCode.toLowerCase()
            : ''
        : '',
    windowsVirtualKeyCode: letter
      ? keyCode.charCodeAt(0)
      : { Enter: 13, Escape: 27, F12: 123 }[keyCode],
  });
}
async function press(keyCode) {
  await key(keyCode);
  await key(keyCode, 'keyUp');
  await delay(100);
}
const menu = `!!document.querySelector('.race-menu') && !document.querySelector('#front-shell').hidden`;
const racing = `document.querySelector('#hud') && !document.querySelector('#hud').classList.contains('hidden') && document.querySelector('#front-shell').hidden`;
const paused = `document.querySelector('#pause-panel') && !document.querySelector('#pause-panel').classList.contains('hidden')`;
async function careerKey(key) {
  const { activeCareerKey, registryKey } = await import('./probe-helpers.mjs');
  const registry = await evaluate(
    `JSON.parse(localStorage.getItem(${JSON.stringify(registryKey(manifest.edition))}))`,
  );
  return activeCareerKey(registry, key, manifest.edition);
}
async function readCareer(key) {
  return evaluate(
    `localStorage.getItem(${JSON.stringify(await careerKey(key))})`,
  );
}
async function writeCareer(values) {
  for (const [key, value] of Object.entries(values))
    await evaluate(
      `localStorage.setItem(${JSON.stringify(await careerKey(key))}, ${JSON.stringify(value)})`,
    );
}
async function checkTitle() {
  await wait(
    `!!document.querySelector('[data-entry-stage="intro"] .entry-continue')`,
  );
  assert.equal(
    await evaluate(`(() => {
      const label = document.querySelector('.entry-continue').cloneNode(true);
      label.querySelectorAll('[aria-hidden="true"]').forEach(node => node.remove());
      return label.textContent.trim();
    })()`),
    'Start',
  );
  assert.equal(
    await evaluate(`document.querySelectorAll('.entry-topbar').length`),
    0,
  );
  assert(
    await evaluate(
      `document.querySelector('[data-music-player]').getClientRects().length > 0`,
    ),
  );
}
async function checkExport(backup) {
  await click(backup ? '[data-backup]' : '[data-export]');
  await wait(
    `document.querySelector('.progression-notice')?.textContent.includes('Save exported.')`,
  );
  const save = JSON.parse(readFileSync(exportFile(backup), 'utf8'));
  assert.equal(save.game, 'vertical-nova');
  // After the second import the original starter save is the previous backup.
  assert.deepEqual(save.profile.saga, ['delivery']);
  assert.deepEqual(save.profile.claims, []);
}
async function checkDemoExhibition() {
  assert(
    await evaluate(
      `document.querySelector('.saga-hero')?.textContent.includes('Asterion Orbital')`,
    ),
    'demo opens on the exhibition',
  );
  const profile = JSON.parse(await readCareer('vertical-nova.career.v1'));
  assert.equal(profile.pilotStyle, 'flux');
  assert.deepEqual(profile.loadouts, { kestrel: ['jump', 'slipstream'] });
  assert.deepEqual(profile.claims, []);
  assert.equal(profile.points, 0);
  await click('[data-action="saga-play"]');
  await wait(racing, 180000);
  await delay(3500);
  await press('Escape');
  await wait(paused);
  await click('#home');
  await wait(`!!document.querySelector('[data-action="saga-play"]')`);
  assert.deepEqual(
    JSON.parse(await readCareer('vertical-nova.career.v1')).saga,
    [],
  );
  console.log('PASS demo: helmet, sponsored Kestrel and Asterion exhibition');
}
async function enterCareer({ first = false, finale = false } = {}) {
  await checkTitle();
  assert(await evaluate(`document.activeElement.matches('.entry-continue')`));
  await press('Enter');
  await wait(
    `document.querySelectorAll('[data-entry-stage="profiles"] [data-career-slot]').length === 3`,
    10000,
  );
  await click('[data-career-slot="1"]');
  // The cinematic owns focus until the credit roll is acknowledged.
  if (finale) return;
  if (first) {
    if (demo) {
      await wait(
        `!!document.querySelector('.ship-preview[data-pilot][data-state="ready"]')`,
      );
      assert.equal(
        await evaluate(`document.querySelectorAll('[data-finish]').length`),
        4,
      );
      await click('[data-finish="flux"]');
    }
    await click('[data-action="pilots-finish"]');
    await wait(`document.activeElement.matches('[data-action="saga-play"]')`);
    if (demo) await checkDemoExhibition();
    else {
      assert.equal(
        await evaluate(
          `document.querySelectorAll('[data-action="race-tab"], [data-action="cup-hub"], [data-action="track-editor"]').length`,
        ),
        0,
      );
      const { importCareer, starterCareerSave } =
        await import('./probe-helpers.mjs');
      await importCareer(starterCareerSave(), { click, wait, evaluate });
      await checkExport(false);
    }
  }
  if (demo) {
    assert.equal(
      await evaluate(
        `!!document.querySelector('[data-save-file], [data-import], [data-export], [data-backup], [data-action="saga-collection"], [data-action="track-editor"]')`,
      ),
      false,
    );
    assert.equal(
      JSON.parse(await readCareer('vertical-nova.career.v1')).pilotStyle,
      'flux',
    );
  }
  const { registryKey } = await import('./probe-helpers.mjs');
  const other = registryKey(demo ? 'full' : 'demo');
  assert.equal(
    await evaluate(
      `Object.keys(localStorage).some(key => key.startsWith(${JSON.stringify(other)}))`,
    ),
    false,
    'career writes stay in the active edition',
  );
  await click('[data-action="race-tab"]');
  await wait(menu);
  await wait(`document.querySelector('.transfer-status')?.hidden === true`);
  // The slot namespace must survive setup, import and restart.
  await careerKey('vertical-nova.career.v1');
}
async function unlockFullFleet() {
  const { importCareer, unlockedCareerSave } =
    await import('./probe-helpers.mjs');
  await importCareer(unlockedCareerSave({ complete: true }), {
    click,
    wait,
    evaluate,
  });
  await checkExport(true);
  const profile = JSON.parse(await readCareer('vertical-nova.career.v1'));
  for (const ship of ['bastion', 'needle', 'kestrel']) {
    assert(profile.saga.includes(ship));
    assert(profile.claims.includes(`ship-${ship}`));
  }
  await click('[data-action="race-tab"]');
  await wait(menu);
  // Reloading during GLTF decoding revokes the previous page's texture URLs.
  // Wait for the three newly unlocked hulls as well as the starter.
  const total = manifest.ships.length;
  await wait(
    `document.querySelector('.transfer-status progress')?.getAttribute('aria-valuetext') === '${total} of ${total} ships ready'`,
  );
}
async function checkFinaleOffline() {
  const profile = JSON.parse(await readCareer('vertical-nova.career.v1'));
  profile.completion = { shipId: 'needle', acknowledged: false };
  await writeCareer({ 'vertical-nova.career.v1': JSON.stringify(profile) });
  await window.loadURL('vn-game://app/index.html');
  await enterCareer({ finale: true });
  await wait(
    `document.querySelector('.completion-cinematic')?.dataset.phase === 'playing'`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('.completion-cinematic canvas.completion-cinematic-canvas')?.width > 0`,
    ),
    true,
  );
  await delay(4500);
  await press('Escape');
  await wait(
    `document.querySelector('.completion-cinematic')?.dataset.phase === 'credits'`,
  );
  assert.equal(
    await evaluate(`document.querySelector('#completion-thanks').textContent`),
    'Encore Cup unlocked',
  );
  await press('Enter');
  await wait(`!document.querySelector('.completion-cinematic')`);
  assert.equal(
    JSON.parse(await readCareer('vertical-nova.career.v1')).completion
      .acknowledged,
    true,
  );
  await click('[data-action="race-tab"]');
  await click('[data-action="quick-race"]');
  console.log(
    'PASS full: offline last-racer finale, weapon audio assets, credits, keyboard Close and saved acknowledgement',
  );
}
async function checkClassificationWorkerOffline() {
  assert(manifest.levels.includes('nacre'));
  const workers = manifest.files
    .map((entry) => entry.path)
    .filter((path) =>
      /^dist\/assets\/cup-classification-worker-[\w-]+\.js$/.test(path),
    );
  assert.equal(
    workers.length,
    1,
    'the package contains one classifier worker entry',
  );
  const url = `vn-game://app/${workers[0].slice('dist/'.length)}`;
  const ready = await evaluate(`(async () => {
    let worker, timer;
    try {
      worker = new Worker(${JSON.stringify(url)}, { type: 'module' });
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Packaged classifier worker boot exceeded 60 seconds')), 60000);
        worker.addEventListener('error', event => reject(new Error(event.message || 'Packaged classifier worker failed')));
        worker.addEventListener('messageerror', () => reject(new Error('Packaged classifier worker message could not be decoded')));
        worker.addEventListener('message', ({data}) => {
          if (data?.type === 'ready') resolve(true);
          else if (data?.type === 'error') reject(new Error(data.message || 'Packaged classifier worker initialization failed'));
        });
        worker.postMessage({
          type: 'init', levelId: 'nacre',
          settings: JSON.parse(localStorage.getItem('vertical-nova.settings') || '{}'),
        });
      });
    } finally {
      clearTimeout(timer);
      worker?.terminate();
    }
  })()`);
  assert.equal(ready, true);
  console.log(
    `PASS ${manifest.edition}: packaged classifier worker boots Nacre offline under the unchanged custom-scheme CSP`,
  );
}
async function checkCollection() {
  assert.equal(
    await evaluate(
      `!!document.querySelector('.race-menu .career-progress-bar')`,
    ),
    false,
    'Quick Race leaves the unlock collection in Campaign',
  );
  if (demo) return;
  await click('.menu-top-tabs [data-action="career"]');
  await click('[data-action="saga-collection"]');
  await wait(
    `!!document.querySelector('.career-summary .career-progress-bar')`,
  );
  const profile = JSON.parse(await readCareer('vertical-nova.career.v1'));
  const total = 37;
  const saved = (
    await import('../../src/progression/completion.js')
  ).careerUnlockProgress(profile).collected;
  const progress = await evaluate(`(() => {
    const bar = document.querySelector('.career-progress-bar');
    return {
      collected: Number(bar?.getAttribute('aria-valuenow')),
      total: Number(bar?.getAttribute('aria-valuemax')),
      notches: bar?.children.length,
      active: bar?.querySelectorAll('.is-earned').length,
      styled: getComputedStyle(bar?.firstElementChild).backgroundImage.includes('linear-gradient'),
    };
  })()`);
  assert.equal(progress.total, total, 'collection uses the edition catalogue');
  assert.equal(progress.notches, total);
  assert.equal(progress.collected, saved);
  assert.equal(progress.active, saved);
  assert.equal(progress.styled, true, 'collection styles ship in Electron');
  await click('.menu-top-tabs [data-action="race-tab"]');
  await wait(menu);
}
async function run() {
  await app.whenReady();
  window = BrowserWindow.getAllWindows()[0];
  assert.equal(window.webContents.isAudioMuted(), true);
  window.webContents.setBackgroundThrottling(false);
  window.webContents.debugger.attach('1.3');
  await window.webContents.debugger.sendCommand(
    'Emulation.setFocusEmulationEnabled',
    {
      enabled: true,
    },
  );
  session.defaultSession.webRequest.onCompleted((details) => {
    if (details.statusCode >= 400)
      failures.push(`${details.statusCode} ${details.url}`);
  });
  await checkTitle();
  assert.equal(
    window.isFullScreenable(),
    true,
    'Native fullscreen must remain available when starting windowed',
  );
  assert.equal(
    await evaluate('window.verticalNovaDesktop.getFullscreen()'),
    window.isFullScreen(),
  );
  if (process.env.VN_PROBE_WINDOW_ONLY === '1') {
    console.log(
      `PASS ${manifest.edition}: native fullscreen enabled after startup`,
    );
    await evaluate('window.verticalNovaDesktop.quit()');
    return;
  }
  await enterCareer({ first: process.env.VN_PROBE_RESTART === '0' });
  await checkCollection();
  assert(
    await evaluate(
      '!!document.querySelector(".desktop-window-controls button[data-desktop-fullscreen]")',
    ),
  );
  assert.equal(
    await evaluate(
      `!!document.querySelector('.menu-links [data-action="desktop-fullscreen"]')`,
    ),
    false,
  );
  if (process.env.VN_PROBE_RESTART === '1') {
    assert.equal(
      await evaluate(
        `JSON.parse(localStorage.getItem('vertical-nova.settings')).quality`,
      ),
      'low',
    );
    assert.deepEqual(
      await evaluate(
        `(() => { const s = JSON.parse(localStorage.getItem('vertical-nova.settings')); return [s.padLayout, s.steeringDeadZone]; })()`,
      ),
      ['arcade', 0.22],
    );
    assert.equal(await readCareer('vertical-nova.ship'), 'kestrel');
    await click('[data-action="cup-hub"]');
    assert.equal(
      JSON.parse(await readCareer('vertical-nova.cup.v1')).cupId,
      demo ? 'demo' : 'founders',
    );
    await click('[data-action="cup-resume"]');
    await wait(racing);
    console.log(
      `PASS ${manifest.edition}: settings, ship and a resumable cup survive a complete app restart`,
    );
    await evaluate('window.verticalNovaDesktop.quit()');
    return;
  }
  await checkClassificationWorkerOffline();
  const menuItems = (menu) =>
    (menu?.items ?? []).flatMap((item) => [item, ...menuItems(item.submenu)]);
  assert(
    !menuItems(Menu.getApplicationMenu()).some((item) =>
      /devtools|reload/i.test(`${item.role} ${item.label}`),
    ),
    'Native menu must not recreate development actions',
  );
  const prefs = window.webContents.getLastWebPreferences();
  for (const key of ['sandbox', 'contextIsolation', 'webSecurity'])
    assert.equal(prefs[key], true, key);
  for (const key of ['devTools', 'nodeIntegration', 'webviewTag'])
    assert.notEqual(prefs[key], true, key);
  window.webContents.openDevTools();
  assert.equal(window.webContents.isDevToolsOpened(), false);
  assert.deepEqual(
    await evaluate(`Object.keys(window).filter(k => k.startsWith('__VN'))`),
    [],
  );
  assert.equal(
    await evaluate(`typeof window.require + ':' + typeof window.process`),
    'undefined:undefined',
  );
  assert.deepEqual(
    await evaluate('Object.keys(window.verticalNovaDesktop).sort()'),
    [
      'getFullscreen',
      'onFullscreenChange',
      'quit',
      'toggleFullscreen',
      ...(demo ? [] : ['exportCareer', 'tracks']),
    ].sort(),
  );
  if (!demo)
    assert.deepEqual(
      await evaluate('Object.keys(window.verticalNovaDesktop.tracks).sort()'),
      ['export', 'import', 'list', 'read', 'remove', 'save'],
    );
  const { BONUS_LEVEL_IDS, COURSE_IDS, SPECIAL_MODES } =
    await import('../../src/levels/access.js');
  const { DEFAULT_LEVEL, DEMO_DEFAULT_LEVEL, DEMO_CUP_TRACKS } =
    await import('../../src/progression/edition.js');
  const { TRACK_CHALLENGES, trackChallenge } =
    await import('../../src/frontend/track-challenge.js');
  const defaultLevel = demo ? DEMO_DEFAULT_LEVEL : DEFAULT_LEVEL;
  const selectedLevel = () =>
    evaluate(
      `document.querySelector('button[data-level][aria-pressed="true"]')?.dataset.level`,
    );
  const visibleLevels = () =>
    evaluate(
      `[...document.querySelectorAll('button[data-level]')].map(b=>b.dataset.level).sort()`,
    );
  const raceLevels = async () => {
    if (demo) return visibleLevels();
    const levels = [];
    for (const challenge of TRACK_CHALLENGES) {
      await click(`[data-track-challenge="${challenge}"]`);
      levels.push(...(await visibleLevels()));
    }
    return levels.sort();
  };
  const chooseLevel = async (id) => {
    if (!demo) await click(`[data-track-challenge="${trackChallenge(id)}"]`);
    await click(`[data-level="${id}"]`);
  };
  // Orbital is packaged for the exhibition only.
  const expected = demo
    ? [...DEMO_CUP_TRACKS].sort()
    : manifest.levels.filter((id) => !COURSE_IDS.includes(id)).sort();
  const initialLevels = expected.filter((id) => !BONUS_LEVEL_IDS.includes(id));
  assert.deepEqual(await raceLevels(), initialLevels);
  if (demo)
    assert.equal(await selectedLevel(), defaultLevel, 'fresh demo selection');
  // No trophies or earlier specialist clears are required in Quick Race.
  for (const { mode, levelIds } of SPECIAL_MODES) {
    const selector = `.mode-picker [data-action="${mode}"]`;
    assert.equal(
      await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`),
      !demo,
      mode,
    );
    if (demo) continue;
    await click(selector);
    assert.deepEqual(await visibleLevels(), levelIds.toSorted());
    await click(`[data-level="${levelIds.at(-1)}"]`);
    assert.equal(await selectedLevel(), levelIds.at(-1));
    assert.equal(
      await evaluate(
        `document.querySelector('[data-action="launch"]').disabled`,
      ),
      false,
    );
  }
  if (!demo) {
    await click('[data-action="quick-race"]');
    await click('[data-action="cup-hub"]');
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('[data-cup]')].map(card => card.dataset.cup)`,
      ),
      ['founders', 'frontier', 'horizon', 'high-stakes', 'velocity', 'apex'],
    );
    await click('[data-action="race-tab"]');
    await unlockFullFleet();
    await checkFinaleOffline();
  }
  // Attempt conventional URL/save unlocks; the executable catalog cannot grow.
  await writeCareer({
    'vertical-nova.ship': 'needle',
    'vertical-nova.circuit': demo ? 'orbital' : 'umbra',
  });
  await evaluate(
    `localStorage.setItem('vertical-nova.demo','false'); localStorage.setItem('vertical-nova.settings',JSON.stringify({ quality:'low', volume:0.2 }));`,
  );
  await window.loadURL(
    'vn-game://app/index.html?dev=1&artPass=1&test=jump&review=shape&capture=1&demo=0&edition=full&level=umbra',
  );
  await enterCareer();
  if (demo)
    assert.equal(
      await selectedLevel(),
      defaultLevel,
      'exhibition excluded from Quick Race',
    );
  assert.deepEqual(await raceLevels(), expected);
  assert.deepEqual(
    await evaluate(`Object.keys(window).filter(k => k.startsWith('__VN'))`),
    [],
  );
  await click('[data-action="ship-step"]');
  await wait(
    `document.querySelectorAll('button[data-ship]').length === ${manifest.ships.length}`,
  );
  assert.deepEqual(
    await evaluate(
      `[...document.querySelectorAll('button[data-ship]')].map(b=>b.dataset.ship).sort()`,
    ),
    [...manifest.ships].sort(),
  );
  if (demo) {
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('[data-fleet-upgrade]')].map(el => el.dataset.fleetUpgrade).sort()`,
      ),
      ['acceleration-1', 'boost-1', 'handling-1', 'speed-1'],
    );
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('[data-equip]')].map(el => el.dataset.equip).sort()`,
      ),
      ['deflector', 'jump', 'slipstream'],
    );
  }
  await click('button[data-ship="kestrel"]');
  await click('[data-action="race-tab"]');
  assert.equal(await readCareer('vertical-nova.ship'), 'kestrel');
  await click('[data-action="settings"]');
  assert.equal(
    await evaluate(
      `document.querySelector('[data-setting="quality"]').dataset.value`,
    ),
    'low',
  );
  assert.equal(
    await evaluate('document.body.innerText.includes("Free camera")'),
    false,
  );
  await click('[data-action="settings-back"]');
  await click('[data-action="circuits"]');
  const levels = process.env.VN_PROBE_LEVELS
    ? process.env.VN_PROBE_LEVELS.split(',')
    : expected;
  for (const level of levels) {
    await chooseLevel(level);
    await click('[data-action="practice"]');
    await click('[data-action="launch"]');
    await wait(racing, 180000);
    assert.equal(
      await evaluate(
        '!!document.querySelector("#fly-controls, #fly-settings, #pause-explore")',
      ),
      false,
    );
    assert.deepEqual(
      await evaluate(`Object.keys(window).filter(k => k.startsWith('__VN'))`),
      [],
    );
    await press('F');
    await press('F12');
    assert.equal(window.webContents.isDevToolsOpened(), false);
    assert(await evaluate(racing));
    await key('W');
    await delay(1200);
    await key('W', 'keyUp');
    const speed = await evaluate(
      `Number(document.querySelector('#speed').textContent)`,
    );
    assert(speed > 5, `${level}: throttle must move the ship; speed=${speed}`);
    await press('Escape');
    await wait(paused);
    assert.equal(
      await evaluate('!!document.querySelector("#legend")'),
      false,
      'Steam omits the shortcut footer',
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#pause-panel [data-desktop-fullscreen]').checked`,
      ),
      window.isFullScreen(),
    );
    assert.equal(
      await evaluate('!!document.querySelector(".desktop-window-controls")'),
      false,
    );
    await click('#pause-tunes');
    assert(
      await evaluate(
        'document.activeElement.matches(".music-play") && !document.querySelector("#music-controls").hidden',
      ),
    );
    await press('Escape');
    assert(await evaluate('document.activeElement.id === "pause-tunes"'));
    assert(await evaluate(paused));
    await click('#pause-settings');
    await wait(`!!document.querySelector('[data-action="resume-session"]')`);
    assert.equal(
      await evaluate(
        `document.querySelector('[data-setting="padLayout"]').value`,
      ),
      'race',
    );
    await click('[data-action="resume-session"]');
    await wait(paused);
    await click('#resume');
    await wait(racing);
    await press('Escape');
    await wait(paused);
    await click('#home');
    await wait(menu);
    assert.equal(
      await evaluate(
        `document.querySelector('.menu-selection[data-action="circuits"] strong').textContent.length > 0`,
      ),
      true,
    );
    if (process.env.VN_PROBE_CAPTURE && level === levels.at(-1)) {
      mkdirSync(process.env.VN_PROBE_CAPTURE, { recursive: true });
      writeFileSync(
        join(process.env.VN_PROBE_CAPTURE, `${manifest.edition}-menu.png`),
        (await window.webContents.capturePage()).toPNG(),
      );
    }
    console.log(
      `PASS ${manifest.edition}: ${level} offline loading, acceleration, pause, resume, return`,
    );
    await click('[data-action="circuits"]');
  }
  await chooseLevel(defaultLevel);
  await click('[data-action="quick-race"]');
  await click('[data-action="launch"]');
  await wait(racing);
  await delay(3500);
  assert(
    await evaluate(
      `document.querySelector('#position').textContent.includes('10')`,
    ),
  );
  await press('Escape');
  await wait(paused);
  await click('#home');
  await wait(menu);
  await click('[data-action="time-trial"]');
  await click('[data-action="launch"]');
  await wait(racing);
  await delay(3500);
  await press('Escape');
  await wait(paused);
  await click('#home');
  await wait(menu);
  for (const ship of manifest.ships.filter((id) => id !== 'kestrel')) {
    await click('[data-action="ship-step"]');
    await click(`button[data-ship="${ship}"]`);
    await click('[data-action="race-tab"]');
    assert.equal(await readCareer('vertical-nova.ship'), ship);
    await click('[data-action="practice"]');
    await click('[data-action="launch"]');
    await wait(racing);
    await key('W');
    await delay(1200);
    await key('W', 'keyUp');
    assert(
      await evaluate(
        `Number(document.querySelector('#speed').textContent) > 5`,
      ),
      `${ship} accelerates`,
    );
    await press('Escape');
    await wait(paused);
    await click('#home');
    await wait(menu);
    console.log(
      `PASS ${manifest.edition}: ${ship} selection, assets and driving`,
    );
  }
  await click('[data-action="ship-step"]');
  await click('button[data-ship="kestrel"]');
  await click('[data-action="race-tab"]');
  await click('[data-action="cup-hub"]');
  if (!demo) {
    assert.equal(
      await evaluate(`document.querySelectorAll('.cup-bonus-badge').length`),
      1,
    );
    assert.equal(
      await evaluate(
        `document.querySelectorAll('[data-cup="encore"].is-bonus:not(.is-earned)').length`,
      ),
      1,
    );
  }
  assert(
    await evaluate(
      `document.body.innerText.includes(${JSON.stringify(demo ? 'Demo Cup' : 'Founders Cup')})`,
    ),
  );
  assert.equal(
    await evaluate(`document.querySelectorAll('[data-cup]').length`),
    demo ? 1 : 7,
  );
  if (demo)
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('.cup-route > li > strong')].map(name => name.textContent)`,
      ),
      ['Nacre Tempest', 'Jackpot Boulevard'],
    );
  await click('[data-action="cup-start"]');
  await wait(racing);
  await delay(3500);
  assert(
    await evaluate(
      `document.querySelector('#position').textContent.includes('10')`,
    ),
  );
  await press('Escape');
  await wait(paused);
  await click('#home');
  await wait(menu);
  assert.equal(
    await evaluate(`!!document.querySelector('[data-action="inspect"]')`),
    false,
    'The developer-only ship inspector must not ship',
  );
  await click('[data-action="garage-tab"]');
  await wait(
    `document.querySelector('.ship-preview')?.dataset.state === 'ready'`,
  );
  assert.deepEqual(
    await evaluate(`Object.keys(window).filter(k => k.startsWith('__VN'))`),
    [],
  );
  assert.equal(
    await evaluate(`!!document.querySelector('#inspection-rivals-tab')`),
    false,
  );
  await click('[data-action="race-tab"]');
  await wait(menu);
  // Controller menu action through the real adapter, with a synthetic standard pad.
  await evaluate(
    `window.__testPad={connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}; Object.defineProperty(navigator,'getGamepads',{value:()=>[window.__testPad], configurable:true}); document.querySelector('[data-action="tunes"]').focus();`,
  );
  await delay(200);
  await evaluate('window.__testPad.buttons[0].pressed=true;');
  await wait(
    `document.activeElement.matches('.music-play') && document.querySelector('[data-music-player]').hasAttribute('data-menu-active')`,
  );
  const wasPaused = await evaluate('document.querySelector("audio").paused');
  await evaluate(
    'window.__testPad.buttons[0].pressed=false; window.__testPad.buttons[8].pressed=true;',
  );
  await wait(`document.querySelector('audio').paused === ${!wasPaused}`);
  await delay(450);
  assert.equal(
    await evaluate('document.querySelector("audio").paused'),
    !wasPaused,
    'View toggles music once while held',
  );
  await evaluate(
    'window.__testPad.buttons[8].pressed=false; window.__testPad.buttons[1].pressed=true;',
  );
  await wait(`document.activeElement.matches('[data-action="tunes"]')`);
  await evaluate(
    `window.__testPad.buttons[1].pressed=false; document.querySelector('[data-action="settings"]').focus();`,
  );
  await delay(200);
  await evaluate('window.__testPad.buttons[0].pressed=true;');
  await wait(`!!document.querySelector('[data-action="settings-back"]')`);
  await evaluate(
    `const layout=document.querySelector('[data-setting="padLayout"]'); layout.value='arcade'; layout.dispatchEvent(new Event('change', { bubbles:true })); const control = document.querySelector('[data-setting="steeringDeadZone"]'); control.value = '0.22'; control.dispatchEvent(new Event('change', { bubbles:true }));`,
  );
  await wait(
    `document.querySelector('[data-list="race"] [data-bind="boost"][data-device="pad"]').textContent === 'RT' && document.querySelector('#dead-zone-value').textContent === '22%'`,
  );

  await evaluate(
    'window.__testPad.buttons[0].pressed=false; window.__testPad.buttons[1].pressed=true;',
  );
  await wait(menu);
  await evaluate(
    'delete window.__testPad; Object.defineProperty(navigator,"getGamepads",{value:()=>[], configurable:true});',
  );
  assert.equal(failures.length, 0, failures.join('\n'));
  await checkCollection();
  console.log(
    `PASS ${manifest.edition}: catalogs, tamper attempts, sandbox, CSP/assets, settings persistence, Quick Race, Time Trial, cups, garage studio and controller menus`,
  );
  await evaluate('window.verticalNovaDesktop.quit()');
}
run().catch((error) => {
  console.error(error);
  app.exit(1);
});
