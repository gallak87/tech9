import { createArcFeedback } from './arc-feedback.js';
import * as T from 'three';
import { DEVICE_COLORS, LANCE_COLOR } from './theme.js';
import { createAegisOutline } from './aegis-field.js';
import { createAegisEnvelope } from './aegis-envelope.js';
import { disposeGroup } from './geometry.js';
import { lowMesh, lowRing } from './low-geometry.js';

const clamp = (value) => T.MathUtils.clamp(value, 0, 1);
const white = new T.Color(0xffffff);

// Three plain hoops give a field volume in one draw without covering the hull.
function fieldOutline(color, name) {
  const points = [];
  for (let axis = 0; axis < 3; axis++)
    for (let i = 0; i < 24; i++)
      for (const angle of [
        (i / 24) * Math.PI * 2,
        ((i + 1) / 24) * Math.PI * 2,
      ]) {
        const p = [Math.cos(angle), Math.sin(angle)];
        points.push(
          ...(axis === 0
            ? [p[0], 0, p[1]]
            : axis === 1
              ? [p[0], p[1], 0]
              : [0, p[0], p[1]]),
        );
      }
  // Inside the field its longitudinal hoops run straight through the
  // driver's sightline. Use two transverse sections of that same ellipsoid
  // on the near camera. Both live in this one outline and share its fade.
  const outside = points.length / 3;
  for (const z of [0.42, 0.44]) {
    const radius = Math.sqrt(1 - z * z);
    for (let i = 0; i < 48; i++) {
      for (const j of [i, i + 1]) {
        const angle = (j * Math.PI) / 24;
        points.push(radius * Math.cos(angle), radius * Math.sin(angle), z);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const inside = geometry.attributes.position.count - outside;
  lines.onBeforeRender = (_renderer, _scene, camera) => {
    if (camera.userData.pilot) geometry.setDrawRange(outside, inside);
    else geometry.setDrawRange(0, outside);
  };
  lines.name = name;
  lines.userData.aoExclude = lines.userData.reflectionExclude = true;
  return lines;
}

export function createLowShipFeedback({ vectorThrust = true } = {}) {
  const group = new T.Group();
  group.name = 'Low pickup / ship feedback';
  const { geometry, nearStart } = createAegisOutline();
  const shield = lowMesh(
    geometry,
    DEVICE_COLORS.aegis,
    'Low Aegis / field',
    0.9,
  );
  shield.onBeforeRender = (_renderer, _scene, camera) => {
    geometry.setDrawRange(camera.userData.pilot ? nearStart : 0, Infinity);
  };
  const acquired = lowRing(DEVICE_COLORS.arc, 'Low pickup / activation');
  acquired.scale.set(2.7, 1, 4.4);
  acquired.position.y = 0.2;
  const vectorGeometry = new T.BoxGeometry(0.14, 0.14, 5);
  vectorGeometry.translate(0, 0, -5.5);
  const drive = lowMesh(
    vectorGeometry,
    DEVICE_COLORS.vector,
    'Low Vector / thrust',
  );
  const arc = createArcFeedback(true);
  group.add(shield, acquired, drive, arc);
  const field = createAegisEnvelope();
  let acquiredTime = 0;
  const reset = () => {
    field.reset();
    acquiredTime = 0;
    arc.visible = shield.visible = acquired.visible = drive.visible = false;
  };
  reset();
  return {
    group,
    get hitActive() {
      return field.hitActive;
    },
    reset,
    update({
      effects = {},
      events = [],
      racing = true,
      driving = racing,
      dt = 0,
      settings = {},
    } = {}) {
      group.visible = driving;
      if (racing) {
        field.advance(dt, events);
        acquiredTime = Math.max(0, acquiredTime - dt);
        for (const event of events) {
          const kind = event.payload?.kind;
          if (
            ['pickup-activate', 'combat-fire'].includes(event.type) &&
            kind !== 'aegis' &&
            event.payload?.equipment !== 'lance' &&
            DEVICE_COLORS[kind]
          ) {
            acquiredTime = 0.25;
            arc.visible = kind === 'arc';
            acquired.material.color.setHex(DEVICE_COLORS[kind]);
          }
        }
      }
      const strength = field.strength(effects.aegisRemaining);
      shield.visible = strength > 0;
      shield.material.color.setHex(DEVICE_COLORS.aegis);
      if (!settings.reducedMotion)
        shield.material.color.lerp(white, field.flash);
      const scale = settings.reducedMotion
        ? 1
        : 1 +
          (1 - field.form(effects.aegisRemaining)) * 0.12 +
          field.breakAge * 0.5;
      shield.scale.setScalar(scale);
      shield.material.opacity =
        (settings.reducedMotion ? 0.72 : 0.9) * strength;
      acquired.visible = acquiredTime > 0;
      arc.visible = arc.visible && acquired.visible;
      arc.material.opacity =
        ((settings.reducedMotion ? 0.36 : 0.94) * acquiredTime) / 0.25;
      acquired.material.opacity =
        ((settings.reducedMotion ? 0.3 : 0.7) * acquiredTime) / 0.25;
      drive.visible = effects.vectorActive === true && vectorThrust;
    },
    dispose() {
      disposeGroup(group);
    },
  };
}

export function createLowHitFeedback(ship, hull) {
  const group = new T.Group();
  group.name = 'Low combat / hull response';
  const outline = fieldOutline(DEVICE_COLORS.arc, 'Low combat / hit outline');
  // Fit opaque hull parts once; never clone a hull mesh or borrow its material.
  ship.updateWorldMatrix(true, true);
  const inverse = ship.matrixWorld.clone().invert();
  const bounds = new T.Box3();
  const local = new T.Matrix4();
  for (const part of hull) {
    part.geometry.computeBoundingBox();
    local.multiplyMatrices(inverse, part.matrixWorld);
    bounds.union(part.geometry.boundingBox.clone().applyMatrix4(local));
  }
  if (bounds.isEmpty())
    bounds.set(new T.Vector3(-2, -0.5, -4), new T.Vector3(2, 1, 4));
  bounds.getCenter(outline.position);
  bounds.getSize(outline.scale).multiplyScalar(0.55);
  group.add(outline);
  group.visible = false;
  ship.add(group);
  return {
    group,
    update(
      age,
      { reducedMotion = false } = {},
      kind = 'arc',
      { ionContact = 0, disruption = 0, equipment, disruptionEquipment } = {},
    ) {
      const hit =
        ['arc', 'repulsor', 'ion'].includes(kind) && age >= 0 && age < 0.55;
      const contact = kind === 'ion' ? clamp(ionContact) : 0;
      const sustained = disruptionEquipment === 'lance' ? 0 : clamp(disruption);
      group.visible = hit || contact > 0 || sustained > 0;
      outline.material.color.setHex(
        hit && equipment === 'lance'
          ? LANCE_COLOR
          : (DEVICE_COLORS[kind] ?? DEVICE_COLORS.arc),
      );
      outline.material.opacity =
        (reducedMotion ? 0.45 : 0.9) *
        (hit
          ? clamp(age / 0.06) * clamp((0.55 - age) / 0.4)
          : Math.max(contact * 0.4, sustained * 0.65));
    },
    dispose() {
      disposeGroup(group);
    },
  };
}
