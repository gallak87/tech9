import { bridgeFinish, pierProfile } from './pier.js';
import * as T from 'three';
import { framePoint } from '../../../track/frames.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { railwayZ } from './farms.js';

const V = T.Vector3,
  vertical = new V(0, 1, 0);
const cement = '#91867a',
  stone = '#615d59',
  iron = '#64392b',
  ochre = '#c06832',
  steel = '#383b3e';

// Local station frames at both ends of the transfer, shared with collision.
function signalStation(jump, landing, i) {
  return landing ? jump.landingStart + 4 + i * 44 : jump.takeoff - 4 - i * 26;
}

// Use the outermost pairs for the audible rush into and out of each gap.
export function signalStations(track) {
  return track.jumps.flatMap((jump) => [
    signalStation(jump, false, 2),
    signalStation(jump, true, 2),
  ]);
}

export function* signals(track) {
  for (const j of track.jumps)
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        for (const landing of [true, false]) {
          yield {
            f: track.sample(signalStation(j, landing, i)),
            landing,
            x: side * (track.width / 2 + 3.3),
            height: (landing ? 20 : 13) * (1 - i * 0.16),
          };
        }
}

const cache = new WeakMap();
function bridge(track, heightAt) {
  if (cache.has(track)) return cache.get(track);
  const parts = [],
    flight = [],
    bounds = [];
  for (let s = 0; s < track.length; s += 10)
    bounds.push({ p: track.sample(s).position, s });
  for (const j of track.jumps) {
    const { position: p, tangent: t } = track.sample(j.takeoff);
    flight.push({ p, t, span: j.gap + 260 });
  }
  const blocked = (v, s) =>
    Math.abs(railwayZ(v.x) - v.z) < 14 ||
    bounds.some(
      ({ p, s: u }) =>
        Math.min(Math.abs(s - u), track.length - Math.abs(s - u)) > 85 &&
        p.y < v.y + 43 &&
        (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < 41 ** 2,
    ) ||
    flight.some(
      ({ p, t, span }) =>
        v.y > p.y - 15 &&
        Math.abs((v.x - p.x) * t.z - (v.z - p.z) * t.x) < 44 &&
        (v.x - p.x) * t.x + (v.z - p.z) * t.z > 0 &&
        (v.x - p.x) * t.x + (v.z - p.z) * t.z < span,
    );
  const block = (
    center,
    size,
    color,
    quaternion = new T.Quaternion(),
    solid = true,
    family = 'hardware',
  ) => parts.push({ center, size, quaternion, color, solid, family });
  function beam(a, b, width, color, d = width, solid = false) {
    const v = b.clone().sub(a);
    block(
      a.clone().lerp(b, 0.5),
      new V(width, v.length() + 0.12, d),
      color,
      new T.Quaternion().setFromUnitVectors(vertical, v.normalize()),
      solid,
    );
  }
  function post(p, q, base) {
    const len = p.y - base;
    const point = (y) => new V(p.x, y, p.z);
    block(
      point(base + len * 0.5),
      new V(6.4, len + 3, 6.4),
      cement,
      q,
      true,
      'column',
    );
    block(point(base - 0.4), new V(10.5, 5.2, 11), stone, q, true, 'footing');
    block(point(p.y - 0.8), new V(8.5, 3.6, 8.5), steel, q, true, 'bearing');
    for (let dy = 11; dy < len; dy += 26)
      block(point(p.y - dy), new V(6.9, 1.1, 6.9), stone, q, false, 'collar');
  }
  for (let s = 38; s < track.length; s += 76) {
    if (track.isGap(s)) continue;
    const f = track.sample(s),
      u = f.up.y;
    const q = new T.Quaternion().setFromAxisAngle(
      vertical,
      Math.atan2(f.tangent.x, f.tangent.z),
    );
    const clearance = 34 + Math.abs(f.right.y) * 42;
    const sides =
      u < -0.78
        ? [-clearance, clearance]
        : u > 0.7
          ? [-12, 12]
          : [-Math.sign(f.right.y) * 28];
    const legs = sides.map((x) => framePoint(f, x, -5.1));
    if (legs.some((p) => blocked(p, s))) continue;
    const bases = legs.map((p) => heightAt(p.x, p.z));
    if (legs.some((p, i) => p.y - bases[i] < 3)) continue;
    for (const [i, p] of legs.entries()) post(p, q, bases[i]);
    const reach = Math.max(22, Math.abs(sides[0]) + 1);
    block(
      framePoint(f, 0, -5.1),
      new V(2 * reach, 3, 6.7),
      iron,
      f.quaternion,
      true,
      'lintel',
    );
    block(
      framePoint(f, 0, -6.6),
      new V(2 * reach + 0.4, 0.46, 7),
      ochre,
      f.quaternion,
      false,
    );
    if (legs.length > 1) {
      const [a, b] = legs;
      const drop = Math.min(a.y - bases[0], b.y - bases[1]);
      // A storm portal frames the inverted roadway. Below the deck leave
      // the entire view and racing line clear until well below ship height.
      for (let depth = u < 0 ? 61 : 3; depth + 22 < drop; depth += 26) {
        const corner = (p, y) => new V(p.x, p.y - depth - y, p.z);
        beam(corner(a, 22), corner(b, 22), 2, iron, 3, true);
        beam(corner(a, 0), corner(b, 22), 1.3, steel);
        beam(corner(a, 22), corner(b, 0), 1.3, steel);
        // Riveted double gusset at the actual brace crossing.
        const crossing = corner(a, 11).lerp(corner(b, 11), 0.5);
        block(crossing, new V(3.4, 3.4, 1.84), iron, q, false, 'gusset');
      }
    }
  }
  cache.set(track, parts);
  return parts;
}

export function* highwaySolids(track, heightAt) {
  for (const part of bridge(track, heightAt)) if (part.solid) yield part;
  for (const { f, x, height } of signals(track)) {
    yield {
      center: framePoint(f, x, height * 0.5),
      size: new V(2.9, height, 2.9),
      quaternion: f.quaternion,
    };
    yield {
      center: framePoint(f, x, 0),
      size: new V(5, 6, 5),
      quaternion: f.quaternion,
    };
  }
}

// Bent weathering is normal to gravity. Long rolled edge plates follow the
// deck's transported frame and stop exactly at each flight opening.
function girderEdges(track) {
  const pieces = [];
  for (const { start, end } of track.supportedRanges) {
    for (const side of [-1, 1]) {
      const profile = [
        [24.62, -0.83],
        [24.62, -3.64],
        [24.79, -3.64],
        [24.79, -3.93],
        [22, -3.93],
        [22, -3.57],
      ].map(([x, y]) => [x * side, y]);
      if (side < 0) profile.reverse();
      pieces.push(
        sweepGeometry(track, profile, { start, end, step: 7.5, uvScale: 1 }),
      );
    }
  }
  const geometry = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  const material = new T.MeshStandardMaterial({
    color: '#733f2f',
    metalness: 0.42,
    roughness: 0.56,
  });
  appendShaderPatch(material, '/county-edge-v1', (shader) => {
    shader.vertexShader =
      'varying vec2 web;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nweb=uv;',
      );
    shader.fragmentShader =
      'varying vec2 web;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
      float span=abs(mod(web.y,6.4)-3.2);
      float edge=min(web.x,1.-web.x);
      float pixel=max(.001,fwidth(web.y));
      float stay=(1.-smoothstep(.09,.16+pixel,span))*(1.-smoothstep(.3,2.2,pixel));
      float rim=1.-smoothstep(.06,.16+fwidth(web.x),edge);
      diffuseColor.rgb*=.61+.19*rim+.7*stay;
      diffuseColor.rgb+=vec3(.04,.019,.013)*rim;
    `,
      );
  });
  const edge = new T.Mesh(geometry, material);
  edge.name = 'County 19 / folded steel plate girders';
  edge.receiveShadow = true;
  return edge;
}

// A short through-truss on Storm Wall, following the crossheads below
// the viaduct. Its two flanks overlap for just two bays, then taper away
// to leave an open run to Skyfall. All feet sit outside the existing rail.
function stormTruss(track, hardware) {
  const paint = '#bc5635',
    cap = '#d8cba3';
  function member(a, b, r, color) {
    const axis = b.clone().sub(a);
    hardware.push({
      center: a.clone().lerp(b, 0.5),
      size: new V(r, axis.length() + 0.2, r),
      quaternion: new T.Quaternion().setFromUnitVectors(
        vertical,
        axis.normalize(),
      ),
      color,
    });
  }
  // Four 76 m pier spans per side. Split each span into four panels
  // to follow the reversing bank without drawing chords across the lane.
  for (const side of [-1, 1]) {
    const offset = side < 0 ? 6574 : 6726;
    let prev;
    for (let i = 0; i <= 16; i++) {
      const f = track.sample(offset + i * 19);
      const x = side * (track.width / 2 + 5.1);
      const height = [2, 12, 19, 22][Math.min(i, 16 - i, 3)];
      const foot = framePoint(f, x, -1);
      const crown = framePoint(f, x, height);
      function plate(p, w, h, d, color) {
        hardware.push({
          center: p,
          size: new V(w, h, d),
          quaternion: f.quaternion,
          color,
        });
      }
      plate(framePoint(f, x - side * 3.4, -2.55), 9.5, 2.5, 3.8, steel);
      plate(foot, 4.1, 3.5, 4, iron);
      plate(crown, 3.6, 2.9, 3.2, paint);
      if (i % 2 === 0) {
        plate(
          framePoint(f, x, (height - 1) / 2),
          2.05,
          height + 1,
          2.75,
          paint,
        );
        plate(framePoint(f, x, 1.4), 3.4, 1.1, 3.6, cap);
      } else member(foot, crown, 0.84, steel);
      const ridge = framePoint(f, x, height + 1.2);
      if (prev) {
        member(prev.foot, foot, 1.65, iron);
        member(prev.crown, crown, 2.16, iron);
        member(prev.ridge, ridge, 0.74, cap);
        member(
          i % 2 ? prev.foot : prev.crown,
          i % 2 ? crown : foot,
          1.86,
          paint,
        );
      }
      if (side > 0 && i >= 2 && i <= 6 && i % 2 === 0) {
        const top = i === 4 ? 22 : 19;
        plate(framePoint(f, 0, top), 2 * x, 1.9, 2.4, iron);
        plate(framePoint(f, 0, top + 0.96), 2 * x, 0.32, 2.8, paint);
        plate(framePoint(f, 0, top - 1.08), 2 * x, 0.34, 2.75, steel);
        for (const k of [-1, 1])
          member(
            framePoint(f, k * x, top - 5.3),
            framePoint(f, k * 20.7, top),
            1.2,
            paint,
          );
      }
      prev = { foot, crown, ridge };
    }
  }
}

export function createWorks({ track, heightAt, reserve, proximity = true }) {
  const group = new T.Group();
  group.name = 'County 19 / trestle bents and storm portals';
  const columns = [],
    plinths = [],
    hardware = [];
  const material = bridgeFinish(),
    matrix = new T.Matrix4();
  for (const part of bridge(track, heightAt)) {
    const { family, center, quaternion, size } = part;
    function fit(x, y, z, w, h, d, color) {
      const point = new V(x, y, z).applyQuaternion(quaternion).add(center);
      hardware.push({ center: point, quaternion, size: new V(w, h, d), color });
    }
    if (family === 'column') {
      columns.push(part);
      continue;
    }
    if (family === 'footing') {
      reserve?.(center.x, center.z, 12.5);
      plinths.push(part);
      fit(0, 2.16, 0, 9.46, 0.62, 9.82, '#b2a28a');
      fit(0, 2.54, 0, 7.84, 0.26, 7.93, steel);
      continue;
    }
    if (family === 'bearing') {
      // Split steel saddle, bearing pad, and keyed load shoes.
      fit(0, 1.44, 0, 8.5, 0.72, 8.5, iron);
      fit(0, 0.78, 0, 7.5, 0.68, 7.5, '#262d32');
      fit(0, -0.68, 0, 7.34, 2.31, 7.34, '#4f5557');
      fit(0, -1.57, 0, 8.17, 0.43, 8.17, steel);
      for (const x of [-3.82, 3.82])
        fit(x, -0.17, 0, 0.67, 2.52, 7.95, '#996049');
      continue;
    }
    if (family === 'lintel') {
      // Continuous flanges and paired bearing stiffeners frame the girder web.
      fit(0, 0, 0, size.x, 2.84, 5.59, iron);
      fit(0, 1.26, 0, size.x, 0.48, 6.7, '#694a3e');
      fit(0, -1.25, 0, size.x, 0.42, 6.7, steel);
      const ribs = Math.ceil(size.x / 6);
      for (let i = 0; i <= ribs; i++)
        fit(
          (i / ribs - 0.5) * (size.x - 0.44),
          0,
          0,
          0.36,
          2.39,
          6.52,
          '#915039',
        );
      continue;
    }
    if (family === 'collar') {
      fit(0, 0, 0, 6.81, 1.07, 6.81, steel);
      fit(0, 0.23, 0, 6.9, 0.23, 6.9, '#bb7a51');
      continue;
    }
    if (family === 'gusset') {
      fit(0, 0, 0, 3.4, 3.4, 1.84, iron);
      fit(0, 0, 0, 1.93, 1.93, 2.13, steel);
      continue;
    }
    hardware.push(part);
  }
  if (proximity) stormTruss(track, hardware);
  const clusters = [],
    frustum = new T.Frustum(),
    eye = new V();
  function batch(name, parts, geometry, kind) {
    const classes = new Float32Array(parts.length).fill(kind);
    geometry.setAttribute(
      'surfaceClass',
      new T.InstancedBufferAttribute(classes, 1),
    );
    const mesh = new T.InstancedMesh(geometry, material, parts.length);
    mesh.name = 'County 19 / ' + name;
    mesh.castShadow = mesh.receiveShadow = true;
    parts.forEach(({ center, size, quaternion, color }, i) => {
      mesh.setMatrixAt(i, matrix.compose(center, quaternion, size));
      mesh.setColorAt(i, new T.Color(color));
    });
    // Parts follow station order. Cull short contiguous slices together,
    // retaining the nearby offscreen bents that cast into the raceway.
    const positions = mesh.instanceMatrix,
      colors = mesh.instanceColor;
    mesh.frustumCulled = false;
    const stride = kind === 0 ? 44 : 4;
    const slices = [];
    for (let i = 0; i < parts.length; i += stride) {
      const end = Math.min(i + stride, parts.length);
      const sphere = new T.Sphere();
      for (let j = i; j < end; j++) {
        const { center, size } = parts[j];
        sphere.union(new T.Sphere(center, size.length() * 0.5));
      }
      slices.push({
        sphere,
        show: true,
        n: end - i,
        matrices: positions.array.slice(16 * i, 16 * end),
        colors: colors.array.slice(3 * i, 3 * end),
      });
    }
    clusters.push(() => {
      let changed = false;
      for (const slice of slices) {
        const show =
          frustum.intersectsSphere(slice.sphere) ||
          slice.sphere.distanceToPoint(eye) < 230;
        if (show !== slice.show) changed = true;
        slice.show = show;
      }
      if (!changed) return;
      let count = 0;
      for (const slice of slices)
        if (slice.show) {
          positions.array.set(slice.matrices, count * 16);
          colors.array.set(slice.colors, count * 3);
          count += slice.n;
        }
      mesh.count = count;
      for (const attr of [positions, colors]) {
        attr.clearUpdateRanges();
        if (count) attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    });
    group.add(mesh);
  }
  batch('fluted piers', columns, pierProfile(true), 1);
  batch('pile caps', plinths, pierProfile(false), 2);
  batch('crossheads and bracing', hardware, new T.BoxGeometry(), 0);
  const edges = girderEdges(track);
  group.add(edges);
  return {
    group,
    update({ camera }) {
      if (!camera?.isCamera) return;
      camera.updateWorldMatrix(true, false);
      eye.setFromMatrixPosition(camera.matrixWorld);
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      frustum.setFromProjectionMatrix(
        matrix,
        camera.coordinateSystem,
        camera.reversedDepth,
      );
      for (const cull of clusters) cull();
    },
    dispose() {
      clusters.length = 0;
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        if (mesh.isInstancedMesh) mesh.dispose();
      }
      edges.material.dispose();
      material.dispose();
      group.clear();
    },
  };
}
