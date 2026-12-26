import './race-controls.css';
import {
  bindChoiceSwitchers,
  cameraSwitcher,
  choiceSwitcher,
  graphicsChoices,
  setChoiceValue,
} from '../ui/choice-switcher.js';
import {
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '../progression/index.js';
import {
  controllerSettingsView,
  bindControllerSettings,
} from './controller-settings.js';
import './menu-select.css';
import './preferences-theme.css';

export function settingsView(
  settings,
  { developer = false, artPass = false, freestyle = false, loadout } = {},
) {
  const audio = [
    ['masterVolume', 'Master volume'],
    ['volume', 'Game SFX'],
    ['musicVolume', 'Tunes'],
  ]
    .map(
      ([key, label]) =>
        `<label><span>${label}</span><span class="audio-volume-control"><output for="setting-${key}" data-setting-output="${key}">${Math.round(settings[key] * 100)}%</output><input id="setting-${key}" aria-label="${label}" data-setting="${key}" type="range" min="0" max="1" step=".01" value="${settings[key]}"></span></label>`,
    )
    .join('');
  const graphics = choiceSwitcher(
    'Graphics',
    graphicsChoices,
    settings.quality,
    { setting: 'quality' },
  );
  return `<div class="preferences">
    <nav aria-label="Settings sections" class="preferences-tabs">
      <button data-tab="controls" aria-pressed="true">Race Controls</button><button data-tab="audio" aria-pressed="false">Audio &amp; Video</button><button data-tab="gameplay" aria-pressed="false">Gameplay</button>
    </nav>
    <section data-panel="controls">${controllerSettingsView({ freestyle, loadout })}</section>
    <section data-panel="audio" hidden><div class="settings-layout"><div class="settings-form"><div class="settings-preferences menu-card">
      <div class="settings-choice-row"><span>Graphics</span>${graphics}</div>
      ${audio}
    </div></div><section class="keyboard-guide"><h2>Tunes</h2><dl><div><dt><kbd>M</kbd></dt><dd>Play / pause</dd></div><div><dt><kbd>, / .</kbd></dt><dd>Previous / next track</dd></div><div><dt><kbd>/</kbd></dt><dd>Expand player</dd></div></dl></section></div></section>
    <section data-panel="gameplay" hidden><div class="settings-layout"><div class="settings-form"><div class="settings-preferences menu-card">
      <div class="settings-choice-row"><span>Camera</span>${cameraSwitcher(settings.cameraMode, { setting: 'cameraMode' })}</div>
      <label><span>Reduced motion</span><input data-setting="reducedMotion" type="checkbox" ${settings.reducedMotion ? 'checked' : ''}></label>
    </div></div><section class="keyboard-guide"><h2>Keyboard</h2>${[
      [
        'Menus',
        [
          ['Tab / Shift Tab', 'Move between controls'],
          ['↑ / ↓', 'Move between actions'],
          ['← / →', 'Browse choices'],
          ['Home / End', 'First / last choice'],
          ['Enter / Space', 'Select or activate'],
          ['Esc', 'Back / cancel loading'],
          ['S', 'Open settings'],
        ],
      ],
      ...(!import.meta.env?.VN_DESKTOP && (developer || artPass)
        ? [
            [
              'Free camera',
              [
                ['F', 'Enter / leave free camera'],
                ['WASD / Arrows', 'Move'],
                ['Q / E', 'Move down / up'],
                ['Drag', 'Look around'],
                ['P', 'Toggle live dev tools / FPS'],
                ['Esc', 'Close dev tools, then leave free camera'],
              ],
            ],
          ]
        : []),
    ]
      .map(
        ([title, rows]) =>
          `<h3>${title}</h3><dl>${rows.map(([key, label]) => `<div><dt><kbd>${key}</kbd></dt><dd>${label}</dd></div>`).join('')}</dl>`,
      )
      .join('')}</section></div></section></div>`;
}

export function bindSettingsPanel(
  root,
  { getSettings = loadSettings, signal } = {},
) {
  const life = new AbortController();

  let current = { ...getSettings() };
  const updateControls = bindControllerSettings(
    root,
    () => current,
    life.signal,
  );
  const sync = (next) => {
    current = { ...next };
    updateControls();
    document.body.classList.toggle('reduced-motion', current.reducedMotion);
    for (const control of root.querySelectorAll('[data-setting]')) {
      const value = current[control.dataset.setting];
      if (control.matches('[data-choice]')) setChoiceValue(control, value);
      else if (control.type === 'checkbox') control.checked = value;
      else control.value = value;
    }
    for (const output of root.querySelectorAll('[data-setting-output]'))
      output.textContent = `${Math.round(current[output.dataset.settingOutput] * 100)}%`;
  };
  const unsubscribe = subscribeSettings(sync);
  root.addEventListener(
    'keydown',
    (e) => {
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
        return;
      const item = e.target;
      const horizontal = e.code === 'ArrowLeft' || e.code === 'ArrowRight';
      if (horizontal && item.matches('select,input,[data-choice]')) return;
      const list = [
        ...root.querySelectorAll('button,input,select,[data-choice]'),
      ].filter(
        (el) => el.tabIndex >= 0 && !el.disabled && !el.closest('[hidden]'),
      );
      const step = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
      let target = list[list.indexOf(item) + step];
      const row = item.closest('.mapping-row');
      if (!horizontal && row) {
        const column = [...row.querySelectorAll('button')].indexOf(item);
        const rows = [
          ...row.parentElement.querySelectorAll('.mapping-row:not(.fixed-row)'),
        ];
        const next = rows[rows.indexOf(row) + step];
        if (next) {
          const options = [...next.querySelectorAll('button')];
          target =
            item.dataset.device === 'pad'
              ? options.at(-1)
              : options[Math.min(column, options.length - 2)];
        } else if (step === 1)
          target = root.querySelector('[data-setting="padLayout"]');
        else
          target = root.querySelector(
            '[data-mode-choice][aria-pressed="true"]',
          );
      }
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      target.focus();
    },
    { signal: life.signal },
  );
  bindChoiceSwitchers(root, life.signal);
  function save(control) {
    const key = control.dataset.setting;
    if (!key) return;
    const value =
      control.type === 'checkbox'
        ? control.checked
        : control.type === 'range'
          ? Number(control.value)
          : (control.dataset.value ?? control.value);
    if (current[key] !== value) saveSettings({ [key]: value });
  }
  root.addEventListener(
    'input',
    (event) => {
      if (event.target.type === 'range') save(event.target);
    },
    { signal: life.signal },
  );
  root.addEventListener('change', (event) => save(event.target), {
    signal: life.signal,
  });
  root.addEventListener(
    'click',
    (event) => {
      const tab = event.target.closest('[data-tab]');
      if (!tab) return;
      for (const option of root.querySelectorAll('[data-tab]'))
        option.setAttribute('aria-pressed', String(option === tab));
      for (const panel of root.querySelectorAll('[data-panel]'))
        panel.hidden = panel.dataset.panel !== tab.dataset.tab;
    },
    { signal: life.signal },
  );
  function dispose() {
    if (life.signal.aborted) return;
    signal?.removeEventListener('abort', dispose);
    life.abort();
    unsubscribe();
  }
  signal?.addEventListener('abort', dispose, { once: true });
  if (signal?.aborted) dispose();
  return dispose;
}
