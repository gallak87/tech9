import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const reach = 8;
const upright = new T.Vector3(0, 1, 0);
const reversal = new T.Quaternion().setFromAxisAngle(upright, Math.PI);
const sectors = 12;
const bands = 5;
const pleats = 3;

// One mast, swivel, stay and mouth hoop, instanced on the upwind guardrail.
// Local +X points downwind. The outrigger keeps even the tail outside the lane.
function mast() {
  const pieces = [];
  const iron = '#4c3d37',
    steel = '#b7b9af',
    orange = '#ee6420';
  function add(g, color) {
    const n = g.attributes.position.count;
    const colors = new T.BufferAttribute(new Float32Array(n * 3), 3);
    const { r, g: green, b } = new T.Color(color);
    for (let i = 0; i < n; i++) colors.setXYZ(i, r, green, b);
    pieces.push(g.setAttribute('color', colors));
  }
  function beam(start, end, r, color) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end);
    const dir = b.clone().sub(a);
    const g = new T.CylinderGeometry(r, r, dir.length(), 8);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(upright, dir.normalize()),
    );
    const p = a.lerp(b, 0.5);
    add(g.translate(p.x, p.y, p.z), color);
  }
  add(
    new T.BoxGeometry(reach - 0.25, 0.56, 0.7).translate(
      reach / 2 - 0.22,
      -0.28,
      0,
    ),
    iron,
  );
  beam([0, -0.38, 0], [0, 7.31, 0], 0.16, steel);
  beam([0, 2.46, 0], [reach - 0.72, 0.05, 0], 0.14, iron);
  beam([0, 0, 0], [0, 1.32, 0], 0.32, orange);
  beam([0, 6.7, 0], [0, 7.24, 0], 0.24, iron);
  for (const sign of [-1, 1]) {
    beam([0, 7, 0], [1.16, 7 + sign * 1.05, 0], 0.045, steel);
    beam([0, 7, 0], [1.16, 7, sign * 1.05], 0.045, steel);
  }
  add(
    new T.TorusGeometry(1.05, 0.075, 5, sectors)
      .rotateY(Math.PI / 2)
      .translate(1.16, 7, 0),
    iron,
  );
  const merged = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  return merged;
}

function placements(track) {
  const mounts = [];
  for (const { peak, warning, start, end } of track.gusts) {
    const sign = Math.sign(peak);
    function mount(station) {
      const { position, right, quaternion } = track.sample(station);
      position.addScaledVector(right, -sign * (track.width / 2 + reach));
      if (sign < 0) quaternion.multiply(reversal);
      mounts.push({
        position,
        quaternion,
        phase: station * 0.06,
        speed: 6 + Math.abs(peak) * 0.13,
      });
    }
    mount(warning);
    for (let s = start; s <= end; s += 120) mount(s);
  }
  return mounts;
}

function fabric(mounts) {
  // Duplicate only the rings on either side of a colour seam. All fabric
  // shares one streamed position buffer and one draw submission.
  const strips = mounts.length * bands;
  const n = strips * (pleats + 1) * sectors;
  const xyz = new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const normal = new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const colors = new T.BufferAttribute(new Float32Array(3 * n), 3);
  const indices = [];
  for (let i = 0; i < strips; i++) {
    const tint = new T.Color(
      (i % bands) % 2 ? '#fff2cd' : '#ff520c',
    ).multiplyScalar(1.52);
    const offset = i * (pleats + 1) * sectors;
    for (let j = 0; j <= pleats; j++)
      for (let k = 0; k < sectors; k++) {
        const a = offset + j * sectors + k,
          b = offset + j * sectors + ((k + 1) % sectors);
        colors.setXYZ(a, tint.r, tint.g, tint.b);
        if (j < pleats)
          indices.push(a, b, a + sectors, b, b + sectors, a + sectors);
      }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', colors);
  const ring = Array.from({ length: sectors }, (_, i) => {
    const a = (i * 2 * Math.PI) / sectors;
    return { y: Math.cos(a), z: Math.sin(a), crease: Math.sin(3 * a) };
  });
  const p = new T.Vector3();
  let previous;
  function update(seconds) {
    if (previous === seconds) return;
    previous = seconds;
    let vertex = 0;
    for (const { position, quaternion, phase, speed } of mounts) {
      const time = seconds * speed + phase;
      for (let i = 0; i < bands; i++)
        for (let j = 0; j <= pleats; j++) {
          const u = (i * pleats + j) / (bands * pleats);
          const ripple = time - 9 * u;
          const r = 1.05 - 0.68 * u;
          const height =
            7 +
            u * (0.21 * Math.sin(ripple) - 0.37 + 0.16 * Math.cos(time * 0.43));
          const drift =
            u * (0.37 * Math.sin(ripple * 0.67) + 0.42 * Math.sin(time * 0.32));
          const fold = u * 0.053 * Math.sin(ripple * 1.8);
          for (const { y, z, crease } of ring) {
            const width = r + crease * fold;
            p.set(1.16 + 6.15 * u, height + y * width, drift + z * width)
              .applyQuaternion(quaternion)
              .add(position);
            xyz.setXYZ(vertex, p.x, p.y, p.z);
            p.set(0.11 + fold * crease, y, z)
              .normalize()
              .applyQuaternion(quaternion);
            normal.setXYZ(vertex++, p.x, p.y, p.z);
          }
        }
    }
    xyz.needsUpdate = normal.needsUpdate = true;
  }
  update(0);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 2;
  return { geometry, update };
}

export function createWindsocks({ track, settings = {}, shape = false }) {
  const group = new T.Group();
  group.name = 'Tornado Alley / crosswind warnings';
  if (shape) return { group, update() {}, dispose() {} };
  const mounts = placements(track);
  const steel = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.59,
    metalness: 0.35,
  });
  const masts = new T.InstancedMesh(mast(), steel, mounts.length);
  masts.name = 'Tornado Alley / crosswind outriggers';
  const matrix = new T.Matrix4();
  mounts.forEach(({ position, quaternion }, i) => {
    masts.setMatrixAt(
      i,
      matrix.makeRotationFromQuaternion(quaternion).setPosition(position),
    );
  });
  const cloth = fabric(mounts);
  const nylon = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.94,
    emissive: '#942709',
    emissiveIntensity: 0.37,
  });
  const socks = new T.Mesh(cloth.geometry, nylon);
  socks.name = 'Tornado Alley / striped windsocks';
  group.add(masts, socks);
  return {
    group,
    update({ time = 0, reducedMotion = settings.reducedMotion } = {}) {
      cloth.update(reducedMotion ? 0 : time);
    },
    dispose() {
      masts.dispose();
      masts.geometry.dispose();
      cloth.geometry.dispose();
      steel.dispose();
      nylon.dispose();
      group.clear();
    },
  };
}
