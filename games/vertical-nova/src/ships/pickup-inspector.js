import { Box3, Vector3 } from 'three';
import { createPickupPreview } from './pickup-preview.js';
import { DEVICE_PREVIEWS } from './pickup-preview-sequence.js';
import { createRivalPreview } from './rivals.js';
import { createEnginePreview } from './engine-preview.js';
import { createPairedFraming } from './inspection-framing.js';
import { isLandingPreview } from './landing-demonstration.js';
import { THRUSTER_PREVIEW_TRAVEL } from './equipment-demonstration.js';
import './pickup-inspector.css';

const preferenceKey = 'vertical-nova.dev.inspector-preview';

// Loaded only by the browser inspector with dev=1 or dev=2.
export async function createPickupInspector({
  host,
  ship,
  airframe,
  frame,
  camera,
  getSettings,
  getDriving,
  onFramingChanged = () => {},
}) {
  let target, targetError;
  try {
    target = await createRivalPreview('rook', { settings: getSettings() });
  } catch {
    targetError = 'Rook target unavailable. Reload to retry.';
  }
  const element = document.createElement('section');
  element.className = 'inspection-pickups';
  element.setAttribute(
    'aria-label',
    'Powerup, equipment and contact sound and effects preview',
  );
  element.innerHTML = `<label for="inspection-pickup">Powerups, equipment & contact</label><div class="inspection-pickup-controls"><select id="inspection-pickup"></select><button type="button" data-trigger>Trigger</button><button type="button" data-stop>Stop</button></div><p data-detail></p><div class="inspection-reserve" data-reserve hidden><span>Demo boost reserve <output>25 → 70</output></span><meter min="0" max="100" value="25" aria-label="Demonstration boost reserve"></meter></div><label class="inspection-engine"><input type="checkbox" data-engine>Engine sound <span>Driving / Boost</span></label><label class="inspection-engine"><input type="checkbox" data-shield><span data-shield-label>Shield target</span></label><p role="status">Ready · Rook target ahead</p>`;
  const select = element.querySelector('#inspection-pickup');
  for (const name of new Set(DEVICE_PREVIEWS.map(({ group }) => group))) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const entry of DEVICE_PREVIEWS.filter(
      (entry) => entry.group === name,
    )) {
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = entry.label;
      group.append(option);
    }
    select.append(group);
  }
  const trigger = element.querySelector('[data-trigger]');
  const stop = element.querySelector('[data-stop]');
  const status = element.querySelector('[role="status"]');
  const engineToggle = element.querySelector('[data-engine]');
  const shieldToggle = element.querySelector('[data-shield]');
  const shieldLabel = element.querySelector('[data-shield-label]');
  const engine = createEnginePreview({ getState: getDriving, getSettings });
  select.value = 'ion';
  try {
    const remembered = localStorage.getItem(preferenceKey);
    if (DEVICE_PREVIEWS.some(({ id }) => id === remembered))
      select.value = remembered;
  } catch {
    /* Auditions remain usable when browser storage is unavailable. */
  }
  const remember = () => {
    if (!DEVICE_PREVIEWS.some(({ id }) => id === select.value)) return;
    try {
      localStorage.setItem(preferenceKey, select.value);
    } catch {
      /* Keep the current selection for this inspector's lifetime. */
    }
  };
  const updateShieldLabel = () => {
    const entry = DEVICE_PREVIEWS.find(({ id }) => id === select.value);
    element.querySelector('[data-detail]').textContent = entry?.detail
      ? `${entry.detail} · Staged studio demo`
      : '';
    shieldLabel.textContent =
      select.value === 'ion'
        ? 'Shield your ship · Ion'
        : 'Shield target · Arc / Repulsor / Lance';
    shieldToggle.disabled =
      !ship || !['arc', 'repulsor', 'ion', 'lance'].includes(select.value);
  };
  updateShieldLabel();
  let demonstration;
  const preview = createPickupPreview({
    ship,
    airframe,
    frame,
    camera,
    target: target?.group,
    getSettings,
    getDriving,
    onStatus: (text) => {
      status.textContent = text;
    },
    onDemonstration(demo) {
      demonstration = demo;
      const reserve = element.querySelector('[data-reserve]');
      reserve.hidden = !demo?.reserve;
      if (demo?.reserve)
        reserve.querySelector('meter').value = demo.reserve.value;
    },
  });
  preview.select(select.value);
  host.append(element);
  if (targetError) status.textContent = targetError;
  engineToggle.onchange = () => engine.setEnabled(engineToggle.checked);
  trigger.onclick = () => {
    remember();
    void preview.trigger(select.value, {
      shielded:
        shieldToggle.checked &&
        ['arc', 'repulsor', 'ion', 'lance'].includes(select.value),
    });
  };
  stop.onclick = () => preview.stop();
  select.onchange = () => {
    remember();
    preview.select(select.value);
    updateShieldLabel();
    onFramingChanged();
  };
  shieldToggle.onchange = () => preview.stop();
  const life = new AbortController();
  const syncForeground = () => {
    const foreground = !document.hidden && document.hasFocus();
    engine.setForeground(foreground);
    if (!foreground) preview.stop();
  };
  window.addEventListener('blur', syncForeground, { signal: life.signal });
  window.addEventListener('focus', syncForeground, { signal: life.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      syncForeground();
    },
    { signal: life.signal },
  );
  return {
    get demonstration() {
      return demonstration;
    },
    get active() {
      return preview.active;
    },
    update(dt) {
      preview.update(dt);
      engine.update();
    },
    configure() {
      preview.configure();
      target?.update({ quality: getSettings().quality });
      engine.update();
    },
    previewChanged: () => {
      void engine.changed();
    },
    framing(bounds) {
      const box = new Box3(
        new Vector3(...bounds.min),
        new Vector3(...bounds.max),
      );
      // Keep the entire bounded launch and recovery demonstration in frame.
      // This does not resize/recenter the camera while an ability is playing.
      box.min.x -= 0.7;
      box.max.x += 0.7;
      box.min.y -= 1.1;
      box.max.y += 0.5;
      box.min.z -= 4; // Driving exhaust extends beyond the authored hull bounds.
      if (select.value === 'thrusters') {
        // Room for opposing exhaust plumes at either end of the slide.
        box.min.x = -THRUSTER_PREVIEW_TRAVEL - 5.5;
        box.max.x = 5.5;
      }
      box.max.y +=
        select.value === 'jump'
          ? 9.4
          : isLandingPreview(select.value)
            ? 2.8
            : 0;
      if (select.value === 'slipstream') box.min.z = Math.min(box.min.z, -16);
      const subjects = [{ min: box.min.toArray(), max: box.max.toArray() }];
      if (
        target &&
        ['ion', 'arc', 'repulsor', 'lance', 'slipstream'].includes(select.value)
      ) {
        const other = target.group.userData.bounds;
        const targetBox = new Box3(
          new Vector3(...other.min),
          new Vector3(...other.max),
        ).translate(target.group.position);
        subjects.push({
          min: targetBox.min.toArray(),
          max: targetBox.max.toArray(),
        });
        box.union(targetBox);
      }
      const framing = {
        min: box.min.toArray(),
        max: box.max.toArray(),
        subjects,
      };
      return { ...framing, ...createPairedFraming(framing) };
    },
    setShip(next) {
      preview.setShip(next);
      ship = next;
      select.disabled =
        trigger.disabled =
        stop.disabled =
        engineToggle.disabled =
          !next;
      updateShieldLabel();
      void engine.changed();
      if (!next) status.textContent = 'Loading ship…';
    },
    getSnapshot: () => preview.getSnapshot(),
    audition(kind, options) {
      select.value = kind;
      remember();
      updateShieldLabel();
      preview.select(kind);
      onFramingChanged();
      return preview.trigger(kind, options);
    },
    dispose() {
      life.abort();
      engine.dispose();
      preview.dispose();
      target?.dispose();
      element.remove();
    },
  };
}
