// Stable action names are shared by the input sampler, editor and race cues.
// Freestyle has its own bindings so its attitude controls can reuse race keys.
export const actionNames = {
  throttle: 'Accelerate',
  brake: 'Brake',
  left: 'Steer left',
  right: 'Steer right',
  steer: 'Steering',
  boost: 'Boost',
  airbrake: 'Airbrake / Special',
  equipment1: 'Slot 1',
  equipment2: 'Slot 2',
  equipment3: 'Slot 3',
  equipment4: 'Slot 4',
  pitchDown: 'Pitch down',
  pitchUp: 'Pitch up',
  rollLeft: 'Roll left',
  rollRight: 'Roll right',
  attitude: 'Pitch / Roll',
  spinLeft: 'Spin left',
  spinRight: 'Spin right',
  camera: 'Change camera',
  restart: 'Recover / Retry',
};
export const slots = ['equipment1', 'equipment2', 'equipment3', 'equipment4'];
const keys = {
  throttle: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  boost: 'ShiftLeft',
  boostAlt: 'ShiftRight',
  airbrake: 'Space',
  camera: 'KeyC',
  restart: 'KeyR',
};
export const keyboardDefaults = {
  race: Object.freeze({
    ...keys,
    throttleAlt: 'ArrowUp',
    brakeAlt: 'ArrowDown',
    leftAlt: 'ArrowLeft',
    rightAlt: 'ArrowRight',
    equipment1: 'KeyQ',
    equipment1Alt: 'KeyJ',
    equipment2: 'KeyE',
    equipment2Alt: 'KeyK',
    equipment3: 'Digit1',
    equipment3Alt: 'KeyL',
    equipment4: 'Digit4',
    equipment4Alt: 'Semicolon',
  }),
  freestyle: Object.freeze({
    ...keys,
    pitchDown: 'ArrowUp',
    pitchUp: 'ArrowDown',
    rollLeft: 'ArrowLeft',
    rollRight: 'ArrowRight',
    spinLeft: 'KeyQ',
    spinRight: 'KeyE',
  }),
};
const common = {
  steer: 'left',
  throttle: 7,
  brake: 6,
  boost: 0,
  camera: 12,
  restart: 13,
};
const race = {
  ...common,
  airbrake: 4,
  equipment1: 2,
  equipment2: 3,
  equipment3: 1,
  equipment4: 5,
};
const aerial = {
  ...common,
  attitude: 'right',
  spinLeft: 4,
  spinRight: 5,
  airbrake: 1,
};
export const CONTROLLER_PRESETS = {
  race: { name: 'Race', race, freestyle: aerial },
  shoulders: {
    name: 'Shoulders',
    race: { ...race, boost: 5, equipment4: 0 },
    freestyle: aerial,
  },
  arcade: {
    name: 'Arcade',
    race: { ...race, throttle: 0, boost: 7 },
    freestyle: { ...aerial, throttle: 0, boost: 7 },
  },
};
export const CONTROLLER_DEFAULTS = Object.freeze({
  padLayout: 'race',
  steeringDeadZone: 0.15,
  glyphStyle: 'auto',
  keyboardBindings: null,
  controllerBindings: null,
});
const symbols = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: 'Shift',
  ShiftRight: 'R Shift',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '−',
  Equal: '=',
  Backquote: '`',
};
export const keyName = (code) =>
  symbols[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');
export const validKey = (code) =>
  typeof code === 'string' &&
  (Object.hasOwn(symbols, code) ||
    /^(Key[A-LN-Z]|Digit\d|Space|Numpad\d|Home|End|PageUp|PageDown|Insert|Delete)$/.test(
      code,
    ));
export const validButton = (index) =>
  Number.isInteger(index) &&
  index >= 0 &&
  index <= 15 &&
  index !== 8 &&
  index !== 9;
export function bindings(settings = {}, pad = false, freestyle = false) {
  const mode = freestyle ? 'freestyle' : 'race';
  if (!pad) return settings.keyboardBindings?.[mode] ?? keyboardDefaults[mode];
  return (
    settings.controllerBindings?.[mode] ??
    CONTROLLER_PRESETS[settings.padLayout]?.[mode] ??
    CONTROLLER_PRESETS.race[mode]
  );
}
function allowed(pad, previous, value) {
  if (!pad) return validKey(value);
  if (typeof previous === 'string')
    return value === 'left' || value === 'right';
  return validButton(value);
}
function validated(raw, pad) {
  if (!raw) return null;
  const result = {};
  for (const mode of ['race', 'freestyle']) {
    const base = pad ? CONTROLLER_PRESETS.race[mode] : keyboardDefaults[mode];
    const values = {};
    for (const key of Object.keys(base)) {
      const value = raw[mode]?.[key];
      if (!allowed(pad, base[key], value)) return null;
      values[key] = value;
    }
    if (new Set(Object.values(values)).size !== Object.keys(base).length)
      return null;
    result[mode] = Object.freeze(values);
  }
  return Object.freeze(result);
}
export function controllerSettings(settings = {}) {
  const controllerBindings =
    settings.padLayout === 'custom'
      ? validated(settings.controllerBindings, true)
      : null;
  return {
    ...CONTROLLER_DEFAULTS,
    controllerBindings,
    keyboardBindings: validated(settings.keyboardBindings, false),
    padLayout: controllerBindings
      ? 'custom'
      : Object.hasOwn(CONTROLLER_PRESETS, settings.padLayout)
        ? settings.padLayout
        : 'race',
    glyphStyle: ['xbox', 'playstation', 'generic'].includes(settings.glyphStyle)
      ? settings.glyphStyle
      : 'auto',
    steeringDeadZone: Number.isFinite(settings.steeringDeadZone)
      ? Math.max(0, Math.min(0.4, settings.steeringDeadZone))
      : 0.15,
  };
}
// Return the proposed transaction so the UI can ask before displacing a binding.
export function rebind(settings, pad, freestyle, action, value) {
  const current = bindings(settings, pad, freestyle);
  if (!Object.hasOwn(current, action)) return null;
  const previous = current[action];
  if (!allowed(pad, previous, value)) return null;
  const next = { ...current, [action]: value };
  const conflict = Object.keys(current).find(
    (other) => other !== action && current[other] === value,
  );
  if (conflict) next[conflict] = previous;
  const updated = {
    race: freestyle ? bindings(settings, pad) : next,
    freestyle: freestyle ? next : bindings(settings, pad, true),
  };
  return {
    conflict,
    changes: pad
      ? { padLayout: 'custom', controllerBindings: updated }
      : { keyboardBindings: updated },
  };
}

const layouts = {
  xbox: [
    'A',
    'B',
    'X',
    'Y',
    'LB',
    'RB',
    'LT',
    'RT',
    'View',
    'Menu',
    'LS',
    'RS',
  ],
  playstation: [
    '×',
    '○',
    '□',
    '△',
    'L1',
    'R1',
    'L2',
    'R2',
    'Create',
    'Options',
    'L3',
    'R3',
  ],
  generic: [
    '①',
    '②',
    '③',
    '④',
    'L1',
    'R1',
    'L2',
    'R2',
    'Select',
    'Start',
    'L3',
    'R3',
  ],
};
let currentID = '',
  activePad = false;
let nativeGlyphs = null;
const notifyDevice = () => {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new Event('vn-input-device'));
};
// Desktop integration point. Push the active controller's physical origins
// on configuration changes. Never poll Steam or IPC in the frame loop.
// Origins map standard gamepad button indices to other standard positions.
export function setControllerGlyphs(info) {
  nativeGlyphs =
    info && Object.hasOwn(layouts, info.family)
      ? {
          family: info.family,
          origins: Array.from({ length: 16 }, (_, index) => {
            const origin = info.origins?.[index];
            return Number.isInteger(origin) && origin >= 0 && origin < 16
              ? origin
              : index;
          }),
        }
      : null;
  notifyDevice();
}
export const glyphSource = () => nativeGlyphs;

export function glyphFamily(settings = {}, id = currentID) {
  if (Object.hasOwn(layouts, settings.glyphStyle)) return settings.glyphStyle;
  if (nativeGlyphs) return nativeGlyphs.family;
  if (
    /dualshock|dualsense|playstation|sony|054c|^wireless controller$/i.test(
      id,
    ) &&
    !/xbox/i.test(id)
  )
    return 'playstation';
  return !id ||
    /xbox|xinput|microsoft|045e|steam (deck|controller|virtual)/i.test(id)
    ? 'xbox'
    : 'generic';
}
export function buttonName(index, settings) {
  if (index === 'left' || index === 'right')
    return index === 'left' ? 'Left stick' : 'Right stick';
  if (nativeGlyphs && !Object.hasOwn(layouts, settings?.glyphStyle))
    index = nativeGlyphs.origins[index];
  return (
    ['D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'][index - 12] ??
    layouts[glyphFamily(settings)][index]
  );
}
export function actionLabel(settings, pad, action, freestyle = false) {
  const value = bindings(settings, pad, freestyle)[action];
  if (value === undefined) return '';
  return pad ? buttonName(value, settings) : keyName(value);
}
export const usingPad = () => activePad;
export function setDevice(pad, id = currentID) {
  if (activePad === pad && currentID === id) return;
  activePad = pad;
  currentID = id;
  notifyDevice();
}
