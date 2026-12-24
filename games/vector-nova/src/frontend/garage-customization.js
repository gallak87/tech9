import {
  FACTORY_APPEARANCE,
  LIVERIES,
  LOOK_SLOTS,
  PALETTE,
  liveryAvailable,
} from '../ships/appearance.js';
import { shipStats } from '../progression/ship-stats.js';
import { formatTime } from '../race/timing.js';
import { escapeHTML } from '../progression/view.js';

const channels = {
  primary: 'Primary',
  secondary: 'Secondary',
  exhaust: 'Exhaust',
  wake: 'Wake',
  gloves: 'Gloves',
  jacket: 'Jacket',
};
const finishes = { ceramic: 'Ceramic', metallic: 'Metallic', matte: 'Matte' };
const stripes = {
  factory: 'Factory',
  none: 'None',
  twin: 'Twin',
  slash: 'Slash',
};
const decals = { none: 'None', wing: 'Wing', bolt: 'Bolt', star: 'Star' };
const colors = new Map(PALETTE.map(({ color, name }) => [color, name]));
const choice = (
  key,
  label,
  options,
  value,
  chip = () => '',
  columns = Object.keys(options).length,
) => `<div class="paint-options">
  <h3>${label}</h3>
  <div class="garage-choices" style="--options:${columns}" role="group" aria-label="${label}">
    ${Object.entries(options)
      .map(
        ([id, title]) =>
          `<button data-paint="${key}" data-value="${id}" aria-pressed="${value === id}">${chip(id)}${title}</button>`,
      )
      .join('')}
  </div></div>`;

const numberLabel = (number) => String(number).padStart(2, '0');

export function appearancePanel(profile, craft, channel, lookSlot = 0) {
  const paint = profile.appearances?.[craft.id] ?? FACTORY_APPEARANCE;
  const accent = '#' + craft.liveryAccent.toString(16).padStart(6, '0');
  const saved = profile.savedLooks?.[craft.id] ?? [];
  const factory = {
    wake: accent,
    jacket: accent,
    gloves: accent,
    exhaust: '#2376ff',
  };
  const color = paint[channel];
  const colorName = colors.get(color) ?? color.toUpperCase();
  const number = paint.number;
  return `<section class="garage-paint" aria-label="${craft.name} appearance">
    <div class="garage-heading"><h2>Liveries</h2><span>${paint.livery === 'custom' ? 'Custom' : 'Select to apply'}</span></div>
    <div class="garage-choices livery-grid" style="--options:3">
      ${LIVERIES.map(({ id, name, requirement, appearance }) => {
        const locked = !liveryAvailable(id, profile);
        return `<button data-paint="livery" data-value="${id}" aria-pressed="${paint.livery === id}"
          style="--hull:${appearance.primary ?? '#eceeea'}; --accent:${appearance.secondary ?? accent}"
          ${locked ? `data-locked="${requirement}" aria-label="${name} locked. ${requirement}" title="${requirement}"` : ''}>
          <i></i>${name}${locked ? '<svg aria-hidden="true" viewBox="0 0 18 20"><rect x="2" y="9" width="14" height="10" rx="2"/><path d="M5 9V6a4 4 0 0 1 8 0v3"/></svg>' : ''}
        </button>`;
      }).join('')}
    </div>
    <div class="garage-heading paint-caption"><h2>Paint</h2><span>${colorName}</span></div>
    ${choice(
      'channel',
      'Paint area',
      channels,
      channel,
      (id) =>
        `<i class="paint-sample" style="--pigment:${paint[id] ?? factory[id] ?? 'var(--factory-paint)'}"></i>`,
      3,
    )}
    <div class="garage-choices paint-palette" style="--options:6" role="group" aria-label="${channels[channel]} color">
      ${PALETTE.map(
        ({ name, color: value }, index) =>
          `<button data-paint="color" data-value="${index}" title="${name}" aria-label="${name}" aria-pressed="${value === color}" style="--pigment:${value ?? 'var(--factory-paint)'}"></button>`,
      ).join('')}
    </div>
    ${choice('finish', 'Finish', finishes, paint.finish)}
    ${choice('stripe', 'Stripes', stripes, paint.stripe)}
    ${choice('decal', 'Decal', decals, paint.decal)}
    <label class="garage-number">Racing number
      <select data-number aria-label="Racing number">
        <option value="">Pilot badge</option>
        ${Array.from({ length: 100 }, (_, i) => `<option value="${i}"${number === i ? ' selected' : ''}>${numberLabel(i)}</option>`).join('')}
      </select>
    </label>
    <div class="garage-heading saved-heading"><h2>Saved looks</h2>
      <button data-look="reset">Reset defaults</button>
    </div>
    <div class="garage-choices saved-looks" style="--options:5" role="group" aria-label="Saved looks">
      ${Array.from({ length: LOOK_SLOTS }, (_, i) => {
        const look = saved[i];
        return `<button data-look="slot" data-value="${i}" aria-pressed="${lookSlot === i}" aria-label="Look ${i + 1}, ${look?.livery ?? 'empty'}">
          ${numberLabel(i + 1)} ${look ? `<i style="--paint:${look.primary ?? '#eceeea'};--trim:${look.secondary ?? accent};--wake:${look.wake ?? accent}"></i>` : 'Empty'}
        </button>`;
      }).join('')}
      <button data-look="save">${saved[lookSlot] ? 'Replace' : 'Save'}</button>
      <button data-look="load" ${saved[lookSlot] ? '' : 'disabled'}>Load</button>
    </div>
    <p class="paint-status" role="status">${craft.name} autosaves. Save a copy in a slot.</p>
  </section>`;
}

// The UI never alters the frozen factory or award palettes.
export function paintChange(profile, id, channel, key, value) {
  const before = profile.appearances?.[id] ?? FACTORY_APPEARANCE;
  if (key === 'livery') {
    if (value === 'factory') return null;
    return LIVERIES.find((item) => item.id === value)?.appearance;
  }
  const next = { ...before, livery: 'custom' };
  if (key === 'number') next.number = value === '' ? null : Number(value);
  else if (key === 'color') next[channel] = PALETTE[Number(value)].color;
  else next[key] = value;
  return next;
}

const pageSize = 4;
export function statisticsPanel(profile, craft, tracks, page) {
  const stats = shipStats(profile, craft.id);
  const metrics = [
    ['Entries', stats.entries],
    ['Wins', stats.wins],
    ['Podiums', stats.podiums],
    [
      'Distance',
      (stats.distanceM / 1000).toLocaleString('en-US', {
        maximumFractionDigits: 1,
      }),
      'km',
    ],
    ['Top speed', Math.round(stats.peakKmh), 'km/h'],
    ['Airtime', formatTime(stats.airtimeS).slice(0, -2)],
  ];
  const records = tracks.filter(({ id }) => stats.bests[id] != null);
  const pages = Math.ceil(records.length / pageSize);
  const rows = records.slice(page * pageSize, (page + 1) * pageSize);
  return `<section class="garage-stats" aria-label="${craft.name} statistics">
    <div class="garage-heading"><h2>Race history</h2><span>${craft.name}</span></div>
    <dl>${metrics.map(([label, value, unit]) => `<div><dt>${label}</dt><dd>${value}${unit ? ` <small>${unit}</small>` : ''}</dd></div>`).join('')}</dl>
    <div class="garage-heading bests-title"><h2>Personal bests</h2>
    ${
      pages > 1
        ? `<div class="garage-pager">
       <button data-bests="${(page + pages - 1) % pages}" data-dir="prev" aria-label="Previous records">‹</button>
       <span aria-live="polite">${page + 1} / ${pages}</span>
       <button data-bests="${(page + 1) % pages}" data-dir="next" aria-label="Next records">›</button>
     </div>`
        : ''
    }</div>
    ${
      rows.length
        ? `<ul>${rows
            .map(
              ({ id, name }) =>
                `<li><span>${escapeHTML(name)}</span><b>${formatTime(stats.bests[id])}</b></li>`,
            )
            .join('')}</ul>`
        : `<p class="garage-stats-empty">Finish a valid lap or sprint in ${craft.name} to set your first time.</p>`
    }
    <p>Best laps and sprint times across setups. Stock Time Trial records stay separate.</p>
  </section>`;
}
