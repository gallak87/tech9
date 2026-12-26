import * as T from 'three';
import { grazerTransect } from './grazer-path.js';
import { createDesertScarps, createTalus } from './geology.js';
import { horizontalFrame, randomSequence } from './geometry.js';

/** A CPU-only survey shared by terrain and authored-asset placement. */
const surveys = new WeakMap();
function aeolianHeight(x, z) {
  const wind =
    x * 0.0062 +
    z * 0.0037 +
    Math.sin(z * 0.0018) * 0.85 +
    Math.sin(x * 0.0011) * 0.38;
  const phase = (((wind / (Math.PI * 2)) % 1) + 1) % 1;
  // Long windward faces meet short, steeper lee slopes at a wandering crest.
  // The height field carries this large form; shader grain cannot replace it.
  const profile =
    phase < 0.79
      ? Math.pow(Math.sin((phase / 0.79) * Math.PI * 0.5), 1.45)
      : Math.pow((1 - phase) / 0.21, 0.83);
  return (
    profile * (64 + 14 * Math.sin(z * 0.0013 - x * 0.0007)) +
    Math.sin(x * 0.0017 + z * 0.0021) * 13
  );
}
export function createLandformSurvey(track) {
  if (surveys.has(track)) return surveys.get(track);
  const samples = [];
  const bounds = new T.Box3();
  for (let s = 0; s < track.length; s += 13) {
    const frame = track.sample(s);
    const position = frame.position.clone();
    bounds.expandByPoint(position);
    samples.push({
      s,
      position,
      // On a full roll, the racing side of the deck faces the dune below.
      floor:
        position.y -
        18 -
        31 * Math.abs(frame.right.y) +
        34 * Math.min(frame.up.y, 0),
      right: horizontalFrame(track, s).right,
    });
  }
  const center = bounds.getCenter(new T.Vector3());
  const meanY =
    samples.reduce((sum, sample) => sum + sample.position.y, 0) /
    samples.length;
  const grazer = grazerTransect(track);
  function nearest(x, z) {
    let minimum = Infinity;
    let result = samples[0];
    let clearanceY = Infinity;
    for (const sample of samples) {
      const d = (sample.position.x - x) ** 2 + (sample.position.z - z) ** 2;
      if (d < minimum) {
        minimum = d;
        result = sample;
      }
      if (d < 105 ** 2) clearanceY = Math.min(clearanceY, sample.floor);
    }
    return { ...result, distance: Math.sqrt(minimum), clearanceY };
  }
  function unshapedHeightAt(x, z) {
    const local = nearest(x, z);
    const broad =
      Math.sin(x * 0.0027 + z * 0.0016) * 30 +
      Math.sin(z * 0.0063 - x * 0.0011) * 17;
    const crescent =
      Math.pow(
        0.5 +
          0.5 * Math.sin(x * 0.0067 + z * 0.0041 + Math.sin(z * 0.002) * 1.7),
        2.2,
      ) * 43;
    const ripple = Math.sin(x * 0.029 + z * 0.013) * 1.9;
    const base = T.MathUtils.lerp(
      local.position.y - 55,
      meanY - 58,
      T.MathUtils.smoothstep(local.distance, 240, 950),
    );
    const oldDunes = broad + crescent;
    const sculptedDunes = aeolianHeight(x, z) - 25;
    const natural =
      base +
      T.MathUtils.lerp(
        oldDunes,
        sculptedDunes,
        T.MathUtils.smoothstep(local.distance, 65, 210),
      ) +
      ripple;
    const bank =
      local.position.y - 13 + Math.max(0, local.distance - 30) * 0.61;
    const carved = T.MathUtils.lerp(
      Math.min(natural, bank),
      natural,
      T.MathUtils.smoothstep(local.distance, 110, 250),
    );
    const right = local.right;
    const lateral =
      (x - local.position.x) * right.x + (z - local.position.z) * right.z;
    const vista =
      T.MathUtils.smoothstep(
        local.s,
        track.landmarks.vistaStart - 160,
        track.landmarks.vistaStart,
      ) *
      (1 -
        T.MathUtils.smoothstep(
          local.s,
          track.landmarks.vistaEnd,
          track.landmarks.vistaEnd + 140,
        ));
    const sightline =
      vista *
      T.MathUtils.smoothstep(-lateral, 50, 120) *
      (1 - T.MathUtils.smoothstep(-lateral, 880, 1060));
    const cranial =
      T.MathUtils.smoothstep(
        local.s,
        track.landmarks.skullStart - 45,
        track.landmarks.skullStart + 5,
      ) *
      (1 -
        T.MathUtils.smoothstep(
          local.s,
          track.landmarks.skullEnd - 5,
          track.landmarks.skullEnd + 45,
        )) *
      (1 - T.MathUtils.smoothstep(local.distance, 110, 310));
    const fossilFloor = T.MathUtils.lerp(
      carved,
      Math.min(carved, local.position.y - 170),
      cranial,
    );
    const trough =
      track.jumps.reduce(
        (weight, jump) =>
          Math.max(
            weight,
            T.MathUtils.smoothstep(
              local.s,
              jump.takeoff - 20,
              jump.takeoff + 58,
            ) *
              (1 -
                T.MathUtils.smoothstep(
                  local.s,
                  jump.landingStart - 78,
                  jump.landingStart + 10,
                )),
          ),
        0,
      ) *
      (1 - T.MathUtils.smoothstep(local.distance, 110, 288));
    return Math.min(
      T.MathUtils.lerp(
        fossilFloor,
        Math.min(fossilFloor, local.position.y - 139),
        trough,
      ),
      T.MathUtils.lerp(
        fossilFloor,
        Math.min(carved, local.position.y - 38 + local.distance * 0.035),
        sightline,
      ),
      local.clearanceY,
    );
  }
  function rawHeightAt(x, z) {
    const natural = unshapedHeightAt(x, z);
    const dx = x - grazer.start.x,
      dz = z - grazer.start.z;
    const along = dx * grazer.forward.x + dz * grazer.forward.z;
    const cross = Math.abs(dx * grazer.right.x + dz * grazer.right.z);
    // The Vista climb hangs over the grazer's path. Continue the dune beneath
    // it, including the underground shovel and its full trailing body.
    const corridor =
      T.MathUtils.smoothstep(along, -760, -430) *
      (1 -
        T.MathUtils.smoothstep(
          along,
          grazer.length + 430,
          grazer.length + 890,
        )) *
      (1 - T.MathUtils.smoothstep(cross, 235, 595));
    if (!corridor) return natural;
    // Fall away just past the flanks so the near dune cannot occult the
    // filter and trailing plates from the lower cockpit sightline.
    const shelf =
      grazer.start.y -
      34 +
      5 * Math.sin(along * 0.009 + 0.4) +
      1.7 * Math.sin(along * 0.023 + cross * 0.018) -
      T.MathUtils.smoothstep(cross, 44, 242) *
        (28 + 6 * Math.sin(along * 0.013 + cross * 0.012));
    return Math.min(
      T.MathUtils.lerp(natural, shelf, corridor),
      nearest(x, z).clearanceY,
    );
  }
  // Props and shoes query the triangles used by the rendered terrain, rather
  // than the analytic height between coarse vertices. This prevents floaters.
  const size = bounds.getSize(new T.Vector3());
  const width = Math.max(size.x + 4600, 6200),
    depth = Math.max(size.z + 4600, 6200),
    grid = 204;
  const field = new Float64Array((grid + 1) * (grid + 1));
  for (let j = 0; j <= grid; j++)
    for (let i = 0; i <= grid; i++)
      field[j * (grid + 1) + i] = rawHeightAt(
        center.x + (i / grid - 0.5) * width,
        center.z + (j / grid - 0.5) * depth,
      );
  // Smooth the seams where the nearest road changes between a ridge and a
  // deep valley. Propagating low points in both directions can only add
  // clearance. The final field also drives the CPU and contact meshes.
  const stride = grid + 1;
  const dx = (1.15 * width) / grid,
    dz = (1.15 * depth) / grid;
  const diagonal = Math.hypot(dx, dz);
  for (const step of [1, -1]) {
    const start = step > 0 ? 0 : grid;
    for (let j = start; j >= 0 && j <= grid; j += step) {
      for (let i = start; i >= 0 && i <= grid; i += step) {
        const k = j * stride + i;
        if (i !== start) field[k] = Math.min(field[k], field[k - step] + dx);
        if (j === start) continue;
        const prev = k - step * stride;
        field[k] = Math.min(
          field[k],
          field[prev] + dz,
          i > 0 ? field[prev - 1] + diagonal : Infinity,
          i < grid ? field[prev + 1] + diagonal : Infinity,
        );
      }
    }
  }
  function heightAt(x, z, heights = field) {
    const gx = ((x - center.x + width / 2) / width) * grid,
      gz = ((z - center.z + depth / 2) / depth) * grid;
    if (gx < 0 || gz < 0 || gx >= grid || gz >= grid) return rawHeightAt(x, z);
    const i = Math.floor(gx),
      j = Math.floor(gz),
      u = gx - i,
      v = gz - j;
    const a = heights[j * (grid + 1) + i],
      b = heights[(j + 1) * (grid + 1) + i],
      c = heights[(j + 1) * (grid + 1) + i + 1],
      d = heights[j * (grid + 1) + i + 1];
    return u + v <= 1
      ? a * (1 - u - v) + d * u + b * v
      : c * (u + v - 1) + b * (1 - u) + d * (1 - v);
  }
  function clears(
    position,
    horizontalRadius,
    bottom = -Infinity,
    top = Infinity,
  ) {
    for (const sample of samples) {
      if (sample.position.y + 36 < bottom || sample.position.y - 9 > top)
        continue;
      const dx = position.x - sample.position.x;
      const dz = position.z - sample.position.z;
      if (dx * dx + dz * dz < (track.width / 2 + 15 + horizontalRadius) ** 2)
        return false;
    }
    return true;
  }
  const positions = new Float32Array((grid + 1) * (grid + 1) * 3);
  const indices = [];
  for (let j = 0; j <= grid; j++)
    for (let i = 0; i <= grid; i++) {
      const n = j * (grid + 1) + i;
      positions.set(
        [
          center.x + (i / grid - 0.5) * width,
          field[n],
          center.z + (j / grid - 0.5) * depth,
        ],
        n * 3,
      );
      if (i < grid && j < grid)
        indices.push(n, n + grid + 1, n + 1, n + grid + 1, n + grid + 2, n + 1);
    }
  const survey = {
    samples,
    bounds,
    center,
    meanY,
    nearest,
    heightAt,
    clears,
    meshData: { positions, indices, grid, width, depth },
  };
  surveys.set(track, survey);
  return survey;
}

export function createTerrainColorSampler(shape = false) {
  const ochre = new T.Color(shape ? '#a6a19a' : '#d48d50');
  const highSand = new T.Color(shape ? '#c0bbb3' : '#f5c482');
  const lowSilt = new T.Color(shape ? '#807e79' : '#954d3a');
  const shade = new T.Color();
  return (x, z) => {
    const wave =
      0.5 + 0.5 * Math.sin(x * 0.009 + z * 0.005 + Math.sin(z * 0.003));
    return shade
      .copy(ochre)
      .lerp(highSand, wave * 0.78)
      .lerp(lowSilt, Math.max(0, 0.5 - wave) * 0.7);
  };
}

export function createTerrain(track, survey, materials, resources, shape) {
  const group = new T.Group();
  group.name =
    'Saffron / stratified desert basin, close scree, and distant dune seas';
  const geometry = resources.geometry(new T.BufferGeometry());
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(survey.meshData.positions, 3),
  );
  geometry.setIndex(survey.meshData.indices);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const colorAt = createTerrainColorSampler(shape);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    colorAt(x, z).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const land = new T.Mesh(geometry, materials.terrain);
  land.name = 'Saffron / continuous wind-carved terrain with route clearance';
  land.receiveShadow = true;
  group.add(land);
  group.add(createDesertScarps(track, survey, materials, resources));

  const banks = duneBanks(track);
  group.add(createDrifts(banks, survey, materials, resources, geometry));
  const nearPropCount = createTalus(group, banks, survey, materials, resources);
  return { group, terrain: land, nearPropCount };
}

// Interrupt the shoulders at bends, leaving long stretches of unbroken sand.
// Positive lateral is screen left. Leave the Vista and skull approach open.
function duneBanks(track) {
  // Station, signed lateral distance, exposed height (m), drift length (m).
  const banks = [
    [145, -74, 19, 155],
    [184, 69, 17, 142],
    [272, -109, 16, 215],
    [461, 92, 27, 225],
    [576, -92, 19, 124],
    [732, 104, 16, 183],
    [869, -72, 7, 141],
    [932, 105, 21, 186],
    [1060, -85, 15, 157],
    [1100, 68, 8, 106],
    [1240, 82, 15, 203],
    [1380, -109, 28, 170],
    [1620, 125, 35, 243],
    [1890, 166, 23, 230],
    [2130, 85, 35, 183],
    [2280, -108, 19, 203],
    [2780, 144, 26, 192],
    [3010, -125, 31, 235],
    [3170, 89, 18, 141],
    [3370, 112, 32, 208],
    [3540, -101, 27, 244],
    [3690, 72, 14, 158],
    [3810, -94, 19, 140],
    [3930, 78, 11, 148],
    [4050, -104, 29, 211],
    [4250, 109, 25, 192],
    [4440, -87, 33, 167],
    [4600, 122, 27, 225],
    [4840, -125, 29, 161],
    [5020, 138, 22, 223],
    // Crumbling aprons below the return rib and Sandfall Gallery.
    [4992, -150, 24, 166],
    [5200, 105, 28, 216],
    [5360, -84, 24, 136],
    [5480, 162, 43, 289],
    [5850, -145, 25, 259],
    [6030, 118, 33, 248],
    [6250, -115, 27, 112],
    [6440, 123, 30, 236],
    [6870, -83, 16, 198],
    [7290, 114, 25, 235],
    [7620, 94, 31, 263],
    [7850, 155, 37, 218],
    [8220, 85, 29, 395],
    [8540, 135, 27, 340],
    [8810, 174, 33, 180],
    [9130, -98, 24, 179],
    [9250, 145, 35, 321],
    [9540, 90, 31, 244],
    [9750, -106, 24, 142],
    [9890, 120, 32, 320],
    [10090, -92, 22, 179],
    [10400, 106, 32, 172],
    [10510, -160, 33, 251],
    [10820, 85, 23, 165],
    [11040, -108, 29, 173],
    [11300, -98, 32, 240],
    [1210, 100, 13, 114],
    [1270, 74, 10, 128],
  ];
  const random = randomSequence(0x556c);
  return banks.map(([station, lateral, height, length]) => {
    const { position, right, forward } = horizontalFrame(track, station);
    const side = Math.sign(lateral);
    return {
      position: position.addScaledVector(right, lateral),
      forward,
      outward: right.multiplyScalar(side),
      lean: random() - 0.5,
      height,
      length,
    };
  });
}

// Wind piles a long slope of sand against the outcrops. A curved crest
// rolls over into a shorter slip face on the lee side.
function driftHeight(bank, x, z) {
  const { position, forward, outward, height, length, lean } = bank;
  const dx = x - position.x;
  const dz = z - position.z;
  const u = ((dx * forward.x + dz * forward.z) / length - 0.18) * 2;
  if (Math.abs(u) >= 1) return 0;
  const bend = u * lean - u * u * 0.35 + 0.08 * Math.sin(u * 5);
  const cross = (dx * outward.x + dz * outward.z) / (height * 2.9) - 0.3 - bend;
  const t = Math.min(1, cross < 0 ? -cross : cross * 1.8);
  return height * 0.68 * (1 - u * u) ** 2 * (1 - t * t * (3 - 2 * t));
}

// Subdivide only the occupied patches of the surveyed grid. Keeping the
// survey's diagonal and interpolating its normals, colors and heights makes
// the edges disappear into the sand, including on sharply sloping terrain.
function createDrifts(banks, survey, materials, resources, base) {
  const { grid, width, depth } = survey.meshData;
  const divisions = 4;
  const stride = grid * divisions + 1;
  const stepX = width / (stride - 1);
  const stepZ = depth / (stride - 1);
  const x0 = survey.center.x - width / 2;
  const z0 = survey.center.z - depth / 2;
  const lifts = new Map();
  const cells = new Set();
  for (const bank of banks) {
    const { position, length } = bank;
    const col = (position.x - x0) / stepX;
    const row = (position.z - z0) / stepZ;
    const span = Math.ceil(length / Math.min(stepX, stepZ));
    for (let j = Math.floor(row) - span; j <= row + span; j++) {
      for (let i = Math.floor(col) - span; i <= col + span; i++) {
        const x = x0 + i * stepX,
          z = z0 + j * stepZ;
        const lift = driftHeight(bank, x, z);
        if (lift < 0.1) continue;
        // All active cells, including the buried perimeter, clear the road.
        const fade = T.MathUtils.smoothstep(
          survey.nearest(x, z).distance,
          55,
          80,
        );
        if (!fade) continue;
        const key = j * stride + i;
        lifts.set(key, Math.max(lifts.get(key) ?? 0, lift * fade));
        for (const cell of [key, key - 1, key - stride, key - stride - 1])
          cells.add(cell);
      }
    }
  }
  const positions = [],
    colors = [],
    normals = [],
    indices = [];
  const vertices = new Map();
  const { normal, color } = base.attributes;
  const blended = new T.Vector3(),
    corner = new T.Vector3();
  function vertex(key) {
    if (vertices.has(key)) return vertices.get(key);
    const i = key % stride,
      j = Math.floor(key / stride);
    const x = x0 + i * stepX,
      z = z0 + j * stepZ;
    const lift = lifts.get(key) ?? 0;
    const index = positions.length / 3;
    vertices.set(key, index);
    positions.push(x, survey.heightAt(x, z) + lift - 0.08, z);
    const a =
      Math.floor(j / divisions) * (grid + 1) + Math.floor(i / divisions);
    const u = (i % divisions) / divisions,
      v = (j % divisions) / divisions;
    const low = u + v <= 1;
    for (const attribute of [normal, color]) {
      blended
        .fromBufferAttribute(attribute, low ? a : a + grid + 2)
        .multiplyScalar(Math.abs(1 - u - v))
        .addScaledVector(
          corner.fromBufferAttribute(attribute, a + 1),
          low ? u : 1 - v,
        )
        .addScaledVector(
          corner.fromBufferAttribute(attribute, a + grid + 1),
          low ? v : 1 - u,
        );
      if (attribute === color) blended.toArray(colors, index * 3);
      else normals.push(blended.clone());
    }
    return index;
  }
  for (const key of cells) {
    const a = vertex(key),
      b = vertex(key + stride);
    const c = vertex(key + 1),
      d = vertex(key + stride + 1);
    indices.push(a, b, c, b, d, c);
  }
  const geometry = resources.geometry(new T.BufferGeometry());
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const output = geometry.attributes.normal;
  for (const [key, i] of vertices) {
    const mix = T.MathUtils.smoothstep(lifts.get(key) ?? 0, 0, 2.2);
    const n = normals[i]
      .lerp(corner.fromBufferAttribute(output, i), mix)
      .normalize();
    output.setXYZ(i, n.x, n.y, n.z);
  }
  const mesh = new T.Mesh(geometry, materials.terrain);
  mesh.name = 'Saffron / lee drifts and curved slip faces';
  mesh.receiveShadow = true;
  return mesh;
}
