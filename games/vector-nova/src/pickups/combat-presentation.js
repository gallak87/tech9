import * as T from 'three';
import { DEVICE_COLORS } from './theme.js';
import { createIonRibbon } from './ion-ribbon.js';
import { energyCylinder, energyPlane } from './energy-material.js';
import { COMBAT_RULES } from './combat.js';
import { createArcPresentation, isArcFlash } from './arc-presentation.js';
import { disposeGroup } from './geometry.js';
import { createQualityPresentation } from './quality.js';
import { createLowCombatPresentation } from './low-combat.js';
import { createLancePresentation, isLanceFlash } from './lance-presentation.js';
import { createRoadPulsePresentation } from './road-pulse.js';

export function createCombatPresentation(
  scene,
  combat,
  settings = {},
  projection = null,
) {
  return createQualityPresentation(
    settings,
    (quality) =>
      quality === 'low'
        ? createLowCombatPresentation(scene, combat, projection)
        : createDetailedCombatPresentation(scene, combat, projection),
    (frame) => frame?.settings,
  );
}

function createDetailedCombatPresentation(scene, combat, projection) {
  const root = new T.Group();
  root.name = 'Automatic combat / pulses, bolts and wakes';
  scene.add(root);
  const charges = Array.from({ length: 10 }, () => {
    const group = new T.Group();
    const fields = Object.fromEntries(
      ['repulsor', 'ion'].map((kind) => {
        const mesh = energyPlane(
          kind,
          kind === 'repulsor' ? 9 : 7,
          kind === 'repulsor' ? 9 : 10,
        );
        mesh.position.y = 0.12;
        if (kind === 'ion') mesh.position.z = -3.7;
        group.add(mesh);
        return [kind, mesh];
      }),
    );
    const shell = energyCylinder('repulsor-shell');
    shell.name = 'Repulsor / compressed charge shell';
    shell.position.y = -0.1;
    group.add(shell);
    const ionVeil = energyPlane('ion', 2.4, 9);
    ionVeil.name = 'Ion / aft luminous veil';
    ionVeil.rotation.z = Math.PI / 2;
    ionVeil.position.set(0, 0.2, -3.7);
    group.add(ionVeil);
    root.add(group);
    group.visible = false;
    return { group, fields, shell, ionVeil };
  });
  const flashes = Array.from({ length: 32 }, () => {
    const group = new T.Group();
    group.name = 'Combat / contact or pressure pulse';
    const impact = energyPlane('impact', 2, 2);
    const upright = energyPlane('impact', 2, 2);
    upright.rotation.x = Math.PI / 2;
    const pressure = energyPlane('pressure', 2, 2);
    const crown = energyCylinder('crown');
    group.add(impact, upright, crown, pressure);
    root.add(group);
    group.visible = false;
    return { group, impact, upright, crown, pressure };
  });
  const arc = createArcPresentation(root);
  const ribbon = createIonRibbon(root);
  const lance = createLancePresentation(root);
  const roadPulse = projection
    ? createRoadPulsePresentation(root, projection)
    : null;
  return {
    group: root,
    update({ mode, enabled = true, settings = {}, cockpit = false }) {
      root.visible = enabled && ['racing', 'paused'].includes(mode);
      if (!root.visible) return;
      const state = combat.view();
      roadPulse?.update(state, settings);
      const tune = (mesh, kind, strength, age = 0) => {
        const u = mesh.material.uniforms;
        u.color.value.setHex(DEVICE_COLORS[kind]);
        u.age.value = age;
        u.time.value = state.time;
        u.strength.value = strength;
        u.motion.value = settings.reducedMotion ? 0 : 1;
      };
      charges.forEach(({ group }) => {
        group.visible = false;
      });
      Object.entries(state.emitters)
        .slice(0, 10)
        .forEach(([id, emitter], index) => {
          if (emitter.kind === 'arc') return;
          // The crossed Ion planes reach forward through the pilot's eye.
          // The actual wake is rendered separately behind the ship.
          if (cockpit && id === 'player' && emitter.kind === 'ion') return;
          const pose = combat.pose(id);
          if (!pose) return;
          const { group, fields, shell, ionVeil } = charges[index];
          group.visible = true;
          group.position.copy(pose.position);
          group.quaternion.copy(pose.quaternion);
          ionVeil.visible = emitter.kind === 'ion';
          tune(ionVeil, 'ion', settings.reducedMotion ? 0.2 : 0.45);
          const compression = T.MathUtils.clamp(
            emitter.elapsed / COMBAT_RULES.pulseDelay,
            0,
            1,
          );
          shell.visible = emitter.kind === 'repulsor';
          shell.scale.set(
            4.4 - compression * 0.85,
            1.15,
            4.9 - compression * 0.65,
          );
          tune(
            shell,
            'repulsor',
            settings.reducedMotion ? 0.35 : 0.75,
            compression,
          );
          for (const [kind, mesh] of Object.entries(fields)) {
            mesh.visible = kind === emitter.kind;
            tune(
              mesh,
              kind,
              settings.reducedMotion ? 0.45 : 0.8,
              emitter.kind === 'repulsor'
                ? emitter.elapsed / COMBAT_RULES.pulseDelay
                : 0.5,
            );
          }
        });
      flashes.forEach(({ group, impact, upright, crown, pressure }, index) => {
        const flash = state.flashes[index];
        group.visible =
          !!flash &&
          !flash.deflected &&
          !isArcFlash(flash) &&
          !isLanceFlash(flash) &&
          !flash.signature &&
          !roadPulse?.handles(flash);
        if (!group.visible) return;
        group.position.fromArray(flash.position);
        group.quaternion.fromArray(flash.quaternion);
        const pulse = flash.kind === 'repulsor' && flash.radius > 10;
        const repulsorHit = flash.kind === 'repulsor' && !!flash.target;
        const ionHit = flash.kind === 'ion' && !!flash.target;
        crown.visible = pressure.visible = pulse || repulsorHit || ionHit;
        impact.visible = upright.visible = !pulse && !repulsorHit && !ionHit;
        const fade = Math.pow(Math.max(0, 1 - flash.age / 0.55), 1.5);
        const radius = pulse
          ? Math.max(3.6, flash.radius * Math.min(1, flash.age / 0.3))
          : ionHit
            ? 1.6 + flash.age * 2
            : repulsorHit
              ? 3 + flash.age * 8
              : 2.5 + flash.age * 9;
        crown.scale.set(
          radius,
          Math.max(0.1, (repulsorHit ? 1.1 : 1.7) * (1 - flash.age / 0.55)),
          radius,
        );
        impact.scale.setScalar(radius);
        upright.scale.setScalar(radius);
        pressure.scale.setScalar(radius);
        tune(crown, flash.kind, fade * (settings.reducedMotion ? 0.3 : 0.8));
        tune(impact, flash.kind, fade * (settings.reducedMotion ? 0.25 : 0.5));
        tune(upright, flash.kind, fade * (settings.reducedMotion ? 0.4 : 1));
        tune(
          pressure,
          flash.kind,
          fade * (settings.reducedMotion ? 0.2 : 0.65),
        );
      });
      arc.update(state, combat, settings);
      lance.update(state, combat, settings);
      ribbon.update(state, combat, settings.reducedMotion);
    },
    dispose() {
      arc.dispose();
      ribbon.dispose();
      lance.dispose();
      roadPulse?.dispose();
      disposeGroup(root);
    },
  };
}
