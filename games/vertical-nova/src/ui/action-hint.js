import { actionLabel } from '../input/bindings.js';
import { equipmentLabel } from '../progression/catalog.js';

// Match the names printed on the touch pads and equipment buttons. Keep
// the lesson's timing, unbound instructions and remapped controls intact.
const touchActions = {
  Accelerate: { action: 'Hold Go' },
  'Repulsor incoming': { action: `Tap ${equipmentLabel('jump')}` },
  [equipmentLabel('slipstream')]: {
    detail: 'Close the gap',
    action: `Tap ${equipmentLabel('slipstream')}`,
  },
  Boost: { action: 'Slide up to Boost' },
};
export function flightHint(lesson, frame) {
  const cue = lesson?.hint(frame);
  if (cue && frame.touch && touchActions[cue.detail])
    return { ...cue, ...touchActions[cue.detail] };
  return cue;
}

function timingKey(root) {
  root.className = 'action-hint';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-atomic', 'true');
  root.innerHTML = '<kbd></kbd><strong></strong><i aria-hidden="true"></i>';
  const [key, instruction, outline] = root.children;
  return (cue, frame) => {
    const binding = actionLabel(
      frame.settings,
      frame.gamepad,
      cue.control,
    ).toUpperCase();
    if (key.textContent !== binding) key.textContent = binding;
    if (instruction.textContent !== cue.instruction)
      instruction.textContent = cue.instruction;
    // The outline meets the key on the first tick that accepts the action.
    const remaining = frame.settings.reducedMotion ? 0 : 1 - cue.progress;
    outline.style.setProperty('--remaining', remaining);
    outline.style.opacity = String(0.34 + 0.66 * cue.progress);
  };
}

function actionBanner(root) {
  root.className = 'action-banner';
  root.innerHTML =
    '<small></small><strong role="status"></strong><i aria-hidden="true"></i>';
  const [detail, action, meter] = root.children;
  return (cue, frame) => {
    root.classList.toggle('in-cockpit', Boolean(frame.cockpit));
    if (cue.accent && root.style.getPropertyValue('--accent') !== cue.accent)
      root.style.setProperty('--accent', cue.accent);
    if (action.textContent !== cue.action) action.textContent = cue.action;
    if (detail.textContent !== cue.detail) detail.textContent = cue.detail;
    meter.hidden = cue.progress === undefined;
    if (!meter.hidden)
      meter.style.setProperty('--fill', Math.min(1, cue.progress));
  };
}

// Read the level's current cue on every frame. Pausing, changing scenarios and
// replaying a race must never leave an instruction from the preceding frame.
export function createActionHint(
  { host, track, showCountdown = false },
  sample,
  layout = 'key',
) {
  const root = document.createElement('aside');
  const render = layout === 'banner' ? actionBanner(root) : timingKey(root);
  root.hidden = true;
  host.append(root);
  return {
    update(frame) {
      const visible =
        frame.mode === 'racing' ||
        (showCountdown && frame.mode === 'countdown');
      const cue = visible && !frame.reviewing && sample(track, frame);
      if (!cue) {
        if (!root.hidden) root.hidden = true;
        return;
      }
      if (root.dataset.phase !== cue.phase) root.dataset.phase = cue.phase;
      render(cue, frame);
      if (root.hidden) root.hidden = false;
    },
    reset() {
      root.hidden = true;
    },
    dispose() {
      root.remove();
    },
  };
}
