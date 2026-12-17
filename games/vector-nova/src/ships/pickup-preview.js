import { Group, Quaternion, Vector3 } from 'three';
import { createShipFeedbackPresentation } from '../pickups/ship-feedback.js';
import { createCombatPresentation } from '../pickups/combat-presentation.js';
import { createHitFeedback } from '../pickups/hit-feedback.js';
import { createPickupPreviewAudio } from './pickup-preview-audio.js';
import { createEquipmentEffects } from '../equipment/effects.js';
import { createLandingPreview } from './landing-preview.js';
import { isLandingPreview } from './landing-demonstration.js';
import {
  createThermalPreview,
  THERMAL_PREVIEW_CONTACT,
  THERMAL_PREVIEW_DURATION,
} from './thermal-preview.js';
import {
  DEVICE_PREVIEWS,
  PREVIEW_TARGET_DISTANCE,
  pickupPreviewFrame,
} from './pickup-preview-sequence.js';

export function createPickupPreview({
  ship,
  airframe,
  target,
  frame,
  camera,
  getSettings,
  getDriving = () => ({}),
  onStatus = () => {},
  onDemonstration = () => {},
  createAudio = createPickupPreviewAudio,
  createFeedback = createShipFeedbackPresentation,
  createCombat = createCombatPresentation,
  createThermal = createThermalPreview,
  createLanding = createLandingPreview,
}) {
  const root = new Group();
  root.name = 'Inspector / isolated pickup audition';
  const combatRoot = new Group();
  combatRoot.name = 'Inspector / independent rival and combat frame';
  frame.add(combatRoot);
  const feedback = createFeedback(getSettings());
  root.add(feedback.group);
  const equipment = createEquipmentEffects(root);
  const pose = { position: new Vector3(), quaternion: new Quaternion() };
  const localPose = { position: new Vector3(), quaternion: new Quaternion() };
  const targetPose = {
    position: new Vector3(0, 0, PREVIEW_TARGET_DISTANCE),
    quaternion: new Quaternion(),
  };
  let state = pickupPreviewFrame('arc', 0).combat;
  const combat = createCombat(
    combatRoot,
    {
      view: () => state,
      pose: (id) => (id === 'rook' ? targetPose : pose),
    },
    getSettings(),
  );
  let playerFeedback;
  function attachPlayer(next) {
    playerFeedback?.dispose();
    playerFeedback = next ? createHitFeedback(next, getSettings()) : null;
    if (playerFeedback) root.add(playerFeedback.group);
  }
  attachPlayer(ship);
  const audio = createAudio();
  const targetFeedback = target
    ? createHitFeedback(target, getSettings())
    : null;
  const targetShield = target ? createFeedback(getSettings()) : null;
  if (targetShield) target.add(targetShield.group);
  let current = null,
    request = 0,
    disposed = false,
    selectedKind = 'ion';
  const showTarget = () =>
    !!ship &&
    ['ion', 'arc', 'repulsor', 'lance', 'slipstream'].includes(selectedKind);
  root.visible = false;
  combatRoot.visible = false;
  // Player effects travel with the hull when the cockpit borrows it.
  const player = ship;
  const mount = () =>
    (ship === player && airframe ? airframe : ship)?.add(root);
  mount();
  const thermal = createThermal({
    ship,
    scene: frame.parent ?? frame,
    camera,
    getSettings,
  });
  const landing = createLanding({ ship, frame, getSettings });
  if (target) {
    target.position.set(0, 0, PREVIEW_TARGET_DISTANCE);
    frame.add(target);
  }

  function stop(status = 'Ready') {
    request++;
    current = null;
    audio.stop();
    thermal.stop();
    landing.stop();
    feedback.reset();
    equipment.reset();
    targetFeedback?.update();
    playerFeedback?.update();
    targetShield?.reset();
    ship?.position.set(0, 0, 0);
    ship?.quaternion.identity();
    pose.position.set(0, 0, 0);
    pose.quaternion.identity();
    target?.position.set(0, 0, PREVIEW_TARGET_DISTANCE);
    if (target) target.visible = showTarget();
    targetPose.position.set(0, 0, PREVIEW_TARGET_DISTANCE);
    root.visible = false;
    combatRoot.visible = false;
    onDemonstration(null);
    onStatus(status);
  }
  function render(previous, dt = 0) {
    if (isLandingPreview(current.kind)) {
      const demo = landing.update(
        current.kind,
        current.time,
        current.paused,
        previous,
      );
      if (ship) {
        pose.position.copy(ship.position);
        pose.quaternion.copy(ship.quaternion);
      }
      if (current.status !== demo.stage)
        onStatus((current.status = demo.stage));
      onDemonstration(demo);
      current.end = demo.end;
      return;
    }
    if (current.kind === 'fire-contact') {
      thermal.update(current.time, current.paused);
      const status =
        current.time < THERMAL_PREVIEW_CONTACT
          ? 'Demo · Fire contact'
          : 'Demo · Cooling';
      if (current.status !== status) onStatus((current.status = status));
      current.end = THERMAL_PREVIEW_DURATION;
      return;
    }
    const settings = getSettings();
    const next = pickupPreviewFrame(
      current.kind,
      current.time,
      previous,
      !!target,
      current.shielded,
      settings.reducedMotion,
    );
    const demo = next.demo;
    ship?.position.fromArray(demo.position);
    ship?.rotation.set(...demo.rotation);
    if (ship) {
      pose.position.copy(ship.position);
      pose.quaternion.copy(ship.quaternion);
    }
    target?.position.fromArray(demo.target);
    targetPose.position.fromArray(demo.target);
    onDemonstration(demo);
    const status = demo.stage
      ? `Demo · ${demo.stage}`
      : `Playing${
          target && ['ion', 'arc', 'repulsor', 'lance'].includes(current.kind)
            ? current.kind === 'ion'
              ? ` · Rook → ${current.shielded ? 'your shield' : 'your ship'}`
              : ` · Rook ${current.shielded ? 'shielded' : 'target'}`
            : ' · your ship'
        }`;
    if (current.status !== status) {
      current.status = status;
      onStatus(status);
    }
    state = next.combat;
    audio.update(settings, true);
    audio.setEffects(next.beds);
    for (const event of next.events) {
      audio.event(event);
      current.audioDuration = Math.max(
        current.audioDuration,
        current.time + (audio.duration?.(event) ?? 0),
      );
    }
    const incoming = current.kind === 'ion' && !!target;
    const sourceEvents = incoming
      ? next.events.filter(
          (event) => !['pickup-activate', 'pickup-expire'].includes(event.type),
        )
      : next.events;
    feedback.update({
      effects: next.effects,
      events: sourceEvents,
      time: current.time,
      dt,
      speed: getDriving().driving ? 400 / 3.6 : 0,
      settings,
    });
    combat.update({
      mode: 'racing',
      settings,
      cockpit: camera?.userData?.cockpit,
    });
    equipment.update({
      equipment: next.equipment,
      pose: localPose,
      mode: 'racing',
      reducedMotion: settings.reducedMotion,
      settings,
      events: next.events,
      motion: demo,
    });
    const hit = state.flashes.findLast(
      (flash) =>
        flash.target === 'rook' && ['arc', 'repulsor'].includes(flash.kind),
    );
    targetFeedback?.update(hit?.age, settings, hit?.kind, {
      equipment: hit?.equipment,
    });
    const playerHit = state.flashes.findLast(
      (flash) => flash.target === 'player' && flash.kind === 'ion',
    );
    playerFeedback?.update(playerHit?.age, settings, 'ion', {
      ionContact: next.ionContact,
      time: current.time,
    });
    const shieldHit = next.events.some(
      (event) => event.type === 'combat-confirm' && event.payload.shielded,
    );
    if (shieldHit) current.shieldConsumed = true;
    targetShield?.update({
      effects: {
        aegisRemaining:
          !incoming && current.shielded && !current.shieldConsumed ? 1 : 0,
      },
      events: incoming
        ? next.events.filter((event) =>
            ['pickup-activate', 'pickup-expire'].includes(event.type),
          )
        : shieldHit
          ? [{ type: 'shield-hit' }]
          : [],
      dt,
      time: current.time,
      settings,
      speed: getDriving().driving ? 400 / 3.6 : 0,
    });
    current.end = Math.max(next.end, current.audioDuration);
  }
  return {
    async trigger(kind, { shielded = false, paused = false, time = 0 } = {}) {
      if (disposed || !DEVICE_PREVIEWS.some((entry) => entry.id === kind))
        return false;
      selectedKind = kind;
      stop('Preparing…');
      const token = request;
      try {
        const audioDuration = await (
          kind === 'fire-contact'
            ? thermal
            : isLandingPreview(kind)
              ? landing
              : audio
        ).prepare(kind);
        if (disposed || token !== request) return false;
        current = {
          kind,
          time: 0,
          audioDuration,
          shielded,
          shieldConsumed: false,
          paused,
        };
        root.visible = kind !== 'fire-contact' && !isLandingPreview(kind);
        combatRoot.visible = kind !== 'fire-contact' && !isLandingPreview(kind);
        render(-1);
        if (time > 0) {
          current.time = Math.max(0, time);
          render(0);
        }
        return true;
      } catch (error) {
        if (!disposed && token === request) stop(error.message);
        return false;
      }
    },
    update(dt) {
      if (disposed || !current) return;
      if (current.paused) {
        render(current.time);
        return;
      }
      const previous = current.time;
      current.time += dt;
      render(previous, dt);
      if (current.time >= current.end) stop();
    },
    configure() {
      if (!disposed) {
        audio.update(
          getSettings(),
          !!current &&
            current.kind !== 'fire-contact' &&
            !isLandingPreview(current.kind),
        );
        thermal.configure();
        landing.configure();
      }
    },
    setShip(next) {
      stop();
      root.removeFromParent();
      attachPlayer(next);
      ship = next;
      mount();
      thermal.setShip(next);
      landing.setShip(next);
      if (target) target.visible = showTarget();
    },
    select(kind) {
      selectedKind = kind;
      stop();
    },
    get active() {
      return current !== null;
    },
    getSnapshot: () => ({
      kind: current?.kind ?? null,
      time: current?.time ?? 0,
      stage: current?.status ?? 'Ready',
      position: pose.position.toArray(),
      quaternion: pose.quaternion.toArray(),
      target: targetPose.position.toArray(),
      thermal: selectedKind === 'fire-contact' ? thermal.getSnapshot() : null,
      landing: isLandingPreview(selectedKind) ? landing.getSnapshot() : null,
    }),
    stop,
    dispose() {
      if (disposed) return;
      stop();
      disposed = true;
      audio.dispose();
      thermal.dispose();
      landing.dispose();
      feedback.dispose();
      equipment.dispose();
      combat.dispose();
      playerFeedback?.dispose();
      targetFeedback?.dispose();
      targetShield?.dispose();
      targetShield?.group.removeFromParent();
      root.removeFromParent();
      combatRoot.removeFromParent();
      target?.removeFromParent();
    },
  };
}
