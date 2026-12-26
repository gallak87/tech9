import { Curve, MathUtils, Vector3 } from 'three';

// Playable metres. Point each exit at its carrier's moving catch strip.
export const NOMAD_LAUNCHES = [
  { length: 165, yawDegrees: 3, pitchDegrees: -8.5 },
  { length: 205, yawDegrees: 8.5, pitchDegrees: 0.6 },
  { length: 194, yawDegrees: 13, pitchDegrees: 0.6 },
  { length: 154, yawDegrees: -4.5, pitchDegrees: -8.2 },
  { length: 165, yawDegrees: 1.5, pitchDegrees: -8.4 },
  { length: 220, yawDegrees: 11.5, pitchDegrees: 0.6 },
  { length: 175, yawDegrees: 2, pitchDegrees: -7.5 },
  { length: 145, yawDegrees: -4, pitchDegrees: -8.2 },
  { length: 160, yawDegrees: 4, pitchDegrees: -8.6 },
  { length: 220, yawDegrees: 7, pitchDegrees: 1.5 },
];

const smooth = (t) => t * t * t * (10 + t * (-15 + 6 * t));

/** Join the carrier road to a planar runway in unscaled rest-world coordinates. */
export function easeNomadApproach(source, scale, launch, sourceBank) {
  if (!launch) return { curve: source, bankAt: sourceBank };
  // The last three keys are the transition station, its outgoing tangent
  // guide and the physical lip. Anchor the join to the hull, not lap distance.
  const segments = source.points.length - 1;
  const join = segments - 2;
  const start = join / segments;
  const yaw = MathUtils.degToRad(launch.yawDegrees);
  const pitch = MathUtils.degToRad(launch.pitchDegrees);
  const direction = new Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
  const length = launch.length / scale;
  const lip = source.getPoint(1);
  const a = source.getPoint(start);
  const b = lip.clone().addScaledVector(direction, -length);
  const span = a.distanceTo(b);
  const da = source.getTangent(start).multiplyScalar(span);
  const db = direction.clone().multiplyScalar(span);
  const bank = Math.atan2(
    Math.sin(sourceBank(start)),
    Math.cos(sourceBank(start)),
  );
  // Keep the chord sampling density comparable on the old road, the join and
  // the straight. The track builder measures the actual arc after sampling.
  const prefix = source.getLengths(100 * segments)[join * 100];
  const total = prefix + span + length;
  const curve = new Curve();
  curve.getPoint = (fraction, target = new Vector3()) => {
    const d = fraction * total - prefix;
    if (d <= 0) return source.getPoint(start * (1 + d / prefix), target);
    if (d >= span)
      return target.copy(lip).addScaledVector(direction, d - span - length);
    // The quintic matches both headings and eases out lateral curvature,
    // so the outside lanes straighten along with the centreline.
    const t = d / span,
      u = 1 - t;
    target
      .copy(a)
      .lerp(b, smooth(t))
      .addScaledVector(da, t * u ** 3 * (1 + 3 * t))
      .addScaledVector(db, -u * t ** 3 * (1 + 3 * u));
    return target;
  };
  return {
    curve,
    bankAt(fraction) {
      const d = fraction * total - prefix;
      if (d <= 0) return sourceBank(start * (1 + d / prefix));
      return d >= span / 2 ? 0 : bank * (1 - smooth((2 * d) / span));
    },
  };
}
