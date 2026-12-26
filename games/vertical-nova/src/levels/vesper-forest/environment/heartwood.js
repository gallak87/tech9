import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  bakeFoxfire,
  createBracketGeometry,
  createBracketMaterial,
  createWoodGeometry,
} from '@worldkit/environment/living-forest';
import { addButtresses, addCrown, addLakeGroves } from './oak-growth.js';
import { addOakShell } from './oak-shell.js';
import { randomSource } from './terrain.js';

const UP = new T.Vector3(0, 1, 0);

// A whole forest's bounding box would remain visible inside the hollow.
// Keep the sunward trees needed by the local shadow map, even behind the
// camera. Repack only when a bearing actually enters or leaves the set.
function configureForest(layers) {
  const frustum = new T.Frustum();
  const clip = new T.Matrix4();
  const direction = new T.Vector3(0.76, 0.52, 0.42).normalize();
  const toSun = new T.Line3();
  const nearest = new T.Vector3();
  return (camera, quality) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    toSun.start.copy(camera.position);
    toSun.end.copy(toSun.start).addScaledVector(direction, 700);
    for (const { wood, leaves, items, visible } of layers) {
      let n = 0;
      let changed = false;
      for (const item of items) {
        const { bounds } = item;
        if (!frustum.intersectsSphere(bounds)) {
          if (quality === 'low') continue;
          toSun.closestPointToPoint(bounds.center, true, nearest);
          if (
            nearest.distanceToSquared(bounds.center) >
            (bounds.radius + 243) ** 2
          )
            continue;
        }
        if (visible[n] !== item) {
          wood.setMatrixAt(n, item.matrix);
          leaves.setMatrixAt(n, item.matrix);
          leaves.setColorAt(n, item.color);
          visible[n] = item;
          changed = true;
        }
        n++;
      }
      wood.count = leaves.count = n;
      if (changed) {
        wood.instanceMatrix.needsUpdate =
          leaves.instanceMatrix.needsUpdate = true;
        leaves.instanceColor.needsUpdate = true;
      }
    }
  };
}

function shadeSocket(geometry, center, radius, heightScale = 1) {
  const { position, color } = geometry.attributes;
  const v = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).sub(center);
    v.y *= heightScale;
    const d = v.lengthSq();
    if (d >= radius ** 2) continue;
    const shade = 0.18 + 0.82 * T.MathUtils.smoothstep(d, 0, radius ** 2);
    color.setXYZ(
      i,
      color.getX(i) * shade,
      color.getY(i) * shade,
      color.getZ(i) * shade,
    );
  }
}

// Root fans carry the weight of the lower stands up the inside of the
// hollow. The ends follow the flutes in the actual wall. Bake the pocket
// of shade into both pieces so it survives beyond the local shadow map.
function rootFan({ hit, crux, a, wallAt, wall, add }) {
  shadeSocket(wall.geometry, hit.clone().sub(wall.position), 51, 0.69);
  // Wrap the roots sideways so the inverted crest stays clear in silhouette.
  for (const side of [-1, 1]) {
    const rise = (side < 0 ? 22 : -29) + 8 * Math.cos(a * 11);
    const knee = wallAt(a + side * 0.054, hit.y + rise * 0.68);
    const tip = wallAt(a + side * 0.138, hit.y + rise);
    if (!knee || !tip) continue;
    const out = tip.clone().sub(wall.position).setY(0).normalize();
    tip.addScaledVector(out, 18);
    knee.addScaledVector(out, -5);
    const heel = hit.clone().lerp(crux, 0.23).addScaledVector(UP, 10);
    const fork = createWoodGeometry(
      [hit.clone().lerp(crux, 0.57), heel, knee, tip],
      [3, 12, 7, 0.6],
      { segments: 18, sides: 11, lobes: 4, seed: a + side },
    );
    shadeSocket(fork, hit, 57);
    add('bark', fork);
  }
}

// Grow from the exposed cuts, not from a radial estimate of the wall. A
// missing shoulder at either opening simply leaves a wider shaft of light.
function hangingForest({
  track,
  shell,
  center,
  add,
  branch,
  grow,
  random,
  metrics,
  terrain,
}) {
  const cast = new T.Raycaster();
  const lights = [];
  const wallAt = (a, y) => {
    const outward = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    cast.set(center.clone().setY(y), outward);
    return cast.intersectObject(shell.wall, false)[0]?.point;
  };
  const { entry, exit } = track.landmarks.hollow;
  for (let s = entry; s < exit; s += 105) {
    const f = track.sample(s);
    const ray = f.position.clone().sub(center).setY(0).normalize();
    const a = Math.atan2(ray.z, ray.x);
    const hit = wallAt(a, f.position.y - 64);
    if (hit) {
      const foot = hit.clone().addScaledVector(ray, 28);
      const heel = hit
        .clone()
        .addScaledVector(ray, 10)
        .addScaledVector(UP, -30);
      const shoulder = f.position
        .clone()
        .addScaledVector(f.right, track.width * 0.31)
        .addScaledVector(f.up, -6.2);
      const neck = shoulder
        .clone()
        .addScaledVector(f.right, 7)
        .addScaledVector(f.up, -8);
      const bend = foot
        .clone()
        .lerp(neck, 0.39)
        .addScaledVector(f.tangent, random() * 28 - 14)
        .addScaledVector(UP, -5);
      if (
        branch(
          'roots',
          [heel, foot, bend, neck, shoulder],
          [2, 16, 11, 5, 2.5],
          19,
          11,
        )
      ) {
        metrics.attachments.push(s);
        branch(
          'roots',
          [foot, bend.clone().addScaledVector(f.tangent, 16), neck],
          [6, 3, 1.6],
          11,
          7,
        );
      }
    }

    // The inner bank is low in the driver's view. Carry young crowns
    // above the water on the curled ends of a second tier of root shelves.
    const p = f.position.clone().addScaledVector(ray, -83 - 38 * random());
    const ground = terrain.surfaceHeight(p.x, p.z);
    p.y = Math.max(ground - 3, f.position.y - 92 - 34 * random());
    const baseHeight = f.position.y - p.y;
    if (p.y <= ground) {
      if (grow(p, a + 2.1, 76 + Math.max(0, baseHeight), 0.25))
        metrics.hangingTrees++;
    } else if (hit) {
      const crux = hit.clone().lerp(p, 0.52).addScaledVector(UP, -49);
      const root = hit.clone().addScaledVector(ray, 17);
      const elbow = p.clone().lerp(crux, 0.31).addScaledVector(f.tangent, 29);
      if (
        branch('bark', [root, crux, elbow, p], [18, 26, 15, 6], 23, 16, hit)
      ) {
        rootFan({ hit, crux, a, wallAt, wall: shell.wall, add });
        if (grow(p, a + 1.48, baseHeight + 36 + 56 * random(), 0.26))
          metrics.hangingTrees++;
        if (grow(elbow, a + 3.6, baseHeight * 0.95, 0.47))
          metrics.hangingTrees++;
      }
    }

    // Scalloped shelves above and below the track carry a second forest.
    // Their toes turn back toward the wall and trail fine hanging roots.
    const upper = random() > 0.45;
    const y = Math.max(
      19,
      f.position.y + (upper ? 72 + random() * 82 : -97 - random() * 52),
    );
    const bearing = a + (random() - 0.5) * 0.22;
    const site = wallAt(bearing, y);
    if (!site) continue;
    const inward = center.clone().sub(site).setY(0).normalize();
    const across = inward.clone().cross(UP);
    const ledge = site.clone().addScaledVector(inward, 33 + random() * 56);
    const base = site
      .clone()
      .addScaledVector(inward, -24)
      .addScaledVector(UP, -52);
    const side = random() > 0.5 ? -1 : 1;
    const tip = ledge
      .clone()
      .addScaledVector(across, side * 48)
      .addScaledVector(UP, 12);
    if (branch('bark', [base, site, ledge, tip], [6, 26, 14, 3], 25, 16)) {
      if (
        grow(
          ledge,
          bearing + Math.PI,
          97 + random() * 96,
          0.15 + random() * 0.68,
        )
      )
        metrics.hangingTrees++;
      if (grow(tip, bearing + Math.PI + side * 1.2, 53 + random() * 34, 0.5))
        metrics.hangingTrees++;
      for (let j = 0; j < 4; j++) {
        const p = ledge.clone().lerp(tip, random() * 0.75);
        const end = p.clone().addScaledVector(UP, -36 - random() * 67);
        const bow = p.clone().lerp(end, 0.43).addScaledVector(across, 3);
        branch('roots', [p, bow, end], [2.4, 0.83, 0.06], 8, 5);
      }
    }
    const point = wallAt(a, f.position.y + 13 + random() * 48);
    if (!point) continue;
    const radius = 8 + random() * 10;
    if (
      add(
        'caps',
        createBracketGeometry({ point, normal: inward, radius, seed: s }),
      )
    )
      lights.push({ point, radius });
  }
  metrics.colonies = lights.length;
  bakeFoxfire(shell.wall, lights);
}

/** The oak and its interior are unique to Vesper. The four baked Sapling
 * families, bark palettes and material finish stay borrowed from the grove. */
export function addHeartwood({
  group,
  track,
  routeClearance,
  foliageClearance,
  forestKit,
  kit,
  ancientBark,
  inner,
  lifetime,
  batches,
  terrain,
}) {
  const oak = new T.Group();
  oak.name = 'Vesper / ancient oak';
  group.add(oak);
  const metrics = {
    source: 'hanging-forest',
    attachments: [],
    hangingTrees: 0,
    shoreTrees: 0,
    colonies: 0,
    triangles: 0,
  };
  oak.userData.metrics = metrics;
  const center = new T.Vector3(...track.landmarks.hollow.center);
  const shell = addOakShell({
    track,
    oak,
    center,
    ancientBark,
    inner,
    lifetime,
  });
  const random = randomSource(62451);
  const radial = (a, r, y) =>
    new T.Vector3(center.x + Math.cos(a) * r, y, center.z + Math.sin(a) * r);
  const pieces = { bark: [], roots: [], caps: [] };
  const add = (kind, geometry) => {
    if (routeClearance.intersectsGeometry(geometry)) {
      geometry.dispose();
      return false;
    }
    pieces[kind].push(geometry);
    return true;
  };
  const branch = (kind, path, radii, segments, sides, seat) => {
    const geometry = createWoodGeometry(path, radii, {
      segments,
      sides,
      lobes: Math.max(3, Math.floor(sides / 3)),
      fluting: 0.15,
      seed: 91 * random(),
    });
    if (seat) shadeSocket(geometry, seat, 62);
    return add(kind, geometry);
  };
  const stands = forestKit.prototypes.map(() => []);
  function grow(position, a, height, lean) {
    const id =
      height > 175 ? 2 + Math.floor(random() * 2) : Math.floor(random() * 2);
    const form = forestKit.prototypes[id];
    const direction = new T.Vector3(
      Math.cos(a) * Math.sin(lean),
      Math.cos(lean),
      Math.sin(a) * Math.sin(lean),
    );
    const rotation = new T.Quaternion().setFromUnitVectors(UP, direction);
    rotation.multiply(
      new T.Quaternion().setFromAxisAngle(UP, random() * Math.PI * 2),
    );
    const scale = height / form.height;
    const matrix = new T.Matrix4().compose(
      position,
      rotation,
      new T.Vector3(scale, scale, scale),
    );
    for (const { geometry, kind } of form.farParts)
      if (
        (kind === 'leaf'
          ? foliageClearance
          : routeClearance
        ).intersectsGeometry(geometry, matrix)
      )
        return false;
    const bounds = form.bounds
      .getBoundingSphere(new T.Sphere())
      .applyMatrix4(matrix);
    bounds.radius += 18;
    stands[id].push({ matrix, bounds });
    return true;
  }
  const context = {
    track,
    add,
    branch,
    grow,
    center,
    shell,
    radial,
    random,
    metrics,
    terrain,
  };
  function merge(list, material, name) {
    if (!list.length) return;
    const mesh = new T.Mesh(lifetime.own(mergeGeometries(list)), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    oak.add(mesh);
  }
  try {
    addButtresses(context);
    addCrown(context);
    hangingForest(context);
    addLakeGroves(context);
    merge(pieces.bark, ancientBark, 'Vesper / fluted shoulders and forks');
    merge(pieces.roots, kit.materials.wood, 'Vesper / hanging roots');
    merge(
      pieces.caps,
      lifetime.own(createBracketMaterial()),
      'Vesper / foxfire shelves',
    );
    const layers = [];
    for (const [i, items] of stands.entries()) {
      if (!items.length) continue;
      const [wood, leaves] = batches(
        forestKit.prototypes[i].farParts,
        items,
        'Vesper / wall forest',
        oak,
      );
      wood.name = 'AncientOak_Twigs';
      leaves.name = 'AncientOak_Leaves';
      items.forEach((item, index) => {
        const warm = random();
        item.color = new T.Color(
          0.72 + warm * 0.61,
          0.98 + warm * 0.28,
          1.03 - warm * 0.28,
        );
        leaves.setColorAt(index, item.color);
      });
      layers.push({ wood, leaves, items, visible: items.slice() });
    }
    for (const mesh of oak.children)
      metrics.triangles += (mesh.geometry.index.count / 3) * (mesh.count ?? 1);
    return { metrics, configure: configureForest(layers) };
  } finally {
    for (const list of Object.values(pieces))
      list.forEach((geometry) => geometry.dispose());
  }
}
