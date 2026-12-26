import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

// Each shoulder describes its own helix. Keep the frame orthogonal and
// measure distance along that helix during a full or partial inversion.
export function bankedCircuit({ points, length }, width, useSurface) {
  const last = points.length - 1;
  const before = (i) => points[i === 0 ? last - 1 : i - 1];
  const after = (i) => points[i === last ? 1 : i + 1];
  const lateralAxis = (t, bank) =>
    new Vector3(t.z, 0, -t.x).normalize().applyAxisAngle(t, bank);
  points.forEach((p, i) => {
    p.tangent = new Vector3()
      .subVectors(after(i).position, before(i).position)
      .normalize();
    p.right = lateralAxis(p.tangent, p.roll);
  });
  points.forEach((p, i) => {
    const ds = after(i).distance - before(i).distance;
    p.change = new Vector3()
      .subVectors(after(i).right, before(i).right)
      .divideScalar(ds > 0 ? ds : ds + length);
  });
  const matrix = new Matrix4();
  const wrap = (d) =>
    d >= 0 && d < length ? d : MathUtils.euclideanModulo(d, length);
  function at(s, lateral) {
    let i = 0,
      j = last;
    while (i + 1 < j) {
      const k = (i + j) >> 1;
      if (points[k].distance > s) j = k;
      else i = k;
    }
    const a = points[i],
      b = points[j],
      t = (s - a.distance) / (b.distance - a.distance);
    const position = a.position.clone().lerp(b.position, t);
    const tangent = a.tangent.clone().lerp(b.tangent, t).normalize();
    const roll = MathUtils.lerp(a.roll, b.roll, t);
    const right = lateralAxis(tangent, roll);
    const change = a.change.clone().lerp(b.change, t);
    let longitudinalMetric = 1;
    if (lateral !== undefined) {
      position.addScaledVector(right, lateral);
      change.addScaledVector(right, -change.dot(right));
      tangent.addScaledVector(change, lateral);
      longitudinalMetric = tangent.length();
      tangent.normalize();
    }
    const up = new Vector3().crossVectors(tangent, right).normalize();
    const frame = {
      position,
      tangent,
      right,
      up,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      quaternion: new Quaternion().setFromRotationMatrix(
        matrix.makeBasis(right, up, tangent),
      ),
      curvature: -tangent.dot(change) / longitudinalMetric,
    };
    if (lateral === undefined) return frame;
    return {
      ...frame,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      bounds: {
        min: -width / 2,
        max: width / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  return {
    wrap,
    sample: (d) => at(wrap(d)),
    sampleSurface(d, lateral = 0) {
      const s = wrap(d);
      if (useSurface(s)) return at(s, lateral);
      return null;
    },
  };
}
