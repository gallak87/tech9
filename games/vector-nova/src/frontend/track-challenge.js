// Course challenge is authored separately from the opponent difficulty setting.
export const TRACK_CHALLENGES = ['Warm-up', 'Easy', 'Medium', 'Hard'];

const challenges = {
  halcyon: 'Warm-up',
  orbital: 'Easy',
  'vesper-forest': 'Easy',
  nacre: 'Easy',
  glasswake: 'Easy',
  cindercoil: 'Medium',
  saffron: 'Medium',
  zephyr: 'Medium',
  helion: 'Hard',
  umbra: 'Hard',
  shatterline: 'Easy',
  worldspire: 'Medium',
  nightweir: 'Medium',
  colossus: 'Hard',
  'zephyr-skywell': 'Easy',
  'freestyle-oriel': 'Medium',
  'freestyle-ravel': 'Hard',
  'eliminator-glasswake': 'Easy',
  'eliminator-saffron': 'Medium',
  'eliminator-nomad': 'Hard',
  interceptor: 'Easy',
  'interceptor-helion': 'Medium',
  'interceptor-nightweir': 'Hard',
  ravel: 'Hard',
  nomad: 'Hard',
  tornado: 'Hard',
  jackpot: 'Hard',
  costa: 'Medium',
  momiji: 'Hard',
  alpine: 'Medium',
  narrows: 'Hard',
  oriel: 'Medium',
};

export const trackChallenge = (id) =>
  challenges[id.replace(/-wide$/, '')] ?? 'Unrated';
