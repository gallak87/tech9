import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { disposeGroup } from '../../../pickups/geometry.js';
import { boxProfile, sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { createWard } from '../environment/carpentry.js';
import {
  villageMaterial,
  GOLD,
  LACQUER,
} from '../environment/village-material.js';
import { guardWidth, guardHeight, visitSkin } from './skin.js';
import { passFinish } from './finish.js';

// Take derivatives across the bank at the actual shoulder instead of
// averaging in the longitudinal slope of adjacent triangles at each split.
function roadNormals(track, geo) {
  const { normal, roadCoord } = geo.attributes;
  const across = new T.BufferAttribute(new Float32Array(normal.count * 3), 3);
  for (let i = 0; i < normal.count; i++) {
    const { right, up } = track.sampleSurface(
      roadCoord.getX(i),
      roadCoord.getY(i),
    );
    normal.setXYZ(i, up.x, up.y, up.z);
    across.setXYZ(i, right.x, right.y, right.z);
  }
  geo.setAttribute('acrossRoad', across);
}

function handrail(track, side, range) {
  const x = side * (track.width + guardWidth) * 0.5;
  const parts = [
    [
      [x - guardWidth / 2, 0],
      [x - guardWidth / 2, 0.48],
      [x + guardWidth / 2, 0.48],
      [x + guardWidth / 2, 0],
    ],
    boxProfile(x, 0.97, 0.42, 0.23),
    boxProfile(x, guardHeight - 0.17, 0.68, 0.34),
  ].map((profile) => {
    const geo = sweepGeometry(track, profile, range);
    const { rows } = geo.userData.sweep;
    const height = new Float32Array(geo.attributes.position.count);
    for (let i = 0; i < height.length; i++)
      height[i] = profile[Math.floor(i / (2 * rows)) + (i % 2)][1];
    geo.setAttribute('railY', new T.BufferAttribute(height, 1));
    return geo;
  });
  const geo = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geo;
}

function post(material, lit) {
  const b = createWard();
  b.place({ x: 0, y: 0, z: 0, yaw: 0 });
  b.box(0, 0.39, 0, 0.81, 1.57, 0.65, 0xb62d12, LACQUER);
  b.box(0, 0.46, 0, 0.89, 0.21, 0.74, 0x47292b);
  b.box(0, 1.93, 0, 0.89, 0.16, 0.75, 0xd99147, GOLD);
  if (lit) {
    b.lantern(0, 2.11, 0, 0.46);
    b.box(0, 3.34, 0, 0.35, 0.15, 0.35, 0xf6b652, GOLD);
  } else b.box(0, 2.09, 0, 0.62, 0.18, 0.56, 0x47292b);
  return b.mesh(material, lit ? 'Bonbori' : 'Balusters');
}

function balusters(track, range, posts, group) {
  const { start, end } = range;
  const stations = [[], []];
  for (let s = Math.ceil(start / 8) * 8; s < end; s += 8) {
    if (
      track.jumps.some(
        (j) => Math.abs(s - j.takeoff) < 4 || Math.abs(s - j.landingStart) < 4,
      )
    )
      continue;
    stations[s % 32 === 0 ? 1 : 0].push(s);
  }
  for (const j of track.jumps) {
    if (end === j.takeoff) stations[1].push(end - 0.39);
    if (start === j.landingStart) stations[1].push(start + 0.39);
  }
  posts.forEach(({ geometry, material, name }, index) => {
    const points = stations[index];
    if (!points.length) return;
    const mesh = new T.InstancedMesh(geometry, material, points.length * 2);
    mesh.name = 'Momiji / ' + name;
    const matrix = new T.Matrix4();
    let k = 0;
    for (const s of points) {
      const f = track.sample(s);
      matrix.makeRotationFromQuaternion(f.quaternion);
      for (const side of [-1, 1]) {
        matrix.setPosition(
          framePoint(f, (side * (track.width + guardWidth)) / 2, 0),
        );
        mesh.setMatrixAt(k++, matrix);
      }
    }
    mesh.computeBoundingBox();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
}

export function createMomijiRoad({ track, shape = false }) {
  const group = new T.Group();
  group.name = 'Momiji / lacquer viaduct';
  const finish = shape ? null : passFinish(track);
  const deck = finish?.deck ?? new T.MeshStandardMaterial({ color: 0x76787f });
  const rail = finish?.rail ?? new T.MeshStandardMaterial({ color: 0xc33318 });
  const beam = new T.MeshStandardMaterial({ color: 0x64352b, roughness: 0.67 });
  const piers = new T.MeshStandardMaterial({
    color: 0x935040,
    roughness: 0.83,
  });
  const fittings = shape ? null : villageMaterial();
  const posts = shape ? null : [post(fittings, false), post(fittings, true)];
  visitSkin(track, (id, geo, { kind, roadBoundary }, guard) => {
    if (finish && guard) {
      geo.dispose();
      geo = handrail(track, guard.side, guard.range);
      if (guard.side > 0) balusters(track, guard.range, posts, group);
    }
    if (finish && kind === 'deck') roadNormals(track, geo);
    const material =
      kind === 'deck'
        ? deck
        : kind === 'rail'
          ? rail
          : id.startsWith('piers')
            ? piers
            : beam;
    const mesh = new T.Mesh(geo, material);
    mesh.name = 'Momiji / ' + id;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.drivingSurface = mesh.userData.roadSurface = kind === 'deck';
    declareCollisionSolid(mesh, {
      id,
      kind,
      roadBoundary,
      routeCoordinates: geo.attributes.roadCoord
        ? { attribute: 'roadCoord', distance: 0, lateral: 1 }
        : undefined,
    });
    geo.computeBoundingBox();
    group.add(mesh);
  });
  // The shared device and grid groups are attached to the road later.
  const spans = group.children.slice();
  fadeSunShadowEdges(group);
  return {
    group,
    setReflection(texture) {
      for (const material of [deck, rail]) {
        material.envMap = texture;
        material.needsUpdate = true;
      }
    },
    update({ camera } = {}) {
      if (!camera) return;
      for (const mesh of spans) {
        const d = (
          mesh.boundingBox ?? mesh.geometry.boundingBox
        ).distanceToPoint(camera.position);
        mesh.castShadow = d < 378;
        mesh.visible = d < (mesh.isInstancedMesh ? 770 : 2800);
      }
    },
    dispose() {
      deck.envMap = rail.envMap = null;
      for (const mesh of spans) if (mesh.isInstancedMesh) mesh.dispose();
      disposeGroup(group);
      group.clear();
      finish?.dispose();
    },
  };
}
