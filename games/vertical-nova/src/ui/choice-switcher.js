import { escapeHTML as escape } from './html.js';
import { DRIVING_CAMERAS } from '../camera/modes.js';
import './choice-switcher.css';

export const graphicsChoices = [
  ['high', 'High'],
  ['low', 'Low'],
];

const cameraChoices = DRIVING_CAMERAS.map((mode) => [
  mode,
  mode[0].toUpperCase() + mode.slice(1),
]);

export function cameraSwitcher(value, options) {
  return choiceSwitcher('Camera', cameraChoices, value, options);
}

export function choiceSwitcher(
  label,
  options,
  value,
  { id, setting, describedBy } = {},
) {
  const index = Math.max(
    0,
    options.findIndex(([key]) => key === value),
  );
  const [key, text] = options[index];
  const arrow = (step, name, disabled) =>
    `<button type="button" data-choice-step="${step}" tabindex="-1" aria-label="${name} ${escape(label)}"${disabled ? ' disabled' : ''}></button>`;
  return `<div class="choice-switcher">
    ${arrow(-1, 'Previous', index === 0)}
    <span data-choice="${escape(JSON.stringify(options))}" data-value="${escape(key)}"${id ? ` id="${escape(id)}"` : ''}${setting ? ` data-setting="${escape(setting)}"` : ''} tabindex="0" role="spinbutton" aria-label="${escape(label)}"${describedBy ? ` aria-describedby="${escape(describedBy)}"` : ''} aria-valuemin="1" aria-valuemax="${options.length}" aria-valuenow="${index + 1}" aria-valuetext="${escape(text)}">${escape(text)}</span>
    ${arrow(1, 'Next', index === options.length - 1)}
  </div>`;
}

export function setChoiceValue(control, value) {
  if (control.dataset.value === value) return false;
  const options = JSON.parse(control.dataset.choice);
  const index = options.findIndex(([key]) => key === value);
  if (index < 0) return false;
  const [, text] = options[index];
  control.dataset.value = value;
  control.textContent = text;
  control.setAttribute('aria-valuenow', index + 1);
  control.setAttribute('aria-valuetext', text);
  control.previousElementSibling.disabled = index === 0;
  control.nextElementSibling.disabled = index === options.length - 1;
  return true;
}

export function bindChoiceSwitchers(root, signal) {
  function choose(control, step) {
    const options = JSON.parse(control.dataset.choice);
    const index = options.findIndex(([key]) => key === control.dataset.value);
    const next = Math.max(0, Math.min(options.length - 1, index + step));
    if (setChoiceValue(control, options[next][0]))
      control.dispatchEvent(new Event('change', { bubbles: true }));
  }
  root.addEventListener(
    'click',
    (event) => {
      const arrow = event.target.closest('[data-choice-step]');
      if (!arrow) return;
      const control = arrow.parentElement.querySelector('[data-choice]');
      control.focus({ preventScroll: true });
      choose(control, Number(arrow.dataset.choiceStep));
    },
    { signal },
  );
  root.addEventListener(
    'keydown',
    (event) => {
      const control = event.target.closest('[data-choice]');
      if (!control || event.altKey || event.ctrlKey || event.metaKey) return;
      const step = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowDown: -1,
        ArrowUp: 1,
        Home: -Infinity,
        End: Infinity,
      }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      choose(control, step);
    },
    { signal },
  );
}
