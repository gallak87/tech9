import test from 'node:test';
import assert from 'node:assert/strict';
import { REWARDS } from './catalog.js';
import { rewardSequence, rewardsView } from './view.js';
import {
  createRewardToasts,
  REWARD_TOAST_SECONDS,
  rewardToastMarkup,
} from './reward-toasts.js';

const standard = 'fleet-upgrade-tier-3-preview';
const exotic = 'fleet-upgrade-tier-4-preview';
const reward = REWARDS.find(({ id }) => id === 'speed-1');

function setup() {
  const played = [];
  const node = {
    setAttribute(name, value) {
      this[name] = value;
    },
    replaceChildren() {
      this.innerHTML = '';
    },
    remove() {
      this.removed = true;
    },
  };
  const audio = {
    event: ({ type }) => played.push(type),
    finishPlaying: () => false,
    rewardElapsed: () => null,
  };
  const toasts = createRewardToasts({
    overlay: {
      ownerDocument: { createElement: () => node },
      append() {},
    },
    getSettings: () => ({ reducedMotion: true }),
    audio,
  });
  return { toasts, node, played, audio };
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
  assert.deepEqual(played, [standard]);
  assert.equal(toasts.show([reward]), false);
  toasts.update(1, true);
  toasts.update(10, false);
  assert.equal(dismissed, 0);
  toasts.update(REWARD_TOAST_SECONDS - 1, true);
  assert.equal(toasts.pending, false);
  assert.equal(node.hidden, true);
  assert.equal(dismissed, 1);
  assert.equal(toasts.show([reward]), false);
  assert.deepEqual(played, [standard]);
});

test('waiting for the finish holds both cards and sound without spending dwell time', () => {
  const { toasts, node, played, audio } = setup();
  audio.finishPlaying = () => true;
  toasts.show([reward]);
  toasts.update(10, true);
  assert.equal(node.hidden, true);
  assert.equal(toasts.waiting, true);
  assert.deepEqual(played, []);
  audio.finishPlaying = () => false;
  toasts.update(1, true);
  assert.equal(node.hidden, false);
  assert.equal(toasts.waiting, false);
  toasts.update(REWARD_TOAST_SECONDS - 0.1, true);
  assert.equal(toasts.pending, true);
  toasts.update(0.1, true);
  assert.equal(toasts.pending, false);
  assert.deepEqual(played, [standard]);
});

test('early continue reveals once, and reset cancels deferred navigation', () => {
  const { toasts, node, played, audio } = setup();
  audio.finishPlaying = () => true;
  let advanced = 0;
  const next = () => advanced++;
  for (const cancel of [true, false]) {
    toasts.show([reward]);
    toasts.update(0, true);
    assert.equal(toasts.reveal(next), true);
    assert.equal(node.hidden, false);
    assert.equal(toasts.reveal(next), false);
    if (cancel) toasts.reset();
    toasts.update(REWARD_TOAST_SECONDS, true);
    assert.equal(advanced, cancel ? 0 : 1);
  }
  assert.deepEqual(played, [standard, standard]);
});

test('the backdrop leads and the first card follows the audio output clock', () => {
  const { toasts, node, played, audio } = setup();
  const quad = REWARDS.find(({ id }) => id === 'exotic-slot');
  for (const items of [[reward], [reward, quad]]) {
    toasts.reset();
    toasts.show(items);
    toasts.update(0, true);
    assert.equal(node.hidden, false);
    assert.equal(node['aria-busy'], 'true');
    audio.rewardElapsed = () => 0.45;
    toasts.update(0.8, true);
    assert.equal(
      node['aria-busy'],
      'true',
      'the visual clock cannot race ahead',
    );
    audio.rewardElapsed = () => 0.515;
    toasts.update(0.01, true);
    assert.equal(node['aria-busy'], 'false');
  }
  assert.deepEqual(played, [standard, exotic]);
});

test('silent rewards follow the same beat and pause with the view', () => {
  const { toasts, node } = setup();
  toasts.show([reward]);
  toasts.update(0, true);
  toasts.update(0.3, true);
  toasts.update(1, false);
  toasts.update(0.1, true);
  assert.equal(node['aria-busy'], 'true');
  toasts.update(0.12, true);
  assert.equal(node['aria-busy'], 'false');
});

test('regular cards overlap and even the largest batch fits the notice', () => {
  assert.deepEqual(
    rewardSequence(REWARDS.slice(0, 3)).map(({ delay }) => delay),
    [0, 85, 170],
  );
  const all = rewardSequence(REWARDS);
  assert.equal(all.length, REWARDS.length);
  assert.ok(all.at(-1).delay <= 1600);
  assert.ok(all.every(({ delay }, i) => !i || delay > all[i - 1].delay));
});

test('Quad Core leads both views without changing the award order or replaying audio', () => {
  const { toasts, node, played } = setup();
  const quad = REWARDS.find(({ id }) => id === 'exotic-slot');
  const items = Object.freeze([reward, quad, REWARDS[1]]);
  toasts.show(items);
  toasts.update(0, true);
  assert.deepEqual(played, [exotic]);
  for (const html of [node.innerHTML, rewardsView(items)]) {
    assert.deepEqual(
      [...html.matchAll(/data-reward-id="([^"]+)"/g)].map((match) => match[1]),
      [quad.id, reward.id, REWARDS[1].id],
    );
    assert.deepEqual(
      [...html.matchAll(/--reward-delay:(\d+)ms/g)].map((match) =>
        Number(match[1]),
      ),
      [0, 880, 965],
    );
  }
});

test('a real trophy can share the toast batch with fleet upgrades', () => {
  const trophy = {
    id: 'trophy-founders',
    label: 'Trophy earned',
    name: 'Founders Cup',
    rarity: 3,
    iconURL: '/assets/menu/cups/founders-trophy.webp',
    description: 'Added to your Trophy Room.',
  };
  assert.match(rewardToastMarkup(trophy), /founders-trophy.webp/);
  assert.match(rewardToastMarkup(trophy), /Trophy earned/);
  const { toasts, node, played } = setup();
  let dismissed = false;
  toasts.show([trophy, reward], { onDismiss: () => (dismissed = true) });
  toasts.update(0, true);
  assert.match(node.innerHTML, /Founders Cup/);
  assert.match(node.innerHTML, /Fleet upgrade unlocked/);
  assert.deepEqual(
    played,
    [standard],
    'play one cue at the highest reward tier',
  );
  toasts.reset();
  toasts.update(10, true);
  assert.equal(dismissed, false);
  assert.equal(node.innerHTML, '');
  toasts.dispose();
  assert.equal(node.removed, true);
});
