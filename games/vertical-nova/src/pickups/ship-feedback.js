import { createShipFeedback, disposeGroup } from './geometry.js';
import { DEVICE_COLORS } from './theme.js';
import { createArcFeedback } from './arc-feedback.js';
import { energyCylinder, energyPlane } from './energy-material.js';
import { createAegisEnvelope } from './aegis-envelope.js';
import { createQualityPresentation } from './quality.js';
import { createLowShipFeedback } from './low-feedback.js';

export function createShipFeedbackPresentation(
  settings = {},
  { vectorThrust = true } = {},
) {
  return createQualityPresentation(
    settings,
    (quality) =>
      quality === 'low'
        ? createLowShipFeedback({ vectorThrust })
        : createDetailedShipFeedback({ vectorThrust }),
    (frame) => frame?.settings,
  );
}

const clamp = (value) => Math.max(0, Math.min(1, value));
const kinds = ['vector', 'repulsor', 'arc', 'ion'];
const ARC_TAIL = 0.45;
const REPULSOR_TAIL = 0.42;

// The exact hull feedback used in races and the dev inspector. No world, HUD
// or audio owner is needed to draw an acquisition, shield or drive effect.
function createDetailedShipFeedback({ vectorThrust }) {
  const feedback = createShipFeedback();
  const arc = createArcFeedback();
  feedback.group.add(arc);
  const pressure = energyPlane('pressure', 2, 2);
  const pressureShell = energyCylinder('crown');
  pressure.name = 'Repulsor / hull discharge halo';
  pressureShell.name = 'Repulsor / hull discharge shell';
  pressure.position.y = 0.18;
  pressureShell.position.y = -0.1;
  feedback.group.add(pressure, pressureShell);
  for (const mesh of [pressure, pressureShell])
    mesh.material.uniforms.color.value.setHex(DEVICE_COLORS.repulsor);
  let repulsorTime = 0;
  let arcTime = 0;
  let arcPeak = 0;
  let acquisitionTime = 0;
  const acquisitionDuration = 0.3;
  let acquisitionKind = 0;
  const fieldState = createAegisEnvelope();
  function reset() {
    acquisitionTime = arcTime = repulsorTime = 0;
    fieldState.reset();
    arc.visible = false;
    pressure.visible = pressureShell.visible = false;
    feedback.acquisition.visible = false;
    feedback.shield.visible = feedback.drive.visible = false;
    feedback.shieldTrail.visible = false;
  }
  function update({
    effects = {},
    events = [],
    racing = true,
    driving = racing,
    dt = 0,
    speed = 0,
    time: flowTime = 0,
    settings: currentSettings = {},
  } = {}) {
    feedback.group.visible = driving;
    if (racing) {
      acquisitionTime = Math.max(0, acquisitionTime - dt);
      fieldState.advance(dt, events);
      arcTime = Math.max(0, arcTime - dt);
      repulsorTime = Math.max(0, repulsorTime - dt);
      for (const event of events) {
        const kind = event.payload?.kind;
        if (kind === 'repulsor' && event.type === 'combat-fire')
          repulsorTime = REPULSOR_TAIL;
        if (
          kind === 'arc' &&
          event.payload?.equipment !== 'lance' &&
          (event.type === 'pickup-activate' || event.type === 'combat-fire')
        ) {
          arcTime = ARC_TAIL;
          arcPeak = event.type === 'combat-fire' ? 1 : 0.68;
        }
        if (event.type === 'pickup-activate' && kinds.includes(kind)) {
          acquisitionKind = kinds.indexOf(kind);
          acquisitionTime = acquisitionDuration;
          feedback.acquisition.material.uniforms.kind.value = acquisitionKind;
          feedback.acquisition.material.uniforms.color.value.setHex(
            DEVICE_COLORS[kind],
          );
        }
      }
    }
    arc.visible = driving && arcTime > 0;
    const arcDecay = clamp(arcTime / ARC_TAIL);
    arc.material.uniforms.phase.value = currentSettings.reducedMotion
      ? 0
      : ARC_TAIL - arcTime;
    arc.material.uniforms.strength.value = currentSettings.reducedMotion
      ? arcDecay * 0.28
      : arcPeak * arcDecay ** 1.55;
    // The traveling pressure front leaves the source quickly. A contained
    // hull-sized afterglow keeps the discharge connected to the firing ship.
    const pressureDecay = clamp(repulsorTime / REPULSOR_TAIL);
    const pressureRadius =
      3.6 + (currentSettings.reducedMotion ? 0 : (1 - pressureDecay) * 1.8);
    pressure.visible = pressureShell.visible = driving && repulsorTime > 0;
    pressure.scale.setScalar(pressureRadius);
    pressureShell.scale.set(pressureRadius, 0.9, pressureRadius * 1.1);
    for (const mesh of [pressure, pressureShell])
      mesh.material.uniforms.strength.value =
        pressureDecay *
        pressureDecay *
        (currentSettings.reducedMotion ? 0.25 : 0.75);
    const vector = effects.vectorActive === true;
    const aegis = Math.max(0, effects.aegisRemaining || 0);
    const acquisition = feedback.acquisition;
    acquisition.visible = driving && acquisitionTime > 0;
    const age = 1 - acquisitionTime / acquisitionDuration;
    acquisition.material.uniforms.age.value = age;
    acquisition.material.uniforms.reducedMotion.value =
      currentSettings.reducedMotion ? 1 : 0;
    acquisition.position.z = acquisitionKind === 3 ? -3 : 0;
    const size = acquisitionKind === 1 ? 4 : 3.2;
    acquisition.scale.set(
      size,
      1,
      acquisitionKind === 0 || acquisitionKind === 3 ? 6 : size,
    );
    const field = feedback.shield.material.uniforms;
    field.strength.value = fieldState.strength(aegis);
    feedback.shield.visible = driving && field.strength.value > 0;
    field.hit.value =
      fieldState.flash * (currentSettings.reducedMotion ? 0.55 : 1);
    field.breakAge.value = fieldState.breakAge;
    field.hitSide.value = fieldState.side;
    field.release.value = fieldState.release;
    field.form.value = fieldState.form(aegis);
    field.flowTime.value = flowTime;
    field.reducedMotion.value = currentSettings.reducedMotion ? 1 : 0;
    feedback.shieldTrail.visible =
      driving &&
      aegis > 0 &&
      Math.abs(speed) > 1 &&
      !currentSettings.reducedMotion;
    feedback.shieldTrail.material.uniforms.strength.value =
      clamp(Math.abs(speed) / 110) * field.form.value;
    feedback.shieldTrail.material.uniforms.flowTime.value = flowTime;
    feedback.drive.visible = driving && vector && vectorThrust;
    feedback.driveMaterial.uniforms.strength.value = vector
      ? currentSettings.reducedMotion
        ? 0.85
        : 1
      : 0;
    feedback.driveMaterial.uniforms.flowTime.value =
      currentSettings.reducedMotion ? 0 : flowTime;
  }
  reset();
  return {
    group: feedback.group,
    update,
    get hitActive() {
      return fieldState.hitActive;
    },
    reset,
    dispose: () => disposeGroup(feedback.group),
  };
}
