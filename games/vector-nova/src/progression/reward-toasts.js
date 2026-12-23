import { fleetUpgradeCue } from '../audio/sample-cues.js';
import { ENHANCEMENTS } from './catalog.js';
import { escapeHTML, rewardIcon, rewardSequence } from './view.js';

export const REWARD_TOAST_SECONDS = 3.5;
// Both recordings hit at 515 ms. Cue the first visible frame just ahead
// of the hit to account for the next display refresh.
const REWARD_REVEAL_SECONDS = 0.5;

const labels = {
  enhancement: 'Fleet upgrade unlocked',
  ship: 'Ship unlocked',
  equipment: 'Equipment unlocked',
  trophy: 'Trophy earned',
  course: 'Course unlocked',
};

export function rewardToastMarkup(reward, reducedMotion = false, delay = 0) {
  const stat =
    reward.kind === 'enhancement' &&
    ENHANCEMENTS.find(({ id }) => id === reward.stat);
  const label = reward.label ?? labels[reward.kind] ?? 'Exotic reward unlocked';
  const detail = stat
    ? `+${Math.round(stat.gains[reward.rank] * 100)}% total`
    : reward.description;
  const icon = reward.iconURL
    ? `<img class="reward-icon" src="${escapeHTML(reward.iconURL)}" alt="" aria-hidden="true" decoding="async">`
    : rewardIcon(reward.id);
  return `<aside class="fleet-upgrade-toast hud-card rarity-${reward.rarity ?? 1}" data-reward-id="${escapeHTML(reward.id)}"${reducedMotion ? ' data-reduced-motion' : ''} style="--reward-delay:${delay}ms"><span class="fleet-upgrade-glow" aria-hidden="true"></span>${icon}<div class="fleet-upgrade-copy"><span class="fleet-upgrade-label">${escapeHTML(label)}</span><strong class="fleet-upgrade-name">${escapeHTML(reward.name)}</strong>${detail ? `<span class="fleet-upgrade-benefit">${escapeHTML(detail)}</span>` : ''}</div></aside>`;
}

export function createRewardToasts({ overlay, getSettings, audio }) {
  const announcement = overlay.ownerDocument.createElement('div');
  announcement.className = 'race-reward-toasts';
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-atomic', 'true');
  announcement.hidden = true;
  overlay.append(announcement);

  let elapsed = 0;
  let items = [];
  let dismissed = [];
  let phase = 'idle';
  const shown = new Set();

  function clear() {
    elapsed = 0;
    items = [];
    dismissed = [];
    phase = 'idle';
    announcement.setAttribute('aria-busy', 'false');
    announcement.hidden = true;
    announcement.replaceChildren();
  }

  function reveal(onDismiss) {
    if (phase !== 'waiting') return false;
    if (onDismiss) dismissed.push(onDismiss);
    phase = 'intro';
    elapsed = 0;
    announcement.hidden = false;
    const { reducedMotion } = getSettings();
    announcement.innerHTML = rewardSequence(items)
      .map(({ reward, delay }) =>
        rewardToastMarkup(reward, reducedMotion, delay),
      )
      .join('');
    const rarity = Math.max(...items.map((reward) => reward.rarity ?? 1));
    audio.event({ type: fleetUpgradeCue(rarity) });
    return true;
  }

  return {
    show(rewards, { onDismiss } = {}) {
      const fresh = [];
      for (const reward of rewards) {
        if (shown.has(reward.id)) continue;
        shown.add(reward.id);
        fresh.push(reward);
      }
      if (!fresh.length) return false;
      items.push(...fresh);
      if (onDismiss) dismissed.push(onDismiss);
      phase = 'waiting';
      announcement.setAttribute('aria-busy', 'true');
      return true;
    },
    reveal,
    get waiting() {
      return phase === 'waiting';
    },
    get pending() {
      return items.length > 0;
    },
    update(dt, visible) {
      const hidden =
        !visible ||
        !items.length ||
        (phase === 'waiting' && audio.finishPlaying());
      if (!hidden && phase === 'waiting') {
        reveal();
        return;
      }
      if (announcement.hidden !== hidden) announcement.hidden = hidden;
      if (hidden) return;
      elapsed += dt;
      if (phase === 'intro') {
        // Muted and unavailable audio keep the same visual rhythm.
        if ((audio.rewardElapsed() ?? elapsed) < REWARD_REVEAL_SECONDS) return;
        phase = 'revealed';
        announcement.setAttribute('aria-busy', 'false');
      }
      if (elapsed < REWARD_TOAST_SECONDS) return;
      const callbacks = dismissed;
      clear();
      callbacks.forEach((finish) => finish());
    },
    reset() {
      clear();
      shown.clear();
    },
    dismiss: clear,
    dispose() {
      clear();
      announcement.remove();
    },
  };
}
