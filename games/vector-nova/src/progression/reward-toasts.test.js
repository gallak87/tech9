import test from 'node:test';
import assert from 'node:assert/strict';
import { REWARDS } from './catalog.js';
import {
  createRewardToasts,
  REWARD_TOAST_SECONDS,
  rewardToastMarkup,
} from './reward-toasts.js';

const reward = REWARDS.find(({ id }) => id === 'speed-1');

function setup() {
  const played = [];
  const node = {
    setAttribute() {},
    replaceChildren() {
      this.innerHTML = '';
    },
    remove() {
      this.removed = true;
    },
  };
  const toasts = createRewardToasts({
    overlay: {
      ownerDocument: { createElement: () => node },
      append() {},
    },
    getSettings: () => ({ reducedMotion: true }),
    play: (rarity) => played.push(rarity),
  });
  return { toasts, node, played };
}

test('a settled reward waits for visible gameplay and keeps the full visible dwell', () => {
  const { toasts, node, played } = setup();
  let dismissed = 0;
  assert.equal(toasts.show([reward], { onDismiss: () => dismissed++ }), true);
  toasts.update(10, false);
  assert.equal(node.hidden, true);
  assert.deepEqual(played, []);
  assert.equal(toasts.pending, true);
  toasts.update(0, true);
  assert.equal(node.hidden, false);
  assert.match(node.innerHTML, /data-reward-id="speed-1" data-reduced-motion/);
  assert.deepEqual(played, [reward.rarity]);
  assert.equal(toasts.show([reward]), false);
  toasts.update(1, true);
  toasts.update(10, false);
  assert.equal(dismissed, 0);
  toasts.update(REWARD_TOAST_SECONDS - 1, true);
  assert.equal(toasts.pending, false);
  assert.equal(node.hidden, true);
  assert.equal(dismissed, 1);
  assert.equal(toasts.show([reward]), false);
  assert.deepEqual(played, [reward.rarity]);
});

test('a real trophy can share the toast batch with fleet upgrades', () => {
  const trophy = {
    id: 'trophy-founders',
    label: 'Trophy earned',
    name: 'Founders Cup',
    rarity: 3,
    iconURL: '/assets/menu/cups/founders-trophy.webp',
    description: 'Added to your trophy cabinet.',
  };
  assert.match(rewardToastMarkup(trophy), /founders-trophy.webp/);
  assert.match(rewardToastMarkup(trophy), /Trophy earned/);
  const { toasts, node, played } = setup();
  let dismissed = false;
  toasts.show([trophy, reward], { onDismiss: () => (dismissed = true) });
  toasts.update(0, true);
  assert.match(node.innerHTML, /Founders Cup/);
  assert.match(node.innerHTML, /Fleet upgrade unlocked/);
  assert.deepEqual(played, [3], 'play one cue at the highest reward tier');
  toasts.reset();
  toasts.update(10, true);
  assert.equal(dismissed, false);
  assert.equal(node.innerHTML, '');
  toasts.dispose();
  assert.equal(node.removed, true);
});
