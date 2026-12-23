import { MathUtils, Matrix4 } from 'three';
export const span = 82,
  split = 9;
const basis = new Matrix4();
export const cycles = {
  porto: { period: 13, peak: 7 },
  regina: { period: 14.5, peak: 22 },
};
// The high leaf clears the shipping lane. It cycles on simulation time even
// with reduced motion so every driver gets the same launch and safe route.
export function lift(j, time) {
  const { period, peak } = cycles[j.id];
  const angle = ((time - peak) * 2 * Math.PI) / period;
  return 0.5 + 0.5 * Math.cos(angle);
}
export const grade = (j, time) => 0.092 + 0.047 * lift(j, time);
export const ferryX = (j, x, time) => {
  const elapsed = time - cycles[j.id].peak;
  const start = j.id === 'porto' ? 115 : 245;
  return (
    x + start - MathUtils.euclideanModulo(start + elapsed * 21, start + 1950)
  );
};
// Each pilot samples the moving leaf at its own tick. Keep the first few
// metres past the lip for the last magnetic tick before the native release.
export function bridgeSurface(track, d, lateral, time) {
  const s =
    d >= 0 && d < track.length ? d : MathUtils.euclideanModulo(d, track.length);
  for (const j of track.bridges) {
    if (s < j.takeoff - span || s >= j.landingStart) continue;
    const delta = s - j.takeoff;
    const f = track.sample(s);
    const fly = lateral < split;
    const base = track.sample(j.takeoff);
    if (fly && delta < 8) {
      const slope = grade(j, time);
      f.position.copy(base.position);
      f.position.z += delta;
      f.position.y += (span + delta) * slope;
      f.tangent.set(0, slope, 1).normalize();
      f.up.crossVectors(f.tangent, f.right);
      f.quaternion.setFromRotationMatrix(
        basis.makeBasis(f.right, f.up, f.tangent),
      );
      f.longitudinalMetric = Math.hypot(1, slope);
    }
    f.position.addScaledVector(f.right, lateral);
    return {
      ...f,
      longitudinalMetric: f.longitudinalMetric ?? 1,
      lateralMetric: 1,
      longitudinalShear: 0,
      bounds: {
        min: fly && delta < 8 ? -22 : split,
        max: fly && delta < 8 ? split : 22,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  return null;
}
