import { createSoundPreview } from '../audio/sound-preview.js';
import { REWARDS } from '../progression/catalog.js';
import {
  REWARD_TOAST_SECONDS,
  rewardToastMarkup,
} from '../progression/reward-toasts.js';
import { fleetUpgradeCue } from '../audio/sample-cues.js';
import '../progression/reward-toasts.css';
import './fleet-upgrade-inspector.css';

const previewRewards = REWARDS.filter(
  ({ kind, id }) => kind === 'enhancement' || id === 'exotic-slot',
);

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
      announcement.innerHTML = rewardToastMarkup(
        reward,
        getSettings().reducedMotion,
      );
      void sound.play(fleetUpgradeCue(reward.rarity));
      dismiss = setTimeout(stop, REWARD_TOAST_SECONDS * 1000);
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
