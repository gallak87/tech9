import { createGame } from '../core/game.js';
import { createRaceLink } from './race.js';
import { escapeHTML as esc } from '../ui/html.js';
import { formatTime } from '../race/timing.js';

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
  const modal = document.createElement('dialog');
  modal.className = 'vn-lobby vn-race-menu';
  document.body.append(modal);
  const status = document.createElement('div');
  status.className = 'vn-network';
  document.body.append(status);
  const link = createRaceLink({
    ...session,
    platform,
    onEnd(result) {
      ended = true;
      if (!result.rows) {
        controller.abort();
        resolve(result);
        return;
      }
      game?.setSuspended(true);
      status.hidden = true;
      const lines = result.rows
        .map(
          (row, index) =>
            `<li><b>${index + 1} · ${esc(session.players[row.slot].name)}</b><strong>${row.time === null ? 'DNF' : row.valid ? formatTime(row.time) : 'Invalid'}</strong></li>`,
        )
        .join('');
      show(
        '<h2>Race results</h2><ol>' +
          lines +
          '</ol><button data-net="again">Back to lobby</button><button data-net="leave">Leave</button>',
      );
    },
  });
  function show(html) {
    modal.innerHTML = html;
    if (!modal.open) modal.showModal();
    modal.querySelector('button').focus();
  }
  function resume() {
    modal.close();
    link.inMenu = false;
    game?.clearInput();
  }
  link.menu = () => {
    if (ended) return;
    if (modal.open) return resume();
    game?.clearInput();
    link.inMenu = true;
    show(
      '<h2>Online race</h2><p>The race continues while this menu is open. Leaving ends the race for everyone.</p><button data-net="resume">Resume</button><button data-net="leave">Leave race</button>',
    );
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
    if (ended) resolve({ message: 'Left the race.' });
    else link.leave();
  }
  modal.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (ended) resolve({ rematch: true });
    else resume();
  });
  modal.addEventListener('click', (e) => {
    if (e.target.dataset.net === 'leave') leave();
    if (e.target.dataset.net === 'again') resolve({ rematch: true });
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
      const room = await platform.bridge.lobby('room');
      if (
        !ended &&
        (!room ||
          room.owner !== session.rules.host ||
          session.players.some((p) => !room.members.some((m) => m.id === p.id)))
      )
        link.leave();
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
        : link.host
          ? 'HOST · ' + session.players.length + ' pilots'
          : Math.round(link.latency) + ' ms';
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
    modal.remove();
    status.remove();
  }
}
