import * as T from 'three';
import { lowMaterial } from './low-geometry.js';
import { DEVICE_COLORS } from './theme.js';

// Each fork is a continuous strip with a white centre and a blue penumbra.
// A second strip crosses it in depth so a banked bolt reads from either side.
// Width stays in local XY, keeping even the shortest shot behind its swept tip.
export function arcBrush(low = false) {
  const positions = [],
    uvs = [],
    indices = [];
  function stroke(points, width, fade = false) {
    for (const axis of [0, 1]) {
      for (let i = 0; i < points.length; i++) {
        const t = i / (points.length - 1);
        const [x, y, z] = points[i];
        const radius =
          width * (fade ? 1 - 0.97 * t : 0.08 + Math.sin(Math.PI * t) ** 0.42);
        const base = positions.length / 3;
        for (const side of [-1, 1]) {
          const d = radius * side * (low ? 0.29 : 1);
          positions.push(x + (axis ? 0 : d), y + (axis ? d : 0), z);
          uvs.push(side, t);
        }
        if (i) indices.push(base - 2, base - 1, base, base, base - 1, base + 1);
      }
    }
  }
  function geometry() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }
  return { stroke, geometry };
}

export function arcMaterial(low = false) {
  if (low) return lowMaterial(DEVICE_COLORS.arc, 0.96);
  return new T.ShaderMaterial({
    name: 'Arc / ionized channel',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    uniforms: {
      strength: { value: 1 },
      phase: { value: 0 },
      tint: { value: new T.Color(DEVICE_COLORS.arc) },
    },
    vertexShader: `
      varying vec2 coord;
      varying float power;
      uniform float strength;
      void main(){
        coord=uv;
        power=strength;
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          power*=instanceColor.r;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying float power;
      uniform float phase;
      uniform vec3 tint;
      void main() {
        float x=abs(coord.x);
        float peak=pow(.5+.5*cos(coord.y*12.-phase*34.),4.);
        float core=1.-smoothstep(.05,.24+.075*peak,x);
        float halo=1.-smoothstep(.18,1.,x);
        vec3 blue=mix(vec3(.005,.07,.92),tint,halo*halo);
        vec3 color=mix(blue,vec3(.91,1.,1.),core);
        float alpha=clamp(power*(core+.75*halo*halo+.14*peak*halo),0.,1.);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`,
  });
}

// Three pairs of capacitor contacts feed two paths converging at the nose.
export function createArcFeedback(low = false) {
  const brush = arcBrush(low);
  for (const side of [-1, 1]) {
    const rail = [
      [1.33, 0.51, -2.8],
      [2.15, 0.67, -2.16],
      [1.95, 0.75, -1.91],
      [2.63, 0.64, -1.04],
      [2.08, 0.87, -0.55],
      [2.33, 0.67, 0.02],
      [1.53, 0.74, 1.06],
      [1.73, 0.57, 1.25],
      [0.83, 0.36, 2.68],
      [1.02, 0.24, 2.8],
      [0, -0.15, 4.55],
    ].map(([x, y, z]) => [x * side, y, z]);
    brush.stroke(rail, 0.26);
    for (const i of [1, 3, 5]) {
      const [x, y, z] = rail[i];
      brush.stroke(
        [
          [x - 0.54 * side, y - 0.1, z - 0.3],
          rail[i],
          [x + 0.56 * side, y + 0.21, z + 0.22],
        ],
        0.42,
      );
      if (!low)
        brush.stroke(
          [
            rail[i],
            [x + 0.75 * side, y + 0.25, z - 0.3],
            [x + 0.61 * side, y + 0.43, z - 0.45],
            [x + 1.3 * side, y + 0.52, z - 0.77],
          ],
          0.15,
          true,
        );
    }
  }
  const mesh = new T.Mesh(brush.geometry(), arcMaterial(low));
  mesh.name = 'Arc / branching hull discharge';
  mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  mesh.visible = false;
  return mesh;
}
