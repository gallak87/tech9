import { createSoundPreview } from '../audio/sound-preview.js';
import { ENHANCEMENTS, REWARDS } from '../progression/catalog.js';
import { escapeHTML, rewardIcon } from '../progression/view.js';
import './fleet-upgrade-inspector.css';

const duration = 3500;
const previewRewards = REWARDS.filter(
  ({ kind, id }) => kind === 'enhancement' || id === 'exotic-slot',
);
const previewByRarity = {
  3: 'fleet-upgrade-tier-3-preview',
  4: 'fleet-upgrade-tier-4-preview',
};

export function createFleetUpgradeInspector({ host, overlay, getSettings }) {
  const controls = document.createElement('section');
  controls.className = 'inspection-fleet-upgrades';
  controls.setAttribute('aria-label', 'Reward unlock preview');
  controls.innerHTML = `<label for="inspection-fleet-upgrade">Reward unlock</label><select id="inspection-fleet-upgrade"></select><button type="button" data-replay-fleet-upgrade>Replay unlock</button>`;
  const select = controls.querySelector('select');
  for (const reward of previewRewards)
    select.add(new Option(reward.name, reward.id));
  if (previewRewards.some(({ id }) => id === 'boost-2'))
    select.value = 'boost-2';

  const announcement = document.createElement('div');
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-atomic', 'true');
  const sound = createSoundPreview({ getSettings });
  const lifetime = new AbortController();
  let dismiss;
  const stop = () => {
    clearTimeout(dismiss);
    announcement.replaceChildren();
    sound.stop();
  };

  controls.querySelector('button').addEventListener(
    'click',
    () => {
      const reward = previewRewards.find(({ id }) => id === select.value);
      if (!reward) return;
      stop();
      const stat = ENHANCEMENTS.find(({ id }) => id === reward.stat);
      const label = stat ? 'Fleet upgrade unlocked' : 'Exotic reward unlocked';
      const detail = stat
        ? `+${Math.round(stat.gains[reward.rank] * 100)}% total`
        : reward.description;
      const toast = document.createElement('aside');
      toast.className = `fleet-upgrade-toast hud-card rarity-${reward.rarity}`;
      toast.dataset.rewardId = reward.id;
      toast.toggleAttribute('data-reduced-motion', getSettings().reducedMotion);
      toast.innerHTML = `<span class="fleet-upgrade-glow" aria-hidden="true"></span>${rewardIcon(reward.id)}<div class="fleet-upgrade-copy"><span class="fleet-upgrade-label">${label}</span><strong class="fleet-upgrade-name">${escapeHTML(reward.name)}</strong><span class="fleet-upgrade-benefit">${escapeHTML(detail)}</span></div>`;
      announcement.append(toast);
      void sound.play(
        previewByRarity[reward.rarity] ?? 'fleet-upgrade-preview',
      );
      dismiss = setTimeout(stop, duration);
    },
    { signal: lifetime.signal },
  );
  window.addEventListener('blur', stop, { signal: lifetime.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop();
    },
    { signal: lifetime.signal },
  );
  host.append(controls);
  overlay.append(announcement);
  return {
    configure() {
      if (getSettings().reducedMotion)
        announcement.firstElementChild?.setAttribute('data-reduced-motion', '');
      sound.configure();
    },
    dispose() {
      lifetime.abort();
      clearTimeout(dismiss);
      sound.dispose();
      controls.remove();
      announcement.remove();
    },
  };
}
