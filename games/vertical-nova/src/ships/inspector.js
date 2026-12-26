import * as T from 'three';
import { createLifetime } from '../core/lifecycle.js';
import { createPilotView } from '../camera/cockpit.js';
import { readGamepad, steeringAxis } from '../input/gamepad.js';
import { createShipControls, inspectionPanel } from '../ui/ship-controls.js';
import { createFleetShip } from './fleet.js';
import { loadCockpit } from './cockpit/index.js';
import { getShip, saveShipSelection } from './catalog.js';
import { createRivalPreview, RIVAL_SHIPS } from './rivals.js';
import { configureShipTextures } from './texture-loader.js';
import { createInspectionStage } from './inspection-stage.js';
import { createInspectionPipeline } from './inspection-pipeline.js';
import {
  createInspectionSpeedPreview,
  INSPECTION_DRIVING_SPEED,
} from './inspection-speed.js';

const START_ROTATION = 0;
const START_ELEVATION = 0.38;
const PAIRED_ELEVATION = 0.3;

// A standalone studio: ships, lighting and preview controls only. Never import
// the game factory, a level implementation, physics, or race audio here.
// Dev auditions are lazy-loaded and own their presentation/audio.
export async function createInspector({
  host,
  shipId,
  licenseTier,
  settings,
  signal,
  onProgress,
  onBack,
  getProfile,
  ownsShip,
}) {
  const lifetime = createLifetime();
  const listeners = new AbortController();
  let disposed = false,
    frame = 0,
    fleet,
    cabin,
    rival,
    auditionDock,
    pickupTools,
    fleetUpgradeTools,
    ui,
    api;
  let tab = 'fleet',
    rivalId = RIVAL_SHIPS[0].id,
    request = 0;
  let loading = false,
    rivalLoading = false,
    rotation = START_ROTATION,
    time = 0,
    drag = null;
  const preview = {
    autoRotate: false,
    boost: false,
    driving: true,
    cockpit: false,
    elevation: START_ELEVATION,
  };
  const extent = { radial: 1, vertical: 1 };
  const framingCenter = new T.Vector3();
  const focusOffset = new T.Vector3();
  let layout = null;
  let pairedPreview = false;
  let pairedFraming;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (api) api.ready = false;
    request++;
    cancelAnimationFrame(frame);
    listeners.abort();
    pickupTools?.dispose();
    rival?.dispose();
    cabin?.dispose();
    fleet?.dispose();
    if (!import.meta.env?.VN_DESKTOP && window.__VN_INSPECTOR === api)
      delete window.__VN_INSPECTOR;
    lifetime.dispose();
  };
  const check = () => {
    signal.throwIfAborted();
    if (disposed) throw new DOMException('Cancelled', 'AbortError');
  };
  const progress = async (label) => {
    check();
    onProgress(label);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    check();
  };
  signal.addEventListener('abort', dispose, { once: true });
  lifetime.defer(() => signal.removeEventListener('abort', dispose));
  try {
    await progress('Preparing studio');
    const renderer = lifetime.own(new T.WebGLRenderer({ antialias: true }));
    lifetime.defer(() => renderer.forceContextLoss());
    lifetime.defer(() => renderer.domElement.remove());
    configureShipTextures(renderer);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = T.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.id = 'world';
    canvas.tabIndex = 0;
    canvas.dataset.controllerKeyboard = 'ArrowLeft ArrowRight Enter';
    canvas.setAttribute(
      'aria-label',
      'Ship view. Drag, use arrow keys, or use the right stick to rotate. Home or A resets the view.',
    );
    host.append(canvas);
    const stage = lifetime.own(createInspectionStage(renderer));
    const speedPreview = lifetime.own(createInspectionSpeedPreview(stage));
    const inspectionFrame = new T.Group();
    inspectionFrame.name = 'Inspector / studio orientation';
    stage.scene.add(inspectionFrame);
    const camera = new T.PerspectiveCamera(39, 1, 0.1, 200);
    const pilotView = createPilotView(camera);
    const pilotPose = {
      position: new T.Vector3(),
      quaternion: new T.Quaternion(),
    };
    const pipeline = lifetime.own(
      createInspectionPipeline(renderer, stage.scene, camera, {
        lens: speedPreview.lens,
      }),
    );
    const root = document.createElement('main');
    root.id = 'interface';
    root.className = 'inspecting';
    root.innerHTML = `<header class="masthead"><a class="wordmark" href="#" aria-label="Back to race setup">VERTICAL<span>//</span>NOVA</a></header>${inspectionPanel}`;
    root.querySelector('#inspection-panel').classList.remove('hidden');
    host.append(root);
    lifetime.defer(() => root.remove());
    root.querySelector('.wordmark').onclick = (event) => {
      event.preventDefault();
      onBack();
    };
    root.querySelector('#inspect-back').onclick = onBack;
    ui = createShipControls(
      root,
      {
        selectShip,
        inspectRival,
        selectInspectionTab,
        toggleInspectionPreview(key) {
          if (tab === 'rivals' && key !== 'autoRotate') return;
          if (key === 'cockpit') return toggleCockpit();
          preview[key] = !preview[key];
          ui.setInspectionPreview(preview);
          pickupTools?.previewChanged();
        },
      },
      getShip(shipId),
      { getProfile, ownsShip },
    );
    function refreshProgression() {
      if (!getProfile) return;
      const craft = fleet?.selected ?? getShip(shipId);
      ui.setShip(craft);
    }
    ui.setInspectionPreview(preview);

    function setCockpit(active) {
      drag = null;
      preview.cockpit = camera.userData.cockpit = active;
      root.classList.toggle('inspection-cockpit', active);
      canvas.inert = active;
      ui.setInspectionPreview(preview);
    }

    async function toggleCockpit() {
      if (loading || disposed) return;
      if (cabin) {
        setCockpit(!preview.cockpit);
        return;
      }
      // Fit once per hull. Rebinding would reorder the live index twice.
      loading = true;
      ui.setShipLoading(true);
      let next;
      try {
        next = await loadCockpit(fleet.selected, stage.scene.environment);
        check();
        next.setAppearance(getProfile?.().appearances?.[fleet.selected.id]);
        next.fitHull(fleet);
        cabin = next;
        next = null;
        setCockpit(true);
      } catch (error) {
        next?.dispose();
        if (!disposed) ui.shipError(`Could not load cockpit. ${error.message}`);
      } finally {
        loading = false;
        if (!disposed) ui.setShipLoading(false);
      }
    }

    function fit(group, resetRotation = true) {
      const devBounds = pickupTools?.framing(group.userData.bounds);
      if (devBounds && !pairedPreview) preview.elevation = PAIRED_ELEVATION;
      pairedPreview = !!devBounds;
      const bounds = devBounds ?? group.userData.bounds;
      pairedFraming = devBounds;
      framingCenter.set(
        devBounds ? (bounds.min[0] + bounds.max[0]) / 2 : 0,
        0,
        devBounds ? (bounds.min[2] + bounds.max[2]) / 2 : 0,
      );
      extent.radial = Math.hypot(
        Math.max(
          Math.abs(bounds.min[0] - framingCenter.x),
          Math.abs(bounds.max[0] - framingCenter.x),
        ),
        Math.max(
          Math.abs(bounds.min[2] - framingCenter.z),
          Math.abs(bounds.max[2] - framingCenter.z),
        ),
      );
      extent.vertical = Math.max(
        Math.abs(bounds.min[1] - 0.55),
        Math.abs(bounds.max[1] - 0.55),
      );
      if (resetRotation) rotation = START_ROTATION;
      layout = null;
    }
    async function selectShip(id) {
      if (disposed || loading || tab !== 'fleet' || (ownsShip && !ownsShip(id)))
        return false;
      loading = true;
      pickupTools?.setShip(null);
      ui.shipError('');
      ui.setShipLoading(true);
      const changing = id !== fleet.selected.id;
      const appearance = getProfile?.().appearances?.[id];
      let nextCabin;
      try {
        if (changing && preview.cockpit) {
          nextCabin = await loadCockpit(getShip(id), stage.scene.environment);
          check();
        }
        if (
          !(await fleet.select(
            id,
            nextCabin?.fitHull,
            licenseTier,
            appearance,
          )) ||
          disposed
        )
          return false;
        if (changing) {
          cabin?.dispose();
          cabin = nextCabin;
          nextCabin = null;
        }
        cabin?.setAppearance(appearance);
        fit(fleet.group);
        ui.setShip(fleet.selected);
        refreshProgression();
        saveShipSelection(fleet.selected.id);
        await renderer.compileAsync(stage.scene, camera);
        return !disposed;
      } catch (error) {
        if (!disposed) ui.shipError(`Could not load ship. ${error.message}`);
        return false;
      } finally {
        nextCabin?.dispose();
        loading = false;
        if (!disposed) {
          ui.setShipLoading(false);
          pickupTools?.setShip(fleet.group);
        }
      }
    }
    async function inspectRival(id) {
      const craft = RIVAL_SHIPS.find((entry) => entry.id === id);
      if (disposed || tab !== 'rivals' || !craft) return false;
      const token = ++request;
      rivalLoading = true;
      pickupTools?.setShip(null);
      ui.shipError('');
      ui.setRivalLoading(true);
      let loaded;
      try {
        loaded = await createRivalPreview(id, { settings });
        if (disposed || token !== request) {
          loaded.dispose();
          return false;
        }
        await renderer.compileAsync(loaded.group, camera, stage.scene);
        if (disposed || token !== request) {
          loaded.dispose();
          return false;
        }
        rival?.dispose();
        rival = loaded;
        rivalId = id;
        inspectionFrame.add(loaded.group);
        fit(loaded.group);
        ui.setInspectedRival(craft);
        return true;
      } catch {
        loaded?.dispose();
        if (!disposed && token === request)
          ui.shipError(
            `Could not load ${craft.name}. Choose a racer to retry.`,
          );
        return false;
      } finally {
        if (!disposed && token === request) {
          rivalLoading = false;
          ui.setRivalLoading(false);
          pickupTools?.setShip(rival?.group);
        }
      }
    }
    function selectInspectionTab(next) {
      if (
        disposed ||
        loading ||
        tab === next ||
        !['fleet', 'rivals'].includes(next)
      )
        return;
      tab = next;
      request++;
      rivalLoading = false;
      ui.setRivalLoading(false);
      pickupTools?.setShip(null);
      rival?.dispose();
      rival = null;
      fleet.group.visible = tab === 'fleet';
      pickupTools?.setShip(tab === 'fleet' ? fleet.group : null);
      ui.setInspectionTab(tab);
      setCockpit(false);
      layout = null;
      if (tab === 'fleet') fit(fleet.group);
      else void inspectRival(rivalId);
    }
    function orbit(yaw, elevation) {
      preview.autoRotate = false;
      rotation += yaw;
      preview.elevation = T.MathUtils.clamp(
        preview.elevation + elevation,
        0.12,
        1.2,
      );
      ui.setInspectionPreview(preview);
    }
    function draw(dt) {
      time += dt;
      fleetUpgradeTools?.update(dt);
      if (
        !preview.cockpit &&
        document.activeElement === canvas &&
        !document.hidden
      ) {
        const pad = readGamepad();
        const x = steeringAxis(pad?.axes[2], 0.2);
        const y = steeringAxis(pad?.axes[3], 0.2);
        if (x || y) orbit(x * dt * 1.7, -y * dt * 1.3);
      }
      if (!preview.cockpit && preview.autoRotate && !settings.reducedMotion)
        rotation += dt * 0.12;
      const subject = tab === 'fleet' ? fleet?.group : rival?.group;
      inspectionFrame.position.set(0, 0.15, 0);
      inspectionFrame.rotation.set(0, rotation, 0);
      subject?.position.set(0, 0, 0);
      subject?.quaternion.identity();
      if (tab === 'fleet')
        fleet?.update({
          cockpit: preview.cockpit,
          speed: preview.driving ? INSPECTION_DRIVING_SPEED : 0,
          boost: preview.boost,
          steer: 0,
          time,
          energy: 1,
          reducedMotion: settings.reducedMotion,
        });
      else
        rival?.update({
          speed: preview.driving ? INSPECTION_DRIVING_SPEED : 0,
          boost: preview.boost,
          time,
          energy: 1,
          quality: settings.quality,
          reducedMotion: settings.reducedMotion,
        });
      pickupTools?.update(dt);
      speedPreview.update({
        active:
          tab === 'fleet' &&
          !loading &&
          !preview.cockpit &&
          !pickupTools?.active,
        driving: preview.driving,
        boost: preview.boost,
        time,
        dt,
        heading: inspectionFrame.quaternion,
        accent: fleet.liveryAccent,
        settings,
      });
      const size = `${innerWidth}x${innerHeight}@${settings.quality}`;
      if (layout?.size !== size) {
        renderer.setPixelRatio(
          Math.min(devicePixelRatio, settings.quality === 'low' ? 1 : 1.5),
        );
        renderer.setSize(innerWidth, innerHeight);
        let viewport = ui.inspectionViewport();
        if (!viewport && auditionDock) {
          const tools = root
            .querySelector('#inspection-tools')
            .getBoundingClientRect();
          const top = Math.max(100, innerHeight * 0.12);
          viewport = {
            left: tools.left,
            top,
            width: Math.max(1, tools.width),
            height: Math.max(120, tools.top - top - 20),
          };
        }
        layout = { size, viewport };
      }
      const viewport = layout.viewport;
      camera.aspect = innerWidth / innerHeight;
      if (preview.cockpit) {
        const demo = pickupTools?.demonstration;
        const state = {
          shipId: fleet.selected.id,
          speed: preview.driving
            ? (demo?.speed ?? INSPECTION_DRIVING_SPEED)
            : 0,
          energy: demo?.reserve?.value ?? 100,
          boosting: preview.boost,
          steer: 0,
        };
        subject.getWorldPosition(pilotPose.position);
        subject.getWorldQuaternion(pilotPose.quaternion);
        camera.clearViewOffset();
        pilotView(pilotPose, state, null, settings.reducedMotion);
        stage.render(() => {
          renderer.render(stage.scene, camera);
          cabin.render(
            renderer,
            {
              camera,
              state,
              settings,
              motion: { mode: demo?.airborne ? 'flight' : 'drive' },
            },
            stage.key,
          );
        });
        return;
      }
      camera.fov = 39;
      camera.up.set(0, 1, 0);
      camera.position.setFromSphericalCoords(
        17.4,
        Math.PI / 2 - preview.elevation,
        Math.atan2(10.4, 12.5),
      );
      focusOffset.copy(framingCenter);
      if (subject) focusOffset.applyQuaternion(inspectionFrame.quaternion);
      const target = new T.Vector3(0, viewport ? 0.7 : 0.3, 0).add(focusOffset);
      let pairedFrame;
      if (viewport) {
        camera.position.normalize();
        const sinPitch = camera.position.y;
        const cosPitch = Math.hypot(camera.position.x, camera.position.z);
        const depth = extent.radial * cosPitch + extent.vertical * sinPitch;
        const height = extent.radial * sinPitch + extent.vertical * cosPitch;
        const projection =
          innerHeight / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
        const distance =
          depth +
          1.08 *
            projection *
            Math.max(extent.radial / viewport.width, height / viewport.height);
        if (pairedFraming && subject)
          pairedFrame = pairedFraming.frame(
            camera.position,
            inspectionFrame.quaternion,
            viewport,
            innerHeight,
            camera.fov,
          );
        camera.position
          .multiplyScalar(pairedFrame?.distance ?? distance)
          .add(target);
      } else camera.position.add(focusOffset);
      camera.setViewOffset(
        innerWidth,
        innerHeight,
        viewport
          ? innerWidth / 2 -
              (viewport.left + viewport.width / 2) +
              (pairedFrame?.offsetX ?? 0)
          : -innerWidth * 0.15,
        viewport
          ? innerHeight / 2 -
              (viewport.top + viewport.height / 2) +
              (pairedFrame?.offsetY ?? 0)
          : 0,
        innerWidth,
        innerHeight,
      );
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      stage.render(() =>
        pipeline.render({
          heat: !settings.reducedMotion,
          quality: settings.quality,
          subject: tab === 'fleet' ? subject : null,
        }),
      );
    }
    await progress('Preparing ships');
    const loaded = await createFleetShip({
      id: shipId,
      licenseTier,
      appearance: getProfile?.().appearances?.[shipId],
    });
    if (disposed || signal.aborted) {
      loaded.dispose();
      check();
    }
    fleet = loaded;
    inspectionFrame.add(fleet.group);
    speedPreview.attach(fleet.group);
    fit(fleet.group);
    if (
      !import.meta.env.VN_DESKTOP &&
      ['1', '2'].includes(new URLSearchParams(location.search).get('dev'))
    ) {
      const [{ createPickupInspector }, { createFleetUpgradeInspector }] =
        await Promise.all([
          import('./pickup-inspector.js'),
          import('./fleet-upgrade-inspector.js'),
        ]);
      check();
      auditionDock = document.createElement('section');
      auditionDock.id = 'inspection-auditions';
      auditionDock.setAttribute('aria-label', 'Inspector auditions');
      root.querySelector('#inspection-tools').after(auditionDock);
      const tools = await createPickupInspector({
        host: auditionDock,
        ship: fleet.group,
        airframe: fleet.airframe,
        frame: inspectionFrame,
        camera,
        onFramingChanged: () => {
          const subject = tab === 'fleet' ? fleet?.group : rival?.group;
          if (subject) fit(subject, false);
        },
        getSettings: () => settings,
        getDriving: () => ({
          ...preview,
          shipId: fleet.selected.id,
          time,
          available: tab === 'fleet' && !loading && !disposed,
        }),
      });
      if (disposed || signal.aborted) {
        tools.dispose();
        check();
      }
      pickupTools = tools;
      fleetUpgradeTools = lifetime.own(
        createFleetUpgradeInspector({
          host: auditionDock,
          overlay: host,
          getSettings: () => settings,
          getShipId: () => fleet.selected.id,
        }),
      );
      fit(fleet.group);
    }
    await progress('Warming studio');
    draw(0);
    await renderer.compileAsync(stage.scene, camera);
    check();

    host.addEventListener(
      'pointerdown',
      (event) => {
        if (
          preview.cockpit ||
          event.button !== 0 ||
          event.target.closest(
            'button,input,select,a,label,#inspection-auditions,dialog:modal',
          )
        )
          return;
        const viewport = ui.inspectionViewport();
        const panel = root
          .querySelector('#inspection-panel')
          .getBoundingClientRect();
        if (
          viewport
            ? event.clientY < viewport.top ||
              event.clientY > viewport.top + viewport.height
            : event.clientX < panel.right
        )
          return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        preview.autoRotate = false;
        ui.setInspectionPreview(preview);
        host.setPointerCapture(event.pointerId);
        event.preventDefault();
      },
      { signal: listeners.signal },
    );
    host.addEventListener(
      'pointermove',
      (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        rotation += (event.clientX - drag.x) * 0.0078;
        preview.elevation = T.MathUtils.clamp(
          preview.elevation + (event.clientY - drag.y) * 0.005,
          0.12,
          1.2,
        );
        drag.x = event.clientX;
        drag.y = event.clientY;
      },
      { signal: listeners.signal },
    );
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      host.addEventListener(
        type,
        () => {
          drag = null;
        },
        { signal: listeners.signal },
      );
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          event.defaultPrevented ||
          event.target.closest('[data-music-player], dialog:modal')
        )
          return;
        if (event.code === 'Escape') {
          event.preventDefault();
          onBack();
        }
      },
      { signal: listeners.signal },
    );
    canvas.addEventListener(
      'keydown',
      (event) => {
        if (preview.cockpit) return;
        if (
          ![
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'Enter',
          ].includes(event.code)
        )
          return;
        event.preventDefault();
        if (event.code === 'Home' || event.code === 'Enter') {
          preview.autoRotate = false;
          rotation = START_ROTATION;
          preview.elevation = pairedPreview
            ? PAIRED_ELEVATION
            : START_ELEVATION;
          ui.setInspectionPreview(preview);
        } else if (event.code === 'ArrowLeft') orbit(-0.15, 0);
        else if (event.code === 'ArrowRight') orbit(0.15, 0);
        else orbit(0, event.code === 'ArrowUp' ? 0.1 : -0.1);
      },
      { signal: listeners.signal },
    );
    api = {
      ready: true,
      refreshProgression,
      audition: (...args) => pickupTools?.audition(...args) ?? false,
      configure(next) {
        settings = { ...next };
        pickupTools?.configure();
        fleetUpgradeTools?.configure();
      },
      getSnapshot: () => ({
        mode: 'inspection',
        ship: { id: fleet.selected.id, loading },
        inspection: {
          tab,
          rivalId,
          rivalLoading,
          preview: { ...preview },
          speedEffects: speedPreview.getSnapshot(),
          demonstration: pickupTools?.getSnapshot(),
        },
      }),
      dispose,
    };
    if (!import.meta.env?.VN_DESKTOP) window.__VN_INSPECTOR = api;
    let last = performance.now();
    const animate = (now) => {
      if (disposed) return;
      draw(Math.min((now - last) / 1000, 0.05));
      last = now;
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    root.querySelector('#inspect-back').focus({ preventScroll: true });
    onProgress('Ready');
    return api;
  } catch (error) {
    dispose();
    throw error;
  }
}
