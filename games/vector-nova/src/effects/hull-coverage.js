// The chassis also contains the tub, seat and instrument hood. In the
// cockpit pass modelMatrix places the hull relative to the fixed seat.
// Feather exterior effects across the footprint of the glass, independently
// of head movement. World cameras see the entire shell.
import { Vector2 } from 'three';

const exterior = new Vector2();

export const canopyScale = (camera) =>
  camera.userData.pilot?.canopyScale ?? exterior;

export const projectCanopy = `
  uniform vec2 canopyScale;
  varying vec2 vCanopy;
  void projectCanopy() {
    vCanopy = canopyScale.x == 0. ? vec2(2.)
      : (modelMatrix * vec4(position, 1.)).xz * canopyScale;
  }`;

export const hullCoverage = `
  varying vec2 vCanopy;
  float hullCoverage() {
    return smoothstep(1., 1.12, dot(vCanopy, vCanopy));
  }`;
