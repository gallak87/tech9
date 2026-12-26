import {
  CONTROLLER_DEFAULTS,
  CONTROLLER_PRESETS,
  actionNames,
  bindings,
  buttonName,
  slots,
  glyphFamily,
} from '../input/bindings.js';
import { readGamepad, steeringAxis } from '../input/gamepad.js';
import { saveSettings } from '../progression/index.js';
import { equipmentById } from '../progression/catalog.js';
import {
  bindingButton,
  captureBinding,
  updateBindingButtons,
} from './rebind.js';

function rows(flight, loadout) {
  const keyboard = bindings({}, false, flight);
  function row(action, keys = [action], label = actionNames[action]) {
    const item = equipmentById(loadout[slots.indexOf(action)]);
    return `<div class="mapping-row"><span>${label}${item ? ' · ' + item.name : ''}</span><div>${keys.map((key) => bindingButton(key, false, flight) + (keyboard[key + 'Alt'] ? bindingButton(key + 'Alt', false, flight) : '')).join('')}</div>${bindingButton(action, true, flight)}</div>`;
  }
  return `<section class="mapping-list" data-list="${flight ? 'freestyle' : 'race'}">
  <header><span>Action</span><span>Keyboard</span><span>Controller</span></header>
  ${row('throttle')}${row('brake')}${row('steer', ['left', 'right'])}${row('boost')}${row('airbrake', undefined, flight ? 'Rotation brake' : undefined)}
  <h3>${flight ? 'Flight' : 'Equipment'}</h3>
  ${flight ? row('attitude', ['pitchDown', 'pitchUp', 'rollLeft', 'rollRight']) + row('spinLeft') + row('spinRight') : slots.map((action) => row(action)).join('')}
  <h3>Session</h3>${row('camera')}${row('restart')}
  <div class="mapping-row fixed-row"><span>Pause</span><span>Esc</span><span data-pad-label="9"></span></div>
  </section>`;
}
export function controllerSettingsView({ freestyle, loadout = [] }) {
  return `<div class="controls-editor" data-mode="${freestyle ? 'freestyle' : 'race'}">
  <section><div class="mapping-header"><div class="mode-switch"><button data-mode-choice="race">Race</button><button data-mode-choice="freestyle">Freestyle</button></div><small>Select a binding to change it</small></div>
  ${rows(false, loadout)}${rows(true, loadout)}</section>
  <aside class="controller-settings">
    <h2>Controller</h2><p class="controller-status"></p>
    <label>Layout<select data-setting="padLayout">${Object.entries(
      CONTROLLER_PRESETS,
    )
      .map(([key, value]) => `<option value="${key}">${value.name}</option>`)
      .join('')}<option disabled value="custom">Custom</option></select></label>
    <label>Button icons<select data-setting="glyphStyle"><option value="auto">Automatic</option><option value="xbox">Xbox</option><option value="playstation">PlayStation</option><option value="generic">Generic</option></select></label>
    <div class="stick-calibration">
    <label for="steering-dead-zone">Steering dead zone <output id="dead-zone-value"></output></label>
    <input id="steering-dead-zone" aria-label="Steering dead zone" data-setting="steeringDeadZone" type="range" min="0" max="0.4" step=".01">
    <div class="stick-test" aria-label="Live steering test"><div class="stick-meter" aria-hidden="true"><span class="stick-dead-zone"></span><i></i></div><p><span>Stick <b data-stick-value>0%</b></span><span>Steering <b data-steering-value>0%</b></span></p></div>
    </div>
    <p>Hold the recovery button for 0.65 s. Menu controls stay fixed.</p>
    <p><b data-pad-label="0"></b> Confirm&emsp; <b data-pad-label="1"></b> Back&emsp; <b data-pad-label="8"></b> Music</p>
    <h3>Restore defaults</h3>
    <div class="control-reset"><button data-reset="keyboard">Keyboard</button><button data-reset="pad">Controller</button></div>
    <p>Layouts and resets apply to both modes.</p>
  </aside></div>`;
}
export function bindControllerSettings(root, getSettings, signal) {
  const editor = root.querySelector('.controls-editor');
  const buttons = [...editor.querySelectorAll('[data-bind]')];
  const find = (selector) => editor.querySelector(selector);
  const text = (selector, value) => {
    const el = find(selector);
    if (el.textContent !== value) el.textContent = value;
  };
  const mode = () => editor.dataset.mode === 'freestyle';
  function sync() {
    const settings = getSettings();
    updateBindingButtons(editor, settings);
    for (const node of editor.querySelectorAll('[data-pad-label]'))
      node.textContent = buttonName(+node.dataset.padLabel, settings);
    for (const button of editor.querySelectorAll('[data-mode-choice]'))
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.modeChoice === editor.dataset.mode),
      );
    for (const list of editor.querySelectorAll('[data-list]'))
      list.hidden = list.dataset.list !== editor.dataset.mode;
    const zone = find('.stick-dead-zone');
    zone.style.left = (1 - settings.steeringDeadZone) * 50 + '%';
    zone.style.width = settings.steeringDeadZone * 100 + '%';
    text('#dead-zone-value', Math.round(settings.steeringDeadZone * 100) + '%');
  }
  editor.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.bind) captureBinding(button);
      if (button.dataset.modeChoice) {
        editor.dataset.mode = button.dataset.modeChoice;
        sync();
      }
      if (button.dataset.reset === 'keyboard')
        saveSettings({ keyboardBindings: null });
      if (button.dataset.reset === 'pad') {
        saveSettings({
          ...CONTROLLER_DEFAULTS,
          keyboardBindings: getSettings().keyboardBindings,
        });
      }
    },
    { signal },
  );
  const pressed = new Set();
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.isTrusted) pressed.add(e.code);
    },
    { signal, capture: true },
  );
  window.addEventListener('keyup', (e) => pressed.delete(e.code), { signal });
  window.addEventListener('blur', () => pressed.clear(), { signal });
  window.addEventListener('vn-input-device', sync, { signal });
  let frame;
  function poll() {
    frame = requestAnimationFrame(poll);
    if (editor.parentElement.hidden) return;
    const pad = readGamepad();
    const settings = getSettings();
    const layout = bindings(settings, true, mode());
    const axis = pad?.axes[layout.steer === 'left' ? 0 : 2] ?? 0;
    const steer = steeringAxis(axis, settings.steeringDeadZone);
    const family = {
      playstation: 'PlayStation',
      xbox: 'Xbox',
      generic: 'Generic',
    }[glyphFamily(settings)];
    text(
      '.controller-status',
      pad ? `Connected · ${family} icons` : 'Connect a controller to test',
    );
    text('[data-stick-value]', Math.round(axis * 100) + '%');
    text('[data-steering-value]', Math.round(steer * 100) + '%');
    find('.stick-meter i').style.left = (axis + 1) * 50 + '%';
    for (const button of buttons) {
      const { bind, device, freestyle } = button.dataset;
      if ((freestyle === 'true') !== mode()) continue;
      const value = layout[bind];
      const offset = value === 'left' ? 0 : 2;
      const active =
        device === 'keyboard'
          ? pressed.has(bindings(settings, false, mode())[bind])
          : typeof value === 'string'
            ? Math.hypot(pad?.axes[offset] ?? 0, pad?.axes[offset + 1] ?? 0) >
              0.2
            : pad?.buttons[value]?.pressed;
      button.classList.toggle('is-active', !!active);
    }
  }
  poll();
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), {
    once: true,
  });
  return sync;
}
