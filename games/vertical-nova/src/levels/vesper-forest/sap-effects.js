import * as T from 'three';
import {
  createSapMaterial,
  createSapPoolMaterial,
} from '@worldkit/environment/living-forest';
import { createSapHullFilm } from './sap-hull-film.js';
import { createSapAnchorCache } from './sap-anchors.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../renderer/shader-patch.js';
import { RACE_FIELD_SIZE, RACE_ORDER } from '../../race/roster.js';

const capacity = 12 + 5 * (RACE_FIELD_SIZE - 1);
const fraction = (value) => T.MathUtils.euclideanModulo(value, 1);
const UP = new T.Vector3(0, 1, 0);
const RIGHT = new T.Vector3(1, 0, 0),
  FORWARD = new T.Vector3(0, 0, 1);

function createCollectingPool(time) {
  const geometry = new T.PlaneGeometry(1, 1, 16, 20).rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(geometry, createSapPoolMaterial({ time }));
  mesh.name = 'Vesper sap / road-following collecting puddle';
  mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  mesh.frustumCulled = false;
  return mesh;
}

// Profiles run from bottom to top so their normals face the forest light.
function createStrands() {
  const profile = new T.SplineCurve([
    new T.Vector2(0.32, -0.5),
    new T.Vector2(0.12, -0.39),
    new T.Vector2(0.071, -0.16),
    new T.Vector2(0.083, 0.11),
    new T.Vector2(0.14, 0.4),
    new T.Vector2(0.23, 0.5),
  ]).getPoints(16);
  const geometry = new T.LatheGeometry(profile, 10);
  for (const [key, size] of [
    ['sapBend', 2],
    ['sapReach', 1],
    ['sapPinch', 1],
  ]) {
    geometry.setAttribute(
      key,
      new T.InstancedBufferAttribute(
        new Float32Array(capacity * size),
        size,
      ).setUsage(T.DynamicDrawUsage),
    );
  }
  const material = createSapMaterial();
  material.name = 'Vesper sap / curved stretching resin necks';
  appendShaderPatch(material, '/vesper-stretch', (shader) => {
    // Tilt the highlight along the neck as the teardrop pulls away.
    shader.vertexShader =
      `attribute vec2 sapBend; attribute float sapReach,sapPinch;\n` +
      replaceShader(
        shader.vertexShader,
        '#include <beginnormal_vertex>',
        `
        #include <beginnormal_vertex>
        float resinAlong=clamp(.5-position.y,0.,1.);
        float resinWave=sin(resinAlong*3.14159265);
        float resinThin=1.-sapPinch*.87*pow(max(resinWave,0.),4.);
        float resinFoot=mix(.34,1.,smoothstep(.86,.99,sapReach));
        float resinTip=mix(1.,resinFoot,smoothstep(.72,1.,resinAlong));
        objectNormal.y=(objectNormal.y*resinThin*resinTip+
          dot(objectNormal.xz,sapBend)*3.14159265*cos(resinAlong*3.14159265))/sapReach;`,
      );
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <begin_vertex>',
      `
        #include <begin_vertex>
        transformed.xz=transformed.xz*resinThin*resinTip+sapBend*resinWave;
        transformed.y=.5-resinAlong*sapReach;`,
    );
  });
  return new T.InstancedMesh(geometry, material, capacity);
}

/** Grounded contact only. Batch all active drops and necks across the field. */
export function createVesperSapEffects({ track } = {}) {
  const group = new T.Group();
  group.name = 'Vesper / viscous dark amber sap contact';
  group.visible = false;
  const timeUniform = { value: 0 };
  const pool = createCollectingPool(timeUniform);
  const strands = createStrands();
  const {
    sapBend: bends,
    sapReach: reaches,
    sapPinch: pinches,
  } = strands.geometry.attributes;
  const material = createSapMaterial();
  const dropGeometry = new T.LatheGeometry(
    [
      new T.Vector2(0, -0.46),
      new T.Vector2(0.17, -0.39),
      new T.Vector2(0.248, -0.235),
      new T.Vector2(0.25, -0.07),
      new T.Vector2(0.19, 0.11),
      new T.Vector2(0.085, 0.36),
      new T.Vector2(0, 0.62),
    ],
    10,
  );
  const droplets = new T.InstancedMesh(dropGeometry, material, capacity);
  const shed = new T.InstancedMesh(dropGeometry, material, capacity * 3);
  strands.name = 'Vesper sap / attached downward rivulets';
  droplets.name = 'Vesper sap / pendant falling drips';
  shed.name = 'Vesper sap / shed honey tears';
  for (const mesh of [strands, droplets, shed]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  }
  group.add(pool, strands, droplets, shed);
  const film = createSapHullFilm();
  const rivals = new Map();
  const anchorCache = createSapAnchorCache();
  const warmed = new WeakSet();
  const pose = new T.Object3D();
  const origin = new T.Vector3(),
    roadPoint = new T.Vector3();
  const rear = new T.Vector3(),
    sideways = new T.Vector3(),
    arc = new T.Vector3();
  const delta = new T.Vector3(),
    lean = new T.Vector3();
  const {
    position: positions,
    uv: uvs,
    normal: normals,
  } = pool.geometry.attributes;
  let disposed = false;

  function collect(state, bounds, road, up) {
    pool.visible = true;
    const halfWidth = (bounds.max[0] - bounds.min[0]) * 0.5;
    const hullLength = bounds.max[2] - bounds.min[2];
    const { resinRight, resinForward } = pool.material.uniforms;
    resinRight.value.copy(road?.right ?? sideways);
    resinForward.value.copy(road?.tangent ?? FORWARD);
    // One frame sample per strip supports banking, without a new row map.
    let previous, frame;
    for (let i = 0; i < positions.count; i++) {
      const x = (uvs.getX(i) - 0.5) * halfWidth * 2.75;
      const along = (uvs.getY(i) - 0.5) * hullLength * 1.16;
      if (track && previous !== along)
        frame = track.sample((state.distance ?? 0) + along);
      previous = along;
      const lateral = T.MathUtils.clamp(
        (state.lateral ?? 0) + x,
        -(track?.width ?? 28) * 0.5 + 0.16,
        (track?.width ?? 28) * 0.5 - 0.16,
      );
      const radial = Math.hypot(uvs.getX(i) * 2 - 1, uvs.getY(i) * 2 - 1);
      const meniscus =
        0.075 + 0.055 * Math.exp(-(((radial - 0.76) / 0.14) ** 2));
      if (frame)
        origin.copy(frame.position).addScaledVector(frame.right, lateral);
      else
        origin
          .copy(roadPoint)
          .addScaledVector(sideways, x)
          .addScaledVector(rear, -along);
      const normal = frame?.up ?? up;
      origin.addScaledVector(normal, meniscus);
      positions.setXYZ(i, origin.x, origin.y, origin.z);
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    positions.needsUpdate = normals.needsUpdate = true;
  }

  function emit(actor, frame, rival) {
    const { ship, motion, state = {} } = actor;
    const body = ship?.group;
    if (!body || (rival && !body.visible)) return;
    const root = ship.airframe ?? body;
    const local = motion?.motion ?? motion;
    const contact =
      !frame.reviewing &&
      ['racing', 'paused'].includes(frame.mode) &&
      local?.mode === 'magnetic' &&
      local.surface?.id === 'sap';
    const bounds = body.userData.bounds ?? {
      min: [-2.25, -0.12, -3.5],
      max: [2.25, 1.8, 3.7],
    };
    // Cache underside ray hits before racing, then recheck LOD only on sap.
    if (!warmed.has(root.userData)) {
      anchorCache.read(root, bounds);
      warmed.add(root.userData);
    }
    if (!contact) {
      if (!rival) film.update(root, false, bounds);
      return;
    }
    if (rival && frame.camera?.position?.distanceTo(body.position) > 190)
      return;
    const reduced = frame.settings?.reducedMotion;
    const low = frame.settings?.quality === 'low';
    const phase = rival ? RACE_ORDER.indexOf(body.userData.rivalId) * 0.217 : 0;
    const clock =
      phase + (reduced ? 0 : (actor.time ?? state.time ?? frame.time ?? 0));
    if (rival && !rivals.has(root)) rivals.set(root, createSapHullFilm());
    (rival ? rivals.get(root) : film).update(root, true, bounds, clock);
    group.visible = true;
    const anchors = anchorCache.read(root, bounds);
    const total = Math.min(
      anchors.length,
      rival ? (low ? 3 : 5) : low ? 6 : 12,
      capacity - strands.count,
    );
    const speed = T.MathUtils.clamp(Math.abs(state.speed ?? 0) / 105, 0, 1);
    const distance = state.distance ?? 0,
      lateral = state.lateral ?? 0;
    const surface = track?.sampleSurface?.(distance, lateral);
    const road = surface ?? track?.sample(distance),
      up = road?.up ?? UP;
    if (road)
      roadPoint
        .copy(road.position)
        .addScaledVector(road.right, surface ? 0 : lateral);
    else
      roadPoint
        .setFromMatrixPosition(body.matrixWorld)
        .addScaledVector(up, -1.6);
    rear.set(0, 0, -1).transformDirection(body.matrixWorld);
    sideways.copy(RIGHT).transformDirection(body.matrixWorld);
    if (!rival) collect(state, bounds, road, up);
    for (let i = 0; i < total; i++) {
      const index = strands.count++;
      const seed = fraction(Math.sin(i * 127.1 + 73.7) * 43758.5453);
      const age = fraction(clock * (0.61 + 0.21 * seed) + i * 0.2718281828);
      const anchor = anchors[i],
        side = anchor.x < 0 ? -1 : 1;
      origin.copy(anchor).applyMatrix4(root.matrixWorld);
      delta.subVectors(origin, roadPoint);
      const along = road?.tangent ? delta.dot(road.tangent) : 0;
      const here = track?.sample(distance + along) ?? road;
      const normal = here?.up ?? up;
      const elevation = here
        ? delta.subVectors(origin, here.position).dot(normal)
        : delta.dot(normal);
      const clearance = Math.max(
        0.12,
        (elevation - 0.1) / Math.max(0.35, normal.y),
      );
      const fullness = Math.min(
        (0.9 + seed * 0.33) * (rival ? 0.92 : 1.12),
        clearance * 3.5,
      );
      const held = i < 2;
      const grow = T.MathUtils.smoothstep(age, 0, 0.36);
      const retract = T.MathUtils.smoothstep(age, 0.71, 0.9);
      const reach = held ? 1 : 0.16 + 0.84 * grow * (1 - retract);
      const pinch = held
        ? 0.2 + 0.18 * Math.sin(age * Math.PI) ** 2
        : T.MathUtils.smoothstep(age, 0.48, 0.71) *
          (1 - T.MathUtils.smoothstep(age, 0.73, 0.86));
      const curve =
        (0.18 + seed * 0.18 + 0.25 * speed) *
        (0.72 + Math.sin(age * Math.PI) * 0.28) *
        reach;
      lean
        .copy(rear)
        .multiplyScalar(curve)
        .addScaledVector(sideways, side * curve * 0.29);
      lean.y = 0;
      bends.setXY(index, lean.x / fullness, lean.z / fullness);
      reaches.setX(index, reach);
      pinches.setX(index, pinch);
      pose.position.copy(origin);
      pose.position.y -= clearance * 0.5;
      pose.quaternion.identity();
      pose.scale.set(fullness, clearance, fullness);
      pose.updateMatrix();
      strands.setMatrixAt(index, pose.matrix);
      const releasing = !held && age > 0.67;
      const fall = T.MathUtils.clamp((age - 0.67) / 0.27, 0, 1);
      const dropAlong = releasing
        ? 0.65 + 0.31 * fall * fall
        : reach * (0.35 + age * 0.45);
      pose.position.copy(origin);
      pose.position.y -= clearance * dropAlong;
      if (releasing) {
        const slide = (0.18 + seed * 0.18 + 0.25 * speed) * 0.85;
        pose.position
          .addScaledVector(rear, slide * (1 + 0.44 * fall))
          .addScaledVector(sideways, side * slide * 0.29);
      } else pose.position.addScaledVector(lean, Math.sin(dropAlong * Math.PI));
      const bead =
        (releasing
          ? 0.33 * (1 - fall * 0.87)
          : 0.32 + Math.sin(age * Math.PI) * 0.11) * fullness;
      pose.scale.set(bead, bead * 0.89, bead);
      pose.updateMatrix();
      droplets.setMatrixAt(droplets.count++, pose.matrix);
      if (reduced) continue;
      // The lower skin sheds small, heavy tears into the slipstream.
      // Their tails follow the local velocity and collapse into the road.
      for (let j = 0; j < (rival ? 1 : low ? 2 : 3); j++) {
        const d = fraction(age * 2 + j * 0.3819 + seed);
        const travel = d * d * (0.83 + speed * 2.7);
        const spread = (0.15 + seed * 0.69) * side;
        const size =
          (0.105 + 0.16 * seed) *
          (1 - d ** 3) *
          T.MathUtils.smoothstep(d, 0, 0.13);
        pose.position
          .copy(origin)
          .addScaledVector(rear, travel)
          .addScaledVector(sideways, spread * d);
        pose.position.y -= clearance * (0.12 + 0.81 * d * d);
        arc
          .copy(rear)
          .multiplyScalar(-2 * d * (0.83 + speed * 2.7))
          .addScaledVector(sideways, -spread);
        arc.y += 1.62 * d * clearance;
        pose.quaternion.setFromUnitVectors(UP, arc.normalize());
        pose.scale.set(size, size * (1.2 + speed * d * 1.45), size);
        pose.updateMatrix();
        shed.setMatrixAt(shed.count++, pose.matrix);
      }
    }
  }
  function reset() {
    group.visible = pool.visible = false;
    strands.count = droplets.count = shed.count = 0;
    film.reset();
    for (const rival of rivals.values()) rival.reset();
  }
  reset();
  return {
    group,
    update(frame = {}) {
      if (disposed) return;
      reset();
      timeUniform.value = frame.settings?.reducedMotion
        ? 0
        : (frame.time ?? frame.state?.time ?? 0);
      emit(frame, frame, false);
      for (const rival of frame.rivals ?? []) emit(rival, frame, true);
      if (!strands.count) return;
      strands.instanceMatrix.needsUpdate =
        droplets.instanceMatrix.needsUpdate = true;
      if (shed.count) shed.instanceMatrix.needsUpdate = true;
      bends.needsUpdate = reaches.needsUpdate = pinches.needsUpdate = true;
    },
    reset,
    dispose() {
      if (disposed) return;
      disposed = true;
      film.dispose();
      for (const rival of rivals.values()) rival.dispose();
      rivals.clear();
      group.removeFromParent();
      strands.dispose();
      droplets.dispose();
      shed.dispose();
      strands.geometry.dispose();
      dropGeometry.dispose();
      strands.material.dispose();
      material.dispose();
      pool.geometry.dispose();
      pool.material.dispose();
      group.clear();
    },
  };
}

export function withVesperSapEffects(environment, options) {
  const effects = createVesperSapEffects(options);
  environment.group.add(effects.group);
  let disposed = false;
  return {
    ...environment,
    update(frame) {
      if (disposed) return;
      environment.update?.(frame);
      effects.update(frame);
    },
    reset(frame) {
      if (disposed) return;
      environment.reset?.(frame);
      effects.reset();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      effects.dispose();
      environment.dispose();
    },
  };
}
