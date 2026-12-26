import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sledPose } from '../driver.js';

// A sealed, finless carrier built around a long pressure vessel. Four shoes
// ride the summit launch field. The only motion clock is the race snapshot.
export function createTestSled(track, materials) {
  const group = new T.Group();
  group.name = 'Shatterline / unmanned pressure test';
  const jacket = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.48,
  });
  const jet = new T.MeshBasicMaterial({
    color: new T.Color(1, 2.4, 4),
    toneMapped: false,
  });
  materials.add(jacket);
  materials.add(jet);
  const parts = [],
    engines = [];
  const ceramic = 0xeee0be,
    red = 0xc64a20,
    steel = 0x78848a,
    iron = 0x252c32;
  function fit(g, x, y, z, color) {
    g.translate(x, y, z);
    if (color === null) {
      engines.push(g);
      return;
    }
    const rgb = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function sleeve(x, y, z, r1, r2, h, tint) {
    fit(
      new T.CylinderGeometry(r2, r1, h, 12).rotateX(Math.PI / 2),
      x,
      y,
      z,
      tint,
    );
  }
  sleeve(0, 0, 1, 6, 5, 46, iron);
  sleeve(0, 0, 31, 5, 1, 14, ceramic);
  sleeve(0, 0, 25, 5.3, 5, 3, red);
  for (let i = 0; i < 6; i++)
    sleeve(0, 0, 19 - i * 7, 6.35, 6.3, 6.4, i === 3 ? red : ceramic);
  for (const side of [-1, 1]) {
    fit(new T.BoxGeometry(15, 4, 35), side * 7, -1, -4, iron);
    for (const z of [-13, 10]) {
      fit(new T.BoxGeometry(12, 3.6, 10), side * 9, 1, z, ceramic);
      fit(new T.BoxGeometry(2, 8, 10), side * 14, -0.5, z, red);
    }
    const x = side * 9.5;
    sleeve(x, 0, -11, 4, 3.3, 27, steel);
    sleeve(x, 0, -24, 4.45, 4.1, 6, iron);
    for (let i = 0; i < 7; i++)
      sleeve(x, 0, -22 + i * 2, 4.32, 4.32, 0.65, red);
    sleeve(x, 0, -27.15, 3.5, 3.6, 0.4, null);
    sleeve(x, 0, -34, 0.16, 2.72, 14, null);
    sleeve(x, 0, 8, 3.64, 0.2, 14, ceramic);
  }
  for (const [list, m] of [
    [parts, jacket],
    [engines, jet],
  ]) {
    const mesh = new T.Mesh(mergeGeometries(list), m);
    list.forEach((g) => g.dispose());
    group.add(mesh);
  }
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;
    void main(){float a=1.-v.y;gl_FragColor=vec4(mix(vec3(.8,.91,1.),vec3(.2,.64,1.),a),a*a*.48);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
  materials.add(material);
  const trail = new T.Group();
  group.add(trail);
  for (const side of [-1, 1]) {
    const g = new T.CylinderGeometry(18, 3.3, 1, 10, 1, true)
      .rotateX(-Math.PI / 2)
      .translate(side * 9.5, 0, -0.5);
    trail.add(new T.Mesh(g, material));
  }
  trail.position.z = -27;
  return {
    group,
    update(state, motion, reduced) {
      const sled = sledPose(track, state, motion);
      group.visible = sled.visible;
      if (!sled.visible) return;
      group.position.copy(sled.position);
      group.quaternion.copy(sled.quaternion);
      trail.visible = !reduced;
      trail.scale.z = Math.min(620, sled.speed * 1.55);
    },
  };
}
