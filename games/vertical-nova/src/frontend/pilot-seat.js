// The exterior models have reclined buckets and lower roofs than the
// first-person camera. Measure the eye and steering spindle in hull metres.
const seating = {
  //          scale, eye Y, eye Z, grip Y, grip Z
  kestrel: [0.97, 0.76, -0.165, 0.55, 0.389],
  shrike: [0.92, 0.663, -0.11, 0.5, 0.403],
  bastion: [0.9, 0.66, -0.145, 0.515, 0.368],
  needle: [0.96, 0.78, -0.17, 0.59, 0.379],
};

export function pilotSeat(id) {
  const [scale, y, z, gripY, gripZ] = seating[id];
  return { scale, y, z, gripY, gripZ };
}
