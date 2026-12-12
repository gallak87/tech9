import { CONTROLLER_DEFAULTS } from '../input/gamepad.js';
import { EQUIPMENT_CONTROLS } from '../equipment/controls.js';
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
  { developer = false, artPass = false, freestyle = false } = {},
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
  return `<div class="settings-layout"><section class="settings-form">
    <div class="settings-preferences menu-card" role="group" aria-label="Preferences">
      <div class="settings-choice-row"><span>Graphics</span>${graphics}</div>
      <div class="settings-choice-row"><span>Camera</span>${cameraSwitcher(settings.cameraMode, { setting: 'cameraMode' })}</div>
      ${audio}
      <label><span>Reduced motion</span><input data-setting="reducedMotion" type="checkbox" ${settings.reducedMotion ? 'checked' : ''}></label>
    </div>
    ${controllerSettingsView(settings, { freestyle })}
  </section><section class="keyboard-guide" aria-label="Keyboard shortcuts"><h2>Keyboard</h2>${[
    [
      freestyle ? 'Freestyle' : 'Driving',
      [
        ...(freestyle
          ? [
              ['WASD', 'Throttle, brake and steer'],
              ['↑ / ↓', 'Pitch nose down / up'],
              ['← / →', 'Roll left / right'],
              ['Q / E', 'Flat spin left / right'],
            ]
          : [['WASD / Arrows', 'Throttle, brake and steer']]),
        ['Shift', 'Boost'],
        ...(!freestyle
          ? [
              [
                EQUIPMENT_CONTROLS.map(({ keyboard }) => keyboard).join(' / '),
                'Equipment slots 1–4',
              ],
              [
                EQUIPMENT_CONTROLS.map(
                  ({ alternateKeyboard }) => alternateKeyboard,
                ).join(' / '),
                'Equipment slots 1–4 (alternate)',
              ],
            ]
          : []),
        ['Space', freestyle ? 'Airbrake / rotation brake' : 'Airbrake'],
        ['Esc', 'Pause / resume'],
        ['R', 'Recover / retry'],
        ['C', 'Chase / Cockpit / Vista'],
      ],
    ],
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
    [
      'Tunes',
      [
        ['M', 'Play / pause'],
        [', / .', 'Previous / next track'],
        ['/', 'Expand player'],
      ],
    ],
  ]
    .map(
      ([title, rows]) =>
        `<h3>${title}</h3><dl>${rows.map(([key, label]) => `<div><dt><kbd>${key}</kbd></dt><dd>${label}</dd></div>`).join('')}</dl>`,
    )
    .join('')}</section></div>`;
}

export function bindSettingsPanel(
  root,
  { getSettings = loadSettings, signal } = {},
) {
  const life = new AbortController();
  bindChoiceSwitchers(root, life.signal);
  let current = { ...getSettings() };
  const sync = (next) => {
    current = { ...next };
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
  sync(current);
  const unsubscribe = subscribeSettings(sync);
  const controller = root.querySelector('.controller-settings');
  const disposeController = controller
    ? bindControllerSettings(controller, () => current)
    : () => {};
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
      if (event.target.closest('[data-action="controller-reset"]'))
        saveSettings(CONTROLLER_DEFAULTS);
    },
    { signal: life.signal },
  );
  function dispose() {
    if (life.signal.aborted) return;
    signal?.removeEventListener('abort', dispose);
    life.abort();
    unsubscribe();
    disposeController();
  }
  signal?.addEventListener('abort', dispose, { once: true });
  if (signal?.aborted) dispose();
  return dispose;
}
