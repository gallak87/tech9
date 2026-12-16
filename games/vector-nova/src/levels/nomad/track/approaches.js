import { Curve, MathUtils, Vector3 } from 'three';

// In departure order. Lengths are playable metres. The two cubic grades
// spread the pitch change out over the low-clearance roof and crane hall.
export const NOMAD_LAUNCHES = [
  { length: 210, yawDegrees: 0, pitchDegrees: -8.2 },
  { cubicGrade: true, length: 120, yawDegrees: 13, pitchDegrees: 4 },
  { straightCatch: true, length: 120, yawDegrees: 18.5, pitchDegrees: 2 },
  { length: 155, yawDegrees: 0, pitchDegrees: -7.1 },
  { length: 165, yawDegrees: 0, pitchDegrees: -6.65 },
  { length: 232, yawDegrees: 13.5, pitchDegrees: 5.5 },
  { length: 245, yawDegrees: 0, pitchDegrees: -7.55 },
  { length: 90, yawDegrees: 0, pitchDegrees: -4.15 },
  { cubicGrade: true, length: 92, yawDegrees: 0, pitchDegrees: -4.15 },
  { length: 120, yawDegrees: 14.5, pitchDegrees: 0.5 },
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
  const bank = sourceBank(start);
  // High Balcony also catches fast flyers from Shoulder Ascent. Leave the
  // landing lane straight until a single smooth turn into the launch heading.
  // Integrating smoothstep gives half the final slope on average.
  const turnLength = launch.straightCatch
    ? (2 * (b.x - a.x)) / Math.tan(yaw)
    : 0;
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
    if (launch.cubicGrade)
      target.y =
        a.y + (b.y - a.y) * t * t * (3 - 2 * t) + t * u * (da.y * u - db.y * t);
    if (turnLength) {
      const turn = Math.max(0, 1 + (target.z - b.z) / turnLength);
      target.x = a.x + (b.x - a.x) * turn ** 3 * (2 - turn);
    }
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
