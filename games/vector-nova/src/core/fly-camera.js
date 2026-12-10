import * as T from 'three';
import { readGamepad, steeringAxis } from '../input/gamepad.js';
import { validateArtView } from './art-pass.js';

const FLY_SPEED = 200;
const LOOK_SPEED = 1.6;

/** Shared inspection controls. Simulation ownership stays in core/main. */
export function createFlyCamera(
  camera,
  canvas,
  { toggle, exit, settings, readPad = readGamepad } = {},
) {
  const abort = new AbortController();
  const keys = new Set();
  const touches = new Map();
  const orientation = new T.Euler(0, 0, 0, 'YXZ');
  const movement = new T.Vector3();
  const forward = new T.Vector3();
  const right = new T.Vector3();
  const worldUp = new T.Vector3(0, 1, 0);
  const previousTabIndex = canvas.tabIndex;
  canvas.tabIndex = -1;
  let active = false,
    saved,
    settingsPanel,
    releasedPad = null,
    pointer = null,
    pointerX = 0,
    pointerY = 0;
  const motionKeys = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'KeyQ',
    'KeyE',
    'KeyI',
    'KeyJ',
    'KeyK',
    'KeyL',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
  ]);
  const listen = (target, type, handler, options = {}) =>
    target.addEventListener(type, handler, {
      ...options,
      signal: abort.signal,
    });
  function releaseLook() {
    if (pointer !== null && canvas.hasPointerCapture(pointer))
      canvas.releasePointerCapture(pointer);
    pointer = null;
  }
  function clear() {
    keys.clear();
    touches.clear();
    releasedPad = null;
    releaseLook();
  }
  function look(yaw, pitch) {
    orientation.y -= yaw;
    orientation.x = T.MathUtils.clamp(
      orientation.x - pitch,
      -Math.PI / 2 + 0.01,
      Math.PI / 2 - 0.01,
    );
    camera.quaternion.setFromEuler(orientation);
  }
  listen(
    window,
    'keydown',
    (event) => {
      if (event.target.closest?.('[data-music-player]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (active && event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) exit?.();
        return;
      }
      if (active && event.code === 'KeyP') {
        event.preventDefault();
        event.stopPropagation();
        clear();
        if (!event.repeat) settings?.();
        return;
      }
      // Native fields keep their arrow keys while the letter shortcuts still fly.
      if (
        active &&
        event.target.matches?.(
          'select, input:not([type="checkbox"]), textarea',
        ) &&
        event.code.startsWith('Arrow')
      )
        return;
      // Other free-cam movement keys work even when a dev control has focus.
      if (
        !active &&
        event.target.closest?.(
          'input, select, textarea, [contenteditable="true"]',
        )
      )
        return;
      if (event.code === 'KeyF') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) toggle?.();
        return;
      }
      if (!active) return;
      if (motionKeys.has(event.code)) {
        event.preventDefault();
        event.stopPropagation();
        keys.add(event.code);
      } else if (
        ['KeyR', 'KeyC'].includes(event.code) ||
        (['Enter', 'Space'].includes(event.code) &&
          !event.target.closest?.('a, button, input, select, textarea'))
      ) {
        // Driving shortcuts cannot alter the frozen session during inspection.
        event.preventDefault();
        event.stopPropagation();
      }
    },
    { capture: true },
  );
  listen(window, 'keyup', (event) => keys.delete(event.code));
  listen(window, 'blur', clear);
  listen(document, 'focusin', (event) => {
    if (event.target.closest?.('[data-fly-settings]')) clear();
  });
  listen(document, 'visibilitychange', () => {
    if (document.hidden) clear();
  });
  listen(canvas, 'pointerdown', (event) => {
    if (!active || event.button !== 0 || pointer !== null) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    pointer = event.pointerId;
    pointerX = event.clientX;
    pointerY = event.clientY;
    canvas.setPointerCapture(pointer);
  });
  listen(canvas, 'pointermove', (event) => {
    if (!active || event.pointerId !== pointer) return;
    look(
      (event.clientX - pointerX) * 0.003,
      (event.clientY - pointerY) * 0.003,
    );
    pointerX = event.clientX;
    pointerY = event.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(canvas, type, (event) => {
      if (event.pointerId === pointer) releaseLook();
    });
  const down = (...codes) =>
    codes.some(
      (code) => keys.has(code) || [...touches.values()].includes(code),
    );
  function cameraPad() {
    const pad =
      document.hidden || settingsPanel?.matches(':not(.hidden)')
        ? null
        : readPad();
    if (!pad) {
      releasedPad = null;
      return null;
    }
    const axes = [0, 1, 2, 3].map((index) =>
      steeringAxis(pad.axes[index], 0.2),
    );
    const up = Number(!!pad.buttons[5]?.pressed);
    const down = Number(!!pad.buttons[4]?.pressed);
    const id = `${pad.index}:${pad.id}`;
    if (releasedPad !== id) {
      if (up || down || axes.some(Boolean)) return null;
      releasedPad = id;
    }
    return [...axes, up - down];
  }
  return {
    get active() {
      return active;
    },
    enter() {
      if (active) return;
      saved = {
        position: camera.position.clone(),
        quaternion: camera.quaternion.clone(),
        up: camera.up.clone(),
        fov: camera.fov,
      };
      clear();
      active = true;
      orientation.setFromQuaternion(camera.quaternion, 'YXZ');
      orientation.z = 0;
      camera.quaternion.setFromEuler(orientation);
      camera.up.copy(worldUp);
      camera.fov = 64;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      canvas.classList.add('fly-camera-active');
    },
    setView(view) {
      const { position, target, fov } = validateArtView(view);
      if (!active) return;
      clear();
      if (position) {
        camera.position.fromArray(position);
        camera.lookAt(...target);
        orientation.setFromQuaternion(camera.quaternion, 'YXZ');
        orientation.z = 0;
        camera.quaternion.setFromEuler(orientation);
      }
      if (fov !== undefined) camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    getView() {
      return {
        position: camera.position.toArray(),
        target: camera
          .getWorldDirection(new T.Vector3())
          .multiplyScalar(100)
          .add(camera.position)
          .toArray(),
        fov: camera.fov,
      };
    },
    leave() {
      if (!active) return;
      active = false;
      clear();
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      camera.up.copy(saved.up);
      camera.fov = saved.fov;
      camera.updateProjectionMatrix();
      canvas.classList.remove('fly-camera-active');
    },
    update(dt) {
      if (!active) return;
      const seconds = Math.min(Math.max(dt, 0), 0.1);
      const [strafe, advance, yaw, pitch, rise] = cameraPad() ?? [
        0, 0, 0, 0, 0,
      ];
      const turn = yaw + Number(down('KeyL')) - Number(down('KeyJ'));
      const tilt = pitch + Number(down('KeyK')) - Number(down('KeyI'));
      if (turn || tilt)
        look(turn * seconds * LOOK_SPEED, tilt * seconds * LOOK_SPEED);
      camera.getWorldDirection(forward);
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      movement
        .copy(forward)
        .multiplyScalar(
          Number(down('KeyW', 'ArrowUp')) -
            Number(down('KeyS', 'ArrowDown')) -
            advance,
        );
      movement.addScaledVector(
        right,
        Number(down('KeyD', 'ArrowRight')) -
          Number(down('KeyA', 'ArrowLeft')) +
          strafe,
      );
      movement.addScaledVector(
        worldUp,
        Number(down('KeyE')) - Number(down('KeyQ')) + rise,
      );
      if (movement.lengthSq() > 0)
        camera.position.addScaledVector(
          movement.normalize(),
          seconds * FLY_SPEED,
        );
    },
    bindControls(root) {
      settingsPanel = root.querySelector('[data-fly-settings]');
      root.querySelectorAll('[data-fly]').forEach((button) => {
        listen(button, 'pointerdown', (event) => {
          if (!active) return;
          event.preventDefault();
          button.setPointerCapture(event.pointerId);
          touches.set(event.pointerId, button.dataset.fly);
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
          listen(button, type, (event) => touches.delete(event.pointerId));
        listen(button, 'click', (event) => {
          if (!active || event.detail !== 0) return;
          const code = button.dataset.fly;
          const held = keys.has(code);
          keys.add(code);
          this.update(0.1);
          if (!held) keys.delete(code);
        });
      });
    },
    dispose() {
      this.leave();
      clear();
      abort.abort();
      canvas.tabIndex = previousTabIndex;
    },
  };
}
