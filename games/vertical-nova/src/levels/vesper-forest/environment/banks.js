import * as T from 'three';
import { loadRiverStone } from './granite.js';
import { FOREST_MATERIAL_ASSETS } from '@worldkit/environment/forest';
import { configureSurfaceTexture } from '../../../assets/surface-texture.js';
import { randomSource } from './terrain.js';

export async function addRiverBanks({
  terrain,
  kit,
  stands,
  track,
  group,
  lifetime,
  routeClearance,
}) {
  const forms = await loadRiverStone();
  const loader = new T.TextureLoader();
  const material = terrain.mesh.material;
  const texture = async (url, name, colorSpace) => {
    const map = lifetime.own(await loader.loadAsync(url));
    map.name = name;
    return configureSurfaceTexture(map, {
      colorSpace,
      anisotropy: 4,
      mipmaps: true,
    });
  };
  material.map = await texture(
    FOREST_MATERIAL_ASSETS.rockColor,
    'Vesper / Worldkit forest granite',
    T.SRGBColorSpace,
  );
  material.normalMap = await texture(
    FOREST_MATERIAL_ASSETS.rockNormal,
    'Vesper / granite clefts',
    T.NoColorSpace,
  );
  material.needsUpdate = true;
  // Give the smaller scatter in the undergrowth the same mineral and moss
  // response. Its positions are instanced, so the shader projects in world space.
  for (const part of kit.rockParts) {
    part.material = material;
    const g = part.geometry;
    const tint = [],
      moss = [];
    for (let i = 0; i < g.attributes.position.count; i++) {
      tint.push(0.13, 0.16, 0.15);
      moss.push(
        T.MathUtils.smoothstep(g.attributes.normal.getY(i), 0.18, 0.78),
      );
    }
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    g.setAttribute('moss', new T.Float32BufferAttribute(moss, 1));
  }
  const rand = randomSource(59812);
  const stone = randomSource(621);
  const { sin, cos, PI } = Math;
  const { points } = terrain.river;
  const positions = [],
    colors = [],
    indices = [];
  const pool = new T.Vector3(...track.landmarks.spill.pool);
  const moss = [];
  const spans = [];
  const tint = new T.Color();
  function slab(center, theta, wide, deep, rise, dip, toe = false) {
    const first = positions.length / 3;
    const ux = cos(theta),
      uz = sin(theta);
    const form = forms[Math.floor(stone() * forms.length)];
    const { vertices, indices: faces } = toe ? form.low : form.high;
    const rake = (stone() - 0.5) * 0.62;
    const skew = (stone() - 0.5) * 0.47;
    const phase = stone() * 2 * PI;
    const shade = (0.65 + stone() * 0.65) * (toe ? 0.88 : 1);
    const warmth = stone();
    const patina = 0.58 + stone() * 0.52;
    for (const v of vertices) {
      const lip = Math.sin(4.8 * v.x + 3.7 * v.z + phase);
      const u = wide * (v.x + skew * v.y + 0.06 * lip);
      const w = deep * (v.z + 0.1 * v.y * Math.cos(phase) + 0.07 * lip);
      const x = center.x + ux * u - uz * w,
        z = center.z + uz * u + ux * w;
      const ground = terrain.surfaceHeight(x, z);
      // The root of the boulder disappears into its own slope. A broad
      // opposing cleave along the upper seam breaks the tabular skyline.
      const foot = 1 - T.MathUtils.smoothstep(v.y, 0.08, 0.44);
      const crack = T.MathUtils.smoothstep(v.x + v.z * rake, 0.06, 0.19);
      const crest =
        v.y * 1.25 -
        0.25 +
        dip * v.x +
        rake * v.z +
        v.y * (0.067 * lip - 0.18 * crack);
      const height = center.y + rise * crest;
      const y = height - foot * Math.max(0, height - ground + 2);
      const exposure = T.MathUtils.smoothstep(y - ground, -1, 12);
      const growth = T.MathUtils.smoothstep(v.y + lip * 0.15, 0.42, 0.91);
      positions.push(x, y, z);
      moss.push(growth * patina);
      tint
        .setRGB(
          0.122 + 0.061 * warmth,
          0.149 + 0.024 * warmth,
          0.167 - 0.031 * warmth,
        )
        .multiplyScalar(shade * (0.25 + 0.75 * exposure) * (0.8 + 0.23 * v.y));
      colors.push(tint.r, tint.g, tint.b);
    }
    for (const index of faces) indices.push(first + index);
  }
  const foot = new T.Vector3(),
    bed = new T.Vector3();
  const trees = stands.flat();
  function ledge(center, theta, wide, deep, rise, side) {
    const dip = stone() * 0.82 - 0.41;
    // Make room around the buttresses. An uphill shelf covering the
    // lower trunk can otherwise make a leaning tree look cut in half.
    bed.copy(center);
    for (const { position, height } of trees) {
      const dx = position.x - center.x,
        dz = position.z - center.z;
      const reach = Math.max(wide, deep) + height * 0.09;
      const cover =
        1 -
        T.MathUtils.smoothstep(dx * dx + dz * dz, reach ** 2 * 0.4, reach ** 2);
      const sink = Math.max(0, center.y + rise - position.y - height * 0.11);
      bed.y = Math.min(bed.y, center.y - cover * sink);
    }
    slab(bed, theta, wide, deep, rise, dip);
    terrain.shadeBank(bed, theta, wide, deep, rise);
    const fragments = 2 + Math.floor(stone() * 3);
    for (let j = 0; j < fragments; j++) {
      const offset = (stone() - 0.5) * wide * 2;
      const across = -side * deep * (0.92 + stone() * 0.47);
      foot.set(
        center.x + offset * cos(theta) - across * sin(theta),
        0,
        center.z + offset * sin(theta) + across * cos(theta),
      );
      foot.y = terrain.surfaceHeight(foot.x, foot.z);
      const size = 0.13 + stone() * 0.46;
      const height = rise * size * (0.63 + stone() * 0.77);
      if (foot.y + height < -0.5 || foot.y > center.y + rise * 0.5) continue;
      slab(
        foot,
        theta + stone() * 0.82 - 0.41,
        wide * size,
        deep * size,
        height,
        dip + stone() * 0.37 - 0.18,
        true,
      );
    }
  }
  const center = new T.Vector3();
  for (let i = 2; i < points.length - 2; i++) {
    if ((i - 2) % 6 === 0)
      spans.push({ vertex: positions.length / 3, face: indices.length });
    const [x, z] = points[i];
    const theta = Math.atan2(
      points[i + 1][1] - points[i - 1][1],
      points[i + 1][0] - points[i - 1][0],
    );
    for (const side of [-1, 1]) {
      if (rand() < 0.16) continue;
      for (let k = 0; k < 7; k++) {
        const along = (rand() - 0.5) * 103;
        const d = side * (84 + rand() * 120);
        center.set(
          x + along * cos(theta) - d * sin(theta),
          0,
          z + along * sin(theta) + d * cos(theta),
        );
        center.y = terrain.surfaceHeight(center.x, center.z);
        if (
          center.y < -14 ||
          center.y > 115 ||
          center.distanceToSquared(pool) < 110 ** 2
        )
          continue;
        if (
          !terrain.route.some(
            (p) =>
              p.y < 220 &&
              (p.x - center.x) ** 2 + (p.z - center.z) ** 2 < 310 ** 2,
          )
        )
          continue;
        const w = 14 + rand() * 32,
          depth = 12 + rand() * 21;
        if (
          terrain.route.some(
            (p) =>
              (p.x - center.x) ** 2 + (p.z - center.z) ** 2 <
                (Math.max(w, depth) * 1.8 + 34) ** 2 &&
              Math.abs(p.y - center.y) < 148,
          )
        )
          continue;
        ledge(
          center,
          theta + rand() * 0.74 - 0.37,
          w,
          depth,
          12 + rand() * 25,
          side,
        );
      }
    }
  }
  // In the inverted approach the shelf above the river fills the pilot's
  // sky. Break the smooth soil contour with tilted, plantable outcrops.
  spans.push({ vertex: positions.length / 3, face: indices.length });
  const [ox, , oz] = track.landmarks.hollow.center;
  for (let i = 0; i < 52; i++) {
    const a = 0.45 + (i + rand()) * 0.039;
    const radius = 443 + rand() * 51;
    center.set(ox + cos(a) * radius, 0, oz + sin(a) * radius);
    center.y = terrain.surfaceHeight(center.x, center.z);
    const size = 11 + rand() * 14;
    if (
      terrain.route.some(
        (p) => p.distanceToSquared(center) < (40 + size * 1.5) ** 2,
      )
    )
      continue;
    ledge(
      center,
      a + PI / 2 + rand() * 0.6 - 0.3,
      size,
      size * 0.78,
      size * 0.97,
      -1,
    );
  }
  // Every boulder is contained in one reach. Use those same meshes for
  // planting and clearance so there is no second whole-river copy.
  const ledges = [];
  spans.push({ vertex: positions.length / 3, face: indices.length });
  for (let i = 1; i < spans.length; i++) {
    const start = spans[i - 1],
      end = spans[i];
    if (end.face === start.face) continue;
    const part = lifetime.own(new T.BufferGeometry());
    const attribute = (array, size) =>
      new T.Float32BufferAttribute(
        array.slice(start.vertex * size, end.vertex * size),
        size,
      );
    part.setAttribute('position', attribute(positions, 3));
    part.setAttribute('color', attribute(colors, 3));
    part.setAttribute('moss', attribute(moss, 1));
    part.setIndex(
      indices.slice(start.face, end.face).map((index) => index - start.vertex),
    );
    part.computeVertexNormals();
    part.computeBoundingSphere();
    if (routeClearance.intersectsGeometry(part))
      throw Error('River terrace encroaches on the driving line');
    const mesh = new T.Mesh(part, material);
    mesh.name = 'Vesper / moss and stepped slate banks';
    mesh.receiveShadow = true;
    group.add(mesh);
    ledges.push(part);
  }
  return ledges;
}
