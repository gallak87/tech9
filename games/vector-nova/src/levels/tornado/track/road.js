import { signals } from '../environment/works.js';
import * as T from 'three';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { highwayFinish } from './finish.js';
import { visitSkin } from './skin.js';

export function createTornadoRoad({ track, shape = false, view }) {
  const group = new T.Group();
  group.name = 'Tornado Alley / county highway';
  const pavement =
    !shape && view?.renderer ? highwayFinish(view.renderer, track) : null;
  const deck =
    pavement?.material ?? new T.MeshStandardMaterial({ color: '#55565a' });
  const concrete = new T.MeshStandardMaterial({
    color: '#827c70',
    roughness: 0.83,
  });
  const underside = new T.MeshStandardMaterial({
    color: '#693d30',
    metalness: 0.38,
    roughness: 0.52,
  });
  const steel = new T.MeshStandardMaterial({
    color: '#aaa9a0',
    roughness: 0.34,
    metalness: 0.64,
  });
  const socket = new T.MeshStandardMaterial({
    color: '#4b4542',
    roughness: 0.46,
    metalness: 0.74,
  });
  const lamp = new T.MeshBasicMaterial({
    color: new T.Color('#ff9d39').multiplyScalar(3.3),
  });
  const signal = new T.MeshBasicMaterial({
    color: new T.Color('#f0fffc').multiplyScalar(3.7),
  });
  const rust = new T.MeshStandardMaterial({ color: '#c45e22' });
  const h = track.width / 2;
  const meshes = [];
  function add(name, g, m) {
    const o = new T.Mesh(g, m);
    o.name = 'Tornado Alley / ' + name;
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    meshes.push(o);
    return o;
  }
  visitSkin(track, (id, g, { kind, roadBoundary }) => {
    const o = add(
      id,
      g,
      kind === 'deck' ? deck : kind === 'rail' ? concrete : underside,
    );
    o.userData.drivingSurface = o.userData.roadSurface = kind === 'deck';
    declareCollisionSolid(o, {
      id,
      kind,
      roadBoundary,
      routeCoordinates: g.attributes.roadCoord
        ? { attribute: 'roadCoord', distance: 0, lateral: 1 }
        : undefined,
    });
  });
  const unit = new T.BoxGeometry(),
    batches = new Map();
  function box(m, f, x, y, w, height, d) {
    if (!batches.has(m)) batches.set(m, []);
    batches
      .get(m)
      .push(
        new T.Matrix4().compose(
          framePoint(f, x, y),
          f.quaternion,
          new T.Vector3(w, height, d),
        ),
      );
  }
  for (const run of track.supportedRanges) {
    for (const side of [-1, 1]) {
      // Stamped W rail with a turned upper lip. The steel follows the local
      // surface, including inverted brackets on the storm gantry.
      const g = sweepGeometry(
        track,
        [
          [0.43, 0.72],
          [0.06, 0.9],
          [0.06, 1.16],
          [0.42, 1.34],
          [0.06, 1.53],
          [0.06, 1.85],
          [0.41, 2.04],
          [0.76, 2.04],
        ].map(([x, y]) => [(x + h) * side, y]),
        { ...run, step: 4 },
      );
      if (side < 0) {
        const a = g.index.array;
        for (let i = 0; i < a.length; i += 3)
          [a[i], a[i + 1]] = [a[i + 1], a[i]];
        g.computeVertexNormals();
      }
      add('Galvanized rail', g, steel);
    }
  }
  for (let s = 5; s < track.length; s += 7) {
    if (track.isGap(s)) continue;
    const f = track.sample(s);
    for (const sign of [-1, 1]) {
      box(socket, f, sign * (h + 0.77), 0.78, 0.55, 2.88, 0.54);
      if ((s - 19) % 28 === 0) {
        box(socket, f, sign * (h + 0.06), 1.5, 0.52, 0.92, 3.7);
        box(lamp, f, sign * (h - 0.23), 1.54, 0.12, 0.38, 2.84);
      }
    }
  }
  for (const { f, landing, x, height } of signals(track)) {
    box(underside, f, x, 0, 5, 6, 5);
    box(steel, f, x, height * 0.5, 2.35, height, 2.5);
    box(landing ? signal : lamp, f, x, height * 0.66, 2.75, height * 0.47, 2.9);
    box(socket, f, x, height * 0.91, 3.12, 0.66, 3.2);
    box(rust, f, x, height * 0.96, 2.8, height * 0.1, 3);
  }
  for (const [material, list] of batches) {
    const batch = new T.InstancedMesh(unit, material, list.length);
    batch.name =
      'Tornado Alley / ' +
      (material === signal
        ? 'receiver lights'
        : material === lamp
          ? 'amber markers'
          : 'highway fixtures');
    list.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
    batch.receiveShadow = batch.castShadow =
      material.isMeshStandardMaterial === true;
    group.add(batch);
    meshes.push(batch);
  }
  fadeSunShadowEdges(group);
  return {
    group,
    ready: pavement?.ready,
    dispose() {
      for (const o of meshes)
        if (o.isInstancedMesh) o.dispose();
        else o.geometry.dispose();
      unit.dispose();
      pavement?.dispose();
      for (const m of batches.keys()) m.dispose();
      concrete.dispose();
      if (!pavement) deck.dispose();
      group.clear();
    },
  };
}
