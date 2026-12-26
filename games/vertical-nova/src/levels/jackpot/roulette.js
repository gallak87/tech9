// Local metres in the 228 m drum. The two running rails sit just above
// the brass dividers, with their crests tangent to the ivory sphere.
export const ballRadius = 10.5;
export const orbit = 98.5;
const centerHeight = 8.7;
export const rails = [97.65, 102.65].map((radius) => ({
  radius,
  height: centerHeight - Math.sqrt(ballRadius ** 2 - (radius - orbit) ** 2),
}));
export const pockets = 37;
const turn = 2 * Math.PI;
const pass = 135;
const passAngle = -Math.PI / 2 + pass / 136;

// The ship rounds the drum on a 136 m arc. Three complete ball orbits per
// lap put the two abreast just beyond drum three, even after a slow start.
// Keep the angle unwrapped so the same calculation works across the line.
export function roulettePose(track, distance, time, still) {
  const travel = still ? 0 : distance - track.landmarks.roulette - pass;
  const angle = passAngle + (travel / track.length) * 3 * turn;
  const rotor = still ? 0 : -0.139 * time;
  return {
    rotor,
    angle,
    x: orbit * Math.sin(angle),
    y: centerHeight,
    z: orbit * Math.cos(angle),
    pocket: Math.floor(((angle - rotor) * pockets) / turn),
  };
}
