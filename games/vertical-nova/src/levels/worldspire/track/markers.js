import * as T from 'three';
import { createMineralBeacon } from '@worldkit/environment/basilica';
import { framePoint } from '../../../track/frames.js';

// A distant lens is about one pixel wide from the lip. Confine its scattered
// light to the face of the actual fitting and fade it as the lens resolves.
function beaconScatter() {
  return new T.ShaderMaterial({
    name: 'Worldspire / receiver scatter',
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec2 lensUv;
      varying float mist;
      void main(){
        lensUv=uv*2.-1.;
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        mist=smoothstep(380.,1500.,-eye.z);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 lensUv;
      varying float mist;
      void main(){
        vec2 q=vec2(lensUv.x,max(0.,abs(lensUv.y)-.28)*1.4);
        float scatter=1.-smoothstep(0.,1.,dot(q,q));
        gl_FragColor=vec4(.024,.88,.64,.84*mist*pow(scatter,6.));
      }`,
  });
}

// The three approach pairs rise toward a warm launch. The receiving pair
// stands high enough to read across the chasm. Successively shorter uprights
// follow the bend of the landing deck to expose the two touchdown lines.
export function addMarkers({
  track,
  group,
  geometries,
  collectSolid,
  socket,
  teal,
  amber,
  bronze,
  dark,
  materials,
}) {
  const box = new T.BoxGeometry();
  const { housing, lens } = createMineralBeacon();
  box.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      new Float32Array(3 * box.attributes.position.count).fill(1),
      3,
    ),
  );
  const coldPanels = [],
    hotPanels = [],
    blooms = [];
  const towers = [],
    launch = [],
    catchers = [],
    plates = [],
    ties = [],
    lintels = [];
  geometries.add(box);
  geometries.add(housing);
  geometries.add(lens);
  const half = track.width / 2;
  function place(list, f, x, y, w, h, l, z = 0) {
    const matrix = new T.Matrix4().compose(
      framePoint(f, x, y, z),
      f.quaternion,
      new T.Vector3(w, h, l),
    );
    list.push(matrix);
    return matrix;
  }

  function station(s, scale, warm = false) {
    const f = track.sample(s);
    for (const sign of [-1, 1]) {
      const spread = Math.min(3.7, 0.74 + 0.56 * scale);
      const x = sign * (half + 2.23 + spread);
      const body = place(towers, f, x, 0, spread, scale, spread);
      (warm ? launch : catchers).push(body);
      if (scale > 4.5)
        place(blooms, f, x, 6.14 * scale, 32, 11.6 * scale, 1, -spread);
      // Two fluted guards over the opal. Leave the top third of the
      // lens clear, so the pairs frame the shelf from a kilometre away.
      for (const [rise, reach] of [
        [3.5, 0.8],
        [4.05, 0.732],
      ]) {
        place(
          ties,
          f,
          x,
          rise * scale,
          1.69 * spread,
          0.134 * scale,
          0.235 * spread,
          -reach * spread,
        );
      }
      const face = warm ? hotPanels : coldPanels;
      for (const side of [-1, 1]) {
        const fluting = x + side * 0.48 * spread;
        place(
          ties,
          f,
          fluting,
          0.62 * scale,
          0.22 * spread,
          0.94 * scale,
          0.18 * spread,
          -1.44 * spread,
        );
        place(
          face,
          f,
          fluting,
          0.62 * scale,
          0.078 * spread,
          0.63 * scale,
          0.14 * spread,
          -1.5 * spread,
        );
      }
      // The lower socket body sinks through both the bronze tray and
      // the return cheek. Anchor the whole assembly in the road shell.
      place(plates, f, x, -2.9, 2.8 * spread, 5.3, 3.66 * spread);
      place(ties, f, x, -4.69, 3 * spread, 0.89, 3.83 * spread);
      if (scale >= 2.5) {
        place(plates, f, x - sign * 4.66, -6.2, 16, 5.3, 3.3 * spread);
        place(ties, f, x - sign * 5.25, -8.61, 14.5, 1.16, 3.45 * spread);
      }
    }
  }
  for (const j of track.jumps) {
    station(j.takeoff - 268, 0.82, true);
    station(j.takeoff - 138, 1.25, true);
    station(j.takeoff - 24, 2.02, true);
    station(j.landingStart + 12, 4.8);
    for (let d = 210; j.landingStart + d < j.landingEnd - 80; d += 210) {
      // Frame the far end of the catcher high above the cockpit cowl.
      const last = j.landingStart + d + 210 >= j.landingEnd - 80;
      station(j.landingStart + d, last ? 6.6 : Math.max(0.96, 2.61 - d / 625));
    }
  }
  // Twin piers carry the finish lintel well above chase and cockpit.
  station(track.finishDistance, 4.1);
  const gate = track.sample(track.finishDistance);
  place(lintels, gate, 0, 34.2, track.width + 12, 3.1, 4.2);
  place(ties, gate, 0, 35.82, track.width + 7, 0.56, 4.65);
  for (let i = -5; i <= 5; i++) {
    place(ties, gate, 5.45 * i, 34.22, 0.72, 3.6, 4.69);
    if (i === 5) break;
    // Mirror the inlaid timing band on the front and soffit of the lintel.
    for (const step of [-1, 1]) {
      const x = 5.45 * (i + 0.5) + step * 1.16;
      place(coldPanels, gate, x, 34.22 + step * 0.65, 2.22, 1.19, 0.38, -2.05);
      place(ties, gate, x, 34.22 - step * 0.65, 2.22, 0.32, 0.38, -2.05);
      place(coldPanels, gate, x, 32.7, 2.22, 0.32, 1.79, step);
    }
  }

  function row(label, geometry, material, matrices, solid = false) {
    const mesh = new T.InstancedMesh(geometry, material, matrices.length);
    mesh.name = 'Worldspire / ' + label;
    mesh.castShadow = mesh.receiveShadow = solid;
    group.add(mesh);
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      if (solid && collectSolid)
        collectSolid({
          name: label + ' ' + i,
          geometry,
          matrix,
          kind: 'structure',
        });
    });
  }
  row('Root Gate enamel', box, teal, coldPanels);
  row('Departure enamel', box, amber, hotPanels);
  row('Obsidian footings', box, dark, plates, true);
  row('Bronze end returns', box, bronze, ties);
  row('Root Gate lintel', box, dark, lintels, true);
  row('Beacon forks', housing, socket, towers, true);
  row('Receiver crystals', lens, teal, catchers, true);
  row('Launch crystals', lens, amber, launch, true);
  if (materials) {
    const glow = beaconScatter();
    const emitter = new T.PlaneGeometry().rotateY(Math.PI);
    materials.add(glow);
    geometries.add(emitter);
    row('Receiver scatter', emitter, glow, blooms);
  }
}
