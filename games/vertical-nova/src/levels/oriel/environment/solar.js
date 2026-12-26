import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { collectorPhase, collectorStations } from '../collector.js';
import { finishHabitatMaterial } from './habitat.js';

// In road coordinates the projector follows every twist of the bank. Keep
// it in the running material so both presets have exactly the same cue.
export function shadeRunningSlab(material, track) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const spans = {
    value: collectorStations(track).map((s) => new T.Vector2(s, 0)),
  };
  material.userData.orielSpans = spans;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.collectors = spans;
    // Cut into the existing stone shader after the Worldkit panel layout.
    // Use continuous road metres and its pixel footprint for the bronze key.
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <normal_fragment_begin>',
      `
      float courseRelief=civicBand(dist.x,.075,footprint.x);
      float returnRelief=civicBand(dist.y,.066,footprint.y);
      float stoneKey=abs(civicCoord.y)-12.95;
      float fineBand=civicBand(abs(stoneKey)-.25,.047,footprint.y);
      float waterCut=civicBand(stoneKey,.142,footprint.y);
      float keyJoint=civicBand(dist.x,.118,footprint.x);
      float inset=civicBand(abs(civicCoord.y)-17.92,.46,footprint.y);
      float fleck=sin(.39*civicCoord.x+.79*civicCoord.y+2.3*grain);
      diffuseColor.rgb*=1.+.18*block+.038*fleck-.38*max(courseRelief,returnRelief)-.16*inset;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.182,.071),fineBand+.24*inset);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.189,.191),waterCut*(1.-keyJoint)*.79);
      roughnessFactor+=.05*fleck+.043*courseRelief;
      #include <normal_fragment_begin>`,
    );
    shader.fragmentShader =
      'uniform vec2 collectors[3];\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        `
      float shade=0.;
      for(int i=0;i<3;i++){
        float s=civicCoord.x-collectors[i].x;
        float phase=collectors[i].y;
        float x=civicCoord.y-15.*sin(phase)-s*.088;
        float rib=abs(mod(s+x*.13+18.,36.)-18.);
        float louvre=1.-smoothstep(1.9,3.8,abs(mod(s+4.5,9.)-4.5));
        float leaf=(1.-smoothstep(9.,12.,abs(x)))*louvre;
        float shadow=.14+.67*leaf+.48*(1.-smoothstep(2.1,4.4,rib));
        shade=max(shade,min(1.,shadow)*(1.-smoothstep(73.,80.,abs(s))));
      }
      outgoingLight*=mix(vec3(1.),vec3(.29,.46,.59),shade);
      #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => key + ':solar-spans';
}

// The collector girders are cantilevered from the slate raceway bed. Use
// individual frames for each bay, including the overhanging orchard bank.
export function createCollectors(track, road, own) {
  const group = new T.Group();
  group.name = 'Oriel / moving daylight galleries';
  const finish = own(
    new T.MeshStandardMaterial({
      name: 'Oriel / canal limestone, gilt and enamel',
      vertexColors: true,
      roughness: 0.41,
      metalness: 0.24,
    }),
  );
  finishHabitatMaterial(finish);
  const stone = 0xf7e2b8,
    gold = 0xe3a04a,
    copper = 0x965125,
    ink = 0x203e47,
    water = 0x06bdba;
  const box = new T.BoxGeometry();
  const hoop = new T.TorusGeometry(1, 0.083, 6, 40);
  const bronze = new T.TorusGeometry(1, 0.022, 6, 40);
  const parts = [];
  const place = (geometry, colour, x, y, z, w, h, d, angle = 0) => {
    const g = geometry.clone();
    g.scale(w, h, d);
    g.rotateZ(angle);
    g.translate(x, y, z);
    const color = new T.Color(colour);
    const colors = new T.BufferAttribute(
      new Float32Array(g.attributes.position.count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, color.r, color.g, color.b);
    g.setAttribute('color', colors);
    parts.push(g);
  };
  const block = (...args) => place(box, ...args);
  function model(name) {
    const geometry = own(mergeGeometries(parts, false));
    for (const part of parts) part.dispose();
    parts.length = 0;
    const mesh = new T.Mesh(geometry, finish);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
  for (const sign of [-1, 1]) {
    const b = (color, x, y, z, w, h, d, a = 0) =>
      block(color, x * sign, y, z, w, h, d, a * sign);
    b(ink, 21, -2.77, 0, 12, 3.2, 8);
    b(gold, 24, -0.81, 0, 6, 0.64, 9);
    b(stone, 25, 6.8, 0, 4, 15.4, 5.2);
    b(copper, 25, 7, -2.6, 2.6, 14, 0.31);
    b(water, 25, 7, -2.8, 1, 12, 0.16);
    b(ink, 25, 14, 0, 6, 2, 6.4);
    b(gold, 25, 15, 0, 6.4, 0.58, 6.8);
    b(stone, 21, 19, 0, 5, 13, 5, 0.79);
    b(ink, 20.8, 19, -2.55, 1.5, 12, 0.35, 0.79);
    b(gold, 19.7, 18, -2.72, 0.43, 11, 0.51, 0.79);
    b(stone, 25, 18, 0, 3.8, 8, 4);
    b(gold, 28, 25, 0, 3, 9, 3.6);
    b(ink, 28, 28, 0, 3.9, 4, 4.4);
    for (let j = 0; j < 4; j++) b(stone, 28, 26 + j * 1.25, 0, 4.6, 0.49, 4.8);
    for (let i = 0; i < 6; i++)
      b(copper, 5 + i * 3.25, 24.3, -3.37, 0.25, 4, 0.29);
  }
  block(stone, 0, 23.6, 0, 59, 3.9, 6.6);
  block(ink, 0, 25.8, 0, 61, 1.15, 7.3);
  block(gold, 0, 26.4, 0, 62, 0.34, 7.8);
  block(copper, 0, 21.6, 0, 39, 0.62, 5.5);
  block(water, 0, 23, -3.35, 54, 1, 0.23);
  place(hoop, gold, 0, 24, -3.53, 4.8, 4.8, 5);
  place(bronze, ink, 0, 24, -3.55, 5.8, 5.8, 5);
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10;
    block(
      gold,
      6.25 * Math.sin(-a),
      24 + 6.25 * Math.cos(a),
      -3.62,
      0.28,
      i % 2 ? 1.4 : 2.8,
      0.36,
      a,
    );
  }
  const arch = model('Oriel / sun dial and masonry arch');
  for (const side of [-1, 1]) {
    block(gold, side * 9.9, 0, 0, 0.51, 0.77, 5.6);
    block(ink, side * 10.4, 0, 0, 0.61, 0.9, 6.2);
  }
  block(ink, 0, 0, 0, 20, 0.72, 5.4);
  block(0x0e8e94, 0, -0.43, 0, 19, 0.2, 4.63);
  for (let i = -4; i <= 4; i++)
    block(gold, 2.04 * i, -0.55, 0, 0.12, 0.09, 4.69);
  block(gold, 0, 0, -2.76, 20, 0.26, 0.24);
  const leaf = model('Oriel / tracking copper collector');
  const carriages = [];
  const supports = [];

  let uniforms;
  road.group.traverse((m) => {
    if (m.material?.userData.orielSpans)
      uniforms = m.material.userData.orielSpans.value;
  });
  if (!uniforms)
    throw new Error('Solar collectors require a finished running slab');
  for (const span of uniforms) {
    for (let i = -8; i <= 8; i++) {
      const f = track.sample(span.x + 9 * i);
      const mount = new T.Matrix4()
        .makeBasis(f.right, f.up, f.tangent)
        .setPosition(f.position);
      if (i % 4 === 0) {
        const g = arch.geometry.clone().applyMatrix4(mount);
        supports.push(g);
      } else {
        const panel = leaf.clone();
        panel.quaternion.copy(f.quaternion);
        group.add(panel);
        carriages.push({ panel, f, span });
        const rail = box
          .clone()
          .scale(56, 0.65, 1.2)
          .translate(0, 24, 0)
          .applyMatrix4(mount);
        const colors = new T.BufferAttribute(
          new Float32Array(rail.attributes.position.count * 3),
          3,
        );
        for (let v = 0; v < colors.count; v++)
          colors.setXYZ(v, 0.12, 0.18, 0.18);
        rail.setAttribute('color', colors);
        supports.push(rail);
      }
    }
    // Box-section runners join adjacent frames without following a false
    // straight chord through a rolling arch.
    for (const side of [-1, 1]) {
      let prev;
      for (let i = -8; i <= 8; i++) {
        const f = track.sample(span.x + 9 * i);
        const next = f.position
          .clone()
          .addScaledVector(f.up, 24)
          .addScaledVector(f.right, 27 * side);
        if (prev) {
          const g = box.clone().scale(2.45, 2.7, prev.distanceTo(next) + 0.35);
          g.applyQuaternion(
            new T.Quaternion().setFromUnitVectors(
              new T.Vector3(0, 0, 1),
              next.clone().sub(prev).normalize(),
            ),
          );
          g.translate(...next.clone().lerp(prev, 0.5).toArray());
          const colors = new T.BufferAttribute(
            new Float32Array(g.attributes.position.count * 3),
            3,
          );
          for (let v = 0; v < colors.count; v++)
            colors.setXYZ(v, 0.05, 0.26, 0.27);
          g.setAttribute('color', colors);
          supports.push(g);
        }
        prev = next;
      }
    }
    parts.push(...supports);
    supports.length = 0;
    group.add(model('Oriel / five bay solar aqueduct'));
  }
  box.dispose();
  hoop.dispose();
  bronze.dispose();
  function update(time) {
    for (const span of uniforms) span.y = collectorPhase(span.x, time);
    for (const { panel, f, span } of carriages) {
      panel.position
        .copy(f.position)
        .addScaledVector(f.up, 23.16)
        .addScaledVector(f.right, 15 * Math.sin(span.y));
    }
  }
  update(0);
  return { group, update };
}
