import {
  CONTROLLER_PRESETS,
  controllerLayout,
  readGamepad,
  steeringAxis,
  stickAxis,
} from '../input/gamepad.js';
import { choiceSwitcher } from '../ui/choice-switcher.js';

export function controllerSettingsView(settings, { freestyle = false } = {}) {
  const layout = choiceSwitcher(
    'Button layout',
    Object.entries(CONTROLLER_PRESETS).map(([id, preset]) => [id, preset.name]),
    settings.controllerPreset,
    { setting: 'controllerPreset' },
  );
  return `<section class="controller-settings" aria-labelledby="controller-heading">
    <h2 id="controller-heading">Controller</h2>
    <p class="controller-status" role="status">Connect a controller to test.</p>
    <div class="settings-choice-row"><span>Button layout</span>${layout}</div>
    <div class="controller-guide keyboard-guide"><dl>${[
      ['throttle', 'Throttle'],
      ['brake', 'Brake'],
      ['boost', 'Boost'],
      ['airbrake', freestyle ? 'Airbrake / rotation brake' : 'Airbrake'],
    ]
      .map(
        ([action, label]) =>
          `<div><dt><kbd data-controller-action="${action}"></kbd></dt><dd>${label}</dd></div>`,
      )
      .join('')}
    <div><dt><kbd>Left stick</kbd></dt><dd>Steer</dd></div>
    <div><dt><kbd>Right stick click</kbd></dt><dd>Chase / Cockpit / Vista</dd></div>
    ${freestyle ? '<div><dt><kbd>Right stick ↑ / ↓</kbd></dt><dd>Pitch nose down / up</dd></div><div><dt><kbd>Right stick ← / →</kbd></dt><dd>Roll left / right</dd></div><div><dt><kbd>X / Y</kbd></dt><dd>Flat spin left / right</dd></div>' : '<div><dt><kbd>X / Y / D-pad ← / →</kbd></dt><dd>Equipment 1 / 2 / 3 / 4</dd></div>'}
    <div><dt><kbd>Menu / Start</kbd></dt><dd>Pause / resume</dd></div>
    <div><dt><kbd>View / Select</kbd></dt><dd>Music play / pause</dd></div>
    <div><dt><kbd>D-pad / stick</kbd></dt><dd>Navigate menus</dd></div>
    <div><dt><kbd>A / B</kbd></dt><dd>Confirm / back</dd></div></dl>
    ${freestyle ? '<p>Equipment is disabled in Freestyle.</p>' : ''}</div>
    <label for="steering-dead-zone"><span>Steering dead zone <small id="dead-zone-help">Increase to reduce stick drift.</small></span><span class="dead-zone-control"><output for="steering-dead-zone" id="dead-zone-value"></output><input id="steering-dead-zone" data-setting="steeringDeadZone" type="range" min="0" max="0.4" step="0.01" value="${settings.steeringDeadZone}" aria-describedby="dead-zone-help"></span></label>
    <p>D-pad: adjust · Left stick: test</p><div class="stick-test" aria-label="Live steering test"><div class="stick-test-heading"><span>Stick test</span><span class="stick-zone-key">Dead zone</span></div><div class="stick-meter" aria-hidden="true"><span class="stick-dead-zone"></span><i></i></div><p><span>Stick <b data-stick-value>0%</b></span><span>Steering <b data-steering-value>0%</b></span></p></div>
    <button data-action="controller-reset">Reset controller defaults</button>
  </section>`;
}
export function bindControllerSettings(root, getSettings) {
  let frame;
  const setText = (selector, value) => {
    const element = root.querySelector(selector);
    if (element.textContent !== value) element.textContent = value;
  };
  function poll() {
    const settings = getSettings();
    const pad = readGamepad();
    const axis = stickAxis(pad?.axes[0]);
    const steer = steeringAxis(axis, settings.steeringDeadZone);
    for (const [action, label] of Object.entries(controllerLayout(settings)))
      setText(`[data-controller-action="${action}"]`, label);
    setText(
      '.controller-status',
      pad ? 'Controller connected' : 'Connect a controller to test.',
    );
    setText(
      '#dead-zone-value',
      `${Math.round(settings.steeringDeadZone * 100)}%`,
    );
    setText('[data-stick-value]', `${Math.round(axis * 100)}%`);
    setText('[data-steering-value]', `${Math.round(steer * 100)}%`);
    root.querySelector('.stick-meter i').style.left = `${(axis + 1) * 50}%`;
    const zone = root.querySelector('.stick-dead-zone');
    zone.style.left = `${(1 - settings.steeringDeadZone) * 50}%`;
    zone.style.width = `${settings.steeringDeadZone * 100}%`;
    frame = requestAnimationFrame(poll);
  }
  poll();
  return () => cancelAnimationFrame(frame);
}
