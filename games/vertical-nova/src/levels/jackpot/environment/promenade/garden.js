import * as T from 'three';

const tau = 2 * Math.PI;
const bronze = [0.29, 0.11, 0.04],
  gold = [1.25, 0.51, 0.115],
  enamel = [0.034, 0.021, 0.027];
const light = [7, 3.67, 1.2];

// Radial profiles for brass planters, uplights, tapered trunks and lanterns.
// The trees bend in two axes. Each rib of a frond has its own sweep and sag.
function sculpture() {
  const positions = [],
    colors = [],
    uv = [],
    kinds = [],
    indices = [];
  function point(x, y, z, color, u, v, kind) {
    positions.push(x, y, z);
    colors.push(...color);
    uv.push(u, v);
    kinds.push(kind);
  }
  function quad(i, stride) {
    indices.push(i, i + stride, i + 1, i + stride, i + stride + 1, i + 1);
  }
  function turn(rings, sides, kind = 0) {
    for (const [j, [y, radius, color, dx = 0, dz = 0]] of rings.entries()) {
      for (let i = 0; i <= sides; i++) {
        const a = (tau * i) / sides;
        if (i < sides && j < rings.length - 1) quad(kinds.length, sides + 1);
        point(
          dx + radius * Math.cos(a),
          y,
          dz + radius * Math.sin(a),
          color,
          i / sides,
          y,
          kind,
        );
      }
    }
  }
  function canopy(phase) {
    const rows = 4;
    for (let n = 0; n < 16; n++) {
      const angle = n * 2.39996 + phase;
      const tier = n < 6 ? 0 : n < 12 ? 1 : 2;
      const length =
        [9.4, 11.6, 7.6][tier] * (1 + 0.09 * Math.sin(n * 17 + phase));
      const width = [1.69, 1.84, 1.52][tier];
      const rise = [7.4, 15, 19][tier] + 2 * Math.sin(n * 14);
      const bend = [14, 16, 13][tier] + 1.5 * Math.sin(n * 19 + phase);
      const leaf = [
        [0.039, 0.125, 0.035],
        [0.064, 0.212, 0.046],
        [0.155, 0.27, 0.054],
      ][tier];
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        const radius = length * (0.014 + t);
        const span = width * (0.035 + Math.pow(Math.sin(t * Math.PI), 0.64));
        const twist = angle + 0.095 * t * Math.sin(n * 7);
        const x = radius * Math.cos(twist) + 1.35;
        const z = radius * Math.sin(twist) - 0.5;
        const y = 35.9 + rise * t - bend * t * t;
        for (let u = -1; u <= 1; u++) {
          if (j < rows && u < 1) {
            const i = kinds.length;
            indices.push(i, i + 1, i + 3, i + 3, i + 1, i + 4);
          }
          point(
            x - u * span * Math.sin(twist),
            y - Math.abs(u) * span * 0.31,
            z + u * span * Math.cos(twist),
            leaf,
            u,
            t,
            2,
          );
        }
      }
    }
  }
  function finish() {
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [
      ['position', positions, 3],
      ['tint', colors, 3],
      ['uv', uv, 2],
      ['kind', kinds, 1],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  return { turn, canopy, finish };
}

function palm(phase) {
  const g = sculpture();
  g.turn(
    [
      [0, 3.11, enamel],
      [0.86, 3.25, bronze],
      [1.12, 3.25, gold],
      [1.32, 2.7, light],
      [1.32, 1.25, bronze],
    ],
    7,
  );
  g.turn(
    [
      [0, 1.73, bronze],
      [2.6, 1.1, [1.48, 0.59, 0.24]],
      [8, 0.84, [0.3, 0.15, 0.096], -0.35, 0.37],
      [17, 0.76, [0.14, 0.087, 0.058], -0.27, 0.57],
      [27, 0.69, [0.27, 0.14, 0.049], 0.48, 0.13],
      [33, 0.81, [0.87, 0.44, 0.17], 1.18, -0.36],
      [34.5, 1.55, [0.32, 0.15, 0.033], 1.28, -0.41],
      [36.42, 1.19, [0.083, 0.078, 0.021], 1.35, -0.5],
    ],
    6,
    1,
  );
  g.canopy(phase);
  return g.finish();
}

function lantern() {
  const g = sculpture();
  g.turn(
    [
      [0, 1.76, enamel],
      [1.4, 1.76, bronze],
      [1.65, 1.42, gold],
      [2.5, 0.53, enamel],
      [19.6, 0.32, bronze],
      [20.1, 1.07, gold],
      [20.7, 1.12, enamel],
    ],
    6,
  );
  g.turn(
    [
      [20.7, 0.95, light],
      [24.73, 1.23, light],
    ],
    8,
    3,
  );
  g.turn(
    [
      [24.7, 1.46, gold],
      [25.04, 1.48, bronze],
      [26.3, 0.055, gold],
    ],
    8,
  );
  return g.finish();
}

function finish() {
  return new T.ShaderMaterial({
    name: 'Jackpot / garden uplighting',
    side: T.DoubleSide,
    fog: true,
    uniforms: T.UniformsUtils.clone(T.UniformsLib.fog),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float kind;
      attribute vec3 tint;
      varying vec3 vColor;
      varying vec3 vSurface;
      void main() {
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        vec3 n = normalize(mat3(instanceMatrix)*normal);
        float key = max(dot(n,vec3(-.43,.72,.54)),0.);
        vec3 edge = vec3(.55,.108,.033)*max(-n.z,0.);
        vSurface = vec3(uv,kind);
        vColor = tint*(.4+1.11*key+edge);
        if (kind > 1.5) {
          vColor = kind > 2.5 ? tint : tint*(.56 + .64*key + .21*n.x)
            + (1.-uv.y)*vec3(.13,.066,.003) + edge*.087;
        }
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 vColor;
      varying vec3 vSurface;
      void main() {
        vec3 color = vColor;
        float u = abs(vSurface.x), v = vSurface.y, kind = vSurface.z;
        float grooves = v*.81+cos(u*43.98)*.13;
        float blades = v*21. - u*1.68;
        float bladePixel = fwidth(blades);
        float barkPixel = fwidth(grooves);
        if (kind > 2.5) {
          float frame = smoothstep(.34,.49,abs(fract(u*8.)-.5));
          color *= 1. - frame*.94;
        } else if (kind > 1.5) {
          // Fine pinnae and the golden midrib resolve as a solid green
          // silhouette once the individual blades fall below one pixel.
          float vein = fract(blades);
          float detail = 1.-smoothstep(.19,.93,bladePixel);
          if (u>.055 && vein < u*.36*detail) discard;
          color *= .76 + detail*(.38*vein - .39*u);
          color += vec3(.195,.128,.04)*(1.-smoothstep(.01,.09,u));
        } else if (kind > .5) {
          float bark = smoothstep(.2,.88,fract(grooves));
          color *= .66 + (bark-.5)*(1.-smoothstep(.38,1.,barkPixel));
        }
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function garden(group, { palms, lamps }) {
  const material = finish();
  const matrix = new T.Matrix4();
  const scale = new T.Vector3();
  function row(name, geometry, plants, height) {
    const mesh = new T.InstancedMesh(geometry, material, plants.length);
    mesh.name = 'Jackpot / ' + name;
    for (const [i, p] of plants.entries()) {
      matrix
        .makeRotationY(p.yaw)
        .scale(scale.set(p.spread, p.h / height, p.spread));
      matrix.setPosition(p.x, 0, p.z);
      mesh.setMatrixAt(i, matrix);
    }
    group.add(mesh);
  }
  // District batches give Three a useful frustum test without touching
  // instance buffers at race time. The silhouettes vary between avenues.
  const lights = lantern(),
    trees = [palm(0), palm(2.46)];
  const district = (p) =>
    (p.x < 380 ? 0 : p.x < 1090 ? 1 : 2) + (p.z < -620 ? 0 : p.z < 240 ? 3 : 6);
  for (let n = 0; n < 9; n++) {
    const posts = lamps.filter((p) => district(p) === n);
    const grove = palms.filter((p) => district(p) === n);
    if (posts.length) row('lanterns', lights, posts, 26);
    if (grove.length) row('date palms', trees[n % 2], grove, 36);
  }
}
