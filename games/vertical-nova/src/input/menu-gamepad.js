import { setDevice, usingPad } from './bindings.js';
import { readGamepad } from './gamepad.js';

const controlSelector =
  'button, a[href], select, textarea, input, summary, [tabindex]';
const linearRoots = new Set([
  'pause-panel',
  'sprint-finish-actions',
  'fly-settings',
  'fly-controls',
]);

// Controller navigation uses the same menu actions as keyboard/mouse.
// Racing remains owned by createInput; no synthetic throttle/steering here.
export function menuIntent(pad, { stickNavigation = true } = {}) {
  const pressed = (i) => !!pad?.buttons[i]?.pressed;
  return {
    accept: pressed(0),
    back: pressed(1),
    secondary: pressed(3),
    leftShoulder: pressed(4),
    rightShoulder: pressed(5),
    pause: pressed(9),
    music: pressed(8),
    x: pressed(14)
      ? -1
      : pressed(15)
        ? 1
        : stickNavigation && Math.abs(pad?.axes[0] ?? 0) > 0.55
          ? Math.sign(pad.axes[0])
          : 0,
    y: pressed(12)
      ? -1
      : pressed(13)
        ? 1
        : stickNavigation && Math.abs(pad?.axes[1] ?? 0) > 0.55
          ? Math.sign(pad.axes[1])
          : 0,
  };
}
export function bindMenuGamepad(
  signal,
  { toggleMusic = () => {}, onSecondaryAction = () => {}, onShoulder } = {},
) {
  let previous = {},
    direction = '',
    nextRepeat = 0,
    connected = false,
    padIdentity = null,
    editorFlyBlocked = false,
    controllerFocus = null,
    frame;
  function visible(element) {
    if (
      !element?.getClientRects().length ||
      element.closest('[hidden], .hidden, [inert]') ||
      element.checkVisibility?.({ visibilityProperty: true }) === false
    )
      return false;
    // Collapsed details can still give their non-summary children layout boxes.
    let details = element.closest('details:not([open])');
    while (details) {
      if (!details.querySelector(':scope > summary')?.contains(element))
        return false;
      details = details.parentElement?.closest('details:not([open])');
    }
    return true;
  }
  const modalRoot = () =>
    [...document.querySelectorAll('dialog:modal, [data-menu-modal]')]
      .reverse()
      .find(visible);
  const menuRoot = () => {
    const modal = modalRoot();
    if (modal) return modal;
    const completion = document.querySelector('.completion-cinematic');
    if (visible(completion)) return completion;
    const music = document.querySelector(
      '[data-music-player][data-menu-active]',
    );
    if (visible(music)) return music;
    const front = document.querySelector('#front-shell');
    if (visible(front)) return front;
    const editor = document.querySelector('#track-editor-host');
    if (visible(editor)) return editor;
    const inspector = document.querySelector('#inspector-host');
    if (visible(inspector)) return inspector;
    for (const selector of [
      '#pause-panel',
      '#sprint-finish-actions',
      '#fly-settings',
      '#fly-controls',
      'body[data-screen="review"] #game-host #interface',
    ]) {
      const panel = document.querySelector(selector);
      if (visible(panel)) return panel;
    }
    return null;
  };
  const externalPanelsFor = (root) =>
    [
      'front-shell',
      'inspector-host',
      'track-editor-host',
      'pause-panel',
    ].includes(root.id)
      ? [document.querySelector('[data-music-player]')].filter(
          (panel) => visible(panel) && !root.contains(panel),
        )
      : [];
  function key(value, target) {
    return !target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: value,
        code: value,
        bubbles: true,
        cancelable: true,
      }),
    );
  }
  function back(root) {
    const focused = document.activeElement;
    // Covered controls cannot handle Back. Retain the editor's inner event root
    // if focus was lost while the editor was open.
    const target = root?.contains(focused)
      ? focused
      : ((root?.id === 'track-editor-host' ? root.firstElementChild : root) ??
        document.body);
    if (key('Escape', target) || !root?.matches?.('dialog:modal')) return;
    if (typeof root.requestClose === 'function') root.requestClose();
    else if (root.dispatchEvent(new Event('cancel', { cancelable: true })))
      root.close();
  }
  function controlKey(binding, value, target) {
    if (!binding) return false;
    const keys = binding.getAttribute('data-controller-keyboard');
    return (!keys || keys.split(/\s+/).includes(value)) && key(value, target);
  }
  const eligible = (el) =>
    !el.disabled &&
    !el.matches(':disabled') &&
    el.tabIndex >= 0 &&
    !el.hasAttribute('data-controller-skip') &&
    visible(el) &&
    el.type !== 'hidden';
  function clearControllerFocus() {
    controllerFocus?.removeAttribute?.('data-controller-focus');
    controllerFocus = null;
  }
  function showControllerFocus() {
    const target = document.activeElement;
    if (target === controllerFocus) return;
    clearControllerFocus();
    if (!target?.matches(controlSelector) || !eligible(target)) return;
    controllerFocus = target;
    target.setAttribute('data-controller-focus', '');
  }
  function activate(root) {
    const target = document.activeElement;
    if (
      target &&
      eligible(target) &&
      (root.contains(target) ||
        externalPanelsFor(root).some((panel) => panel.contains(target)))
    ) {
      if (
        !controlKey(
          target.closest('[data-controller-keyboard]'),
          'Enter',
          target,
        )
      )
        target.click?.();
    } else navigate(root, 0, 1);
  }
  function navigate(root, x, y) {
    const controls = [root, ...externalPanelsFor(root)].flatMap((panel) =>
      [...panel.querySelectorAll(controlSelector)].filter(eligible),
    );
    const target = document.activeElement;
    if (!controls.includes(target)) {
      controls[0]?.focus();
      return;
    }
    const arrow = x
      ? x < 0
        ? 'ArrowLeft'
        : 'ArrowRight'
      : y < 0
        ? 'ArrowUp'
        : 'ArrowDown';
    const binding = target.closest('[data-controller-keyboard]');
    if (controlKey(binding, arrow, target)) return;
    if (x && target.matches('[data-choice]')) {
      key(arrow, target);
      return;
    }
    if (
      x &&
      target.matches('input[type="range"], input[type="number"], select')
    ) {
      const before = target.value;
      if (target.tagName === 'SELECT') {
        for (
          let index = target.selectedIndex + x;
          index >= 0 && index < target.options.length;
          index += x
        ) {
          if (target.options[index].matches(':disabled')) continue;
          target.selectedIndex = index;
          break;
        }
      } else if (target.step !== 'any') target.stepUp(x);
      if (target.value !== before) {
        if (target.tagName !== 'SELECT')
          target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    // Existing grid/list handlers retain their own spatial navigation.
    if (
      !binding &&
      target.matches('button') &&
      !linearRoots.has(root.id) &&
      key(arrow, target) &&
      document.activeElement !== target
    )
      return;
    // A spatial handler at an edge may leave focus unchanged. Continue through
    // the root's native controls so header/global actions remain reachable.
    const index = controls.indexOf(target);
    controls[(index + (x || y) + controls.length) % controls.length]?.focus();
  }
  // Track edges and deliberate stick movements. A connected, resting pad
  // (or a held accelerator) must not steal keyboard prompts every frame.
  let lastButtons = 0;
  const axes = [0, 0, 0, 0];
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.isTrusted && !event.repeat) setDevice(false);
    },
    { signal, capture: true },
  );
  function poll(now) {
    if (signal.aborted) return;
    const pad = readGamepad();
    const root = menuRoot();
    let buttons = 0,
      moved = false;
    if (pad) {
      for (let i = 0; i < pad.buttons.length; i++)
        if (pad.buttons[i].pressed || pad.buttons[i].value > 0.25)
          buttons |= 1 << i;
      for (let i = 0; i < 4; i++) {
        const axis = pad.axes[i] ?? 0;
        if (Math.abs(axis - axes[i]) > 0.2) {
          axes[i] = axis;
          if (Math.abs(axis) > 0.24) moved = true;
        }
      }
      setDevice(usingPad() || !!(buttons & ~lastButtons) || moved, pad.id);
    } else if (connected) setDevice(false, '');
    lastButtons = buttons;
    if (connected && !pad && !root) back(null);
    connected = !!pad;
    // Calibration must not edit its own value while the player tests full lock.
    // D-pad navigation remains available throughout the controller section.
    const intent = menuIntent(pad, {
      stickNavigation:
        root?.id !== 'fly-controls' &&
        !document.activeElement?.closest('.stick-calibration'),
    });
    const identity = pad ? `${pad.index}:${pad.id}` : null;
    if (identity !== padIdentity) {
      // Connecting with A/Start held must not activate or resume a menu.
      previous = intent;
      direction = '';
      nextRepeat = 0;
      padIdentity = identity;
    }
    if (root?.dataset?.listening) {
      if (
        (intent.pause && !previous.pause) ||
        (root.dataset.listening === 'keyboard' && intent.back && !previous.back)
      )
        root.close();
      else root.dispatchEvent(new Event('vn-capture'));
      previous = intent;
      // The direction that was just bound must not also move focus or
      // select Cancel in the swap dialog while it remains held.
      direction = `${intent.x},${intent.y}`;
      nextRepeat = Infinity;
      frame = requestAnimationFrame(poll);
      return;
    }
    const editorFly = document.querySelector(
      '#track-editor-host[data-editor-fly-active="true"]',
    );
    const flying = visible(editorFly);
    if (flying) editorFlyBlocked = true;
    if (editorFlyBlocked) {
      // The preview owns movement and Back until its controls are released.
      // Consume the exit edge so B cannot also close the whole workshop.
      previous = intent;
      direction = '';
      nextRepeat = 0;
      if (
        !flying &&
        !intent.x &&
        !intent.y &&
        !intent.accept &&
        !intent.back &&
        !intent.pause &&
        !intent.secondary
      )
        editorFlyBlocked = false;
      frame = requestAnimationFrame(poll);
      return;
    }
    if (!document.hidden) {
      if (
        intent.music &&
        !previous.music &&
        !root?.matches?.(
          '.completion-cinematic, dialog:modal, [data-menu-modal]',
        )
      )
        toggleMusic();
      if (intent.pause && !previous.pause) back(root);
      else if (root) {
        const left = intent.leftShoulder && !previous.leftShoulder;
        const right = intent.rightShoulder && !previous.rightShoulder;
        if (intent.back && !previous.back) back(root);
        else if (left !== right && onShoulder?.(root, left ? -1 : 1))
          showControllerFocus();
        else {
          if (intent.secondary && !previous.secondary) onSecondaryAction(root);
          if (intent.accept && !previous.accept) activate(root);
          const current = `${intent.x},${intent.y}`;
          if (
            (intent.x || intent.y) &&
            (current !== direction || now >= nextRepeat)
          ) {
            // Activation may have opened a modal. Subsequent input belongs there.
            const active = menuRoot();
            if (active) navigate(active, intent.x, intent.y);
            nextRepeat = now + (current !== direction ? 350 : 140);
          }
          direction = current;
        }
      }
      if (
        intent.pause ||
        (root &&
          (intent.x ||
            intent.y ||
            intent.accept ||
            intent.back ||
            intent.secondary))
      )
        showControllerFocus();
    }
    if (
      visible(
        document.querySelector(
          '#track-editor-host[data-editor-fly-active="true"]',
        ),
      )
    )
      editorFlyBlocked = true;
    previous = intent;
    frame = requestAnimationFrame(poll);
  }
  frame = requestAnimationFrame(poll);
  window.addEventListener('pointerdown', clearControllerFocus, {
    capture: true,
    signal,
  });
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame);
      clearControllerFocus();
    },
    { once: true },
  );
}
