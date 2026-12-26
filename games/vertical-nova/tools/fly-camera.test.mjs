import test from 'node:test';
import assert from 'node:assert/strict';
import { setMaxListeners } from 'node:events';
import { PerspectiveCamera, Vector3 } from 'three';
import { createFlyCamera } from '../src/core/fly-camera.js';
setMaxListeners(0);
function fixture({ readPad } = {}) {
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  const canvas = new EventTarget(),
    capture = new Set();
  canvas.classList = { add() {}, remove() {} };
  canvas.focus = () => {};
  canvas.hasPointerCapture = (id) => capture.has(id);
  canvas.setPointerCapture = (id) => capture.add(id);
  canvas.releasePointerCapture = (id) => capture.delete(id);
  const camera = new PerspectiveCamera();
  camera.position.set(3, 6, 9);
  let toggles = 0,
    exits = 0,
    settings = 0;
  const fly = createFlyCamera(camera, canvas, {
    toggle: () => toggles++,
    exit: () => exits++,
    settings: () => settings++,
    readPad,
  });
  const fire = (target, type, fields = {}) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, fields);
    target.dispatchEvent(event);
  };
  return {
    camera,
    canvas,
    fly,
    fire,
    commands: () => [toggles, exits],
    settingsOpened: () => settings,
    press: (code) => fire(window, 'keydown', { code }),
    release: (code) => fire(window, 'keyup', { code }),
    dispose() {
      fly.dispose();
      fly.dispose();
      delete globalThis.window;
      delete globalThis.document;
    },
  };
}
test('fly translation stays at 200 m/s across directions, Shift and wheel input', () => {
  const f = fixture();
  try {
    f.fly.enter();
    const start = f.camera.position.clone();
    f.press('KeyW');
    f.press('KeyD');
    for (let i = 0; i < 60; i++) f.fly.update(1 / 60);
    assert.ok(Math.abs(f.camera.position.distanceTo(start) - 200) < 1e-8);
    assert.ok(f.camera.position.x > start.x && f.camera.position.z < start.z);
    f.release('KeyD');
    f.press('ShiftLeft');
    const steady = f.camera.position.clone();
    f.fly.update(0.1);
    assert.ok(Math.abs(f.camera.position.distanceTo(steady) - 20) < 1e-8);
    f.fire(f.canvas, 'wheel', { deltaY: -100 });
    const afterWheel = f.camera.position.clone();
    for (let i = 0; i < 120; i++) f.fly.update(1 / 120);
    assert.ok(Math.abs(f.camera.position.distanceTo(afterWheel) - 200) < 1e-8);
  } finally {
    f.dispose();
  }
});
test('applying a view preserves the look direction on first drag and restores the session camera', () => {
  const f = fixture();
  try {
    const original = f.camera.clone();
    f.fly.enter();
    f.fly.setView({
      position: [100, 200, -300],
      target: [0, 40, 100],
      fov: 55,
    });
    assert.deepEqual(f.camera.position.toArray(), [100, 200, -300]);
    assert.equal(f.camera.fov, 55);
    const facing = f.camera.quaternion.clone();
    f.fire(f.canvas, 'pointerdown', {
      button: 0,
      pointerId: 2,
      clientX: 10,
      clientY: 10,
    });
    f.fire(f.canvas, 'pointermove', { pointerId: 2, clientX: 10, clientY: 10 });
    assert.ok(f.camera.quaternion.angleTo(facing) < 1e-7);
    const view = f.fly.getView();
    f.fly.setView(view);
    assert.ok(f.camera.quaternion.angleTo(facing) < 1e-7);
    f.fly.leave();
    assert.deepEqual(f.camera.position, original.position);
    assert.deepEqual(
      f.camera.quaternion.toArray(),
      original.quaternion.toArray(),
    );
    assert.equal(f.camera.fov, original.fov);
  } finally {
    f.dispose();
  }
});
test('dev-panel focus does not capture movement keys', () => {
  const f = fixture();
  try {
    // EventTarget supplies the key event target in this DOM-free fixture.
    window.closest = () => null;
    f.fly.enter();
    window.closest = (selector) =>
      selector === '[data-music-player]' ? null : {};
    const before = f.camera.position.clone();
    f.press('KeyW');
    f.fly.update(0.1);
    assert.ok(f.camera.position.distanceTo(before) > 19);
    f.release('KeyW');
    f.press('ArrowRight');
    f.fly.update(0.1);
    assert.ok(f.camera.position.x > before.x);
  } finally {
    f.dispose();
  }
});
test('focused native controls keep arrows and keyboard look works without a pointer', () => {
  const f = fixture();
  try {
    f.fly.enter();
    window.matches = (selector) => selector.includes('select');
    const before = f.camera.clone();
    f.press('ArrowDown');
    f.fly.update(0.1);
    assert.deepEqual(f.camera.position, before.position);
    f.press('KeyL');
    f.fly.update(0.1);
    assert.ok(f.camera.quaternion.angleTo(before.quaternion) > 0.1);
    assert.deepEqual(f.camera.position, before.position);
  } finally {
    f.dispose();
  }
});
test('fly camera accepts controller sticks only after neutral in the active view', () => {
  const pad = {
    id: 'test-pad',
    index: 0,
    axes: [0, -1, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
  };
  let menu = false;
  const f = fixture({ readPad: () => pad });
  try {
    f.fly.bindControls({
      querySelector: () => ({ matches: () => menu }),
      querySelectorAll: () => [],
    });
    f.fly.enter();
    const before = f.camera.clone();
    f.fly.update(0.1);
    assert.deepEqual(f.camera.position, before.position);
    pad.axes[1] = 0;
    f.fly.update(0.1);
    pad.axes[1] = -1;
    pad.axes[2] = 1;
    f.fly.update(0.1);
    assert.ok(f.camera.position.distanceTo(before.position) > 19);
    assert.ok(f.camera.quaternion.angleTo(before.quaternion) > 0.1);

    menu = true;
    const still = f.camera.clone();
    f.fly.update(0.1);
    menu = false;
    f.fly.update(0.1);
    assert.deepEqual(f.camera.position, still.position);
    assert.deepEqual(f.camera.quaternion.toArray(), still.quaternion.toArray());
    pad.axes[1] = pad.axes[2] = 0;
    f.fly.update(0.1);
    pad.buttons[5].pressed = true;
    f.fly.update(0.1);
    assert.equal(f.camera.position.y, still.position.y + 20);
  } finally {
    f.dispose();
  }
});
test('dev-tools shortcut preserves the camera and clears held movement', () => {
  const f = fixture();
  try {
    f.press('KeyP');
    assert.equal(f.settingsOpened(), 0);
    f.fly.enter();
    f.press('KeyW');
    f.fly.update(0.1);
    const position = f.camera.position.clone();
    f.press('KeyP');
    f.fly.update(0.1);
    assert.equal(f.settingsOpened(), 1);
    assert.deepEqual(f.camera.position, position);
    assert.equal(f.fly.active, true);
    f.fire(window, 'keydown', { code: 'KeyP', repeat: true });
    assert.equal(f.settingsOpened(), 1);
    f.fly.dispose();
    f.press('KeyP');
    assert.equal(f.settingsOpened(), 1);
  } finally {
    f.dispose();
  }
});
test('arrow keys match WASD translation and opposite directions cancel', () => {
  const f = fixture();
  try {
    for (const [letter, arrow, opposite] of [
      ['KeyW', 'ArrowUp', 'ArrowDown'],
      ['KeyS', 'ArrowDown', 'ArrowUp'],
      ['KeyA', 'ArrowLeft', 'ArrowRight'],
      ['KeyD', 'ArrowRight', 'ArrowLeft'],
    ]) {
      f.fly.enter();
      f.press(letter);
      f.fly.update(0.1);
      const expected = f.camera.position.clone();
      f.fly.leave();
      f.fly.enter();
      f.press(arrow);
      f.fly.update(0.1);
      assert.deepEqual(f.camera.position, expected);
      f.press(opposite);
      f.fly.update(0.1);
      assert.deepEqual(f.camera.position, expected);
      f.fly.leave();
    }
  } finally {
    f.dispose();
  }
});
test('drag-look supports pointer coordinates, releasing look retains movement, blur clears movement', () => {
  const f = fixture();
  try {
    f.fly.enter();
    f.press('KeyW');
    f.fire(f.canvas, 'pointerdown', {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 100,
    });
    f.fire(f.canvas, 'pointermove', {
      pointerId: 1,
      clientX: 300,
      clientY: 160,
    });
    const direction = new Vector3();
    f.camera.getWorldDirection(direction);
    assert.ok(Math.abs(direction.x) > 0.1);
    f.fire(f.canvas, 'pointerup', { pointerId: 1 });
    const before = f.camera.position.clone();
    f.fly.update(0.1);
    assert.ok(f.camera.position.distanceTo(before) > 5);
    f.fire(window, 'blur');
    const stopped = f.camera.position.clone();
    f.fly.update(0.1);
    assert.deepEqual(f.camera.position, stopped);
  } finally {
    f.dispose();
  }
});
test('exit restores camera and removes stale keys; disposal removes shortcuts', () => {
  const f = fixture();
  try {
    const before = f.camera.clone();
    f.fly.enter();
    f.press('KeyE');
    f.fly.update(0.1);
    assert.ok(f.camera.position.y > before.position.y);
    f.press('Escape');
    f.press('KeyF');
    assert.deepEqual(f.commands(), [1, 1]);
    f.fly.leave();
    assert.deepEqual(f.camera.position, before.position);
    assert.equal(f.camera.fov, before.fov);
    f.fly.enter();
    f.fly.update(0.1);
    assert.deepEqual(f.camera.position, before.position);
    f.fly.dispose();
    f.press('KeyF');
    assert.deepEqual(f.commands(), [1, 1]);
  } finally {
    f.dispose();
  }
});
