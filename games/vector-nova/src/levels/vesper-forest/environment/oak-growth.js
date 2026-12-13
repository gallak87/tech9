import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  bakeFoxfire,
  createBracketGeometry,
  createBracketMaterial,
  createWoodGeometry,
} from '@worldkit/environment/living-forest';
import { randomSource } from './terrain.js';

// Follow the outside edge of the cut. None of the strands is a second
// tunnel. Their ends turn back under the bark to keep the silhouette broken.
function portalLips(frame, sites, random, add) {
  const lip = [];
  const bins = 25;
  for (let i = 0; i < bins; i++) {
    const a = ((i / (bins - 1)) * 1.13 - 0.06) * Math.PI;
    const [first] = sites
      .filter((s) => Math.abs(s.angle - a) < 0.1 && s.radius > 25)
      .sort((x, y) => x.depth - y.depth);
    if (first) lip.push(first.point);
  }
  if (lip.length < bins - 2) throw new Error('Oak mouth contour missing');
  for (let j = 0; j < 4; j++) {
    const end = j === 0 ? lip.length : lip.length - Math.floor(random() * 8);
    const points = lip.slice((j % 3) * 3, end).map((p, i, list) => {
      const n = p.clone().sub(frame.position).normalize();
      const edge = i === 0 || i === list.length - 1;
      return p
        .clone()
        .addScaledVector(
          n,
          (edge ? 21 : 1) + j * 1.41 + Math.sin(i * 0.74 + j) * 1.65,
        )
        .addScaledVector(
          frame.tangent,
          edge ? 26 : -1.3 + Math.cos(i * 0.9 + j) * 2.2,
        );
    });
    add(
      createWoodGeometry(
        points,
        points.map((p, i) =>
          i === 0 || i === points.length - 1
            ? 0.1
            : j === 0
              ? 4.1 + Math.sin(i * 0.85) * 1.2
              : 1.25 + random() * 1.36,
        ),
        { segments: 54, sides: 13, seed: j + 19, fluting: 0.21 },
      ),
    );
  }
}

/** Sample the real shell after placement. No projection onto empty space,
 * no new collision surface and one merged draw per material. */
export function addOakGrowth({
  track,
  innerShell,
  routeClearance,
  group,
  wood,
  lifetime,
}) {
  const random = randomSource(6498);
  const frame = track.sample(track.landmarks.hollow.entry);
  const { position, normal } = innerShell.geometry.attributes;
  const sites = [],
    nearby = [];
  const xform = new T.Matrix3().getNormalMatrix(innerShell.matrixWorld);
  for (let i = 0; i < position.count; i++) {
    const point = new T.Vector3()
      .fromBufferAttribute(position, i)
      .applyMatrix4(innerShell.matrixWorld);
    const n = new T.Vector3()
      .fromBufferAttribute(normal, i)
      .applyMatrix3(xform)
      .normalize();
    const delta = point.clone().sub(frame.position);
    if (delta.lengthSq() < 75 * 75) {
      const x = delta.dot(frame.right),
        y = delta.dot(frame.up) - 10;
      nearby.push({
        point,
        radius: Math.hypot(x, y),
        angle: Math.atan2(y, x),
        depth: delta.dot(frame.tangent),
      });
    }
    if (Math.abs(n.y) < 0.53) sites.push({ point, normal: n });
  }
  const arcs = [],
    caps = [];
  const collect = (list, geometry) => {
    if (routeClearance.intersectsGeometry(geometry)) geometry.dispose();
    else {
      list.push(geometry);
      return true;
    }
    return false;
  };
  function merge(list, material, name) {
    if (!list.length) return;
    const mesh = new T.Mesh(lifetime.own(mergeGeometries(list)), material);
    mesh.name = name;
    mesh.receiveShadow = mesh.castShadow = material === wood;
    group.add(mesh);
  }
  try {
    portalLips(frame, nearby, random, (g) => collect(arcs, g));
    const occupied = [],
      lights = [];
    for (let i = 0; i < 118; i++) {
      const { point, normal } = sites[Math.floor(random() * sites.length)];
      if (occupied.some((p) => p.distanceToSquared(point) < 12 ** 2)) continue;
      occupied.push(point);
      const radius = 1.5 + random() ** 2 * 4.5;
      if (
        collect(
          caps,
          createBracketGeometry({ point, normal, radius, seed: 71 * i }),
        )
      )
        lights.push({ point, radius });
    }
    bakeFoxfire(innerShell, lights);
    merge(arcs, wood, 'Vesper / folded bark around the cut');
    merge(
      caps,
      lifetime.own(createBracketMaterial()),
      'Vesper / heartwood colonies',
    );
  } finally {
    for (const g of [...arcs, ...caps]) g.dispose();
  }
}
