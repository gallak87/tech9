import { createGame } from '../core/game.js';
import { createRaceLink } from './race.js';

export async function drive({
  session,
  platform,
  host,
  contentAccess,
  signal,
}) {
  const controller = new AbortController();
  let game,
    resolve,
    ended = false;
  const done = new Promise((r) => {
    resolve = r;
  });
  const bar = document.createElement('div');
  bar.className = 'vn-race-bar';
  bar.hidden = true;
  bar.dataset.menuModal = '';
  bar.innerHTML =
    '<span></span><button data-net="resume">Resume</button><button data-net="leave">Leave race</button>';
  const status = document.createElement('div');
  status.className = 'vn-network';
  host.append(bar, status);
  const link = createRaceLink({
    ...session,
    platform,
    onEnd(result) {
      ended = true;
      if (!result.rows) controller.abort();
      resolve(result);
    },
  });
  bar.querySelector('span').textContent = link.host
    ? 'Leaving ends the race for everyone.'
    : 'AI will take over your ship if you leave.';
  function resume() {
    bar.hidden = true;
    link.inMenu = false;
    game?.clearInput();
  }
  link.menu = () => {
    if (ended) return;
    if (!bar.hidden) return resume();
    game?.clearInput();
    link.inMenu = true;
    bar.hidden = false;
    bar.querySelector('button').focus();
  };
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Escape' || ended || event.repeat) return;
      event.preventDefault();
      link.menu();
    },
    { capture: true, signal: controller.signal },
  );
  function leave() {
    if (!ended) link.leave();
  }
  bar.addEventListener('click', (e) => {
    if (e.target.dataset.net === 'leave') leave();
    if (e.target.dataset.net === 'resume') resume();
  });
  signal.addEventListener('abort', leave, { once: true });
  const off = platform.subscribe((e) => {
    if (e.type === 'overlay' && e.open) game?.clearInput();
  });
  let checking = false;
  const membership = setInterval(async () => {
    if (ended || checking) return;
    checking = true;
    try {
      link.checkRoom(await platform.bridge.lobby('room'));
    } catch {
      link.leave();
    } finally {
      checking = false;
    }
  }, 800);
  const update = setInterval(() => {
    if (!game) return;
    status.textContent =
      link.green === null
        ? 'Waiting for pilots…'
        : (link.host ? 'HOST' : Math.round(link.latency) + ' ms') +
          ' · ' +
          link.humans +
          (link.humans === 1 ? ' pilot' : ' pilots') +
          (link.bots ? ' + ' + link.bots + ' AI' : '');
  }, 250);
  try {
    status.textContent = 'Joining race…';
    game = await createGame({
      host,
      shipId: session.players[link.me].ship,
      contentAccess,
      signal: controller.signal,
      parameters: new URLSearchParams({ level: session.rules.track }),
      online: link,
      onProgress: (message) => {
        status.textContent = message;
      },
      onHome: leave,
    });
    game.prepareSession();
    game.setSuspended(false);
    game.start();
    link.loaded();
    return await done;
  } catch (error) {
    if (ended) return await done;
    link.leave();
    console.warn('Online race failed', error);
    return { message: 'Could not load this race. ' + error.message };
  } finally {
    signal.removeEventListener('abort', leave);
    off();
    clearInterval(update);
    clearInterval(membership);
    link.dispose();
    controller.abort();
    game?.dispose();
    bar.remove();
    status.remove();
  }
}
