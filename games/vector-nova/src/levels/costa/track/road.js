import * as T from 'three';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { grade, span } from '../bridges.js';
import { disposeScene } from '../batch.js';
import { visitSkin } from './skin.js';
import { italianFinish } from './finish.js';
import { machinery } from './lifts.js';

export function createCostaRoad({ track, shape }) {
  const group = new T.Group();
  group.name = 'Costa Aurea / Strada del Sole';
  const finish = shape
    ? {
        deck: new T.MeshStandardMaterial({ color: '#9399a4' }),
        rail: new T.MeshStandardMaterial({ color: '#2954ae' }),
        structure: new T.MeshStandardMaterial({ color: '#626268' }),
      }
    : italianFinish(track);
  const pivots = new Map(),
    motors = [],
    staticSpans = [];
  for (const j of track.bridges) {
    const pivot = new T.Group();
    pivot.position.copy(track.sample(j.takeoff - span).position);
    group.add(pivot);
    pivots.set(j, pivot);
    if (!shape) motors.push(machinery(group, j, pivot));
  }
  visitSkin(track, (id, geo, { kind, roadBoundary }, moving) => {
    const o = new T.Mesh(geo, finish[kind]);
    o.name = 'Costa / ' + id;
    o.castShadow = o.receiveShadow = true;
    o.userData.drivingSurface = o.userData.roadSurface = kind === 'deck';
    if (moving) {
      const pivot = pivots.get(moving),
        p = pivot.position;
      geo.translate(-p.x, -p.y, -p.z);
      pivot.add(o);
    } else {
      declareCollisionSolid(o, {
        id,
        kind,
        roadBoundary,
        routeCoordinates: { attribute: 'roadCoord', distance: 0, lateral: 1 },
      });
      geo.computeBoundingBox();
      staticSpans.push(o);
      group.add(o);
    }
  });
  function update({ time = 0, camera } = {}) {
    // Fog fully obscures the far end of the gulf. Exclude distant scenery
    // from the ship's local shadow pass even when a long bank spans the map.
    if (camera)
      for (const mesh of staticSpans) {
        const d = mesh.geometry.boundingBox.distanceToPoint(camera.position);
        mesh.castShadow = d < 440;
        mesh.visible = d < 3150;
      }
    for (const [j, pivot] of pivots) {
      const slope = grade(j, time);
      pivot.rotation.x = -Math.atan(slope);
      pivot.scale.z = Math.hypot(1, slope);
    }
    for (const motor of motors) motor(time);
  }
  update();
  fadeSunShadowEdges(group);
  return {
    group,
    update,
    dispose() {
      disposeScene(group);
      finish.grain?.dispose();
    },
  };
}
