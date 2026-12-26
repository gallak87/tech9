import * as T from 'three';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import { jackpotFinish } from './finish.js';
import { visitSkin } from './skin.js';

// Sample the bank just outside each row as well as inside. Both sides of a
// sector boundary then agree on the direction of every reflected light.
function polishNormals(track, geo) {
  const {
    rows,
    columns: [count],
  } = geo.userData.sweep;
  const { normal, roadCoord } = geo.attributes;
  const across = new T.BufferAttribute(new Float32Array(normal.count * 3), 3);
  const n = new T.Vector3();
  for (let row = 0; row < rows; row++) {
    const s = roadCoord.getX(row * count);
    const { right } = track.sample(s);
    const before = track.sample(s - 0.5);
    const after = track.sample(s + 0.5);
    const travel = after.position.sub(before.position);
    const twist = after.right.sub(before.right);
    for (let col = 0; col < count; col++) {
      const k = row * count + col;
      n.copy(travel)
        .addScaledVector(twist, roadCoord.getY(k))
        .cross(right)
        .normalize();
      normal.setXYZ(k, n.x, n.y, n.z);
      across.setXYZ(k, right.x, right.y, right.z);
    }
  }
  geo.setAttribute('acrossRoad', across);
}

export function createJackpotRoad({ track, shape = false }) {
  const group = new T.Group();
  group.name = 'Jackpot Boulevard / obsidian viaduct';
  const finish = shape ? null : jackpotFinish(track);
  const deck = finish?.deck ?? new T.MeshStandardMaterial({ color: '#55565a' });
  const rail = finish?.rail ?? new T.MeshStandardMaterial({ color: '#971637' });
  const beam = finish?.beam ?? new T.MeshStandardMaterial({ color: '#424558' });
  const cap = finish?.cap ?? beam;
  const materials = new Set([deck, rail, beam, cap]);
  visitSkin(track, (id, geo, { kind, roadBoundary }) => {
    const mat =
      kind === 'deck'
        ? deck
        : kind === 'rail'
          ? rail
          : geo.attributes.roadCoord
            ? beam
            : cap;
    if (finish && kind === 'deck') polishNormals(track, geo);
    const o = new T.Mesh(geo, mat);
    o.name = 'Jackpot Boulevard / ' + id;
    o.castShadow = o.receiveShadow = true;
    o.userData.drivingSurface = o.userData.roadSurface = kind === 'deck';
    declareCollisionSolid(o, {
      id,
      kind,
      roadBoundary,
      routeCoordinates: geo.attributes.roadCoord
        ? { attribute: 'roadCoord', distance: 0, lateral: 1 }
        : undefined,
    });
    group.add(o);
  });
  fadeSunShadowEdges(group);
  return {
    group,
    setReflection(texture) {
      if (!finish) return;
      for (const m of materials) {
        m.envMap = texture;
        m.needsUpdate = true;
      }
    },
    update({ time = 0, settings } = {}) {
      if (finish) finish.clock.value = settings?.reducedMotion ? 0 : time * 3.2;
    },
    dispose() {
      for (const o of group.children) o.geometry.dispose();
      for (const m of materials) {
        m.envMap = null;
        m.dispose();
      }
      finish?.grain.dispose();
      group.clear();
    },
  };
}
