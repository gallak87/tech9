import * as T from 'three';
import {
  createEngineResponse,
  ION_COLOR,
  SLIPSTREAM_COLOR,
} from './engine-response.js';
import { DEVICE_COLORS } from '../pickups/theme.js';
import {
  createOrbitalPlumeGeometry,
  createOrbitalPlumeMaterial,
} from './orbital-plume.js';

function plumeGradient(position, start, end) {
  const root = new T.Color(start);
  const tip = new T.Color(end);
  const color = new T.Color();
  const colors = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const aft = -position.getZ(i);
    color.lerpColors(root, tip, aft).toArray(colors, i * 4);
    colors[i * 4 + 3] = (1 - aft) ** 1.4;
  }
  return colors;
}

// Rival exhaust uses the exported nozzle anchors. No per-rival lights, heat
// targets or textures; Low owns only ordinary unlit tapered meshes.
export function createRivalPropulsion(hull, settings = {}) {
  const anchors = [];
  const power = new Map();
  hull.traverse((object) => {
    if (/^Exhaust_[LRC]$/.test(object.name)) anchors.push(object);
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material])
      if (material?.emissive && /_Ion$/.test(material.name))
        power.set(material, material.emissiveIntensity);
  });
  if (!anchors.length)
    throw new Error('Rival chassis is missing exhaust anchors.');
  const group = new T.Group();
  group.name = 'Rival / propulsion';
  hull.updateMatrixWorld(true);
  const positions = anchors.map((anchor) =>
    hull.worldToLocal(anchor.getWorldPosition(new T.Vector3())),
  );
  hull.add(group);
  let tier,
    geometry,
    material,
    lowColors,
    previousTint,
    plumes = [],
    disposed = false;
  const respond = createEngineResponse();
  const release = () => {
    group.clear();
    geometry?.dispose();
    material?.dispose();
  };
  function setQuality(quality) {
    const next = quality === 'low' ? 'low' : 'high';
    if (next === tier) return;
    release();
    tier = next;
    previousTint = null;
    lowColors = null;
    if (tier === 'high') {
      geometry = createOrbitalPlumeGeometry();
      material = createOrbitalPlumeMaterial({ samples: 8 });
    } else {
      geometry = new T.ConeGeometry(0.28, 1, 6, 2, true);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, 0, -0.5);
      const { position } = geometry.attributes;
      lowColors = {
        [ION_COLOR]: plumeGradient(position, 0x9ee9ff, 0x144eb6),
        [DEVICE_COLORS.vector]: plumeGradient(
          position,
          0xffe8b2,
          DEVICE_COLORS.vector,
        ),
        [SLIPSTREAM_COLOR]: plumeGradient(position, 0x48ffff, SLIPSTREAM_COLOR),
      };
      geometry.setAttribute(
        'color',
        new T.Float32BufferAttribute(lowColors[ION_COLOR], 4),
      );
      material = new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      });
    }
    plumes = positions.map((position) => {
      const plume = new T.Mesh(geometry, material);
      plume.name = `Rival exhaust / ${tier}`;
      plume.userData.aoExclude = true;
      plume.position.copy(position);
      group.add(plume);
      return plume;
    });
    group.userData.quality = tier;
  }
  function update({
    speed = 0,
    boost = false,
    catapulting = false,
    slipstream = false,
    time = 0,
    energy = 1,
    quality = settings.quality,
    reducedMotion = false,
    visible = true,
    drivePower = 1,
  } = {}) {
    if (disposed) return;
    setQuality(quality);
    group.visible = visible;
    const velocity = T.MathUtils.clamp(speed / 150, 0, 1);
    const { pressure, flowTime } = respond({
      time,
      boosting: catapulting || slipstream || (boost && energy > 0),
      reducedMotion,
    });
    const thrust = T.MathUtils.lerp(
      T.MathUtils.smoothstep(velocity, 0.08, 0.65),
      1,
      pressure,
    );
    const powerScale = T.MathUtils.clamp(
      Number.isFinite(drivePower) ? drivePower : 1,
      0,
      1,
    );
    for (const [mat, intensity] of power)
      mat.emissiveIntensity =
        intensity * (0.8 + thrust * 0.4 + pressure * 0.7) * powerScale;
    const tint = catapulting
      ? DEVICE_COLORS.vector
      : slipstream
        ? SLIPSTREAM_COLOR
        : ION_COLOR;
    if (tier === 'high') {
      const u = material.uniforms;
      u.strength.value = (0.1 + thrust * 0.95 + pressure * 0.8) * powerScale;
      u.flowTime.value = flowTime;
      u.reducedMotion.value = reducedMotion ? 1 : 0;
      u.boostMix.value = pressure;
      u.thrustMix.value = thrust;
      u.glowColor.value.setHex(tint);
    } else if (previousTint !== tint) {
      // Recolor the existing nozzles only on entry/exit, without extra draws.
      geometry.attributes.color.array.set(lowColors[tint]);
      geometry.attributes.color.needsUpdate = true;
    }
    if (tier === 'low') material.opacity = 0.85 * powerScale;
    previousTint = tint;
    for (const plume of plumes)
      plume.scale.set(
        1 + thrust * 0.15 + pressure * 0.32,
        1 + thrust * 0.15 + pressure * 0.32,
        (0.3 + thrust * 4.1 + pressure * 3.1) *
          T.MathUtils.lerp(0.4, 1, powerScale),
      );
    group.userData.pressure = pressure;
  }
  update();
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      release();
      for (const [mat, intensity] of power) mat.emissiveIntensity = intensity;
      group.removeFromParent();
    },
  };
}
