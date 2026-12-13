import * as T from 'three';
import { bindConvoyPart } from './convoy-finish.js';
import { bindConvoyHull } from './convoy-hull.js';

// These panels mount to the carrier's stern pad and crosshead datums. Work
// lights share the painted plate draw, but retain their own light in shade.
export function createConvoyPortalMaterial({ finish } = {}) {
  const material = new T.MeshStandardMaterial({
    name: 'Industrial / loading door hardware',
    vertexColors: true,
    roughness: 0.59,
    metalness: 0.42,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float lamp; varying float vLamp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLamp=lamp;',
      );
    shader.fragmentShader =
      'varying float vLamp;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vLamp*vColor.rgb;',
      );
  };
  if (finish) {
    bindConvoyPart(material, finish, 'dark');
    bindConvoyHull(material, 'armour');
  }
  return material;
}

const serial = [
  'abcdef',
  'bc',
  'abged',
  'abgcd',
  'fgbc',
  'afgcd',
  'afgcde',
  'abc',
  'abcdefg',
  'abcdfg',
];
// Facing into the hall along +Z, screen right is local -X.
const strokes = [
  [0, 1.52],
  [-0.98, 0.76],
  [-0.98, -0.76],
  [0, -1.52],
  [0.98, -0.76],
  [0.98, 0.76],
  [0, 0],
];
const enamel = '#e2d6bd',
  steel = '#66655f',
  graphite = '#232a31',
  amber = '#ffc067';
const soffits = [-302, -202, -102, -2, 98, 198, 298];
const channelX = [-43, 39];
const livery = {
  freight: '#b04b26',
  lift: '#d69532',
  express: '#466377',
  gallery: '#b9b7a2',
};
export function createConvoyPortalGeometry({ bay, role }) {
  if (
    !Number.isInteger(bay) ||
    bay < 1 ||
    bay > 99 ||
    !Object.hasOwn(livery, role)
  )
    throw new RangeError('Specify a loading bay (1–99) and carrier role');
  const paint = livery[role];
  const gallery = role === 'gallery';
  const indices = [],
    position = [],
    normal = [],
    color = [],
    lamp = [];
  const unit = new T.BoxGeometry(),
    p = new T.Vector3(),
    c = new T.Color();
  function panel(x, y, z, w, h, d, tint, light = 0, slope = 0) {
    const base = lamp.length;
    c.set(tint);
    for (const idx of unit.index.array) indices.push(base + idx);
    for (let i = 0; i < unit.attributes.position.count; i++) {
      p.fromBufferAttribute(unit.attributes.position, i);
      position.push(x + w * p.x + slope * p.y, y + h * p.y, z + d * p.z);
      p.fromBufferAttribute(unit.attributes.normal, i);
      p.y -= (p.x * slope) / h;
      p.normalize();
      normal.push(p.x, p.y, p.z);
      color.push(c.r, c.g, c.b);
      lamp.push(light);
    }
  }
  panel(0, 127.1, -371.8, 17, 5.45, 2.4, graphite);
  for (const [i, n] of [...String(bay).padStart(2, '0')].entries()) {
    for (const stroke of serial[n]) {
      const [x, y] = strokes[stroke.charCodeAt(0) - 97];
      panel(
        (0.5 - i) * 4.02 + x * 1.22,
        127.1 + y * 1.22,
        -373.17,
        x ? 0.62 : 2.27,
        x ? 1.65 : 0.6,
        0.38,
        enamel,
        1.06,
      );
    }
  }
  for (const s of [-1, 1]) {
    // Recessed shutter stack between pad bolts and the outer chamfer.
    panel(s * 73.4, 90.5, -375.6, 11.6, 24, 2.6, steel);
    panel(s * 73.4, 90.5, -377, 10.2, 22.7, 0.8, graphite);
    for (let k = 0; k < 9; k++)
      panel(s * 73.4, 82.5 + k * 2, -377.65, 9.4, 0.71, 1.12, paint);
    for (const y of [80.1, 100.8])
      panel(s * 73.4, y, -377.5, 8, 0.83, 0.42, amber, 2.7);
    // Upper gantry and the two guide rails are built from replaceable lengths.
    panel(s * 32, 127.1, -371.72, 46, 5.3, 2.2, paint);
    panel(s * 28, 127.1, -372.98, 35, 2.5, 0.8, graphite);
    const bars = role === 'express' ? 3 : role === 'lift' || gallery ? 1 : 2;
    for (let k = 0; k < bars; k++) {
      panel(
        s * (27 + (k - (bars - 1) * 0.5) * 11),
        127.1,
        -373.42,
        gallery ? 27 : 9.9,
        1.18,
        0.22,
        role === 'express' || gallery ? enamel : amber,
        2.9,
      );
    }
    for (let j = 0; j < 3; j++)
      panel(
        s * (47.8 + j * 2.7),
        127.1,
        -372.83,
        1.26,
        4.5,
        0.4,
        graphite,
        0,
        s * 1.65,
      );
    if (gallery) {
      // Full-height twin latch bars and a continuous ivory headlight pick
      // the final enclosed receiver out of the orange freight procession.
      for (const x of [58.35, 60.7]) {
        panel(s * x, 90, -376, 2, 60, 3.7, graphite);
        for (const y of [71, 90, 109])
          panel(s * x, y, -378, 1, 16, 0.52, enamel, 2.18);
      }
    } else
      for (const y of [63, 87, 110]) {
        const height = role === 'lift' ? 14 : role === 'freight' ? 9 : 6;
        panel(s * 59.4, y, -375.4, 3.1, height + 1.6, 2.7, graphite);
        panel(s * 59.4, y, -377, 2.45, height, 0.9, paint);
        panel(s * 59.4, y, -377.53, 1.05, height - 0.93, 0.2, amber, 3.1);
        panel(s * 64, y + 1.7, -376.03, 5.9, 2.6, 0.28, paint);
      }
    for (const z of soffits) {
      const x = channelX[s < 0 ? 0 : 1];
      const len = role === 'express' ? 49 : role === 'lift' ? 22 : 32;
      panel(x, 125.43, z, 6.2, 1.65, len + 6, graphite);
      for (const a of [-1, 1]) {
        panel(
          x + a * 1.45,
          124.51,
          z,
          1.2,
          0.29,
          len,
          role === 'express' || gallery ? enamel : amber,
          2.35,
        );
      }
    }
  }
  unit.dispose();
  const g = new T.BufferGeometry();
  for (const [name, data, size] of [
    ['position', position, 3],
    ['normal', normal, 3],
    ['color', color, 3],
    ['lamp', lamp, 1],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.setAttribute('industrialCoord', g.attributes.position);
  g.setIndex(indices);
  return g;
}

// The steel and lights move as one. Bake the broad, diffuse contribution
// in hull space once instead of evaluating every luminaire per fragment.
export function bakeConvoyWorkLights(geometry, carrierMatrix, role) {
  const inverse = carrierMatrix.clone().invert();
  const p = new T.Vector3();
  const { position } = geometry.attributes;
  const light = new T.Uint8BufferAttribute(position.count * 3, 3, true);
  const cool = role === 'express' || role === 'gallery';
  if (role)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(inverse);
      if (p.y > 122 || Math.abs(p.x) > 62 || Math.abs(p.z) > 380) continue;
      const enclosure =
        (1 - T.MathUtils.smoothstep(Math.abs(p.x), 42, 62)) *
        (1 - T.MathUtils.smoothstep(p.y, 85, 122));
      let exposure = 0;
      for (const z of soffits) {
        const dz = Math.abs(p.z - z);
        if (dz > 62) continue;
        for (const x of channelX) {
          const distance = ((x - p.x) / 57) ** 2 + (dz / (cool ? 62 : 47)) ** 2;
          exposure += Math.max(0, 1 - distance) ** 2;
        }
      }
      const k = exposure * enclosure;
      light.setXYZ(
        i,
        k * 0.44,
        k * (cool ? 0.402 : 0.286),
        k * (cool ? 0.34 : 0.082),
      );
    }
  geometry.setAttribute('workLight', light);
}
