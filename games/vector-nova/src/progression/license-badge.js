import { assetURL } from '../assets/url.js';

export const licenseBadge = (tier) =>
  assetURL(`assets/menu/badges/${tier}.webp`);

export const licenseBadgeImage = (tier) =>
  `<img class="license-badge" src="${licenseBadge(tier)}" alt="">`;
