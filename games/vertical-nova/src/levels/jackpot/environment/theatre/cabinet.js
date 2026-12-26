import * as T from 'three';
import {
  workshop,
  brass,
  black,
  red,
  gold,
  bronze,
} from '../games/workshop.js';

export { brass, black, red, gold, bronze };
export const honey = [1, 0.46, 0.114, 0.25, 2.2, 0],
  pearl = [1, 0.81, 0.44, 0.1, 3.4, 0];
export const ice = [0.04, 0.86, 1, 0.15, 2.4, 0],
  rose = [1, 0.012, 0.111, 0.12, 2.1, 0];
export const velvet = [0.192, 0.003, 0.017, 0.13, 0.08, 6];
export const midnight = [0.014, 0.017, 0.045, 0.36, 0.075, 6];
export const turn = Math.PI * 2;
export const V = (x, y, z) => new T.Vector3(x, y, z);

export function cabinet() {
  const { fit, cut, assemble } = workshop();
  function panel(finish, x, y, z, w, h, d, a = 0) {
    return fit(
      finish,
      new T.BoxGeometry(w, h, d).rotateZ(a).translate(x, y, z),
    );
  }
  function rod(finish, start, end, radius, r2 = radius, steps = 8) {
    const dir = end.clone().sub(start),
      center = end.clone().lerp(start, 0.5);
    const g = new T.CylinderGeometry(r2, radius, dir.length(), steps, 1, true);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()),
    );
    return fit(finish, g.translate(...center));
  }
  function line(finish, a, b, c, d, z, r, r2 = r) {
    return rod(finish, V(a, b, z), V(c, d, z), r, r2);
  }
  // Sweep the moulding in the face plane. Its profile can include a
  // recessed trench of lamps. Each lamp's phase follows real arc length.
  function mould(path, profile, phase = 0) {
    for (let k = 1; k < profile.length; k++) {
      const [u0, z0] = profile[k - 1],
        [u1, z1, finish] = profile[k];
      const points = [],
        normals = [],
        indices = [];
      let s = phase;
      const lamps = [];
      for (let i = 0; i < path.length; i++) {
        const [x, y, u, v] = path[i];
        if (i) s += Math.hypot(x - path[i - 1][0], y - path[i - 1][1]);
        const n = V(u * (z1 - z0), v * (z1 - z0), u0 - u1).normalize();
        for (const [r, z, t] of [
          [u0, z0, -1],
          [u1, z1, 1],
        ]) {
          points.push(x + r * u, y + r * v, z);
          normals.push(...n);
          lamps.push(s, t, 5);
        }
        const a = i * 2;
        if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
      g.setIndex(indices);
      fit(finish ?? honey, g);
      if (!finish)
        g.setAttribute('finish', new T.Float32BufferAttribute(lamps, 3));
    }
  }
  function halo(x, y, r, profile, segments = 72, phase = 0) {
    mould(
      Array.from({ length: segments + 1 }, (_, i) => {
        const a = (-i * turn) / segments,
          u = Math.cos(a),
          v = Math.sin(a);
        return [x + r * u, y + r * v, u, v];
      }),
      profile,
      phase,
    );
  }
  return { fit, cut, assemble, panel, line, rod, mould, halo };
}

// Cache a single carved module per style, and group its copies by city
// block so the mirror and the forward view can cull them independently.
export function install(group, material) {
  const styles = new Map();
  function place(name, make, matrix) {
    if (!styles.has(name))
      styles.set(name, { geometry: make(), bins: new Map() });
    const { bins } = styles.get(name);
    const [x, , z] = matrix.elements.slice(12);
    const bin = [Math.floor(x / 410), Math.floor(z / 410)].join('/');
    if (!bins.has(bin)) bins.set(bin, []);
    bins.get(bin).push(matrix);
  }
  function build() {
    for (const { geometry, bins } of styles.values())
      for (const copies of bins.values()) {
        const mesh = new T.InstancedMesh(geometry, material, copies.length);
        mesh.name = geometry.name;
        copies.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
  }
  return { place, build };
}
