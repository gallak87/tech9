// Factory 07's moving hardware, in the same metres and radians as rotor()
// in assets/ships/factory-07/build.py. Leave room reflections on the deck.
export const factoryBay = 'assets/ships/factory-07.webp';

// One dashed circle draws a whole set of matching arc segments.
function arcs(radius, width, start, span, color, count = 16) {
  const gap = (2 * Math.PI) / count - span;
  return `<circle r="${radius}" stroke="${color}" stroke-width="${width}"
    stroke-dasharray="${radius * span} ${radius * gap}" stroke-dashoffset="${-radius * start}"/>`;
}

function lamps(color, count) {
  const strip = (width, tint) => arcs(6.769, width, 0.005, 0.29, tint, count);
  return (
    strip(0.22, color + '12') +
    strip(0.12, color + '26') +
    strip(0.068, color + '54') +
    strip(0.042, color)
  );
}

// Project a 16 m square through the Blender pit lens. Each ring has its
// own working height above the well. CSS applies the spin before the lens.
function layer(z, detail) {
  const tilt = Math.atan(0.145);
  const h = 4.9 - z;
  const depth = 15 * Math.cos(tilt) + h * Math.sin(tilt);
  const down = h * Math.cos(tilt) - 15 * Math.sin(tilt);
  return `<svg class="garage-rotor" viewBox="-8 -8 16 16" fill="none"
    style="--scale:${16 / depth};--down:${down / depth};--incline:${Math.PI / 2 - tilt}rad">
    <g transform="scale(1 -1)">${detail}</g></svg>`;
}

const quadrants = (r, width, start, span, color) =>
  arcs(r, width, start, span, color, 4);

const clamps =
  arcs(7.35, 0.27, 0.001, 0.315, '#070910a8') +
  arcs(7.35, 0.24, 0, 0.31, '#363c49ab') +
  quadrants(7.35, 0.24, 0, 0.31, '#b91f13d9') +
  arcs(7.46, 0.012, 0, 0.31, '#d0c2ad54') +
  arcs(7.36, 0.26, 0.31, 0.042, '#9097a4aa');

const runningLights =
  lamps('#f2fbff', 16) +
  lamps('#ff3528', 4) +
  quadrants(6.769, 0.02, 0.005, 0.29, '#fff5ec');

const stripes = [0, 1, 2]
  .map((i) => quadrants(6.2625, 0.075, 0.82 + i * 0.038, 0.023, '#ede9deaa'))
  .join('');
const ticks = [0, 1, 2, 3, 4]
  .map((i) => {
    const width = i === 0 ? 0.11 : 0.055;
    return arcs(6.47 - width / 2, width, 0.026 + i * 0.04, 0.004, '#bcc3c97d');
  })
  .join('');
const markings =
  quadrants(6.2625, 0.075, 0.16, 0.64, '#c62515d6') +
  stripes +
  arcs(6.15, 0.82, 0, 0.003, '#090b1290') +
  ticks;

export const factoryRotor =
  layer(0.046, clamps) + layer(0.082, runningLights) + layer(0.095, markings);
