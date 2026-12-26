import {
  actionNames,
  bindings,
  buttonName,
  keyName,
  rebind,
  validButton,
} from '../input/bindings.js';
import { readGamepad } from '../input/gamepad.js';
import { loadSettings, saveSettings } from '../progression/index.js';

const name = (action) =>
  actionNames[action.replace(/Alt$/, '')] +
  (action.endsWith('Alt') ? ' (alternate)' : '');
export function bindingButton(action, pad, freestyle = false) {
  return `<button type="button" data-bind="${action}" data-device="${pad ? 'pad' : 'keyboard'}" data-freestyle="${freestyle}"></button>`;
}
export function updateBindingButtons(root, settings) {
  for (const button of root.querySelectorAll('[data-bind]')) {
    const { bind, device, freestyle } = button.dataset;
    const pad = device === 'pad';
    const code = bindings(settings, pad, freestyle === 'true')[bind];
    const value = pad ? buttonName(code, settings) : keyName(code);
    button.dataset.face = String(pad && code < 4);
    button.textContent = value;
    button.setAttribute(
      'aria-label',
      `${name(bind)}, ${pad ? 'controller' : 'keyboard'}, ${value}. Rebind`,
    );
  }
}

// The dialog owns all inputs, including B and D-pad. Only Menu and Escape
// are reserved during capture. The menu reader consumes the same button edges.
export function captureBinding(button) {
  const { bind, device, freestyle } = button.dataset;
  const pad = device === 'pad',
    flight = freestyle === 'true';
  const settings = loadSettings();
  const previous = bindings(settings, pad, flight)[bind];
  const stick = pad && typeof previous === 'string';
  const dialog = document.createElement('dialog');
  dialog.className = 'binding-dialog';
  dialog.dataset.listening = device;
  dialog.setAttribute('aria-labelledby', 'binding-title');
  dialog.innerHTML = `<small>${flight ? 'Freestyle' : 'Race'} / ${pad ? 'Controller' : 'Keyboard'}</small>
    <h2 id="binding-title">${name(bind)}</h2>
    <p role="status">${stick ? 'Move the left or right stick' : pad ? 'Press a button or trigger' : 'Press a key'}</p>
    <small>${bind.startsWith('equipment') ? 'Applies to all ships · ' : ''}Esc / ${buttonName(9, settings)} to cancel</small>
    <div><button autofocus>Cancel</button><button hidden>Swap</button></div>`;
  document.body.append(dialog);
  const [cancel, swap] = dialog.querySelectorAll('button');
  const status = dialog.querySelector('p');
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => {
    dialog.remove();
    if (button.isConnected) button.focus({ preventScroll: true });
  };
  dialog.showModal();
  function accept(value) {
    if (value === previous) {
      dialog.close();
      return;
    }
    const proposal = rebind(settings, pad, flight, bind, value);
    if (!proposal) {
      status.textContent = 'Reserved or unsupported input. Try another.';
      return;
    }
    const apply = () => {
      saveSettings(proposal.changes);
      dialog.close();
    };
    if (!proposal.conflict) {
      apply();
      return;
    }
    delete dialog.dataset.listening;
    const label = (code) => (pad ? buttonName(code, settings) : keyName(code));
    status.textContent = `${name(bind)} → ${label(value)} · ${name(proposal.conflict)} → ${label(previous)}`;
    swap.hidden = false;
    swap.onclick = apply;
    swap.focus();
  }
  dialog.onkeydown = (e) => {
    if (e.code === 'Escape') return;
    if (!dialog.dataset.listening) {
      if (e.code.startsWith('Arrow')) {
        e.preventDefault();
        (e.target === swap ? cancel : swap).focus();
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (!pad && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey)
      accept(e.code);
  };
  let ready = false;
  dialog.addEventListener('vn-capture', () => {
    const controller = readGamepad();
    if (!controller) {
      if (pad) status.textContent = 'Connect a controller to bind this action.';
      ready = false;
      return;
    }
    const index = controller.buttons.findIndex(
      (b) => b.pressed || b.value > 0.5,
    );
    const axis = controller.axes.findIndex((v) => Math.abs(v) > 0.65);
    if (!ready) {
      ready = index === -1 && axis === -1;
      if (pad && ready)
        status.textContent = stick
          ? 'Move the left or right stick'
          : 'Press a button or trigger';
      return;
    }
    if (!pad) return;
    if (stick) {
      if (axis >= 0 && axis < 4) accept(axis < 2 ? 'left' : 'right');
    } else if (validButton(index)) accept(index);
  });
}
