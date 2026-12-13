import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import * as T from 'three';
import {
  bindThermalDeck,
  createWorksRailLamp,
} from '@worldkit/environment/industrial';
import { buildHelionRoad } from '../../helion/track/index.js';

export function createBreachRoad({ track, settings, view }) {
  // Match the repeating 14 m radiator roots along both edges.
  const pitch = 14;
  let fittings;
  const lens = new T.MeshStandardMaterial({
    color: 0xffe0a0,
    emissive: 0xffb151,
    emissiveIntensity: 2.45,
  });
  const road = buildHelionRoad(track, {
    settings,
    renderer: view?.renderer,
    featherSegments: 3,
    finishPanels({ ceramicMaterials, graphite, copperEdge, copper }) {
      for (const mat of ceramicMaterials)
        bindThermalDeck(mat, { halfWidth: track.width / 2, pitch });
      copper.roughness = 0.33;
      fittings = { dark: graphite, steel: copperEdge, fixture: lens };
    },
  });
  road.group.userData.finishDevice = (_device, { dark }) => {
    if (dark) {
      dark.metalness = 0.19;
      dark.roughness = 0.76;
    }
  };
  const matrices = [];
  const socket = new T.Object3D();
  for (let s = 10; s < track.length; s += pitch) {
    const frame = track.sample(s);
    for (const side of [-1, 1]) {
      if (track.gapAt(s) && side === 1) continue;
      socket.position
        .copy(frame.position)
        .addScaledVector(frame.right, side * (track.width / 2 + 0.11))
        .addScaledVector(frame.up, -0.035);
      socket.quaternion.copy(frame.quaternion);
      if (side < 0) socket.rotateY(Math.PI);
      socket.scale.set(0.95, 0.72, 1.12);
      socket.updateMatrix();
      matrices.push(socket.matrix.clone());
    }
  }
  const lamps = createWorksRailLamp();
  for (const { kind, geometry } of lamps) {
    const row = new T.InstancedMesh(geometry, fittings[kind], matrices.length);
    row.name = 'Breach / recessed thermal shield ' + kind;
    matrices.forEach((matrix, i) => row.setMatrixAt(i, matrix));
    road.group.add(row);
  }
  const release = road.dispose;
  let disposed = false;
  road.dispose = road.group.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    release();
    for (const { geometry } of lamps) geometry.dispose();
    lens.dispose();
  };
  fadeSunShadowEdges(road.group);
  return road;
}
