import { fullscreenSetting } from './desktop-controls.js';
import {
  actionLabel,
  buttonName,
  bindings,
  glyphFamily,
  glyphSource,
} from '../input/bindings.js';
import { createDevTools } from './dev-tools.js';
import { createFinishFlag } from './finish-flag.js';
import {
  bindChoiceSwitchers,
  cameraSwitcher,
  choiceSwitcher,
  graphicsChoices,
  setChoiceValue,
} from './choice-switcher.js';
import './style.css';
import './hud.css';
import { formatTime, formatDelta } from '../race/timing.js';
import { presentationDistance } from '../race/course.js';
import { RACE_FIELD_SIZE } from '../race/roster.js';
import { deviceCSSColor } from '../pickups/theme.js';
import { classificationColors } from './race-classification.js';
import {
  LOW_RESERVE,
  SPEED_SWEEP,
  SPEED_TICKS,
  speedProgress,
} from '../presentation/telemetry.js';

const RESERVE_SEGMENT_COUNT = 10;
const reserveSegments = Array.from(
  { length: RESERVE_SEGMENT_COUNT },
  (_, index) =>
    `<i aria-hidden="true" style="--reserve-segment: ${index}"></i>`,
).join('');
const coreReserveMarkup = `<div class="energy">
  <span id="energy-label">CORE RESERVE</span>
  <div id="energy-meter" class="energy-track" style="--reserve-segments: ${RESERVE_SEGMENT_COUNT}; --reserve-color: ${deviceCSSColor('vector')}" role="meter" aria-labelledby="energy-label" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="100% remaining">${reserveSegments}</div>
</div>`;

const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

function rosterGap(entry) {
  if (entry.direction === 'self') return '0.0s';
  const sign = entry.direction === 'ahead' ? '−' : '+';
  if (entry.seconds !== null) {
    const seconds = entry.seconds.toFixed(1);
    return `${seconds === '0.0' ? '' : sign}${seconds}s`;
  }
  if (entry.lapGap > 0)
    return `${sign}${entry.lapGap} LAP${entry.lapGap === 1 ? '' : 'S'}`;
  return entry.finished ? 'FINISHED' : '—';
}

const speedGaugeScale = SPEED_TICKS.map(({ progress, major }) => {
  return `<span${major ? ' class="speed-gauge-major"' : ''} style="--tick-position: ${progress}"></span>`;
}).join('');
const speedGaugeMarkup = `<div class="speed" role="group" aria-label="Speedometer" style="--speed-gauge-sweep: ${SPEED_SWEEP}deg">
  <div class="speed-gauge-face" aria-hidden="true">
    <div class="speed-gauge-track"></div>
    <div class="speed-gauge-progress"></div>
    <div class="speed-gauge-scale">${speedGaugeScale}</div>
    <div class="speed-gauge-needle"></div>
    <div class="speed-gauge-hub"></div>
  </div>
  <div class="speed-gauge-readout">
    <strong id="speed">000</strong><span class="speed-gauge-unit">KM/H</span>
    <i id="boost-status">MAGNETIC DRIVE</i>
  </div>
</div>`;

export function createUI(
  host,
  actions,
  settings,
  track,
  { metadata, racing = false, playtest = null, playtestCase = null },
) {
  const sprint = track.closed === false;
  const root = document.createElement('main');
  const listeners = new AbortController();
  root.id = 'interface';
  root.dataset.level = metadata.id;
  root.dataset.freestyle = String(metadata.freestyle === true);
  root.classList.toggle('jump-playtest', Boolean(playtest));
  host.append(root);
  const graphics = choiceSwitcher(
    'Graphics',
    graphicsChoices,
    settings.quality,
    { id: 'quality' },
  );
  const difficulty =
    racing && !playtest
      ? `<div id="pause-race-settings" class="hidden">
        <div class="pause-setting-row"><span>Opponent difficulty</span>${choiceSwitcher(
          'Opponent difficulty',
          [
            ['easy', 'Easy'],
            ['medium', 'Medium'],
            ['hard', 'Hard'],
          ],
          settings.difficulty,
          { id: 'pause-difficulty', describedBy: 'pause-difficulty-hint' },
        )}</div>
        <p id="pause-difficulty-hint" class="small">Applies on restart.</p>
      </div>`
      : '';
  root.innerHTML = `<header class="masthead"><a class="wordmark" href="#" aria-label="Vector Nova home">VECTOR<span>//</span>NOVA</a><button id="touch-pause" class="hidden" aria-label="Pause race" title="Pause">Ⅱ</button><div class="edition"><i></i> <span></span></div></header>
 <section id="pause-panel" class="modal hud-card hidden">
  <header class="pause-header"><div class="pause-brand" aria-hidden="true">VECTOR<span>//</span>NOVA</div><h2>Paused</h2></header>
  <button id="resume" class="primary">Resume <span aria-hidden="true">→</span></button>
  <button id="pause-results" class="hidden">Results</button>
  <section class="pause-quick-settings pause-quick-settings--main" aria-labelledby="pause-quick-heading">
   <h3 id="pause-quick-heading">Quick settings</h3>
   <div class="pause-setting-row"><span>Graphics</span>${graphics}</div>
   <div class="pause-setting-row"><span>Camera</span>${cameraSwitcher(settings.cameraMode, { id: 'pause-camera' })}</div>
   <label>Game SFX <input id="volume" type="range" min="0" max="1" step=".05" value="${settings.volume}"></label>
   <label>Reduced motion <input id="motion" type="checkbox" ${settings.reducedMotion ? 'checked' : ''}></label>
   ${import.meta.env?.VN_DESKTOP ? fullscreenSetting() : ''}
   ${difficulty}
  </section>
  <nav class="pause-secondary" aria-label="Session options"><button id="home">Race setup</button><button id="pause-settings">Race Controls</button>${actions.openTunes ? '<button id="pause-tunes" aria-controls="music-panel">Tunes</button>' : ''}</nav>
  <div class="pause-restart"><button id="restart" aria-haspopup="dialog">Restart race</button></div>
 </section>
 <dialog id="pause-restart-confirm" class="hud-card" aria-labelledby="pause-restart-title" aria-describedby="pause-restart-description">
  <h2 id="pause-restart-title">Restart this run?</h2>
  <p id="pause-restart-description">You’ll lose your progress in this run.</p>
  <div class="pause-restart-actions"><button id="cancel-restart" autofocus>Cancel</button><button id="confirm-restart" class="primary">Restart</button></div>
 </dialog>
 <section id="hud" class="hidden"><div class="top-telemetry hud-card hud-card--fade"><div class="position hidden"><span>POSITION</span><b id="position">1 / ${RACE_FIELD_SIZE}</b><small id="position-state"></small></div><div class="lap"><span>PRACTICE LAP</span><b id="lap">01</b><i class="lap-progress hidden" aria-hidden="true"><i></i><i></i></i></div><div class="timing"><span>LAP TIME</span><b id="time">00:00.000</b><small id="time-split" class="hidden"></small><small id="last">LAST —</small><small id="best"></small></div></div><div class="telemetry">${coreReserveMarkup}${speedGaugeMarkup}</div><canvas id="minimap" width="200" height="150" aria-label="Track map"></canvas></section>
 ${!import.meta.env?.VN_DESKTOP ? '<footer id="legend"></footer>' : ''}
 <div id="touch" class="hidden" role="group" aria-label="Touch driving controls">
  <div class="touch-steer" data-touch-control="steer" role="group" aria-label="Steering: drag left or right; pull down for airbrake. Release to center.">
   <span class="touch-label">STEER</span><span class="touch-directions" aria-hidden="true"><i></i><i></i></span><i class="touch-thumb" aria-hidden="true"></i><span class="touch-airbrake">↓ AIRBRAKE</span>
  </div>
  <div class="touch-power" data-touch-control="power" data-power="neutral" role="group" aria-label="Power: slide up to Go, farther up to Boost and accelerate, center for neutral, down to brake. Release to coast.">
   <span data-power-zone="boost">BOOST + GO</span><span data-power-zone="go">GO</span><span data-power-zone="neutral">NEUTRAL</span><span data-power-zone="brake">BRAKE</span><span class="touch-directions" aria-hidden="true"><i></i><i></i></span><i class="touch-thumb" aria-hidden="true"></i>
  </div>
 </div>`;
  const $ = (id) => root.querySelector('#' + id);
  const timeSplit = $('time-split');
  const lapProgress = root.querySelector('.lap-progress');
  const reserveMeter = $('energy-meter');
  const speedValue = $('speed');
  const speedGauge = speedValue.closest('.speed');
  let lastSpeedProgress;
  const boostStatus = $('boost-status');
  let hudShipId = null;
  let racerColors = classificationColors();
  if (sprint) {
    root.classList.add('sprint-course');
    $('restart').textContent = 'Restart sprint';
    root.querySelector('.timing > span').textContent = 'ELAPSED';
    const finishActions = document.createElement('div');
    finishActions.id = 'sprint-finish-actions';
    finishActions.className = 'actions hidden';
    finishActions.setAttribute('role', 'group');
    finishActions.setAttribute('aria-label', 'Descent finished');
    finishActions.innerHTML = `<button id="sprint-home" class="primary">${metadata.editorTest ? 'Back to editor' : 'Race setup'} →</button><button id="sprint-retry">${metadata.editorTest ? 'RESTART TEST DRIVE' : playtest ? 'REPEAT CASE' : 'RETRY DESCENT'}</button>`;
    root.append(finishActions);
    $('sprint-retry').onclick = actions.restart;
    $('sprint-home').onclick = actions.home;
  }
  if (metadata.editorTest) {
    $('home').textContent = 'Back to editor';
    $('restart').textContent = 'Restart test drive';
  }
  if (metadata.freestyle) {
    $('restart').textContent = 'Retry Freestyle';
  }
  if (metadata.eventType === 'eliminator') {
    $('restart').textContent = 'Retry Eliminator';
  }
  if (metadata.eventType === 'interceptor') {
    $('restart').textContent = 'Retry Interceptor';
  }
  let casePicker = null;
  if (playtest?.cases?.length > 1) {
    casePicker = document.createElement('div');
    casePicker.className = 'circuit-picker';
    const label = document.createElement('label');
    label.htmlFor = 'playtest-case';
    label.textContent = 'CONTACT TEST CASE';
    const select = document.createElement('select');
    select.id = 'playtest-case';
    for (const entry of playtest.cases) {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.label;
      select.append(option);
    }
    select.value = playtestCase;
    select.addEventListener('change', () => {
      const focused = document.activeElement === select;
      actions.selectPlaytestCase(select.value);
      if (focused) select.focus({ preventScroll: true });
    });
    casePicker.append(label, select);
    $('pause-panel').insertBefore(casePicker, $('resume'));
  }
  if (playtest) {
    const repeat = document.createElement('button');
    repeat.id = 'jump-repeat';
    repeat.className = 'quiet hidden';
    repeat.textContent = 'REPEAT CASE';
    root.querySelector('.masthead').append(repeat);
    repeat.addEventListener('click', actions.repeatPlaytest);
    $('restart').textContent = 'REPEAT CONTACT CASE';
  }
  let lastLayout, lastFamily, lastSource, retryKey;
  function updateControlHints(gamepad) {
    const flight = !!metadata.freestyle;
    const layout = bindings(settings, gamepad, flight);
    const family = gamepad ? glyphFamily(settings) : '';
    const source =
      gamepad && settings.glyphStyle === 'auto' ? glyphSource() : null;
    if (layout === lastLayout && family === lastFamily && lastSource === source)
      return;
    lastSource = source;
    lastLayout = layout;
    lastFamily = family;
    const label = (action) => actionLabel(settings, gamepad, action, flight);
    retryKey = (gamepad ? 'HOLD ' : '') + label('restart').toUpperCase();
    if (playtest) $('jump-repeat').textContent = 'REPEAT CASE · ' + retryKey;
    if (import.meta.env?.VN_DESKTOP) return;
    const hints = [
      [
        gamepad ? label('steer') : label('left') + ' ' + label('right'),
        'Steer',
      ],
      [label('throttle'), 'Throttle'],
      [label('brake'), 'Brake'],
      [label('airbrake'), flight ? 'Rotation brake' : 'Airbrake'],
      [label('boost'), 'Boost'],
      [label('camera'), 'Camera'],
      ...(flight
        ? [[label('spinLeft') + ' ' + label('spinRight'), 'Spin']]
        : []),
      [(gamepad ? 'Hold ' : '') + label('restart'), 'Recover / Retry'],
      [gamepad ? buttonName(9, settings) : 'Esc', 'Pause'],
    ];
    $('legend').innerHTML = hints
      .map(
        ([key, action]) =>
          `<div class="${action === 'Boost' ? 'legend-boost' : ''}"><kbd>${key}</kbd><span>${action}</span></div>`,
      )
      .join('');
  }
  const roster = document.createElement('aside');
  roster.id = 'race-roster';
  roster.className = 'hud-card hidden';
  roster.setAttribute('aria-label', 'Race timing and placements');
  roster.innerHTML = `<div class="roster-heading"><span></span><b></b></div><ol></ol><div class="roster-laps"></div><p class="roster-hint"></p>`;
  const [rosterTitle, rosterSubtitle] =
    roster.querySelector('.roster-heading').children;
  const rosterList = roster.querySelector('ol');
  const rosterLaps = roster.querySelector('.roster-laps');
  const rosterHint = roster.querySelector('.roster-hint');
  const rosterRows = new Map();
  const minimap = $('minimap');
  const sidebar = document.createElement('div');
  sidebar.className = 'race-hud-side';
  const mapPanel = document.createElement('div');
  mapPanel.className = 'race-minimap hud-card';
  minimap.replaceWith(sidebar);
  mapPanel.append(minimap);
  sidebar.append(mapPanel, roster);
  const lights = document.createElement('section');
  lights.id = 'start-lights';
  lights.className = 'hidden';
  lights.setAttribute('role', 'status');
  lights.setAttribute('aria-label', 'Race start countdown');
  lights.innerHTML =
    '<div class="start-light-housing" aria-hidden="true"><i></i><i></i><i></i></div><b></b>';
  const startLamps = lights.querySelectorAll('i');
  const startLabel = lights.querySelector('b');
  root.append(lights);
  const finish = document.createElement('section');
  finish.id = 'race-finish';
  finish.className = 'hidden';
  finish.setAttribute('role', 'status');
  finish.innerHTML = '<span></span><strong></strong><small></small>';
  const finishFlag = createFinishFlag();
  finish.prepend(finishFlag.canvas);
  const finishCaption = finish.querySelector('span');
  root.append(finish);
  const lastLapFlag =
    racing && !sprint && !metadata.eventType && !metadata.freestyle
      ? createFinishFlag({ checkered: false })
      : null;
  const lastLap = lastLapFlag ? document.createElement('section') : null;
  if (lastLap) {
    lastLap.id = 'last-lap';
    lastLap.className = 'hidden';
    lastLap.setAttribute('role', 'status');
    lastLap.innerHTML = '<strong>FINAL LAP</strong>';
    lastLap.prepend(lastLapFlag.canvas);
    $('hud').append(lastLap);
  }
  let currentCompetition = null;
  let rosterFinished = null;
  let shownLapTimes = [];
  function updateRoster() {
    const driving = oldMode === 'racing' || oldMode === 'countdown';
    const showingResults = Boolean(
      sprint && driving && currentCompetition?.playerFinished,
    );
    const data = showingResults
      ? currentCompetition.results
      : driving &&
          currentCompetition?.enabled &&
          !currentCompetition.playerFinished
        ? currentCompetition
        : null;
    roster.classList.toggle('hidden', !data);
    root.classList.toggle('has-live-race', Boolean(data));
    if (!data) return;
    const rows = showingResults ? data.standings : (data.relative?.field ?? []);
    if (showingResults !== rosterFinished) {
      rosterFinished = showingResults;
      rosterTitle.textContent = showingResults
        ? 'SPRINT COMPLETE'
        : 'RACE ORDER';
      rosterSubtitle.textContent = showingResults
        ? `${metadata.name.toUpperCase()} · SPRINT`
        : 'GAP TO YOU';
      rosterHint.classList.toggle('hidden', !showingResults);
    }
    let nextRow = rosterList.firstElementChild;
    for (const entry of rows) {
      const color = racerColors[entry.id];
      let view = rosterRows.get(entry.id);
      if (!view) {
        const row = document.createElement('li');
        row.className = 'classification-row';
        row.dataset.racer = entry.id;
        row.style.setProperty('--racer-color', color);
        row.classList.toggle('is-player', entry.id === 'player');
        const place = document.createElement('b');
        const name = document.createElement('span');
        const duration = document.createElement('small');
        row.append(place, name, duration);
        view = { row, place, name, duration, color, durationLabel: null };
        rosterRows.set(entry.id, view);
      }
      if (view.color !== color) {
        view.color = color;
        view.row.style.setProperty('--racer-color', color);
      }
      if (view.row === nextRow) nextRow = nextRow.nextElementSibling;
      else rosterList.insertBefore(view.row, nextRow);
      setText(
        view.place,
        entry.position === null ? '—' : String(entry.position).padStart(2, '0'),
      );
      setText(
        view.name,
        entry.id === 'player' ? 'YOU' : entry.name.toUpperCase(),
      );
      const duration = showingResults
        ? entry.finished
          ? `${fmt(entry.totalTime)}${entry.valid ? '' : ' *'}`
          : 'IN PROGRESS'
        : rosterGap(entry);
      setText(view.duration, duration);
      const durationLabel = showingResults
        ? null
        : entry.direction === 'self'
          ? 'Your reference time'
          : `${duration} ${entry.direction === 'ahead' ? 'ahead of' : 'behind'} you`;
      if (view.durationLabel !== durationLabel) {
        view.durationLabel = durationLabel;
        if (durationLabel === null) view.duration.removeAttribute('aria-label');
        else view.duration.setAttribute('aria-label', durationLabel);
      }
    }
    while (nextRow) {
      const staleRow = nextRow;
      nextRow = staleRow.nextElementSibling;
      staleRow.remove();
    }
    const lapTimes = showingResults
      ? (rows.find((entry) => entry.id === 'player')?.lapTimes ?? [])
      : [];
    if (
      lapTimes.length !== shownLapTimes.length ||
      lapTimes.some((duration, index) => duration !== shownLapTimes[index])
    ) {
      shownLapTimes = lapTimes;
      rosterLaps.replaceChildren(
        ...lapTimes.map((duration) => {
          const row = document.createElement('div');
          const label = document.createElement('span');
          label.textContent = 'DESCENT TIME';
          const value = document.createElement('b');
          value.textContent = fmt(duration);
          row.append(label, value);
          return row;
        }),
      );
    }
    setText(
      rosterHint,
      showingResults
        ? rows.some((entry) => entry.finished && !entry.valid)
          ? '* Untimed: run invalidated'
          : currentCompetition.enabled
            ? 'Field remains live until each rival finishes'
            : 'Solo descent recorded'
        : '',
    );
  }
  const pausePanel = $('pause-panel');
  const sprintFinish = $('sprint-finish-actions');
  const restartConfirm = $('pause-restart-confirm');
  const restartButton = $('restart');
  function cancelRestart() {
    restartConfirm.close();
    restartButton.focus({ preventScroll: true });
  }
  // Keep race shortcuts out of the dialog. Native buttons still handle Enter and Space.
  restartConfirm.addEventListener(
    'keydown',
    (event) => event.stopPropagation(),
    {
      signal: listeners.signal,
    },
  );
  pausePanel.setAttribute('role', 'dialog');
  pausePanel.setAttribute('aria-modal', 'true');
  pausePanel.setAttribute('aria-label', 'Session paused');
  let suspended = false;
  function showSprintFinish(show) {
    if (!sprintFinish || sprintFinish.classList.contains('hidden') === !show)
      return;
    sprintFinish.classList.toggle('hidden', !show);
    if (show && !suspended && !root.closest('[inert]'))
      $('sprint-home').focus({ preventScroll: true });
  }
  function pauseExtras() {
    return ['[data-sound-panel]', '[data-music-player]']
      .map((selector) => document.querySelector(selector))
      .filter((panel) => panel?.getClientRects().length);
  }
  function syncPauseOwnership() {
    const panels = oldMode === 'paused' && !suspended ? pauseExtras() : [];
    if (!panels.length) {
      pausePanel.removeAttribute('aria-owns');
      return;
    }
    const ids = panels.map((panel) => {
      panel.id ||= panel.matches('[data-music-player]')
        ? 'vn-tunes'
        : 'vn-sounds';
      return panel.id;
    });
    pausePanel.setAttribute('aria-owns', ids.join(' '));
  }
  // The player stays in its original DOM location so music playback survives
  // every menu transition. aria-owns includes it in the paused dialog instead.
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const { key } = event;
      const tab = key === 'Tab';
      const back = key === 'Escape';
      const vertical = key === 'ArrowUp' || key === 'ArrowDown';
      const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
      if (!tab && !back && !vertical && !horizontal) return;
      if (suspended || root.closest('[inert]')) return;
      const finishActions = root.querySelector(
        '#sprint-finish-actions:not(.hidden)',
      );
      if (
        tab &&
        (oldMode === 'countdown' || oldMode === 'racing') &&
        !finishActions
      ) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const paused = oldMode === 'paused';
      if (!paused && !finishActions) return;
      const dialog = restartConfirm.open ? restartConfirm : null;
      const extras = pauseExtras();
      if (
        !dialog &&
        extras.some((panel) => panel.hasAttribute('data-menu-active'))
      )
        return;
      if (back) {
        if (!paused || event.repeat) return;
        event.preventDefault();
        event.stopPropagation();
        if (dialog) cancelRestart();
        else actions.resume();
        return;
      }
      if (horizontal && paused && !dialog) return;
      if (
        !tab &&
        extras.some((panel) => panel.contains(document.activeElement))
      )
        return;
      const panels = dialog
        ? [dialog]
        : [paused ? pausePanel : finishActions, ...(tab ? extras : [])];
      const controls = panels
        .filter(Boolean)
        .flatMap((panel) =>
          [
            ...panel.querySelectorAll('button, input, select, [tabindex]'),
          ].filter(
            (control) =>
              !control.disabled &&
              control.tabIndex >= 0 &&
              control.getClientRects().length &&
              !control.closest('[hidden], .hidden, [inert]'),
          ),
        );
      if (!controls.length) return;
      event.preventDefault();
      event.stopPropagation();
      const current = controls.indexOf(document.activeElement);
      const step =
        (event.shiftKey && tab) || key === 'ArrowUp' || key === 'ArrowLeft'
          ? -1
          : 1;
      const next =
        current < 0
          ? step < 0
            ? controls.length - 1
            : 0
          : (current + step + controls.length) % controls.length;
      controls[next].focus();
    },
    { capture: true, signal: listeners.signal },
  );
  bindChoiceSwitchers(pausePanel, listeners.signal);
  const difficultyControl = $('pause-difficulty');
  difficultyControl?.addEventListener(
    'change',
    () => {
      actions.difficulty(difficultyControl.dataset.value);
    },
    { signal: listeners.signal },
  );
  const copy = metadata.ui;
  root.classList.toggle('has-racing', racing);
  root.classList.toggle('compact-landscape', Boolean(copy.compactLandscape));
  root.classList.toggle(
    'portrait-compact-hud',
    Boolean(copy.portraitCompactHud),
  );
  root.querySelector('.edition span').textContent = metadata.name;
  const {
    openFlySettings,
    toggleFlySettings,
    closeFlySettings,
    updateDevTools,
  } = !import.meta.env?.VN_DESKTOP
    ? createDevTools(root, actions, settings)
    : {
        openFlySettings() {},
        toggleFlySettings() {},
        closeFlySettings() {},
        updateDevTools() {},
      };
  function updateSetting(event) {
    const control = event.target;
    const key = control.dataset.setting;
    if (!key) return;
    settings[key] =
      control.type === 'checkbox'
        ? control.checked
        : control.type === 'range'
          ? control.valueAsNumber
          : control.value;
    actions.settings();
  }
  root.addEventListener('change', updateSetting, { signal: listeners.signal });
  root.addEventListener(
    'input',
    (event) => {
      if (event.target.type === 'range') updateSetting(event);
    },
    { signal: listeners.signal },
  );
  const bind = (id, fn) => ($(id).onclick = fn);
  bind('pause-settings', actions.openSettings);
  if (actions.openTunes) bind('pause-tunes', actions.openTunes);
  bind('resume', actions.resume);
  bind('touch-pause', actions.pause);
  bind('pause-results', actions.results);
  bind('restart', () => restartConfirm.showModal());
  bind('cancel-restart', cancelRestart);
  bind('confirm-restart', () => {
    restartConfirm.close();
    actions.restart();
  });
  bind('home', actions.home);
  root.querySelector('.wordmark').onclick = (e) => {
    e.preventDefault();
    actions.home();
  };
  const volumeControl = $('volume');
  const paintPauseVolume = () =>
    volumeControl.style.setProperty(
      '--pause-volume-fill',
      `${volumeControl.valueAsNumber * 100}%`,
    );
  paintPauseVolume();
  volumeControl.addEventListener('input', paintPauseVolume, {
    signal: listeners.signal,
  });
  const qualityControl = $('quality');
  const cameraControl = $('pause-camera');
  cameraControl.onchange = () =>
    actions.settings({ cameraMode: cameraControl.dataset.value });
  for (const id of ['volume', 'quality', 'motion'])
    $(id).onchange = () => {
      settings.volume = volumeControl.valueAsNumber;
      settings.quality = qualityControl.dataset.value;
      settings.reducedMotion = $('motion').checked;
      actions.settings();
    };
  const ctx = minimap.getContext('2d');
  const mapWidth = minimap.width;
  const mapHeight = minimap.height;
  let mapPaths = track.mapPaths;
  if (!mapPaths) {
    const points = [];
    for (let s = 0; s < track.length; s += track.length / 180)
      points.push(track.sample(s).position.clone());
    if (sprint) points.push(track.sample(track.length).position.clone());
    mapPaths = [{ points, closed: !sprint }];
  }
  const allMapPoints = mapPaths.flatMap((path) => path.points);
  const xs = allMapPoints.map((p) => p.x),
    zs = allMapPoints.map((p) => p.z),
    minX = Math.min(...xs),
    minZ = Math.min(...zs),
    spanX = Math.max(...xs) - minX,
    spanZ = Math.max(...zs) - minZ,
    scale = Math.min(170 / spanX, 120 / spanZ);
  const mapLeft = (mapWidth - spanX * scale) / 2;
  const mapTop = (mapHeight - spanZ * scale) / 2;
  const coord = (p) => [
    mapLeft + (p.x - minX) * scale,
    mapTop + (p.z - minZ) * scale,
  ];
  // Project the track once and stroke the same outlines beneath the live dots.
  const mapOutlines = mapPaths.map(({ points, color, closed }) => {
    const outline = new Path2D();
    points.forEach((point, index) => {
      const [x, y] = coord(point);
      if (index) outline.lineTo(x, y);
      else outline.moveTo(x, y);
    });
    if (closed) outline.closePath();
    return { outline, color: color ?? '#dbe8e1cc' };
  });
  const mapEndpoints = sprint
    ? [
        [0, 'START', '#8adcc9'],
        [track.finishDistance, 'FINISH', '#ffca84'],
      ].map(([distance, label, color]) => {
        const [x, y] = coord(track.sample(distance).position);
        return { x, y, label, color };
      })
    : [];
  const dot = (position, color, radius) => {
    const [x, y] = coord(position);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0c1926';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  let mapHeading = 0;
  let oldMode = '';
  const fmt = (t) => formatTime(t, 2);
  return {
    root,
    openFlySettings,
    toggleFlySettings,
    closeFlySettings,
    updateDevTools,
    setSuspended(value) {
      suspended = !!value;
      if (suspended && restartConfirm.open) restartConfirm.close();
      syncPauseOwnership();
    },
    syncSettings(next) {
      volumeControl.value = next.volume;
      paintPauseVolume();
      setChoiceValue(qualityControl, next.quality);
      setChoiceValue(cameraControl, next.cameraMode);
      $('motion').checked = next.reducedMotion;
      if (difficultyControl) setChoiceValue(difficultyControl, next.difficulty);
      for (const control of root.querySelectorAll('[data-setting]')) {
        const value = next[control.dataset.setting];
        if (control.type === 'checkbox') control.checked = value;
        else control.value = value;
      }
    },
    setResultsAvailable(available) {
      $('pause-results').classList.toggle('hidden', !available);
    },
    warmRaceFlags() {
      finishFlag.warm();
      lastLapFlag?.warm();
    },
    setFinish(result) {
      finish.classList.toggle('hidden', !result);
      finishFlag.setVisible(Boolean(result));
      if (!result) return;
      const player = result.standings?.find((entry) => entry.id === 'player');
      const valid = result.playerValid ?? player?.valid;
      const position = player?.position;
      const suffix = ['TH', 'ST', 'ND', 'RD'][position] ?? 'TH';
      finishCaption.classList.toggle('hidden', !valid || !position);
      finishCaption.textContent = position === 1 ? 'VICTORY' : 'FINISH';
      finish.querySelector('strong').textContent = !valid
        ? 'UNTIMED FINISH'
        : position
          ? `${position}${suffix}`
          : 'RACE COMPLETE';
      finish.querySelector('small').textContent = valid
        ? `${fmt(result.playerTotalTime)} · ${metadata.name}`
        : 'LAP INVALIDATED · SESSION RECORDED';
      $('pause-results').classList.remove('hidden');
    },
    setPlaytestCase(id) {
      if (casePicker) $('playtest-case').value = id;
    },
    setMode(mode) {
      if (mode === oldMode) return;
      if (mode !== 'paused' && restartConfirm.open) restartConfirm.close();
      oldMode = mode;
      syncPauseOwnership();
      updateRoster();
      for (const [id, show] of [
        ['pause-panel', mode === 'paused'],
        ['hud', mode === 'racing' || mode === 'countdown'],
        ['touch', mode === 'racing' || mode === 'countdown'],
        ['touch-pause', mode === 'racing' || mode === 'countdown'],
      ])
        $(id).classList.toggle('hidden', !show);
      root.classList.toggle(
        'driving',
        ['racing', 'paused', 'countdown'].includes(mode),
      );
      lights.classList.toggle(
        'hidden',
        mode !== 'countdown' &&
          !(mode === 'racing' && lights.dataset.step === '0'),
      );
      root.classList.toggle('paused', mode === 'paused');
      $('jump-repeat')?.classList.toggle('hidden', mode !== 'racing');
      if (mode !== 'racing') showSprintFinish(false);
      root.classList.toggle('flying', mode === 'fly');
      if (mode !== 'fly') closeFlySettings(false);
      $('fly-controls')?.classList.toggle('hidden', mode !== 'fly');
      root.querySelector('.masthead').inert = mode === 'paused';
      if (mode === 'paused') $('resume').focus({ preventScroll: true });
      else if (mode === 'fly')
        $('fly-settings-toggle')?.focus({ preventScroll: true });
      else if (mode === 'overview' || mode === 'title')
        root.querySelector('.wordmark').focus({ preventScroll: true });
      else if (root.contains(document.activeElement))
        document.activeElement.blur();
    },
    update(
      s,
      r,
      motion = null,
      {
        boostSpeed,
        practice = false,
        freestylePractice = null,
        gamepad = false,
        competition = null,
        resultsPending = false,
        mapPosition = null,
        mapForward = null,
        trial = null,
        cup = null,
        campaignHeat = false,
      } = {},
    ) {
      if (!suspended) finishFlag.update(settings.reducedMotion);
      currentCompetition = competition;
      if (hudShipId !== s.shipId) {
        hudShipId = s.shipId;
        racerColors = classificationColors(hudShipId);
        speedGauge.style.setProperty('--speed-gauge-color', racerColors.player);
      }
      $('pause-race-settings')?.classList.toggle(
        'hidden',
        !competition?.enabled || !!cup,
      );
      updateControlHints(gamepad);
      if (!playtest)
        $('restart').textContent = metadata.editorTest
          ? 'Restart test drive'
          : metadata.freestyle
            ? freestylePractice
              ? 'Retry transfer'
              : 'Restart full chain'
            : sprint
              ? 'Restart sprint'
              : competition?.enabled
                ? 'Restart race'
                : 'Restart practice';
      updateRoster();
      showSprintFinish(oldMode === 'racing' && !!r.complete && !resultsPending);
      const player = competition?.standings.find(
        (entry) => entry.id === 'player',
      );
      const courseDistance = sprint
        ? presentationDistance(track, s, {
            ...motion?.currentPose,
            grounded: motion?.mode !== 'flight',
          })
        : s.distance;
      root
        .querySelector('.position')
        .classList.toggle('hidden', !competition?.enabled);
      $('position').textContent =
        `${player?.position ?? '—'} / ${competition?.standings.length ?? RACE_FIELD_SIZE}`;
      $('position-state').textContent = competition?.playerFinished
        ? 'ESC · PAUSE'
        : '';
      root.querySelector('.lap > span').textContent = sprint
        ? r.complete
          ? 'FINISHED'
          : 'COURSE'
        : competition?.enabled
          ? competition.playerFinished
            ? 'FREE DRIVE'
            : 'RACE LAP'
          : 'PRACTICE LAP';
      const showLapProgress =
        !sprint && competition?.enabled && !competition.playerFinished;
      if (lastLap) {
        const showFlag =
          oldMode === 'racing' &&
          showLapProgress &&
          r.lap === competition.laps &&
          r.lap > 1 &&
          r.elapsed < 2;
        lastLap.classList.toggle('hidden', !showFlag);
        lastLapFlag.setVisible(showFlag);
        if (!suspended) lastLapFlag.update(settings.reducedMotion);
      }
      lapProgress.classList.toggle('hidden', !showLapProgress);
      lapProgress.classList.toggle(
        'on-final-lap',
        showLapProgress && r.lap >= 2,
      );
      const speed = Math.round(s.speed * 3.6);
      const digits = String(speed).padStart(3, '0');
      if (speedValue.textContent !== digits) {
        speedValue.textContent = digits;
        speedGauge.classList.toggle('has-four-digits', digits.length > 3);
      }
      const progress = speedProgress(speed, boostSpeed);
      if (progress !== lastSpeedProgress) {
        speedGauge.style.setProperty('--speed-progress', String(progress));
        lastSpeedProgress = progress;
      }
      $('time').textContent = fmt(r.elapsed);
      $('lap').textContent = sprint
        ? `${Math.min(r.complete ? 100 : 99, Math.max(0, Math.floor((100 * courseDistance) / track.finishDistance)))}%`
        : competition?.enabled && !competition.playerFinished
          ? `${Math.min(r.lap, competition.laps ?? 2)} / ${competition.laps ?? 2}`
          : String(r.lap).padStart(2, '0');
      const lowReserve = s.energy < LOW_RESERVE;
      const reserveValue = String(Math.round(s.energy));
      const reserveText = `${reserveValue}% remaining${lowReserve ? ', low reserve' : ''}`;
      reserveMeter.style.setProperty('--reserve-level', String(s.energy / 100));
      reserveMeter.classList.toggle('is-low', lowReserve);
      if (reserveMeter.getAttribute('aria-valuetext') !== reserveText) {
        reserveMeter.setAttribute('aria-valuenow', reserveValue);
        reserveMeter.setAttribute('aria-valuetext', reserveText);
      }
      const driveStatus =
        motion?.mode === 'recovery'
          ? motion.flight?.manualRecovery
            ? `CONTACT TEST · ${retryKey} TO REPEAT`
            : 'RECOVERY DELAY'
          : motion?.mode === 'flight'
            ? s.boosting
              ? 'AIR BOOST'
              : 'AIRBORNE'
            : motion?.vectorActive
              ? 'VECTOR DRIVE'
              : s.boosting
                ? 'BOOST ENGAGED'
                : 'MAGNETIC DRIVE';
      if (boostStatus.textContent !== driveStatus)
        boostStatus.textContent = driveStatus;
      boostStatus.classList.toggle(
        'active',
        Boolean(s.boosting || motion?.vectorActive),
      );
      $('last').textContent = sprint
        ? r.complete
          ? 'DESCENT COMPLETE'
          : `${Math.max(0, (track.finishDistance - courseDistance) / 1000).toFixed(2)} KM TO FINISH`
        : r.lastLap
          ? `LAST ${fmt(r.lastLap)}`
          : 'LAST —';
      const timed = competition?.enabled || r.valid;
      $('best').textContent = sprint
        ? r.complete
          ? timed
            ? 'RESULT RECORDED'
            : 'UNTIMED RESULT'
          : timed
            ? (copy.courseLabel ?? 'SUMMIT → RECEIVING ARRAY')
            : 'UNTIMED RUN'
        : !timed
          ? practice
            ? 'PRACTICE SECTION'
            : 'LAP INVALID'
          : r.best
            ? `BEST ${fmt(r.best)}`
            : '';
      const destination = metadata.editorTest
        ? 'Back to editor'
        : campaignHeat || cup?.fromCampaign
          ? 'Back to Campaign'
          : cup
            ? 'Back to Cups'
            : 'Race setup';
      $('home').textContent = destination;
      if ($('sprint-home')) $('sprint-home').textContent = destination + ' →';
      if (cup) {
        $('restart').textContent = 'Retry cup race · earlier scores kept';
        root.querySelector('.lap > span').textContent =
          `CUP ${cup.eventIndex + 1}/${cup.eventCount}`;
      }
      const delta = trial?.delta == null ? '' : formatDelta(trial.delta);
      const split = delta ? `S${trial.sector} Δ ${delta}` : '';
      if (timeSplit.textContent !== split) {
        timeSplit.textContent = split;
        timeSplit.classList.toggle('hidden', !split);
        timeSplit.classList.toggle('faster', delta.startsWith('−'));
        timeSplit.classList.toggle('slower', delta.startsWith('+'));
      }
      if (trial) {
        $('restart').textContent = 'Retry Time Trial';
        root.querySelector('.lap > span').textContent = 'TIME TRIAL';
        root.querySelector('.timing > span').textContent = sprint
          ? 'ELAPSED'
          : trial.start === 'standing'
            ? 'STANDING LAP'
            : 'LAP TIME';
        if (!sprint) $('lap').textContent = String(r.lap);
        $('time').textContent = fmt(trial.elapsed);
        const storageNote =
          trial.persistence?.saved === false
            ? 'BEST NOT SAVED'
            : trial.persistence?.ghostSaved === false
              ? 'GHOST NOT SAVED'
              : '';
        if (!sprint) {
          // Keep both records in fixed rows, including while the other lap
          // category is active. Status belongs above the running clock.
          const caption = root.querySelector('.timing > span');
          if (!trial.valid) caption.textContent = 'LAP INVALID';
          else if (storageNote) caption.textContent = storageNote;
          else if (
            trial.start === 'standing' &&
            trial.standingBest == null &&
            trial.flyingBest == null
          )
            caption.textContent = 'SET YOUR FIRST CLEAN LAP';
          $('last').textContent =
            `STANDING BEST: ${trial.standingBest == null ? 'PENDING' : fmt(trial.standingBest)}`;
          $('best').textContent =
            `FLYING BEST: ${trial.flyingBest == null ? 'PENDING' : fmt(trial.flyingBest)}`;
        } else {
          $('last').textContent = split
            ? ''
            : trial.ghost
              ? 'PERSONAL GHOST'
              : trial.best
                ? 'BEST TIME · NO GHOST'
                : 'SET YOUR FIRST BEST';
          $('best').textContent = !trial.valid
            ? `UNRANKED · ${retryKey} TO RETRY`
            : (trial.best ? `BEST ${fmt(trial.best)}` : 'NO DEVICES') +
              (storageNote ? ` · ${storageNote}` : ` · ${retryKey} RETRY`);
        }
      } else
        root.querySelector('.timing > span').textContent = sprint
          ? 'ELAPSED'
          : 'LAP TIME';
      ctx.clearRect(0, 0, mapWidth, mapHeight);
      ctx.lineWidth = 2.5;
      for (const { outline, color } of mapOutlines) {
        ctx.strokeStyle = color;
        ctx.stroke(outline);
      }
      for (const { x, y, label, color } of mapEndpoints) {
        ctx.fillStyle = color;
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText(
          label,
          x < 155 ? x + 7 : x - 39,
          Math.min(146, Math.max(10, y + 3)),
        );
      }
      if (competition?.enabled) {
        for (const rival of competition.standings) {
          if (rival.id === 'player' || rival.eliminated) continue;
          let position = track.mapPaths
            ? track.sampleSurface?.(rival.distance, rival.lateral)?.position
            : null;
          if (!position) {
            const frame = track.sample(rival.distance);
            position = frame.position
              .clone()
              .addScaledVector(frame.right, rival.lateral);
          }
          dot(
            position,
            racerColors[rival.id] ?? '#e7edf0',
            rival.team === 'quarry' ||
              rival.id === competition.relative?.ahead?.id ||
              rival.id === competition.relative?.behind?.id
              ? 3.5
              : 2.8,
          );
        }
      }
      const frame =
        mapPosition && mapForward
          ? null
          : (track.sampleSurface?.(s.distance, s.lateral) ??
            track.sample(s.distance));
      const [x, y] = coord(mapPosition ?? frame.position);
      const forwardX =
        mapForward?.x ??
        frame.tangent.x * Math.cos(s.heading) +
          frame.right.x * Math.sin(s.heading);
      const forwardZ =
        mapForward?.z ??
        frame.tangent.z * Math.cos(s.heading) +
          frame.right.z * Math.sin(s.heading);
      // A nearly vertical nose has no reliable direction on the X/Z map.
      if (forwardX ** 2 + forwardZ ** 2 > 0.001)
        mapHeading = Math.atan2(forwardZ, forwardX);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(mapHeading);
      ctx.fillStyle = racerColors.player;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4.5, 4.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4.5, -4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },
    setCountdown(step, cup) {
      if (cup?.cupId === 'apex' && step > 0) {
        const round = cup.eventIndex + 1;
        lights.dataset.apex =
          round === cup.eventCount
            ? 'Apex · Final round'
            : `Apex · Round ${round} / ${cup.eventCount}`;
      } else delete lights.dataset.apex;
      lights.classList.toggle('hidden', step === null);
      lights.dataset.step = String(step);
      lights.classList.toggle('go', step === 0);
      const label = step === 0 ? 'GO' : String(step ?? '');
      if (startLabel.textContent !== label) startLabel.textContent = label;
      startLamps.forEach((light, index) =>
        light.classList.toggle(
          'lit',
          step === 0 || (step > 0 && index < 4 - step),
        ),
      );
    },
    dispose() {
      listeners.abort();
      pausePanel.removeAttribute('aria-owns');
      root.remove();
    },
  };
}
