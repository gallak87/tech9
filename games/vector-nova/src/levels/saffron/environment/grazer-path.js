import * as T from 'three';
import { horizontalFrame, UP } from './geometry.js';
import { grazerExposure, GRAZER_SPEED, GRAZER_DIVE_END } from '../grazer.js';

export const GRAZER_GROUND_SAMPLES = 96;

// The whole armored animal moves beside the outermost bend. The pivot
// follows the ground and each length of the spine samples its own elevation.
export const GRAZER_SCALE = new T.Vector3(2.28, 3.36, 2.82);
export const SUBMERGED = 61;
export const RISE = 63;
export const CHEEK_LIFT = 10;

export function grazerRootHeight(ground, breach) {
  return ground + (RISE * breach - SUBMERGED) * GRAZER_SCALE.y;
}

export function grazerTransect(track) {
  const approach = horizontalFrame(track, track.landmarks.vistaStart + 1440);
  const forward = approach.right.clone().applyAxisAngle(UP, -0.04);
  const start = approach.position
    .addScaledVector(approach.forward, 531)
    .addScaledVector(approach.right, -1064)
    .addScaledVector(UP, 145);
  const right = UP.clone().cross(forward).normalize();
  return { start, forward, right, length: GRAZER_SPEED * GRAZER_DIVE_END };
}

export function createGrazerPath(track, survey) {
  const { start, forward, right, length } = grazerTransect(track);
  const quaternion = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(right, UP, forward),
  );
  const minimum = -1620;
  const span = length - minimum + 410;
  const ground = Array.from({ length: GRAZER_GROUND_SAMPLES }, (_, i) => {
    const p = start
      .clone()
      .addScaledVector(
        forward,
        minimum + (span * i) / (GRAZER_GROUND_SAMPLES - 1),
      );
    return survey.heightAt(p.x, p.z);
  });
  function heightAt(distance) {
    const t =
      T.MathUtils.clamp((distance - minimum) / span, 0, 1) *
      (ground.length - 1);
    const i = Math.min(ground.length - 2, Math.floor(t));
    return T.MathUtils.lerp(ground[i], ground[i + 1], t - i);
  }
  return {
    start,
    forward,
    right,
    quaternion,
    length,
    minimum,
    span,
    ground,
    heightAt,
  };
}

/** CPU equivalent of the vertex pose for geometry/clearance verification. */
export function grazerVertexAt(path, age, travel, vertex, motion = 1) {
  const along = vertex.z * GRAZER_SCALE.z;
  const lag = Math.max(0, -vertex.z);
  const burial = T.MathUtils.smoothstep(lag, 96, 302) * 64;
  const exposure = grazerExposure(age, vertex.z);
  const cheek =
    CHEEK_LIFT * T.MathUtils.smoothstep(vertex.z, -12, 54) * exposure;
  const sway =
    Math.sin(lag * 0.019 - age * 0.83) *
    T.MathUtils.smoothstep(lag, 10, 205) *
    7 *
    motion;
  const p = path.start
    .clone()
    .addScaledVector(path.forward, travel + along)
    .addScaledVector(path.right, (vertex.x + sway) * GRAZER_SCALE.x);
  p.y =
    grazerRootHeight(path.heightAt(travel + along), exposure) +
    (vertex.y + cheek - burial) * GRAZER_SCALE.y;
  return p;
}
