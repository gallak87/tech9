import * as T from 'three';
import {
  bindWorksDeck,
  createIndustrialFinish,
  createWorksRailLamp,
} from '@worldkit/environment/industrial';
import { sweepGeometry } from '../../../track/geometry.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';

// Bake the three swept traffic paths, oxide at the drains, coolant near
// the induction works and pools of light under the actual recessed lamps.
function dressBed(geometry, track, pitch) {
  const coord = geometry.attributes.roadCoord;
  const values = new Uint8Array(coord.count * 4);
  const falloff = (x) => Math.exp(-x * x);
  for (let i = 0; i < coord.count; i++) {
    const d = coord.getX(i),
      x = Math.abs(coord.getY(i)),
      edge = track.width / 2 - x;
    const shoulder = T.MathUtils.smoothstep(x, 13, 21);
    const cooling = falloff((d / track.length - 0.642) / 0.038);
    const path = falloff(Math.min(x, Math.abs(x - track.width / 3)) / 3.4);
    const glow = falloff(((d % pitch) - pitch / 2) / 5.4) * falloff(edge / 5.9);
    values.set(
      [
        (0.36 + 0.46 * path - 0.2 * shoulder) * 255,
        (0.09 + 0.54 * shoulder + 0.11 * (1 - path)) * 255,
        cooling * (0.33 + 0.35 * shoulder) * 255,
        glow * 255,
      ],
      i * 4,
    );
  }
  geometry.setAttribute(
    'processFinish',
    new T.Uint8BufferAttribute(values, 4, true),
  );
}

export function createDispatchRoad({ track, view }) {
  const group = new T.Group();
  group.name = 'Dispatch / rolled steel haul road';
  // A satin anti-slip bed keeps the luminous marks distinct where the
  // sky sweeps across the attack plates on the bank reversal.
  group.userData.finishDevice = (_device, { dark }) => {
    if (dark) {
      dark.roughness = 0.78;
      dark.metalness = 0.25;
    }
  };
  const finish = createIndustrialFinish(view?.renderer, { maxAnisotropy: 4 });
  const steel = new T.MeshStandardMaterial({
    name: 'Dispatch / graphite working sheet',
    color: '#79858d',
    roughness: 0.57,
    metalness: 0.56,
  });
  const crown = new T.MeshStandardMaterial({
    name: 'Dispatch / folded keeper',
    color: '#bcad8d',
  });
  const dark = new T.MeshStandardMaterial({
    color: '#364047',
    roughness: 0.55,
    metalness: 0.45,
  });
  const fixture = new T.MeshStandardMaterial({
    color: '#ffeac0',
    emissive: '#ffb353',
    emissiveIntensity: 2.16,
  });
  const clamp = new T.MeshStandardMaterial({
    color: '#a99981',
    roughness: 0.36,
    metalness: 0.65,
  });
  const red = new T.MeshStandardMaterial({
    emissive: '#ff2312',
    emissiveIntensity: 1.55,
    color: '#a33425',
  });
  const width = track.width / 2;
  bindWorksDeck(steel, finish, { halfWidth: width, haulLanes: true });
  bindWorksDeck(crown, finish, { rim: true });
  finish.bind(dark, 'dark');
  const lamps = Math.round(track.length / 28),
    pitch = track.length / lamps;
  function sweep(name, section, material, options = {}) {
    const geometry = sweepGeometry(track, section, { step: 4, ...options });
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const deck = sweep(
    'Dispatch / three-lane working bed',
    [
      [-width, 0],
      [width, 0],
    ],
    steel,
    { transverseStep: 2.75 },
  );
  dressBed(deck.geometry, track, pitch);
  deck.userData.roadSurface = true;
  sweep(
    'Dispatch / closed carrier',
    [
      [width + 1, 0],
      [width, -4.4],
      [-width, -4.4],
      [-width - 1, 0],
    ],
    dark,
  );
  for (const side of [-1, 1]) {
    // Cross section always runs from the inside seat up and over the
    // shoulder. Reverse traversal on the left to retain outward normals.
    const profile = [
      [width - 0.27, -0.16],
      [width - 0.19, 0.24],
      [width - 0.19, 1.34],
      [width - 0.06, 1.71],
      [width + 0.97, 1.71],
      [width + 1, -0.1],
    ];
    let length = 0;
    const path = profile.map(([x, y], i) => {
      if (i) length += Math.hypot(x - profile[i - 1][0], y - profile[i - 1][1]);
      return [side * x, y, length];
    });
    if (side < 0) path.reverse();
    const rim = sweep(
      'Dispatch / folded safety rail',
      path.map(([x, y]) => [x, y]),
      crown,
    );
    const { roadCoord } = rim.geometry.attributes;
    const rows = rim.geometry.userData.sweep.rows;
    for (let i = 0; i < roadCoord.count; i++) {
      const section = Math.floor(i / (2 * rows)) + (i % 2);
      roadCoord.setY(i, path[section][2]);
    }
  }
  const placement = new T.Object3D();
  function fixtures(
    name,
    geometry,
    material,
    count,
    distance,
    offset,
    height = 0,
  ) {
    const mesh = new T.InstancedMesh(geometry, material, count * 2);
    mesh.name = name;
    group.add(mesh);
    for (let i = 0; i < count; i++) {
      const f = track.sample(distance(i));
      for (const side of [-1, 1]) {
        placement.position
          .copy(f.position)
          .addScaledVector(f.right, offset * side)
          .addScaledVector(f.up, height);
        placement.quaternion.copy(f.quaternion);
        if (side < 0) placement.rotateY(Math.PI);
        placement.updateMatrix();
        mesh.setMatrixAt(2 * i + (side > 0 ? 1 : 0), placement.matrix);
      }
    }
  }
  const byKind = { dark, steel: clamp, fixture };
  for (const { kind, geometry } of createWorksRailLamp())
    fixtures(
      'Dispatch / rail ' + kind,
      geometry,
      byKind[kind],
      lamps,
      (i) => (i + 0.5) * pitch,
      width - 0.19,
    );
  const gates = track.districtMarkers;
  const gateAt = (i) => gates[i];
  fixtures(
    'Dispatch / signal pedestal',
    new T.BoxGeometry(0.69, 3.38, 1.46),
    dark,
    gates.length,
    gateAt,
    width + 0.54,
    2.55,
  );
  fixtures(
    'Dispatch / district marker',
    new T.BoxGeometry(0.54, 1.11, 1.25),
    red,
    gates.length,
    gateAt,
    width + 0.54,
    4.74,
  );
  fadeSunShadowEdges(group);
  const materials = [steel, crown, dark, fixture, clamp, red];
  let disposed = false;
  return {
    group,
    finish,
    ready: finish.ready,
    ownedTextures: finish.ownedTextures,
    setReflection(texture) {
      for (const m of materials) {
        m.envMap = texture;
        m.envMapIntensity = m === steel ? 0.59 : 0.53;
        m.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of group.children) {
        if (mesh.isInstancedMesh) mesh.dispose();
        mesh.geometry.dispose();
      }
      materials.forEach((m) => m.dispose());
      finish.dispose();
      group.clear();
    },
  };
}
