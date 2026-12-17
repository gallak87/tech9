import { controllerLayout } from '../input/gamepad.js';

// A level overlay owns the cue's timing. Read it from the current frame so
// pausing, jumping to a scenario or restoring a race cannot queue stale hints.
export function createActionHint({ host, track }, sample) {
  const root = document.createElement('aside');
  root.className = 'action-hint';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-atomic', 'true');
  root.innerHTML = '<kbd></kbd><strong></strong><i aria-hidden="true"></i>';
  const key = root.querySelector('kbd');
  const instruction = root.querySelector('strong');
  const ring = root.querySelector('i');
  root.hidden = true;
  host.append(root);

  return {
    update(frame) {
      const cue =
        frame.mode === 'racing' && !frame.reviewing && sample(track, frame);
      if (!cue) {
        if (!root.hidden) root.hidden = true;
        return;
      }
      const binding = frame.gamepad
        ? controllerLayout(frame.settings)[cue.control]
        : cue.key;
      if (key.textContent !== binding) key.textContent = binding;
      if (instruction.textContent !== cue.instruction)
        instruction.textContent = cue.instruction;
      if (root.dataset.phase !== cue.phase) root.dataset.phase = cue.phase;
      // Distance drives both beats. The moving ring meets the target
      // on the first tick that accepts the corresponding action.
      ring.style.transform = frame.settings.reducedMotion
        ? 'none'
        : 'scale(' + (1 + 0.78 * (1 - cue.progress)) + ')';
      ring.style.opacity = String(0.34 + 0.66 * cue.progress);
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
