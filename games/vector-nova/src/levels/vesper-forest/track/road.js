import {
  createResinMaterials,
  createResinClampGeometry,
} from '@worldkit/environment/living-forest';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry, boxProfile } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';

const routeCoordinates = Object.freeze({
  attribute: 'roadCoord',
  distance: 0,
  lateral: 1,
});

const inside = (s, j) => s > j.takeoff && s < j.landingStart;

function mergeParts(group, parts, material, name) {
  if (!parts.length) return;
  const geometry = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Cut decorative laminae directly from the submitted driving triangles. An
// independently swept thin layer intersects banked quads along their diagonals.
function deckPatch(surface, x0, x1, s0, s1, offset, shape) {
  const { position, uv, normal: sourceNormals } = surface.geometry.attributes;
  const source = surface.geometry.index;
  const positions = [],
    normals = [],
    uvs = [],
    coords = [],
    indices = [];
  const cuts = [
    (v) => v.x - x0,
    (v) => x1 - v.x,
    (v) => v.s - s0,
    (v) => s1 - v.s,
  ];
  if (shape) {
    const area = shape.reduce((sum, a, i) => {
      const b = shape[(i + 1) % shape.length];
      return sum + a[0] * b[1] - b[0] * a[1];
    }, 0);
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i],
        b = shape[(i + 1) % shape.length];
      cuts.push(
        (v) =>
          ((b[0] - a[0]) * (v.s - a[1]) - (b[1] - a[1]) * (v.x - a[0])) *
          Math.sign(area),
      );
    }
  }
  const right = surface.userData.rightEdge;
  for (let i = 0; i < source.count; i += 3) {
    let polygon = [0, 1, 2].map((j) => {
      const index = source.getX(i + j);
      return {
        x: -14 + uv.getX(index) * (right + 14),
        s: uv.getY(index) * 16,
        p: new T.Vector3().fromBufferAttribute(position, index),
        normal: new T.Vector3().fromBufferAttribute(sourceNormals, index),
      };
    });
    if (polygon.every((v) => v.s < s0) || polygon.every((v) => v.s > s1))
      continue;
    for (const distance of cuts) {
      const clipped = [];
      for (let j = 0; j < polygon.length; j++) {
        const a = polygon[j],
          b = polygon[(j + 1) % polygon.length];
        const da = distance(a),
          db = distance(b);
        if (da >= 0) clipped.push(a);
        if (da >= 0 !== db >= 0) {
          const t = da / (da - db);
          clipped.push({
            x: T.MathUtils.lerp(a.x, b.x, t),
            s: T.MathUtils.lerp(a.s, b.s, t),
            p: a.p.clone().lerp(b.p, t),
            normal: a.normal.clone().lerp(b.normal, t),
          });
        }
      }
      polygon = clipped;
    }
    for (let j = 1; j < polygon.length - 1; j++) {
      const triangle = [polygon[0], polygon[j], polygon[j + 1]];
      if (
        new T.Vector3()
          .crossVectors(
            triangle[1].p.clone().sub(triangle[0].p),
            triangle[2].p.clone().sub(triangle[0].p),
          )
          .lengthSq() < 1e-12
      )
        continue;
      for (const vertex of triangle) {
        const normal = vertex.normal.clone().normalize();
        const point = vertex.p.clone().addScaledVector(normal, offset);
        normals.push(...normal.toArray());
        indices.push(positions.length / 3);
        positions.push(...point.toArray());
        uvs.push((vertex.x + 14) / 28, vertex.s / 16);
        coords.push(vertex.s, vertex.x);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('roadCoord', new T.Float32BufferAttribute(coords, 2));
  geometry.setIndex(indices);
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createVesperRoad({ track, shape = false }) {
  const group = new T.Group();
  group.name = shape ? 'Vesper route study' : 'Cast amber transport ribbon';
  const halfWidth = track.width / 2;
  const jointSpacing = 20;
  const materials = createResinMaterials({ shape, halfWidth, jointSpacing });
  const { amber, milk, smoked, core, sap, sapEdge, guide } = materials;
  const slices = [
    0,
    track.length,
    ...track.jumps.flatMap((j) => [j.takeoff, j.landingStart]),
    ...track.sections.map((s) => s.end),
  ]
    .sort((a, b) => a - b)
    .filter((s, i, a) => !i || s - a[i - 1] > 0.001);
  for (let i = 0; i < slices.length - 1; i++) {
    const start = slices[i],
      end = slices[i + 1],
      mid = (start + end) / 2;
    const gap = track.jumps.find((j) => inside(mid, j));
    if (gap) continue;
    const right = halfWidth;
    const twisting = track.inversions.some(
      (roll) => roll.start < end && roll.end > start,
    );
    const section = track.sections.find((s) => mid >= s.start && mid < s.end);
    const mat =
      section?.id === 'rootfall'
        ? smoked
        : section?.id === 'bloom'
          ? milk
          : amber;
    const surface = new T.Mesh(
      sweepGeometry(
        track,
        [
          [-halfWidth, 0],
          [right, 0],
        ],
        { start, end, step: 1, transverseStep: twisting ? 1 : 2 },
      ),
      mat,
    );
    surface.name = 'Cast resin driving surface';
    surface.userData.drivingSurface = true;
    surface.userData.roadSurface = true;
    surface.userData.rightEdge = right;
    declareCollisionSolid(surface, {
      id: 'cast-resin-driving-surface',
      kind: 'deck',
      routeCoordinates,
    });
    surface.receiveShadow = true;
    group.add(surface);
    const thickness = new T.Mesh(
      sweepGeometry(
        track,
        [
          [-halfWidth, 0],
          [-halfWidth - 1.8, -1.4],
          [-halfWidth + 1.8, -4.2],
          [right - 1.8, -4.2],
          [right + 1.8, -1.4],
          [right, 0],
        ],
        { start, end, step: 4 },
      ),
      core,
    );
    // This open lower profile runs left to right, opposite the outer shell.
    // Flip winding without changing its vertices or banked quad diagonals.
    const undersideIndices = thickness.geometry.index;
    for (let j = 0; j < undersideIndices.count; j += 3) {
      const b = undersideIndices.getX(j + 1);
      undersideIndices.setX(j + 1, undersideIndices.getX(j + 2));
      undersideIndices.setX(j + 2, b);
    }
    thickness.geometry.computeVertexNormals();
    thickness.name = 'Thick cast resin sides and underside';
    declareCollisionSolid(thickness, {
      id: 'thick-cast-resin-sides-and-underside',
      kind: 'structure',
      routeCoordinates,
    });
    thickness.receiveShadow = true;
    group.add(thickness);
    for (const sign of [-1, 1]) {
      const curb = new T.Mesh(
        sweepGeometry(
          track,
          boxProfile(sign * (halfWidth + 0.75), 0.6, 1.5, 1.2),
          {
            start,
            end,
            step: 4,
          },
        ),
        materials.curb,
      );
      curb.name = 'Continuous cast resin curb';
      declareCollisionSolid(curb, {
        id: 'continuous-cast-resin-curb',
        kind: 'rail',
        roadBoundary: true,
        routeCoordinates,
      });
      curb.receiveShadow = true;
      group.add(curb);
    }
  }
  // Visible films are clipped to the exact same physical zone and road mesh.
  if (!shape) {
    const margins = [];
    const surfaces = group.children.filter(
      (mesh) => mesh.userData.drivingSurface,
    );
    for (const zone of track.sapZones)
      for (const surface of surfaces)
        for (const [a, b] of [
          [-13.9, zone.resinCenter - zone.resinHalfWidth],
          [zone.resinCenter + zone.resinHalfWidth, 13.9],
        ]) {
          const geometry = deckPatch(
            surface,
            a,
            b,
            zone.start,
            zone.end,
            0.045,
          );
          if (geometry.index.count) group.add(new T.Mesh(geometry, sap));
          else geometry.dispose();
          // The pale lip marks the actual safe-lane boundary, so the hazard
          // reads at driving speed without hiding where resistance begins.
          const edge =
            a < 0 && b <= zone.resinCenter ? [b - 0.42, b] : [a, a + 0.42];
          const margin = deckPatch(
            surface,
            ...edge,
            zone.start,
            zone.end,
            0.055,
          );
          if (margin.index.count) margins.push(margin);
          else margin.dispose();
        }
    mergeParts(group, margins, sapEdge, 'Sap flow / pale dry-lane margins');
  }
  group.traverse((o) => {
    if (o.material === sap) {
      o.receiveShadow = true;
      o.name = 'Flowing sap film';
      o.userData.sapFilm = true;
    }
  });
  if (!shape) {
    // A socket straddles each joint, except where its ends would overhang a
    // launch or receiving lip. Socket geometry faces out along local +X.
    const mounts = [];
    const turn = new T.Matrix4().makeRotationY(Math.PI);
    for (let s = jointSpacing / 2; s < track.length; s += jointSpacing) {
      if (track.isGap(s - 3) || track.isGap(s + 3)) continue;
      const frame = track.sample(s);
      for (const side of [-1, 1]) {
        const matrix = new T.Matrix4().makeRotationFromQuaternion(
          frame.quaternion,
        );
        if (side < 0) matrix.multiply(turn);
        matrix.setPosition(framePoint(frame, side * halfWidth, 0));
        mounts.push(matrix);
      }
    }
    const sockets = new T.InstancedMesh(
      createResinClampGeometry(),
      materials.clamp,
      mounts.length,
    );
    sockets.name = 'Bronze rail saddles';
    sockets.receiveShadow = true;
    mounts.forEach((matrix, i) => sockets.setMatrixAt(i, matrix));
    sockets.computeBoundingSphere();
    group.add(declareCollisionSolid(sockets, false));
  }
  // Full-width chevrons identify the entire 28 m launch apron.
  const guideParts = [];
  const surfaces = group.children.filter(
    (mesh) => mesh.userData.drivingSurface,
  );
  function mark(x0, x1, start, end, shape) {
    for (const surface of surfaces) {
      const part = deckPatch(surface, x0, x1, start, end, 0.13, shape);
      if (part.index.count) guideParts.push(part);
      else part.dispose();
    }
  }
  for (const jump of track.jumps) {
    const center = 0;
    const span = halfWidth - 1.4;
    for (
      let distance = jump.takeoff - 150;
      distance < jump.takeoff - 12;
      distance += 24
    ) {
      for (const side of [-1, 1]) {
        const arrow = [
          [center, distance + 3],
          [center + side * span, distance - 2],
          [center + side * span, distance - 0.1],
          [center, distance + 4.9],
        ];
        mark(center - span, center + span, distance - 2, distance + 5, arrow);
      }
    }
    mark(
      -halfWidth + 0.5,
      halfWidth - 0.5,
      jump.takeoff - 3.2,
      jump.takeoff - 1.5,
    );
    mark(
      -halfWidth + 0.5,
      halfWidth - 0.5,
      jump.landingStart + 2,
      jump.landingStart + 5,
    );
  }
  mergeParts(
    group,
    guideParts,
    guide,
    'Advance jump lane and landing guidance',
  );
  if (!shape) {
    for (const mesh of group.children) {
      const deck = mesh.userData.drivingSurface;
      if (!deck && mesh.material !== core && mesh.material !== materials.curb)
        continue;
      const { position, roadCoord } = mesh.geometry.attributes;
      const attribute = new T.BufferAttribute(
        new Float32Array(position.count * (deck ? 3 : 1)),
        deck ? 3 : 1,
      );
      const point = new T.Vector3();
      let station, frame;
      for (let i = 0; i < position.count; i++) {
        const s = roadCoord.getX(i);
        if (s !== station) {
          station = s;
          frame = track.sample(s);
        }
        if (deck)
          attribute.setXYZ(i, frame.right.x, frame.right.y, frame.right.z);
        else
          attribute.setX(
            i,
            point
              .fromBufferAttribute(position, i)
              .sub(frame.position)
              .dot(frame.up),
          );
      }
      mesh.geometry.setAttribute(
        deck ? 'resinAcross' : 'castHeight',
        attribute,
      );
    }
  }
  return {
    group,
    setReflection: materials.setReflection,
    update({ time, settings }) {
      materials.update({
        time,
        quality: settings.quality,
        reducedMotion: settings.reducedMotion,
      });
    },
    dispose() {
      group.traverse((object) => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      materials.dispose();
      group.clear();
    },
  };
}
