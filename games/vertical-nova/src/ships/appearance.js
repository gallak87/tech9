import { IS_DEMO } from '../progression/edition.js';
import { tourOpen, worldChampion } from '../progression/saga.js';

export const LOOK_SLOTS = 3;

// Null preserves the individual hull's baked colours and pilot plate.
export const FACTORY_APPEARANCE = Object.freeze({
  primary: null,
  secondary: null,
  panel: null,
  finish: 'ceramic',
  stripe: 'factory',
  decal: 'none',
  number: null,
  exhaust: null,
  wake: null,
  gloves: null,
  jacket: null,
  livery: 'factory',
});

export const PALETTE = Object.freeze([
  { name: 'Factory', color: null },
  { name: 'Pearl', color: '#eceeea' },
  { name: 'Graphite', color: '#252b36' },
  { name: 'Vermilion', color: '#ed3a2c' },
  { name: 'Tangerine', color: '#ff7929' },
  { name: 'Solar', color: '#ffc234' },
  { name: 'Acid', color: '#a5ee45' },
  { name: 'Jade', color: '#05ceac' },
  { name: 'Ice', color: '#4bd3ff' },
  { name: 'Cobalt', color: '#3156e4' },
  { name: 'Ultraviolet', color: '#9650e8' },
  { name: 'Fuchsia', color: '#f4448b' },
]);

function livery(id, name, paint, requirement = '', earned = () => true) {
  const appearance = Object.freeze({
    ...FACTORY_APPEARANCE,
    wake: paint.secondary ?? null,
    ...paint,
    livery: id,
  });
  return { id, name, appearance, requirement, earned };
}

const starter = [
  livery('factory', 'Factory', {}),
  livery('ember', 'Ember', {
    primary: '#252b36',
    secondary: '#ff7929',
    finish: 'matte',
    stripe: 'slash',
    decal: 'bolt',
    exhaust: '#ff7929',
  }),
  livery('tidal', 'Tidal', {
    primary: '#3156e4',
    secondary: '#4bd3ff',
    stripe: 'twin',
    decal: 'wing',
    exhaust: '#4bd3ff',
  }),
];

// Award from existing milestones, independent of collection or license counts.
// The three earned palettes include exclusive pigments.
export const LIVERIES = Object.freeze(
  IS_DEMO
    ? starter
    : [
        ...starter,
        livery(
          'alpine',
          'Alpine',
          {
            primary: '#bbd6e2',
            secondary: '#133675',
            finish: 'metallic',
            stripe: 'slash',
            decal: 'wing',
            exhaust: '#72f5e6',
          },
          'Complete Pilot Trials',
          tourOpen,
        ),
        livery(
          'pulse',
          'Pulse',
          {
            primary: '#56178b',
            secondary: '#ff4272',
            stripe: 'twin',
            decal: 'bolt',
            exhaust: '#f041ee',
          },
          'Win a cup',
          (profile) => profile.cups.length > 0,
        ),
        livery(
          'aureus',
          'Aureus',
          {
            primary: '#dfa33c',
            secondary: '#2a191c',
            finish: 'metallic',
            stripe: 'twin',
            decal: 'star',
            exhaust: '#ffc65c',
          },
          'Become World Champion',
          worldChampion,
        ),
      ],
);

export function liveryAvailable(id, profile) {
  return LIVERIES.find((item) => item.id === id)?.earned(profile) ?? false;
}

const color = (value) =>
  value === null ||
  (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value));

// Earlier recipes left the panels at their factory finish. In the oldest
// recipes, wake also followed secondary paint and the suit used the hull accent.
export function migrateAppearance(value, { slot = false } = {}) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.hasOwn(value, 'panel')
  )
    return value;
  // Slots have always included all three channels.
  if (
    !slot &&
    ['wake', 'gloves', 'jacket'].every((key) => !Object.hasOwn(value, key))
  )
    return {
      ...value,
      panel: null,
      wake: value.secondary,
      gloves: null,
      jacket: null,
    };
  return { ...value, panel: null };
}

export function validAppearance(value, profile) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== Object.keys(FACTORY_APPEARANCE).length ||
    !Object.keys(FACTORY_APPEARANCE).every((key) => Object.hasOwn(value, key))
  )
    return false;
  if (value.livery !== 'custom') {
    const preset = LIVERIES.find((item) => item.id === value.livery);
    return Boolean(
      preset?.earned(profile) &&
      Object.entries(preset.appearance).every(
        ([key, expected]) => value[key] === expected,
      ),
    );
  }
  return (
    color(value.primary) &&
    color(value.secondary) &&
    color(value.panel) &&
    color(value.exhaust) &&
    color(value.wake) &&
    color(value.gloves) &&
    color(value.jacket) &&
    ['ceramic', 'metallic', 'matte'].includes(value.finish) &&
    ['factory', 'none', 'twin', 'slash'].includes(value.stripe) &&
    ['none', 'wing', 'bolt', 'star'].includes(value.decal) &&
    (value.number === null ||
      (Number.isInteger(value.number) &&
        value.number >= 0 &&
        value.number < 100))
  );
}
