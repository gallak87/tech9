export const IS_DEMO = import.meta.env?.VN_EDITION === 'demo';
// The first Quick Race showcases Jackpot. The cup opens on the easier course.
export const DEMO_DEFAULT_LEVEL = 'jackpot';
export const DEMO_CUP_TRACKS = Object.freeze(['nacre', DEMO_DEFAULT_LEVEL]);
export const DEMO_LEVELS = Object.freeze(['orbital', ...DEMO_CUP_TRACKS]);
export const DEMO_CAREER_SLOTS_KEY = 'vertical-nova.demo.careers.v1';
// Sponsored kit is available immediately. It never enters the reward ledger.
export const DEMO_ENHANCEMENTS = Object.freeze({
  speed: 1,
  acceleration: 1,
  handling: 1,
  boost: 1,
});
export const DEMO_LOADOUT = Object.freeze(['jump', 'slipstream']);
export const DEMO_EQUIPMENT = Object.freeze([...DEMO_LOADOUT, 'deflector']);
export const DEMO_KIT_ICONS = Object.freeze([
  ...Object.entries(DEMO_ENHANCEMENTS).map(([id, rank]) => `${id}-${rank}`),
  ...DEMO_EQUIPMENT.map((id) => `equipment-${id}`),
]);
export const DEFAULT_LEVEL = IS_DEMO ? DEMO_DEFAULT_LEVEL : 'orbital';
export const QUAD_CORE_CUPS = Object.freeze([
  'founders',
  'frontier',
  'horizon',
  'apex',
]);
export const quadCoreWins = (profile) =>
  profile.cups.filter((id) => QUAD_CORE_CUPS.includes(id)).length;
