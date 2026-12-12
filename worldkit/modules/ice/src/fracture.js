import * as T from 'three';

// The fracture light rides on the original moving geometry. Both the position
// stream (opening) and the chunk transforms (second shelf) follow a seek.
export function createIceFractureMaterial({ overhead: opening = false } = {}) {
  return new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    depthWrite: false,
    uniforms: { crack: { value: 0 }, fade: { value: 0 } },
    vertexShader: `
      attribute vec3 stress;
      varying vec3 cut;
      void main(){
        cut = stress;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 cut;
      uniform float crack, fade;
      // Angular secondary fractures taper off along the face of a slab.
      float fault(float x){return 4.*abs(fract(x)-.5)-1.;}
      void main(){
        float d = cut.x;
        float h = cut.y;
        float strength = 1.;
        ${
          opening
            ? `
          d *= 1.63+.41*fault(h*.048)+.18*fault(h*.23);
          strength = .58+.27*fault(h*.029);
        `
            : `
          float k = cut.z + .031*h;
          float jag = fault(k)*3.9 + fault(k*2.71)*2. + fault(k*7.4)*.8;
          float line = d-15.-jag-9.*fault(k*.27)-.09*h*sin(cut.z*3.);
          float branch = mod(h + 77.*cut.z, 59.);
          float hair = abs(line-branch*.72) + branch*.055;
          d = min(abs(line), hair);
          float pulse = sin(cut.z*2.71-h*.046);
          strength = .46+.36*pulse;
          h += 21.*cut.z*.43;`
        }
        float front = smoothstep(-9.,2.,crack*280.-h);
        float core = 1.-smoothstep(.28,1.58,d);
        float fringe = 1.-smoothstep(0.,5.,d);
        vec3 glow = mix(vec3(.002,.021,.063),vec3(.31,1.45,2.63),core*strength);
        gl_FragColor = vec4(glow,front*fade*(.62*fringe+.34*core));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
