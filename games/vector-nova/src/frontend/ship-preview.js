import { buttonName, usingPad } from '../input/bindings.js';
import { loadSettings } from '../progression/index.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudioEnvironment } from '../ships/studio-environment.js';
import { createShip } from '../ships/index.js';
import { configureShipTextures } from '../ships/texture-loader.js';
import { getShip } from '../ships/catalog.js';

// The on-demand studio switches between the ship and its seated pilot. It never loads a
// circuit or runs a second game loop, and releases its context on leaving setup.
export function createShipPreview({
  autoRotate = false,
  presentation = false,
  onLoadingChange,
} = {}) {
  const element = document.createElement('div');
  element.className = `ship-preview${presentation ? ' ship-preview-presentation' : ''}`;
  if (presentation) element.setAttribute('aria-hidden', 'true');
  element.innerHTML =
    '<div class="ship-preview-status" role="status"></div>' +
    (presentation ? '' : '<span class="ship-preview-hint"></span>');
  const status = element.querySelector('.ship-preview-status');
  const life = new AbortController();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  configureShipTextures(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.tabIndex = presentation ? -1 : 0;
  let updateHint;
  if (presentation) canvas.style.pointerEvents = 'none';
  else {
    canvas.setAttribute('role', 'img');
    updateHint = () => {
      const pad = usingPad();
      const hint = element.querySelector('.ship-preview-hint');
      const rotate = pad ? 'D-PAD ← / →' : 'DRAG OR ARROWS';
      const reset = pad ? buttonName(0, loadSettings()) : 'HOME';
      const pilot = !!element.dataset.pilot;
      canvas.dataset.controllerKeyboard = pilot
        ? 'ArrowLeft ArrowRight ArrowUp Enter'
        : 'ArrowLeft ArrowRight Enter';
      const seat = pilot ? '<i>/</i> ↑ WIDE VIEW ' : '';
      hint.innerHTML =
        pilot && !pad && matchMedia('(pointer: coarse)').matches
          ? 'DRAG TO ROTATE <i>/</i> DRAG DOWN FOR WIDE VIEW'
          : `${rotate} TO ROTATE ${seat}<i>/</i> ${reset} TO RESET`;
      canvas.setAttribute(
        'aria-label',
        (element.dataset.pilot ? 'Pilot preview. ' : 'Ship preview. ') +
          hint.textContent,
      );
    };
    updateHint();
    window.addEventListener('vn-input-device', updateHint, {
      signal: life.signal,
    });
  }
  element.prepend(canvas);
  const scene = new THREE.Scene();
  let environment;
  scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight('#e4eaf0', '#222830', 0.16));
  const key = new THREE.DirectionalLight('#fff5e6', 1.5);
  key.position.set(-3.8, 7, 5);
  const rim = new THREE.DirectionalLight('#e0edff', 0.8);
  rim.position.set(6, 4, -5);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = !presentation;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI - 0.15;
  controls.rotateSpeed = 0.65;
  controls.autoRotate = autoRotate;
  // Match the inspector's gentle 0.12 rad/s turntable.
  controls.autoRotateSpeed = (0.12 * 60) / (2 * Math.PI);
  let current = null,
    requested = null,
    selected = null;
  let generation = 0,
    disposed = false,
    frame = 0,
    lastTime = 0,
    width = 0,
    height = 0;
  let loading = false,
    error = '';
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  const view = new THREE.Vector3(1.1, 0.75, 1.45).normalize();

  const portraitView = new THREE.Vector3(-0.935, 0.07, 1).normalize();

  function fit(reset = false) {
    if (!current) return;
    if (current.setFinish) {
      const direction = reset
        ? portraitView
        : camera.position.clone().sub(controls.target).normalize();
      // Lifting the camera widens the framing to include both grips.
      const wide = THREE.MathUtils.smoothstep(direction.y, 0.09, 0.46);
      center.set(0, -0.074 - 0.097 * wide, 0.023 + 0.114 * wide);
      controls.target.copy(center);
      const radius = Math.max(
        0.245 + 0.164 * wide,
        (0.232 + 0.15 * wide) / camera.aspect,
      );
      const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.position.copy(center).addScaledVector(direction, radius / tangent);
      controls.update();
      return;
    }
    if (reset) camera.position.copy(center).add(view);
    const direction = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(center);
    // Project hull corners into this view, fitting both wide and narrow canvases.
    camera.position.copy(center).add(direction);
    camera.lookAt(center);
    const rotation = camera.quaternion.clone().invert();
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let distance = 0;
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [-1, 1]) {
          const corner = new THREE.Vector3(
            (x * size.x) / 2,
            (y * size.y) / 2,
            (z * size.z) / 2,
          ).applyQuaternion(rotation);
          distance = Math.max(
            distance,
            corner.z +
              Math.max(
                Math.abs(corner.x) / (tangent * camera.aspect),
                Math.abs(corner.y) / tangent,
              ),
          );
        }
    camera.position.copy(center).addScaledVector(direction, distance * 1.08);
    controls.update();
  }
  function draw(time) {
    frame = 0;
    if (disposed || !element.isConnected || !current?.group.visible) return;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextWidth = Math.round(rect.width),
      nextHeight = Math.round(rect.height);
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth;
      height = nextHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!current.setFinish) fit();
    }
    if (current.setFinish) fit();
    controls.update(Math.min((time - lastTime) / 1000, 0.05));
    lastTime = time;
    renderer.render(scene, camera);
    if (controls.autoRotate) invalidate();
  }
  function invalidate() {
    if (!disposed && !frame) frame = requestAnimationFrame(draw);
  }
  controls.addEventListener('change', invalidate);
  const observer = new ResizeObserver(invalidate);
  observer.observe(element);
  canvas.addEventListener(
    'keydown',
    (event) => {
      if (presentation || !current || loading) return;
      if (
        [
          'Home',
          'Enter',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
        ].includes(event.code)
      )
        controls.autoRotate = false;
      if (event.code === 'Home' || event.code === 'Enter') fit(true);
      else if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)
      ) {
        const offset = camera.position.clone().sub(controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta +=
          event.code === 'ArrowLeft'
            ? -0.15
            : event.code === 'ArrowRight'
              ? 0.15
              : 0;
        const tilt = current.setFinish ? 0.5 : 0.15;
        spherical.phi = THREE.MathUtils.clamp(
          spherical.phi +
            (event.code === 'ArrowUp'
              ? -tilt
              : event.code === 'ArrowDown'
                ? tilt
                : 0),
          controls.minPolarAngle,
          controls.maxPolarAngle,
        );
        camera.position
          .copy(controls.target)
          .add(offset.setFromSpherical(spherical));
        controls.update();
      } else return;
      event.preventDefault();
      event.stopPropagation();
      invalidate();
    },
    { signal: life.signal },
  );

  function compileShip(group) {
    const previous = current?.group;
    // Three collects the lights synchronously. Exclude the old hull's exhaust
    // lights from the new program, then restore the hull while shaders compile.
    if (previous) previous.visible = false;
    try {
      return renderer.compileAsync(group, camera, scene);
    } finally {
      if (previous) previous.visible = true;
    }
  }

  let finish, requestedTier;

  async function select(id, pilot, licenseTier) {
    if (disposed) return;
    const sameView = !!element.dataset.pilot === pilot;
    if (
      sameView &&
      requested === id &&
      requestedTier === licenseTier &&
      !error
    ) {
      if (loading) return;
      if (selected === id) {
        if (pilot) {
          current.setFinish(finish);
          invalidate();
        }
        return;
      }
    }
    if (pilot) element.dataset.pilot = 'true';
    else delete element.dataset.pilot;
    updateHint?.();
    const name = pilot ? 'Pilot' : getShip(id).name;
    requested = id;
    requestedTier = licenseTier;
    const token = ++generation;
    loading = true;
    onLoadingChange?.();
    error = '';
    controls.enabled = false;
    element.dataset.state = 'loading';
    if (!current || !sameView) canvas.style.visibility = 'hidden';
    status.textContent = `Loading ${name}…`;
    let loaded;
    try {
      loaded = pilot
        ? await (await import('./pilot-preview.js')).loadPilotPreview(id)
        : await createShip({ id, licenseTier });
      if (disposed || token !== generation) return;
      // Compile the selected helmet with the real light and shadow setup.
      // Only ship hulls need the separate softbox environment.
      if (pilot) loaded.setFinish(finish);
      else {
        environment ??= createStudioEnvironment(renderer);
        loaded.update({ reducedMotion: true });
      }
      scene.environment = pilot ? loaded.panorama : environment.texture;
      scene.environmentIntensity = pilot ? 1.85 : 0.9;
      key.intensity = pilot ? 0.73 : 1.5;
      rim.intensity = pilot ? 1.4 : 0.8;
      renderer.shadowMap.enabled = pilot;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      // The displayed hull keeps its shader programs alive until the new hull
      // has claimed the shared variants and compiled any that it needs alone.
      await compileShip(loaded.group);
      if (disposed || token !== generation) return;
      current?.dispose();
      current = loaded;
      loaded = null;
      selected = id;
      scene.add(current.group);
      controls.autoRotate = false;
      controls.minAzimuthAngle = pilot ? -1.21 : -Infinity;
      controls.maxAzimuthAngle = pilot ? 1.21 : Infinity;
      controls.minPolarAngle = pilot ? 1.08 : 0.15;
      controls.maxPolarAngle = pilot ? 1.58 : Math.PI - 0.15;
      camera.fov = pilot ? 22 : 32;
      camera.updateProjectionMatrix();
      if (pilot) {
        // Selection can change while shaders are compiling.
        current.setFinish(finish);
      } else {
        const bounds = current.group.userData.bounds;
        new THREE.Box3(
          new THREE.Vector3().fromArray(bounds.min),
          new THREE.Vector3().fromArray(bounds.max),
        ).getCenter(center);
        const dimensions = current.group.userData.dimensionsMetres;
        size.set(dimensions.width, dimensions.height, dimensions.length);
      }
      controls.target.copy(center);
      fit(true);
      controls.autoRotate = !pilot && autoRotate;
      element.dataset.state = 'ready';
      element.dataset.ship = id;
      if (!presentation && !pilot)
        canvas.setAttribute(
          'aria-label',
          `${name} 3D preview. Drag or use arrow keys to rotate; Home resets the view.`,
        );
      canvas.style.visibility = '';
      controls.enabled = !presentation;
      status.textContent = '';
      invalidate();
    } catch {
      if (disposed || token !== generation) return;
      error = `${name} preview could not load.`;
      element.dataset.state = 'error';
      status.textContent = error;
      if (presentation) return;
      const retry = document.createElement('button');
      retry.textContent = 'Retry preview';
      retry.addEventListener(
        'click',
        () => void select(id, pilot, licenseTier),
        {
          once: true,
        },
      );
      status.append(retry);
    } finally {
      loaded?.dispose();
      if (token === generation) {
        loading = false;
        onLoadingChange?.();
      }
    }
  }
  return {
    element,
    setShip: (id, { licenseTier } = {}) => select(id, false, licenseTier),
    setPilot(id, style) {
      finish = style;
      return select(id, true);
    },
    getState: () => ({ requested, selected, loading, error }),
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      life.abort();
      current?.dispose();
      environment?.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      element.remove();
    },
  };
}
