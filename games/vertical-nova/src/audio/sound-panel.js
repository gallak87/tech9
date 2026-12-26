import { soundEffects } from './sounds.js';
import { createSoundPreview } from './sound-preview.js';
import './sound-panel.css';

const preferenceKey = 'vertical-nova.dev.sound';

export function createSoundPanel({ clearInput = () => {}, getSettings } = {}) {
  const root = document.createElement('section');
  root.className = 'sound-panel';
  root.dataset.soundPanel = '';
  root.setAttribute('aria-label', 'Sound effects audition');
  root.innerHTML = `
    <div class="sound-panel-heading">
      <label for="sound-picker">Sounds</label>
      <span data-count></span>
      <span role="status">Ready</span>
    </div>
    <div class="sound-panel-filters" id="sound-filters">
      <input type="search" placeholder="Search sounds" aria-label="Search sounds" aria-controls="sound-picker" title="Search by name, group or ID. Use ↑ and ↓ to select, Enter to play." data-controller-keyboard="Enter">
      <select aria-label="Sound group" aria-controls="sound-picker"><option value="">All groups</option></select>
    </div>
    <div class="sound-panel-controls">
      <select id="sound-picker" size="7" aria-label="Sound effect" aria-keyshortcuts="/" data-controller-keyboard="Enter"></select>
      <button type="button" data-play-sound aria-label="Play selected sound" title="Play or replay (Enter)">Play</button>
      <button type="button" data-stop-sound aria-label="Stop sound" aria-disabled="true" title="Stop sound">Stop</button>
      <button type="button" data-clear-sounds aria-label="Reset sound filters" hidden>Reset</button>
      <span class="sound-panel-hint">↑ ↓ Select &nbsp; ↵ Play</span>
    </div>`;
  const picker = root.querySelector('#sound-picker');
  const filters = root.querySelector('#sound-filters');
  const search = filters.querySelector('input');
  const group = filters.querySelector('select');
  const count = root.querySelector('[data-count]');
  const play = root.querySelector('[data-play-sound]');
  const stop = root.querySelector('[data-stop-sound]');
  const reset = root.querySelector('[data-clear-sounds]');
  const status = root.querySelector('[role="status"]');
  for (const name of new Set(soundEffects.map((sound) => sound.group)))
    group.add(new Option(name, name));

  const preview = createSoundPreview({
    getSettings,
    onStatus: (text) => {
      status.textContent = text;
      const active = text === 'Playing' || text === 'Loading';
      play.textContent = active ? 'Replay' : 'Play';
      stop.setAttribute('aria-disabled', String(!active));
    },
  });

  let selection;
  try {
    selection = localStorage.getItem(preferenceKey);
  } catch {
    /* Auditions remain usable when browser storage is unavailable. */
  }
  function selectSound() {
    if (!picker.value) return;
    if (picker.value !== selection) preview.stop();
    selection = picker.value;
    try {
      localStorage.setItem(preferenceKey, selection);
    } catch {
      /* Keep the current selection for this panel's lifetime. */
    }
  }

  function filterSounds() {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const options = document.createDocumentFragment();
    let section;
    let matches = 0;
    for (const sound of soundEffects) {
      if (group.value && group.value !== sound.group) continue;
      const text = `${sound.group} ${sound.label} ${sound.id}`.toLowerCase();
      if (!terms.every((term) => text.includes(term))) continue;
      if (!group.value && section?.label !== sound.group) {
        section = document.createElement('optgroup');
        section.label = sound.group;
        options.append(section);
      }
      (section ?? options).append(new Option(sound.label, sound.id));
      matches++;
    }
    if (!matches) options.append(new Option('No matching sounds', ''));
    picker.replaceChildren(options);
    picker.value = selection ?? '';
    if (picker.selectedIndex < 0) picker.selectedIndex = 0;
    picker.disabled = play.disabled = !matches;
    const filtered = group.value || terms.length;
    count.textContent = filtered
      ? `${matches} / ${soundEffects.length}`
      : String(matches);
    reset.hidden = !filtered;
    if (picker.value !== selection) preview.stop();
  }

  const life = new AbortController();
  const listen = (target, type, listener) =>
    target.addEventListener(type, listener, { signal: life.signal });
  const audition = () => {
    if (!picker.value) return;
    selectSound();
    void preview.play(picker.value);
  };
  listen(play, 'click', audition);
  listen(picker, 'dblclick', audition);
  listen(stop, 'click', () => {
    if (stop.getAttribute('aria-disabled') === 'false') preview.stop();
  });
  listen(picker, 'change', selectSound);
  listen(group, 'change', filterSounds);
  listen(search, 'input', filterSounds);
  listen(reset, 'click', () => {
    search.value = group.value = '';
    filterSounds();
    search.focus();
  });
  listen(root, 'keydown', (event) => {
    if (event.key === 'Escape') return;
    event.stopPropagation();
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
      return;
    const fromSearch = event.target === search;
    if (event.key === '/' && event.target === picker) {
      event.preventDefault();
      search.select();
    } else if (
      event.key === 'Enter' &&
      (fromSearch || event.target === picker)
    ) {
      event.preventDefault();
      if (!event.repeat) audition();
    } else if (fromSearch && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const index = picker.selectedIndex + (event.key === 'ArrowUp' ? -1 : 1);
      if (picker.disabled || !picker.options[index]) return;
      picker.selectedIndex = index;
      selectSound();
    }
  });
  listen(root, 'keyup', (event) => event.stopPropagation());
  listen(root, 'pointerdown', (event) => event.stopPropagation());
  listen(root, 'focusin', clearInput);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) preview.stop();
  });
  filterSounds();
  return {
    mount(dock) {
      dock.append(root);
      picker.selectedOptions[0]?.scrollIntoView({ block: 'nearest' });
    },
    unmount() {
      preview.stop();
      root.remove();
    },
    configure: () => preview.configure(),
    dispose() {
      life.abort();
      preview.dispose();
      root.remove();
    },
  };
}
