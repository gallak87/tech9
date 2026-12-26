import * as T from 'three';
import { crownLanterns, lanternMaterials } from './beacons.js';
import {
  createSapMaterial,
  createResinMaterials,
  createResinClampGeometry,
} from '@worldkit/environment/living-forest';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweepGeometry } from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { declareCollisionSolid } from '../../../physics/solid-metadata.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

const jointSpacing = 40;
const routeCoordinates = Object.freeze({
  attribute: 'roadCoord',
  distance: 0,
  lateral: 1,
});

function merge(parts) {
  if (parts.length === 1) return parts[0];
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

// Close the actual cross-section at the two jump lips. Even a drop below the
// receiver strikes the solid wood/resin face instead of entering the slab.
function cap(track, station, profile, front) {
  const frame = track.sample(station);
  const shape = profile.map(([x, y]) => new T.Vector2(x, y));
  const triangles = T.ShapeUtils.triangulateShape(shape, []);
  const cap = new T.BufferGeometry().setFromPoints(
    shape.map(({ x, y }) => framePoint(frame, x, y)),
  );
  cap.setIndex(front ? triangles.flat() : triangles.flat().reverse());
  cap.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      shape.flatMap(({ x, y }) => [x, y]),
      2,
    ),
  );
  cap.setAttribute(
    'roadCoord',
    new T.Float32BufferAttribute(
      shape.flatMap(({ x }) => [station, x]),
      2,
    ),
  );
  cap.computeVertexNormals();
  return cap;
}

function jacket(track, profile, start, end) {
  const pieces = [sweepGeometry(track, profile, { start, end, step: 3 })];
  if (start > 0) pieces.push(cap(track, start, profile, false));
  if (end < track.length) pieces.push(cap(track, end, profile, true));
  return merge(pieces);
}

// Cast the handrail with a flat inner face, rolled shoulders, and an outboard
// skirt. Keep all of its metal outside the full-width magnetic surface.
function guardProfile(edge, side) {
  const points = [
    [0, 0],
    [0, 0.93],
    [0.15, 1.13],
    [0.36, 1.2],
    [1.21, 1.2],
    [1.5, 0.94],
    [1.5, 0],
    [0, 0],
  ].map(([x, y]) => [(edge + x) * side, y]);
  return side < 0 ? points.reverse() : points;
}

function ribGeometry(edge) {
  const outline = [
    [0, -3.75],
    [edge - 5, -2.7],
    [edge + 1, -0.65],
    [edge + 1.38, -1.75],
    [edge - 1, -3.7],
    [edge - 7, -5.35],
    [edge - 10, -7],
    [7, -5.85],
    [0, -5.25],
  ];
  const profile = [
    ...outline,
    ...outline
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  const shape = new T.Shape(profile.map(([x, y]) => new T.Vector2(x, y)));
  const rib = new T.ExtrudeGeometry(shape, {
    depth: 1.65,
    bevelSegments: 1,
    bevelThickness: 0.26,
    bevelSize: 0.21,
  }).translate(0, 0, -0.825);
  const { position } = rib.attributes;
  const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const light = 0.84 + position.getY(i) * 0.061;
    color.setXYZ(i, light, light, light);
  }
  rib.setAttribute('color', color);
  return rib;
}

function jointFrames(track) {
  const frames = [];
  for (let s = jointSpacing / 2; s < track.length; s += jointSpacing) {
    if (track.isGap(s - 3) || track.isGap(s + 3)) continue;
    frames.push(track.sample(s));
  }
  return frames;
}

function addSolid(group, mesh, name, id, kind) {
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(
    declareCollisionSolid(mesh, {
      id,
      kind,
      roadBoundary: kind === 'rail',
      routeCoordinates: mesh.isInstancedMesh ? undefined : routeCoordinates,
    }),
  );
}

// Collision and presentation instantiate the same cross sections. The first
// skips the finish, thin films and trim entirely, including their CPU work.
export function buildVesperSolids(track, materials = {}) {
  const group = new T.Group();
  group.name = 'Heartwood / cast resin causeway';
  const h = track.width / 2;
  const shell = [
    [h, 0],
    [h + 1.5, 0],
    [h + 1.72, -1.48],
    [h - 1.3, -2.74],
    [14.5, -3.72],
    [12.5, -5.65],
    [10, -5.65],
    [8.8, -4.24],
    [-8.8, -4.24],
    [-10, -5.65],
    [-12.5, -5.65],
    [-14.5, -3.72],
    [1.3 - h, -2.74],
    [-h - 1.72, -1.48],
    [-h - 1.5, 0],
    [-h, 0],
  ];
  for (const [start, end] of track.supportedRuns) {
    const surface = new T.Mesh(
      sweepGeometry(
        track,
        [
          [-h, 0],
          [h, 0],
        ],
        {
          start,
          end,
          step: 2,
          transverseStep: 6.5,
        },
      ),
      materials.amber ?? null,
    );
    surface.userData.drivingSurface = true;
    surface.userData.roadSurface = true;
    surface.userData.rightEdge = h;
    addSolid(
      group,
      surface,
      'Cast resin driving surface',
      'cast-resin-driving-surface',
      'deck',
    );
    addSolid(
      group,
      new T.Mesh(jacket(track, shell, start, end), materials.core ?? null),
      'Thick cast resin sides and underside',
      'thick-cast-resin-sides-and-underside',
      'structure',
    );
    for (const side of [-1, 1]) {
      addSolid(
        group,
        new T.Mesh(
          jacket(track, guardProfile(h, side), start, end),
          materials.curb ?? null,
        ),
        'Continuous cast resin curb',
        'continuous-cast-resin-curb',
        'rail',
      );
    }
  }
  const frames = jointFrames(track);
  const ribs = new T.InstancedMesh(
    ribGeometry(h),
    materials.lanterns?.heartwood ?? null,
    frames.length,
  );
  const matrix = new T.Matrix4();
  frames.forEach(({ position, quaternion }, i) => {
    matrix.makeRotationFromQuaternion(quaternion).setPosition(position);
    ribs.setMatrixAt(i, matrix);
  });
  addSolid(
    group,
    ribs,
    'Bent heartwood ribs',
    'bent-heartwood-ribs',
    'structure',
  );
  for (const { mesh, role } of crownLanterns(track, materials.lanterns)) {
    addSolid(
      group,
      mesh,
      'Crown lantern ' + role,
      'crown-lantern-' + role,
      'structure',
    );
  }
  return {
    group,
    dispose() {
      group.traverse((mesh) => {
        mesh.geometry?.dispose();
        if (mesh.isInstancedMesh) mesh.dispose();
      });
      group.clear();
    },
  };
}

// Clip thin inlays to the submitted road triangles. A fresh sweep can intersect
// the high bank diagonals and flash between the two materials from the cockpit.
function inlay(surface, outline, offset, bank) {
  const geometry = surface.geometry;
  const { position, normal, roadCoord } = geometry.attributes;
  const { start, end, rows, columns } = geometry.userData.sweep;
  const s0 = Math.min(...outline.map(([, s]) => s));
  const s1 = Math.max(...outline.map(([, s]) => s));
  if (s0 >= end || s1 <= start) return null;
  const winding = Math.sign(
    outline.reduce((sum, [x, s], i) => {
      const [nx, ns] = outline[(i + 1) % outline.length];
      return sum + x * ns - nx * s;
    }, 0),
  );
  const cuts = outline.map(([x, s], i) => {
    const [nx, ns] = outline[(i + 1) % outline.length];
    return (v) => ((nx - x) * (v.s - s) - (ns - s) * (v.x - x)) * winding;
  });
  const positions = [],
    normals = [],
    coords = [],
    uv = [],
    indices = [];
  const margins = [];
  const row = (s) =>
    T.MathUtils.clamp(((s - start) * (rows - 1)) / (end - start), 0, rows - 1);
  const stride = (columns[0] - 1) * 6;
  const first = Math.floor(row(s0)) * stride,
    last = Math.ceil(row(s1)) * stride;
  for (let i = first; i < last; i += 3) {
    let polygon = [0, 1, 2].map((j) => {
      const index = geometry.index.getX(i + j);
      return {
        x: roadCoord.getY(index),
        s: roadCoord.getX(index),
        p: new T.Vector3().fromBufferAttribute(position, index),
        n: new T.Vector3().fromBufferAttribute(normal, index),
      };
    });
    for (const distance of cuts) {
      const clipped = [];
      for (let j = 0; j < polygon.length; j++) {
        const a = polygon[j],
          b = polygon[(j + 1) % polygon.length];
        const da = distance(a),
          db = distance(b);
        if (da >= 0) clipped.push(a);
        if (da * db < 0) {
          const t = da / (da - db);
          clipped.push({
            x: T.MathUtils.lerp(a.x, b.x, t),
            s: T.MathUtils.lerp(a.s, b.s, t),
            p: a.p.clone().lerp(b.p, t),
            n: a.n.clone().lerp(b.n, t),
          });
        }
      }
      polygon = clipped;
      if (polygon.length < 3) break;
    }
    if (polygon.length < 3) continue;
    const base = positions.length / 3;
    for (const { x, s, n, p } of polygon) {
      n.normalize();
      normals.push(...n.toArray());
      positions.push(...p.addScaledVector(n, offset).toArray());
      coords.push(s, x);
      uv.push(0.5 + (0.5 * x) / surface.userData.rightEdge, s / 16);
      if (bank) {
        const t = (s - bank.start) / (bank.end - bank.start);
        margins.push(
          x - T.MathUtils.lerp(bank.min, bank.endMin, t),
          T.MathUtils.lerp(bank.max, bank.endMax, t) - x,
        );
      }
    }
    for (let j = 1; j < polygon.length - 1; j++)
      indices.push(base, base + j, base + j + 1);
  }
  if (!indices.length) return null;
  const result = new T.BufferGeometry();
  result.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  result.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  result.setAttribute('roadCoord', new T.Float32BufferAttribute(coords, 2));
  result.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (bank)
    result.setAttribute('bank', new T.Float32BufferAttribute(margins, 2));
  result.setIndex(indices);
  return result;
}

// Warm sap wells up through expansion joints and spills down the rail.
// These rounded heads stay inside the existing wet footprint and below
// the hull, with the vertical drips pressed against the shoulder.
function addSeeps(group, track, material) {
  const shapes = [];
  for (const zone of track.sapZones) {
    for (const span of zone.spans) {
      const first =
        (Math.ceil(span.start / jointSpacing - 0.5) + 0.5) * jointSpacing;
      for (let s = first; s < span.end; s += jointSpacing) {
        if (s <= zone.start + 5 || s >= zone.end - 5) continue;
        const t = (s - span.start) / (span.end - span.start);
        const lo = T.MathUtils.lerp(span.min, span.endMin, t);
        const hi = T.MathUtils.lerp(span.max, span.endMax, t);
        if (hi - lo < 2.25) continue;
        const x = (lo + hi) * 0.5;
        if (
          Math.abs(x) >= track.width * 0.38 &&
          Math.floor(s / jointSpacing) % 2 === (x > 0 ? 1 : 0)
        )
          continue;
        const bulb = (u, y, dz, w, h, d) => {
          const frame = track.sample(s + dz);
          shapes.push(
            new T.Matrix4().compose(
              framePoint(frame, u, y),
              frame.quaternion,
              new T.Vector3(w, h, d),
            ),
          );
        };
        const scale = Math.min(1, (hi - lo) / 5);
        bulb(x, -0.014, 0, 1.44 * scale, 0.29, 1.98);
        bulb(x + 0.9 * scale, 0.011, -0.53, 0.72 * scale, 0.235, 0.91);
        bulb(x - 0.87 * scale, 0.02, -1.38, 0.49 * scale, 0.27, 0.65);
        bulb(x + 0.39 * scale, 0.065, -2.18, 0.24 * scale, 0.14, 0.49);
        // The shoulder feed spreads into the dark pool around the bronze shoe.
        if (Math.abs(x) < track.width * 0.38) continue;
        const side = Math.sign(x);
        const edge = (side * track.width) / 2;
        bulb(edge + side * 0.16, 1.15, 0, 0.42, 0.27, 2.84);
        for (const [z, radius] of [
          [-2.1, 0.28],
          [-0.6, 0.52],
          [0.92, 0.34],
        ]) {
          bulb(edge, 0.59, z, radius, 0.72, 0.65);
          bulb(edge - side * 0.5, 0.025, z - 0.36, 0.83, 0.22, 0.91);
        }
      }
    }
  }
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 6),
    material,
    shapes.length,
  );
  drops.name = 'Amber seeps at the wet joints';
  shapes.forEach((matrix, i) => drops.setMatrixAt(i, matrix));
  drops.computeBoundingSphere();
  drops.receiveShadow = true;
  group.add(declareCollisionSolid(drops, false));
}

function addInlays(group, track, materials) {
  const surfaces = group.children.filter((o) => o.userData.drivingSurface);
  function add(parts, material, name) {
    const mesh = new T.Mesh(merge(parts), material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(declareCollisionSolid(mesh, false));
    return mesh;
  }
  for (const zone of track.sapZones) {
    const flows = [];
    for (const span of zone.spans) {
      // Extra sections only at the wet edge let the liquid crown above
      // the road without changing the authored footprint by a single metre.
      const stops = [0, 0.042, 0.16, 0.84, 0.958, 1];
      const a = (t) => [span.min + (span.max - span.min) * t, span.start];
      const b = (t) => [
        span.endMin + (span.endMax - span.endMin) * t,
        span.end,
      ];
      for (let i = 1; i < stops.length; i++) {
        const u = stops[i - 1],
          v = stops[i];
        const outline = [a(u), a(v), b(v), b(u)];
        for (const surface of surfaces) {
          const film = inlay(surface, outline, 0.021, span);
          if (film) flows.push(film);
        }
      }
    }
    const mesh = add(flows, materials.sap, 'Flowing sap film');
    mesh.userData.sapFilm = true;
    mesh.userData.sapZone = zone.id;
  }
  const marks = [];
  function paint(outline) {
    for (const surface of surfaces) {
      const strip = inlay(surface, outline, 0.022);
      if (strip) marks.push(strip);
    }
  }
  const h = track.width / 2 - 1;
  for (const { takeoff, landingStart } of track.jumps) {
    for (const side of [-1, 1]) {
      for (const delta of [185, 146, 100, 64, 32]) {
        const s = takeoff - delta;
        paint([
          [side * 1.6, s + 6],
          [side * h, s - 3],
          [side * h, s + 1.2],
          [side * 1.6, s + 8.9],
        ]);
      }
      for (const delta of [10, 34, 65, 105]) {
        const s = landingStart + delta;
        paint([
          [side * (h - 3.7), s + 3.4],
          [side * h, s],
          [side * h, s + 6.6],
          [side * (h - 1), s + 5],
        ]);
      }
    }
    for (const s of [takeoff - 2.5, landingStart + 1.5])
      paint([
        [-h, s],
        [h, s],
        [h, s + 1.5],
        [-h, s + 1.5],
      ]);
  }
  add(marks, materials.guide, 'Advance jump lane and landing guidance');
}

function fitSaddles(group, track, materials) {
  const frames = jointFrames(track);
  const sockets = new T.InstancedMesh(
    createResinClampGeometry(),
    materials.clamp,
    frames.length * 2,
  );
  sockets.name = 'Bronze rail saddles';
  sockets.receiveShadow = true;
  const reverse = new T.Matrix4().makeRotationY(Math.PI);
  const transform = new T.Matrix4();
  let index = 0;
  for (const frame of frames) {
    for (const side of [-1, 1]) {
      transform.makeRotationFromQuaternion(frame.quaternion);
      if (side < 0) transform.multiply(reverse);
      transform.setPosition(framePoint(frame, side * track.width * 0.5, 0));
      sockets.setMatrixAt(index++, transform);
    }
  }
  group.add(declareCollisionSolid(sockets, false));
}

function castCoordinates(group, track) {
  const point = new T.Vector3();
  for (const mesh of group.children) {
    if (mesh.isInstancedMesh) continue;
    const deck = mesh.userData.drivingSurface;
    const { position, roadCoord } = mesh.geometry.attributes;
    const size = deck ? 3 : 1;
    const attribute = new T.BufferAttribute(
      new Float32Array(position.count * size),
      size,
    );
    let station, frame;
    for (let i = 0; i < position.count; i++) {
      const s = roadCoord.getX(i);
      if (s !== station) {
        frame = track.sample(s);
        station = s;
      }
      if (deck)
        attribute.setXYZ(i, frame.right.x, frame.right.y, frame.right.z);
      else
        attribute.setX(
          i,
          point
            .fromBufferAttribute(position, i)
            .sub(frame.position)
            .dot(frame.up),
        );
    }
    mesh.geometry.setAttribute(deck ? 'resinAcross' : 'castHeight', attribute);
  }
}

// Keep Living Forest's layered inclusions, reflected canopy and dark currents.
// Apply Vesper's edge lighting to the rolled ivory and fuse the pale meniscus
// into the liquid itself, so neither line fights the surface at a distance.
function finish(materials) {
  const { amber, curb, guide, sap, core } = materials;
  amber.color.setHex(0xbe681d);
  amber.emissive.setHex(0xa34a0a);
  amber.emissiveIntensity = 0.18;
  amber.clearcoatRoughness = 0.2;
  // Flush amber keys at the ends of the pour. The grain runs under
  // the polished skin, with a darker, worn bed against each raised curb.
  appendShaderPatch(amber, '/vesper-cast-keys', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float apron=1.-smoothstep(1.28,1.6+dx,edge);
      float kerf=stripCast(edge-1.49,.062,dx);
      float stud=stripCast(abs(joint)-.63,.215,ds)*stripCast(edge-1.,.12,dx);
      float nib=stripCast(edge-1.6,.12,dx)*stripCast(joint,1.14,ds);
      float key=max(nib, stud);
      float scallop=stripCast(abs(joint)-.28,.06,ds)*stripCast(edge-2.1,.75,dx);
      diffuseColor.rgb*=1.-.37*apron-.34*kerf;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.28,.073),key);
      roughnessFactor=mix(roughnessFactor,.38,apron);
      castLight+=vec3(.81,.44,.096)*(key+scallop);
      castLight+=vec3(.14,.047,.008)*stripCast(edge-1.7,.037,dx);
      `,
    );
  });
  core.color.setHex(0x593114);
  core.emissiveIntensity = 0.05;
  guide.color.setHex(0xe4efe0);
  guide.emissive.setHex(0x81ece6);
  guide.emissiveIntensity = 0.32;
  sap.color.setHex(0x350f07);
  sap.emissiveIntensity = 0.025;
  sap.clearcoatRoughness = 0.23;
  sap.clearcoat = 0.64;
  sap.roughness = 0.24;
  materials.seep = createSapMaterial();
  materials.seep.color.setHex(0x8e3006);
  materials.seep.emissiveIntensity = 0.055;
  for (const material of [sap, guide]) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = -1;
  }
  curb.name = 'Rolled ivory / inlaid tide lamps';
  curb.color.setHex(0xdad3bb);
  curb.emissive.setHex(0x718685);
  curb.emissiveIntensity = 0.2;
  curb.roughness = 0.31;
  appendShaderPatch(curb, '/vesper-tide-rail', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float recess=stripCast(y-.49,.24,dy);
      float panel=1.-stripCast(joint,3.1,ds);
      float gasket=stripCast(y-.49,.195,dy);
      float tide=stripCast(y-.49,.107,dy)*panel;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.13,.067),recess);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.037,.035),gasket);
      roughnessFactor=mix(roughnessFactor,.17,gasket);
      castLight=vec3(.034,.054,.054)+vec3(.045,1.24,1.05)*tide;
      `,
    );
  });
  appendShaderPatch(sap, '/vesper-poured-sap', (shader) => {
    shader.vertexShader =
      'attribute vec2 bank; varying vec2 vBank;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBank=bank;
        float depth=min(bank.x,bank.y);
        transformed+=normal*(.047*smoothstep(.0,.16,depth)
          +.04*(1.-smoothstep(.0,.26,abs(depth-.26))));`,
      );
    shader.fragmentShader =
      'varying vec2 vBank;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        // Fresh syrup radiates away from a rounded vent at each seam.
        float margin=min(vBank.x,vBank.y);
        float across=.5*(vBank.x-vBank.y);
        float reach=length(vec2(across,joint*.61));
        float spread=1.-smoothstep(1.,7.,reach);
        float fine=1.-smoothstep(.2,1.45,ds+.7*dx);
        float ring=sin(reach*5.1-1.86*resinTime+eddy*.94);
        float tide=s+.47*resinTime;
        float runnel=castNoise(vec2(p.x*.51+swirl*.55,tide*.15));
        float ribbon=castNoise(vec2(.85*p.x+1.1*runnel,tide*.29+.26*swirl));
        // Leave a thin bright contact line at the true boundary. The larger
        // golden shoulder inside it fattens, curls and recedes with the flow.
        float lip=.35+.94*runnel+.24*ribbon;
        float shoulder=margin/lip;
        float highlight=1.-smoothstep(.0,.19+fwidth(shoulder),abs(shoulder-.35));
        float honey=1.-smoothstep(.03,1.24,shoulder);
        float rim=1.-smoothstep(.02,.12+fwidth(margin),margin);
        float fold=sin(8.4*runnel+3.9*ribbon+.28*tide+pool*2.2);
        float lightFold=smoothstep(.67,1.,fold)*(.2+.8*eddy);
        float bead=pow(max(ribbon,0.),4.);
        float freshet=spread*(.5+.5*ring);
        float sapHeight=.14*honey+.043*highlight+.038*fold+.052*freshet
          +.14*bead+.028*eddy+.17*runnel;
        vec3 dark=vec3(.025,.002,.001);
        vec3 syrup=vec3(.38,.061,.006);
        diffuseColor.rgb=mix(dark,syrup,.11+.46*lightFold+.32*bead+.24*freshet);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.35,.04),.72*honey);
        castLight=vec3(.54,.154,.014)*(.38*lightFold+.25*freshet+.28*honey)
          +vec3(.84,.55,.22)*(.69*highlight+.72*rim);
        `,
      );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      // Resolve the changing slope in metres, even in the steeply banked
      // cockpit. Bend the coating reflection with the liquid underneath.
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
      vec3 sx=cross(py,normal),sy=cross(normal,px);
      float det=dot(px,sx);
      vec3 grad=(sx*dFdx(sapHeight)+sy*dFdy(sapHeight))*sign(det)
        /max(.0000001,abs(det));
      normal=normalize(normal-grad*(.17+.64*fine)/(1.+.46*length(grad)));
      vec3 wetRay=reflect(-normalize(vViewPosition),normal);
      float sheen=wetRay.y+wetRay.x*.31;
      float streakAA=fwidth(sheen);
      float glint=stripCast(sheen-.36,.051,.035+streakAA);
      float amberGlint=stripCast(sheen+.21,.031,.021+streakAA);
      castLight+=vec3(.62,.47,.23)*glint*(.12+.56*ribbon)*fine
        +vec3(.53,.31,.12)*amberGlint*fine;
      `,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <clearcoat_normal_fragment_maps>',
      `#include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(mix(clearcoatNormal,normal,.69));
      #endif`,
    );
  });
}

export function createVesperRoad({ track, shape = false }) {
  const halfWidth = track.width / 2;
  const materials = createResinMaterials({
    shape,
    halfWidth,
    jointSpacing,
    laneCenter: 7.5,
    laneWidth: 7.75,
  });
  materials.lanterns = lanternMaterials(shape);
  const solids = buildVesperSolids(track, materials);
  const { group } = solids;
  if (!shape) {
    finish(materials);
    castCoordinates(group, track);
    fitSaddles(group, track, materials);
    addSeeps(group, track, materials.seep);
  }
  addInlays(group, track, materials);
  return {
    group,
    setReflection(texture) {
      materials.setReflection(texture);
      if (shape) return;
      materials.seep.envMap = texture;
      materials.seep.needsUpdate = true;
      for (const material of Object.values(materials.lanterns)) {
        material.envMap = texture;
        material.needsUpdate = true;
      }
    },
    update({ time, settings }) {
      materials.update({
        time,
        quality: settings.quality,
        reducedMotion: settings.reducedMotion,
      });
    },
    dispose() {
      solids.dispose();
      materials.dispose();
      materials.seep?.dispose();
      for (const material of Object.values(materials.lanterns))
        material.dispose();
    },
  };
}
