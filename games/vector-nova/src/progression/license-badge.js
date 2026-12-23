import { assetURL } from '../assets/url.js';

export const licenseBadge = (tier) =>
  assetURL(`assets/menu/badges/${tier}.webp`);

export const licenseBadgeImage = (tier) =>
  `<img class="license-badge" src="${licenseBadge(tier)}" alt="">`;

export const formatLicenseMark = (mark) =>
  mark === '10' || mark === '01' ? '#' + mark : mark;
