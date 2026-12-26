import * as T from 'three';
import { seededRandom } from '../../../track/geometry.js';

// The leaves stay attached to a strip of road coordinates, so they move
// past the canopy at wind speed even when the chase rig pans or rolls.
export function createLeafDrift(track) {
  const mesh = new T.BufferGeometry();
  const xyz = [],
    indices = [];
  const points = [
    [-0.11, -0.95],
    [0.05, -0.39],
    [-0.65, -0.52],
    [-0.43, -0.27],
    [-1, 0.13],
    [-0.48, 0.11],
    [-0.67, 0.77],
    [-0.17, 0.31],
    [0, 1.1],
    [0.18, 0.31],
    [0.67, 0.77],
    [0.48, 0.11],
    [1, 0.13],
    [0.43, -0.27],
    [0.65, -0.52],
    [0.11, -0.39],
    [0, -0.95],
  ];
  xyz.push(0, 0, 0.13);
  for (const [i, [x, y]] of points.entries()) {
    xyz.push(x, y, x * x * 0.27);
    indices.push(0, i + 1, 1 + ((i + 1) % points.length));
  }
  mesh.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  mesh.setIndex(indices);
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const group = new T.InstancedMesh(mesh, mat, 240);
  group.name = 'Momiji / drifting maple leaves';
  group.frustumCulled = false;
  const pose = new T.Object3D(),
    rand = seededRandom(7474);
  const colors = [0xfe360b, 0xff8e0f, 0xc61104, 0x980e06, 0xffc236];
  const wind = Array.from({ length: group.count }, (_, i) => {
    group.setColorAt(i, new T.Color(colors[i % colors.length]));
    return {
      phase: rand() * 6.28,
      depth: rand() * 26,
      offset: (rand() - 0.5) * 55,
      scale: 0.08 + 0.23 * rand(),
    };
  });
  let start = -Infinity;
  const ribbon = [];
  return {
    group,
    update({ state, settings, motion, camera }, time) {
      group.visible = !!state && !settings?.reducedMotion;
      if (!group.visible) return;
      const s = state.distance;
      const burst = motion?.sling?.active;
      if (s < start || s >= start + 30) {
        start = Math.floor(s / 30) * 30;
        for (let i = 0; i < 8; i++) {
          const station = start - 60 + i * 30;
          const wrapped = (station + track.length) % track.length;
          const trees =
            wrapped < track.landmarks.cascade + 240 ||
            wrapped > track.landmarks.shore + 420;
          // Recycle only the strip behind the camera as the ship advances.
          const slot = T.MathUtils.euclideanModulo(station / 30, 8);
          ribbon[slot] = { ...track.sample(station), trees };
        }
      }
      let count = 0;
      for (let i = 0; i < wind.length; i++) {
        const f = ribbon[i % ribbon.length];
        if (!f.trees || (!burst && i % 3)) continue;
        const { phase, scale, depth, offset } = wind[i];
        const a = phase + time;
        const height =
          (phase * 5 + 25 - ((time * (1.3 + 0.22 * scale)) % 25)) % 25;
        const pull = burst ? 11 * Math.sin(a) : 0;
        pose.position
          .copy(f.position)
          .addScaledVector(f.tangent, depth + 3 * Math.sin(a * 0.73))
          .addScaledVector(f.right, offset + 3 * Math.cos(a) + pull)
          .addScaledVector(f.up, height);
        // Keep nearby leaves smaller than a road cue, including in cockpit.
        const range = pose.position.distanceTo(camera.position);
        const fade = T.MathUtils.smoothstep(range, 3, 24);
        pose.scale.setScalar(
          scale * 0.7 * fade * Math.min(1, height, 25 - height),
        );
        pose.rotation.set(2.3 * a, phase + 2 * a, 1.1 * a);
        pose.updateMatrix();
        group.setMatrixAt(count++, pose.matrix);
      }
      group.count = count;
      group.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group.dispose();
      mesh.dispose();
      mat.dispose();
    },
  };
}
