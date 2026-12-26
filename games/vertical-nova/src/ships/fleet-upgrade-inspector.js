import { createAudio } from '../audio/index.js';
import { FLEET_UPGRADE_SAMPLES } from '../audio/sample-cues.js';
import {
  campaignResultsView,
  layoutResults,
  renderStandings,
} from '../frontend/results.js';
import { sagaDebrief } from '../frontend/saga.js';
import { effectsVolume } from '../progression/index.js';
import { REWARDS } from '../progression/catalog.js';
import { freshProfile } from '../progression/profile.js';
import { createRewardToasts } from '../progression/reward-toasts.js';
import { OPENING } from '../progression/saga.js';
import { rewardsView } from '../progression/view.js';
import { RACE_OPPONENTS } from '../race/roster.js';
import '../progression/reward-toasts.css';
import './fleet-upgrade-inspector.css';

// Supply a finished heat directly to the campaign view. No race settlement,
// live career, world, or save is involved in an audition.
function renderPreview(content, shipId, rewards) {
  const event = OPENING.find((step) => step.id === 'debut');
  const before = { ...freshProfile(), saga: ['delivery'] };
  const after = {
    ...before,
    saga: [...before.saga, event.id],
    eventBests: { [event.id]: 1 },
  };
  const results = {
    shipId,
    playerTotalTime: 68.958,
    standings: [{ id: 'player' }, ...RACE_OPPONENTS].map(({ id, name }, i) => ({
      id,
      name,
      position: i + 1,
      totalTime: i === 0 ? 68.958 : 70.25 + i * 0.48,
      finished: true,
    })),
  };
  content.innerHTML = campaignResultsView({
    event,
    courseName: 'Costa Aurea',
    results,
    message: sagaDebrief(event, before, after, 1),
    actions: `<button type="button" class="primary" data-replay autofocus>Replay</button>
      <button type="button" data-close>Back to inspector</button>`,
  });
  const panel = content.querySelector('.result-panel');
  renderStandings(panel, results);
  layoutResults(panel, rewardsView(rewards));
}

export function createFleetUpgradeInspector({
  host,
  overlay,
  getSettings,
  getShipId,
}) {
  const controls = document.createElement('section');
  controls.className = 'inspection-fleet-upgrades';
  controls.setAttribute('aria-label', 'Reward unlock preview');
  controls.innerHTML = `<label for="inspection-fleet-upgrade">Reward unlock</label>
    <select id="inspection-fleet-upgrade"></select>
    <button type="button" data-replay-fleet-upgrade>Replay unlock</button>
    <fieldset class="unlock-count">
      <legend>Rewards together</legend>
      ${[1, 2, 3].map((n) => `<label><input type="radio" name="unlock-count" value="${n}" ${n === 1 ? 'checked' : ''}>${n}</label>`).join('')}
      <label><input type="radio" name="unlock-count" value="more">More</label>
      <select aria-label="Larger batch size"></select>
    </fieldset>`;
  const select = controls.querySelector('#inspection-fleet-upgrade');
  for (const reward of REWARDS) select.add(new Option(reward.name, reward.id));
  select.value = 'boost-2';
  const more = controls.querySelector('.unlock-count select');
  for (let n = 4; n <= REWARDS.length; n++) more.add(new Option(n, n));
  more.onchange = () => {
    controls.querySelector('[value="more"]').checked = true;
  };
  const trigger = controls.querySelector('button');
  const dialog = document.createElement('dialog');
  dialog.className = 'reward-preview';
  dialog.setAttribute('aria-label', 'Race results preview');
  const content = document.createElement('div');
  content.className = 'front-content';
  content.dataset.page = 'results';
  dialog.append(content);
  const lifetime = new AbortController();
  let rotation = REWARDS;
  let session;
  function close() {
    if (!session) return;
    session.toasts.dispose();
    void session.audio.dispose();
    session = null;
    dialog.close();
    content.replaceChildren();
    trigger.focus({ preventScroll: true });
  }
  function configure() {
    session?.audio.update({}, effectsVolume(getSettings()), false, {
      results: true,
    });
  }
  function replay() {
    const { audio, toasts, rewards } = session;
    audio.resetEnvironment();
    toasts.reset();
    toasts.show(rewards);
    content.querySelector('.earned-rewards > div').scrollTop = 0;
    dialog.scrollTop = 0;
  }
  trigger.onclick = async () => {
    if (session || !select.value) return;
    const count = controls.querySelector('input:checked').value;
    const size = Number(count === 'more' ? more.value : count);
    const selected = REWARDS[select.selectedIndex];
    // Keep the gold reveal opt-in except when previewing the entire catalog.
    // Only opening a new preview rotates the previous batch to the back.
    const extras = rotation
      .filter(
        (item) =>
          item !== selected &&
          (item.kind !== 'exotic' || size === REWARDS.length),
      )
      .slice(0, size - 1);
    const rewards = [selected, ...extras];
    rotation = [
      ...rotation.filter((item) => !rewards.includes(item)),
      ...extras,
      selected,
    ];
    renderPreview(content, getShipId(), rewards);
    const audio = createAudio({
      engine: false,
      samples: FLEET_UPGRADE_SAMPLES,
      loadLanding: false,
    });
    const toasts = createRewardToasts({ overlay: dialog, getSettings, audio });
    session = { audio, toasts, rewards, ready: false };
    replay();
    dialog.showModal();
    await audio.unlock();
    if (session?.audio !== audio) return;
    configure();
    session.ready = true;
  };
  dialog.onclick = (event) => {
    if (event.target.closest('[data-replay]')) replay();
    if (event.target.closest('[data-close]') || event.target === content)
      close();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  window.addEventListener('blur', close, { signal: lifetime.signal });
  document.addEventListener('visibilitychange', close, {
    signal: lifetime.signal,
  });
  host.append(controls);
  overlay.append(dialog);
  return {
    configure,
    update(dt) {
      if (session?.ready) session.toasts.update(dt, true);
    },
    dispose() {
      lifetime.abort();
      close();
      controls.remove();
      dialog.remove();
    },
  };
}
