import {
  appearancePanel,
  liveryPanel,
  statisticsPanel,
} from './garage-customization.js';
import { tuningPanel } from './garage-tuning.js';
import { factoryBay, factoryRotor } from './factory-07.js';
import { SHIPS } from '../ships/catalog.js';
import {
  PILOT_FINISHES,
  STARTER_FINISHES,
  pilotFinishAvailable,
  pilotPortrait,
} from '../ships/pilot-finishes.js';
import { COURSE_IDS } from '../levels/access.js';
import { assetURL } from '../assets/url.js';
import { IS_DEMO } from '../progression/edition.js';
import {
  ENHANCEMENTS,
  enhancementRanks,
  ALL_REWARDS,
  requirementText,
} from '../progression/catalog.js';
import {
  availableEquipment,
  equipmentCapacity,
  shipUnlocked,
  equippedItems,
} from '../progression/profile.js';
import { slots } from '../input/bindings.js';
import { bindingButton } from './rebind.js';
import {
  escapeHTML,
  performanceView,
  rewardIcon,
  shipLockText,
} from '../progression/view.js';
import './garage.css';

const fleet = ['shrike', 'bastion', 'needle', 'kestrel']
  .map((id) => SHIPS.find((ship) => ship.id === id))
  .filter(Boolean);

const pilotsButton = `<button class="garage-pilots" data-action="pilots">
    <svg viewBox="0 0 48 40" aria-hidden="true">
      <path d="M5 27C2 14 10 4 22 4c11 0 17 6 19 13l3 16-17 3-8-6-12-1Z"/>
      <path d="m40 14-20 2 3 6 19 1M9 25l10 1 9 6 10-2"/>
      <path class="helmet-glint" d="m30 18 7-.6"/>
    </svg>
    Pilots
  </button>`;

export function emptyGarageView() {
  return `<section class="garage-empty">
    <h1>No ships yet</h1>
    <p>Finish the factory exhibition to earn your Shrike.</p>
    <div class="garage-rail">
      ${pilotsButton}
      <button class="primary" data-action="career">Go to Campaign</button>
    </div>
  </section>`;
}

export function pilotsView(
  craft,
  { profile, selected, preview, directPilot, firstPilot, loan },
) {
  const accent =
    profile.appearances?.[craft.id]?.jacket ??
    '#' + craft.liveryAccent.toString(16).padStart(6, '0');
  const finishes = firstPilot ? STARTER_FINISHES : PILOT_FINISHES;
  // Relative URLs in CSS variables resolve against the bundled stylesheet.
  const previewURL = (path) => new URL(assetURL(path), document.baseURI).href;
  const header = `<header class="pilot-heading">
      <h1>${firstPilot ? 'Choose pilot' : 'Pilots'}</h1>
      ${
        firstPilot
          ? '<button class="primary" data-action="pilots-finish">Finish</button>'
          : `<button data-action="pilots-back">← ${directPilot ? 'Campaign' : 'Back to ships'}</button>`
      }
    </header>`;
  const picker = `<section class="pilot-finishes" aria-label="Choose helmet">
      ${finishes
        .map(({ id, name, description }) => {
          const locked = !pilotFinishAvailable(id, profile);
          const detail = locked
            ? `Campaign Specials · ${profile.specials.length}/${COURSE_IDS.length}`
            : description;
          return `<button ${locked ? 'disabled' : `data-finish="${id}"`} aria-pressed="${selected === id}" data-preview="${preview === id}">
          <span class="finish-swatch"><img src="${assetURL(pilotPortrait(id, craft.id))}" alt="" draggable="false"></span>
          <span><strong>${name}</strong><small>${detail}</small></span>
          ${locked ? '<svg class="finish-lock" viewBox="0 0 22 22" aria-label="Locked"><path d="M5 10h12v10H5zM7 10V7a4 4 0 0 1 8 0v3m-4 4v2" stroke="currentColor" stroke-width="2" fill="none"/></svg>' : '<span class="finish-check" aria-hidden="true">✓</span>'}
        </button>`;
        })
        .join('')}
      <p class="pilot-jacket">${loan ? 'Jacket trim · Factory loan' : 'Jacket trim ·'} <strong style="--pilot-accent:${accent}">${craft.name}</strong></p>
      ${firstPilot || directPilot || loan ? '<span class="garage-notice" role="status"></span>' : ''}
    </section>`;
  if (!firstPilot && !directPilot && !loan)
    return `<div class="garage-helmets">${header}${picker}</div>`;
  return `<div class="pilot-layout">
    ${header}
    <div class="ship-preview-slot" style="--pilot-bay:url('${previewURL('assets/ships/pilot-garage.png')}');--pilot-still:url('${previewURL(pilotPortrait(preview, craft.id))}')"><p role="status">Loading pilot preview…</p></div>
    ${picker}
  </div>`;
}

function fleetUpgradesView(profile, stock) {
  const ranks = enhancementRanks(profile);
  const upgrades = ENHANCEMENTS.flatMap((stat) => {
    const rank = ranks[stat.id];
    if (IS_DEMO && !rank) return [];
    const reward = ALL_REWARDS.find(
      (entry) => entry.stat === stat.id && entry.rank === (rank || 1),
    );
    if (!reward) return [];
    const benefit = `+${Math.round(stat.gains[reward.rank] * 100)}% across your fleet`;
    const requirement = requirementText(reward.requirement);
    const status = !rank
      ? `Locked · ${requirement}`
      : stock
        ? 'Unlocked · Inactive in stock Time Trial'
        : IS_DEMO
          ? 'Factory fitted'
          : 'Unlocked · Applies automatically to every ship';
    return `<div class="reward-chip-wrap rarity-${reward.rarity}"><button type="button" class="reward-chip garage-upgrade" data-fleet-upgrade="${reward.id}" data-fleet-state="${rank ? 'unlocked' : 'locked'}" aria-label="${escapeHTML(`${reward.name} · ${benefit} · ${status}`)}" aria-expanded="false" aria-describedby="garage-upgrade-${stat.id}">${rewardIcon(reward.id)}<span class="garage-upgrade-tier">${rank ? ['I', 'II', 'III'][rank - 1] : ''}</span></button><div class="reward-tooltip" id="garage-upgrade-${stat.id}" role="tooltip" hidden><strong>${reward.name} · ${benefit}</strong>${rank ? '' : `<small class="garage-upgrade-requirement">${escapeHTML(requirement)}</small>`}</div></div>`;
  });
  return `<section class="garage-upgrades${stock ? ' is-inactive' : ''}" data-reward-fit aria-label="Fleet upgrades"><div class="garage-upgrades-heading"><h2>Fleet upgrades</h2><span>${stock ? 'Inactive · Stock rules' : 'All ships'}</span></div><div class="garage-upgrade-list">${upgrades.join('')}</div></section>`;
}

const garageSections = ['Equipment', 'Tuning', 'Appearance', 'Statistics'];

export function garageFooter(notice, restart) {
  return `<span class="garage-notice" role="status" aria-live="polite">${escapeHTML(notice)}${restart ? ' Resume keeps your current setup. Restart to apply changes.' : ''}</span>${restart ? '<button type="button" class="primary" data-action="restart-loadout">Restart with new loadout</button>' : ''}`;
}

export function garageView({
  helmets,
  section = 'equipment',
  channel = 'primary',
  lookSlot = 0,
  page = 0,
  tracks = [],
  backdrop = factoryBay,
  raceRule = '',
  profile,
  craft,
  lockedShip,
  developer = false,
  stock = false,
  notice = '',
  restart = false,
}) {
  const unlocked = shipUnlocked(profile, craft.id, developer);
  const capacity = equipmentCapacity(profile, craft.id);
  const loadout = equippedItems(profile, craft.id);
  const count = loadout.filter(Boolean).length;
  const disabled = !unlocked || stock ? 'disabled' : '';

  const coreShip = SHIPS.find((ship) => ship.id === profile.exoticShip);
  const coreFitted = coreShip?.id === craft.id;
  const coreAction = `${coreFitted ? 'Remove Quad Core from' : 'Equip Quad Core on'} ${craft.name}`;
  const coreTitle = coreFitted
    ? `${coreAction}. Slots 3–4 will be unequipped.`
    : coreShip
      ? `${coreAction}. ${coreShip.name}'s slots 3–4 will be unequipped.`
      : coreAction;
  const coreControl =
    !IS_DEMO && profile.claims.includes('exotic-slot') && unlocked
      ? `<section class="garage-quad-core" aria-label="Quad Core"><button type="button" class="garage-core-toggle" data-action="toggle-exotic" aria-pressed="${coreFitted}" aria-label="${escapeHTML(coreAction)}" aria-describedby="garage-core-hint" title="${escapeHTML(coreTitle)}" ${disabled}>${rewardIcon('exotic-slot')}<span class="garage-core-label"><strong>Quad Core</strong><small>${coreFitted ? 'Equipped on this ship' : 'Equip on this ship'}</small></span><span class="garage-core-state" aria-hidden="true">${coreFitted ? '✓' : '+'}</span></button><p id="garage-core-hint">${stock ? 'Inactive in stock Time Trial.' : 'Four equipment slots'}</p>${coreShip && !coreFitted ? `<p class="core-warning">Moving it clears slots 3–4 on ${coreShip.name}.</p>` : ''}</section>`
      : '';
  const unlockedFleet = fleet.filter((ship) =>
    shipUnlocked(profile, ship.id, developer),
  );
  const equipment = availableEquipment(profile);
  const styling = !helmets && section === 'appearance';
  const hint = stock
    ? 'Stock Time Trial · Equipment and fleet upgrades are inactive.'
    : '';
  const detail = (item) =>
    `${item.name} · ${item.detail} · ${item.cooldown}s ${item.charges ? 'per charge' : 'cooldown'}`;
  const initial =
    equipment.find((item) => loadout.includes(item.id)) ?? equipment[0];
  const panels = {
    equipment:
      () => `<section class="garage-inventory" aria-label="Available equipment">
    <section class="garage-equipment" aria-label="Choose equipment"><div class="garage-heading garage-equipment-heading"><h2>${craft.name} loadout</h2><span class="garage-equipment-count">${stock ? 'Stock rules' : `<b>${count} / ${capacity}</b> equipped${capacity === 4 ? ' · Quad Core' : ''}`}</span></div>${raceRule ? `<p class="garage-rule">${raceRule}</p>` : ''}
    ${
      stock
        ? ''
        : `<div class="garage-slots">${loadout
            .map((id, i) => {
              const label =
                equipment.find((item) => item.id === id)?.name ?? 'Empty';
              return `<div class="garage-slot"><button data-slot="${i}" aria-pressed="false" ${disabled}><b>0${i + 1}</b>${id ? rewardIcon('equipment-' + id) : ''}<span>${label}</span></button>${bindingButton(slots[i], false)}${bindingButton(slots[i], true)}</div>`;
            })
            .join('')}</div>`
    }
    ${equipment.length ? '' : '<p class="garage-equipment-empty">No equipment unlocked yet.</p>'}
    </section>
      ${equipment.length ? '<div class="garage-heading"><h2>Inventory</h2></div>' : ''}
      <div class="garage-equipment-grid">${equipment
        .map((item) => {
          const index = loadout.indexOf(item.id),
            equipped = index >= 0;
          return `<button class="garage-equipment-card rarity-${item.rarity}" data-equip="${item.id}" data-equipment-detail="${escapeHTML(detail(item))}" aria-label="${escapeHTML(detail(item))}${equipped && !stock ? ` · Equipped: Slot ${index + 1}` : ''}" aria-pressed="${equipped && !stock}" ${disabled}>${rewardIcon(`equipment-${item.id}`)}<span><strong>${item.name}</strong><span class="garage-equipment-status">${equipped && !stock ? `✓ Slot ${index + 1}` : `${item.charges ? item.charges + ' × ' : ''}${item.cooldown}s`}</span></span></button>`;
        })
        .join(
          '',
        )}</div><p class="garage-equipment-detail">${initial ? escapeHTML(detail(initial)) : ''}</p><p class="garage-equipment-hint">${hint || (!disabled && equipment.length ? 'Select a slot, then an item. Rebind keys and buttons for all ships.' : '')}</p>
      ${coreControl}
    </section>`,
    tuning: () => tuningPanel(craft, raceRule),
    appearance: () => appearancePanel(profile, craft, channel, lookSlot),
    statistics: () => statisticsPanel(profile, craft, tracks, page),
  };
  return `<div class="garage-layout" data-section="${section}">
    <div class="garage-top">
      <section class="ship-details" aria-live="polite"><h1>${craft.name}</h1><p class="garage-role">${craft.role}</p></section>
      <div class="garage-rail">${pilotsButton}<nav class="garage-fleet" aria-label="Choose ship" style="--garage-ships:${unlockedFleet.length}">${unlockedFleet
        .map(
          (ship) =>
            `<button data-ship="${ship.id}" aria-pressed="${ship.id === craft.id}" ${lockedShip && lockedShip !== ship.id ? 'disabled' : ''} aria-label="Select ${ship.name}"><img src="${assetURL(`assets/menu/ships/${ship.id}.jpg`)}" alt=""><strong>${ship.name}${ship.id === craft.id ? ' ✓' : ''}</strong></button>`,
        )
        .join('')}</nav></div>
    </div>
    ${
      lockedShip
        ? `<div class="garage-cup-lock"><strong>Locked for this cup</strong><button type="button" data-action="garage-cup-abandon" aria-haspopup="dialog" aria-label="Abandon cup">Abandon</button></div>
    <dialog id="garage-cup-confirm" class="cup-dialog" aria-labelledby="garage-cup-title" aria-describedby="garage-cup-description"><div class="menu-card cup-dialog-card"><h2 id="garage-cup-title">Abandon this cup?</h2><p id="garage-cup-description">This ends your current run and clears its saved scores. You keep the trophies and rewards you earned.</p><form method="dialog" class="front-actions"><button autofocus>Cancel</button><button type="button" class="primary" data-action="garage-cup-confirm">Abandon cup</button></form></div></dialog>`
        : ''
    }
    <div class="garage-studio">
      <section class="garage-side ${styling ? 'garage-liveries' : 'garage-performance'}" aria-label="${styling ? 'Liveries' : 'Performance'}"${helmets ? ' inert' : ''}>
        ${
          styling
            ? liveryPanel(profile, craft)
            : helmets
              ? ''
              : `<div class="garage-heading"><h2>Performance</h2>${raceRule ? '<span>Tuning inactive</span>' : ''}</div>
        ${performanceView(craft, profile, { garage: true, stock, tuning: profile.tuning?.[craft.id] })}
        <div class="garage-legend"><span>Stock</span><span>Fleet upgrades</span><span>Tuning</span></div>
        ${fleetUpgradesView(profile, stock)}`
        }
      </section>
      <div class="garage-model">
        <div class="garage-bay" aria-hidden="true" style="--garage-bay:url('${new URL(assetURL(backdrop), document.baseURI).href}')">${backdrop === factoryBay ? factoryRotor : ''}</div>
        <div class="ship-preview-slot"><p role="status">Loading ship preview…</p></div>
        <span class="garage-ship-status">${!unlocked ? shipLockText(profile, craft.id) : ''}</span>
        <div class="transfer-slot ship-transfer"></div>
      </div>
      <div class="garage-console menu-card">
        ${
          helmets ??
          `<nav class="garage-sections" aria-label="Garage sections">${garageSections
            .map(
              (label) =>
                `<button data-section="${label.toLowerCase()}" aria-pressed="${section === label.toLowerCase()}">${label}</button>`,
            )
            .join('')}</nav>
        <div class="garage-pane">${panels[section]()}</div>`
        }
      </div>
    </div>
    <footer class="garage-footer">${garageFooter(notice, restart)}</footer></div>`;
}

export function showGarageEquipment(root, button) {
  if (!button?.dataset.equipmentDetail) return;
  const detail = root.querySelector('.garage-equipment-detail');
  if (detail) detail.textContent = button.dataset.equipmentDetail;
}

// Keyboard and gamepad share this spatial path, including exits from each grid.
export function navigateGarage(event, root) {
  const button = event.target.closest('button, input[data-tune]');
  const vertical = ['ArrowUp', 'ArrowDown'].includes(event.code);
  if (button?.matches('input') && !vertical) return false;
  if (
    !button ||
    !root.contains(button) ||
    ![
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
    ].includes(event.code)
  )
    return false;
  const controls = [
    ...root.querySelectorAll(
      'button, canvas[tabindex], select[data-number], input[data-tune]',
    ),
  ].filter(
    (item) =>
      !item.disabled &&
      !item.closest('[inert]') &&
      item.getClientRects().length,
  );
  const group = button.closest(
    '.garage-fleet, .garage-sections, .garage-upgrade-list, .garage-equipment-grid, .garage-choices, .pilot-finishes',
  );
  const items = group
    ? [...group.querySelectorAll('button')].filter((item) => !item.disabled)
    : controls;
  const columns = group
    ? getComputedStyle(group).gridTemplateColumns.split(' ').length
    : 1;
  const direction = ['ArrowLeft', 'ArrowUp'].includes(event.code) ? -1 : 1;
  const step = vertical ? columns * direction : direction;
  const index =
    event.code === 'Home'
      ? 0
      : event.code === 'End'
        ? items.length - 1
        : items.indexOf(button) + step;
  let next = items[index];
  if (button.closest('.garage-rail') && vertical)
    next =
      event.code === 'ArrowUp'
        ? (root.querySelector('[data-action="resume-session"]') ??
          root.querySelector('[data-action="garage-tab"]'))
        : (root.querySelector('.garage-empty [data-action="career"]') ??
          root.querySelector('[data-action="garage-cup-abandon"]') ??
          root.querySelector('[data-finish][aria-pressed="true"]') ??
          root.querySelector('.garage-sections [aria-pressed=true]') ??
          root.querySelector('.garage-equipment-card:not(:disabled)') ??
          root.querySelector('.ship-preview canvas'));
  if (button.dataset.action === 'pilots-back' && vertical)
    next = root.querySelector(
      direction < 0
        ? '[data-action="garage-tab"]'
        : '[data-finish][aria-pressed="true"]',
    );
  if (
    button.dataset.action === 'pilots-finish' &&
    (vertical || event.code === 'ArrowLeft')
  )
    next = root.querySelector('[data-finish][aria-pressed="true"]');
  if (button.dataset.finish) {
    if (event.code === 'ArrowLeft')
      next = root.querySelector('.ship-preview canvas');
    else if (event.code === 'ArrowRight' || !next)
      next =
        root.querySelector('[data-action="pilots-finish"]') ??
        next ??
        root.querySelector('[data-action="pilots-back"]');
  }
  const activeSection = root.querySelector(
    '.garage-sections [aria-pressed=true], [data-finish][aria-pressed=true]',
  );
  const activeHull = root.querySelector('.garage-fleet [aria-pressed=true]');
  const panel = root.querySelector('.garage-pane');
  const panelItems = controls.filter((item) => panel?.contains(item));
  const preview = root.querySelector('.ship-preview canvas');
  const livery =
    root.querySelector('.livery-grid [aria-pressed=true]') ??
    root.querySelector('.livery-grid button');
  if (button.dataset.section && event.code === 'ArrowLeft' && !next)
    next =
      livery ??
      controls.find((item) => item.hasAttribute('data-fleet-upgrade')) ??
      preview;
  if (button.dataset.paint === 'livery') {
    if (vertical && !next) next = direction < 0 ? activeHull : activeSection;
    if (event.code === 'ArrowRight' && index % columns === 0)
      next = panelItems[0];
    if (event.code === 'ArrowLeft' && (index + 1) % columns === 0)
      next = preview;
  }
  if (button.hasAttribute('data-fleet-upgrade')) {
    if (vertical) next = direction < 0 ? activeHull : activeSection;
    else if (!next) next = direction < 0 ? preview : activeSection;
  }
  // Desktop appends its fullscreen control after the page. Leave the bottom
  // row through it before wrapping back to the active section.
  const afterPanel =
    controls.find((item) => item.hasAttribute('data-desktop-fullscreen')) ??
    activeSection;
  if (button.dataset.action === 'garage-cup-abandon' && vertical)
    next = direction < 0 ? activeHull : activeSection;
  if (button.dataset.section && vertical)
    next =
      direction < 0
        ? (root.querySelector('[data-action="garage-cup-abandon"]') ??
          activeHull)
        : (panelItems[0] ?? preview);
  if (panel?.contains(button)) {
    if (vertical) {
      if (group && !next) {
        const edge = direction < 0 ? items[0] : items.at(-1);
        next = panelItems[panelItems.indexOf(edge) + direction];
        if (direction < 0 && next?.closest('.garage-slot')) {
          const slots = next.closest('.garage-slots');
          const width =
            getComputedStyle(slots).gridTemplateColumns.split(' ').length;
          next =
            slots.children[
              Math.floor((slots.children.length - 1) / width) * width
            ].querySelector('[data-slot]');
        }
      } else if (!group) {
        next = panelItems[panelItems.indexOf(button) + direction];
      }
      const slot = button.closest('.garage-slot');
      if (slot) {
        const slots = [...slot.parentElement.children];
        const width = getComputedStyle(
          slot.parentElement,
        ).gridTemplateColumns.split(' ').length;
        const rowPeer = slots[slots.indexOf(slot) + direction * width];
        next =
          rowPeer?.children[[...slot.children].indexOf(button)] ??
          (direction < 0
            ? activeSection
            : panelItems.find((item) => !item.closest('.garage-slot')));
      }
      next ??=
        direction < 0
          ? activeSection
          : (root.querySelector('[data-action="restart-loadout"]') ??
            afterPanel);
    } else if (event.code === 'ArrowLeft' && panelItems[0] === button)
      next = livery ?? preview;
  }
  if (button.dataset.action === 'restart-loadout' && vertical)
    next = direction < 0 ? (panelItems.at(-1) ?? activeSection) : afterPanel;
  if (!next)
    next =
      controls[
        Math.max(
          0,
          Math.min(controls.length - 1, controls.indexOf(button) + direction),
        )
      ];
  event.preventDefault();
  next?.focus({ preventScroll: true });
  next?.scrollIntoView({ block: 'nearest' });
  return true;
}
