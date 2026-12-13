import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Painted glass with leaded diamond lights. All dimensions are local metres. */
export function finishLeadedGlass(m) {
  const tone = m.name.includes('amber')
    ? '#ff842b'
    : m.name.includes('violet')
      ? '#c03073'
      : '#295fd3';
  m.color.set(tone);
  m.emissive.copy(m.color);
  m.emissiveIntensity = 1.05;
  m.roughness = 0.23;
  m.metalness = 0.16;
  m.side = T.DoubleSide;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 lancet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    lancet=abs(normal.z)>.65?position.xy:position.zy;`,
      );
    shader.fragmentShader =
      'varying vec2 lancet;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec2 pane=vec2(lancet.x+lancet.y*.56,lancet.x-lancet.y*.56)*.55;
     vec2 d=fract(pane)-.5;
     vec2 border=.5-abs(d),pix=max(fwidth(pane),.001);
     vec2 came=1.-smoothstep(vec2(.014),.027+pix,border);
     float lead=max(came.x,came.y)*(1.-smoothstep(.2,.72,max(pix.x,pix.y)));
     float seed=fract(sin(dot(floor(pane),vec2(18.4,71.3)))*163.17);
     float enamel=1.-smoothstep(.05,.12+length(pix),abs(length(d)-.31));
     vec3 jewel=mix(diffuseColor.rgb,vec3(1.,.5,.09),.38*enamel+.56*step(.91,seed));
     jewel*=.35+.98*seed+.12*sin(lancet.y*7.);
     jewel=mix(jewel,vec3(.013,.009,.019),lead);
     diffuseColor.rgb=jewel*.43;
     totalEmissiveRadiance=jewel*1.24;`,
      );
  };
  m.customProgramCacheKey = () => 'leaded-glass-v1';
  return m;
}

export function createRoseTracery() {
  const parts = [];
  function paint(g, color) {
    const c = new T.Color(color),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  const gold = '#eba742',
    dark = '#492d21',
    ivory = '#ffeacf';
  for (const [r, w, z, clr] of [
    [66.25, 0.57, -12, gold],
    [67.7, 0.45, -10.2, dark],
    [70, 0.42, -13.5, gold],
    [74.7, 0.8, -9.4, ivory],
  ]) {
    paint(new T.TorusGeometry(r, w, 6, 120).translate(0, 8, z), clr);
  }
  for (let i = 0; i < 20; i++) {
    const angle = ((i + 0.42) * Math.PI) / 10 + 0.011;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const knot = (r, w, dx, dy, tint) =>
      paint(
        new T.TorusGeometry(r, w, 5, 14)
          .translate(57 + dx, dy, -8.35)
          .rotateZ(angle)
          .translate(0, 8, 0),
        tint,
      );
    for (const sign of [-1, 1]) {
      knot(1.5, 0.27, 1.47, sign * 2.45, ivory);
      knot(1.21, 0.22, 1.47, sign * 2.45, gold);
    }
    knot(1.56, 0.31, 0, 0, gold);
    for (const shift of [-0.047, 0.047]) {
      const a = angle + shift;
      paint(
        new T.BoxGeometry(5.85, 0.55, 0.9)
          .translate(62.3, 0, -8.1)
          .rotateZ(a)
          .translate(0, 8, 0),
        gold,
      );
    }
    paint(
      new T.BoxGeometry(3, 2.4, 3)
        .rotateZ(angle)
        .translate(x * 70, 8 + y * 70, -14.1),
      gold,
    );
  }
  const geometry = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return geometry;
}
