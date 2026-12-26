import * as T from 'three';

// Bake small fixtures, trim and their own illumination into a single solid.
// Keep the normal and reflection response of the shared night environment.
export function enamel() {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.39,
    roughness: 0.32,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float lumen; varying float lightLevel;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\n lightLevel = lumen;',
      );
    shader.fragmentShader =
      'varying float lightLevel;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += lightLevel * vColor.rgb;',
      );
  };
  return material;
}

export const turn = 2 * Math.PI;
export function assembly() {
  const position = [],
    normal = [],
    color = [],
    lumen = [],
    indices = [];
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 14, 9);
  const point = new T.Vector3(),
    rgb = new T.Color(),
    transform = new T.Matrix4(),
    n = new T.Matrix3();
  const scale = new T.Vector3(),
    rotation = new T.Quaternion(),
    angles = new T.Euler();
  function fit(g, pigment, light = 0, matrix = null) {
    rgb.set(pigment);
    const start = lumen.length;
    if (matrix) n.getNormalMatrix(matrix);
    const { position: p, normal: v } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      if (matrix) point.applyMatrix4(matrix);
      position.push(point.x, point.y, point.z);
      point.fromBufferAttribute(v, i);
      if (matrix) point.applyNormalMatrix(n);
      normal.push(point.x, point.y, point.z);
      color.push(rgb.r, rgb.g, rgb.b);
      lumen.push(light);
    }
    for (const i of g.index.array) indices.push(i + start);
  }
  function shape(g, x, y, z, w, h, d, c, l = 0, rx = 0, ry = 0, rz = 0) {
    transform.compose(
      point.set(x, y, z),
      rotation.setFromEuler(angles.set(rx, ry, rz)),
      scale.set(w, h, d),
    );
    fit(g, c, l, transform);
  }
  const box = (...args) => shape(cube, ...args);
  const oval = (...args) => shape(ball, ...args);
  function stem(
    points,
    radius,
    c,
    light = 0,
    tip = radius,
    segments = points.length * 3,
    sides = 7,
  ) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    const tube = new T.TubeGeometry(curve, segments, 1, sides);
    const p = tube.attributes.position;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        center = curve.getPointAt(t);
      for (let j = 0; j <= sides; j++) {
        const at = i * (sides + 1) + j;
        point
          .fromBufferAttribute(p, at)
          .sub(center)
          .multiplyScalar(T.MathUtils.lerp(radius, tip, t))
          .add(center);
        p.setXYZ(at, point.x, point.y, point.z);
      }
    }
    tube.computeVertexNormals();
    fit(tube, c, light);
    tube.dispose();
  }
  function build() {
    cube.dispose();
    ball.dispose();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setAttribute('lumen', new T.Float32BufferAttribute(lumen, 1));
    g.setIndex(indices);
    return g;
  }
  return { fit, box, oval, stem, build };
}

export function place(group, geometry, material, frames) {
  const mesh = new T.InstancedMesh(geometry, material, frames.length);
  frames.forEach((m, i) => mesh.setMatrixAt(i, m));
  group.add(mesh);
  return mesh;
}

// Upright frames for the pedestrian streets and train, even where the track banks.
export function address(track, s, x = 0, dy = 0) {
  const { position, tangent } = track.sample(s);
  const yaw = Math.atan2(tangent.x, tangent.z);
  const m = new T.Matrix4().makeRotationY(yaw);
  return m.setPosition(
    position.x + x * Math.cos(yaw),
    position.y + dy,
    position.z - x * Math.sin(yaw),
  );
}
