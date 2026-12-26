import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

const bronze = 0x885531,
  gilded = 0xf9c975,
  dark = 0x3b3432,
  copper = 0xd87636,
  coil = 0xffaa32;
export const contactY = 5.6,
  contactRadius = 15.25;

// The bonsho and its induction bearing are one lathed assembly, repeated
// at each of the three shrines. Keep the undercut lip and bell mouth open.
export function castBell(detail = true) {
  const parts = [];
  function part(tone, geometry) {
    const color = new T.Color(tone);
    const n = geometry.attributes.position.count;
    const data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      color.toArray(data, i * 4);
      data[i * 4 + 3] = tone === coil ? 2 : tone === bronze ? 1 : 0;
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('alloy', new T.BufferAttribute(data, 4));
    parts.push(geometry);
    return geometry;
  }
  function turn(tone, profile) {
    part(
      tone,
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        detail ? 84 : 24,
      ),
    );
  }
  function collar(tone, r, y, h, depth = 0.39) {
    turn(tone, [
      [r - depth, y - h],
      [r, y - 0.63 * h],
      [r, y + 0.63 * h],
      [r - depth, y + h],
    ]);
  }
  function plate(tone, a, x, y, z, w, h, d) {
    part(tone, new T.BoxGeometry(w, h, d))
      .translate(x, y, z)
      .rotateY(a);
  }
  turn(dark, [
    [15.85, 0],
    [15.85, 0.58],
    [15.39, 0.96],
    [14.42, 1],
    [14.42, 1.55],
    [13.26, 1.68],
    [13.26, 4.64],
    [14.84, 4.82],
    [14.84, 6.35],
    [14.11, 6.69],
    [12, 6.69],
    [11.6, 6.44],
    [0, 6.44],
  ]);
  collar(copper, 15.47, 0.89, 0.19);
  collar(gilded, 14.67, 1.56, 0.12);
  collar(gilded, 15.19, 5.04, 0.23);
  collar(gilded, 15.19, 6.18, 0.23);
  collar(coil, contactRadius, contactY, 0.39, 0.52);
  turn(copper, [
    [13.27, 1.76],
    [13.27, 4.51],
  ]);
  if (detail)
    for (let i = 0; i < 112; i++) {
      const a = (i * Math.PI) / 56;
      plate(copper, a, 0, 3.12, 13.42, 0.49, 2.73, 0.32);
      if (i % 7 === 0) {
        plate(dark, a, 0, 3.11, 13.94, 1.41, 3.19, 1.53);
        plate(gilded, a, 0, 3.11, 14.72, 0.46, 2.1, 0.09);
      }
    }

  turn(bronze, [
    [0, 28.8],
    [7.9, 28.74],
    [9.55, 27.92],
    [10.32, 25.2],
    [11.28, 12.18],
    [12, 9.84],
    [12.84, 8.57],
    [12.84, 7.71],
    [13.62, 7.71],
    [13.75, 8.13],
    [13.36, 8.81],
    [12.96, 9.7],
    [12.6, 11.07],
    [12.19, 14.41],
    [11.12, 26.12],
    [10.86, 27.92],
    [10.4, 28.81],
    [9.2, 29.83],
    [7.11, 30.46],
    [4, 30.97],
    [0, 31],
  ]);
  collar(gilded, 13.81, 8.23, 0.18);
  for (const [r, y] of [
    [13.06, 10],
    [12.7, 11.21],
    [12.53, 12.61],
    [12.19, 15.92],
    [11.87, 19.72],
    [11.71, 21.1],
    [11.05, 27.52],
    [10.74, 28.52],
  ]) {
    collar(bronze, r, y, 0.25);
    if (detail) collar(gilded, r + 0.016, y, 0.076, 0.19);
  }
  // 108 bosses in ordered ranks separated by raised cast seams.
  if (detail)
    for (let i = 0; i < 36; i++) {
      const a = ((i + 0.5) * Math.PI) / 18;
      for (let j = 0; j < 3; j++) {
        const y = 22.26 + j * 1.85;
        part(bronze, new T.SphereGeometry(0.56, 8, 5))
          .translate(0, y, 11.53 - j * 0.17)
          .rotateY(a);
      }
      if (i % 3 === 0) {
        const angle = (i * Math.PI) / 18;
        part(bronze, new T.BoxGeometry(0.24, 16.38, 0.32))
          .rotateX(-0.091)
          .translate(0, 19.61, 11.76)
          .rotateY(angle);
        // Gilded seven-lobed maple crests spaced around the lower band.
        for (let j = -3; j <= 3; j++) {
          const petal = new T.SphereGeometry(1, 6, 4);
          const len = 1.43 - j * j * 0.076;
          petal
            .scale(0.32, len * 0.5, 0.18)
            .translate(0, len * 0.5, 0)
            .rotateZ(0.74 * j)
            .rotateX(-0.091)
            .translate(0, 13.82, 12.27)
            .rotateY(angle + Math.PI / 12);
          part(gilded, petal);
        }
      }
    }
  // Carry the weight of the cap through the hanging loop and timber.
  turn(gilded, [
    [5.66, 30.6],
    [5.64, 31.05],
    [3.81, 31.7],
    [0, 31.7],
  ]);
  if (detail)
    part(bronze, new T.TorusGeometry(2.36, 0.77, 10, 32))
      .rotateY(Math.PI / 2)
      .translate(0, 33.16, 0);
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geo.computeBoundingBox();
  return geo;
}

const casting = /* glsl */ `
  vec2 rel=vec2(atan(castingPoint.x,castingPoint.z)*1.909859317,castingPoint.y*.18);
  vec4 patina=texture2D(castGrain,rel*.5);
  vec4 pit=texture2D(castGrain,rel*2.);
  float verdigris=smoothstep(.485,.74,.49*patina.r+.29*patina.g+.14*pit.g+.08*pit.a);
  float aged=1.-step(.4,abs(castTint.w-1.));
  float hot=step(1.5,castTint.w);
  float rough=(.34*patina.r+.32*patina.b+.14*pit.g+.2*pit.a);
  float edge=1.-smoothstep(8.,12.,castingPoint.y);
  vec3 fired=castTint.rgb*(.53+.88*rough);
  // Alternating scallops of a seigaiha frieze below the ranks of bosses.
  vec2 tile=rel*vec2(2.,7.3);
  float cell=floor(tile.y);
  float u=fract(tile.x+.5*cell)-.5;
  float v=fract(tile.y);
  float wave=length(vec2(u,v*.31));
  float cut=abs(fract(wave*7.)-.5);
  float width=max(.02,.5*fwidth(wave)*7.);
  float engraved=(1.-smoothstep(.06,.06+width,cut))*(1.-smoothstep(.12,.6,width));
  float panel=step(16.2,castingPoint.y)*step(castingPoint.y,19.46)*aged;
  fired*=1.+panel*(.65*engraved-.28);
  diffuseColor.rgb=mix(fired,vec3(.023,.087,.069),.82*verdigris*aged);
  float radial=abs(length(castingPoint.xz)-15.);
  float spill=exp(-(.22*radial+.55*abs(castingPoint.y-5.6)));
  metalnessFactor=.68-.44*verdigris*aged;
  roughnessFactor=.19+.22*rough+.18*verdigris*aged;
  vec3 gold=vec3(1.,.339,.026);
  totalEmissiveRadiance+=gold*((5.+charge*6.)*hot+(.52+charge*1.7)*spill)+
      diffuseColor.rgb*(.18+edge*.16);
`;

export function bronzeMaterial(map, charge) {
  const material = new T.MeshStandardMaterial({
    name: 'Momiji / aged bronze, copper windings and induction ring',
    envMapIntensity: 1.17,
  });
  return appendShaderPatch(material, '/momiji-casting', (shader) => {
    shader.uniforms.charge = charge;
    shader.uniforms.castGrain = { value: map };
    const vary = 'varying vec3 castingPoint; varying vec4 castTint;\n';
    shader.vertexShader =
      vary +
      'attribute vec4 alloy;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncastingPoint=position;castTint=alloy;',
      );
    shader.fragmentShader =
      vary +
      'uniform float charge; uniform sampler2D castGrain;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n' + casting,
      );
  });
}
