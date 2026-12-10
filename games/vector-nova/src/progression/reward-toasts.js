import { ENHANCEMENTS } from './catalog.js';
import { escapeHTML, rewardIcon } from './view.js';

export const REWARD_TOAST_SECONDS = 3.5;

const labels = {
  enhancement: 'Fleet upgrade unlocked',
  ship: 'Ship unlocked',
  equipment: 'Equipment unlocked',
  trophy: 'Trophy earned',
  course: 'Course unlocked',
};

export function rewardToastMarkup(reward, reducedMotion = false) {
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
  return `<aside class="fleet-upgrade-toast hud-card rarity-${reward.rarity ?? 1}" data-reward-id="${escapeHTML(reward.id)}"${reducedMotion ? ' data-reduced-motion' : ''}><span class="fleet-upgrade-glow" aria-hidden="true"></span>${icon}<div class="fleet-upgrade-copy"><span class="fleet-upgrade-label">${escapeHTML(label)}</span><strong class="fleet-upgrade-name">${escapeHTML(reward.name)}</strong>${detail ? `<span class="fleet-upgrade-benefit">${escapeHTML(detail)}</span>` : ''}</div></aside>`;
}

export function createRewardToasts({ overlay, getSettings, play }) {
  const announcement = overlay.ownerDocument.createElement('div');
  announcement.className = 'race-reward-toasts';
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-atomic', 'true');
  announcement.hidden = true;
  overlay.append(announcement);

  let elapsed = 0;
  let items = [];
  let dismissed = [];
  let needsPaint = false;
  const shown = new Set();

  function clear() {
    elapsed = 0;
    items = [];
    dismissed = [];
    needsPaint = false;
    announcement.hidden = true;
    announcement.replaceChildren();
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
      needsPaint = true;
      return true;
    },
    get pending() {
      return items.length > 0;
    },
    update(dt, visible) {
      const hidden = !visible || !items.length;
      if (announcement.hidden !== hidden) announcement.hidden = hidden;
      if (hidden) return;
      if (needsPaint) {
        announcement.innerHTML = items
          .map((reward) =>
            rewardToastMarkup(reward, getSettings().reducedMotion),
          )
          .join('');
        const rarity = Math.max(...items.map((reward) => reward.rarity ?? 1));
        play(rarity);
        needsPaint = false;
        elapsed = 0;
        return;
      }
      elapsed += dt;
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
