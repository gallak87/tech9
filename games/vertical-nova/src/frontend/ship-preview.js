import { assetURL } from '../assets/url.js';
import { buttonName, usingPad } from '../input/bindings.js';
import { loadSettings } from '../progression/index.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudioEnvironment } from '../ships/studio-environment.js';
import { createShip } from '../ships/index.js';
import { configureShipTextures } from '../ships/texture-loader.js';
import { getShip } from '../ships/catalog.js';
import { createGarageFloor } from './garage-floor.js';
import { createGarageCamera } from './garage-camera.js';
import { createGarageCanopy, removeProxyInterior } from './garage-canopy.js';
import { createClosedPilot } from './closed-pilot.js';

async function loadGarageShip(options) {
  const ship = await createShip(options);
  // Point light count specializes every lit program. Needle has just one
  // nozzle. Keep the same lighting layout as the rest of the fleet.
  if (getShip(options.id).exhausts.length === 1)
    ship.group.add(new THREE.PointLight(0, 0));
  const driver = createClosedPilot(options.id);
  removeProxyInterior(ship.hull);
  ship.hull.traverse(({ material }) => {
    if (material?.name.endsWith('_Glass')) material.opacity *= 0.7;
  });
  const canopy = createGarageCanopy(ship);
  ship.group.add(driver.group);
  return {
    group: ship.group,
    driver,
    detail: null,
    showDetail(open) {
      if (!this.detail) return;
      driver.group.visible = !open;
      this.detail.group.visible = open;
    },
    canopy,
    update: ship.update,
    setAppearance: ship.setAppearance,
    get liveryAccent() {
      return ship.liveryAccent;
    },
    dispose() {
      canopy.dispose();
      this.detail?.dispose();
      driver.dispose();
      ship.dispose();
    },
  };
}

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
  renderer.localClippingEnabled = !presentation;
  configureShipTextures(renderer);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  let inspectingSuit = false,
    cabinView = null,
    reducedMotion = false;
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
      const seat = pilot && !inspectingSuit ? '<i>/</i> ↑ WIDE VIEW ' : '';
      hint.innerHTML =
        pilot &&
        !inspectingSuit &&
        !pad &&
        matchMedia('(pointer: coarse)').matches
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
  let environment, floor, appearance, appliedPaint;
  scene.environmentIntensity = 0.9;
  scene.add(new THREE.HemisphereLight('#e4eaf0', '#222830', 0.16));
  const key = new THREE.DirectionalLight('#fff5e6', 1.5);
  key.position.set(-3.8, 7, 5);
  const rim = new THREE.DirectionalLight('#e0edff', 0.8);
  rim.position.set(6, 4, -5);
  const lights = new THREE.Group();
  lights.add(key, rim);
  scene.add(lights);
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
    extraLeft = 0,
    height = 0;
  let loading = false,
    preparing = false,
    error = '';
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  const view = presentation
    ? new THREE.Vector3(1.1, 0.75, 1.45).normalize()
    : new THREE.Vector3(1.34, 0.84, 1).normalize();
  const rearView = new THREE.Vector3(0.59, 0.3, -1).normalize();
  const initialHeading = Math.atan2(view.x, view.z);
  // Frame slightly below the hull centre to leave space for its shadow.
  const deckOffset = 0.2;
  let inspection = null;
  const wakeView = new THREE.Vector3(1.1, 0.81, -1).normalize();
  const portraitView = new THREE.Vector3(-0.935, 0.07, 1).normalize();

  // Hold the normal viewing distance throughout a turn. Only the close-up
  // exhaust view needs to back out as the camera rises above the deck.
  const orbit = new THREE.Vector3();
  let bay;
  function syncTurntable() {
    bay?.style.setProperty('--rotor-angle', `${lights.rotation.y}rad`);
  }
  function turnBay() {
    orbit.copy(camera.position).sub(controls.target).normalize();
    // Keep the light sources fixed in the bay as the hull turns beneath them.
    lights.rotation.y = Math.atan2(orbit.x, orbit.z) - initialHeading;
    scene.environmentRotation.y = lights.rotation.y;
    syncTurntable();
  }
  function fitGarage() {
    turnBay();
    const up = inspection === 'exhaust' ? Math.min(orbit.y, view.y) : view.y;
    const forward = Math.sqrt(1 - up * up);
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const radius = Math.hypot(size.x, size.z) / 2;
    const rise = size.y * (0.5 + deckOffset);
    const drop = size.y - rise;
    const horizontal = 1 / (tangent * camera.aspect * 0.96);
    let distance =
      radius * Math.hypot(horizontal, forward) +
      Math.max(rise * up, -drop * up);
    for (const reach of [-radius, radius]) {
      const depth = reach * forward;
      distance = Math.max(
        distance,
        depth + rise * up + (rise * forward - reach * up) / (tangent * 0.94),
        depth - drop * up + (drop * forward + reach * up) / (tangent * 0.92),
      );
    }
    camera.position.copy(controls.target).addScaledVector(orbit, distance);
  }

  const garage = createGarageCamera(camera, controls, fitGarage, rearView);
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
    if (!presentation && garage.inspecting) {
      garage.fitSeat(reset);
      controls.update();
      return;
    }
    if (reset)
      camera.position
        .copy(center)
        .add(
          inspection === 'exhaust'
            ? rearView
            : inspection === 'wake'
              ? wakeView
              : view,
        );
    if (!presentation) {
      fitGarage();
      controls.update();
      return;
    }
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
    const resized = width !== nextWidth || height !== nextHeight;
    if (resized) {
      width = nextWidth;
      height = nextHeight;
      camera.aspect = width / height;
      if (!current.setFinish && (presentation || controls.enabled)) fit();
    }
    if (current.setFinish) fit();
    const moving = current.driver && garage.step(time);
    if (!moving) controls.update(Math.min((time - lastTime) / 1000, 0.05));
    lastTime = time;
    if (current.driver) {
      if (moving || garage.inspecting) {
        if (!moving) garage.fitSeat();
        turnBay();
      } else {
        fitGarage();
        current.showDetail(false);
        if (footprintDirty) captureFootprint();
      }
    }
    // Extend the close-up into the space vacated by the meters. Keep the
    // lens and orbit centred on the same point throughout the camera move.
    const left = current.detail?.group.visible
      ? Math.max(0, Math.round(rect.left))
      : 0;
    if (resized || extraLeft !== left) {
      extraLeft = left;
      renderer.setSize(width + left, height, false);
      canvas.style.width = left ? `calc(100% + ${left}px)` : '';
      if (left)
        camera.setViewOffset(width, height, -left, 0, width + left, height);
      else camera.clearViewOffset();
    }
    renderer.render(scene, camera);
    if (moving || controls.autoRotate) invalidate();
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
      if (presentation || !current || loading || (preparing && cabinView))
        return;
      if (current.driver) garage.finish();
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
      if (event.code === 'Home' || event.code === 'Enter') {
        fit(true);
      } else if (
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
        const tilt = current.setFinish || garage.inspecting ? 0.5 : 0.05;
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

  let finish,
    requestedTier,
    portrait = false;
  let footprintDirty = false;
  function captureFootprint() {
    floor.capture(center, size, current.group.userData.bounds.min[1]);
    footprintDirty = false;
  }

  function updatePaint() {
    if (presentation) return;
    const pilot = cabinView && current.detail ? current.detail : current.driver;
    pilot.setFinish(finish);
    pilot.setAppearance(appearance);
    invalidate();
    floor ??= createGarageFloor(renderer, scene);
    const paint = JSON.stringify(appearance);
    if (paint === appliedPaint) return;
    current.setAppearance(appearance);
    current.update({ reducedMotion: true });
    floor.previewWake(inspection === 'wake', current.liveryAccent);
    // Keep the raised canopy out of the permanent floor reflection.
    if (appliedPaint === null) captureFootprint();
    else footprintDirty = true;
    appliedPaint = paint;
  }

  // A closed canopy needs neither the first-person cockpit GLB nor the
  // high-resolution suit. Build that rig once for the inspected ship and
  // keep it warm until the player changes chassis or leaves the Garage.
  async function prepareSeat() {
    if (
      disposed ||
      selected !== requested ||
      !current?.driver ||
      current.detail ||
      preparing
    )
      return;
    preparing = true;
    const token = generation;
    const id = selected;
    let seat;
    try {
      const { loadPilotPreview } = await import('./pilot-preview.js');
      if (disposed || token !== generation) return;
      seat = await loadPilotPreview(id, true);
      if (disposed || token !== generation) return;
      seat.setFinish(finish);
      seat.setAppearance(appearance);
      // Compile with the mounted ship's nozzle lights still in the scene.
      await renderer.compileAsync(seat.group, camera, scene);
      if (disposed || token !== generation) return;
      current.detail = seat;
      current.group.add(seat.group);
      seat = null;
      current.showDetail(!!cabinView);
      if (cabinView) {
        updatePaint();
        garage.show(cabinView, reducedMotion);
      }
    } catch {
      if (disposed || token !== generation || !cabinView) return;
      status.textContent = 'Pilot could not load. ';
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => {
        status.textContent = '';
        setCabinView();
        onLoadingChange?.();
      });
      status.append(retry);
    } finally {
      seat?.dispose();
      if (token === generation) {
        preparing = false;
        element.dataset.state = 'ready';
        onLoadingChange?.();
      }
    }
  }

  function setCabinView(returnDirection) {
    status.textContent = '';
    if (cabinView && !current.detail) {
      element.dataset.state = 'loading';
      void prepareSeat();
      return;
    }
    element.dataset.state = 'ready';
    if (cabinView) current.showDetail(true);
    garage.show(cabinView, reducedMotion, returnDirection);
  }

  async function select(id, pilot, licenseTier) {
    if (disposed) return;
    const sameView = portrait === pilot;
    portrait = pilot;
    if (pilot || cabinView) element.dataset.pilot = 'true';
    else delete element.dataset.pilot;
    updateHint?.();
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
          current.setAppearance(appearance);
          invalidate();
        } else updatePaint();
        return;
      }
    }
    if (pilot) inspection = null;
    const name = pilot ? 'Pilot' : getShip(id).name;
    requested = id;
    requestedTier = licenseTier;
    const token = ++generation;
    preparing = false;
    loading = true;
    onLoadingChange?.();
    error = '';
    controls.enabled = false;
    element.dataset.state = 'loading';
    if (!current || !sameView) canvas.style.visibility = 'hidden';
    status.textContent = `Loading ${name}…`;
    let loaded, retired;
    const bayPhoto =
      !pilot && !environment && !presentation
        ? new THREE.TextureLoader()
            .loadAsync(assetURL('assets/ships/factory-07-light.webp'))
            .catch(() => null)
        : null;
    try {
      const options = { id, licenseTier, appearance };
      loaded = pilot
        ? await (await import('./pilot-preview.js')).loadPilotPreview(id)
        : presentation
          ? await createShip(options)
          : await loadGarageShip(options);
      if (disposed || token !== generation) return;
      // Compile the selected helmet with the real light and shadow setup.
      // Only ship hulls need the separate softbox environment.
      if (pilot) {
        loaded.setFinish(finish);
        loaded.setAppearance(appearance);
      } else {
        if (!environment) {
          const panorama = await bayPhoto;
          if (disposed || token !== generation) return;
          environment = createStudioEnvironment(
            renderer,
            panorama,
            initialHeading,
          );
        }
        loaded.driver?.setFinish(finish);
        loaded.driver?.setAppearance(appearance);
        loaded.update({ reducedMotion: true });
      }
      scene.environment = pilot ? loaded.panorama : environment.texture;
      scene.environmentIntensity = pilot ? 1.85 : presentation ? 0.9 : 1.06;
      key.intensity = pilot ? 0.73 : presentation ? 1.5 : 1.75;
      rim.intensity = pilot ? 1.4 : presentation ? 0.8 : 1.72;
      rim.color.set(pilot || presentation ? '#e0edff' : '#ffcfaa');
      if (!presentation && !pilot) rim.position.set(-6, 2.3, -3.2);
      else rim.position.set(6, 4, -5);
      renderer.shadowMap.enabled = pilot;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      // The displayed hull keeps its shader programs alive until the new hull
      // has claimed the shared variants and compiled any that it needs alone.
      await compileShip(loaded.group);
      if (disposed || token !== generation) return;
      // Let the new floor capture claim the previous hull's linear-output
      // programs before releasing the last reference to those variants.
      retired = current;
      retired?.group.removeFromParent();
      current = loaded;
      loaded = null;
      selected = id;
      scene.add(current.group);
      controls.autoRotate = false;
      garage.attach(current);
      controls.minAzimuthAngle = pilot ? -1.21 : -Infinity;
      controls.maxAzimuthAngle = pilot ? 1.21 : Infinity;
      // The hangar has a fixed horizon. Keep the camera above the floor and
      // within a shallow 14–30 degree band while preserving the full yaw.
      controls.minPolarAngle = pilot ? 1.08 : presentation ? 0.15 : Math.PI / 3;
      controls.maxPolarAngle = pilot
        ? 1.58
        : presentation
          ? Math.PI - 0.15
          : Math.acos(rearView.y);
      lights.rotation.y = 0;
      scene.environmentRotation.y = 0;
      camera.fov = pilot ? 22 : presentation ? 32 : 17;
      camera.updateProjectionMatrix();
      if (pilot) {
        // Selection can change while shaders are compiling.
        floor?.hide();
        current.setFinish(finish);
        current.setAppearance(appearance);
      } else {
        const bounds = current.group.userData.bounds;
        new THREE.Box3(
          new THREE.Vector3().fromArray(bounds.min),
          new THREE.Vector3().fromArray(bounds.max),
        ).getCenter(center);
        const dimensions = current.group.userData.dimensionsMetres;
        size.set(dimensions.width, dimensions.height, dimensions.length);
        if (!presentation) {
          center.y -= size.y * deckOffset;
          appliedPaint = null;
        }
      }
      controls.target.copy(center);
      fit(true);
      controls.autoRotate = !pilot && !inspection && autoRotate;
      element.dataset.state = 'ready';
      element.dataset.ship = id;
      canvas.style.visibility = '';
      controls.enabled = !presentation;
      if (current.driver) {
        updatePaint();
        setCabinView();
      }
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
      bayPhoto?.then((texture) => texture?.dispose());
      retired?.dispose();
      loaded?.dispose();
      if (token === generation) {
        loading = false;
        onLoadingChange?.();
      }
    }
  }
  return {
    element,
    prepareSeat,
    setShip(
      id,
      {
        licenseTier,
        appearance: paint,
        channel,
        pilotStyle = 'carbon',
        inspectingPilot,
        reducedMotion: reduced,
      } = {},
    ) {
      // The preview persists across Garage tabs, but the bay is remounted.
      bay = element.closest('.garage-model')?.querySelector('.garage-bay');
      syncTurntable();
      appearance = paint;
      finish = pilotStyle;
      reducedMotion =
        reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
      inspectingSuit =
        !inspectingPilot && ['gloves', 'jacket'].includes(channel);
      cabinView = inspectingPilot ? 'helmet' : inspectingSuit ? 'suit' : null;
      const next = channel === 'wake' || channel === 'exhaust' ? channel : null;
      const changed = inspection !== next;
      inspection = next;
      if (current?.driver && !loading && selected === id) {
        if (changed) {
          floor?.previewWake(inspection === 'wake', current.liveryAccent);
          controls.autoRotate = false;
          if (!garage.inspecting) {
            // A newly requested engine view supersedes a pending zoom-out.
            garage.finish();
            fit(true);
          }
        }
        setCabinView(
          changed
            ? next === 'wake'
              ? wakeView
              : next === 'exhaust'
                ? rearView
                : view
            : null,
        );
      }
      return select(id, false, licenseTier);
    },
    setPilot(id, style, paint) {
      bay = null;
      cabinView = null;
      inspectingSuit = false;
      appearance = paint;
      finish = style;
      return select(id, true);
    },
    getState: () => ({
      requested,
      selected,
      loading: loading || (preparing && !!cabinView),
      error,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      life.abort();
      current?.dispose();
      floor?.dispose();
      environment?.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      element.remove();
    },
  };
}
