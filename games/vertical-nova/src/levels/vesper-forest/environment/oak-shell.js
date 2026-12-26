import * as T from 'three';

// Angular bearings of the tallest living forks. The split toward the lake
// is deliberately low so the landing is visible long before the pilot exits.
export const leaders = [
  // bearing, rise above fork, outward reach, lean
  [0.51, 194, 188, 0.07],
  [1.46, 300, 215, 0.28],
  [2.22, 119, 262, -0.07],
  [2.91, 350, 109, -0.27],
  [3.73, 236, 170, 0.13],
  [4.61, 132, 146, 0.12],
  [5.52, 223, 175, -0.23],
];

const { cos, sin, PI } = Math;
const { lerp, smoothstep } = T.MathUtils;
const slices = 288;
const levels = 24;

// The entrance opens at the foot of the oak and the exit at its crown.
// Projecting the real approach across the *entire* wall thickness lets the
// grain rise around both portals without cutting a flat-edged boolean hole.
function openings(track, center) {
  const { spiralStart, spiralEnd, exit } = track.landmarks.hollow;
  const cuts = [];
  for (let s = 0; s < exit + 480; s += 9) {
    if (s > spiralStart && s < spiralEnd) continue;
    const p = track.sample(s).position.clone().sub(center);
    const r = Math.hypot(p.x, p.z);
    if (r > 715 || r < 404) continue;
    cuts.push({ p, entering: s < spiralStart });
  }
  return (a) => {
    let bottom = -150;
    let top = 514 + 44 * sin(4 * a + 0.1) + 23 * sin(13 * a + 1.6);
    for (const [bearing, rise] of leaders)
      top += (92 + rise * 0.26) * Math.exp((cos(a - bearing) - 1) * 51);
    for (const { p, entering } of cuts) {
      if (p.x * cos(a) + p.z * sin(a) < 340) continue;
      const d = Math.abs(p.x * sin(a) - p.z * cos(a));
      if (entering)
        bottom = Math.max(
          bottom,
          lerp(p.y + 115 + 22 * cos(a * 18), -150, smoothstep(d, 34, 123)),
        );
      else
        top = Math.min(
          top,
          lerp(p.y - 136 + 29 * sin(a * 14), 820, smoothstep(d, 92, 203)),
        );
    }
    return { bottom, top };
  };
}

function rings(a, y) {
  const h = y / 665;
  const grain = a + 0.12 * h + 0.025 * sin(y * 0.012 + a * 3);
  const plate = (0.5 + 0.5 * cos(11 * grain + sin(3 * a))) ** 2;
  const ribs = sin(24 * grain + 2 * sin(5 * a)) + 0.6 * sin(39 * grain);
  const fold = 17 * sin(a * 4 + 3 * h) + 9 * sin(a * 8 - 2 * h) + 6 * ribs;
  const flare = 1 - smoothstep(y, -40, 292);
  const inside = 486 + fold + 18 * plate - 12 * sin(a * 7 - h * 2);
  const outside = 568 + fold + 33 * plate + (63 * plate + 19) * flare - 37 * h;
  return { inside, outside, plate, ribs };
}

// Close both lips with the exposed end grain carried over into the hollow.
// Adjacent samples share vertices in each skin. The angular seam duplicates
// the UV endpoint so the grain never stretches across the full texture.
function skin(columns, exterior) {
  const positions = [],
    uvs = [],
    colors = [],
    indices = [];
  const rows = exterior ? levels : levels + 8;
  columns.forEach(({ a, bottom, top }, i) => {
    for (let j = 0; j <= rows; j++) {
      const t = (j - (exterior ? 0 : 4)) / levels;
      const u = T.MathUtils.clamp(t, 0, 1);
      const y = lerp(bottom, top, u);
      const { inside, outside, plate, ribs } = rings(a, y);
      const lip = exterior ? 1 : Math.abs(t - u) * levels * 0.25;
      const r = lerp(inside, outside, lip);
      const roll = exterior ? 0 : sin(PI * lip) * (t < 0 ? -14 : 14);
      positions.push(r * cos(a), y + roll, r * sin(a));
      const tile = exterior ? 6.5 : 34;
      const circumference = Math.round((2 * PI * 525) / tile);
      uvs.push(
        (i / slices) * circumference + sin(a * 11 + y * 0.008) * 0.15,
        (y + (t < 0 ? -1 : 1) * (r - inside)) / tile,
      );
      const light =
        (0.73 + plate * 0.3 + ribs * 0.12) *
        (0.54 + smoothstep(y, -25, 350) * 0.46);
      colors.push(light, light * (exterior ? 1 : 0.86), light * 0.81);
      if (i === slices || j === rows) continue;
      const v = i * (rows + 1) + j;
      const next = v + rows + 1;
      if (exterior) indices.push(v, v + 1, next, next, v + 1, next + 1);
      else indices.push(v, next, v + 1, next, next + 1, v + 1);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addOakShell({
  track,
  center,
  oak,
  ancientBark,
  inner,
  lifetime,
}) {
  const edges = openings(track, center);
  const columns = Array.from({ length: slices + 1 }, (_, i) => {
    const a = (2 * PI * i) / slices;
    return { a, ...edges(a) };
  });
  function add(exterior, material, name) {
    const mesh = new T.Mesh(lifetime.own(skin(columns, exterior)), material);
    mesh.name = name;
    mesh.position.copy(center);
    mesh.castShadow = mesh.receiveShadow = true;
    oak.add(mesh);
    mesh.updateWorldMatrix(true, false);
    return mesh;
  }
  add(true, ancientBark, 'AncientOak_Bark');
  const wall = add(false, inner, 'AncientOak_Heartwood');
  return { wall, edges, rings };
}
