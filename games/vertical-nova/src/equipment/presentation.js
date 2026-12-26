import { actionLabel, slots as actions } from '../input/bindings.js';
import { createEquipmentEffects } from './effects.js';
import { equipmentById, equipmentLabel } from '../progression/catalog.js';
import { rewardIcon } from '../progression/view.js';

function createCard(slot, index) {
  const item = equipmentById(slot.id);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'equipment-hud-slot hud-card';
  button.dataset.equipmentSlot = index;
  button.innerHTML = `
    <kbd aria-hidden="true"></kbd>
    ${rewardIcon(`equipment-${slot.id}`)}
    <span class="equipment-hud-copy"><strong>${equipmentLabel(slot.id)}</strong><em></em></span>
    <i class="equipment-hud-charge${item.charges === 2 ? ' dual' : ''}" aria-hidden="true"></i>
    <i class="equipment-hud-flash" aria-hidden="true"></i>`;
  return {
    button,
    keycap: button.querySelector('kbd'),
    status: button.querySelector('em'),
    flash: button.querySelector('.equipment-hud-flash'),
    item,
  };
}

function feedback(card, fired, pressed, recharged) {
  if (fired || pressed) {
    card.flash.animate(
      [
        { transform: 'none', background: fired ? '#ffffff75' : '#ff674649' },
        { transform: 'none', background: 'transparent' },
      ],
      fired ? 180 : 125,
    );
  } else if (recharged) {
    card.flash.animate(
      [{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }],
      300,
    );
  }
}

function updateCard(
  card,
  slot,
  label,
  gamepad,
  held,
  fired,
  racing,
  reducedMotion,
) {
  const { button, status, item, keycap } = card;
  // Keep the hold prompt steady between shots of an issued rapid-fire Lance.
  const repeating = slot.autoRepeat && held && slot.remaining > 0;
  const state =
    slot.active > 0 || repeating
      ? 'active'
      : slot.remaining > 0
        ? 'cooldown'
        : slot.blocked
          ? 'blocked'
          : 'ready';
  let hint = slot.blocked || (slot.autoRepeat ? 'Hold' : '');
  if (state === 'cooldown')
    hint =
      slot.remaining < 10
        ? `${(Math.ceil(slot.remaining * 10) / 10).toFixed(1)}s`
        : `${Math.ceil(slot.remaining)}s`;
  else if (item.charges && !hint) {
    const ready = Number(!slot.remaining) + Number(!slot.secondRemaining);
    hint = `${ready} / ${item.charges}`;
  }
  const shape = gamepad ? (label.length === 1 ? 'face' : 'pad') : 'key';
  if (keycap.textContent !== label || keycap.dataset.shape !== shape) {
    keycap.textContent = label;
    keycap.dataset.shape = shape;
    keycap.toggleAttribute('data-wide', label.length > 2);
    button.title = label ? `${item.name} · ${label}` : item.name;
  }
  if (status.textContent !== hint) status.textContent = hint;
  const description = `${button.title} · ${hint || state}`;
  if (button.ariaLabel !== description) button.ariaLabel = description;
  const previous = button.dataset.state;
  const wasHeld = button.hasAttribute('data-held');
  if (racing && !reducedMotion && !(slot.autoRepeat && wasHeld && held))
    feedback(
      card,
      fired,
      held && !wasHeld && !slot.autoRepeat,
      previous === 'cooldown' && state === 'ready',
    );
  button.toggleAttribute('data-held', held);
  if (previous !== state) button.dataset.state = state;
  button.disabled = !racing;
  const disabled =
    !racing || (!slot.autoRepeat && !!(slot.remaining || slot.blocked));
  if (button.ariaDisabled !== String(disabled))
    button.ariaDisabled = String(disabled);
  const cooldown = slot.cooldown ?? item.cooldown;
  const charge =
    slot.active > 0 && !item.charges
      ? slot.active / item.duration
      : 1 - slot.remaining / cooldown;
  button.style.setProperty('--charge', charge);
  if (item.charges) {
    button.toggleAttribute('data-recharging', slot.secondRemaining > 0);
    button.style.setProperty(
      '--second-charge',
      1 - slot.secondRemaining / cooldown,
    );
  }
}

export function createEquipmentPresentation({ host, airframe, activate }) {
  const hud = document.createElement('aside');
  hud.className = 'equipment-hud';
  hud.setAttribute('aria-label', 'Equipped abilities');
  host.append(hud);
  const effects = createEquipmentEffects(airframe);
  let key = '';
  let cards = [];
  hud.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    const button = event.target.closest('[data-equipment-slot]');
    if (!button || button.disabled || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    activate(Number(button.dataset.equipmentSlot), true);
  });
  hud.addEventListener('lostpointercapture', (event) => {
    const button = event.target.closest('[data-equipment-slot]');
    if (button) activate(Number(button.dataset.equipmentSlot), false);
  });
  hud.addEventListener('click', (event) => {
    // Keyboard and assistive clicks have no preceding pointer press.
    const button = event.target.closest('[data-equipment-slot]');
    if (!event.detail && button && !button.disabled) {
      activate(Number(button.dataset.equipmentSlot));
      button.blur();
    }
  });
  return {
    reset() {
      effects.reset();
      hud
        .getAnimations({ subtree: true })
        .forEach((animation) => animation.cancel());
      key = null;
    },
    update({
      equipment,
      cockpit,
      pose,
      mode,
      suspended,
      gamepad,
      touch,
      reducedMotion,
      settings,
      events,
    }) {
      const slots = equipment?.slots ?? [];
      const racing = mode === 'racing' && !suspended;
      const visible =
        !suspended && (racing || mode === 'countdown') && slots.some(Boolean);
      hud.hidden = !visible;
      hud.classList.toggle('in-cockpit', Boolean(cockpit));
      const next = slots.map((slot) => slot?.id).join(',');
      if (key !== next) {
        key = next;
        cards = slots.map((slot, index) => slot && createCard(slot, index));
        const buttons = cards.filter(Boolean).map((card) => card.button);
        hud.style.setProperty('--equipment-count', buttons.length);
        hud.replaceChildren(...buttons);
      }
      if (visible)
        slots.forEach((slot, index) => {
          if (!slot) return;
          const fired = events.some(
            (event) =>
              event.type === 'equipment-activate' &&
              event.payload.slot === index,
          );
          updateCard(
            cards[index],
            slot,
            touch ? '' : actionLabel(settings, gamepad, actions[index]),
            gamepad,
            equipment.held[index],
            fired,
            racing,
            reducedMotion,
          );
        });
      effects.update({
        equipment,
        pose,
        mode,
        suspended,
        reducedMotion,
        settings,
        events,
      });
    },
    dispose() {
      hud.remove();
      effects.dispose();
    },
  };
}
