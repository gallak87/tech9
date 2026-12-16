// Save identities span editions; availability never deletes earned progress.
export const IS_DEMO = import.meta.env?.VN_EDITION === 'demo';
// The first Quick Race showcases Jackpot. The cup opens on the easier course.
export const DEMO_DEFAULT_LEVEL = 'jackpot';
export const DEMO_CUP_TRACKS = Object.freeze(['nacre', DEMO_DEFAULT_LEVEL]);
export const DEFAULT_LEVEL = IS_DEMO ? DEMO_DEFAULT_LEVEL : 'halcyon';
export const CAREER_SHIPS = Object.freeze([
  'kestrel',
  'shrike',
  'bastion',
  'needle',
]);
export const QUAD_CORE_CUPS = Object.freeze([
  'founders',
  'frontier',
  'horizon',
  'apex',
]);
export const DEMO_REQUIREMENTS = Object.freeze({
  'speed-1': { finishes: 1 },
  'equipment-jump': { finishes: 3 },
  'equipment-deflector': { cup: 'demo' },
  'boost-1': { trials: 1 },
});
export const quadCoreWins = (profile) =>
  profile.cups.filter((id) => QUAD_CORE_CUPS.includes(id)).length;
