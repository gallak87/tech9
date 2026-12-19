// Coordinate-stable variation, independent of generation order.
export function cometVariation(n) {
  const value = Math.sin(n * 143.235 + 71.9) * 28365.57;
  return value - Math.floor(value);
}
