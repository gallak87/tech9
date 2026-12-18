import { actionLabel } from '../../input/bindings.js';
import { panelCue } from './panels.js';

export function polarityHint(track, frame) {
  const cue = panelCue(track, frame);
  if (!cue) return null;
  const { panel, upper, ahead, held } = cue;
  const deck = upper ? 'floor' : 'ceiling';
  const key = actionLabel(frame.settings, frame.gamepad, 'airbrake');
  // A brake held through the gate needs a fresh press to transfer.
  if (held) return { deck, key, text: 'Release to rearm', active: false };
  const active = ahead <= 0;
  const text = panel.returnOnly
    ? active
      ? 'Tap or auto-return'
      : 'Auto-return ahead'
    : active
      ? 'Tap for ' + deck
      : deck + ' ahead';
  return { deck, key, text, active };
}

// Keep the overhead sign and both roads in view while the key lights up.
export async function createNarrowsOverlay({ host, track }) {
  const style = document.createElement('style');
  style.textContent = (await import('./ui.css?inline')).default;
  const root = document.createElement('aside');
  root.className = 'narrows-shift';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-atomic', 'true');
  root.innerHTML = '<kbd></kbd><span></span>';
  const [key, text] = root.children;
  root.hidden = true;
  host.append(style, root);
  return {
    update(frame) {
      const hint = polarityHint(track, frame);
      if (!hint) {
        if (!root.hidden) root.hidden = true;
        return;
      }
      if (key.textContent !== hint.key) key.textContent = hint.key;
      if (text.textContent !== hint.text) text.textContent = hint.text;
      if (root.dataset.deck !== hint.deck) root.dataset.deck = hint.deck;
      root.classList.toggle('active', hint.active);
      if (root.hidden) root.hidden = false;
    },
    reset() {
      root.hidden = true;
    },
    dispose() {
      style.remove();
      root.remove();
    },
  };
}
