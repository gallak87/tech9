import * as T from 'three';

export function shine(material, state, tail) {
  material.uniforms.crack.value = state.crack;
  material.uniforms.fade.value =
    1 - T.MathUtils.smoothstep(state.separation, 0, tail);
  material.visible = state.crack > 0 && state.separation < tail;
}

// A continuous deformation through the nine authored blocks leaves matching
// faults on neighbouring pieces. Change the widths and incline of the columns,
// scallop the cornice, and open deeper blue hollows between the pale faces.
export function shapeCalvingFace(object, index, chip, light) {
  const geometry = object.children[0].geometry;
  const { position, color } = geometry.attributes;
  const stress = new Float32Array(position.count * 3);
  const { sin, cos } = Math;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const side = z - (index - 4) * 47;
    const depth = T.MathUtils.smoothstep(-x, -12, 40);
    const ridge =
      sin(0.061 * z + 0.013 * y) +
      0.58 * cos(0.093 * y + 0.072 * z) +
      0.27 * sin(0.41 * z - 0.07 * y);
    const cornice = T.MathUtils.smoothstep(y, 74, 158);
    // The six smaller plates sit on the outer face. Pinch each at a
    // different oblique break instead of exposing level, flat bottoms.
    const flake = chip ? z + 143 - index * 51 : 0;
    const base = chip
      ? 1 - T.MathUtils.smoothstep(y, 18 + index * 15, 36 + index * 15)
      : 0;
    const cross = chip ? x + 33 : 0;
    const slope = index % 2 ? -0.91 : 0.83;
    position.setXYZ(
      i,
      x -
        depth * (10 + 8 * ridge + cornice * 6) +
        (chip ? -4 + 0.25 * flake - 0.42 * base * cross : 0),
      y * 1.4 +
        8 * sin(z * 0.045 + 0.012 * y) +
        3 * ridge +
        cornice * 10 * cos(z * 0.023) +
        flake * slope +
        0.39 * cross,
      z +
        11 * sin(z * 0.042 + 0.006 * y) +
        7 * sin(y * 0.033 + z * 0.008) +
        3 * ridge +
        0.096 * (y - 60) -
        base * (0.52 * flake + 4 * slope),
    );
    const occlusion = chip ? 0.87 : 0.34 + 0.66 * depth;
    const snow = T.MathUtils.smoothstep(y + ridge * 13, 83, 149);
    color.setXYZ(
      i,
      color.getX(i) * occlusion * (0.63 + snow * 0.83),
      color.getY(i) * occlusion * (0.88 + snow * 0.52),
      color.getZ(i) * occlusion * (1.08 + snow * 0.26),
    );
    stress.set([24 - side, 158 - y, index * 1.43], i * 3);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  if (!chip && index < 8) {
    geometry.setAttribute('stress', new T.BufferAttribute(stress, 3));
    const seam = new T.Mesh(geometry, light);
    seam.name = 'Propagating fracture seam';
    object.add(seam);
  }
  object.pivot = geometry.boundingBox.getCenter(new T.Vector3());
  return { object, index, chip };
}

export function releaseCalvingFace({ object, index, chip }, separation) {
  // The fracture races out from a weak central column. Small fragments spall
  // first. Each slab tumbles around its own centre rather than the cavern.
  const spin = Math.sin(index * 3.72 + 1.3);
  const delay = chip
    ? index * 0.014
    : Math.abs(index - 3) * 0.069 + 0.054 * (1 + spin);
  const t = Math.max(0, (separation - delay) / (1 - delay));
  const fall = t * t;
  object.position.set(
    -t * (chip ? 66 + index * 3 : 39 + spin * 11),
    -fall * (chip ? 215 : 318 + index * 6),
    t * spin * (chip ? 28 : 12),
  );
  object.rotation.set(
    t * spin * (chip ? 1.56 : 0.29),
    t * Math.sin(index * 2.7) * (chip ? 0.88 : 0.28),
    t * (chip ? 0.85 : -0.16 + 0.23 * spin),
  );
}
