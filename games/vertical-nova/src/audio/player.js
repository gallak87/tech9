import { assetURL } from '../assets/url.js';
import { musicTracks } from './tracks.js';
import {
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '../progression/index.js';
import './player.css';

const preferenceKey = 'vertical-nova.music';
const playbackPreferenceKey = 'startUpMusicOn';
const icon = (paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const playIcon = icon(
  '<path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none"/>',
);
const pauseIcon = icon('<path d="M8 5v14M16 5v14" stroke-width="4"/>');
const slidersIcon = icon(
  '<path d="M4 6h5m4 0h7M4 12h9m4 0h3M4 18h3m4 0h9M11 3.5v5M15 9.5v5M9 15.5v5"/>',
);

// Shared music transport. Independent of race time and the effects mix.
export function createMusicPlayer(
  host,
  { clearInput = () => {}, isMenuVisible = () => false } = {},
) {
  let preferences = {};
  let wantsPlayback = true;
  let settings = loadSettings();
  try {
    wantsPlayback = localStorage.getItem(playbackPreferenceKey) !== 'false';
    preferences = JSON.parse(localStorage.getItem(preferenceKey)) || {};
  } catch {
    // Storage is optional; the player still works with session defaults.
  }
  let selected = musicTracks.find((track) => track.id === 'blue-hour');
  let shuffled = preferences.shuffle === true;
  let queue = musicTracks;
  let driving = false;
  let compactMenu = false;
  let returnFocus = null;
  const compact = matchMedia('(max-width: 760px)');
  const narrowMenu = matchMedia('(max-width: 520px)');
  const compactEditor = matchMedia(
    '(max-width: 760px), (max-width: 900px) and (max-height: 540px)',
  );
  const isCompact = () =>
    document.body.dataset.screen === 'editor'
      ? compactEditor.matches
      : (compact.matches && (driving || !isMenuVisible())) ||
        (compactMenu && narrowMenu.matches);
  const root = document.createElement('aside');
  root.className = 'music-player menu-card';
  root.dataset.musicPlayer = '';
  root.setAttribute('aria-label', 'Music player');
  root.innerHTML = `
    <button type="button" class="music-compact-toggle" aria-expanded="false" aria-controls="music-panel" aria-label="Expand Tunes">TUNES</button>
    <div id="music-panel" class="menu-card">
    <header class="music-heading">
      <div class="music-transport">
        <div class="music-keyed"><button type="button" class="music-previous" aria-label="Previous song" aria-keyshortcuts="," title="Previous song · ,">${icon('<path d="m14 6-6 6 6 6"/>')}</button><kbd aria-hidden="true">,</kbd></div>
        <div class="music-keyed"><button type="button" class="music-play" aria-label="Play music" aria-keyshortcuts="M" title="Play / pause · M">${playIcon}</button><kbd aria-hidden="true">M</kbd></div>
        <div class="music-keyed"><button type="button" class="music-next" aria-label="Next song" aria-keyshortcuts="." title="Next song · .">${icon('<path d="m10 6 6 6-6 6"/>')}</button><kbd aria-hidden="true">.</kbd></div>
      </div>
      <div class="music-identity">
        <div class="music-eyebrow"><span>TUNES</span><span class="music-status" role="status">Ready</span></div>
        <select class="music-song menu-select menu-select--compact" aria-label="Song"></select>
      </div>
      <div class="music-keyed"><button type="button" class="music-expand" aria-expanded="true" aria-controls="music-controls" aria-label="Hide playback controls" aria-keyshortcuts="/" title="Hide playback controls · /">${slidersIcon}</button><kbd aria-hidden="true">/</kbd></div>
    </header>
    <div id="music-controls">
      <div class="music-timeline">
        <input type="range" aria-label="Music position" min="0" max="120" step="0.1" value="0" disabled>
        <div class="music-times"><output class="music-elapsed">0:00</output><output class="music-duration">2:00</output></div>
      </div>
      <div class="music-options">
        <button type="button" class="music-restart" aria-label="Restart song" title="Restart song">${icon('<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/><path d="M12 8v5l3 2"/>')}</button>
        <label class="music-volume">${icon('<path d="m11 4-6 5H2v6h3l6 5ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>')}<input type="range" aria-label="Music volume" min="0" max="1" step="0.01" value="0.4"><output>40%</output></label>
        <div class="music-order">
        <button type="button" class="music-shuffle" aria-label="Shuffle songs" aria-pressed="false" title="Shuffle songs">${icon('<path d="M3 6h2c5 0 9 12 14 12h2m-4-4 4 4-4 4M3 18h2c2 0 4-2 6-5m2-2c2-3 4-5 6-5h2m-4-4 4 4-4 4"/>')}</button>
        <button type="button" class="music-loop" aria-label="Repeat song" aria-pressed="false" title="Repeat song">${icon('<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>')}</button>
        </div>
      </div>
    </div>
    </div>`;
  const audio = document.createElement('audio');
  audio.preload = 'auto';
  const progress = document.createElement('div');
  progress.className = 'music-progress';
  progress.setAttribute('aria-hidden', 'true');
  root.append(progress);
  audio.loop = preferences.repeat === true;
  root.append(audio);
  host.append(root);
  const abort = new AbortController();
  const listen = (target, event, callback, options = {}) =>
    target.addEventListener(event, callback, {
      ...options,
      signal: abort.signal,
    });
  const play = root.querySelector('.music-play');
  const expand = root.querySelector('.music-expand');
  const compactToggle = root.querySelector('.music-compact-toggle');
  const panel = root.querySelector('#music-panel');
  const controls = root.querySelector('#music-controls');
  const picker = root.querySelector('.music-song');
  const songPickerOpen = () =>
    CSS.supports('selector(select:open)') && picker.matches(':open');
  const status = root.querySelector('.music-status');
  const seek = root.querySelector('[aria-label="Music position"]');
  const volume = root.querySelector('[aria-label="Music volume"]');
  const volumeOutput = root.querySelector('.music-volume output');
  const loop = root.querySelector('.music-loop');
  const shuffle = root.querySelector('.music-shuffle');
  const elapsed = root.querySelector('.music-elapsed');
  const durationOutput = root.querySelector('.music-duration');
  let disposed = false;
  let suspended = false;
  let loadId = 0;
  let awaitingGesture = false;
  let starting = false;
  let playRequest = 0;
  let playAppearance = null;
  for (const track of musicTracks) {
    const option = document.createElement('option');
    option.value = track.id;
    option.textContent = `${track.title} · ${track.bpm} BPM`;
    picker.append(option);
  }
  picker.value = selected.id;
  loop.setAttribute('aria-pressed', String(audio.loop));
  shuffle.setAttribute('aria-pressed', String(shuffled));
  resetQueue();

  function save() {
    try {
      localStorage.setItem(
        preferenceKey,
        JSON.stringify({
          repeat: audio.loop,
          shuffle: shuffled,
          collapsed: controls.hidden,
        }),
      );
    } catch {
      // Storage can be unavailable in private or restricted browser sessions.
    }
  }
  function setStatus(text, error = false) {
    status.textContent = text;
    status.title = error
      ? 'Audio unavailable. Pick another song or refresh the page.'
      : text;
    root.classList.toggle('has-error', error);
  }
  const stamp = (seconds) => {
    const value = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  };
  const fill = (input, fraction) =>
    input.style.setProperty(
      '--fill',
      `${Math.min(1, Math.max(0, fraction)) * 100}%`,
    );
  function update() {
    const pauseAction = !audio.paused || starting;
    // Keep the clicked SVG mounted through timeupdate/metadata events. Replacing
    // it between pointerdown and pointerup can swallow an otherwise valid click.
    if (pauseAction !== playAppearance) {
      playAppearance = pauseAction;
      play.innerHTML = pauseAction ? pauseIcon : playIcon;
      play.setAttribute(
        'aria-label',
        pauseAction ? 'Pause music' : 'Play music',
      );
    }
    root.classList.toggle('is-playing', !audio.paused);
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    seek.disabled = !duration;
    seek.max = duration || 120;
    seek.value = audio.currentTime;
    seek.setAttribute(
      'aria-valuetext',
      `${stamp(audio.currentTime)} of ${stamp(duration)}`,
    );
    fill(seek, duration ? audio.currentTime / duration : 0);
    progress.style.setProperty(
      '--progress',
      `${duration ? (100 * audio.currentTime) / duration : 0}%`,
    );
    elapsed.textContent = stamp(audio.currentTime);
    durationOutput.textContent = duration ? stamp(duration) : '—:—';
  }
  function updateVolume() {
    volume.value = settings.musicVolume;
    audio.volume = settings.masterVolume * settings.musicVolume;
    fill(volume, settings.musicVolume);
    volumeOutput.textContent = `${Math.round(settings.musicVolume * 100)}%`;
  }
  async function start() {
    if (disposed || suspended || !wantsPlayback || starting) return;
    const request = ++playRequest;
    const song = loadId;
    starting = true;
    update();
    try {
      await audio.play();
      if (disposed || suspended || !wantsPlayback) {
        audio.pause();
        return;
      }
      if (request === playRequest && song === loadId) awaitingGesture = false;
    } catch (error) {
      if (
        !disposed &&
        request === playRequest &&
        song === loadId &&
        error.name !== 'AbortError'
      ) {
        awaitingGesture = error.name === 'NotAllowedError' && wantsPlayback;
        setStatus(
          error.name === 'NotAllowedError' ? 'Ready' : 'Unavailable',
          error.name !== 'NotAllowedError',
        );
      }
    } finally {
      if (request === playRequest) {
        starting = false;
        if (!disposed) update();
      }
    }
  }
  function loadSong(resume = false) {
    loadId++;
    playRequest++;
    starting = false;
    awaitingGesture = false;
    wantsPlayback = resume;
    audio.pause();
    setStatus('Loading');
    audio.src = assetURL(selected.path);
    audio.load();
    update();
    if (resume) void start();
  }
  function togglePlayback() {
    if (suspended) return;
    wantsPlayback = audio.paused && !starting;
    try {
      localStorage.setItem(playbackPreferenceKey, String(wantsPlayback));
    } catch {
      // The explicit session intent still applies when storage is unavailable.
    }
    if (wantsPlayback) {
      if (audio.error) loadSong(true);
      else void start();
    } else {
      playRequest++;
      starting = false;
      awaitingGesture = false;
      audio.pause();
      setStatus('Paused');
      update();
    }
  }
  function resetQueue() {
    if (!shuffled) {
      queue = musicTracks;
      return;
    }
    const remaining = musicTracks.filter((track) => track !== selected);
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    queue = [selected, ...remaining];
  }
  function switchSong(offset, resume = wantsPlayback) {
    let index = queue.indexOf(selected);
    if (shuffled && offset > 0 && index === queue.length - 1) {
      resetQueue();
      index = 0;
    }
    selected = queue[(index + offset + queue.length) % queue.length];
    picker.value = selected.id;
    loadSong(resume);
    save();
  }
  function collapse(collapsed) {
    root.classList.toggle('is-compact', isCompact());
    controls.hidden = collapsed;
    root.classList.toggle('is-collapsed', collapsed);
    expand.setAttribute('aria-expanded', String(!collapsed));
    const expandLabel = collapsed
      ? 'Show playback controls'
      : 'Hide playback controls';
    expand.setAttribute('aria-label', expandLabel);
    expand.title = `${expandLabel} · /`;
    compactToggle.setAttribute('aria-expanded', String(!collapsed));
    compactToggle.setAttribute(
      'aria-label',
      collapsed ? 'Expand Tunes' : 'Collapse Tunes',
    );
    const hiddenContent = isCompact() ? panel : controls;
    if (collapsed && hiddenContent.contains(document.activeElement))
      (isCompact() ? compactToggle : expand.disabled ? play : expand).focus();
    // Moving focus out of hidden controls fires focusin synchronously. Release
    // the navigation scope after that redirect so a closed player stays closed.
    if (collapsed) root.removeAttribute('data-menu-active');
  }
  function open(origin = document.activeElement) {
    if (driving && !isCompact()) return;
    if (origin) returnFocus = origin;
    if (returnFocus?.getAttribute('aria-controls') === 'music-panel')
      returnFocus.setAttribute('aria-expanded', 'true');
    collapse(false);
    root.setAttribute('data-menu-active', '');
    play.focus();
    save();
  }
  function close(restoreFocus = true) {
    collapse(true);
    if (returnFocus?.getAttribute('aria-controls') === 'music-panel')
      returnFocus.setAttribute('aria-expanded', 'false');
    if (
      restoreFocus &&
      returnFocus?.isConnected &&
      returnFocus.getClientRects().length &&
      !returnFocus.closest('[hidden], .hidden, [inert]')
    )
      returnFocus.focus();
    returnFocus = null;
    save();
  }
  function toggleExpanded() {
    if (controls.hidden) open();
    else close();
  }
  function syncCompactLayout() {
    if (root.classList.contains('is-compact') === isCompact()) return;
    expand.disabled = driving && !isCompact();
    close();
  }
  listen(expand, 'click', toggleExpanded);
  listen(compactToggle, 'click', toggleExpanded);
  for (const query of [compact, compactEditor, narrowMenu])
    listen(query, 'change', syncCompactLayout);
  function dismissOutside(event) {
    if (!root.contains(event.target) && root.hasAttribute('data-menu-active'))
      close(false);
  }
  listen(document, 'pointerdown', dismissOutside);
  listen(document, 'focusin', dismissOutside);
  function retryStartupPlayback(event) {
    if (
      !event.isTrusted ||
      !awaitingGesture ||
      !wantsPlayback ||
      disposed ||
      suspended ||
      !audio.paused ||
      event.code === 'KeyM' ||
      event.target.closest?.('.music-play')
    )
      return;
    awaitingGesture = false;
    void start();
  }
  listen(document, 'pointerdown', retryStartupPlayback, { capture: true });
  listen(window, 'keydown', retryStartupPlayback, { capture: true });
  listen(play, 'click', togglePlayback);
  listen(root.querySelector('.music-previous'), 'click', () => switchSong(-1));
  listen(root.querySelector('.music-next'), 'click', () => switchSong(1));
  listen(picker, 'change', () => {
    const resume = wantsPlayback;
    selected = musicTracks.find((track) => track.id === picker.value);
    loadSong(resume);
    save();
  });
  listen(root.querySelector('.music-restart'), 'click', () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = 0;
    update();
  });
  listen(seek, 'input', () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = Number(seek.value);
    update();
  });
  listen(volume, 'input', () =>
    saveSettings({ musicVolume: Number(volume.value) }),
  );
  listen(loop, 'click', () => {
    audio.loop = !audio.loop;
    loop.setAttribute('aria-pressed', String(audio.loop));
    save();
  });
  listen(shuffle, 'click', () => {
    shuffled = !shuffled;
    resetQueue();
    shuffle.setAttribute('aria-pressed', String(shuffled));
    save();
  });
  for (const event of [
    'timeupdate',
    'durationchange',
    'play',
    'pause',
    'ended',
  ])
    listen(audio, event, update);
  listen(audio, 'play', () => {
    if (!wantsPlayback) audio.pause();
  });
  listen(audio, 'playing', () => {
    if (!wantsPlayback) audio.pause();
    else setStatus('Playing');
  });
  listen(audio, 'waiting', () => setStatus('Loading'));
  listen(audio, 'pause', () => {
    if (!audio.error) setStatus('Paused');
  });
  listen(audio, 'ended', () => {
    if (wantsPlayback && !document.hidden) switchSong(1, true);
  });
  listen(audio, 'loadedmetadata', () => {
    setStatus(audio.paused ? 'Ready' : 'Playing');
    update();
  });
  listen(audio, 'error', () => {
    setStatus('Unavailable', true);
    update();
  });
  listen(
    window,
    'keydown',
    (event) => {
      if (
        suspended ||
        document.querySelector('.completion-cinematic, dialog:modal')
      )
        return;
      if (event.code === 'Escape') {
        if (songPickerOpen()) {
          event.stopPropagation();
          return;
        }
        if (root.hasAttribute('data-menu-active')) {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
      }
      const step =
        event.code === 'Comma' ? -1 : event.code === 'Period' ? 1 : 0;
      if (
        (!step && event.code !== 'KeyM' && event.code !== 'Slash') ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      if (
        event.target.closest?.(
          'select, textarea, input:not([type="range"]), [contenteditable]:not([contenteditable="false"])',
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (step) switchSong(step);
      else if (event.code === 'KeyM') togglePlayback();
      else toggleExpanded();
    },
    { capture: true },
  );
  listen(root, 'keydown', (event) => {
    event.stopPropagation();
    if (
      event.key !== 'Tab' ||
      !root.hasAttribute('data-menu-active') ||
      songPickerOpen()
    )
      return;
    const items = [...root.querySelectorAll('button, select, input')].filter(
      (el) =>
        !el.disabled &&
        el.tabIndex >= 0 &&
        el.getClientRects().length &&
        !el.closest('[hidden], .hidden, [inert]'),
    );
    const index = items.indexOf(document.activeElement);
    event.preventDefault();
    items[
      (index + (event.shiftKey ? -1 : 1) + items.length) % items.length
    ]?.focus();
  });
  listen(root, 'focusin', (event) => {
    if (event.relatedTarget && !root.contains(event.relatedTarget))
      returnFocus = event.relatedTarget;
    if (isMenuVisible() && !controls.hidden)
      root.setAttribute('data-menu-active', '');
    clearInput();
  });
  listen(document, 'visibilitychange', () => {
    if (document.hidden && !audio.paused) audio.pause();
  });
  collapse(preferences.collapsed !== false);
  const unsubscribeSettings = subscribeSettings((next) => {
    settings = next;
    updateVolume();
  });
  // Transport-only preferences omit the song and volumes; lanes share Settings.
  save();
  loadSong(wantsPlayback);
  return {
    open,
    close,
    togglePlayback,
    configureNavigation({
      clearInput: nextClearInput,
      isMenuVisible: nextIsMenuVisible,
    } = {}) {
      if (typeof nextClearInput === 'function') clearInput = nextClearInput;
      if (typeof nextIsMenuVisible === 'function')
        isMenuVisible = nextIsMenuVisible;
      returnFocus = null;
      root.classList.toggle('is-compact', isCompact());
      expand.disabled = driving && !isCompact();
    },
    setDriving(value) {
      driving = value;
      root.classList.toggle('is-compact', isCompact());
      expand.disabled = value && !isCompact();
      if (value) close();
    },
    setCompactMenu(value) {
      compactMenu = value;
      syncCompactLayout();
    },
    setSuspended(value) {
      suspended = !!value;
      root.inert = suspended;
      if (suspended) {
        playRequest++;
        starting = false;
        audio.pause();
      } else if (wantsPlayback && !document.hidden) void start();
    },
    startWithGame() {
      if (!disposed && wantsPlayback && audio.paused) void start();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      abort.abort();
      unsubscribeSettings();
      playRequest++;
      starting = false;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      root.remove();
    },
  };
}
