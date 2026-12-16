import * as THREE from 'three';

// Preserve the original route and its station numbers outside the transfer.
// Each course fits the lip position and Bezier handles to the arc lengths
// available between the two existing road tangents and the straight decks.
export function transferPath(
  original,
  jump,
  {
    start,
    exit,
    end,
    yaw,
    pitch,
    anchor,
    radius,
    approachHandles,
    exitHandles,
  },
) {
  const { takeoff, landingStart, launchAlignment } = jump;
  const runway = takeoff - launchAlignment;
  const angle = THREE.MathUtils.degToRad(yaw);
  const incline = THREE.MathUtils.degToRad(pitch);
  const horizontal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const direction = horizontal
    .clone()
    .multiplyScalar(Math.cos(incline))
    .setY(Math.sin(incline));
  const normal = horizontal
    .multiplyScalar(-Math.sin(incline))
    .setY(Math.cos(incline));
  const lip = new THREE.Vector3(...anchor);

  // The reference line follows two opposing circular arcs across empty
  // space. Each metre remains an arc metre. In flight the hull follows
  // world gravity independently of this reference.
  const half = (landingStart - takeoff) / 2;
  const run = (s) => radius * Math.sin(s / radius);
  const drop = (s) => radius * (1 - Math.cos(s / radius));
  const catchPoint = lip
    .clone()
    .addScaledVector(direction, 2 * run(half))
    .addScaledVector(normal, -2 * drop(half));
  const startDeck = lip.clone().addScaledVector(direction, runway - takeoff);
  const endDeck = catchPoint
    .clone()
    .addScaledVector(direction, exit - landingStart);
  const tangent = (s) =>
    original(s + 0.5)
      .sub(original(s - 0.5))
      .normalize();
  const approach = new THREE.CubicBezierCurve3(
    original(start),
    original(start).addScaledVector(tangent(start), approachHandles[0]),
    startDeck.clone().addScaledVector(direction, -approachHandles[1]),
    startDeck,
  );
  const departure = new THREE.CubicBezierCurve3(
    endDeck,
    endDeck.clone().addScaledVector(direction, exitHandles[0]),
    original(end).addScaledVector(tangent(end), -exitHandles[1]),
    original(end),
  );
  approach.arcLengthDivisions = departure.arcLengthDivisions = 1200;
  return (s) => {
    if (s < start || s > end) return original(s);
    if (s < runway) return approach.getPointAt((s - start) / (runway - start));
    if (s <= takeoff)
      return lip.clone().addScaledVector(direction, s - takeoff);
    if (s < landingStart) {
      const first = s - takeoff <= half;
      const distance = first ? s - takeoff : s - landingStart;
      return (first ? lip : catchPoint)
        .clone()
        .addScaledVector(direction, run(distance))
        .addScaledVector(normal, (first ? -1 : 1) * drop(distance));
    }
    if (s <= exit)
      return catchPoint.clone().addScaledVector(direction, s - landingStart);
    return departure.getPointAt((s - exit) / (end - exit));
  };
}
