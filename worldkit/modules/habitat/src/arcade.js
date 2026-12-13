import * as T from 'three';

function append(source, chunk, body) {
  const anchor = '#include <' + chunk + '>';
  if (!source.includes(anchor))
    throw new Error('Missing arcade shader chunk ' + chunk);
  return source.replace(anchor, anchor + '\n' + body);
}

/** Inhabited rooms behind existing opaque glazing. The optional colour mask
 * preserves bright faces in shared batches containing decorative water.
 * Set usePaneUV on curved or tilted facades with pane UVs authored in metres. */
export function finishArcadeGlazing(
  material,
  { preserveBrightFaces = false, usePaneUV = false } = {},
) {
  const base = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  const fields = 'varying vec3 arcadePosition; varying float arcadeOffset;\n';
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer);
    shader.vertexShader =
      fields +
      append(
        shader.vertexShader,
        'begin_vertex',
        `
    arcadePosition=${usePaneUV ? 'vec3(uv,0.)' : 'position'};
    arcadeOffset=0.;
    #ifdef USE_INSTANCING
      arcadeOffset=fract(dot(instanceMatrix[3].xz,vec2(.037,.014)))*41.;
    #endif`,
      );
    shader.fragmentShader =
      fields +
      append(
        shader.fragmentShader,
        'emissivemap_fragment',
        `
    ${
      usePaneUV
        ? `vec2 paneP=arcadePosition.xy;`
        : `vec3 glassAxis=abs(cross(dFdx(arcadePosition),dFdy(arcadePosition)));
    vec2 paneP=vec2(glassAxis.x>glassAxis.z?arcadePosition.z:arcadePosition.x,arcadePosition.y);`
    }
    vec2 footprint=max(vec2(.012),fwidth(paneP));
    vec2 paneSize=vec2(2.75,4.75);
    vec2 pane=mod(paneP,paneSize);
    vec2 fromEdge=min(pane,paneSize-pane);
    vec2 bronze=(1.-smoothstep(vec2(.024),vec2(.135)+footprint*.53,fromEdge))*
      min(vec2(1.),vec2(.32)/footprint);
    float transom=(1.-smoothstep(.015,.086+footprint.y*.6,abs(pane.y-3.6)))*
      min(1.,.27/footprint.y);
    float frameMask=max(transom,max(bronze.x,bronze.y));
    vec2 room=floor(paneP/(paneSize*vec2(3.,1.)));
    float occupancy=fract(sin(dot(room,vec2(74.27,12.68))+arcadeOffset)*3487.4);
    float angle=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
    float nearPane=1.-smoothstep(.5,2.3,max(footprint.x,footprint.y));
    float lamp=1.-smoothstep(.12,.68+footprint.y,abs(pane.y-3.26));
    float drape=smoothstep(.12,1.6,pane.x)*smoothstep(.1,1.,2.75-pane.x);
    float lit=smoothstep(.53,.83,occupancy)*mix(.3,1.,drape);
    vec3 roomGlow=mix(vec3(.016,.039,.048),vec3(.415,.19,.065),
      mix(.12,lit*(.57+lamp*.51+pane.y*.075),nearPane));
    roomGlow+=vec3(.14,.182,.185)*pow(1.-angle,2.)*(.45+.55*nearPane);
    float windowMask=1.;
    ${
      preserveBrightFaces
        ? `#ifdef USE_COLOR
       windowMask=1.-step(.5,vColor.r);
    #endif`
        : ''
    }
    totalEmissiveRadiance+=windowMask*mix(roomGlow,vec3(.032,.019,.008),frameMask);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.167,.057),windowMask*frameMask);
    roughnessFactor=mix(roughnessFactor,.38,windowMask*frameMask);
    metalnessFactor=mix(metalnessFactor,.57,windowMask*frameMask);
  `,
      );
  };
  material.customProgramCacheKey = () =>
    key +
    '-arcade-room-v1-' +
    Number(preserveBrightFaces) +
    '-' +
    Number(usePaneUV);
}

/** Sewn awnings (width and depth) or hanging banners (kind 'banner',
 * width and height) in local metres, +Y up, +Z out from the facade.
 * Origins sit on the two column fixings' shared centreline. The consumer
 * owns the returned RGB geometry and supplies a two-sided material. */
export function createArcadeDetails(bays) {
  if (!Array.isArray(bays) || !bays.length)
    throw new TypeError('Specify one or more arcade bays');
  const positions = [],
    colors = [];
  for (const {
    kind = 'awning',
    origin,
    width,
    depth,
    height,
    yaw = 0,
    color = '#ab5841',
  } of bays) {
    const extent = kind === 'banner' ? height : depth;
    if (
      !Array.isArray(origin) ||
      origin.length !== 3 ||
      !origin.every(Number.isFinite) ||
      !['banner', 'awning'].includes(kind) ||
      ![width, extent, yaw].every(Number.isFinite) ||
      width <= 0 ||
      extent <= 0
    )
      throw new TypeError(
        'Specify a finite arcade origin and positive cloth dimensions',
      );
    const heading = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      yaw,
    );
    const root = new T.Vector3(...origin);
    const cloth = new T.Color(color),
      brass = new T.Color('#926a3e'),
      hem = new T.Color('#e5c193');
    function vertex(point, tint) {
      const v = new T.Vector3(...point).applyQuaternion(heading).add(root);
      positions.push(v.x, v.y, v.z);
      colors.push(tint.r, tint.g, tint.b);
    }
    function face(a, b, c, d, tint) {
      for (const p of [a, b, d, b, c, d]) vertex(p, tint);
    }
    if (kind === 'banner') {
      // Folded silk, with woven selvage, a gold lozenge and a forked tail.
      // Insignia share the panel edges and cannot fight the cloth at distance.
      const widths = [-0.5, -0.44, -0.19, 0, 0.19, 0.44, 0.5];
      const silk = (u, j) => {
        const centre = u === 0;
        const v = [
          0,
          centre ? 0.14 : 0.28,
          0.31,
          centre ? 0.48 : 0.34,
          centre ? 0.85 : 1,
        ][j];
        return [
          u * width,
          -height * v,
          0.72 + Math.sin(u * 12) * v * 0.13 + v * v * 0.24,
        ];
      };
      for (let i = 1; i < widths.length; i++) {
        const a = widths[i - 1],
          b = widths[i];
        for (let j = 0; j < 4; j++) {
          const gilt =
            i === 1 ||
            i === 6 ||
            ((i === 3 || i === 4) && (j === 1 || j === 2));
          face(
            silk(a, j),
            silk(a, j + 1),
            silk(b, j + 1),
            silk(b, j),
            gilt ? hem : cloth,
          );
        }
      }
      const w = width / 2;
      face(
        [-w, 0.12, 0.74],
        [-w, -0.12, 0.74],
        [w, -0.12, 0.74],
        [w, 0.12, 0.74],
        brass,
      );
      for (const x of [-w, w])
        face(
          [x, 0.12, -0.18],
          [x, -0.12, -0.18],
          [x, -0.12, 0.74],
          [x, 0.12, 0.74],
          brass,
        );
      continue;
    }
    const canopy = (u, v) => [
      (u - 0.5) * width,
      -depth * (v * 0.32 + v * (1 - v) * 0.32) - Math.sin(u * Math.PI) * 0.28,
      depth * v,
    ];
    for (let i = 0; i < 10; i++) {
      const a = i * 0.1,
        b = (i + 1) * 0.1;
      for (const v of [0, 0.5]) {
        face(
          canopy(a, v),
          canopy(a, v + 0.5),
          canopy(b, v + 0.5),
          canopy(b, v),
          cloth,
        );
      }
      const p = canopy(a, 1),
        q = canopy(b, 1);
      const lip = (point, n) => [
        point[0],
        point[1] - 0.4 - (n % 2) * 0.17,
        depth,
      ];
      face(p, lip(p, i), lip(q, i + 1), q, i === 0 || i === 9 ? hem : cloth);
    }
    for (const u of [0, 1]) {
      const tip = canopy(u, 1);
      const x = tip[0],
        inboard = x + (u === 0 ? 0.14 : -0.14);
      const mount = [x, -depth * 0.73, 0];
      face([x, 0, 0], mount, [inboard, mount[1], 0], [inboard, 0, 0], brass);
      face(
        mount,
        tip,
        [x, tip[1] - 0.17, depth],
        [x, mount[1] - 0.17, 0],
        brass,
      );
      face([x, 0, 0], tip, [inboard, tip[1], depth], [inboard, 0, 0], brass);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Fitted relief for the civic kit's sunBracket. The approach is -Z. Its
 * 12 original arch chords, 16 m opening and 54.5 m spring stay intact.
 * Return one RGB batch in unscaled prototype metres, including the feet. */
export function createArcadeGateTrim() {
  const positions = [],
    colors = [];
  const gold = new T.Color('#e5b463'),
    pale = new T.Color('#f7e4bf'),
    bronze = new T.Color('#96633b'),
    teal = new T.Color('#22575c'),
    shadow = new T.Color('#293834'),
    amber = new T.Color('#ffda86');
  // Relief is embedded in the original stone. All exposed faces have hard
  // normals, including the return from the raised face into its backing.
  function quad(a, b, c, d, tint) {
    for (const p of [a, b, d, b, c, d]) {
      positions.push(...p);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function block(corners, seat, depth, tint) {
    const front = corners.map(([x, y]) => [x, y, -depth]);
    const back = corners.map(([x, y]) => [x, y, -seat]);
    quad(front[0], front[3], front[2], front[1], tint);
    quad(...back, tint);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(front[i], front[j], back[j], back[i], tint);
    }
  }
  const course = (x, y, h, w, seat, depth, tint, top = w) =>
    block(
      [
        [x - w / 2, y],
        [x + w / 2, y],
        [x + top / 2, y + h],
        [x - top / 2, y + h],
      ],
      seat,
      depth,
      tint,
    );
  for (const side of [-1, 1]) {
    const x = side * 18.75;
    // Stepped cheek plinth, fluted shaft and the spreading spring block.
    course(x, 3.88, 1.98, 5.44, -6.14, 6.14, teal);
    course(x, 5.85, 0.74, 5.39, -6.36, 6.36, gold);
    course(x, 6.55, 1.95, 5.3, -5.41, 5.72, pale, 4.2);
    course(x, 8.4, 39.3, 3.64, 4.86, 5.44, shadow);
    course(x, 8.35, 39.55, 2.88, 5.35, 5.7, teal);
    for (const sign of [-1, 1]) {
      course(x + sign * 1.72, 8.48, 39.1, 0.53, 4.86, 5.94, pale);
      course(x + sign * 1.13, 8.4, 39.25, 0.28, 5.27, 5.91, gold);
    }
    course(x, 8.39, 39.35, 0.27, 5.53, 5.92, bronze);
    for (const height of [9.1, 46.5])
      course(x, height, 0.68, 4.46, 4.88, 6.07, gold);
    course(x, 47.49, 2.93, 4.23, 4.9, 5.98, pale, 5.42);
    course(x, 50.38, 1.24, 5.44, -6.26, 6.26, bronze);
    // The smaller gold inset on the green capital has an outboard return.
    course(side * 20, 52.18, 3.67, 7.73, 6.43, 6.67, bronze);
    course(side * 20, 52.61, 2.82, 7.29, 6.58, 6.78, teal);
    for (const offset of [-1.69, 0, 1.69]) {
      const cx = side * 20 + offset;
      block(
        [
          [cx, 52.79],
          [cx + 0.69, 54],
          [cx, 55.21],
          [cx - 0.69, 54],
        ],
        6.69,
        6.93,
        amber,
      );
    }
  }
  // Interpolate the actual chords instead of tracing a smooth circle that
  // would overhang the flats of the Blender keystones.
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 12,
      b = (Math.PI * (i + 1)) / 12;
    const at = (r, t) => [
      r * T.MathUtils.lerp(Math.cos(a), Math.cos(b), t),
      54.5 + r * T.MathUtils.lerp(Math.sin(a), Math.sin(b), t),
    ];
    const band = (lo, hi, depth, tint, inset = 0) =>
      block(
        [at(lo, inset), at(hi, inset), at(hi, 1 - inset), at(lo, 1 - inset)],
        4.91,
        depth,
        tint,
      );
    band(16.17, 16.93, 5.9, gold);
    band(16.93, 19.58, 5.38, teal);
    band(17.36, 19.14, 5.72, i === 5 || i === 6 ? amber : pale, 0.075);
    band(19.78, 20.72, 5.98, bronze);
    band(20.15, 20.62, 6.21, gold);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
